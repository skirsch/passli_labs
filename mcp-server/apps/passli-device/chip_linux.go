// Keys in the TPM on Linux.

package device

import (
	"crypto/ecdh"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"os/user"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"sync"
	"syscall"

	"github.com/google/go-tpm/tpm2"
	"github.com/google/go-tpm/tpm2/transport"
	"github.com/google/go-tpm/tpm2/transport/linuxtpm"
)

const (
	tpmDevice     = "/dev/tpmrm0"
	tpmStorageKey = tpm2.TPMHandle(0x81000001)
)

var openTPM = func() (transport.TPMCloser, error) { return linuxtpm.Open(tpmDevice) }

type tpmSavedKey struct {
	Public  []byte `json:"public"`
	Private []byte `json:"private"`
}
type tpmSaved struct {
	Parent uint32      `json:"parent,omitempty"`
	Signs  tpmSavedKey `json:"signs"`
	Opens  tpmSavedKey `json:"opens"`
}

func ChipGroup(uid int) []uint32 {
	none := []uint32{}
	info, e := os.Stat(tpmDevice)
	if e != nil {
		return none
	}
	status, ok := info.Sys().(*syscall.Stat_t)
	account, e := user.LookupId(strconv.Itoa(uid))
	if !ok || status.Gid == 0 || e != nil {
		return none
	}
	groups, e := account.GroupIds()
	if e != nil || !slices.Contains(groups, strconv.Itoa(int(status.Gid))) {
		return none
	}
	return []uint32{status.Gid}
}

func startTPM() (transport.TPMCloser, error) {
	t, e := openTPM()
	switch {
	case e == nil:
		return t, nil
	case errors.Is(e, os.ErrNotExist), errors.Is(e, syscall.ENXIO), errors.Is(e, syscall.ENODEV):
		return nil, &chipProblem{code: "no-chip", why: "this computer has no security chip (TPM 2.0) that Linux shows"}
	case errors.Is(e, os.ErrPermission):
		return nil, tpmRights()
	}
	return nil, fmt.Errorf("Linux could not open the security chip: %w", e)
}

func tpmRights() *chipProblem {
	problem := &chipProblem{code: "no-right", why: "this account may not use the security chip"}
	account, e := user.Current()
	info, e2 := os.Stat(tpmDevice)
	if e != nil || e2 != nil {
		return problem
	}
	name := shellQuoted(account.Username)
	status, _ := info.Sys().(*syscall.Stat_t)
	if status != nil && status.Gid != 0 && info.Mode().Perm()&0060 == 0060 {
		if group, e := user.LookupGroupId(strconv.Itoa(int(status.Gid))); e == nil {
			problem.fix = "To use the chip, run this, restart the computer and pair again: sudo usermod -aG " + shellQuoted(group.Name) + " " + name
			return problem
		}
	}
	problem.fix = "To use the chip, install your system's package tpm2-tss, run this, restart the computer and pair again: sudo usermod -aG tss " + name
	if _, e = exec.LookPath("apt-get"); e == nil {
		problem.fix = "To use the chip, run this, restart the computer and pair again: sudo apt-get install -y tpm-udev && sudo usermod -aG tss " + name
	}
	return problem
}

func shellQuoted(s string) string {
	if regexp.MustCompile(`^[A-Za-z0-9_][A-Za-z0-9_.-]*$`).MatchString(s) {
		return s
	}
	return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'"
}

func tpmError(doing string, e error) error {
	switch {
	case e == nil:
		return nil
	case errors.Is(e, tpm2.TPMRCIntegrity), errors.Is(e, tpm2.TPMRCHandle):
		return fmt.Errorf("%w (%v)", ErrKeyGone, e)
	}
	hint := ""
	if errors.Is(e, tpm2.TPMRCAuthFail) || errors.Is(e, tpm2.TPMRCBadAuth) {
		hint = ". If the chip got an owner password since this device was paired, pair it again"
	}
	return fmt.Errorf("Linux could not %s in the security chip: %w%s", doing, e, hint)
}

func tpmTemplate(signs bool) tpm2.TPMTPublic {
	parameters := &tpm2.TPMSECCParms{CurveID: tpm2.TPMECCNistP256}
	if signs {
		parameters.Scheme = tpm2.TPMTECCScheme{Scheme: tpm2.TPMAlgECDSA, Details: tpm2.NewTPMUAsymScheme(tpm2.TPMAlgECDSA, &tpm2.TPMSSigSchemeECDSA{HashAlg: tpm2.TPMAlgSHA256})}
	}
	return tpm2.TPMTPublic{Type: tpm2.TPMAlgECC, NameAlg: tpm2.TPMAlgSHA256,
		ObjectAttributes: tpm2.TPMAObject{FixedTPM: true, FixedParent: true, SensitiveDataOrigin: true, UserWithAuth: true, NoDA: true, SignEncrypt: signs, Decrypt: !signs},
		Parameters:       tpm2.NewTPMUPublicParms(tpm2.TPMAlgECC, parameters)}
}

func tpmParent(t transport.TPM, persistent uint32) (tpm2.AuthHandle, func(), error) {
	if persistent != 0 {
		handle := tpm2.TPMHandle(persistent)
		known, e := tpm2.ReadPublic{ObjectHandle: handle}.Execute(t)
		if e != nil {
			return tpm2.AuthHandle{}, nil, tpmError("use its storage key", e)
		}
		return tpm2.AuthHandle{Handle: handle, Name: known.Name, Auth: tpm2.PasswordAuth(nil)}, func() {}, nil
	}
	made, e := tpm2.CreatePrimary{PrimaryHandle: tpm2.TPMRHOwner, InPublic: tpm2.New2B(tpm2.ECCSRKTemplate)}.Execute(t)
	if e != nil {
		return tpm2.AuthHandle{}, nil, tpmError("use its storage key", e)
	}
	return tpm2.AuthHandle{Handle: made.ObjectHandle, Name: made.Name, Auth: tpm2.PasswordAuth(nil)}, func() { flushTPM(t, made.ObjectHandle) }, nil
}
func flushTPM(t transport.TPM, handle tpm2.TPMHandle) {
	_, _ = tpm2.FlushContext{FlushHandle: handle}.Execute(t)
}

func makeChipKeys(scope string) ([]byte, *chipKeys, error) {
	t, e := startTPM()
	if e != nil {
		return nil, nil, e
	}
	var saved tpmSaved
	e = func() error {
		defer t.Close()
		parent, done, e := tpmParent(t, 0)
		if e != nil {
			saved.Parent = uint32(tpmStorageKey)
			if parent, done, _ = tpmParent(t, saved.Parent); done == nil {
				return e
			}
		}
		defer done()
		for _, wanted := range []struct {
			key   *tpmSavedKey
			signs bool
		}{{&saved.Signs, true}, {&saved.Opens, false}} {
			made, e := tpm2.Create{ParentHandle: parent, InPublic: tpm2.New2B(tpmTemplate(wanted.signs))}.Execute(t)
			if e != nil {
				return tpmError("make a key", e)
			}
			*wanted.key = tpmSavedKey{made.OutPublic.Bytes(), made.OutPrivate.Buffer}
		}
		return nil
	}()
	if e != nil {
		return nil, nil, e
	}
	content, e := json.Marshal(saved)
	if e != nil {
		return nil, nil, e
	}
	keys, e := openChipKeys(scope, content)
	return content, keys, e
}

func (k tpmSavedKey) point() ([]byte, error) {
	held := tpm2.BytesAs2B[tpm2.TPMTPublic](k.Public)
	public, e := held.Contents()
	if e != nil {
		return nil, e
	}
	unique, e := public.Unique.ECC()
	if e != nil {
		return nil, e
	}
	return tpmPoint(unique)
}

func tpmPoint(p *tpm2.TPMSECCPoint) ([]byte, error) { return twice32(p.X.Buffer, p.Y.Buffer) }
func twice32(a, b []byte) ([]byte, error) {
	if len(a) > 32 || len(b) > 32 {
		return nil, errors.New("The security chip gave an invalid answer")
	}
	out := make([]byte, 64)
	copy(out[32-len(a):], a)
	copy(out[64-len(b):], b)
	return out, nil
}

type tpmSession struct {
	saved  tpmSaved
	mu     sync.Mutex
	t      transport.TPMCloser
	loaded map[bool]tpm2.AuthHandle
	closed bool
}

func (s *tpmSession) load(signs bool) (tpm2.AuthHandle, error) {
	if s.closed {
		return tpm2.AuthHandle{}, errors.New("This program is stopping")
	}
	if key, ok := s.loaded[signs]; ok {
		return key, nil
	}
	if s.t == nil {
		t, e := startTPM()
		if e != nil {
			return tpm2.AuthHandle{}, e
		}
		s.t, s.loaded = t, map[bool]tpm2.AuthHandle{}
	}
	parent, done, e := tpmParent(s.t, s.saved.Parent)
	if e != nil {
		return tpm2.AuthHandle{}, e
	}
	defer done()
	saved := s.saved.Opens
	if signs {
		saved = s.saved.Signs
	}
	made, e := tpm2.Load{ParentHandle: parent, InPrivate: tpm2.TPM2BPrivate{Buffer: saved.Private}, InPublic: tpm2.BytesAs2B[tpm2.TPMTPublic](saved.Public)}.Execute(s.t)
	if e != nil {
		return tpm2.AuthHandle{}, tpmError("open its key", e)
	}
	key := tpm2.AuthHandle{Handle: made.ObjectHandle, Name: made.Name, Auth: tpm2.PasswordAuth(nil)}
	s.loaded[signs] = key
	return key, nil
}
func (s *tpmSession) drop() {
	if s.t != nil {
		for _, key := range s.loaded {
			flushTPM(s.t, key.Handle)
		}
		s.t.Close()
	}
	s.t, s.loaded = nil, nil
}
func (s *tpmSession) close() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.drop()
	s.closed = true
}

func (s *tpmSession) use(signs bool, do func(tpm2.AuthHandle) error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for tries := 1; ; tries++ {
		held := s.t != nil
		key, e := s.load(signs)
		if e == nil {
			if e = do(key); e == nil {
				return nil
			}
		}
		s.drop()
		if tries == 2 || !held {
			return e
		}
	}
}

func openChipKeys(_ string, content []byte) (*chipKeys, error) {
	session := &tpmSession{}
	if e := json.Unmarshal(content, &session.saved); e != nil {
		return nil, errors.New("Invalid file about this computer's keys")
	}
	keys := &chipKeys{close: session.close}
	point, e := session.saved.Signs.point()
	if e == nil {
		keys.signs, e = p256Signer(point)
	}
	if e == nil {
		if point, e = session.saved.Opens.point(); e == nil {
			keys.opens, e = p256Exchange(point)
		}
	}
	if e != nil {
		return nil, errors.New("Invalid file about this computer's keys")
	}
	keys.sign = func(digest []byte) (signature []byte, e error) {
		e = session.use(true, func(key tpm2.AuthHandle) error {
			made, e := tpm2.Sign{KeyHandle: key, Digest: tpm2.TPM2BDigest{Buffer: digest},
				InScheme:   tpm2.TPMTSigScheme{Scheme: tpm2.TPMAlgECDSA, Details: tpm2.NewTPMUSigScheme(tpm2.TPMAlgECDSA, &tpm2.TPMSSchemeHash{HashAlg: tpm2.TPMAlgSHA256})},
				Validation: tpm2.TPMTTKHashCheck{Tag: tpm2.TPMSTHashCheck, Hierarchy: tpm2.TPMRHNull}}.Execute(session.t)
			if e != nil {
				return tpmError("sign", e)
			}
			both, e := made.Signature.Signature.ECDSA()
			if e != nil {
				return e
			}
			signature, e = twice32(both.SignatureR.Buffer, both.SignatureS.Buffer)
			return e
		})
		return signature, e
	}
	keys.agree = func(other *ecdh.PublicKey) (z []byte, e error) {
		b := other.Bytes()
		e = session.use(false, func(key tpm2.AuthHandle) error {
			made, e := tpm2.ECDHZGen{KeyHandle: key, InPoint: tpm2.New2B(tpm2.TPMSECCPoint{X: tpm2.TPM2BECCParameter{Buffer: b[1:33]}, Y: tpm2.TPM2BECCParameter{Buffer: b[33:]}})}.Execute(session.t)
			if e != nil {
				return tpmError("open a seal", e)
			}
			shared, e := made.OutPoint.Contents()
			if e != nil {
				return e
			}
			if z, e = tpmPoint(shared); e == nil {
				clear(z[32:])
				z = z[:32]
			}
			return e
		})
		return z, e
	}
	if e = session.use(true, func(tpm2.AuthHandle) error { return nil }); e != nil {
		session.close()
		return nil, e
	}
	return keys, nil
}

func removeChipKeys(string) error { return nil }
