// Tests the header that opens the account.

package device

import (
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"testing"
	"time"
)

func TestOpeningKeyIsSentBesideEveryRequest(t *testing.T) {
	secret := make([]byte, 32)
	for i := range secret {
		secret[i] = byte(i)
	}
	if got := openingValue(secret, "ab12", time.Unix(openingWeek*2900, 0)); got != "2900:oXBngOIknkrS7rbM5atYPSK-4H9M-xg6eB3mnJW6T-M,2899:qRRbKLSXDIHzqraMBEE9i09Z81nwdWonXtM9zsUdcPU" {
		t.Fatal(got)
	}
	testHome(t)
	var seen []string
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		seen = append(seen, r.Header.Get(openingHeader))
		io.WriteString(w, `{}`)
	}))
	defer server.Close()
	d, other := testDevice(t, "", server.URL), testDevice(t, "release-tools", server.URL)
	for _, from := range []*Device{d, d, other} {
		if _, e := from.Do(t.Context(), "GET", "/v1/me", nil); e != nil {
			t.Fatal(e)
		}
	}
	if seen[0] == "" || seen[0] != seen[1] || seen[0] == seen[2] {
		t.Fatal(seen)
	}
	path, e := d.openingPath()
	if e == nil {
		e = CheckPrivate(path)
	}
	if e != nil {
		t.Fatal(e)
	}
	if e = os.WriteFile(path, []byte("short"), 0600); e != nil {
		t.Fatal(e)
	}
	if _, e = d.Do(t.Context(), "GET", "/v1/me", nil); e != nil || seen[3] == "" || seen[3] == seen[0] {
		t.Fatal(e, seen[3])
	}
	if e = os.Remove(path); e == nil {
		e = os.Mkdir(path, 0700)
	}
	if e != nil {
		t.Fatal(e)
	}
	if _, e = d.Do(t.Context(), "GET", "/v1/me", nil); e != nil || seen[4] != "" {
		t.Fatal(e, seen[4])
	}
	if e = d.removeKeys(); e != nil {
		t.Fatal(e)
	}
	if _, e = os.Lstat(path); !os.IsNotExist(e) {
		t.Fatal("the secret stayed", e)
	}
}
