import {assertDefined} from '@/lib/assert';
import {
  LedgerAccount as PbLedgerAccount,
  OpenBankingTransaction as PbOpenBankingTransaction,
  Transaction as PbTransaction,
} from '@/lib/grpc/gen/prosper/v1/ledger';
import {timestampToEpoch} from '@/lib/grpc/timestamp';
import {
  Transaction,
  transactionModelFromDB,
} from '@/lib/model/transaction/Transaction';

export type ChangeEntry = {
  id: number;
  touchedAtEpoch: number;
  origins: PbOpenBankingTransaction[];
} & (
  | {kind: 'added'; after: Transaction}
  | {kind: 'modified'; before: Transaction; after: Transaction}
  | {kind: 'deleted'; before: Transaction}
);

export type ChangeKind = ChangeEntry['kind'];

export function buildChangeFeed(
  transactions: PbTransaction[],
  ledgerAccounts: PbLedgerAccount[],
  openBankingTransactions: PbOpenBankingTransaction[]
): ChangeEntry[] {
  const txById = new Map(transactions.map(t => [t.id, t]));
  const originsByTxId = new Map<number, PbOpenBankingTransaction[]>();
  for (const o of openBankingTransactions) {
    const list = originsByTxId.get(o.transactionId) ?? [];
    list.push(o);
    originsByTxId.set(o.transactionId, list);
  }
  const entries: ChangeEntry[] = [];
  for (const pbTx of transactions) {
    const touchedAtEpoch = timestampToEpoch(pbTx.createdAt);
    const prev = pbTx.supersedesId ? txById.get(pbTx.supersedesId) : undefined;
    if (pbTx.isVoid) {
      assertDefined(prev, `Void transaction ${pbTx.id} has no supersedesId`);
      entries.push({
        id: pbTx.id,
        kind: 'deleted',
        touchedAtEpoch,
        before: transactionModelFromDB(prev, ledgerAccounts),
        origins: [],
      });
      continue;
    }
    const after = transactionModelFromDB(pbTx, ledgerAccounts);
    const origins = originsByTxId.get(pbTx.id) ?? [];
    if (prev) {
      entries.push({
        id: pbTx.id,
        kind: 'modified',
        touchedAtEpoch,
        before: transactionModelFromDB(prev, ledgerAccounts),
        after,
        origins,
      });
      continue;
    }
    entries.push({
      id: pbTx.id,
      kind: 'added',
      touchedAtEpoch,
      after,
      origins,
    });
  }
  return entries.sort(
    (a, b) => b.touchedAtEpoch - a.touchedAtEpoch || b.id - a.id
  );
}
