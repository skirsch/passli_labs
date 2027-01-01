// The program that keeps the keys of a paired computer.

package main

import (
	"os"

	"passli/device"
)

func main() { os.Exit(device.Command(os.Args[1:], os.Stdin, os.Stdout, os.Stderr)) }
