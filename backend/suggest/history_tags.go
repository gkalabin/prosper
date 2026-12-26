package suggest

import (
	"slices"

	"prosper/ledger/snapshot"
	"prosper/model"
)

// suggestTags returns the tags the user assigns to a majority of
// transactions recorded under txType and counterparty name.
func (h *history) suggestTags(txType model.TransactionType, name string) []string {
	name = normalizeName(name)
	if name == "" {
		return nil
	}
	return slices.Clone(h.rankedTags[historyScope{txType: txType, name: name}])
}

type tagTally struct {
	transactions int
	tagCounts    map[string]int
}

// rankedTagsByScope precomputes, per (txType, name), the tags the user
// attaches to a majority of the transactions recorded under that name.
func rankedTagsByScope(snap *snapshot.Ledger) map[historyScope][]string {
	tallies := make(map[historyScope]*tagTally)
	for i := range snap.Transactions {
		t := &snap.Transactions[i]
		scope, ok := scopeFor(t)
		if !ok || scope.name == "" {
			continue
		}
		ta := tallies[scope]
		if ta == nil {
			ta = &tagTally{tagCounts: make(map[string]int)}
			tallies[scope] = ta
		}
		ta.transactions++
		for _, tag := range snap.TagNamesByTransaction[t.ID] {
			ta.tagCounts[tag]++
		}
	}
	ranked := make(map[historyScope][]string, len(tallies))
	for scope, ta := range tallies {
		var frequent []string
		for tag, count := range ta.tagCounts {
			// Tags applied to only a minority are dropped so an occasional tag
			// doesn't become a standing suggestion.
			if count*2 > ta.transactions {
				frequent = append(frequent, tag)
			}
		}
		if len(frequent) == 0 {
			continue
		}
		slices.Sort(frequent)
		ranked[scope] = frequent
	}
	return ranked
}
