package suggest

import (
	"slices"
	"time"

	"prosper/ledger/snapshot"
	"prosper/model"
	"prosper/sliceutil"
)

// suggestCategory returns the category the user most frequently records for
// transactions of txType and counterparty name, or nil when history has none.
func (h *history) suggestCategory(txType model.TransactionType, name string) *int32 {
	ids := h.topCategories(txType, name, 1)
	if len(ids) == 0 {
		return nil
	}
	return &ids[0]
}

// suggestRepaymentCategory returns the category the user most frequently
// records debt repayments under, or nil when history has none.
func (h *history) suggestRepaymentCategory() *int32 {
	var ids []int32
	for _, link := range h.snap.Links {
		if link.LinkType != model.LinkDebtSettling {
			continue
		}
		repayment, ok := h.snap.CurrentVersion(link.LinkedTransactionID)
		if !ok || repayment.CategoryID == nil {
			continue
		}
		ids = append(ids, *repayment.CategoryID)
	}
	categories := sliceutil.UniqMostFrequent(ids)
	if len(categories) == 0 {
		return nil
	}
	return &categories[0]
}

// rankedCategoriesByScope precomputes every category ranking topCategories
// may consult, in one pass over the ledger.
func rankedCategoriesByScope(snap *snapshot.Ledger, now time.Time) map[historyScope][]int32 {
	recentCutoff := now.AddDate(0, -recentWindowMonths, 0)
	idsByScope := make(map[historyScope][]int32)
	for i := range snap.Transactions {
		t := &snap.Transactions[i]
		if t.CategoryID == nil {
			continue
		}
		base, ok := scopeFor(t)
		if !ok {
			continue
		}
		recent := t.Timestamp.After(recentCutoff)
		scopes := []historyScope{{txType: base.txType}}
		if recent {
			scopes = append(scopes, historyScope{txType: base.txType, recent: true})
		}
		if base.name != "" {
			scopes = append(scopes, base)
			if recent {
				scopes = append(scopes, historyScope{txType: base.txType, name: base.name, recent: true})
			}
		}
		for _, scope := range scopes {
			idsByScope[scope] = append(idsByScope[scope], *t.CategoryID)
		}
	}
	ranked := make(map[historyScope][]int32, len(idsByScope))
	for scope, ids := range idsByScope {
		ranked[scope] = sliceutil.UniqMostFrequent(ids)
	}
	return ranked
}

// topCategories returns up to want category ids for txType, most frequently
// used first. Transactions recorded under name (ignoring case and surrounding
// spaces) rank ahead of the rest, recent ones ahead of older ones: the
// narrowest ranking is consulted first and relaxed until want categories are
// found.
func (h *history) topCategories(txType model.TransactionType, name string, want int) []int32 {
	var scopes []historyScope
	if name = normalizeName(name); name != "" {
		scopes = []historyScope{
			{txType: txType, name: name, recent: true},
			{txType: txType, name: name},
			{txType: txType},
		}
	} else {
		scopes = []historyScope{
			{txType: txType, recent: true},
			{txType: txType},
		}
	}
	var result []int32
	for _, scope := range scopes {
		for _, id := range h.rankedCategories[scope] {
			if !slices.Contains(result, id) {
				result = append(result, id)
			}
		}
		if len(result) >= want {
			break
		}
	}
	if len(result) > want {
		result = result[:want]
	}
	return result
}
