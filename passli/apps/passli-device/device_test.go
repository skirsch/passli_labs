// Tests pairing and requests.

package device

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

func testDevice(t *testing.T, as string, address string) *Device {
	t.Helper()
	s := saved{Version: 1, Account: "ab12", Device: "agent-x", Name: "me on test", Scope: testScope(t), Service: address, KeyStore: inFile}
	s, _, e := makeDevice(s)
	if e == nil {
		e = s.write(as)
	}
	if e != nil {
		t.Fatal(e)
	}
	d, e := Open(as)
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(d.Close)
	return d
}

func TestDeviceOfThisAccount(t *testing.T) {
	testHome(t)
	if _, e := Open(""); !errors.Is(e, ErrNotPaired) {
		t.Fatal(e)
	}
	var seen []*http.Request
	answer := func(w http.ResponseWriter) { io.WriteString(w, `{}`) }
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { seen = append(seen, r); answer(w) }))
	defer server.Close()
	d := testDevice(t, "", server.URL)
	other := testDevice(t, "release-tools", server.URL)
	if d.PublicKey() == other.PublicKey() {
		t.Fatal("two devices have one key")
	}
	if paired, e := d.Paired(t.Context()); !paired || e != nil || !strings.Contains(seen[0].Header.Get("Signature-Input"), `keyid="ab12/agent-x"`) {
		t.Fatal(paired, e)
	}
	for code, removed := range map[string]bool{"pairing_ended": true, "logged_out": false, "server_error": false} {
		answer = func(w http.ResponseWriter) {
			w.WriteHeader(401)
			io.WriteString(w, `{"code":"`+code+`","detail":"No."}`)
		}
		if paired, e := d.Paired(t.Context()); paired || (e == nil) != removed {
			t.Error(code, paired, e)
		}
	}
	answer = func(w http.ResponseWriter) { w.Header().Set("Location", "http://127.0.0.1:1/"); w.WriteHeader(307) }
	var refused *Refused
	if _, e := d.Do(t.Context(), "POST", "/v1/ssh/agent", []byte("{}")); !errors.As(e, &refused) || refused.Status != 307 {
		t.Error(e)
	}
	if _, e := d.Do(t.Context(), "GET", "/api/x", nil); e == nil {
		t.Error("another path")
	}
	if e := Forget(""); e != nil {
		t.Fatal(e)
	}
	if _, e := Open(""); !errors.Is(e, ErrNotPaired) {
		t.Error(e)
	}
	if _, e := other.Do(t.Context(), "GET", "/v1/me", nil); !errors.As(e, &refused) {
		t.Error("the separate device went too:", e)
	}
}

func TestSettingsOfADevice(t *testing.T) {
	testHome(t)
	d := testDevice(t, "", "")
	path, _ := settingsPath("")
	for _, change := range [][2]string{{`"version": 1`, `"version": 2`}, {d.Scope, "../../other"}, {`"keyPlace": "file"`, `"keyPlace": "x"`}, {`"keyPlace"`, `"service": "https://example.com", "keyPlace"`}} {
		b, _ := os.ReadFile(path)
		if e := os.WriteFile(path, bytes.Replace(b, []byte(change[0]), []byte(change[1]), 1), 0600); e != nil {
			t.Fatal(e)
		}
		if _, e := Open(""); e == nil || errors.Is(e, ErrNotPaired) {
			t.Error(change, e)
		}
		os.WriteFile(path, b, 0600)
	}
	for _, name := range []string{"../x", "A", "a/b", "-a", strings.Repeat("a", 41)} {
		if _, e := Open(name); e == nil || errors.Is(e, ErrNotPaired) {
			t.Error(name, e)
		}
	}
	for _, wish := range []Wish{{Service: "https://example.com"}, {Service: "http://127.0.0.1:1.example.com"}, {KeyStore: "tpm"}, {As: "../x"}} {
		if _, e := Pair(t.Context(), wish); e == nil {
			t.Error(wish)
		}
	}
}

func TestFailedPairingChangesNothing(t *testing.T) {
	home := testHome(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			io.WriteString(w, `{"state":"declined"}`)
			return
		}
		io.WriteString(w, `{}`)
	}))
	defer server.Close()
	before := testDevice(t, "", server.URL)
	var out bytes.Buffer
	_, e := Pair(context.Background(), Wish{Service: server.URL, KeyStore: inFile, Out: &out})
	if e == nil || !strings.Contains(e.Error(), "Declined") || !strings.Contains(out.String(), "passli:l/") {
		t.Fatal(e, out.String())
	}
	if again, e := Open(""); e != nil || again.PublicKey() != before.PublicKey() {
		t.Error(e)
	}
	if left, _ := os.ReadDir(home + "/.passli/devices"); len(left) != 1 {
		t.Error(left)
	}
}

func TestNewPairingOnlyWhenTheOldOneIsOver(t *testing.T) {
	testHome(t)
	status, code, codes := 200, "", 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/v1/me" {
			codes++
			w.WriteHeader(403)
			return
		}
		w.WriteHeader(status)
		io.WriteString(w, `{"code":"`+code+`"}`)
	}))
	defer server.Close()
	first := testDevice(t, "", server.URL)
	try := func() (bool, error) {
		codes = 0
		d, before, e := Ensure(t.Context(), Wish{Service: server.URL, KeyStore: inFile, Out: io.Discard})
		if e == nil {
			d.Close()
		}
		return before, e
	}
	if before, e := try(); !before || e != nil || codes != 0 {
		t.Error("a pairing that works:", e, codes)
	}
	for _, unclear := range []struct {
		status int
		code   string
	}{{503, ""}, {401, "logged_out"}, {401, "invalid_signature"}, {429, "slowed_down"}} {
		status, code = unclear.status, unclear.code
		if _, e := try(); e == nil || codes != 0 {
			t.Error(unclear, e, codes)
		}
	}
	status, code = 401, "pairing_ended"
	if _, e := try(); e == nil || codes == 0 {
		t.Error("removed in Passli:", e)
	}
	status = 200
	removeKeys(first.Scope)
	if _, e := try(); e == nil || codes == 0 {
		t.Error("lost keys:", e)
	}
	path, _ := settingsPath("")
	if e := os.WriteFile(path, []byte("{"), 0o600); e != nil {
		t.Fatal(e)
	}
	if _, e := try(); e == nil || codes != 0 {
		t.Error("damaged settings:", e, codes)
	}
}

func TestUnconfirmedRequestIsSentAgainAsItWas(t *testing.T) {
	var seen []string
	confirms := 2
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = append(seen, r.Header.Get("Signature"))
		w.Header().Set("Content-Type", "application/json")
		switch {
		case len(seen) == confirms:
			_, _ = w.Write([]byte(`{"done":true}`))
		case len(seen) == 2:
			w.WriteHeader(409)
			_, _ = w.Write([]byte(`{"code":"in_progress","reason":"REQUEST_NONCE_USED","detail":"x"}`))
		default:
			w.WriteHeader(503)
			_, _ = w.Write([]byte(`{"code":"unavailable","detail":"It is not known whether the request was done. Send exactly the same request again, with the same signature."}`))
		}
	}))
	defer server.Close()
	d := testDevice(t, "", server.URL)
	if answer, e := d.Do(t.Context(), "POST", "/v1/ssh/agent", []byte("{}")); e != nil || string(answer) != `{"done":true}` || len(seen) != 2 || seen[0] != seen[1] {
		t.Fatal(string(answer), e, seen)
	}
	seen, confirms = nil, -1
	_, e := d.Do(t.Context(), "POST", "/v1/ssh/agent", []byte("{}"))
	var refused *Refused
	if !errors.As(e, &refused) || !refused.Unknown || !refused.StillOpen() || strings.Contains(e.Error(), "Send exactly") || len(seen) != repeats+1 {
		t.Fatal(e, len(seen))
	}
}

func TestPermissionsLink(t *testing.T) {
	if link := PermissionsLink("abc_-1:2&x"); link != "https://passli.app/?page=Paired-devices-and-apps&device=abc_-1%3A2%26x" {
		t.Fatal(link)
	}
}
