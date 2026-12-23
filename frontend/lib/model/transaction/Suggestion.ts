import {Amount} from '@/lib/Amount';
import {AmountWithUnit} from '@/lib/AmountWithUnit';
import {assert, assertDefined} from '@/lib/assert';
import {
  FormType,
  OriginKey,
  Suggestion,
} from '@/lib/grpc/gen/prosper/v1/ledger';
import {timestampToDate} from '@/lib/grpc/timestamp';
import {BankAccount, accountUnit} from '@/lib/model/BankAccount';
import {Stock} from '@/lib/model/Stock';
import {
  winnerFormType,
  winnerId,
  winnerMoneyNanos,
  winnerString,
  winnerTags,
  winnerTimestamp,
} from '@/lib/txsuggestions/candidate';

export function suggestionTimestamp(suggestion: Suggestion): Date {
  return timestampToDate(winnerTimestamp(suggestion.timestamp));
}

export function suggestionAmount(suggestion: Suggestion): Amount {
  return new Amount({amountNanos: winnerMoneyNanos(suggestion.amount, 0n)});
}

export function suggestionTagNames(suggestion: Suggestion): string[] {
  return winnerTags(suggestion.tags, []);
}

export function suggestionDescription(suggestion: Suggestion): string | null {
  return winnerString(suggestion.description, null);
}

export function suggestionFormType(
  suggestion: Suggestion
): Exclude<FormType, FormType.UNSPECIFIED> {
  const value = winnerFormType(suggestion.formType);
  if (value === undefined || value === FormType.UNSPECIFIED) {
    throw new Error(`Suggestion ${suggestionKey(suggestion)} has no form type`);
  }
  return value;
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
  const append = (accountId: number, suggestion: Suggestion) => {
    const accountSuggestions = byAccount.get(accountId) ?? [];
    byAccount.set(accountId, [...accountSuggestions, suggestion]);
  };
  for (const suggestion of suggestions) {
    const accountFromId = winnerId(suggestion.accountFromId);
    if (accountFromId) {
      append(accountFromId, suggestion);
    }
    const accountToId = winnerId(suggestion.accountToId);
    if (accountToId) {
      append(accountToId, suggestion);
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
  const formType = suggestionFormType(suggestion);
  switch (formType) {
    case FormType.INCOME:
      assert(
        winnerId(suggestion.accountToId) === accountId,
        `Account ${accountId} does not receive income suggestion`
      );
      return winnerMoneyNanos(suggestion.amount, 0n);
    case FormType.EXPENSE:
      assert(
        winnerId(suggestion.accountFromId) === accountId,
        `Account ${accountId} does not pay expense suggestion`
      );
      return -winnerMoneyNanos(suggestion.amount, 0n);
    case FormType.TRANSFER: {
      if (winnerId(suggestion.accountToId) === accountId) {
        const receivedNanos = winnerMoneyNanos(suggestion.amountReceived);
        assertDefined(receivedNanos);
        return receivedNanos;
      }
      assert(
        winnerId(suggestion.accountFromId) === accountId,
        `Account ${accountId} is neither side of transfer suggestion`
      );
      return -winnerMoneyNanos(suggestion.amount, 0n);
    }
    default:
      const _exhaustiveCheck: never = formType;
      throw new Error(
        `Cannot compute signed amount for form type ${_exhaustiveCheck}`
      );
  }
}
