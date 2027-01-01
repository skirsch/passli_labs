// Draws the QR code in a terminal.

package device

import (
	"strings"

	"rsc.io/qr"
)

func qrLines(text string) (string, error) {
	code, e := qr.Encode(text, qr.M)
	if e != nil {
		return "", e
	}
	const margin = 4
	var out strings.Builder
	for y := -margin; y < code.Size+margin; y += 2 {
		out.WriteString("  \x1b[30;107m")
		for x := -margin; x < code.Size+margin; x++ {
			top, below := code.Black(x, y), code.Black(x, y+1)
			switch {
			case top && below:
				out.WriteString("█")
			case top:
				out.WriteString("▀")
			case below:
				out.WriteString("▄")
			default:
				out.WriteString(" ")
			}
		}
		out.WriteString("\x1b[0m\r\n")
	}
	return out.String(), nil
}
