// Keys in the TPM on Windows.

package device

import (
	"crypto/ecdh"
	"crypto/rand"
	"encoding/binary"
	"errors"
	"fmt"
	"slices"
	"sync"
	"unsafe"

	"golang.org/x/sys/windows"
)

var ncrypt = windows.NewLazySystemDLL("ncrypt.dll")
var ncOpenProvider = ncrypt.NewProc("NCryptOpenStorageProvider")
var ncOpenKey = ncrypt.NewProc("NCryptOpenKey")
var ncCreateKey = ncrypt.NewProc("NCryptCreatePersistedKey")
var ncFinalize = ncrypt.NewProc("NCryptFinalizeKey")
var ncExport = ncrypt.NewProc("NCryptExportKey")
var ncSign = ncrypt.NewProc("NCryptSignHash")
var ncFree = ncrypt.NewProc("NCryptFreeObject")
var ncSetProperty = ncrypt.NewProc("NCryptSetProperty")
var ncImport = ncrypt.NewProc("NCryptImportKey")
var ncAgree = ncrypt.NewProc("NCryptSecretAgreement")
var ncDerive = ncrypt.NewProc("NCryptDeriveKey")
var ncDelete = ncrypt.NewProc("NCryptDeleteKey")

const (
	ncSilent      = 0x40
	nteNoKeyset   = 0x80090016
	nteNotFound   = 0x80090011
	nteNoKey      = 0x8009000d
	nteNotReady   = 0x80090030
	nteNotSupport = 0x80090029
	tpmIntegrity  = 0x8028009f
	tpmHandle     = 0x8028008b
)

type ncError struct {
	doing string
	code  uint32
}

func (e *ncError) Error() string {
	return fmt.Sprintf("Windows could not %s in the security chip (0x%08x)", e.doing, e.code)
}

func wide(s string) *uint16 { p, _ := windows.UTF16PtrFromString(s); return p }

//go:uintptrescapes
//go:noinline
func ncDo(doing string, call *windows.LazyProc, arguments ...uintptr) error {
	status, _, _ := call.Call(arguments...)
	switch code := uint32(status); code {
	case 0:
		return nil
	case nteNoKeyset, nteNotFound, nteNoKey, tpmIntegrity, tpmHandle:
		return fmt.Errorf("%w (0x%08x)", ErrKeyGone, code)
	default:
		return &ncError{doing, code}
	}
}

func chipSignName(scope string) string { return "Passli.Device.Sign.v1." + scope }
func chipOpenName(scope string) string { return "Passli.Device.Open.v1." + scope }

func chipProvider() (uintptr, error) {
	var provider uintptr
	e := ncDo("start", ncOpenProvider, uintptr(unsafe.Pointer(&provider)), uintptr(unsafe.Pointer(wide("Microsoft Platform Crypto Provider"))), 0)
	return provider, e
}

func noChip(e error) error {
	var status *ncError
	if errors.As(e, &status) && (status.code == nteNotReady || status.code == nteNotSupport) {
		if tpmThere() {
			return &chipProblem{code: "failed", why: "Windows says that this computer's security chip (TPM 2.0) isn't ready"}
		}
		return errNoChip
	}
	return e
}

func tpmThere() bool {
	info := windows.NewLazySystemDLL("tbs.dll").NewProc("Tbsi_GetDeviceInfo")
	if info.Find() != nil {
		return false
	}
	var found struct{ structure, version, kind, revision uint32 }
	status, _, _ := info.Call(unsafe.Sizeof(found), uintptr(unsafe.Pointer(&found)))
	return status == 0 && found.version == 2
}

func setChipPassword(key uintptr, password []byte) error {
	return ncDo("use its key", ncSetProperty, key, uintptr(unsafe.Pointer(wide("PCP_USAGEAUTH"))), uintptr(unsafe.Pointer(&password[0])), uintptr(len(password)), ncSilent)
}

func makeChipKeys(scope string) ([]byte, *chipKeys, error) {
	provider, e := chipProvider()
	if e != nil {
		return nil, nil, noChip(e)
	}
	defer ncFree.Call(provider)
	password := make([]byte, 32)
	if _, e = rand.Read(password); e != nil {
		return nil, nil, e
	}
	var made []string
	undo := func() {
		for _, name := range made {
			removeChipKey(name)
		}
	}
	for _, wanted := range []struct{ algorithm, name string }{{"ECDSA_P256", chipSignName(scope)}, {"ECDH_P256", chipOpenName(scope)}} {
		var key uintptr
		e = ncDo("make a key", ncCreateKey, provider, uintptr(unsafe.Pointer(&key)), uintptr(unsafe.Pointer(wide(wanted.algorithm))), uintptr(unsafe.Pointer(wide(wanted.name))), 0, 0)
		if e == nil {
			if e = setChipPassword(key, password); e == nil {
				if e = ncDo("make a key", ncFinalize, key, ncSilent); e == nil {
					made = append(made, wanted.name)
				}
			}
			ncFree.Call(key)
		}
		if e != nil {
			undo()
			return nil, nil, noChip(e)
		}
	}
	point, e := (&chipKey{name: chipOpenName(scope), password: slices.Clone(password)}).public(blobOpens)
	var keys *chipKeys
	if e == nil {
		keys, e = openChipKeys(scope, append(slices.Clone(password), point...))
	}
	if e != nil {
		undo()
		return nil, nil, e
	}
	return append(password, keys.opens.Bytes()[1:]...), keys, nil
}

type chipKey struct {
	name     string
	password []byte
	mu       sync.Mutex
	handle   uintptr
	closed   bool
}

func (k *chipKey) open() error {
	if k.closed {
		return errors.New("This program is stopping")
	}
	if k.handle != 0 {
		return nil
	}
	provider, e := chipProvider()
	if e != nil {
		return e
	}
	defer ncFree.Call(provider)
	var key uintptr
	if e = ncDo("open its key", ncOpenKey, provider, uintptr(unsafe.Pointer(&key)), uintptr(unsafe.Pointer(wide(k.name))), 0, ncSilent); e != nil {
		return e
	}
	if e = setChipPassword(key, k.password); e != nil {
		ncFree.Call(key)
		return e
	}
	k.handle = key
	return nil
}
func (k *chipKey) drop() {
	if k.handle != 0 {
		ncFree.Call(k.handle)
		k.handle = 0
	}
}

func (k *chipKey) use(do func(key uintptr) error) error {
	k.mu.Lock()
	defer k.mu.Unlock()
	for tries := 1; ; tries++ {
		held := k.handle != 0
		e := k.open()
		if e == nil {
			if e = do(k.handle); e == nil {
				return nil
			}
			k.drop()
		}
		if tries == 2 || !held {
			return e
		}
	}
}
func (k *chipKey) close() {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.drop()
	k.closed = true
	clear(k.password)
}

const (
	blobSigns = 0x31534345
	blobOpens = 0x314b4345
)

func (k *chipKey) public(magic uint32) (point []byte, e error) {
	e = k.use(func(key uintptr) error {
		blob, size := make([]byte, 72), uint32(0)
		if e := ncDo("read its key", ncExport, key, 0, uintptr(unsafe.Pointer(wide("ECCPUBLICBLOB"))), 0, uintptr(unsafe.Pointer(&blob[0])), 72, uintptr(unsafe.Pointer(&size)), 0); e != nil {
			return e
		}
		if size != 72 || binary.LittleEndian.Uint32(blob) != magic || binary.LittleEndian.Uint32(blob[4:]) != 32 {
			return errors.New("The security chip gave an invalid key")
		}
		point = blob[8:]
		return nil
	})
	return point, e
}

func openChipKeys(scope string, saved []byte) (*chipKeys, error) {
	if len(saved) != 96 {
		return nil, errors.New("Invalid file about this computer's keys")
	}
	password := saved[:32]
	signs, opens := &chipKey{name: chipSignName(scope), password: slices.Clone(password)}, &chipKey{name: chipOpenName(scope), password: slices.Clone(password)}
	keys := &chipKeys{close: func() { signs.close(); opens.close() }}
	keys.sign = func(digest []byte) (signature []byte, e error) {
		e = signs.use(func(key uintptr) error {
			signature = make([]byte, 64)
			var written uint32
			if e := ncDo("sign", ncSign, key, 0, uintptr(unsafe.Pointer(&digest[0])), uintptr(len(digest)), uintptr(unsafe.Pointer(&signature[0])), 64, uintptr(unsafe.Pointer(&written)), ncSilent); e != nil {
				return e
			}
			if written != 64 {
				return errors.New("The security chip gave an invalid signature")
			}
			return nil
		})
		return signature, e
	}
	keys.agree = func(other *ecdh.PublicKey) (z []byte, e error) {
		blob := binary.LittleEndian.AppendUint32(binary.LittleEndian.AppendUint32(nil, blobOpens), 32)
		blob = append(blob, other.Bytes()[1:]...)
		e = opens.use(func(key uintptr) error {
			provider, e := chipProvider()
			if e != nil {
				return e
			}
			defer ncFree.Call(provider)
			var peer, secret uintptr
			if e = ncDo("read a key", ncImport, provider, 0, uintptr(unsafe.Pointer(wide("ECCPUBLICBLOB"))), 0, uintptr(unsafe.Pointer(&peer)), uintptr(unsafe.Pointer(&blob[0])), uintptr(len(blob)), ncSilent); e != nil {
				return e
			}
			defer ncFree.Call(peer)
			if e = ncDo("open a seal", ncAgree, key, peer, uintptr(unsafe.Pointer(&secret)), ncSilent); e != nil {
				return e
			}
			defer ncFree.Call(secret)
			z = make([]byte, 32)
			var size uint32
			if e = ncDo("open a seal", ncDerive, secret, uintptr(unsafe.Pointer(wide("TRUNCATE"))), 0, uintptr(unsafe.Pointer(&z[0])), 32, uintptr(unsafe.Pointer(&size)), 0); e != nil {
				return e
			}
			if size != 32 {
				return errors.New("The security chip gave an invalid answer")
			}
			slices.Reverse(z)
			return nil
		})
		return z, e
	}
	fail := func(e error) (*chipKeys, error) { keys.close(); return nil, e }
	point, e := signs.public(blobSigns)
	if e != nil {
		return fail(e)
	}
	if keys.signs, e = p256Signer(point); e != nil {
		return fail(e)
	}
	if keys.opens, e = p256Exchange(saved[32:]); e != nil {
		return fail(e)
	}
	return keys, nil
}

func removeChipKeys(scope string) error {
	return errors.Join(removeChipKey(chipSignName(scope)), removeChipKey(chipOpenName(scope)))
}

func removeChipKey(name string) error {
	provider, e := chipProvider()
	if e != nil {
		return nil
	}
	defer ncFree.Call(provider)
	var key uintptr
	e = ncDo("open its key", ncOpenKey, provider, uintptr(unsafe.Pointer(&key)), uintptr(unsafe.Pointer(wide(name))), 0, ncSilent)
	if errors.Is(e, ErrKeyGone) {
		return nil
	}
	if e != nil {
		return e
	}
	if e = ncDo("remove its key", ncDelete, key, 0); e != nil {
		ncFree.Call(key)
	}
	return e
}
