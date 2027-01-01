// Keys in the Secure Enclave of a Mac.

package device

import (
	"crypto/ecdh"
	"encoding/asn1"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"sync"
	"unsafe"

	"github.com/ebitengine/purego"
)

type (
	cfRef uintptr
	apple struct {
		release         func(cfRef)
		data            func(cfRef, *byte, int) cfRef
		dataBytes       func(cfRef) uintptr
		dataLength      func(cfRef) int
		number          func(cfRef, int, *int32) cfRef
		text            func(cfRef, string, uint32) cfRef
		dictionary      func(cfRef, int, uintptr, uintptr) cfRef
		set             func(cfRef, cfRef, cfRef)
		get             func(cfRef, cfRef) cfRef
		errorCode       func(cfRef) int
		accessControl   func(cfRef, cfRef, uint64, *cfRef) cfRef
		createKey       func(cfRef, *cfRef) cfRef
		keyFromData     func(cfRef, cfRef, *cfRef) cfRef
		attributes      func(cfRef) cfRef
		publicKey       func(cfRef) cfRef
		external        func(cfRef, *cfRef) cfRef
		sign            func(cfRef, cfRef, cfRef, *cfRef) cfRef
		exchange        func(cfRef, cfRef, cfRef, cfRef, *cfRef) cfRef
		keyCB, valueCB  uintptr
		no              cfRef
		keyType, ec     cfRef
		keySize         cfRef
		keyClass        cfRef
		private, public cfRef
		tokenID         cfRef
		enclave         cfRef
		tokenObject     cfRef
		privateAttrs    cfRef
		permanent       cfRef
		access          cfRef
		afterUnlock     cfRef
		ecdsa, ecdh     cfRef
	}
)

const cfUTF8, cfInt32, privateKeyUsage = 0x08000100, 3, 1 << 30
const errSecInteractionNotAllowed = -25308

var loadApple = sync.OnceValues(func() (a *apple, e error) {
	defer func() {
		if r := recover(); r != nil {
			e = fmt.Errorf("this macOS lacks something that the security chip needs: %v", r)
		}
	}()
	cf, e := purego.Dlopen("/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation", purego.RTLD_NOW|purego.RTLD_GLOBAL)
	if e != nil {
		return nil, e
	}
	security, e := purego.Dlopen("/System/Library/Frameworks/Security.framework/Security", purego.RTLD_NOW|purego.RTLD_GLOBAL)
	if e != nil {
		return nil, e
	}
	a = &apple{}
	for _, f := range []struct {
		f       any
		library uintptr
		name    string
	}{{&a.release, cf, "CFRelease"}, {&a.data, cf, "CFDataCreate"}, {&a.dataBytes, cf, "CFDataGetBytePtr"}, {&a.dataLength, cf, "CFDataGetLength"},
		{&a.number, cf, "CFNumberCreate"}, {&a.text, cf, "CFStringCreateWithCString"}, {&a.dictionary, cf, "CFDictionaryCreateMutable"},
		{&a.set, cf, "CFDictionarySetValue"}, {&a.get, cf, "CFDictionaryGetValue"}, {&a.errorCode, cf, "CFErrorGetCode"},
		{&a.accessControl, security, "SecAccessControlCreateWithFlags"}, {&a.createKey, security, "SecKeyCreateRandomKey"},
		{&a.keyFromData, security, "SecKeyCreateWithData"}, {&a.attributes, security, "SecKeyCopyAttributes"},
		{&a.publicKey, security, "SecKeyCopyPublicKey"}, {&a.external, security, "SecKeyCopyExternalRepresentation"},
		{&a.sign, security, "SecKeyCreateSignature"}, {&a.exchange, security, "SecKeyCopyKeyExchangeResult"}} {
		purego.RegisterLibFunc(f.f, f.library, f.name)
	}
	address := func(library uintptr, name string) uintptr {
		symbol, e := purego.Dlsym(library, name)
		if e != nil {
			panic(e)
		}
		return symbol
	}
	a.keyCB, a.valueCB = address(cf, "kCFTypeDictionaryKeyCallBacks"), address(cf, "kCFTypeDictionaryValueCallBacks")
	a.no = constant(address(cf, "kCFBooleanFalse"))
	for _, c := range []struct {
		value *cfRef
		name  string
	}{{&a.keyType, "kSecAttrKeyType"}, {&a.ec, "kSecAttrKeyTypeECSECPrimeRandom"}, {&a.keySize, "kSecAttrKeySizeInBits"}, {&a.keyClass, "kSecAttrKeyClass"},
		{&a.private, "kSecAttrKeyClassPrivate"}, {&a.public, "kSecAttrKeyClassPublic"}, {&a.tokenID, "kSecAttrTokenID"}, {&a.enclave, "kSecAttrTokenIDSecureEnclave"},
		{&a.privateAttrs, "kSecPrivateKeyAttrs"}, {&a.permanent, "kSecAttrIsPermanent"}, {&a.access, "kSecAttrAccessControl"},
		{&a.afterUnlock, "kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly"}, {&a.ecdsa, "kSecKeyAlgorithmECDSASignatureDigestX962SHA256"}, {&a.ecdh, "kSecKeyAlgorithmECDHKeyExchangeStandard"}} {
		*c.value = constant(address(security, c.name))
	}
	a.tokenObject = a.text(0, "toid", cfUTF8)
	return a, nil
})

func constant(symbol uintptr) cfRef { return **(**cfRef)(unsafe.Pointer(&symbol)) }

type objects struct {
	a    *apple
	made []cfRef
}

func (o *objects) keep(r cfRef) cfRef {
	if r != 0 {
		o.made = append(o.made, r)
	}
	return r
}
func (o *objects) free() {
	for _, r := range o.made {
		o.a.release(r)
	}
}
func (o *objects) bytes(b []byte) cfRef {
	if len(b) == 0 {
		return o.keep(o.a.data(0, nil, 0))
	}
	return o.keep(o.a.data(0, &b[0], len(b)))
}
func (o *objects) read(data cfRef) []byte {
	pointer := o.a.dataBytes(data)
	return append([]byte(nil), unsafe.Slice(*(**byte)(unsafe.Pointer(&pointer)), o.a.dataLength(data))...)
}
func (o *objects) table(pairs ...cfRef) cfRef {
	d := o.keep(o.a.dictionary(0, 0, o.a.keyCB, o.a.valueCB))
	for n := 0; n < len(pairs); n += 2 {
		o.a.set(d, pairs[n], pairs[n+1])
	}
	return d
}
func (o *objects) failed(doing string, e cfRef) error {
	code := 0
	if o.keep(e) != 0 {
		code = o.a.errorCode(e)
	}
	return &enclaveError{doing, code}
}

type enclaveError struct {
	doing string
	code  int
}

func (e *enclaveError) Error() string {
	if e.code == errSecInteractionNotAllowed {
		return "macOS makes no key in the Secure Enclave for an account that is signed in only over the network"
	}
	return fmt.Sprintf("this Mac could not %s in its Secure Enclave (%d)", e.doing, e.code)
}

type enclaveKey struct {
	Key    []byte `json:"key"`
	Public []byte `json:"public"`
}
type enclaveSaved struct {
	Signs enclaveKey `json:"signs"`
	Opens enclaveKey `json:"opens"`
}

func keyRefused(e error) error {
	var status *enclaveError
	if errors.As(e, &status) && status.code == errSecInteractionNotAllowed {
		return errors.New("This Mac's keys can be used once somebody has signed in after the start")
	}
	if a, failed := loadApple(); failed == nil {
		if _, failed = makeEnclaveKey(a); failed == nil {
			return fmt.Errorf("%w (%v)", ErrKeyGone, e)
		}
	}
	return e
}

func makeEnclaveKey(a *apple) (enclaveKey, error) {
	o := &objects{a: a}
	defer o.free()
	var failure cfRef
	access := o.keep(a.accessControl(0, a.afterUnlock, privateKeyUsage, &failure))
	if access == 0 {
		return enclaveKey{}, o.failed("make a key", failure)
	}
	size := int32(256)
	key := o.keep(a.createKey(o.table(a.keyType, a.ec, a.keySize, o.keep(a.number(0, cfInt32, &size)), a.tokenID, a.enclave,
		a.privateAttrs, o.table(a.permanent, a.no, a.access, access)), &failure))
	if key == 0 {
		return enclaveKey{}, o.failed("make a key", failure)
	}
	attributes := o.keep(a.attributes(key))
	if attributes == 0 || a.get(attributes, a.tokenObject) == 0 {
		return enclaveKey{}, &enclaveError{"give the encrypted key", 0}
	}
	public := o.keep(a.publicKey(key))
	if public == 0 {
		return enclaveKey{}, &enclaveError{"give the public key", 0}
	}
	external := o.keep(a.external(public, &failure))
	if external == 0 {
		return enclaveKey{}, o.failed("give the public key", failure)
	}
	point := o.read(external)
	if len(point) != 65 {
		return enclaveKey{}, &enclaveError{"give the public key", 0}
	}
	return enclaveKey{o.read(a.get(attributes, a.tokenObject)), point[1:]}, nil
}

func (k enclaveKey) use(do func(a *apple, o *objects, key cfRef) error) error {
	a, e := loadApple()
	if e != nil {
		return e
	}
	o := &objects{a: a}
	defer o.free()
	var failure cfRef
	saved := o.bytes(k.Key)
	key := o.keep(a.keyFromData(saved, o.table(a.keyType, a.ec, a.keyClass, a.private, a.tokenID, a.enclave, a.tokenObject, saved), &failure))
	if key == 0 {
		return keyRefused(o.failed("open its key", failure))
	}
	return do(a, o, key)
}

func chipHere() error {
	a, e := loadApple()
	if e == nil {
		_, e = makeEnclaveKey(a)
	}
	var status *enclaveError
	if errors.As(e, &status) && status.code == -4 {
		return &chipProblem{code: "no-chip", why: "this Mac has no Secure Enclave"}
	}
	if status != nil && status.code == errSecInteractionNotAllowed {
		return &chipProblem{code: "no-right", why: status.Error()}
	}
	return e
}

func makeChipKeys(scope string) ([]byte, *chipKeys, error) {
	if e := chipHere(); e != nil {
		return nil, nil, e
	}
	a, e := loadApple()
	if e != nil {
		return nil, nil, e
	}
	var saved enclaveSaved
	if saved.Signs, e = makeEnclaveKey(a); e == nil {
		saved.Opens, e = makeEnclaveKey(a)
	}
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

func openChipKeys(_ string, content []byte) (*chipKeys, error) {
	var saved enclaveSaved
	if json.Unmarshal(content, &saved) != nil {
		return nil, errors.New("Invalid file about this computer's keys")
	}
	keys := &chipKeys{close: func() {}}
	var e error
	if keys.signs, e = p256Signer(saved.Signs.Public); e == nil {
		keys.opens, e = p256Exchange(saved.Opens.Public)
	}
	if e != nil {
		return nil, errors.New("Invalid file about this computer's keys")
	}
	keys.sign = func(digest []byte) (signature []byte, e error) {
		e = saved.Signs.use(func(a *apple, o *objects, key cfRef) error {
			var failure cfRef
			made := o.keep(a.sign(key, a.ecdsa, o.bytes(digest), &failure))
			if made == 0 {
				return keyRefused(o.failed("sign", failure))
			}
			var both struct{ R, S *big.Int }
			if _, e := asn1.Unmarshal(o.read(made), &both); e != nil || both.R.Sign() < 0 || both.S.Sign() < 0 || both.R.BitLen() > 256 || both.S.BitLen() > 256 {
				return &enclaveError{"sign", 0}
			}
			signature = make([]byte, 64)
			both.R.FillBytes(signature[:32])
			both.S.FillBytes(signature[32:])
			return nil
		})
		return signature, e
	}
	keys.agree = func(other *ecdh.PublicKey) (z []byte, e error) {
		e = saved.Opens.use(func(a *apple, o *objects, key cfRef) error {
			var failure cfRef
			peer := o.keep(a.keyFromData(o.bytes(other.Bytes()), o.table(a.keyType, a.ec, a.keyClass, a.public), &failure))
			if peer == 0 {
				return o.failed("read a key", failure)
			}
			shared := o.keep(a.exchange(key, a.ecdh, peer, o.table(), &failure))
			if shared == 0 {
				return keyRefused(o.failed("open a seal", failure))
			}
			if z = o.read(shared); len(z) != 32 {
				return &enclaveError{"open a seal", 0}
			}
			return nil
		})
		return z, e
	}
	return keys, nil
}

func removeChipKeys(string) error { return nil }
