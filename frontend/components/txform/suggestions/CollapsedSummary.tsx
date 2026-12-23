import {suggestionSummary} from '@/components/txform/suggestions/summary';
import {Button} from '@/components/ui/button';
import {assertDefined} from '@/lib/assert';
import {useCoreDataContext} from '@/lib/context/CoreDataContext';
import {Suggestion} from '@/lib/grpc/gen/prosper/v1/ledger';
import {mustFindBankAccount} from '@/lib/model/BankAccount';
import {signedAmountForAccount} from '@/lib/model/transaction/Suggestion';
import {winnerId} from '@/lib/txsuggestions/candidate';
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
  const {bankAccounts, stocks} = useCoreDataContext();
  const accountId =
    winnerId(suggestion.accountFromId) ??
    winnerId(suggestion.accountToId, null);
  assertDefined(accountId, 'suggestion has no account');
  const account = mustFindBankAccount(bankAccounts, accountId);
  const amount = signedAmountForAccount(suggestion, account, stocks);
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
          <span className="font-mono tabular-nums">{amount.format()}</span>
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
