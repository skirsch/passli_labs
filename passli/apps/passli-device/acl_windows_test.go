// Tests who may read the key file on Windows.

package device

import (
	"golang.org/x/sys/windows"
	"testing"
)

func TestReadOnlyMaskAllowsOnlyReading(t *testing.T) {
	for _, mask := range []windows.ACCESS_MASK{0x001200A9, 0x00120089, windows.GENERIC_READ, windows.GENERIC_READ | windows.GENERIC_EXECUTE} {
		if !readOnlyMask(mask) {
			t.Fatalf("read mask %#x refused", mask)
		}
	}
	for _, mask := range []windows.ACCESS_MASK{0x2, 0x4, 0x100, 0x10000, 0x40000, 0x80000, 0x1F01FF, 0x001301BF, windows.GENERIC_WRITE, windows.GENERIC_ALL} {
		if readOnlyMask(mask) {
			t.Fatalf("mask %#x with write rights accepted", mask)
		}
	}
}
