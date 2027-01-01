// The commands of the program.

package device

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strings"
	"syscall"
)

const usage = `Usage: passli-device COMMAND [--as NAME]
  pair [--name NAME] [--needs FILE] [--key-store software] [--again]
  status
  permissions             prints the link to see or change what it may do
  request METHOD PATH     sends the body from standard input
  open                    opens {"enc","info","aad","ciphertext"} (base64) from standard input
  serve                   signs and opens for the program that starts it
  forget`

func Command(arguments []string, in io.Reader, out, problems io.Writer) int {
	e := command(arguments, in, out)
	if e == nil {
		return 0
	}
	fmt.Fprintln(problems, strings.TrimRight(e.Error(), ".")+".")
	if errors.Is(e, ErrKeyGone) {
		return exitGone
	}
	if errors.Is(e, errNoChip) {
		return exitNoChip
	}
	return 1
}

func command(arguments []string, in io.Reader, out io.Writer) error {
	if len(arguments) == 0 {
		return errors.New(usage)
	}
	name := arguments[0]
	if name == "keys" {
		return keysProgram(arguments[1:], in, out)
	}
	flags := flag.NewFlagSet(name, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	as := flags.String("as", "", "")
	keys := ""
	if name == "forget" {
		flags.StringVar(&keys, "keys", "", "")
	}
	wish := Wish{Out: out}
	var needs string
	var again bool
	if name == "pair" {
		flags.StringVar(&wish.Name, "name", "", "")
		flags.StringVar(&needs, "needs", "", "")
		flags.StringVar(&wish.Label, "label", "Main key", "")
		flags.StringVar(&wish.KeyStore, "key-store", "", "")
		flags.StringVar(&wish.Service, "service", "", "")
		flags.BoolVar(&again, "again", false, "")
	}
	if flags.Parse(arguments[1:]) != nil {
		return errors.New(usage)
	}
	rest := flags.Args()
	if name == "request" && len(rest) != 2 || name != "request" && len(rest) != 0 {
		return errors.New(usage)
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if name == "pair" {
		wish.As = *as
		if needs != "" {
			b, e := os.ReadFile(needs)
			if e != nil {
				return e
			}
			var grants []any
			if json.Unmarshal(b, &grants) != nil {
				return errors.New("The file for --needs has a list of grants, as in the public API")
			}
			wish.Grants = b
		}
		return pairCommand(ctx, wish, again)
	}
	if name == "forget" {
		if e := Forget(*as, keys); e != nil {
			return e
		}
		fmt.Fprintln(out, "The keys on this computer are gone. Remove the device in Passli too, under Paired devices.")
		return nil
	}
	d, e := Open(*as)
	if e != nil {
		return e
	}
	defer d.Close()
	switch name {
	case "status":
		fmt.Fprintf(out, "%s\nAccount %s, device %s\nIts keys are %s.\n", plain(d.Name()), d.Account(), d.ID(), d.Place())
		paired, e := d.Paired(ctx)
		if e != nil {
			return e
		}
		if !paired {
			return errors.New("It was removed in Passli. Pair again: passli-device pair --again")
		}
		fmt.Fprintln(out, "It is paired.")
		return nil
	case "permissions":
		fmt.Fprintln(out, d.PermissionsLink())
		return nil
	case "request":
		body, e := io.ReadAll(io.LimitReader(in, 4<<20+1))
		if e != nil || len(body) > 4<<20 {
			return errors.New("The body is too long")
		}
		answer, e := d.Do(ctx, strings.ToUpper(rest[0]), rest[1], body)
		_, _ = out.Write(answer)
		return e
	case "serve":
		return serveDevice(d, in, out)
	case "open":
		var question keysQuestion
		if e = json.NewDecoder(io.LimitReader(in, longestLine)).Decode(&question); e != nil {
			return errors.New(usage)
		}
		opened, e := d.Unseal(question.Enc, question.Info, question.AAD, question.Ciphertext)
		if e != nil {
			return e
		}
		defer clear(opened)
		_, e = out.Write(opened)
		return e
	}
	return errors.New(usage)
}

func pairCommand(ctx context.Context, wish Wish, again bool) error {
	var d *Device
	var e error
	before := false
	if again {
		d, e = Pair(ctx, wish)
	} else {
		d, before, e = Ensure(ctx, wish)
	}
	if e != nil {
		return e
	}
	defer d.Close()
	if before {
		fmt.Fprintf(wish.Out, "This account is paired already, as %s. Its keys are %s.\n", plain(d.Name()), d.Place())
	}
	fmt.Fprintln(wish.Out, "See or change what it may do at any time: "+d.PermissionsLink())
	return nil
}

func keysProgram(arguments []string, in io.Reader, out io.Writer) error {
	if len(arguments) == 1 && arguments[0] == "version" {
		_, e := fmt.Fprintln(out, keysProtocol)
		return e
	}
	if len(arguments) != 2 || !validScope(arguments[1]) {
		return errors.New("keys needs version, or make, serve or delete and a name")
	}
	switch scope := arguments[1]; arguments[0] {
	case "make":
		public, e := makeKeys(scope, true)
		if e != nil {
			return e
		}
		return json.NewEncoder(out).Encode(public)
	case "serve":
		keys := &localKeys{scope: scope}
		defer keys.close()
		return serveKeys(keys, in, out)
	case "delete":
		if e := removeKeys(scope); e != nil {
			return e
		}
		return nil
	}
	return errors.New("Unknown question about keys")
}
