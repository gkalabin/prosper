import {
  ignoreDraftOrigins,
  unignoreDraftOrigins,
} from '@/actions/txform/ignore';
import {
  recordedSummary,
  suggestionSummary,
} from '@/components/txform/suggestions/summary';
import {TextButton} from '@/components/ui/text-button';
import {useCoreDataContext} from '@/lib/context/CoreDataContext';
import {useTransactionDataContext} from '@/lib/context/TransactionDataContext';
import {FormType, Suggestion} from '@/lib/grpc/gen/prosper/v1/ledger';
import {BankAccount, fullAccountName} from '@/lib/model/BankAccount';
import {
  isRecorded,
  signedAmountForAccount,
  suggestionFormType,
  suggestionTimestamp,
} from '@/lib/model/transaction/Suggestion';
import {winnerId} from '@/lib/txsuggestions/candidate';
import {cn} from '@/lib/utils';
import {format} from 'date-fns';
import {useState} from 'react';
import {mutate} from 'swr';

export function SuggestionRow({
  suggestion,
  isActive,
  bankAccount,
  onClick,
  disabled,
}: {
  suggestion: Suggestion;
  isActive: boolean;
  bankAccount: BankAccount;
  onClick: (suggestion: Suggestion) => void;
  disabled: boolean;
}) {
  const {transactions} = useTransactionDataContext();
  const {banks, bankAccounts, stocks} = useCoreDataContext();
  const [isIgnorePending, setIsIgnorePending] = useState(false);
  const recordedTransaction = transactions.find(
    t => t.id == suggestion.recordedTransactionIds[0]
  );
  const recorded = isRecorded(suggestion);
  const isDimmed = recorded || suggestion.ignored;
  const handleIgnoreToggle = async () => {
    setIsIgnorePending(true);
    try {
      if (suggestion.ignored) {
        await unignoreDraftOrigins(suggestion.origins);
      } else {
        await ignoreDraftOrigins(suggestion.origins);
      }
      await mutate('/api/suggest');
    } finally {
      setIsIgnorePending(false);
    }
  };

  const isTransfer = suggestionFormType(suggestion) == FormType.TRANSFER;
  const otherAccountId = !isTransfer
    ? null
    : winnerId(suggestion.accountToId) == bankAccount.id
      ? winnerId(suggestion.accountFromId, null)
      : winnerId(suggestion.accountToId, null);
  const otherAccount = bankAccounts.find(a => a.id == otherAccountId);
  const signedAmount = signedAmountForAccount(suggestion, bankAccount, stocks);

  return (
    <div
      className={cn(
        'relative px-3.5 py-3',
        !disabled && 'hover:bg-muted/50',
        isActive && 'bg-tint',
        isDimmed && 'opacity-60'
      )}
    >
      {isActive && <span className="absolute inset-y-0 left-0 w-1 bg-accent" />}
      <button
        type="button"
        onClick={() => onClick(suggestion)}
        disabled={disabled}
        className="flex w-full cursor-pointer flex-col rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
      >
        <span className="flex w-full items-start justify-between gap-3">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span
              className={cn(
                'truncate text-sm font-semibold',
                isDimmed && 'text-muted-foreground'
              )}
            >
              {suggestionSummary(suggestion)}
            </span>
            {isActive && (
              <span className="flex-none rounded bg-accent/15 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide text-accent">
                Selected
              </span>
            )}
          </span>
          <span
            className={cn(
              'shrink-0 whitespace-nowrap pl-2 font-mono font-medium tabular-nums',
              isDimmed
                ? 'text-muted-foreground'
                : signedAmount.isPositive()
                  ? 'text-up-amount'
                  : 'text-down-amount'
            )}
          >
            {signedAmount.format({signDisplay: 'exceptZero'})}
          </span>
        </span>
        {isTransfer && otherAccount && (
          <span className="mt-0.5 block text-xs italic text-muted-foreground">
            Transfer {signedAmount.isPositive() ? 'from' : 'to'}{' '}
            {fullAccountName(otherAccount, banks)}
          </span>
        )}
        <span className="mt-0.5 block font-mono text-xs tabular-nums text-muted-foreground">
          {format(suggestionTimestamp(suggestion), 'yyyy-MM-dd HH:mm')}
        </span>
        {recordedTransaction && (
          <span className="mt-1 block text-xs text-muted-foreground">
            Recorded as{' '}
            <i>{recordedSummary(recordedTransaction, bankAccounts, banks)}</i>
          </span>
        )}
      </button>
      {!recorded && (
        <div className="mt-1.5 text-xs">
          {suggestion.ignored && (
            <span className="italic text-muted-foreground">Ignored · </span>
          )}
          <TextButton
            type="button"
            tone="accent"
            onClick={handleIgnoreToggle}
            disabled={disabled || isIgnorePending}
          >
            {suggestion.ignored ? 'Restore' : 'Ignore'}
          </TextButton>
        </div>
      )}
    </div>
  );
}
