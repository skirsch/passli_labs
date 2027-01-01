// The header with which a device lets Passli open its account.

package device

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"
)

const openingHeader = "X-Passli-Opening"
const openingWeek = 7 * 24 * 60 * 60

func (s saved) openingPath() (string, error) {
	dir, e := folder()
	if e == nil && !validScope(s.Scope) {
		e = errors.New("Invalid name of the keys")
	}
	if e != nil {
		return "", e
	}
	return filepath.Join(dir, "opening-"+s.Scope[:16]), nil
}

func (s saved) openingSecret() ([]byte, error) {
	path, e := s.openingPath()
	if e != nil {
		return nil, e
	}
	secret, e := readOpeningSecret(path)
	if e == nil && len(secret) != 32 {
		if e = os.Remove(path); e == nil {
			e = os.ErrNotExist
		}
	}
	if !os.IsNotExist(e) {
		return secret, e
	}
	secret = make([]byte, 32)
	_, _ = rand.Read(secret)
	if e = writeNew(path, secret); e != nil && !os.IsExist(e) {
		return nil, e
	}
	secret, e = readOpeningSecret(path)
	if e == nil && len(secret) != 32 {
		e = errors.New("Invalid file " + path)
	}
	return secret, e
}

func readOpeningSecret(path string) ([]byte, error) {
	if _, e := os.Lstat(path); e != nil {
		return nil, e
	}
	if e := CheckPrivate(path); e != nil {
		return nil, e
	}
	return os.ReadFile(path)
}

func (s saved) removeOpeningSecret() {
	if path, e := s.openingPath(); e == nil {
		_ = os.Remove(path)
	}
}

func openingValue(secret []byte, account string, now time.Time) string {
	week := now.Unix() / openingWeek
	key := func(week int64) string {
		mac := hmac.New(sha256.New, secret)
		fmt.Fprintf(mac, "passli:opening-key:v1\n%s\n%d", account, week)
		return fmt.Sprintf("%d:%s", week, base64.RawURLEncoding.EncodeToString(mac.Sum(nil)))
	}
	return key(week) + "," + key(week-1)
}
