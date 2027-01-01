// Chooses where the keys are kept on Linux.

package device

import (
	"encoding/json"
	"errors"
	"os"
	"os/exec"
	"strings"
	"time"
)

func makeBest(scope string) (string, publicKeys, error) {
	if !underWSL() {
		public, e := makeKeys(scope, true)
		return "", public, e
	}
	program := windowsProgram()
	if program == "" {
		return "", publicKeys{}, &chipProblem{code: "windows-program", why: "WSL reaches the security chip only through Passli's program in Windows, and there is none that can", fix: "To use the chip, install or update Passli's SSH helper there and pair again."}
	}
	public, e := makeInWindows(program, scope)
	return program, public, e
}

func makeInWindows(program, scope string) (public publicKeys, e error) {
	out, e := askWindows(program, makeWait, "make", scope)
	if e == nil && (json.Unmarshal(out, &public) != nil || public.Signing == "" || public.Encryption == "") {
		e = errors.New("Passli's program in Windows gave no keys")
	}
	if e != nil {
		_, _ = askWindows(program, useWait, "delete", scope)
	}
	return public, e
}

func underWSL() bool {
	kernel, _ := os.ReadFile("/proc/sys/kernel/osrelease")
	return strings.Contains(strings.ToLower(string(kernel)), "microsoft")
}

func windowsProgram() string {
	names := []string{"passli-device.exe", "passli-ssh-agent.exe", "passli.exe"}
	places := append([]string{os.Getenv("PASSLI_WINDOWS_PROGRAM")}, names...)
	if home := windowsHome(); home != "" {
		for _, name := range names {
			places = append(places, home+"/.passli/"+name)
		}
	}
	for _, place := range places {
		if place == "" {
			continue
		}
		found, e := exec.LookPath(place)
		if e != nil {
			continue
		}
		if out, e := askWindows(found, useWait, "version"); e == nil && strings.TrimSpace(string(out)) == keysProtocol {
			return found
		}
	}
	return ""
}

func windowsHome() string {
	run := func(program string, arguments ...string) string {
		cmd := exec.Command(program, arguments...)
		late := time.AfterFunc(useWait, func() {
			if cmd.Process != nil {
				cmd.Process.Kill()
			}
		})
		defer late.Stop()
		out, e := cmd.Output()
		if e != nil {
			return ""
		}
		return strings.TrimSpace(string(out))
	}
	home := run("/mnt/c/Windows/System32/cmd.exe", "/d", "/c", "echo %USERPROFILE%")
	if home == "" || strings.ContainsAny(home, "%\"\r\n") {
		return ""
	}
	return run("/usr/bin/wslpath", "-u", home)
}
