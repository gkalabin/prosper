import {suggestionSummary} from '@/components/txform/suggestions/summary';
import {Button} from '@/components/ui/button';
import {AmountWithUnit} from '@/lib/AmountWithUnit';
import {assertDefined} from '@/lib/assert';
import {useCoreDataContext} from '@/lib/context/CoreDataContext';
import {Suggestion} from '@/lib/grpc/gen/prosper/v1/ledger';
import {accountUnit, mustFindBankAccount} from '@/lib/model/BankAccount';
import {
  mustSingleDraft,
  suggestionKey,
} from '@/lib/model/transaction/Suggestion';
import {CheckIcon} from '@heroicons/react/24/outline';

// CollapsedSummary is the one-line receipt the suggestions panel shrinks to after a pick.
export function CollapsedSummary({
  suggestion,
  onChange,
  disabled,
}: {
  suggestion: Suggestion;
  onChange: () => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-input bg-card p-3 shadow-sm">
      <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-tint text-accent">
        <CheckIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
          Prefilled from suggestion
        </div>
        <div className="mt-0.5 truncate text-sm font-semibold">
          {suggestionSummary(suggestion)}
          {' · '}
          <SuggestionAmount suggestion={suggestion} />
        </div>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={onChange}
        disabled={disabled}
      >
        Change
      </Button>
    </div>
  );
}

function SuggestionAmount({suggestion}: {suggestion: Suggestion}) {
  const {bankAccounts, stocks} = useCoreDataContext();
  const v = mustSingleDraft(suggestion).variant;
  const format = (amountNanos: bigint, accountId: number | undefined) => {
    assertDefined(
      accountId,
      `Suggestion ${suggestionKey(suggestion)} (${v.oneofKind}) has no account`
    );
    const account = mustFindBankAccount(bankAccounts, accountId);
    return new AmountWithUnit({
      amountNanos,
      unit: accountUnit(account, stocks),
    }).format();
  };
  let formatted: string;
  switch (v.oneofKind) {
    case 'expense':
      formatted = format(-(v.expense.amountNanos ?? 0n), v.expense.accountId);
      break;
    case 'income':
      formatted = format(v.income.amountNanos ?? 0n, v.income.accountId);
      break;
    case 'transfer':
      formatted = format(
        v.transfer.amountSentNanos ?? 0n,
        v.transfer.fromAccountId
      );
      break;
  }
  return <span className="font-mono tabular-nums">{formatted}</span>;
}
