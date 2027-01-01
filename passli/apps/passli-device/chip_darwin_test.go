// Tests the keys in a Mac's Secure Enclave.

package device

import (
	"encoding/json"
	"os"
	"testing"
)

func useTestChip(t *testing.T) {
	if e := chipHere(); e != nil {
		t.Skip("no Secure Enclave here: ", e)
	}
}

func loseTestChip(t *testing.T, scope string) {
	file, e := (&localKeys{scope: scope}).read()
	var saved enclaveSaved
	if e != nil || json.Unmarshal(file.Chip, &saved) != nil {
		t.Fatal("unreadable", e)
	}
	saved.Signs.Key[len(saved.Signs.Key)-20] ^= 1
	file.Chip, _ = json.Marshal(saved)
	content, _ := json.Marshal(file)
	path, _ := keyPath(scope)
	if e = os.WriteFile(path, content, 0600); e != nil {
		t.Fatal(e)
	}
}
