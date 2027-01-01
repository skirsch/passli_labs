// Tests pairing.

package device

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"encoding/base64"
	"strings"
	"testing"
)

func TestLockerOpensWithItsLink(t *testing.T) {
	made, e := sealLocker(map[string]any{"type": "agent", "agent": map[string]any{"deviceName": "a<b"}})
	if e != nil {
		t.Fatal(e)
	}
	digest, _ := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(made.link, "passli:l/"))
	sealed, _ := base64.RawURLEncoding.DecodeString(made.sealed)
	block, _ := aes.NewCipher(lockerHash("key", digest))
	box, _ := cipher.NewGCM(block)
	text, e := box.Open(nil, sealed[:12], sealed[12:], []byte(made.number))
	if e != nil || len(digest) != 16 || !bytes.Equal(lockerHash("contents", text)[:16], digest) {
		t.Fatal(e, len(digest))
	}
}

func TestCodeIsDrawnWithItsMargin(t *testing.T) {
	picture, e := qrLines("passli:l/AAAAAAAAAAAAAAAAAAAAAA")
	if e != nil || !strings.Contains(picture, "█▀▀▀▀▀█") {
		t.Fatal(e, picture)
	}
}
