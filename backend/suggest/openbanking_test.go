package suggest

import (
	"context"
	"testing"
	"time"

	prosperv1 "prosper/gen/prosper/v1"
	"prosper/model"
)

// fakeBank serves a fixed StoredTransactions response.
type fakeBank struct {
	accounts []model.AccountTransactions
}

func (f *fakeBank) StoredTransactions(_ context.Context, _ int32) ([]model.AccountTransactions, error) {
	return f.accounts, nil
}

func bankTx(externalID string, ts time.Time, description string, signedAmountNanos int64) model.OpenBankingTransaction {
	return model.OpenBankingTransaction{
		ExternalTransactionID: externalID,
		Timestamp:             ts,
		Description:           description,
		SignedAmountNanos:     signedAmountNanos,
	}
}

func suggestionsFor(t *testing.T, accounts ...model.AccountTransactions) []*prosperv1.Suggestion {
	t.Helper()
	src := NewOpenBankingSource(&fakeBank{accounts: accounts})
	suggestions, err := src.Propose(context.Background(), 1)
	if err != nil {
		t.Fatalf("Propose() error: %v", err)
	}
	return suggestions
}

func requireSingleDraft(t *testing.T, s *prosperv1.Suggestion) *prosperv1.TransactionDraft {
	t.Helper()
	d, err := mustSingleDraft(s)
	if err != nil {
		t.Fatalf("mustSingleDraft() error: %v", err)
	}
	return d
}

func requireExpenseDraft(t *testing.T, s *prosperv1.Suggestion) *prosperv1.ExpenseDraft {
	t.Helper()
	d := requireSingleDraft(t, s)
	e := d.GetExpense()
	if e == nil {
		t.Fatalf("expected expense draft, got %T", d.GetVariant())
	}
	return e
}

func requireIncomeDraft(t *testing.T, s *prosperv1.Suggestion) *prosperv1.IncomeDraft {
	t.Helper()
	d := requireSingleDraft(t, s)
	in := d.GetIncome()
	if in == nil {
		t.Fatalf("expected income draft, got %T", d.GetVariant())
	}
	return in
}

func requireTransferDraft(t *testing.T, s *prosperv1.Suggestion) *prosperv1.TransferDraft {
	t.Helper()
	d := requireSingleDraft(t, s)
	tr := d.GetTransfer()
	if tr == nil {
		t.Fatalf("expected transfer draft, got %T", d.GetVariant())
	}
	return tr
}

func TestOpenBankingWithdrawalSuggestion(t *testing.T) {
	ts := day(0)
	suggestions := suggestionsFor(t, model.AccountTransactions{
		InternalAccountID: bankAccountChecking,
		Transactions:      []model.OpenBankingTransaction{bankTx("w1", ts, "ZETTLE *STARBU", -4_500_000_000)},
	})
	if len(suggestions) != 1 {
		t.Fatalf("got %d suggestions, want 1", len(suggestions))
	}
	s := suggestions[0]
	if len(s.Origins) != 1 || s.Origins[0].Key != "w1" {
		t.Errorf("suggestion origins = %v", s.Origins)
	}
	e := requireExpenseDraft(t, s)
	if e.GetAmountNanos() != 4_500_000_000 {
		t.Errorf("amount = %d, want absolute value", e.GetAmountNanos())
	}
	if e.GetAccountId() != bankAccountChecking {
		t.Errorf("account = %d, want %d", e.GetAccountId(), bankAccountChecking)
	}
	if e.GetVendor() != "ZETTLE *STARBU" {
		t.Errorf("vendor = %q, want the raw string", e.GetVendor())
	}
	if e.Payer != nil {
		t.Errorf("withdrawal proposed a payer: %v", *e.Payer)
	}
}

func TestOpenBankingDepositSuggestion(t *testing.T) {
	suggestions := suggestionsFor(t, model.AccountTransactions{
		InternalAccountID: bankAccountChecking,
		Transactions:      []model.OpenBankingTransaction{bankTx("d1", day(0), "ACME PAYROLL", 7_000_000_000)},
	})
	s := suggestions[0]
	in := requireIncomeDraft(t, s)
	if in.GetAccountId() != bankAccountChecking {
		t.Errorf("receiving account = %d, want %d", in.GetAccountId(), bankAccountChecking)
	}
	if in.GetPayer() != "ACME PAYROLL" {
		t.Errorf("payer = %q, want the raw string", in.GetPayer())
	}
}

func TestOpenBankingSkipsMalformedTransactions(t *testing.T) {
	suggestions := suggestionsFor(t, model.AccountTransactions{
		InternalAccountID: bankAccountChecking,
		Transactions: []model.OpenBankingTransaction{
			bankTx("zero", day(0), "zero amount", 0),
			bankTx("ok", day(0), "fine", -100),
		},
	})
	if len(suggestions) != 1 || suggestions[0].Origins[0].Key != "ok" {
		t.Errorf("got %d suggestions, want only the well-formed one", len(suggestions))
	}
}

func TestOpenBankingPairsTransfer(t *testing.T) {
	withdrawalTime := day(0)
	suggestions := suggestionsFor(t,
		model.AccountTransactions{
			InternalAccountID: bankAccountChecking,
			Transactions:      []model.OpenBankingTransaction{bankTx("w1", withdrawalTime, "To savings", -100_000_000_000)},
		},
		model.AccountTransactions{
			InternalAccountID: bankAccountSavings,
			Transactions:      []model.OpenBankingTransaction{bankTx("d1", withdrawalTime.Add(30*time.Minute), "From checking", 100_000_000_000)},
		},
	)
	if len(suggestions) != 1 {
		t.Fatalf("got %d suggestions, want one transfer", len(suggestions))
	}
	s := suggestions[0]
	tr := requireTransferDraft(t, s)
	if len(s.Origins) != 2 || s.Origins[0].Key != "w1" || s.Origins[1].Key != "d1" {
		t.Errorf("transfer origins = %v, want withdrawal then deposit", s.Origins)
	}
	if tr.GetFromAccountId() != bankAccountChecking {
		t.Errorf("from account = %d, want %d", tr.GetFromAccountId(), bankAccountChecking)
	}
	if tr.GetToAccountId() != bankAccountSavings {
		t.Errorf("to account = %d, want %d", tr.GetToAccountId(), bankAccountSavings)
	}
	if !tr.GetTimestamp().AsTime().Equal(withdrawalTime) {
		t.Errorf("timestamp = %v, want the withdrawal's %v", tr.GetTimestamp().AsTime(), withdrawalTime)
	}
	if tr.GetDescription() != "To savings" {
		t.Errorf("description = %q, want the withdrawal's raw string", tr.GetDescription())
	}
}
