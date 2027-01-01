// Package device is this computer as a paired device of an account.

package device

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const (
	service     = "https://api.passli.app"
	testMessage = "passli.device-keys.v1 test"
	inFile      = "software"
)

var ErrNotPaired = errors.New("This account on this computer isn't paired with Passli")

type saved struct {
	Version  int    `json:"version"`
	Account  string `json:"accountId"`
	Device   string `json:"deviceId"`
	Name     string `json:"name"`
	KeyStore string `json:"device_key_store,omitempty"`
	KeyPlace string `json:"keyPlace"`
	keyWhy   string
	Scope    string `json:"keys"`
	publicKeys
	Statement string `json:"keyStatement"`
	Windows   string `json:"windowsProgram,omitempty"`
	Service   string `json:"service,omitempty"`
}

type Device struct {
	saved
	keys      secretKeys
	Transport http.RoundTripper
}

var plainName = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,39}$`)

func settingsPath(name string) (string, error) {
	dir, e := folder()
	if name == "" {
		return filepath.Join(dir, "device.json"), e
	}
	if !plainName.MatchString(name) {
		return "", errors.New("A name has up to 40 small letters, digits and hyphens")
	}
	return filepath.Join(dir, "device-"+name+".json"), e
}

func read(name string) (s saved, e error) {
	path, e := settingsPath(name)
	if e != nil {
		return s, e
	}
	if _, e = os.Lstat(path); os.IsNotExist(e) {
		return s, ErrNotPaired
	}
	if e = CheckPrivate(path); e != nil {
		return s, e
	}
	b, e := os.ReadFile(path)
	if e != nil {
		return s, e
	}
	if json.Unmarshal(b, &s) != nil || s.Version != 1 || s.Account == "" || !validScope(s.Scope) || s.KeyPlace != "chip" && s.KeyPlace != "file" || s.Service != "" && !thisComputer(s.Service) {
		return s, errors.New("Invalid settings of this device: " + path + ". Pair it again")
	}
	return s, nil
}
func (s saved) write(name string) error {
	path, e := settingsPath(name)
	if e != nil {
		return e
	}
	b, e := json.MarshalIndent(s, "", "  ")
	if e != nil {
		return e
	}
	temporary, e := writeBeside(path, append(b, '\n'))
	if e != nil {
		return e
	}
	defer os.Remove(temporary)
	return os.Rename(temporary, path)
}

func validScope(scope string) bool {
	b, e := hex.DecodeString(scope)
	return e == nil && len(b) == 32 && strings.ToLower(scope) == scope
}

var localService = regexp.MustCompile(`^http://127\.0\.0\.1:[0-9]{1,5}$`)

func thisComputer(address string) bool { return localService.MatchString(address) }

func Open(name string) (*Device, error) {
	s, e := read(name)
	if e != nil {
		return nil, e
	}
	return s.open(), nil
}
func (s saved) open() *Device {
	if s.Windows != "" {
		return &Device{saved: s, keys: &windowsKeys{program: s.Windows, scope: s.Scope}}
	}
	return &Device{saved: s, keys: &localKeys{scope: s.Scope}}
}

func (d *Device) Close() { d.keys.close() }

func PermissionsLink(id string) string {
	return "https://passli.app/?page=Paired-devices-and-apps&device=" + url.QueryEscape(id)
}

func (d *Device) PermissionsLink() string { return PermissionsLink(d.Device) }
func (d *Device) ID() string              { return d.Device }
func (d *Device) Account() string         { return d.saved.Account }
func (d *Device) Name() string            { return d.saved.Name }
func (d *Device) InChip() bool            { return d.KeyPlace == "chip" }
func (d *Device) ChoseFile() bool         { return d.KeyStore == inFile }
func (d *Device) PublicKey() string       { return d.publicKeys.Signing }
func (d *Device) EncryptionKey() string   { return d.publicKeys.Encryption }

func (d *Device) KeyStatement() string { return d.Statement }

func (d *Device) SecondKey() (public, statement string, e error) {
	first, e := base64url.DecodeString(d.EncryptionKey())
	if e != nil || kindOfKey(first) != olderKind {
		return "", "", e
	}
	second, e := d.keys.second()
	if e == nil && kindOfKey(second) != mlKemKind {
		e = errors.New("The second key of this device has another length")
	}
	if e != nil {
		return "", "", e
	}
	signature, e := d.keys.sign(keyStatement(d.Device, second))
	return base64url.EncodeToString(second), base64.StdEncoding.EncodeToString(signature), e
}

func (d *Device) Origin() string {
	if d.Service != "" {
		return d.Service
	}
	return service
}

func (d *Device) Unseal(enc, info, aad, ciphertext []byte) ([]byte, error) {
	return d.keys.unseal(enc, info, aad, ciphertext)
}

func (d *Device) Fingerprint() (string, error) {
	signing, e := base64url.DecodeString(d.PublicKey())
	if e != nil {
		return "", e
	}
	encryption, e := base64url.DecodeString(d.EncryptionKey())
	if e != nil {
		return "", e
	}
	h := sha256.Sum256(frame("passli.split-ssh-fingerprint."+formOf(encryption), signing, encryption))
	return "SHA256:" + base64.RawStdEncoding.EncodeToString(h[:]), nil
}

const statementFormat = "passli.split-ssh-computer."

func formOf(encryption []byte) string {
	if kind := kindOfKey(encryption); kind != nil {
		return kind.version
	}
	return olderKind.version
}

func keyStatement(device string, encryption []byte) []byte {
	return frame(statementFormat+formOf(encryption), device, encryption)
}

func (d *Device) Place() string {
	if d.InChip() {
		return "in this computer's security chip"
	}
	return "in a file"
}

func (d *Device) Paired(ctx context.Context) (bool, error) {
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	_, e := d.Do(ctx, "GET", "/v1/me", nil)
	if Ended(e) {
		return false, nil
	}
	return e == nil, e
}

func Ended(e error) bool {
	var refused *Refused
	return errors.As(e, &refused) && refused.Code == "pairing_ended"
}

func Forget(name string, keys ...string) error {
	s, e := read(name)
	if e != nil {
		return e
	}
	if len(keys) > 0 && keys[0] != "" && keys[0] != s.Scope {
		return errors.New("This is another pairing, so nothing was forgotten")
	}
	if e = s.removeKeys(); e != nil {
		if s.Windows != "" {
			path, _ := settingsPath(name)
			return fmt.Errorf("The keys are in Windows' security chip, and Passli's program there (%s) did not delete them, so nothing was forgotten. Install it again, or delete %s yourself; the keys then stay in the chip, unused: %w", plain(s.Windows), path, e)
		}
		return fmt.Errorf("The keys could not be deleted, so nothing was forgotten: %w", e)
	}
	path, e := settingsPath(name)
	if e != nil {
		return e
	}
	return os.Remove(path)
}
func (s saved) removeKeys() error {
	var e error
	if s.Windows != "" {
		_, e = askWindows(s.Windows, 15*time.Second, "delete", s.Scope)
	} else {
		e = removeKeys(s.Scope)
	}
	if e == nil {
		s.removeOpeningSecret()
	}
	return e
}

func makeDevice(s saved) (saved, string, error) {
	file := func(code, note string) (saved, string, error) {
		public, e := makeKeys(s.Scope, false)
		s.publicKeys, s.KeyPlace, s.keyWhy = public, "file", code
		return s, note, e
	}
	if s.KeyStore == inFile {
		return file("chosen", "The keys of this device are kept in a file, as you chose.")
	}
	windows, public, e := makeInChip(s.Scope)
	if e != nil {
		code, why, fix := "failed", strings.TrimRight(e.Error(), ". "), ""
		var problem *chipProblem
		if errors.As(e, &problem) {
			code, fix = problem.code, problem.fix
		}
		return file(code, strings.TrimSpace("The keys of this device are kept in a file, because "+why+". "+fix))
	}
	s.publicKeys, s.KeyPlace, s.Windows = public, "chip", windows
	return s, "The keys of this device are kept in this computer's security chip, so they can't be copied to another computer.", nil
}

var makeInChip = makeBest

func errorText(status int, detail string) string {
	if detail != "" {
		return detail
	}
	return fmt.Sprintf("Passli refused this (HTTP %d)", status)
}
