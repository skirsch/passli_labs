//go:build !darwin

// What the phone calls this computer.

package device

import "os"

func ComputerName() (string, error) { return os.Hostname() }

func LeaveOutOfBackups(string) {}
