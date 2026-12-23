package suggest

import (
	"log"
	"slices"

	prosperv1 "prosper/gen/prosper/v1"
	"prosper/ledger/common"
	"prosper/ledger/snapshot"
)

// recallFromSnapshot fills each suggestion's RecordedTransactionIds with the live
// transactions already recorded from its origins, and marks suggestions
// whose origins are ignored.
func recallFromSnapshot(snap *snapshot.Ledger, suggestions []*prosperv1.Suggestion) {
	transactionsByOrigin := make(map[common.OriginKey][]int32)
	for _, o := range snap.Origins {
		key := common.OriginKey{Kind: o.OriginKind, Key: o.Key}
		transactionsByOrigin[key] = append(transactionsByOrigin[key], o.InternalTransactionID)
	}
	for _, s := range suggestions {
		var recorded []int32
		for _, o := range s.Origins {
			kind, ok := common.OriginKindToModel(o.Kind)
			if !ok {
				log.Printf("suggest: skipping suggestion origin with unknown kind %v (key %q)", o.Kind, o.Key)
				continue
			}
			key := common.OriginKey{Kind: kind, Key: o.Key}
			for _, recordedID := range transactionsByOrigin[key] {
				current, ok := snap.CurrentVersion(recordedID)
				if !ok {
					// The recording was voided; the event is unrecorded again.
					continue
				}
				if !slices.Contains(recorded, current.ID) {
					recorded = append(recorded, current.ID)
				}
			}
			if snap.IgnoredOrigins[key] {
				s.Ignored = true
			}
		}
		slices.Sort(recorded)
		s.RecordedTransactionIds = recorded
	}
}
