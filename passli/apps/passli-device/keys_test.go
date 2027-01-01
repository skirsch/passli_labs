// Tests the keys and their file.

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
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"
)

func testHome(t *testing.T) string {
	home := t.TempDir()
	t.Setenv("HOME", home)
	t.Setenv("USERPROFILE", home)
	return home
}
func testScope(t *testing.T) string {
	scope := strings.ReplaceAll(newID()+newID(), "-", "")
	t.Cleanup(func() { removeKeys(scope) })
	return scope
}

func realChip(t *testing.T) string {
	if os.Getenv("PASSLI_TPM_TEST") == "" {
		t.Skip("Set PASSLI_TPM_TEST to use this computer's security chip")
	}
	useTestChip(t)
	testHome(t)
	return testScope(t)
}

func TestKeysStay(t *testing.T) {
	for _, of := range []struct {
		kind   *keyKind
		inChip bool
	}{{olderKind, false}, {olderKind, true}, {mlKemKind, false}, {mlKemKind, true}} {
		inChip, kind := of.inChip, of.kind
		t.Run(map[bool]string{false: "file", true: "chip"}[inChip]+" "+kind.version, func(t *testing.T) {
			testHome(t)
			scope := testScope(t)
			if inChip {
				scope = realChip(t)
			}
			began := time.Now()
			public, e := makeKeysOf(kind, scope, inChip)
			if e != nil {
				t.Fatal(e)
			}
			t.Log("made and tried in", time.Since(began))
			path, _ := keyPath(scope)
			if e = CheckPrivate(path); e != nil {
				t.Fatal(e)
			}
			if file, e := (&localKeys{scope: scope}).read(); e != nil || (len(file.Signing) == 0) != inChip || file.Format != kind.format {
				t.Fatal("where the signing key is:", e)
			}
			if raw, e := base64url.DecodeString(public.Encryption); e != nil || kindOfKey(raw) != kind {
				t.Fatal("another kind of key", e)
			}
			for range 2 {
				began = time.Now()
				keys := &localKeys{scope: scope}
				if again, e := keys.public(); e != nil || again != public {
					t.Fatal("other keys after a restart", e)
				}
				t.Log("opened in", time.Since(began))
				for range 3 {
					began = time.Now()
					if e = tryKeys(keys, public); e != nil {
						t.Fatal(e)
					}
					t.Log("one signature and one opened value", time.Since(began))
				}
				keys.close()
				if _, e = keys.sign(nil); e == nil {
					t.Error("closed keys sign")
				}
			}
			if _, e = makeKeys(scope, inChip); !os.IsExist(e) {
				t.Error("made again:", e)
			}
			if again, e := (&localKeys{scope: scope}).public(); e != nil || again != public {
				t.Fatal("the refusal harmed the keys", e)
			}
			removeKeys(scope)
			if _, e = (&localKeys{scope: scope}).sign(nil); !errors.Is(e, ErrKeyGone) {
				t.Fatal("removed keys", e)
			}
		})
	}
}

func TestFileFromBefore(t *testing.T) {
	testHome(t)
	scope := testScope(t)
	path, _ := keyPath(scope)
	if e := os.MkdirAll(filepath.Dir(path), 0700); e != nil {
		t.Fatal(e)
	}
	seed, one := bytes.Repeat([]byte{7}, 32), append(make([]byte, 31), 1)
	content, e := protect([]byte(`{"format":"passli.device-keys.v1","signing":"` + base64.StdEncoding.EncodeToString(one) + `","seed":"` + base64.StdEncoding.EncodeToString(seed) + `"}`))
	if e != nil {
		t.Fatal(e)
	}
	if e = writeNew(path, content); e != nil {
		t.Fatal(e)
	}
	keys := &localKeys{scope: scope}
	public, e := keys.public()
	key, _ := hpke.MLKEM768X25519().NewPrivateKey(seed)
	if e != nil || public.Encryption != base64url.EncodeToString(key.PublicKey().Bytes()) {
		t.Fatal("another key", e)
	}
	if e = tryKeys(keys, public); e != nil {
		t.Error(e)
	}
	if now, _ := os.ReadFile(path); !bytes.Equal(now, content) {
		t.Error("changed")
	}
}

func sealFor(t *testing.T, kind *keyKind, public []byte) (enc, sealed []byte) {
	recipient, e := kind.kem().NewPublicKey(public)
	if e != nil {
		t.Fatal(e)
	}
	enc, sender, e := hpke.NewSender(recipient, kind.kdf(), hpke.AES256GCM(), []byte("info"))
	if e != nil {
		t.Fatal(e)
	}
	sealed, _ = sender.Seal([]byte("aad"), []byte("half"))
	return enc, sealed
}

func TestSecondKey(t *testing.T) {
	for _, inChip := range []bool{false, true} {
		t.Run(map[bool]string{false: "file", true: "chip"}[inChip], func(t *testing.T) {
			testHome(t)
			scope := testScope(t)
			if inChip {
				scope = realChip(t)
			}
			public, e := makeKeysOf(olderKind, scope, inChip)
			if e != nil {
				t.Fatal(e)
			}
			path, _ := keyPath(scope)
			before, _ := os.ReadFile(path)
			first, _ := base64url.DecodeString(public.Encryption)
			made := make([][]byte, 4)
			var all sync.WaitGroup
			for i := range made {
				all.Go(func() {
					keys := &localKeys{scope: scope}
					defer keys.close()
					var e error
					if made[i], e = keys.second(); e != nil {
						t.Error(e)
					}
				})
			}
			all.Wait()
			device := saved{Scope: scope, Device: "agent-x", publicKeys: public}.open()
			defer device.Close()
			shown, _ := device.Fingerprint()
			text, word, e := device.SecondKey()
			second, _ := base64url.DecodeString(text)
			if e != nil || kindOfKey(second) != mlKemKind {
				t.Fatal(e)
			}
			for _, other := range made {
				if !bytes.Equal(other, second) {
					t.Error("programs at the same time have different keys")
				}
			}
			der, _ := base64url.DecodeString(public.Signing)
			signs, _ := x509.ParsePKIXPublicKey(der)
			signature, _ := base64.StdEncoding.DecodeString(word)
			if !validP256(signs.(*ecdsa.PublicKey), keyStatement("agent-x", second), signature) {
				t.Error("the word for the second key is wrong")
			}
			for kind, key := range map[*keyKind][]byte{olderKind: first, mlKemKind: second} {
				enc, sealed := sealFor(t, kind, key)
				if opened, e := device.Unseal(enc, []byte("info"), []byte("aad"), sealed); e != nil || string(opened) != "half" {
					t.Error(kind.version, e)
				}
				if _, e := device.Unseal(enc, []byte("other"), []byte("aad"), sealed); !errors.Is(e, ErrNotForThisDevice) {
					t.Error(kind.version, e)
				}
			}
			if now, _ := os.ReadFile(path); !bytes.Equal(now, before) {
				t.Error("the first file changed")
			}
			if again, _ := device.Fingerprint(); again != shown {
				t.Error("another fingerprint")
			}
			beside, _ := secondPath(scope)
			if e = CheckPrivate(beside); e != nil {
				t.Error(e)
			}
			if inChip {
				protected, _ := os.ReadFile(beside)
				content, _ := unprotect(protected)
				var file keyFile
				if json.Unmarshal(content, &file) != nil || len(file.Seed) <= mlKemKind.seed {
					t.Error("the seed isn't sealed to the chip")
				}
			}
			damaged, _ := protect([]byte(`{"format":"other"}`))
			if e = os.WriteFile(beside, damaged, 0600); e != nil {
				t.Fatal(e)
			}
			if _, _, e = device.SecondKey(); e == nil || !strings.Contains(e.Error(), filepath.Base(beside)) {
				t.Error("damaged:", e)
			}
			if now, _ := os.ReadFile(beside); !bytes.Equal(now, damaged) {
				t.Error("replaced")
			}
			if enc, sealed := sealFor(t, olderKind, first); func() bool { _, e := device.Unseal(enc, []byte("info"), []byte("aad"), sealed); return e != nil }() {
				t.Error("the first key stopped")
			}
			if e = removeKeys(scope); e != nil {
				t.Fatal(e)
			}
			if _, _, e = device.SecondKey(); !errors.Is(e, ErrKeyGone) {
				t.Error(e)
			}
			if left, _ := os.ReadDir(filepath.Dir(path)); len(left) != 0 {
				t.Error("left:", left)
			}
		})
	}
}

func TestNewDeviceNeedsNoSecondKey(t *testing.T) {
	testHome(t)
	scope := testScope(t)
	public, e := makeKeysOf(mlKemKind, scope, false)
	if e != nil {
		t.Fatal(e)
	}
	device := saved{Scope: scope, Device: "agent-x", publicKeys: public}.open()
	defer device.Close()
	if second, word, e := device.SecondKey(); second != "" || word != "" || e != nil {
		t.Error(second, e)
	}
	if _, e = device.keys.second(); e == nil {
		t.Error("made one")
	}
}

func TestNamesOfAnMLKEMKey(t *testing.T) {
	key, e := hpke.MLKEM1024().NewPrivateKey(bytes.Repeat([]byte{7}, 64))
	if e != nil {
		t.Fatal(e)
	}
	public := key.PublicKey().Bytes()
	device := &Device{saved: saved{publicKeys: publicKeys{base64url.EncodeToString(bytes.Repeat([]byte{5}, 91)), base64url.EncodeToString(public)}}}
	if shown, e := device.Fingerprint(); e != nil || shown != "SHA256:JQc2Nd1Lpy3mBEZMqJBC6pgRtmRWOFKj/5RKnvw+o/c" {
		t.Error(shown, e)
	}
	message := keyStatement("agent-x", public)
	if sum := sha256.Sum256(message); hex.EncodeToString(sum[:]) != "caefe3760cfeb81696f51972e6c53c3bcf753c42e05b67460d33c0c7d50191ea" || !maySign(message) {
		t.Error("another statement about the key")
	}
}

func TestChipFileElsewhere(t *testing.T) {
	scope := realChip(t)
	if _, e := makeKeys(scope, true); e != nil {
		t.Fatal(e)
	}
	path, _ := keyPath(scope)
	content, _ := os.ReadFile(path)
	other := testScope(t)
	otherPath, _ := keyPath(other)
	if e := writeNew(otherPath, content); e != nil {
		t.Fatal(e)
	}
	if _, e := (&localKeys{scope: other}).public(); !errors.Is(e, ErrKeyGone) {
		t.Error("the seed opens under another name:", e)
	}
	loseTestChip(t, scope)
	_, e := (&localKeys{scope: scope}).sign([]byte("x"))
	t.Log("after the chip was cleared:", e)
	if !errors.Is(e, ErrKeyGone) {
		t.Error("no clear message for a cleared chip")
	}
}

func softwareChip(t *testing.T) *chipKeys {
	signs, e := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if e != nil {
		t.Fatal(e)
	}
	opens, e := ecdh.P256().GenerateKey(rand.Reader)
	if e != nil {
		t.Fatal(e)
	}
	return &chipKeys{signs: &signs.PublicKey, opens: opens.PublicKey(), agree: opens.ECDH, close: func() {}, sign: func(digest []byte) ([]byte, error) { return signP256(signs, digest) }}
}

func TestSealedSeed(t *testing.T) {
	for _, kind := range []*keyKind{olderKind, mlKemKind} {
		t.Run(kind.version, func(t *testing.T) { testSealedSeed(t, kind) })
	}
}
func testSealedSeed(t *testing.T, kind *keyKind) {
	keys, seed := softwareChip(t), bytes.Repeat([]byte{9}, kind.seed)
	sealed, e := sealSeed(keys, kind, "scope", seed)
	if e != nil || bytes.Contains(sealed, seed) {
		t.Fatal(e)
	}
	if opened, e := openSeed(keys, kind, "scope", sealed); e != nil || !bytes.Equal(opened, seed) {
		t.Fatal(e)
	}
	if _, e = openSeed(keys, kind, "other", sealed); !errors.Is(e, ErrKeyGone) {
		t.Error("opens for another device", e)
	}
	if _, e = openSeed(softwareChip(t), kind, "scope", sealed); !errors.Is(e, ErrKeyGone) {
		t.Error("opens in another chip", e)
	}
	for _, other := range []*keyKind{olderKind, mlKemKind} {
		if _, e = openSeed(keys, other, "scope", sealed); (e == nil) != (other == kind) {
			t.Error("opens as the seed of another kind of key", e)
		}
	}
	short, _ := sealSeed(keys, kind, "scope", seed[:16])
	if _, e = openSeed(keys, kind, "scope", short); !errors.Is(e, ErrKeyGone) {
		t.Error("opens a seed of another length", e)
	}
	busy := errors.New("busy")
	keys.agree = func(*ecdh.PublicKey) ([]byte, error) { return nil, busy }
	if _, e = openSeed(keys, kind, "scope", sealed); !errors.Is(e, busy) {
		t.Error("a busy chip looks like a lost key", e)
	}
}

func without(t *testing.T, make func(string) (string, publicKeys, error)) {
	before := makeInChip
	makeInChip = make
	t.Cleanup(func() { makeInChip = before })
}

func TestWhereNewKeysGo(t *testing.T) {
	testHome(t)
	why := &chipProblem{code: "no-right", why: "this account may not use the security chip", fix: "Run this: sudo usermod -aG tss me"}
	without(t, func(string) (string, publicKeys, error) { return "", publicKeys{}, why })
	s, place, e := makeDevice(saved{Scope: testScope(t)})
	if e != nil || s.KeyPlace != "file" || s.keyWhy != "no-right" || s.KeyStore != "" || place != "The keys of this device are kept in a file, because this account may not use the security chip. Run this: sudo usermod -aG tss me" {
		t.Error(s.KeyPlace, place, e)
	}
	without(t, func(string) (string, publicKeys, error) { t.Error("the chip was used"); return "", publicKeys{}, why })
	if s, place, e = makeDevice(saved{Scope: testScope(t), KeyStore: inFile}); e != nil || s.KeyPlace != "file" || s.keyWhy != "chosen" || !strings.Contains(place, "as you chose") {
		t.Error(s.KeyPlace, place, e)
	}
}

func TestDamagedFileIsNotReplaced(t *testing.T) {
	testHome(t)
	scope := testScope(t)
	if _, e := makeKeys(scope, false); e != nil {
		t.Fatal(e)
	}
	path, _ := keyPath(scope)
	damaged, _ := protect([]byte(`{"format":"other"}`))
	if e := os.WriteFile(path, damaged, 0600); e != nil {
		t.Fatal(e)
	}
	if _, e := (&localKeys{scope: scope}).sign(nil); e == nil || errors.Is(e, ErrKeyGone) || !strings.Contains(e.Error(), filepath.Base(path)) {
		t.Error(e)
	}
	if now, _ := os.ReadFile(path); !bytes.Equal(now, damaged) {
		t.Error("changed")
	}
}

func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == "device" {
		if os.Getenv("PASSLI_TEST_KEYS_BREAK") != "" && len(os.Args) > 3 && os.Args[3] == "serve" {
			os.Exit(1)
		}
		os.Exit(Command(os.Args[2:], os.Stdin, os.Stdout, os.Stderr))
	}
	os.Exit(m.Run())
}

func TestKeysInAnotherProgram(t *testing.T) {
	for _, kind := range []*keyKind{olderKind, mlKemKind} {
		t.Run(kind.version, func(t *testing.T) { testKeysInAnotherProgram(t, kind) })
	}
}
func testKeysInAnotherProgram(t *testing.T, kind *keyKind) {
	testHome(t)
	scope := testScope(t)
	public, e := makeKeysOf(kind, scope, false)
	if e != nil {
		t.Fatal(e)
	}
	program, _ := os.Executable()
	keys := &windowsKeys{program: program, scope: scope}
	defer keys.close()
	request, e := signRequest(func(message []byte) ([]byte, error) {
		signature, e := keys.sign(message)
		if e != nil {
			t.Fatal(e)
		}
		return signature, nil
	}, "ab12/agent-x", "GET", "/v1/me", nil)
	if e != nil || request.header.Get("Signature") == "" {
		t.Fatal(e)
	}
	raw, _ := base64url.DecodeString(public.Encryption)
	if _, e = keys.sign(keyStatement("agent-x", raw)); e != nil {
		t.Error(e)
	}
	good := "\"@method\": GET\n\"@target-uri\": https://api.passli.app/v1/me\n\"content-digest\": "
	for _, other := range []string{"", testMessage, good, strings.Replace(good, "api.passli.app", "example.com", 1) + `x;tag="passli-v1"`, "x" + good} {
		if _, e = keys.sign([]byte(other)); e == nil {
			t.Errorf("signs %q", other)
		}
	}
	enc, sealed := sealFor(t, kind, raw)
	if opened, e := keys.unseal(enc, []byte("info"), []byte("aad"), sealed); e != nil || string(opened) != "half" {
		t.Error(string(opened), e)
	}
	if _, e = keys.unseal(enc, []byte("other"), []byte("aad"), sealed); !errors.Is(e, ErrNotForThisDevice) {
		t.Error(e)
	}
	if second, e := keys.second(); (e == nil) != (kind == olderKind) {
		t.Error("the second key:", e)
	} else if e == nil {
		if _, e = keys.sign(keyStatement("agent-x", second)); e != nil {
			t.Error(e)
		}
		enc, sealed := sealFor(t, mlKemKind, second)
		if opened, e := keys.unseal(enc, []byte("info"), []byte("aad"), sealed); e != nil || string(opened) != "half" {
			t.Error("for the second key:", e)
		}
	}
	keys.cmd.Process.Kill()
	if _, e = keys.sign(keyStatement("agent-x", nil)); e != nil {
		t.Error("after its end:", e)
	}
	removeKeys(scope)
	if _, e = keys.sign(keyStatement("agent-x", nil)); !errors.Is(e, ErrKeyGone) {
		t.Error(e)
	}
	if path, _ := keyPath(scope); func() bool { _, e := os.Lstat(path); return e == nil }() {
		t.Error("made new keys in silence")
	}
	t.Setenv("PASSLI_TEST_KEYS_BREAK", "1")
	broken := &windowsKeys{program: program, scope: scope}
	defer broken.close()
	if _, e = broken.sign(keyStatement("agent-x", nil)); e == nil || errors.Is(e, ErrKeyGone) {
		t.Error("a program that doesn't start:", e)
	}
	if e = serveKeys(broken, strings.NewReader("x\n{}\n"), io.Discard); e != nil {
		t.Error(e)
	}
}
