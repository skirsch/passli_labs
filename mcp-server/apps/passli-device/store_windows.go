// The key file on Windows.

package device

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"unsafe"

	"golang.org/x/sys/windows"
)

func dataBlob(b []byte) *windows.DataBlob {
	if len(b) == 0 {
		return &windows.DataBlob{}
	}
	return &windows.DataBlob{Size: uint32(len(b)), Data: &b[0]}
}
func takeBlob(blob *windows.DataBlob) []byte {
	defer windows.LocalFree(windows.Handle(unsafe.Pointer(blob.Data)))
	raw := unsafe.Slice(blob.Data, blob.Size)
	out := append([]byte(nil), raw...)
	clear(raw)
	return out
}

func protect(content []byte) ([]byte, error) {
	var out windows.DataBlob
	if e := windows.CryptProtectData(dataBlob(content), nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); e != nil {
		return nil, fmt.Errorf("Windows could not protect this device's keys: %w", e)
	}
	return takeBlob(&out), nil
}
func unprotect(content []byte) ([]byte, error) {
	var out windows.DataBlob
	if e := windows.CryptUnprotectData(dataBlob(content), nil, nil, 0, nil, windows.CRYPTPROTECT_UI_FORBIDDEN, &out); e != nil {
		return nil, fmt.Errorf("Windows could not open this device's keys (%w). Sign in to Windows as this user and try again. If your Windows password was reset, pair this device again", e)
	}
	return takeBlob(&out), nil
}

func currentSID() (string, error) {
	token, e := windows.OpenCurrentProcessToken()
	if e != nil {
		return "", e
	}
	defer token.Close()
	user, e := token.GetTokenUser()
	if e != nil {
		return "", e
	}
	return user.User.Sid.String(), nil
}

func SecureDirectory(path string) error {
	if e := os.MkdirAll(path, 0700); e != nil {
		return e
	}
	return SecureFile(path)
}

func SecureFile(path string) error {
	if s, e := os.Lstat(path); e != nil {
		return e
	} else if s.Mode()&os.ModeSymlink != 0 {
		return errors.New("Setup path must not be a symlink")
	}
	sid, e := currentSID()
	if e != nil {
		return e
	}
	sd, e := windows.SecurityDescriptorFromString("D:P(A;OICI;FA;;;" + sid + ")")
	if e != nil {
		return e
	}
	acl, _, e := sd.DACL()
	if e != nil {
		return e
	}
	return windows.SetNamedSecurityInfo(path, windows.SE_FILE_OBJECT, windows.DACL_SECURITY_INFORMATION|windows.PROTECTED_DACL_SECURITY_INFORMATION, nil, nil, acl, nil)
}

var TrustedReaders []string

func trustedReaderSIDs() map[string]bool {
	out := map[string]bool{}
	for _, name := range TrustedReaders {
		if s, _, _, e := windows.LookupSID("", name); e == nil {
			out[s.String()] = true
		}
	}
	return out
}

func readOnlyMask(mask windows.ACCESS_MASK) bool {
	const allowed = 0x001200A9 | windows.GENERIC_READ | windows.GENERIC_EXECUTE
	return mask&^allowed == 0
}

func CheckPrivate(path string) error {
	sid, e := currentSID()
	if e != nil {
		return e
	}
	readOnlyReaders := trustedReaderSIDs()
	for _, p := range []string{path, filepath.Dir(path)} {
		s, e := os.Lstat(p)
		if e != nil {
			return e
		}
		if s.Mode()&os.ModeSymlink != 0 {
			return errors.New("Configuration must not be a symlink")
		}
		sd, e := windows.GetNamedSecurityInfo(p, windows.SE_FILE_OBJECT, windows.OWNER_SECURITY_INFORMATION|windows.DACL_SECURITY_INFORMATION)
		if e != nil {
			return e
		}
		owner, _, e := sd.Owner()
		if e != nil || owner.String() != sid {
			return errors.New("Config owner must be current user")
		}
		acl, _, e := sd.DACL()
		if e != nil || acl == nil {
			return errors.New("Config must have a restrictive ACL")
		}
		for i := uint32(0); i < uint32(acl.AceCount); i++ {
			var ace *windows.ACCESS_ALLOWED_ACE
			if e = windows.GetAce(acl, i, &ace); e != nil {
				return e
			}
			if ace.Header.AceType == windows.ACCESS_ALLOWED_ACE_TYPE {
				principal := (*windows.SID)(unsafe.Pointer(&ace.SidStart))
				if principal.String() != sid && principal.String() != "S-1-5-18" && principal.String() != "S-1-5-32-544" &&
					!(readOnlyReaders[principal.String()] && readOnlyMask(ace.Mask)) {
					return errors.New("Restrict config ACL to current user, SYSTEM and Administrators")
				}
			}
		}
	}
	return nil
}
