package suggest

import (
	"context"
	"log"
	"slices"
	"strings"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	prosperv1 "prosper/gen/prosper/v1"
	"prosper/model"
)

// OpenBankingStore reads the user's stored open-banking transactions, grouped by mapped account.
type OpenBankingStore interface {
	StoredTransactions(ctx context.Context, userID int32) ([]model.AccountTransactions, error)
}

// OpenBankingSource proposes one observed suggestion per stored open-banking
// transaction, combining each matching withdrawal+deposit pair into a
// single transfer suggestion carrying both legs' origins.
type OpenBankingSource struct {
	store OpenBankingStore
}

func NewOpenBankingSource(store OpenBankingStore) *OpenBankingSource {
	return &OpenBankingSource{store: store}
}

// singleLeg is one stored open-banking transaction on a single account.
type singleLeg struct {
	externalTransactionID string
	description           string
	timestamp             time.Time
	signedAmountNanos     int64
	internalAccountID     int32
}

func (l singleLeg) isDeposit() bool { return l.signedAmountNanos > 0 }

func (l singleLeg) isWithdrawal() bool { return l.signedAmountNanos < 0 }

// absoluteAmountNanos is the leg's amount magnitude (always non-negative).
func (l singleLeg) absoluteAmountNanos() int64 {
	if l.signedAmountNanos < 0 {
		return -l.signedAmountNanos
	}
	return l.signedAmountNanos
}

func (s *OpenBankingSource) Propose(ctx context.Context, userID int32) ([]*prosperv1.Suggestion, error) {
	accounts, err := s.store.StoredTransactions(ctx, userID)
	if err != nil {
		return nil, err
	}
	var legs []singleLeg
	for _, acc := range accounts {
		for _, t := range acc.Transactions {
			if t.SignedAmountNanos == 0 {
				log.Printf("suggest: skipping open-banking transaction %q on account %d: zero amount",
					t.ExternalTransactionID, acc.InternalAccountID)
				continue
			}
			legs = append(legs, singleLeg{
				externalTransactionID: t.ExternalTransactionID,
				description:           t.Description,
				timestamp:             t.Timestamp,
				signedAmountNanos:     t.SignedAmountNanos,
				internalAccountID:     acc.InternalAccountID,
			})
		}
	}
	// The account order in the stored data is unspecified; sort so
	// transfer pairing and the resulting suggestions are deterministic.
	slices.SortFunc(legs, func(a, b singleLeg) int {
		if c := b.timestamp.Compare(a.timestamp); c != 0 {
			return c
		}
		return strings.Compare(a.externalTransactionID, b.externalTransactionID)
	})
	transfers, singles := pairTransfers(legs)
	suggestions := make([]*prosperv1.Suggestion, 0, len(transfers)+len(singles))
	for _, p := range transfers {
		suggestions = append(suggestions, transferSuggestion(p))
	}
	for _, l := range singles {
		suggestions = append(suggestions, legSuggestion(l))
	}
	return suggestions, nil
}

func legOrigin(l singleLeg) *prosperv1.OriginKey {
	return &prosperv1.OriginKey{Kind: OriginOpenBanking, Key: l.externalTransactionID}
}

// legSuggestion turns an unpaired open-banking transaction into an observed
// suggestion seeded with its amount, account, timestamp and raw bank text.
func legSuggestion(l singleLeg) *prosperv1.Suggestion {
	ts := timestamppb.New(l.timestamp)
	var draft *prosperv1.TransactionDraft
	if l.isDeposit() {
		draft = &prosperv1.TransactionDraft{
			Variant: &prosperv1.TransactionDraft_Income{
				Income: &prosperv1.IncomeDraft{
					Timestamp:   ts,
					AccountId:   new(l.internalAccountID),
					AmountNanos: new(l.absoluteAmountNanos()),
					Payer:       new(l.description),
				},
			},
		}
	} else {
		draft = &prosperv1.TransactionDraft{
			Variant: &prosperv1.TransactionDraft_Expense{
				Expense: &prosperv1.ExpenseDraft{
					Timestamp:   ts,
					AccountId:   new(l.internalAccountID),
					AmountNanos: new(l.absoluteAmountNanos()),
					Vendor:      new(l.description),
				},
			},
		}
	}
	return &prosperv1.Suggestion{
		Origins: []*prosperv1.OriginKey{legOrigin(l)},
		Options: singleOption(draft),
	}
}

func transferSuggestion(p transferPair) *prosperv1.Suggestion {
	draft := &prosperv1.TransactionDraft{
		Variant: &prosperv1.TransactionDraft_Transfer{
			Transfer: &prosperv1.TransferDraft{
				Timestamp:           timestamppb.New(p.withdrawal.timestamp),
				FromAccountId:       new(p.withdrawal.internalAccountID),
				ToAccountId:         new(p.deposit.internalAccountID),
				AmountSentNanos:     new(p.withdrawal.absoluteAmountNanos()),
				AmountReceivedNanos: new(p.deposit.absoluteAmountNanos()),
				Description:         new(p.withdrawal.description),
			},
		},
	}
	return &prosperv1.Suggestion{
		Origins: []*prosperv1.OriginKey{legOrigin(p.withdrawal), legOrigin(p.deposit)},
		Options: singleOption(draft),
	}
}
