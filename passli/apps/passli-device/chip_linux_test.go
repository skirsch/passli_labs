// Tests the keys in the TPM, and the program in Windows, from Linux.

package device

import (
	"errors"
	"os"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/google/go-tpm/tpm2"
	"github.com/google/go-tpm/tpm2/transport"
	"github.com/google/go-tpm/tpm2/transport/linuxudstpm"
)

func useTestChip(t *testing.T) {
	if path := os.Getenv("PASSLI_TPM_TEST"); path != "1" {
		before := openTPM
		openTPM = func() (transport.TPMCloser, error) { return linuxudstpm.Open(path) }
		t.Cleanup(func() { openTPM = before })
	}
}

func loseTestChip(t *testing.T, _ string) {
	if os.Getenv("PASSLI_TPM_TEST") == "1" {
		t.Skip("a real TPM is not cleared")
	}
	chip, e := openTPM()
	if e != nil {
		t.Fatal(e)
	}
	defer chip.Close()
	if _, e = (tpm2.Clear{AuthHandle: tpm2.TPMRHLockout}).Execute(chip); e != nil {
		t.Fatal(e)
	}
}

func TestTPMOpensItsKeysAgain(t *testing.T) {
	scope := realChip(t)
	inner, connections := openTPM, []transport.TPMCloser{}
	openTPM = func() (transport.TPMCloser, error) {
		connection, e := inner()
		connections = append(connections, connection)
		return connection, e
	}
	defer func() { openTPM = inner }()
	public, e := makeKeys(scope, true)
	if e != nil {
		t.Fatal(e)
	}
	keys := &localKeys{scope: scope}
	defer keys.close()
	if e = tryKeys(keys, public); e != nil {
		t.Fatal(e)
	}
	connections[len(connections)-1].Close()
	if e = tryKeys(keys, public); e != nil {
		t.Fatal(e)
	}
}

func TestNoTPM(t *testing.T) {
	before := openTPM
	defer func() { openTPM = before }()
	for _, why := range []error{os.ErrNotExist, syscall.ENXIO, os.ErrPermission} {
		openTPM = func() (transport.TPMCloser, error) { return nil, &os.PathError{Op: "open", Path: tpmDevice, Err: why} }
		_, _, e := makeChipKeys("scope")
		var problem *chipProblem
		if !errors.As(e, &problem) {
			t.Fatal(e)
		}
		if missing := strings.Contains(problem.why, "has no security chip"); missing == errors.Is(why, os.ErrPermission) {
			t.Error(why, problem.why)
		}
	}
}

func TestSmallNumbersFromATPM(t *testing.T) {
	out, e := twice32([]byte{1}, make([]byte, 32))
	if e != nil || len(out) != 64 || out[31] != 1 || out[0] != 0 {
		t.Fatal(out, e)
	}
	if _, e = twice32(make([]byte, 33), nil); e == nil {
		t.Error("too long")
	}
}

func TestShellQuoted(t *testing.T) {
	for name, want := range map[string]string{"pat": "pat", "a b": "'a b'", "it's": `'it'\''s'`, "-x": "'-x'", "$(x)": "'$(x)'"} {
		if got := shellQuoted(name); got != want {
			t.Error(got)
		}
	}
}

func TestWSLUsesTheWindowsChip(t *testing.T) {
	program := os.Getenv("PASSLI_WINDOWS_PROGRAM_TEST")
	if program == "" {
		t.Skip("Set PASSLI_WINDOWS_PROGRAM_TEST to the WSL path of passli-device.exe")
	}
	t.Setenv("PASSLI_WINDOWS_PROGRAM", program)
	if found := windowsProgram(); found != program {
		t.Fatal("found", found)
	}
	scope := strings.ReplaceAll(newID()+newID(), "-", "")
	defer saved{Windows: program, Scope: scope}.removeKeys()
	began := time.Now()
	windows, public, e := makeBest(scope)
	if e != nil || windows != program {
		t.Fatal(windows, e)
	}
	t.Log("made in", time.Since(began))
	keys := &windowsKeys{program: program, scope: scope}
	defer keys.close()
	for range 3 {
		began = time.Now()
		if signature, e := keys.sign(keyStatement("agent-x", nil)); e != nil || len(signature) != 64 {
			t.Fatal(e)
		}
		t.Log("one signature", time.Since(began), public.Signing[:10])
	}
	saved{Windows: program, Scope: scope}.removeKeys()
	again := &windowsKeys{program: program, scope: scope}
	defer again.close()
	if _, e = again.sign(keyStatement("agent-x", nil)); !errors.Is(e, ErrKeyGone) {
		t.Error("after the keys are gone:", e)
	}
}

func TestWSLFindsTheWindowsHome(t *testing.T) {
	if !underWSL() {
		t.Skip("not WSL")
	}
	home := windowsHome()
	if info, e := os.Stat(home); e != nil || !info.IsDir() || !strings.HasPrefix(home, "/mnt/") {
		t.Skip("Windows programs don't start from this WSL: ", home)
	}
	t.Log(home != "")
}
