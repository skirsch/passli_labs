// Tests the keys in the TPM on Windows.

package device

import (
	"testing"
	"unsafe"
)

func useTestChip(*testing.T) {}

func loseTestChip(_ *testing.T, scope string) { removeChipKeys(scope) }

func TestChipKeyNeedsItsPassword(t *testing.T) {
	scope := realChip(t)
	if _, e := makeKeys(scope, true); e != nil {
		t.Fatal(e)
	}
	provider, e := chipProvider()
	if e != nil || provider == 0 {
		t.Fatal(e)
	}
	defer ncFree.Call(provider)
	other := openWithoutPassword(t, provider, chipSignName(scope))
	defer ncFree.Call(other)
	if e = signDirectly(other); e == nil {
		t.Error("the key signs without its password")
	} else {
		t.Log(e)
	}
}

func TestFailureKeepsOtherChipKeys(t *testing.T) {
	scope := realChip(t)
	if _, e := makeKeys(scope, true); e != nil {
		t.Fatal(e)
	}
	removeChipKey(chipSignName(scope))
	if _, _, e := makeChipKeys(scope); e == nil {
		t.Fatal("made over a key")
	}
	provider, _ := chipProvider()
	defer ncFree.Call(provider)
	ncFree.Call(openWithoutPassword(t, provider, chipOpenName(scope)))
	var key uintptr
	if e := ncDo("open its key", ncOpenKey, provider, uintptr(unsafe.Pointer(&key)), uintptr(unsafe.Pointer(wide(chipSignName(scope)))), 0, ncSilent); e == nil {
		t.Error("what it made is still there")
	}
}

func openWithoutPassword(t *testing.T, provider uintptr, name string) uintptr {
	var key uintptr
	if e := ncDo("open its key", ncOpenKey, provider, uintptr(unsafe.Pointer(&key)), uintptr(unsafe.Pointer(wide(name))), 0, ncSilent); e != nil {
		t.Fatal(e)
	}
	return key
}
func signDirectly(key uintptr) error {
	digest, signature, written := make([]byte, 32), make([]byte, 64), uint32(0)
	return ncDo("sign", ncSign, key, 0, uintptr(unsafe.Pointer(&digest[0])), 32, uintptr(unsafe.Pointer(&signature[0])), 64, uintptr(unsafe.Pointer(&written)), ncSilent)
}
