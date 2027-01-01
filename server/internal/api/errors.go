package api

import (
	"database/sql/driver"
	"errors"
	"fmt"
	"net"
	"net/http"
	"syscall"

	"github.com/ShouryaTyagi042/Velora/server/internal/library"
	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Error is an error that knows how it should look on the wire.
type Error struct {
	Status  int    // HTTP status
	Code    string // machine-readable: validation, not_found, conflict, ...
	Message string // safe to show a user
	Err     error  // the cause, logged but never sent
}

func (e *Error) Error() string {
	if e.Err != nil {
		return fmt.Sprintf("%s: %s: %v", e.Code, e.Message, e.Err)
	}
	return e.Code + ": " + e.Message
}

func (e *Error) Unwrap() error { return e.Err }

func validation(format string, args ...any) *Error {
	return &Error{Status: http.StatusBadRequest, Code: "validation", Message: fmt.Sprintf(format, args...)}
}

func notFound(format string, args ...any) *Error {
	return &Error{Status: http.StatusNotFound, Code: "not_found", Message: fmt.Sprintf(format, args...)}
}

// toAPIError maps any error to the envelope. Domain sentinels are mapped here, in one place,
// so handlers just return what the repository gave them.
func toAPIError(err error) *Error {
	var apiErr *Error
	switch {
	case errors.As(err, &apiErr):
		return apiErr
	case errors.Is(err, media.ErrNotFound):
		return &Error{Status: http.StatusNotFound, Code: "not_found", Message: "not found", Err: err}
	case errors.Is(err, media.ErrNotVideo):
		return &Error{Status: http.StatusBadRequest, Code: "validation", Message: "this only works for videos", Err: err}
	case errors.Is(err, media.ErrNoPicture):
		return &Error{Status: http.StatusConflict, Code: "conflict", Message: "this video has no picture yet", Err: err}
	case errors.Is(err, media.ErrFolderActor):
		return &Error{Status: http.StatusConflict, Code: "conflict",
			Message: "this actor comes from the folder name; rename or move the folder instead", Err: err}
	case errors.Is(err, library.ErrNoFolder):
		return &Error{Status: http.StatusNotFound, Code: "not_found",
			Message: "your account has no media folder yet: add movies/, anime/ or comics/ under your folder in the library", Err: err}
	case errors.Is(err, library.ErrReadOnly):
		return &Error{Status: http.StatusConflict, Code: "conflict",
			Message: "the server isn't allowed to delete files in the media folder; give its user write access", Err: err}
	case errors.Is(err, library.ErrOffline):
		return &Error{Status: http.StatusConflict, Code: "conflict",
			Message: "your media folder isn't there; connect its drive and try again", Err: err}
	case unavailable(err):
		return &Error{Status: http.StatusServiceUnavailable, Code: "unavailable",
			Message: "the database is unreachable; try again shortly", Err: err}
	default:
		return &Error{Status: http.StatusInternalServerError, Code: "internal", Message: "internal error", Err: err}
	}
}

// unavailable reports errors that mean "a dependency is down", not "this request is wrong":
// refused or dropped connections to the database. Those are a 503 (retry later), not a 500.
func unavailable(err error) bool {
	var opErr *net.OpError
	return errors.As(err, &opErr) || errors.Is(err, driver.ErrBadConn) || errors.Is(err, syscall.ECONNREFUSED) ||
		errors.Is(err, syscall.ECONNRESET)
}
