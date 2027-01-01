//go:build !linux

// Chooses where the keys are kept on Windows and Mac.

package device

func makeBest(scope string) (string, publicKeys, error) {
	public, e := makeKeys(scope, true)
	return "", public, e
}
