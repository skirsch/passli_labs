// Tests the questions of a program that uses this one.

package device

import (
	"bufio"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"os"
	"strings"
	"testing"
)

func TestServeGivesNoKey(t *testing.T) {
	testHome(t)
	d := testDevice(t, "mcp", "http://127.0.0.1:1")
	ask := func(text string) string {
		return `{"action":"sign","message":"` + base64.StdEncoding.EncodeToString([]byte(text)) + `"}` + "\n"
	}
	var out bytes.Buffer
	if e := serveDevice(d, strings.NewReader(ask(createdRecord+`"a":1}}`)+ask("anything else")), &out); e != nil {
		t.Fatal(e)
	}
	lines := bufio.NewScanner(&out)
	lines.Buffer(nil, longestLine)
	var hello struct{ Protocol, AccountID, DeviceID, EncryptionPublicKey string }
	var signed, refused keysAnswer
	for _, into := range []any{&hello, &signed, &refused} {
		if !lines.Scan() {
			t.Fatal("too few answers")
		}
		if e := json.Unmarshal(lines.Bytes(), into); e != nil {
			t.Fatal(e)
		}
	}
	if hello.Protocol != deviceProtocol || hello.DeviceID != "agent-x" || hello.EncryptionPublicKey == "" {
		t.Fatal(hello)
	}
	if signed.Error != "" || len(signed.Output) != 64 {
		t.Fatal(signed)
	}
	if refused.Error == "" || len(refused.Output) != 0 {
		t.Fatal("it signed a text that is not Passli's")
	}
}

func TestForgetOnlyTheseKeys(t *testing.T) {
	testHome(t)
	d := testDevice(t, "mcp", "http://127.0.0.1:1")
	if Forget("mcp", "other") == nil {
		t.Fatal("it deleted another pairing")
	}
	if e := Forget("mcp", d.Scope); e != nil {
		t.Fatal(e)
	}
	path, _ := settingsPath("mcp")
	if _, e := os.Stat(path); !os.IsNotExist(e) {
		t.Fatal(e)
	}
}
