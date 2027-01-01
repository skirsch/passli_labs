// Under WSL, the chip belongs to Windows: this asks the program there.

package device

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os/exec"
	"path"
	"strings"
	"sync"
	"time"
)

const (
	keysProtocol   = "passli-device-keys 1"
	deviceProtocol = "passli-device 1"
	exitGone       = 3
	exitNoChip     = 4
	makeWait       = 45 * time.Second
	useWait        = 15 * time.Second
	longestLine    = 8 << 20
)

func keysCommand(program string, arguments ...string) []string {
	if !strings.HasPrefix(path.Base(program), "passli-device") {
		return append([]string{"device", "keys"}, arguments...)
	}
	return append([]string{"keys"}, arguments...)
}

func askWindows(program string, wait time.Duration, arguments ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), wait)
	defer cancel()
	cmd := exec.CommandContext(ctx, program, keysCommand(program, arguments...)...)
	cmd.WaitDelay = time.Second
	out, e := cmd.Output()
	var exit *exec.ExitError
	if errors.As(e, &exit) {
		switch exit.ExitCode() {
		case exitGone:
			return nil, ErrKeyGone
		case exitNoChip:
			return nil, errNoChip
		}
		if said := strings.TrimSpace(plain(string(exit.Stderr))); said != "" {
			e = errors.New(said)
		}
	}
	if e != nil {
		return nil, fmt.Errorf("Passli's program in Windows failed: %w", e)
	}
	return out, nil
}

type keysQuestion struct {
	Action     string `json:"action"`
	Message    []byte `json:"message,omitempty"`
	Enc        []byte `json:"enc,omitempty"`
	Info       []byte `json:"info,omitempty"`
	AAD        []byte `json:"aad,omitempty"`
	Ciphertext []byte `json:"ciphertext,omitempty"`
}
type keysAnswer struct {
	Output []byte `json:"output,omitempty"`
	Error  string `json:"error,omitempty"`
	Code   string `json:"code,omitempty"`
}

func serveKeys(keys secretKeys, in io.Reader, out io.Writer) error {
	lines, answers := bufio.NewScanner(in), json.NewEncoder(out)
	lines.Buffer(make([]byte, 0, 64<<10), longestLine)
	for lines.Scan() {
		var question keysQuestion
		var output []byte
		e := json.Unmarshal(lines.Bytes(), &question)
		switch {
		case e != nil:
		case question.Action == "sign" && maySign(question.Message):
			output, e = keys.sign(question.Message)
		case question.Action == "unseal":
			output, e = keys.unseal(question.Enc, question.Info, question.AAD, question.Ciphertext)
		case question.Action == "second":
			output, e = keys.second()
		default:
			e = errors.New("These keys only sign requests to Passli")
		}
		answer := keysAnswer{Output: output}
		if e != nil {
			answer.Error = e.Error()
			if errors.Is(e, ErrKeyGone) {
				answer.Code = "gone"
			} else if errors.Is(e, ErrNotForThisDevice) {
				answer.Code = "other-key"
			}
		}
		e = answers.Encode(answer)
		clear(output)
		if e != nil {
			return e
		}
	}
	return lines.Err()
}

func serveDevice(d *Device, in io.Reader, out io.Writer) error {
	secret, e := d.openingSecret()
	if e != nil {
		return e
	}
	e = json.NewEncoder(out).Encode(map[string]any{"protocol": deviceProtocol, "accountId": d.Account(), "deviceId": d.ID(), "name": d.Name(),
		"keys": d.Scope, "keyPlace": d.KeyPlace, "encryptionPublicKey": d.EncryptionKey(), "openingSecret": secret, "origin": d.Origin()})
	clear(secret)
	if e != nil {
		return e
	}
	return serveKeys(d.keys, in, out)
}

type windowsKeys struct {
	program, scope string
	mu             sync.Mutex
	cmd            *exec.Cmd
	questions      io.WriteCloser
	answers        *bufio.Scanner
	said           *bytes.Buffer
	closed         bool
}

func (w *windowsKeys) start() error {
	if w.closed {
		return errors.New("This program is stopping")
	}
	if w.cmd != nil {
		return nil
	}
	cmd, said := exec.Command(w.program, keysCommand(w.program, "serve", w.scope)...), &bytes.Buffer{}
	cmd.Stderr, cmd.WaitDelay = said, time.Second
	in, e := cmd.StdinPipe()
	if e != nil {
		return e
	}
	out, e := cmd.StdoutPipe()
	if e != nil {
		return e
	}
	if e = cmd.Start(); e != nil {
		return e
	}
	w.cmd, w.questions, w.answers, w.said = cmd, in, bufio.NewScanner(out), said
	w.answers.Buffer(make([]byte, 0, 64<<10), longestLine)
	return nil
}
func (w *windowsKeys) stop() (said string) {
	if w.cmd != nil {
		w.questions.Close()
		w.cmd.Process.Kill()
		w.cmd.Wait()
		said = strings.TrimSpace(plain(w.said.String()))
		w.cmd = nil
	}
	return said
}
func (w *windowsKeys) close() {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.stop()
	w.closed = true
}

func (w *windowsKeys) ask(question keysQuestion) ([]byte, error) {
	line, e := json.Marshal(question)
	if e != nil {
		return nil, e
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	for tries := 1; ; tries++ {
		if e = w.start(); e != nil {
			return nil, fmt.Errorf("Passli's program in Windows did not start: %w", e)
		}
		cmd := w.cmd
		late := time.AfterFunc(useWait, func() { cmd.Process.Kill() })
		var answer keysAnswer
		if _, e = w.questions.Write(append(line, '\n')); e == nil {
			if w.answers.Scan() {
				e = json.Unmarshal(w.answers.Bytes(), &answer)
			} else if e = w.answers.Err(); e == nil {
				e = io.ErrUnexpectedEOF
			}
		}
		inTime := late.Stop()
		if e == nil {
			switch {
			case answer.Code == "gone":
				return nil, ErrKeyGone
			case answer.Code == "other-key":
				return nil, ErrNotForThisDevice
			case answer.Error != "":
				return nil, errors.New(plain(answer.Error))
			}
			return answer.Output, nil
		}
		if said := w.stop(); said != "" {
			e = errors.New(said)
		}
		if tries == 2 || !inTime {
			return nil, fmt.Errorf("Passli's program in Windows failed: %w", e)
		}
	}
}
func (w *windowsKeys) sign(message []byte) ([]byte, error) {
	return w.ask(keysQuestion{Action: "sign", Message: message})
}
func (w *windowsKeys) unseal(enc, info, aad, ciphertext []byte) ([]byte, error) {
	return w.ask(keysQuestion{Action: "unseal", Enc: enc, Info: info, AAD: aad, Ciphertext: ciphertext})
}

func (w *windowsKeys) second() ([]byte, error) { return w.ask(keysQuestion{Action: "second"}) }
