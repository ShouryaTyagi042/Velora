package api

import (
	"context"
	"log/slog"
	"net/http"

	"github.com/ShouryaTyagi042/Velora/server/internal/media"
)

// Deleter deletes a binned item for good. *library.Bin satisfies it.
type Deleter interface {
	Delete(ctx context.Context, owner int64, id string) error
}

type binHandlers struct {
	repo    media.Repository
	deleter Deleter
}

// add moves a video to the bin. Nothing on disk changes.
func (h *binHandlers) add(w http.ResponseWriter, r *http.Request) error {
	if err := h.repo.MoveToBin(r.Context(), userID(r), r.PathValue("id")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *binHandlers) restore(w http.ResponseWriter, r *http.Request) error {
	if err := h.repo.Restore(r.Context(), userID(r), r.PathValue("id")); err != nil {
		return err
	}
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (h *binHandlers) list(w http.ResponseWriter, r *http.Request) error {
	items, err := h.repo.ListBin(r.Context(), userID(r))
	if err != nil {
		return err
	}
	respondJSONCached(w, r, listResponse{Items: items})
	return nil
}

const maxBinDelete = 1000

type binDeleteRequest struct {
	IDs []string `json:"ids"`
}

type binFailure struct {
	ID      string `json:"id"`
	Message string `json:"message"`
}

type binDeleteResponse struct {
	Deleted []string     `json:"deleted"`
	Failed  []binFailure `json:"failed"`
}

// delete removes the named items' files for good. The client names every one, so "empty the
// bin" deletes what the user was shown and nothing that arrived since. One failure doesn't
// stop the rest: the answer says what happened to each.
func (h *binHandlers) delete(w http.ResponseWriter, r *http.Request) error {
	var req binDeleteRequest
	if err := decode(w, r, &req); err != nil {
		return err
	}
	if len(req.IDs) == 0 || len(req.IDs) > maxBinDelete {
		return validation("ids must name 1-%d items", maxBinDelete)
	}
	res := binDeleteResponse{Deleted: []string{}, Failed: []binFailure{}}
	for _, id := range req.IDs {
		if err := r.Context().Err(); err != nil {
			return err // the client left: stop between items, never inside one
		}
		if err := h.deleter.Delete(context.WithoutCancel(r.Context()), userID(r), id); err != nil {
			slog.Warn("delete from bin", "id", id, "err", err)
			res.Failed = append(res.Failed, binFailure{ID: id, Message: toAPIError(err).Message})
			continue
		}
		res.Deleted = append(res.Deleted, id)
	}
	respondJSON(w, http.StatusOK, res)
	return nil
}
