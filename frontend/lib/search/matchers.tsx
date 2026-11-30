import {Bank, BankAccount} from '@/lib/model/BankAccount';
import {CategoryTree, getNameWithAncestors} from '@/lib/model/Category';
import {Tag} from '@/lib/model/Tag';
import {Trip} from '@/lib/model/Trip';
import {
  Transaction,
  isExpense,
  isIncome,
  isOpeningBalance,
  isPersonalExpense,
  isThirdPartyExpense,
  isTransfer,
  otherPartyName,
  transactionBank,
  transactionBankAccount,
  transactionTags,
  transactionTrip,
} from '@/lib/model/transaction/Transaction';
import {
  incomingBank,
  incomingBankAccount,
  outgoingBank,
  outgoingBankAccount,
} from '@/lib/model/transaction/Transfer';
import {parseAmountAsNanos} from '@/lib/util/util';
import {
  endOfDay,
  endOfMonth,
  format,
  isAfter,
  isBefore,
  isValid,
  isWithinInterval,
  parse,
  type Interval,
} from 'date-fns';

export enum CaseMatch {
  Exact,
  CaseInsensitive,
}

export enum ComparisonOperator {
  LessThan,
  LessThanOrEqual,
  GreaterThan,
  GreaterThanOrEqual,
}

export function matchAnyField(
  t: Transaction,
  term: string,
  c: CaseMatch,
  banks: Bank[],
  bankAccounts: BankAccount[],
  categoryTree: CategoryTree,
  trips: Trip[],
  tags: Tag[]
): boolean {
  return (
    matchNote(t, term, c) ||
    matchVendor(t, term, c) ||
    matchPayer(t, term, c) ||
    matchOtherParty(t, term, c) ||
    matchAmount(t, term) ||
    matchTransactionId(t, term) ||
    matchBank(t, term, c, banks, bankAccounts) ||
    matchBankAccount(t, term, c, bankAccounts) ||
    matchCategory(t, term, c, categoryTree) ||
    matchTrip(t, term, c, trips) ||
    matchTag(t, term, c, tags) ||
    matchDate(t, term) ||
    matchType(t, term)
  );
}

export function matchField(
  t: Transaction,
  fieldName: string,
  term: string,
  c: CaseMatch,
  banks: Bank[],
  bankAccounts: BankAccount[],
  categoryTree: CategoryTree,
  trips: Trip[],
  tags: Tag[]
): boolean {
  if (includesIgnoreCase(fieldName, ['note', 'description', 'd'])) {
    return matchNote(t, term, c);
  }
  if (includesIgnoreCase(fieldName, ['vendor', 'payee', 'recipient', 'v'])) {
    return matchVendor(t, term, c);
  }
  if (includesIgnoreCase(fieldName, ['payer'])) {
    return matchPayer(t, term, c);
  }
  if (includesIgnoreCase(fieldName, ['otherParty', 'splitWith'])) {
    return matchOtherParty(t, term, c);
  }
  if (includesIgnoreCase(fieldName, ['amount', 'amt', 'price'])) {
    return matchAmount(t, term);
  }
  if (includesIgnoreCase(fieldName, ['id'])) {
    return matchTransactionId(t, term);
  }
  if (includesIgnoreCase(fieldName, ['bank', 'b'])) {
    return (
      matchBankId(t, term, bankAccounts) ||
      matchBank(t, term, c, banks, bankAccounts)
    );
  }
  if (includesIgnoreCase(fieldName, ['account', 'acc'])) {
    return (
      matchBankAccountId(t, term) || matchBankAccount(t, term, c, bankAccounts)
    );
  }
  if (includesIgnoreCase(fieldName, ['category', 'c'])) {
    return matchCategoryId(t, term) || matchCategory(t, term, c, categoryTree);
  }
  if (includesIgnoreCase(fieldName, ['trip'])) {
    return matchTripId(t, term) || matchTrip(t, term, c, trips);
  }
  if (includesIgnoreCase(fieldName, ['tag'])) {
    return matchTagId(t, term) || matchTag(t, term, c, tags);
  }
  if (includesIgnoreCase(fieldName, ['date', 'd', 'on'])) {
    return matchDate(t, term);
  }
  if (includesIgnoreCase(fieldName, ['type', 't'])) {
    return matchType(t, term);
  }
  return false;
}

export function compareField(
  t: Transaction,
  fieldName: string,
  op: ComparisonOperator,
  term: string
): boolean {
  if (includesIgnoreCase(fieldName, ['amount', 'amt', 'price'])) {
    return compareAmount(t, term, op);
  }
  if (includesIgnoreCase(fieldName, ['date', 'd'])) {
    return compareDate(t, term, op);
  }
  return false;
}

function matchNote(t: Transaction, term: string, c: CaseMatch): boolean {
  return !isOpeningBalance(t) && includes(t.note, term, c);
}

function matchVendor(t: Transaction, term: string, c: CaseMatch): boolean {
  if (!isExpense(t)) {
    return false;
  }
  return includes(t.vendor, term, c);
}

function matchPayer(t: Transaction, term: string, c: CaseMatch): boolean {
  if (!isIncome(t)) {
    return false;
  }
  return includes(t.payer, term, c);
}

function matchOtherParty(t: Transaction, term: string, c: CaseMatch): boolean {
  if (isTransfer(t) || isOpeningBalance(t)) {
    return false;
  }
  const otherParty = otherPartyName(t);
  if (!otherParty) {
    return false;
  }
  return includes(otherParty, term, c);
}

function matchAmount(t: Transaction, term: string): boolean {
  const termNanos = parseAmountAsNanos(term);
  if (!termNanos) {
    return false;
  }
  if (isTransfer(t)) {
    return t.sentAmountNanos == termNanos || t.receivedAmountNanos == termNanos;
  }
  return t.amountNanos == termNanos;
}

function compareAmount(
  t: Transaction,
  term: string,
  op: ComparisonOperator
): boolean {
  const termNanos = parseAmountAsNanos(term);
  if (!termNanos) {
    return false;
  }
  if (isTransfer(t)) {
    switch (op) {
      case ComparisonOperator.LessThan:
        return (
          t.sentAmountNanos < termNanos || t.receivedAmountNanos < termNanos
        );
      case ComparisonOperator.LessThanOrEqual:
        return (
          t.sentAmountNanos <= termNanos || t.receivedAmountNanos <= termNanos
        );
      case ComparisonOperator.GreaterThan:
        return (
          t.sentAmountNanos > termNanos || t.receivedAmountNanos > termNanos
        );
      case ComparisonOperator.GreaterThanOrEqual:
        return (
          t.sentAmountNanos >= termNanos || t.receivedAmountNanos >= termNanos
        );
    }
  }
  switch (op) {
    case ComparisonOperator.LessThan:
      return t.amountNanos < termNanos;
    case ComparisonOperator.LessThanOrEqual:
      return t.amountNanos <= termNanos;
    case ComparisonOperator.GreaterThan:
      return t.amountNanos > termNanos;
    case ComparisonOperator.GreaterThanOrEqual:
      return t.amountNanos >= termNanos;
  }
}

function matchTransactionId(t: Transaction, term: string): boolean {
  return equals(t.id, term);
}

function matchBank(
  t: Transaction,
  term: string,
  c: CaseMatch,
  banks: Bank[],
  bankAccounts: BankAccount[]
): boolean {
  if (isThirdPartyExpense(t)) {
    return false;
  }
  if (isTransfer(t)) {
    const bankFrom = outgoingBank(t, banks, bankAccounts);
    if (includes(bankFrom.name, term, c)) {
      return true;
    }
    const bankTo = incomingBank(t, banks, bankAccounts);
    if (includes(bankTo.name, term, c)) {
      return true;
    }
    return false;
  }
  const bank = transactionBank(t, banks, bankAccounts);
  return includes(bank.name, term, c);
}

function matchBankId(
  t: Transaction,
  term: string,
  bankAccounts: BankAccount[]
): boolean {
  if (isThirdPartyExpense(t)) {
    return false;
  }
  if (isTransfer(t)) {
    const accountFrom = outgoingBankAccount(t, bankAccounts);
    const accountTo = incomingBankAccount(t, bankAccounts);
    return equals(accountFrom.bankId, term) || equals(accountTo.bankId, term);
  }
  const account = transactionBankAccount(t, bankAccounts);
  return equals(account.bankId, term);
}

function matchBankAccount(
  t: Transaction,
  term: string,
  c: CaseMatch,
  bankAccounts: BankAccount[]
): boolean {
  if (isThirdPartyExpense(t)) {
    return false;
  }
  if (isTransfer(t)) {
    const accountFrom = outgoingBankAccount(t, bankAccounts);
    if (includes(accountFrom.name, term, c)) {
      return true;
    }
    const accountTo = incomingBankAccount(t, bankAccounts);
    if (includes(accountTo.name, term, c)) {
      return true;
    }
    return false;
  }
  const account = transactionBankAccount(t, bankAccounts);
  return includes(account.name, term, c);
}

function matchBankAccountId(t: Transaction, term: string): boolean {
  if (isThirdPartyExpense(t)) {
    return false;
  }
  if (isTransfer(t)) {
    return equals(t.fromAccountId, term) || equals(t.toAccountId, term);
  }
  return equals(t.accountId, term);
}

function matchCategory(
  t: Transaction,
  term: string,
  c: CaseMatch,
  categoryTree: CategoryTree
): boolean {
  if (isOpeningBalance(t)) {
    return false;
  }
  const name = getNameWithAncestors(t.categoryId, categoryTree);
  return includes(name, term, c);
}

function matchCategoryId(t: Transaction, term: string): boolean {
  if (isOpeningBalance(t)) {
    return false;
  }
  return equals(t.categoryId, term);
}

function matchTrip(
  t: Transaction,
  term: string,
  c: CaseMatch,
  trips: Trip[]
): boolean {
  if (isTransfer(t) || isOpeningBalance(t) || !t.tripId) {
    return false;
  }
  const trip = transactionTrip(t, trips);
  if (!trip) {
    return false;
  }
  return includes(trip.name, term, c);
}

function matchTripId(t: Transaction, term: string): boolean {
  if (isTransfer(t) || isOpeningBalance(t) || !t.tripId) {
    return false;
  }
  return equals(t.tripId, term);
}

function matchTag(
  t: Transaction,
  term: string,
  c: CaseMatch,
  allTags: Tag[]
): boolean {
  const tags = transactionTags(t, allTags);
  for (const t of tags) {
    if (includes(t.name, term, c)) {
      return true;
    }
  }
  return false;
}

function matchTagId(t: Transaction, term: string): boolean {
  if (isOpeningBalance(t)) {
    return false;
  }
  for (const tagId of t.tagsIds) {
    if (equals(tagId, term)) {
      return true;
    }
  }
  return false;
}

const DATE_FORMATS = [
  {pattern: 'yyyy-MM-dd', end: endOfDay},
  {pattern: 'yyyy-MM', end: endOfMonth},
];

function parseDateInterval(term: string): Interval | null {
  for (const {pattern, end} of DATE_FORMATS) {
    const start = parse(term, pattern, new Date());
    if (isValid(start) && format(start, pattern) === term) {
      return {start, end: end(start)};
    }
  }
  return null;
}

function matchDate(t: Transaction, term: string): boolean {
  const interval = parseDateInterval(term);
  return interval !== null && isWithinInterval(t.timestampEpoch, interval);
}

function matchType(t: Transaction, term: string): boolean {
  if (includesIgnoreCase(term, ['transfer'])) {
    return isTransfer(t);
  }
  if (includesIgnoreCase(term, ['income'])) {
    return isIncome(t);
  }
  if (includesIgnoreCase(term, ['expense'])) {
    return isExpense(t);
  }
  if (includesIgnoreCase(term, ['personal'])) {
    return isPersonalExpense(t);
  }
  if (includesIgnoreCase(term, ['thirdParty', 'external'])) {
    return isThirdPartyExpense(t);
  }
  return false;
}

function compareDate(
  t: Transaction,
  term: string,
  op: ComparisonOperator
): boolean {
  const interval = parseDateInterval(term);
  if (!interval) {
    return false;
  }
  switch (op) {
    case ComparisonOperator.LessThan:
      return isBefore(t.timestampEpoch, interval.start);
    case ComparisonOperator.LessThanOrEqual:
      return !isAfter(t.timestampEpoch, interval.end);
    case ComparisonOperator.GreaterThan:
      return isAfter(t.timestampEpoch, interval.end);
    case ComparisonOperator.GreaterThanOrEqual:
      return !isBefore(t.timestampEpoch, interval.start);
  }
}

function includes(
  fieldValue: string,
  originalTerm: string,
  c: CaseMatch
): boolean {
  if (c == CaseMatch.Exact) {
    return fieldValue.includes(originalTerm);
  }
  const term = originalTerm.toLowerCase();
  return fieldValue.toLowerCase().includes(term);
}

function includesIgnoreCase(fieldName: string, options: string[]): boolean {
  return options.map(o => o.toLowerCase()).includes(fieldName.toLowerCase());
}

function equals(id: number, term: string): boolean {
  return id.toString() == term;
}
