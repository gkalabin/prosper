import {FetchOpenBankingTransactions} from '@/components/txform/FetchOpenBankingTransactions';
import {AccountTabs} from '@/components/txform/suggestions/AccountTabs';
import {CollapsedSummary} from '@/components/txform/suggestions/CollapsedSummary';
import {SuggestionRow} from '@/components/txform/suggestions/SuggestionRow';
import {Button} from '@/components/ui/button';
import {TextButton} from '@/components/ui/text-button';
import {ChevronUpIcon} from '@heroicons/react/24/outline';
import {Suggestion, SuggestResponse} from '@/lib/grpc/gen/prosper/v1/ledger';
import {AccountFetchMetadata} from '@/lib/grpc/gen/prosper/v1/openbanking';
import {useDisplayBankAccounts} from '@/lib/model/AppDataModel';
import {BankAccount} from '@/lib/model/BankAccount';
import {
  groupSuggestionsByAccountId,
  isRecorded,
  sameEvent,
  suggestionKey,
  suggestionTimestamp,
} from '@/lib/model/transaction/Suggestion';
import {useOpenBankingFetchMetadata} from '@/lib/openbanking/context';
import {Dispatch, ReactNode, SetStateAction, useMemo, useState} from 'react';
import useSWR, {mutate} from 'swr';

const SUGGESTIONS_PAGE_SIZE = 5;

// useSuggestions loads the transaction suggestions the backend proposes.
function useSuggestions() {
  const fetcher = (url: string) =>
    fetch(url)
      .then(r => r.json())
      .then(json => SuggestResponse.fromJson(json));
  const {data, error, isLoading} = useSWR<SuggestResponse>(
    '/api/suggest',
    fetcher,
    {revalidateOnFocus: false, revalidateOnReconnect: false}
  );
  return {suggestions: data?.suggestions, isLoading, isError: !!error};
}

export function SuggestionsPanel({
  activeSuggestion,
  setActiveSuggestion,
  collapsed,
  setCollapsed,
  disabled,
}: {
  activeSuggestion: Suggestion | null;
  setActiveSuggestion: (suggestion: Suggestion) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  disabled: boolean;
}) {
  const {suggestions, isError, isLoading} = useSuggestions();
  // The active account and the number of listed suggestions live here so that
  // collapsing the panel keeps the user's place.
  const [activeAccountId, setActiveAccountId] = useState<number | null>(null);
  const [limit, setLimit] = useState(SUGGESTIONS_PAGE_SIZE);
  if (isError) {
    return (
      <PanelWrapper>
        <ErrorState />
      </PanelWrapper>
    );
  }
  if (isLoading) {
    return (
      <PanelWrapper>
        <LoadingState />
      </PanelWrapper>
    );
  }
  if (!suggestions?.length) {
    return null;
  }
  if (collapsed && activeSuggestion) {
    return (
      <PanelWrapper>
        <CollapsedSummary
          suggestion={activeSuggestion}
          onChange={() => setCollapsed(false)}
          disabled={disabled}
        />
      </PanelWrapper>
    );
  }
  return (
    <ExpandedPanel
      suggestions={suggestions}
      activeSuggestion={activeSuggestion}
      setActiveSuggestion={setActiveSuggestion}
      onCollapse={() => setCollapsed(true)}
      activeAccountId={activeAccountId}
      setActiveAccountId={setActiveAccountId}
      limit={limit}
      setLimit={setLimit}
      disabled={disabled}
    />
  );
}

function ExpandedPanel({
  suggestions,
  activeSuggestion,
  setActiveSuggestion,
  onCollapse,
  activeAccountId,
  setActiveAccountId,
  limit,
  setLimit,
  disabled,
}: {
  suggestions: Suggestion[];
  activeSuggestion: Suggestion | null;
  setActiveSuggestion: (suggestion: Suggestion) => void;
  onCollapse: () => void;
  activeAccountId: number | null;
  setActiveAccountId: (accountId: number) => void;
  limit: number;
  setLimit: Dispatch<SetStateAction<number>>;
  disabled: boolean;
}) {
  const {metadataByAccount} = useOpenBankingFetchMetadata();
  const bankAccounts = useDisplayBankAccounts();
  const suggestionsByAccountId = useMemo(
    () => groupSuggestionsByAccountId(suggestions),
    [suggestions]
  );
  const accountsWithData = useMemo(
    () => bankAccounts.filter(a => suggestionsByAccountId.get(a.id)?.length),
    [bankAccounts, suggestionsByAccountId]
  );
  const pendingCountByAccount = useMemo(
    () =>
      new Map(
        accountsWithData.map(a => [
          a.id,
          (suggestionsByAccountId.get(a.id) ?? []).filter(
            s => !isRecorded(s) && !s.ignored
          ).length,
        ])
      ),
    [accountsWithData, suggestionsByAccountId]
  );
  if (!accountsWithData.length) {
    // Can happen for archived accounts.
    return null;
  }
  const activeAccount =
    accountsWithData.find(a => a.id == activeAccountId) ?? accountsWithData[0];
  return (
    <PanelWrapper>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Suggestions</h2>
          <p className="text-sm text-muted-foreground">
            Tap one to prefill the form below
          </p>
        </div>
        {activeSuggestion && (
          <TextButton
            className="flex-none text-sm"
            type="button"
            tone="accent"
            onClick={onCollapse}
            disabled={disabled}
          >
            Collapse
            <ChevronUpIcon />
          </TextButton>
        )}
      </div>
      <AccountTabs
        accounts={accountsWithData}
        activeAccountId={activeAccount.id}
        pendingCountByAccount={pendingCountByAccount}
        setActiveAccountId={setActiveAccountId}
        disabled={disabled}
      />
      <SuggestionsList
        items={suggestionsByAccountId.get(activeAccount.id) ?? []}
        activeSuggestion={activeSuggestion}
        setActiveSuggestion={setActiveSuggestion}
        bankAccount={activeAccount}
        limit={limit}
        setLimit={setLimit}
        disabled={disabled}
      />
      <FreshnessRow
        account={activeAccount}
        fetchMetadata={metadataByAccount[activeAccount.id] ?? null}
        disabled={disabled}
      />
    </PanelWrapper>
  );
}

function PanelWrapper({children}: {children: ReactNode}) {
  return <div className="mb-5 space-y-3 border-b pb-5">{children}</div>;
}

function SuggestionsList({
  items,
  activeSuggestion,
  setActiveSuggestion,
  bankAccount,
  limit,
  setLimit,
  disabled,
}: {
  items: Suggestion[];
  activeSuggestion: Suggestion | null;
  setActiveSuggestion: (suggestion: Suggestion) => void;
  bankAccount: BankAccount;
  limit: number;
  setLimit: Dispatch<SetStateAction<number>>;
  disabled: boolean;
}) {
  const sorted = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          suggestionTimestamp(b).getTime() - suggestionTimestamp(a).getTime()
      ),
    [items]
  );
  const shown = sorted.slice(0, limit);
  return (
    <div className="divide-y divide-border overflow-hidden rounded-2xl border border-input bg-card">
      {shown.map(suggestion => (
        <SuggestionRow
          key={suggestionKey(suggestion)}
          suggestion={suggestion}
          isActive={
            !!activeSuggestion && sameEvent(suggestion, activeSuggestion)
          }
          bankAccount={bankAccount}
          onClick={setActiveSuggestion}
          disabled={disabled}
        />
      ))}
      <ShowMoreFooter
        shownCount={shown.length}
        totalCount={sorted.length}
        // Paging is shared across accounts, so the limit can exceed the
        // length of this list. Page relative to what is visible.
        onMore={() =>
          setLimit(
            Math.min(shown.length + SUGGESTIONS_PAGE_SIZE, sorted.length)
          )
        }
        onLess={() =>
          setLimit(
            Math.max(
              SUGGESTIONS_PAGE_SIZE,
              shown.length - SUGGESTIONS_PAGE_SIZE
            )
          )
        }
        disabled={disabled}
      />
    </div>
  );
}

function ShowMoreFooter({
  shownCount,
  totalCount,
  onMore,
  onLess,
  disabled,
}: {
  shownCount: number;
  totalCount: number;
  onMore: () => void;
  onLess: () => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2 bg-muted/40 px-3.5 py-2.5 text-xs">
      <span className="tabular-nums text-muted-foreground">
        Showing {shownCount} of {totalCount}
      </span>
      <span className="flex gap-3.5">
        {shownCount > SUGGESTIONS_PAGE_SIZE && (
          <TextButton
            type="button"
            tone="muted"
            onClick={onLess}
            disabled={disabled}
          >
            Show less
          </TextButton>
        )}
        {shownCount < totalCount && (
          <TextButton
            type="button"
            tone="accent"
            onClick={onMore}
            disabled={disabled}
          >
            Show more
          </TextButton>
        )}
      </span>
    </div>
  );
}

function FreshnessRow({
  account,
  fetchMetadata,
  disabled,
}: {
  account: BankAccount;
  fetchMetadata: AccountFetchMetadata | null;
  disabled: boolean;
}) {
  return (
    <div
      className="break-words text-xs text-muted-foreground"
      data-testid="open-banking-fetch-status"
    >
      <FetchOpenBankingTransactions
        internalAccountId={account.id}
        fetchMetadata={fetchMetadata}
        disabled={disabled}
      />
    </div>
  );
}

function LoadingState() {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-2xl border border-input bg-card">
      {[0, 1, 2].map(i => (
        <div
          key={i}
          className="flex items-center justify-between px-3.5 py-3.5"
        >
          <div className="flex-1 space-y-2">
            <div className="h-3 w-2/5 animate-pulse rounded bg-muted" />
            <div className="h-2.5 w-1/4 animate-pulse rounded bg-muted opacity-60" />
          </div>
          <div className="h-3.5 w-14 animate-pulse rounded bg-muted" />
        </div>
      ))}
      <div className="px-3.5 py-2.5 text-center text-xs text-muted-foreground">
        Loading transaction suggestions…
      </div>
    </div>
  );
}

function ErrorState() {
  return (
    <div className="rounded-2xl border border-input bg-card p-4 text-center">
      <div className="text-sm font-semibold">
        Couldn&apos;t fetch suggestions
      </div>
      <p className="mb-3 mt-0.5 text-xs text-muted-foreground">
        Check your connection and try again.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => mutate('/api/suggest')}
      >
        Retry
      </Button>
    </div>
  );
}
