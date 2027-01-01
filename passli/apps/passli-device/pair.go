// Pairs this computer with a QR code.

package device

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdsa"
	"crypto/rand"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os/user"
	"runtime"
	"strings"
	"time"
)

type Wish struct {
	As        string
	Name      string
	Label     string
	KeyStore  string
	Grants    json.RawMessage
	Service   string
	Out       io.Writer
	Transport http.RoundTripper
}

var errCodeExpired = errors.New("Nobody scanned the code in time")

type locker struct{ number, sealed, link string }

func lockerHash(label string, b []byte) []byte {
	h := sha256.Sum256(append([]byte("passli-locker-"+label+"-v1:"), b...))
	return h[:]
}

func sealLocker(contents map[string]any) (locker, error) {
	random := make([]byte, 44)
	if _, e := rand.Read(random); e != nil {
		return locker{}, e
	}
	contents["version"], contents["random"] = 1, base64url.EncodeToString(random[:32])
	text, e := json.Marshal(contents)
	if e != nil {
		return locker{}, e
	}
	digest := lockerHash("contents", text)[:16]
	number := base64url.EncodeToString(lockerHash("number", digest))
	block, e := aes.NewCipher(lockerHash("key", digest))
	if e != nil {
		return locker{}, e
	}
	box, e := cipher.NewGCM(block)
	if e != nil {
		return locker{}, e
	}
	iv := random[32:]
	return locker{number: number, sealed: base64url.EncodeToString(box.Seal(append([]byte(nil), iv...), iv, text, []byte(number))), link: "passli:l/" + base64url.EncodeToString(digest)}, nil
}

func defaultName() (string, error) {
	computer, e := ComputerName()
	if e != nil || computer == "" {
		return "", errors.New("Cannot identify this computer")
	}
	account, e := user.Current()
	if e != nil {
		return computer, nil
	}
	name := account.Username[strings.LastIndex(account.Username, `\`)+1:] + " on " + computer
	return string([]rune(name)[:min(100, len([]rune(name)))]), nil
}

func Pair(ctx context.Context, wish Wish) (*Device, error) {
	if _, e := settingsPath(wish.As); e != nil {
		return nil, e
	}
	if wish.Service != "" && !thisComputer(wish.Service) {
		return nil, errors.New("Another service must be on this computer: http://127.0.0.1 with a port")
	}
	if wish.KeyStore != "" && wish.KeyStore != inFile {
		return nil, errors.New(`The key store is "software" for a file, or nothing`)
	}
	if wish.Name == "" {
		name, e := defaultName()
		if e != nil {
			return nil, e
		}
		wish.Name = name
	}
	if len(wish.Grants) == 0 {
		wish.Grants = json.RawMessage("[]")
	}
	old, oldErr := read(wish.As)
	if oldErr == nil && wish.KeyStore == "" {
		wish.KeyStore = old.KeyStore
	}
	random := make([]byte, 32)
	if _, e := rand.Read(random); e != nil {
		return nil, e
	}
	s := saved{Version: 1, Device: "agent-" + newID(), Name: wish.Name, KeyStore: wish.KeyStore, Service: wish.Service, Scope: fmt.Sprintf("%x", random)}
	dir, e := folder()
	if e == nil {
		if e = SecureDirectory(dir); e == nil {
			LeaveOutOfBackups(dir)
		}
	}
	if e != nil {
		return nil, e
	}
	s, place, e := makeDevice(s)
	if e != nil {
		return nil, e
	}
	d := s.open()
	d.Transport = wish.Transport
	fmt.Fprint(wish.Out, "\r\n", place, "\r\n")
	for shown := 0; ; shown++ {
		if e = d.pair(ctx, wish); !errors.Is(e, errCodeExpired) || shown == 4 {
			break
		}
		fmt.Fprint(wish.Out, "That code has expired. Here is a new one.\r\n")
	}
	if e == nil {
		old, oldErr = read(wish.As)
		if e = d.saved.write(wish.As); e != nil {
			e = fmt.Errorf("Paired, but it could not be saved, so remove %q in Passli and pair again: %w", wish.Name, e)
		}
	}
	if e != nil {
		d.Close()
		s.removeKeys()
		return nil, e
	}
	if oldErr == nil {
		old.removeKeys()
		fmt.Fprintf(wish.Out, "The device from before, %q, no longer works here. Remove it in Passli under Paired devices.\r\n", old.Name)
	} else if !errors.Is(oldErr, ErrNotPaired) {
		fmt.Fprint(wish.Out, "The settings from before could not be read. If Passli lists an older device of this computer, remove it there.\r\n")
	}
	return d, nil
}

func Ensure(ctx context.Context, wish Wish) (d *Device, before bool, e error) {
	d, e = Open(wish.As)
	if e == nil {
		d.Transport = wish.Transport
		if before, e = d.Paired(ctx); before {
			return d, true, nil
		}
		d.Close()
		if e != nil && !errors.Is(e, ErrKeyGone) {
			return nil, false, e
		}
	} else if !errors.Is(e, ErrNotPaired) {
		return nil, false, fmt.Errorf("The settings of this account's paired device can't be used, so nothing was changed. To replace it, pair with --again: %w", e)
	}
	d, e = Pair(ctx, wish)
	return d, false, e
}

type jwk struct {
	Kind  string `json:"kty"`
	Curve string `json:"crv"`
	X     string `json:"x"`
	Y     string `json:"y"`
}

func (d *Device) unpaired() (id string, key jwk, e error) {
	der, e := base64url.DecodeString(d.PublicKey())
	if e != nil {
		return "", key, e
	}
	public, e := x509.ParsePKIXPublicKey(der)
	if e != nil {
		return "", key, e
	}
	point, e := public.(*ecdsa.PublicKey).Bytes()
	if e != nil {
		return "", key, e
	}
	return "key:" + base64url.EncodeToString(point), jwk{"EC", "P-256", base64url.EncodeToString(point[1:33]), base64url.EncodeToString(point[33:])}, nil
}

func (d *Device) pair(ctx context.Context, wish Wish) error {
	keyID, public, e := d.unpaired()
	if e != nil {
		return e
	}
	encryption, e := base64url.DecodeString(d.EncryptionKey())
	if e != nil {
		return e
	}
	statement, e := d.keys.sign(keyStatement(d.Device, encryption))
	if e != nil {
		return e
	}
	d.Statement = base64.StdEncoding.EncodeToString(statement)
	if wish.Label == "" {
		wish.Label = "Main key"
	}
	agent := map[string]any{"deviceId": d.Device, "deviceName": wish.Name, "agentKind": "api", "keyLabel": wish.Label, "signingPublicKey": public, "encryptionPublicKey": d.EncryptionKey(), "grants": wish.Grants, "unusedDays": nil, "endsAt": nil}
	agent["keyPlace"], agent["keyChip"] = d.KeyPlace, "TPM"
	if runtime.GOOS == "darwin" {
		agent["keyChip"] = "Secure Enclave"
	}
	if !d.InChip() {
		agent["keyReason"] = d.keyWhy
	}
	box, e := sealLocker(map[string]any{"type": "agent", "agent": agent})
	if e != nil {
		return e
	}
	path := "/v1/lockers/" + box.number
	call := func(ctx context.Context, method, path string, body []byte, out any) error {
		request, e := signRequest(d.keys.sign, keyID, method, path, body)
		if e != nil {
			return e
		}
		answer, e := sendSurely(ctx, d.Transport, d.Origin(), request)
		if e != nil || out == nil {
			return e
		}
		return json.Unmarshal(answer, out)
	}
	if e = call(ctx, "PUT", path, []byte(`{"sealed":"`+box.sealed+`"}`), nil); e != nil {
		return e
	}
	takeBack := func() bool {
		clean, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		var refused *Refused
		return errors.As(call(clean, "DELETE", path, nil, nil), &refused) && refused.Status == http.StatusConflict
	}
	picture, e := qrLines(box.link)
	if e != nil {
		takeBack()
		return e
	}
	fmt.Fprint(wish.Out, "\r\nPair ", wish.Name, " with Passli: scan this with the Passli app and approve.\r\n\r\n", picture, "\r\nOr open this link on your phone: ", box.link, "\r\n",
		"If your phone says to update Passli, update the app there, then scan again.\r\n")
	read := func(state *lockerState) error { return call(ctx, "GET", path, nil, state) }
	if e = d.awaitLocker(ctx, read, func() { fmt.Fprint(wish.Out, "Scanned. Approve on your phone.\r\n") }); e != nil && !takeBack() {
		return e
	}
	ctx, stop := context.WithTimeout(context.Background(), time.Minute)
	defer stop()
	var done struct {
		Account struct {
			ID   string `json:"id"`
			Name string `json:"name"`
		} `json:"account"`
		Agent struct {
			ID string `json:"id"`
		} `json:"agent"`
	}
	var again Pace
	for tries := 1; ; tries++ {
		if e = call(ctx, "POST", path+"/finish", nil, &done); e == nil {
			break
		}
		var refused *Refused
		if errors.As(e, &refused) && !refused.StillOpen() || tries == 8 {
			return e
		}
		var asked time.Duration
		if refused != nil {
			asked = refused.RetryAfter
		}
		select {
		case <-ctx.Done():
			return e
		case <-time.After(again.Wait(asked)):
		}
	}
	if done.Account.ID == "" || done.Agent.ID != d.Device {
		return errors.New("Passli paired something else")
	}
	d.saved.Account = done.Account.ID
	fmt.Fprint(wish.Out, "Paired with your Passli account ", plain(done.Account.Name), ".\r\n")
	return nil
}

type lockerState struct {
	State   string    `json:"state"`
	Expires time.Time `json:"expiresAt"`
	Changes struct {
		Ticket string `json:"ticket"`
	} `json:"changes"`
}

func (d *Device) awaitLocker(ctx context.Context, read func(*lockerState) error, scanned func()) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	var readings Pace
	var link *ChangeLink
	var links Pace
	var nextLink time.Time
	told := false
	for {
		var state lockerState
		e := read(&state)
		asked := time.Duration(0)
		if e != nil {
			if ctx.Err() != nil {
				return ctx.Err()
			}
			var refused *Refused
			if errors.As(e, &refused) {
				if refused.Status == 404 {
					return errCodeExpired
				}
				if !refused.StillOpen() {
					return e
				}
				asked = refused.RetryAfter
			}
		} else {
			switch state.State {
			case "approved", "finished":
				return nil
			case "declined":
				return errors.New("Declined on your phone. Nothing was paired")
			case "expired":
				if told {
					return errors.New("Not approved in time. Nothing was paired")
				}
				return errCodeExpired
			case "phone-too-old", "phone-cannot-seal":
				return errors.New("Update Passli on your phone, then try again")
			case "scanned":
				if !told {
					told = true
					scanned()
				}
			}
			if link == nil && state.Changes.Ticket != "" && !time.Now().Before(nextLink) {
				link = Listen(ctx, d.Transport, d.Origin(), state.Changes.Ticket)
			}
		}
		readAt := time.Now()
		var news <-chan struct{}
		var ended <-chan time.Duration
		if link != nil {
			news, ended = link.News, link.Ended
		}
		var over <-chan time.Time
		if e == nil && !state.Expires.IsZero() {
			over = time.After(max(time.Second, time.Until(state.Expires)+ReadingGap))
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(readings.Wait(asked)):
		case <-over:
		case <-news:
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(ReadingGap - time.Since(readAt)):
			}
		case wanted := <-ended:
			if time.Since(link.Began) >= SteadyLink {
				links = Pace{}
			}
			link = nil
			nextLink = time.Now().Add(links.Wait(wanted))
			var once Pace
			select {
			case <-ctx.Done():
				return ctx.Err()
			case <-time.After(once.Wait(0)):
			}
		}
	}
}

func plain(text string) string {
	return strings.Map(func(r rune) rune {
		if r < 32 || r >= 127 && r < 160 || r >= 0x200b && r <= 0x200f || r >= 0x2028 && r <= 0x202e || r >= 0x2060 && r <= 0x206f {
			return -1
		}
		return r
	}, text)
}
