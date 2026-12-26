import {AmountWithUnit} from '@/lib/AmountWithUnit';
import {assert, assertDefined} from '@/lib/assert';
import {
  OriginKey,
  Suggestion,
  TransactionDraft,
} from '@/lib/grpc/gen/prosper/v1/ledger';
import {timestampToDate} from '@/lib/grpc/timestamp';
import {BankAccount, accountUnit} from '@/lib/model/BankAccount';
import {Stock} from '@/lib/model/Stock';

type DefinedVariant = Exclude<
  TransactionDraft['variant'],
  {oneofKind: undefined}
>;

export type SingleDraft = Omit<TransactionDraft, 'variant'> & {
  variant: DefinedVariant;
};

export function mustSingleDraft(suggestion: Suggestion): SingleDraft {
  assert(
    suggestion.options.length === 1,
    `Suggestion ${suggestionKey(suggestion)} expected 1 draft option, got ${suggestion.options.length}`
  );
  const draft = suggestion.options[0].draft;
  assertDefined(draft, `Suggestion ${suggestionKey(suggestion)} has no draft`);
  if (draft.variant.oneofKind === undefined) {
    throw new Error(
      `Suggestion ${suggestionKey(suggestion)} has no draft variant`
    );
  }
  return {...draft, variant: draft.variant};
}

export function suggestionTimestamp(suggestion: Suggestion): Date {
  const v = mustSingleDraft(suggestion).variant;
  switch (v.oneofKind) {
    case 'expense':
      return timestampToDate(v.expense.timestamp);
    case 'income':
      return timestampToDate(v.income.timestamp);
    case 'transfer':
      return timestampToDate(v.transfer.timestamp);
  }
}

export function sameEvent(a: Suggestion, b: Suggestion): boolean {
  const aIds = originIds(a.origins);
  const bIds = originIds(b.origins);
  return (
    aIds.length > 0 &&
    aIds.length === bIds.length &&
    aIds.every((id, i) => id === bIds[i])
  );
}

function originIds(origins: OriginKey[]): string[] {
  return origins.map(o => `${o.kind}:${o.key}`).sort();
}

export function isRecorded(suggestion: Suggestion): boolean {
  return suggestion.recordedTransactionIds.length > 0;
}

export function suggestionKey(suggestion: Suggestion): string {
  return originIds(suggestion.origins).join(',');
}

export function groupSuggestionsByAccountId(
  suggestions: Suggestion[]
): Map<number, Suggestion[]> {
  const byAccount = new Map<number, Suggestion[]>();
  const append = (accountId: number | undefined, suggestion: Suggestion) => {
    assertDefined(
      accountId,
      `Suggestion ${suggestionKey(suggestion)} has no account`
    );
    const accountSuggestions = byAccount.get(accountId) ?? [];
    byAccount.set(accountId, [...accountSuggestions, suggestion]);
  };
  for (const suggestion of suggestions) {
    const v = mustSingleDraft(suggestion).variant;
    switch (v.oneofKind) {
      case 'expense':
        append(v.expense.accountId, suggestion);
        break;
      case 'income':
        append(v.income.accountId, suggestion);
        break;
      case 'transfer':
        append(v.transfer.fromAccountId, suggestion);
        if (v.transfer.toAccountId !== v.transfer.fromAccountId) {
          append(v.transfer.toAccountId, suggestion);
        }
        break;
    }
  }
  return byAccount;
}

// signedAmountForAccount returns how the suggestion moves the given account's balance.
export function signedAmountForAccount(
  suggestion: Suggestion,
  account: BankAccount,
  stocks: Stock[]
): AmountWithUnit {
  return new AmountWithUnit({
    amountNanos: signedNanosForAccount(suggestion, account.id),
    unit: accountUnit(account, stocks),
  });
}

function signedNanosForAccount(
  suggestion: Suggestion,
  accountId: number
): bigint {
  const v = mustSingleDraft(suggestion).variant;
  switch (v.oneofKind) {
    case 'income':
      assert(
        v.income.accountId === accountId,
        `Account ${accountId} does not receive income suggestion`
      );
      return v.income.amountNanos ?? 0n;
    case 'expense':
      assert(
        v.expense.accountId === accountId,
        `Account ${accountId} does not pay expense suggestion`
      );
      return -(v.expense.amountNanos ?? 0n);
    case 'transfer': {
      if (v.transfer.toAccountId === accountId) {
        assertDefined(v.transfer.amountReceivedNanos);
        return v.transfer.amountReceivedNanos;
      }
      assert(
        v.transfer.fromAccountId === accountId,
        `Account ${accountId} is neither side of transfer suggestion`
      );
      return -(v.transfer.amountSentNanos ?? 0n);
    }
  }
}
