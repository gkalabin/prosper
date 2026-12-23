package suggest

import (
	"context"

	prosperv1 "prosper/gen/prosper/v1"
	"prosper/ledger/snapshot"
)

// OriginOpenBanking marks a suggestion origin as a fetched bank transaction;
// the origin key is the bank's transaction id.
// TODO: delete. use prosperv1.OriginKind_ORIGIN_KIND_OPEN_BANKING instead.
const OriginOpenBanking = prosperv1.OriginKind_ORIGIN_KIND_OPEN_BANKING

// Source proposes a suggestion for each event it knows about.
type Source interface {
	Propose(ctx context.Context, userID int32) ([]*prosperv1.Suggestion, error)
}

// Enricher appends candidates to the suggestions' fields in place; existing
// candidates are never removed or replaced. Batched: one call per
// request over a shared ledger snapshot, so an enricher can do its
// per-user work once for all suggestions.
type Enricher interface {
	Enrich(snap *snapshot.Ledger, suggestions []*prosperv1.Suggestion) error
}
