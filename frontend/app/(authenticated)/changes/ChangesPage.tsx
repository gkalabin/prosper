'use client';
import {
  FieldRow,
  TransactionDiff,
} from '@/app/(authenticated)/changes/TransactionDiff';
import {
  ChangeEntry,
  ChangeKind,
} from '@/app/(authenticated)/changes/ChangeEntry';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Amount} from '@/lib/Amount';
import {OpenBankingTransaction as PbOpenBankingTransaction} from '@/lib/grpc/gen/prosper/v1/ledger';
import {timestampToEpoch} from '@/lib/grpc/timestamp';
import {cn} from '@/lib/utils';
import {format} from 'date-fns';
import {useState} from 'react';

const PAGE_SIZE = 100;

export function ChangesPage({entries}: {entries: ChangeEntry[]}) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold tracking-tight">Changes</h1>
      {entries.length === 0 ? (
        <p className="text-sm text-muted-foreground">No changes yet.</p>
      ) : (
        <NonEmptyPageContent entries={entries} />
      )}
    </div>
  );
}

function NonEmptyPageContent({entries}: {entries: ChangeEntry[]}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  return (
    <>
      <ul className="flex flex-col gap-3">
        {entries.slice(0, limit).map(entry => (
          <li key={entry.id}>
            <ChangeCard entry={entry} />
          </li>
        ))}
      </ul>
      {entries.length > limit && (
        <Button
          variant="outline"
          className="self-center"
          onClick={() => setLimit(limit + PAGE_SIZE)}
        >
          Load {Math.min(PAGE_SIZE, entries.length - limit)} more
        </Button>
      )}
    </>
  );
}

function ChangeCard({entry}: {entry: ChangeEntry}) {
  return (
    <Card
      className={cn(
        'divide-y rounded-2xl',
        entry.kind === 'deleted' && 'opacity-70'
      )}
    >
      <ChangeHeader kind={entry.kind} touchedAtEpoch={entry.touchedAtEpoch} />
      {entry.origins.length > 0 && (
        <OpenBankingSection origins={entry.origins} />
      )}
      <div className="px-4 py-3 text-sm leading-snug">
        <TransactionDiff entry={entry} />
      </div>
    </Card>
  );
}

function ChangeHeader({
  kind,
  touchedAtEpoch,
}: {
  kind: ChangeKind;
  touchedAtEpoch: number;
}) {
  return (
    <div className="flex items-center gap-2 px-4 py-3 text-xs">
      <span
        className={cn(
          'rounded-full px-2 py-0.5 font-semibold capitalize',
          kind === 'added' &&
            'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
          kind === 'modified' && 'bg-accent/15 text-accent',
          kind === 'deleted' && 'bg-destructive/15 text-destructive'
        )}
      >
        {kind}
      </span>
      <span className="tabular-nums text-muted-foreground">
        {format(touchedAtEpoch, 'd MMM yyyy, HH:mm')}
      </span>
    </div>
  );
}

function OpenBankingSection({origins}: {origins: PbOpenBankingTransaction[]}) {
  return (
    <div className="divide-y bg-secondary/50 text-xs">
      {origins.map(o => (
        <div key={o.externalId} className="flex flex-col gap-2 px-4 py-3">
          <div className="font-bold uppercase tracking-wider text-muted-foreground">
            Open Banking
          </div>
          <dl className="flex flex-col gap-1 font-mono tabular-nums">
            <FieldRow label="Description">{o.description || '—'}</FieldRow>
            <FieldRow label="Amount">
              {new Amount({amountNanos: o.signedAmountNanos}).format({
                signDisplay: 'exceptZero',
              })}
            </FieldRow>
            <FieldRow label="When">
              {format(timestampToEpoch(o.timestamp), 'd MMM yyyy, HH:mm')}
            </FieldRow>
          </dl>
        </div>
      ))}
    </div>
  );
}
