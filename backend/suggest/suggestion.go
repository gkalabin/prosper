package suggest

import (
	"context"
	"fmt"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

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

// Enricher populates additional draft fields on suggestions in place.
// Batched: one call per request over a shared ledger snapshot, so an
// enricher can do its per-user work once for all suggestions.
type Enricher interface {
	Enrich(snap *snapshot.Ledger, suggestions []*prosperv1.Suggestion) error
}

func singleOption(draft *prosperv1.TransactionDraft) []*prosperv1.DraftOption {
	return []*prosperv1.DraftOption{{Draft: draft, Weight: 1}}
}

func mustSingleDraft(s *prosperv1.Suggestion) (*prosperv1.TransactionDraft, error) {
	if len(s.Options) != 1 || s.Options[0].Draft == nil {
		return nil, fmt.Errorf("expected exactly 1 draft option, got %d", len(s.Options))
	}
	return s.Options[0].Draft, nil
}

func suggestionTimestamp(s *prosperv1.Suggestion) (time.Time, bool) {
	d, err := mustSingleDraft(s)
	if err != nil {
		return time.Time{}, false
	}
	var ts *timestamppb.Timestamp
	switch v := d.Variant.(type) {
	case *prosperv1.TransactionDraft_Expense:
		ts = v.Expense.GetTimestamp()
	case *prosperv1.TransactionDraft_Income:
		ts = v.Income.GetTimestamp()
	case *prosperv1.TransactionDraft_Transfer:
		ts = v.Transfer.GetTimestamp()
	}
	if ts == nil {
		return time.Time{}, false
	}
	return ts.AsTime(), true
}
