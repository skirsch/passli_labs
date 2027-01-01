//go:build linux || darwin

// The key file on Linux and Mac.

package device

import (
	"errors"
	"os"
	"path/filepath"

	"golang.org/x/sys/unix"
)

func protect(content []byte) ([]byte, error)   { return append([]byte(nil), content...), nil }
func unprotect(content []byte) ([]byte, error) { return append([]byte(nil), content...), nil }

func SecureDirectory(path string) error {
	if e := os.MkdirAll(path, 0700); e != nil {
		return e
	}
	return secure(path, 0700)
}

func SecureFile(path string) error { return secure(path, 0600) }

func secure(path string, mode os.FileMode) error {
	if s, e := os.Lstat(path); e != nil {
		return e
	} else if s.Mode()&os.ModeSymlink != 0 {
		return errors.New("Setup path must not be a symlink")
	}
	return os.Chmod(path, mode)
}

func CheckPrivate(path string) error {
	for _, p := range []string{path, filepath.Dir(path)} {
		s, e := os.Lstat(p)
		if e != nil {
			return e
		}
		if s.Mode()&os.ModeSymlink != 0 || s.Mode().Perm()&0077 != 0 {
			return errors.New("Config file/directory must be current-user-only")
		}
		var stat unix.Stat_t
		if e = unix.Lstat(p, &stat); e != nil {
			return e
		}
		if int(stat.Uid) != os.Getuid() {
			return errors.New("Config owner does not match current user")
		}
	}
	return nil
}
