'use client';
import {ChangeEntry} from '@/app/(authenticated)/changes/ChangeEntry';
import {CoreDataModel} from '@/lib/ClientSideModel';
import {
  useCategoryTree,
  useCoreDataContext,
} from '@/lib/context/CoreDataContext';
import {BankAccount, fullAccountName} from '@/lib/model/BankAccount';
import {CategoryTree, getNameWithAncestors} from '@/lib/model/Category';
import {mustFindTag} from '@/lib/model/Tag';
import {mustFindTrip} from '@/lib/model/Trip';
import {Income} from '@/lib/model/transaction/Income';
import {openingBalanceAmount} from '@/lib/model/transaction/OpeningBalance';
import {PersonalExpense} from '@/lib/model/transaction/PersonalExpense';
import {ThirdPartyExpense} from '@/lib/model/transaction/ThirdPartyExpense';
import {
  Transaction,
  otherPartyName,
  transactionBankAccount,
} from '@/lib/model/transaction/Transaction';
import {
  amountReceived,
  amountSent,
  incomingBankAccount,
  outgoingBankAccount,
} from '@/lib/model/transaction/Transfer';
import {
  ownShareAmountIgnoreRefunds,
  paidTotal,
} from '@/lib/model/transaction/amounts';
import {format} from 'date-fns';

export function TransactionDiff({entry}: {entry: ChangeEntry}) {
  const core = useCoreDataContext();
  const categoryTree = useCategoryTree();
  const fields = (tx: Transaction) => transactionFields(tx, core, categoryTree);

  switch (entry.kind) {
    case 'added': {
      return (
        <dl className="flex flex-col gap-1">
          {Object.entries(fields(entry.after)).map(([label, value]) => (
            <FieldRow key={label} label={label}>
              {value}
            </FieldRow>
          ))}
        </dl>
      );
    }
    case 'deleted': {
      return (
        <dl className="flex flex-col gap-1">
          {Object.entries(fields(entry.before)).map(([label, value]) => (
            <FieldRow key={label} label={label}>
              <del className="line-through">{value}</del>
            </FieldRow>
          ))}
        </dl>
      );
    }
    case 'modified': {
      const beforeFields = fields(entry.before);
      const afterFields = fields(entry.after);
      const labels = [
        ...new Set([...Object.keys(beforeFields), ...Object.keys(afterFields)]),
      ];
      return (
        <dl className="flex flex-col gap-1">
          {labels.map(label => {
            const prev = beforeFields[label];
            const next = afterFields[label];
            return (
              <FieldRow key={label} label={label}>
                {prev === next ? next : <FieldDiff prev={prev} next={next} />}
              </FieldRow>
            );
          })}
        </dl>
      );
    }
  }
}

export function FieldRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline gap-3">
      <dt className="w-24 flex-none font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="flex min-w-0 flex-1 flex-wrap items-baseline gap-2 break-words">
        {children}
      </dd>
    </div>
  );
}

function FieldDiff({prev, next}: {prev?: string; next?: string}) {
  const emptyValue = <span className="text-muted-foreground">—</span>;
  return (
    <>
      {prev ? (
        <del className="rounded bg-destructive/10 px-1 text-destructive line-through">
          {prev}
        </del>
      ) : (
        emptyValue
      )}
      {next ? (
        <ins className="rounded bg-emerald-500/10 px-1 font-medium text-emerald-700 no-underline dark:text-emerald-400">
          {next}
        </ins>
      ) : (
        emptyValue
      )}
    </>
  );
}

function transactionFields(
  t: Transaction,
  {banks, bankAccounts, stocks, tags, trips}: CoreDataModel,
  categoryTree: CategoryTree
): Record<string, string> {
  const account = (a: BankAccount) => fullAccountName(a, banks);
  const category = (id: number) => getNameWithAncestors(id, categoryTree);
  const trip = (id: number | null) => {
    if (!id) {
      return '';
    }
    return mustFindTrip(id, trips).name;
  };
  const tagList = (ids: number[]) =>
    ids
      .map(id => mustFindTag(id, tags).name)
      .sort()
      .join(', ');
  const splitFields = (
    tx: PersonalExpense | ThirdPartyExpense | Income
  ): Record<string, string> => {
    const splitWith = otherPartyName(tx);
    if (!splitWith) {
      return {};
    }
    return {
      'Split with': splitWith,
      'Own share': ownShareAmountIgnoreRefunds(
        tx,
        bankAccounts,
        stocks
      ).format(),
    };
  };

  const when = format(t.timestampEpoch, 'd MMM yyyy, HH:mm');
  switch (t.kind) {
    case 'PersonalExpense':
      return {
        Type: 'Personal expense',
        When: when,
        Category: category(t.categoryId),
        Vendor: t.vendor,
        Account: account(transactionBankAccount(t, bankAccounts)),
        Amount: paidTotal(t, bankAccounts, stocks).format(),
        ...splitFields(t),
        Trip: trip(t.tripId),
        Note: t.note,
        Tags: tagList(t.tagsIds),
      };
    case 'ThirdPartyExpense':
      return {
        Type: 'Third-party expense',
        When: when,
        Category: category(t.categoryId),
        Vendor: t.vendor,
        Payer: t.payer,
        Amount: paidTotal(t, bankAccounts, stocks).format(),
        ...splitFields(t),
        Trip: trip(t.tripId),
        Note: t.note,
        Tags: tagList(t.tagsIds),
      };
    case 'Income':
      return {
        Type: 'Income',
        When: when,
        Category: category(t.categoryId),
        Payer: t.payer,
        Account: account(transactionBankAccount(t, bankAccounts)),
        Amount: paidTotal(t, bankAccounts, stocks).format(),
        ...splitFields(t),
        Trip: trip(t.tripId),
        Note: t.note,
        Tags: tagList(t.tagsIds),
      };
    case 'Transfer':
      return {
        Type: 'Transfer',
        When: when,
        Category: category(t.categoryId),
        From: account(outgoingBankAccount(t, bankAccounts)),
        To: account(incomingBankAccount(t, bankAccounts)),
        Sent: amountSent(t, bankAccounts, stocks).format(),
        Received: amountReceived(t, bankAccounts, stocks).format(),
        Note: t.note,
        Tags: tagList(t.tagsIds),
      };
    case 'OpeningBalance':
      return {
        Type: 'Opening balance',
        When: when,
        Account: account(transactionBankAccount(t, bankAccounts)),
        Amount: openingBalanceAmount(t, bankAccounts, stocks).format(),
      };
  }
}
