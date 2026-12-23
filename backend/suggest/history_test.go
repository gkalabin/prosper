package suggest

import (
	"testing"

	prosperv1 "prosper/gen/prosper/v1"
	"prosper/ledger/snapshot"
)

// enrichedSuggestion runs the history enricher over a suggestion built from a fixture.
func enrichedSuggestion(f *fixture, s *prosperv1.Suggestion) *prosperv1.Suggestion {
	newHistory(f.snapshot(), dayZero).enrich(s)
	return s
}

// openBankingExpenseSuggestion is a suggestion as the open-banking source would
// emit it for a withdrawal. It registers the bank's raw description so
// the enricher's snapshot can recover it from the suggestion's origin, as it
// can in production where the suggestion's own transaction is stored.
func (f *fixture) openBankingExpenseSuggestion(externalID, rawDescription string, accountID int32, amountNanos int64) *prosperv1.Suggestion {
	f.descriptions = append(f.descriptions, snapshot.OpenBankingDescription{ExternalID: externalID, Description: rawDescription})
	s := &prosperv1.Suggestion{Origins: []*prosperv1.OriginKey{{Kind: OriginOpenBanking, Key: externalID}}}
	addFormType(&s.FormType, prosperv1.FormType_FORM_TYPE_EXPENSE, confidenceObserved)
	addTimestamp(&s.Timestamp, day(0), confidenceObserved)
	addMoney(&s.Amount, amountNanos, confidenceObserved)
	addID(&s.AccountFromId, accountID, confidenceObserved)
	addString(&s.Vendor, rawDescription, confidenceWeak)
	return s
}

func TestHistoryMapsRawDescriptionToRecordedVendor(t *testing.T) {
	f := newFixture()
	// "ZETTLE *STARBU" was recorded as Starbucks twice and once as Cafe.
	f.addExpense(10, day(-10), "Starbucks", 7, ledgerAccountChecking, 100)
	f.addExpense(11, day(-8), "Starbucks", 7, ledgerAccountChecking, 100)
	f.addExpense(12, day(-6), "Cafe", 7, ledgerAccountChecking, 100)
	f.addOpenBankingOrigin("a", "ZETTLE *STARBU", 10)
	f.addOpenBankingOrigin("b", "ZETTLE *STARBU", 11)
	f.addOpenBankingOrigin("c", "ZETTLE *STARBU", 12)

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "ZETTLE *STARBU", bankAccountChecking, 100))
	if c, _ := top(s.Vendor); c.GetValue() != "Starbucks" {
		t.Errorf("vendor = %q, want the learned Starbucks over the raw string", c.GetValue())
	}
}

func TestHistoryKeepsUnrecognizedRawString(t *testing.T) {
	f := newFixture()
	f.addExpense(10, day(-10), "Starbucks", 7, ledgerAccountChecking, 100)
	f.addOpenBankingOrigin("a", "ZETTLE *STARBU", 10)

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "NEVER SEEN", bankAccountChecking, 100))
	if c, _ := top(s.Vendor); c.GetValue() != "NEVER SEEN" {
		t.Errorf("vendor = %q, want the raw string to stand", c.GetValue())
	}
}

func TestHistoryConditionsCategoriesOnTheVendor(t *testing.T) {
	f := newFixture()
	f.addExpense(10, day(-10), "Starbucks", 7, ledgerAccountChecking, 100)
	f.addExpense(11, day(-9), "Starbucks", 7, ledgerAccountChecking, 100)
	f.addExpense(12, day(-8), "Rent", 9, ledgerAccountChecking, 100)
	f.addExpense(13, day(-7), "Rent", 9, ledgerAccountChecking, 100)
	f.addExpense(14, day(-6), "Rent", 9, ledgerAccountChecking, 100)

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "Starbucks", bankAccountChecking, 100))
	if c, _ := top(s.CategoryId); c.GetValue() != 7 {
		t.Errorf("category = %d, want the vendor's usual 7 over the overall most frequent", c.GetValue())
	}
}

func TestHistoryFallsBackToOverallFrequencyForUnknownVendor(t *testing.T) {
	f := newFixture()
	f.addExpense(10, day(-10), "Rent", 9, ledgerAccountChecking, 100)
	f.addExpense(11, day(-9), "Rent", 9, ledgerAccountChecking, 100)
	f.addExpense(12, day(-8), "Cafe", 7, ledgerAccountChecking, 100)

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "NEVER SEEN", bankAccountChecking, 100))
	if c, _ := top(s.CategoryId); c.GetValue() != 9 {
		t.Errorf("category = %d, want the overall most frequent 9", c.GetValue())
	}
}

func TestHistoryCategoryRelaxationIgnoresOldHabitsFirst(t *testing.T) {
	f := newFixture()
	// The vendor was recorded long ago under category 5; recent
	// unrelated expenses use category 9.
	f.addExpense(10, day(-200), "Starbucks", 5, ledgerAccountChecking, 100)
	f.addExpense(11, day(-1), "Rent", 9, ledgerAccountChecking, 100)

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "Starbucks", bankAccountChecking, 100))
	// Recency is relaxed before the vendor match, so the old vendor
	// category still ranks first.
	if c, _ := top(s.CategoryId); c.GetValue() != 5 {
		t.Errorf("category = %d, want the vendor's old category 5", c.GetValue())
	}
}

func TestHistoryProposesCategoriesForIncomeByPayer(t *testing.T) {
	f := newFixture()
	f.addIncome(10, day(-10), "ACME", 3, ledgerAccountChecking, 100)
	f.addIncome(11, day(-9), "ACME", 3, ledgerAccountChecking, 100)
	f.addIncome(12, day(-8), "Other", 4, ledgerAccountChecking, 100)

	s := &prosperv1.Suggestion{}
	addFormType(&s.FormType, prosperv1.FormType_FORM_TYPE_INCOME, confidenceObserved)
	addString(&s.Payer, "ACME", confidenceWeak)
	enrichedSuggestion(f, s)
	if c, _ := top(s.CategoryId); c.GetValue() != 3 {
		t.Errorf("income category = %d, want the payer's usual 3", c.GetValue())
	}
}

func TestHistoryProposesTransferCategory(t *testing.T) {
	f := newFixture()
	f.addTransfer(10, day(-10), 6, ledgerAccountChecking, ledgerAccountSavings, 100, 100)
	f.addExpense(11, day(-9), "Rent", 9, ledgerAccountChecking, 100)

	s := &prosperv1.Suggestion{}
	addFormType(&s.FormType, prosperv1.FormType_FORM_TYPE_TRANSFER, confidenceObserved)
	enrichedSuggestion(f, s)
	if c, _ := top(s.CategoryId); c.GetValue() != 6 {
		t.Errorf("transfer category = %d, want 6", c.GetValue())
	}
}

func TestHistoryProposesSharingForJointAccounts(t *testing.T) {
	f := newFixture()
	f.addSharedExpense(10, day(-10), "Groceries", 7, ledgerAccountJoint, 200, 100, "Bob")

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "TESCO", bankAccountJoint, 10_010_000_000))
	if c, _ := top(s.SharingType); c.GetValue() != prosperv1.SharingType_SHARING_TYPE_PAID_SELF_SHARED {
		t.Errorf("sharing type = %v, want PAID_SELF_SHARED for a joint account", c.GetValue())
	}
	if c, _ := top(s.Companion); c.GetValue() != "Bob" {
		t.Errorf("companion = %q, want the usual Bob", c.GetValue())
	}
	if c, _ := top(s.OwnShareAmount); c.GetValueNanos() != 5_010_000_000 {
		t.Errorf("own share = %d, want half the amount rounded to a cent", c.GetValueNanos())
	}
}

func TestHistoryDoesNotProposeSharingForSoloAccounts(t *testing.T) {
	f := newFixture()
	f.addSharedExpense(10, day(-10), "Groceries", 7, ledgerAccountJoint, 200, 100, "Bob")

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "TESCO", bankAccountChecking, 200))
	if len(s.SharingType) != 0 {
		t.Errorf("sharing proposed for a solo account: %v", s.SharingType)
	}
	// The companion is still proposed: it prefills turning on a split by hand.
	if c, _ := top(s.Companion); c.GetValue() != "Bob" {
		t.Errorf("companion = %q, want Bob", c.GetValue())
	}
}

func TestHistoryProposesThirdPartyPayerAndRepaymentCategories(t *testing.T) {
	f := newFixture()
	f.addThirdPartyExpense(10, day(-10), "Pizza", "Alice", 7, 30, 15)
	f.addExpense(11, day(-9), "Alice", 9, ledgerAccountChecking, 15)
	f.links = append(f.links, modelDebtLink(10, 11))

	s := enrichedSuggestion(f, f.openBankingExpenseSuggestion("x", "PIZZA", bankAccountChecking, 30))
	if c, _ := top(s.Payer); c.GetValue() != "Alice" {
		t.Errorf("payer = %q, want the usual third-party payer", c.GetValue())
	}
	if c, _ := top(s.RepaymentCategoryId); c.GetValue() != 9 {
		t.Errorf("repayment category = %d, want 9", c.GetValue())
	}
}
