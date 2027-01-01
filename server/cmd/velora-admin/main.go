// Command velora-admin manages accounts. There is no signup endpoint: whoever can run this
// on the server box decides who has an account.
//
//	velora-admin create-user <username>    prompts for a password (or reads one line from stdin)
//	velora-admin set-password <username>   changes it and signs that user out everywhere
package main

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"golang.org/x/term"

	"github.com/ShouryaTyagi042/Velora/server/internal/auth"
	"github.com/ShouryaTyagi042/Velora/server/internal/postgres"
	"github.com/ShouryaTyagi042/Velora/server/migrations"
)

func main() {
	if err := run(os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "velora-admin:", err)
		os.Exit(1)
	}
}

func usage() error {
	return errors.New("usage: velora-admin create-user <username> | set-password <username>")
}

func run(args []string) error {
	if len(args) != 2 {
		return usage()
	}
	cmd, username := args[0], args[1]
	if cmd != "create-user" && cmd != "set-password" {
		return usage()
	}
	dsn := os.Getenv("VELORA_DATABASE_URL")
	if dsn == "" {
		return errors.New("VELORA_DATABASE_URL is not set")
	}
	ctx := context.Background()
	db, err := postgres.Open(ctx, dsn)
	if err != nil {
		return err
	}
	defer db.Close()
	if _, err := postgres.Migrate(ctx, db, migrations.FS); err != nil {
		return err
	}

	password, err := readPassword()
	if err != nil {
		return err
	}
	svc := &auth.Service{Store: postgres.NewAuthRepo(db)}
	switch cmd {
	case "create-user":
		u, err := svc.CreateUser(ctx, username, password)
		if errors.Is(err, auth.ErrUserExists) {
			return fmt.Errorf("%q already exists (use set-password)", username)
		}
		if err != nil {
			return err
		}
		fmt.Printf("created user %q (id %d)\n", u.Username, u.ID)
		// Media is per account (ADR 016): say where this user's goes.
		if dir := os.Getenv("VELORA_MEDIA_DIR"); dir != "" {
			fmt.Printf("their media goes in %s (movies/, anime/ and comics/), then rescan\n", filepath.Join(dir, u.Username))
		}
	case "set-password":
		if err := svc.SetPassword(ctx, username, password); err != nil {
			if errors.Is(err, auth.ErrBadCredentials) {
				return fmt.Errorf("no user %q", username)
			}
			return err
		}
		fmt.Printf("password changed for %q; existing sessions signed out\n", username)
	}
	return nil
}

// readPassword prompts twice without echo on a terminal, or reads one line from a pipe.
// Never from a flag: arguments show up in `ps` and shell history.
func readPassword() (string, error) {
	fd := int(os.Stdin.Fd())
	if !term.IsTerminal(fd) {
		line, err := bufio.NewReader(os.Stdin).ReadString('\n')
		if err != nil && line == "" {
			return "", errors.New("no password on stdin")
		}
		return strings.TrimRight(line, "\r\n"), nil
	}
	fmt.Fprint(os.Stderr, "Password: ")
	p1, err := term.ReadPassword(fd)
	fmt.Fprintln(os.Stderr)
	if err != nil {
		return "", err
	}
	fmt.Fprint(os.Stderr, "Again: ")
	p2, err := term.ReadPassword(fd)
	fmt.Fprintln(os.Stderr)
	if err != nil {
		return "", err
	}
	if string(p1) != string(p2) {
		return "", errors.New("passwords don't match")
	}
	return string(p1), nil
}
