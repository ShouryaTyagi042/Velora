package memstore

import (
	"testing"

	"github.com/ShouryaTyagi042/Velora/server/internal/media/repotest"
)

func TestContract(t *testing.T) {
	repotest.Run(t, func(t *testing.T) repotest.Store { return New() })
}
