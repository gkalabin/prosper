package suggest

import (
	"fmt"
	"strings"
	"time"

	"google.golang.org/protobuf/proto"

	prosperv1 "prosper/gen/prosper/v1"
	"prosper/ledger/snapshot"
	"prosper/model"
	"prosper/sliceutil"
)

// recentWindowMonths bounds how far back the category frequencies
// look: older habits matter less than the last few months.
const recentWindowMonths = 3

// HistoryEnricher suggests field values learned from the user's past
// recordings: like the name each raw bank string was recorded under or
// category frequencies conditioned on the draft's vendor or payer.
type HistoryEnricher struct{}

func NewHistoryEnricher() *HistoryEnricher {
	return &HistoryEnricher{}
}

func (h *HistoryEnricher) Enrich(snap *snapshot.Ledger, suggestions []*prosperv1.Suggestion) error {
	hist := newHistory(snap, time.Now())
	for _, s := range suggestions {
		if err := hist.enrich(s); err != nil {
			return err
		}
	}
	return nil
}

// historyScope groups the user's recorded transactions by transaction type,
// the normalized counterparty name (empty matches every name), and whether
// they fall within the recent window.
type historyScope struct {
	txType model.TransactionType
	name   string
	recent bool
}

// history is the precomputed view of a user's recording habits the
// enricher suggests values from.
type history struct {
	snap *snapshot.Ledger
	// nameByRawDescription maps the description text of an imported
	// open-banking transaction to the name the user most frequently
	// recorded it under.
	nameByRawDescription map[string]string
	// rankedCategories holds each transaction type's categories ranked by how
	// often the user records them, keyed with and without the recorded
	// name and the recent window.
	rankedCategories map[historyScope][]int32
	// rankedTags holds the tags the user usually attaches to transactions
	// recorded under each transaction type and name.
	rankedTags map[historyScope][]string
	// jointAccountIDs marks the bank accounts shared with a companion.
	jointAccountIDs map[int32]bool
	// mostFrequentCompanion is the companion the user most frequently splits
	// transactions with. Empty when there are no shared splits.
	mostFrequentCompanion string
	// mostFrequentThirdPartyPayer is the most frequent payer on the user's
	// behalf. Empty when there are no third-party expenses.
	mostFrequentThirdPartyPayer string
}

func newHistory(snap *snapshot.Ledger, now time.Time) *history {
	h := &history{
		snap:                        snap,
		nameByRawDescription:        recordedNamesByRawDescription(snap),
		rankedCategories:            rankedCategoriesByScope(snap, now),
		rankedTags:                  rankedTagsByScope(snap),
		jointAccountIDs:             make(map[int32]bool),
		mostFrequentCompanion:       findMostFrequentCompanion(snap),
		mostFrequentThirdPartyPayer: findMostFrequentThirdPartyPayer(snap),
	}
	for _, a := range snap.BankAccounts {
		if a.Joint {
			h.jointAccountIDs[a.ID] = true
		}
	}
	return h
}

func (h *history) enrich(s *prosperv1.Suggestion) error {
	d, err := mustSingleDraft(s)
	if err != nil {
		return fmt.Errorf("history enricher: %w", err)
	}
	switch v := d.Variant.(type) {
	case *prosperv1.TransactionDraft_Expense:
		v.Expense = h.enrichExpense(s.Origins, v.Expense)
	case *prosperv1.TransactionDraft_Income:
		v.Income = h.enrichIncome(s.Origins, v.Income)
	case *prosperv1.TransactionDraft_Transfer:
		v.Transfer = h.enrichTransfer(s.Origins, v.Transfer)
	default:
		return fmt.Errorf("history enricher: missing draft variant %T", d.Variant)
	}
	return nil
}

func (h *history) enrichExpense(origins []*prosperv1.OriginKey, base *prosperv1.ExpenseDraft) *prosperv1.ExpenseDraft {
	e := proto.CloneOf(base)
	if name := h.suggestName(origins); name != nil {
		e.Vendor = name
	}
	if id := h.suggestCategory(model.TransactionExpense, e.GetVendor()); id != nil {
		e.CategoryId = id
	}
	if tags := h.suggestTags(model.TransactionExpense, e.GetVendor()); len(tags) > 0 {
		e.TagNames = tags
	}
	sharing := h.suggestSharing(e.AccountId, e.AmountNanos)
	if sharing.companion != nil {
		e.Companion = sharing.companion
	}
	if sharing.shared {
		e.SharingType = new(prosperv1.SharingType_SHARING_TYPE_PAID_SELF_SHARED)
		e.OwnShareNanos = sharing.ownShareNanos
	}
	if h.mostFrequentThirdPartyPayer != "" {
		e.Payer = new(h.mostFrequentThirdPartyPayer)
	}
	if id := h.suggestRepaymentCategory(); id != nil {
		if e.Repayment == nil {
			e.Repayment = &prosperv1.RepaymentDraft{}
		}
		e.Repayment.CategoryId = id
	}
	return e
}

func (h *history) enrichIncome(origins []*prosperv1.OriginKey, base *prosperv1.IncomeDraft) *prosperv1.IncomeDraft {
	in := proto.CloneOf(base)
	if name := h.suggestName(origins); name != nil {
		in.Payer = name
	}
	if id := h.suggestCategory(model.TransactionIncome, in.GetPayer()); id != nil {
		in.CategoryId = id
	}
	if tags := h.suggestTags(model.TransactionIncome, in.GetPayer()); len(tags) > 0 {
		in.TagNames = tags
	}
	sharing := h.suggestSharing(in.AccountId, in.AmountNanos)
	if sharing.companion != nil {
		in.Companion = sharing.companion
	}
	if sharing.shared {
		in.IsShared = new(true)
		in.OwnShareNanos = sharing.ownShareNanos
	}
	return in
}

func (h *history) enrichTransfer(origins []*prosperv1.OriginKey, base *prosperv1.TransferDraft) *prosperv1.TransferDraft {
	t := proto.CloneOf(base)
	if name := h.suggestName(origins); name != nil {
		t.Description = name
	}
	if id := h.suggestCategory(model.TransactionTransfer, ""); id != nil {
		t.CategoryId = id
	}
	return t
}

// recordedNamesByRawDescription learns which name the user records each
// raw bank string under: an expense's vendor, an income's payer,
// otherwise the note.
func recordedNamesByRawDescription(snap *snapshot.Ledger) map[string]string {
	usages := make(map[string][]string)
	for _, o := range snap.Origins {
		raw := snap.OpenBankingDescriptionByExternalID[o.Key]
		if raw == "" {
			continue
		}
		t, ok := snap.CurrentVersion(o.InternalTransactionID)
		if !ok {
			// This is not always data inconsistency: the linked transaction might have been deleted.
			continue
		}
		name := t.Note
		switch t.Type {
		case model.TransactionIncome:
			if t.Payer != nil {
				name = *t.Payer
			}
		case model.TransactionExpense, model.TransactionThirdPartyExpense:
			if t.Vendor != nil {
				name = *t.Vendor
			}
		}
		if name == "" || name == raw {
			continue
		}
		usages[raw] = append(usages[raw], name)
	}
	out := make(map[string]string, len(usages))
	for raw, names := range usages {
		out[raw] = sliceutil.UniqMostFrequent(names)[0]
	}
	return out
}

// scopeFor builds the base historyScope (normalized transaction type and
// counterparty) for a recorded transaction, or false for types history ignores.
func scopeFor(t *model.Transaction) (historyScope, bool) {
	switch t.Type {
	case model.TransactionExpense, model.TransactionThirdPartyExpense:
		return historyScope{txType: model.TransactionExpense, name: normalizeName(nilToEmpty(t.Vendor))}, true
	case model.TransactionIncome:
		return historyScope{txType: model.TransactionIncome, name: normalizeName(nilToEmpty(t.Payer))}, true
	case model.TransactionTransfer:
		return historyScope{txType: model.TransactionTransfer}, true
	default:
		return historyScope{}, false
	}
}

// normalizeName canonicalizes a vendor/payer name for matching.
func normalizeName(name string) string {
	return strings.ToLower(strings.TrimSpace(name))
}

// nilToEmpty returns a vendor/payer pointer as an empty string when absent.
func nilToEmpty(name *string) string {
	if name == nil {
		return ""
	}
	return *name
}

// collect applies pick to every transaction and returns the accepted values.
func collect[T any](snap *snapshot.Ledger, pick func(t *model.Transaction) (T, bool)) []T {
	var out []T
	for i := range snap.Transactions {
		if v, ok := pick(&snap.Transactions[i]); ok {
			out = append(out, v)
		}
	}
	return out
}
