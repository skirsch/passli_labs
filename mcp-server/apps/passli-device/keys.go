// The keys of a paired device.

package device

import (
	"bytes"
	"crypto/ecdh"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/hpke"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"math/big"
	"os"
	"path/filepath"
	"strings"
	"sync"
)

type chipKeys struct {
	signs *ecdsa.PublicKey
	opens *ecdh.PublicKey
	sign  func(digest []byte) ([]byte, error)
	agree func(other *ecdh.PublicKey) ([]byte, error)
	close func()
}

var ErrKeyGone = errors.New("this computer's security chip no longer has the key of this pairing. That happens after the chip was cleared or the mainboard was replaced")

var ErrNotForThisDevice = errors.New("This isn't encrypted to this device")

type chipProblem struct{ code, why, fix string }

func (p *chipProblem) Error() string { return p.why }

var errNoChip = &chipProblem{code: "no-chip", why: "this computer has no security chip (TPM 2.0) that Windows can use"}

const NewKeysUseMLKEM = false

type keyKind struct {
	format, seedInfo, version string
	seed, public, enc         int
	kem                       func() hpke.KEM
	kdf                       func() hpke.KDF
}

var (
	olderKind = &keyKind{"passli.device-keys.v1", "passli.device-seed.v1", "v1", 32, 1216, 1120, hpke.MLKEM768X25519, hpke.HKDFSHA256}
	mlKemKind = &keyKind{"passli.device-keys.v2", "passli.device-seed.v2", "v2", 64, 1568, 1568, hpke.MLKEM1024, hpke.HKDFSHA384}
)

func newKind() *keyKind {
	if NewKeysUseMLKEM {
		return mlKemKind
	}
	return olderKind
}

func kindOf(fits func(*keyKind) bool) *keyKind {
	for _, kind := range []*keyKind{mlKemKind, olderKind} {
		if fits(kind) {
			return kind
		}
	}
	return nil
}
func kindOfKey(public []byte) *keyKind {
	return kindOf(func(kind *keyKind) bool { return kind.public == len(public) })
}

type keyFile struct {
	Format  string `json:"format"`
	Chip    []byte `json:"chip,omitempty"`
	Signing []byte `json:"signing,omitempty"`
	Seed    []byte `json:"seed"`
}

type publicKeys struct {
	Signing    string `json:"publicKey"`
	Encryption string `json:"encryptionPublicKey"`
}

type secretKeys interface {
	sign(message []byte) ([]byte, error)
	unseal(enc, info, aad, ciphertext []byte) ([]byte, error)
	second() ([]byte, error)
	close()
}

var base64url = base64.RawURLEncoding.Strict()

func frame(values ...any) []byte {
	var out []byte
	for _, value := range values {
		b, ok := value.([]byte)
		if !ok {
			b = []byte(value.(string))
		}
		out = binary.BigEndian.AppendUint32(out, uint32(len(b)))
		out = append(out, b...)
	}
	return out
}

func folder() (string, error) {
	home, e := os.UserHomeDir()
	if e != nil {
		return "", e
	}
	return filepath.Join(home, ".passli"), nil
}
func keyPath(scope string) (string, error) {
	dir, e := folder()
	return filepath.Join(dir, "devices", scope+".keys"), e
}

func saveNew(path string, file keyFile) error {
	content, e := json.Marshal(file)
	if e != nil {
		return e
	}
	defer clear(content)
	protected, e := protect(content)
	if e != nil {
		return e
	}
	return writeNew(path, protected)
}

func writeNew(path string, content []byte) error {
	temporary, e := writeBeside(path, content)
	if e != nil {
		return e
	}
	defer os.Remove(temporary)
	if e = os.Link(temporary, path); e == nil || os.IsExist(e) {
		return e
	}
	if _, there := os.Lstat(path); there == nil {
		return os.ErrExist
	}
	return os.Rename(temporary, path)
}
func writeBeside(path string, content []byte) (string, error) {
	file, e := os.CreateTemp(filepath.Dir(path), ".new-*")
	if e != nil {
		return "", e
	}
	if e = SecureFile(file.Name()); e == nil {
		_, e = file.Write(content)
	}
	if e == nil {
		e = file.Sync()
	}
	if closed := file.Close(); e == nil {
		e = closed
	}
	if e != nil {
		os.Remove(file.Name())
	}
	return file.Name(), e
}

type chipExchanger struct{ keys *chipKeys }

func (x chipExchanger) PublicKey() *ecdh.PublicKey { return x.keys.opens }
func (x chipExchanger) Curve() ecdh.Curve          { return ecdh.P256() }
func (x chipExchanger) ECDH(other *ecdh.PublicKey) ([]byte, error) {
	return x.keys.agree(other)
}

func sealSeed(keys *chipKeys, kind *keyKind, scope string, seed []byte) ([]byte, error) {
	public, e := hpke.NewDHKEMPublicKey(keys.opens)
	if e != nil {
		return nil, e
	}
	return hpke.Seal(public, hpke.HKDFSHA256(), hpke.AES256GCM(), frame(kind.seedInfo, scope), seed)
}

func openSeed(keys *chipKeys, kind *keyKind, scope string, sealed []byte) ([]byte, error) {
	var chip error
	watched := *keys
	watched.agree = func(other *ecdh.PublicKey) ([]byte, error) {
		z, e := keys.agree(other)
		chip = e
		return z, e
	}
	private, e := hpke.NewDHKEMPrivateKey(chipExchanger{&watched})
	if e != nil {
		return nil, e
	}
	seed, e := hpke.Open(private, hpke.HKDFSHA256(), hpke.AES256GCM(), frame(kind.seedInfo, scope), sealed)
	if chip != nil {
		return nil, chip
	}
	if e != nil || len(seed) != kind.seed {
		clear(seed)
		return nil, ErrKeyGone
	}
	return seed, nil
}

func makeKeys(scope string, inChip bool) (publicKeys, error) {
	return makeKeysOf(newKind(), scope, inChip)
}
func makeKeysOf(kind *keyKind, scope string, inChip bool) (public publicKeys, e error) {
	path, e := keyPath(scope)
	if e == nil {
		e = SecureDirectory(filepath.Dir(filepath.Dir(path)))
	}
	if e == nil {
		e = SecureDirectory(filepath.Dir(path))
	}
	if e != nil {
		return public, e
	}
	if _, there := os.Lstat(path); there == nil {
		return public, os.ErrExist
	}
	seed := make([]byte, kind.seed)
	defer clear(seed)
	if _, e = rand.Read(seed); e != nil {
		return public, e
	}
	file := keyFile{Format: kind.format}
	if inChip {
		var keys *chipKeys
		if file.Chip, keys, e = makeChipKeys(scope); e != nil {
			return public, e
		}
		defer func() {
			if e != nil {
				removeChipKeys(scope)
			}
		}()
		file.Seed, e = sealSeed(keys, kind, scope, seed)
		keys.close()
	} else {
		var key *ecdsa.PrivateKey
		if key, e = ecdsa.GenerateKey(elliptic.P256(), rand.Reader); e == nil {
			file.Signing, e = key.Bytes()
		}
		file.Seed = bytes.Clone(seed)
	}
	defer func() { clear(file.Signing); clear(file.Seed) }()
	if e != nil {
		return public, e
	}
	if e = saveNew(path, file); e != nil {
		return public, e
	}
	defer func() {
		if e != nil {
			os.Remove(path)
		}
	}()
	keys := &localKeys{scope: scope}
	defer keys.close()
	if public, e = keys.public(); e != nil {
		return public, e
	}
	return public, tryKeys(keys, public)
}

func tryKeys(keys secretKeys, public publicKeys) error {
	der, e := base64url.DecodeString(public.Signing)
	if e != nil {
		return e
	}
	parsed, e := x509.ParsePKIXPublicKey(der)
	if e != nil {
		return e
	}
	signs, ok := parsed.(*ecdsa.PublicKey)
	message := []byte(testMessage)
	signature, e := keys.sign(message)
	if e != nil {
		return e
	}
	if !ok || !validP256(signs, message, signature) {
		return errors.New("its signature is wrong")
	}
	raw, e := base64url.DecodeString(public.Encryption)
	if e != nil {
		return e
	}
	kind := kindOfKey(raw)
	if kind == nil {
		return errors.New("its key has another length")
	}
	recipient, e := kind.kem().NewPublicKey(raw)
	if e != nil {
		return e
	}
	enc, sender, e := hpke.NewSender(recipient, kind.kdf(), hpke.AES256GCM(), nil)
	if e != nil {
		return e
	}
	sealed, e := sender.Seal(nil, message)
	if e != nil {
		return e
	}
	opened, e := keys.unseal(enc, nil, nil, sealed)
	if e == nil && !bytes.Equal(opened, message) {
		e = errors.New("it opened something else")
	}
	return e
}

type localKeys struct {
	scope  string
	mu     sync.Mutex
	chip   *chipKeys
	kind   *keyKind
	sealed []byte
	closed bool
}

func (k *localKeys) read() (file keyFile, e error) {
	path, e := keyPath(k.scope)
	if e != nil {
		return file, e
	}
	if file, e = readKeys(path); os.IsNotExist(e) {
		return file, errFileGone
	}
	if e == nil && (file.kind() == nil || (len(file.Chip) == 0) == (len(file.Signing) == 0)) {
		e = badFile(path)
	}
	return file, e
}

func badFile(path string) error {
	return errors.New("Invalid file about this device's keys: " + path)
}

func readKeys(path string) (file keyFile, e error) {
	info, e := os.Lstat(path)
	if e != nil {
		return file, e
	}
	if !info.Mode().IsRegular() {
		return file, errors.New("The keys must be in a private regular file: " + path)
	}
	if e = CheckPrivate(path); e != nil {
		return file, e
	}
	protected, e := os.ReadFile(path)
	if e != nil {
		return file, e
	}
	content, e := unprotect(protected)
	if e != nil {
		return file, e
	}
	defer clear(content)
	if json.Unmarshal(content, &file) != nil {
		return file, badFile(path)
	}
	return file, nil
}

func (f keyFile) kind() *keyKind {
	return kindOf(func(kind *keyKind) bool { return kind.format == f.Format })
}

var errFileGone = goneError("the file with the keys of this pairing is gone")

type goneError string

func (e goneError) Error() string        { return string(e) }
func (e goneError) Is(target error) bool { return target == ErrKeyGone }

func (k *localKeys) opened() (*chipKeys, keyFile, error) {
	if k.closed {
		return nil, keyFile{}, errors.New("This program is stopping")
	}
	if k.chip != nil {
		return k.chip, keyFile{}, nil
	}
	file, e := k.read()
	if e != nil || len(file.Chip) == 0 {
		return nil, file, e
	}
	keys, e := openChipKeys(k.scope, file.Chip)
	if e != nil {
		return nil, file, e
	}
	k.chip, k.kind, k.sealed = keys, file.kind(), file.Seed
	return keys, file, nil
}

func (k *localKeys) sign(message []byte) ([]byte, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	digest := sha256.Sum256(message)
	chip, file, e := k.opened()
	if e != nil {
		return nil, e
	}
	if chip != nil {
		signature, e := chip.sign(digest[:])
		if e == nil && len(signature) != 64 {
			e = errors.New("The security chip gave an invalid signature")
		}
		return signature, k.checked(e)
	}
	defer func() { clear(file.Signing); clear(file.Seed) }()
	key, e := ecdsa.ParseRawPrivateKey(elliptic.P256(), file.Signing)
	if e != nil {
		return nil, e
	}
	return signP256(key, digest[:])
}

func (k *localKeys) checked(e error) error {
	if e != nil {
		k.drop()
	}
	return e
}
func (k *localKeys) drop() {
	if k.chip != nil {
		k.chip.close()
		k.chip = nil
	}
}

func (k *localKeys) firstKind() (*keyKind, error) {
	chip, file, e := k.opened()
	if chip != nil {
		return k.kind, e
	}
	clear(file.Signing)
	clear(file.Seed)
	return file.kind(), e
}

func (k *localKeys) encryption() (hpke.PrivateKey, *keyKind, error) {
	chip, file, e := k.opened()
	if e != nil {
		return nil, nil, e
	}
	clear(file.Signing)
	seed, kind := file.Seed, file.kind()
	if chip != nil {
		kind = k.kind
		if seed, e = openSeed(chip, kind, k.scope, k.sealed); e != nil {
			return nil, nil, k.checked(e)
		}
	}
	defer clear(seed)
	key, e := kind.kem().NewPrivateKey(seed)
	return key, kind, e
}

func (k *localKeys) unseal(enc, info, aad, ciphertext []byte) ([]byte, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	var key hpke.PrivateKey
	kind, e := k.firstKind()
	if e == nil && kind == olderKind && len(enc) == mlKemKind.enc {
		kind = mlKemKind
		if key, e = k.secondKey(); errors.Is(e, os.ErrNotExist) {
			return nil, ErrNotForThisDevice
		}
	} else if e == nil {
		key, kind, e = k.encryption()
	}
	if e != nil {
		return nil, e
	}
	recipient, e := hpke.NewRecipient(enc, key, kind.kdf(), hpke.AES256GCM(), info)
	if e != nil {
		return nil, ErrNotForThisDevice
	}
	opened, e := recipient.Open(aad, ciphertext)
	if e != nil {
		return nil, ErrNotForThisDevice
	}
	return opened, nil
}

const secondFormat = "passli.device-second-key.v1"

func secondPath(scope string) (string, error) {
	path, e := keyPath(scope)
	return strings.TrimSuffix(path, ".keys") + ".ml-kem.keys", e
}

func (k *localKeys) second() ([]byte, error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	key, e := k.secondKey()
	if errors.Is(e, os.ErrNotExist) {
		if e = k.makeSecond(); e == nil || os.IsExist(e) {
			key, e = k.secondKey()
		}
	}
	if e != nil {
		return nil, e
	}
	return key.PublicKey().Bytes(), nil
}

func (k *localKeys) secondKey() (hpke.PrivateKey, error) {
	path, e := secondPath(k.scope)
	if e != nil {
		return nil, e
	}
	second, e := readKeys(path)
	if e != nil {
		return nil, e
	}
	seed := second.Seed
	defer func() { clear(seed) }()
	if second.Format != secondFormat {
		return nil, badFile(path)
	}
	chip, file, e := k.opened()
	if e != nil {
		return nil, e
	}
	if chip != nil {
		if seed, e = openSeed(chip, mlKemKind, k.scope, second.Seed); e != nil {
			return nil, k.checked(e)
		}
	} else {
		clear(file.Signing)
		clear(file.Seed)
	}
	if len(seed) != mlKemKind.seed {
		return nil, badFile(path)
	}
	return mlKemKind.kem().NewPrivateKey(seed)
}

func (k *localKeys) makeSecond() error {
	path, e := secondPath(k.scope)
	if e != nil {
		return e
	}
	k.drop()
	if kind, e := k.firstKind(); e != nil {
		return e
	} else if kind != olderKind {
		return errors.New("This device has an ML-KEM-1024 key")
	}
	seed := make([]byte, mlKemKind.seed)
	defer clear(seed)
	if _, e = rand.Read(seed); e != nil {
		return e
	}
	saved, chip := seed, k.chip
	if chip != nil {
		if saved, e = sealSeed(chip, mlKemKind, k.scope, seed); e != nil {
			return e
		}
		tried, e := openSeed(chip, mlKemKind, k.scope, saved)
		clear(tried)
		if e != nil {
			return k.checked(e)
		}
	}
	return saveNew(path, keyFile{Format: secondFormat, Seed: saved})
}

func (k *localKeys) public() (public publicKeys, e error) {
	k.mu.Lock()
	defer k.mu.Unlock()
	chip, file, e := k.opened()
	if e != nil {
		return public, e
	}
	defer clear(file.Signing)
	var signs *ecdsa.PublicKey
	if chip != nil {
		signs = chip.signs
	} else if key, e := ecdsa.ParseRawPrivateKey(elliptic.P256(), file.Signing); e != nil {
		return public, e
	} else {
		signs = &key.PublicKey
	}
	der, e := x509.MarshalPKIXPublicKey(signs)
	if e != nil {
		return public, e
	}
	key, _, e := k.encryption()
	if e != nil {
		return public, e
	}
	return publicKeys{base64url.EncodeToString(der), base64url.EncodeToString(key.PublicKey().Bytes())}, nil
}

func (k *localKeys) close() {
	k.mu.Lock()
	defer k.mu.Unlock()
	k.drop()
	k.closed = true
}

func removeKeys(scope string) error {
	e := removeChipKeys(scope)
	for _, of := range []func(string) (string, error){keyPath, secondPath} {
		path, e2 := of(scope)
		if e2 == nil {
			if e2 = os.Remove(path); errors.Is(e2, os.ErrNotExist) {
				e2 = nil
			}
		}
		e = errors.Join(e, e2)
	}
	return e
}

func signP256(key *ecdsa.PrivateKey, digest []byte) ([]byte, error) {
	r, s, e := ecdsa.Sign(rand.Reader, key, digest)
	if e != nil {
		return nil, e
	}
	signature := make([]byte, 64)
	r.FillBytes(signature[:32])
	s.FillBytes(signature[32:])
	return signature, nil
}
func validP256(public *ecdsa.PublicKey, message, signature []byte) bool {
	digest := sha256.Sum256(message)
	return len(signature) == 64 && ecdsa.Verify(public, digest[:], new(big.Int).SetBytes(signature[:32]), new(big.Int).SetBytes(signature[32:]))
}

func p256Exchange(point []byte) (*ecdh.PublicKey, error) {
	return ecdh.P256().NewPublicKey(append([]byte{4}, point...))
}
func p256Signer(point []byte) (*ecdsa.PublicKey, error) {
	return ecdsa.ParseUncompressedPublicKey(elliptic.P256(), append([]byte{4}, point...))
}
