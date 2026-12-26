package suggest

import (
	prosperv1 "prosper/gen/prosper/v1"
	"prosper/ledger/snapshot"
	"prosper/model"
	"prosper/moneyutil"
	"prosper/sliceutil"
)

// sharingSuggestion holds the sharing fields history suggests for a draft.
type sharingSuggestion struct {
	companion     *string
	shared        bool
	ownShareNanos *int64
}

// suggestName returns the vendor, payer, or description the user most
// frequently records for the origins' raw bank text, or nil when none
// has been learned.
func (h *history) suggestName(origins []*prosperv1.OriginKey) *string {
	if len(origins) == 0 || origins[0].Kind != OriginOpenBanking {
		return nil
	}
	raw := h.snap.OpenBankingDescriptionByExternalID[origins[0].Key]
	name, ok := h.nameByRawDescription[raw]
	if !ok {
		return nil
	}
	return &name
}

// suggestSharing returns the usual companion and, for joint accounts, marks
// the transaction shared at half the amount rounded to a cent.
func (h *history) suggestSharing(accountID *int32, amountNanos *int64) sharingSuggestion {
	var out sharingSuggestion
	if h.mostFrequentCompanion != "" {
		out.companion = new(h.mostFrequentCompanion)
	}
	if accountID == nil || !h.jointAccountIDs[*accountID] {
		return out
	}
	out.shared = true
	if amountNanos != nil {
		out.ownShareNanos = new(moneyutil.RoundNanosToCent(*amountNanos / 2))
	}
	return out
}

// findMostFrequentCompanion finds the companion the user most frequently splits
// transactions with. Returns an empty string when there are no shared splits.
func findMostFrequentCompanion(snap *snapshot.Ledger) string {
	companions := sliceutil.UniqMostFrequent(collect(snap, func(t *model.Transaction) (string, bool) {
		splits := snap.SplitsByTransaction[t.ID]
		if len(splits) == 0 || splits[0].CompanionName == "" {
			return "", false
		}
		return splits[0].CompanionName, true
	}))
	if len(companions) == 0 {
		return ""
	}
	return companions[0]
}

// findMostFrequentThirdPartyPayer finds the most frequent payer on the user's
// behalf. Returns an empty string when there are no third-party expenses.
func findMostFrequentThirdPartyPayer(snap *snapshot.Ledger) string {
	payers := sliceutil.UniqMostFrequent(collect(snap, func(t *model.Transaction) (string, bool) {
		if t.Type != model.TransactionThirdPartyExpense || t.Payer == nil || *t.Payer == "" {
			return "", false
		}
		return *t.Payer, true
	}))
	if len(payers) == 0 {
		return ""
	}
	return payers[0]
}
