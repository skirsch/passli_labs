// What the phone calls this Mac.

package device

import (
	"fmt"
	"os"
	"os/exec"
	"strings"
	"sync"

	"golang.org/x/sys/unix"
)

var ComputerName = sync.OnceValues(func() (string, error) {
	out, e := exec.Command("/usr/sbin/scutil", "--get", "LocalHostName").Output()
	if name := strings.TrimSpace(string(out)); e == nil && name != "" {
		return name, nil
	}
	name, e := os.Hostname()
	return strings.TrimSuffix(name, ".local"), e
})

func LeaveOutOfBackups(dir string) {
	mark := "bplist00_\x10\x11com.apple.backupd\x08" + strings.Repeat("\x00", 6) + "\x01\x01" + strings.Repeat("\x00", 7) + "\x01" + strings.Repeat("\x00", 15) + "\x1c"
	if unix.Setxattr(dir, "com.apple.metadata:com_apple_backup_excludeItem", []byte(mark), 0) != nil {
		fmt.Println("Time Machine could not be told to leave out " + dir + ". Whoever reads a backup of it can use this device.")
	}
}
