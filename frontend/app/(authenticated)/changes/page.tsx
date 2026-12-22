import {ChangesPage} from '@/app/(authenticated)/changes/ChangesPage';
import {buildChangeFeed} from '@/app/(authenticated)/changes/ChangeEntry';
import {getAuthContextOrRedirect} from '@/lib/auth/user';
import {CoreDataContextProvider} from '@/lib/context/CoreDataContext';
import {
  fetchCoreData,
  fetchRecordedOpenBankingTransactions,
  fetchTransactionData,
} from '@/lib/db/fetch';
import {logRequest} from '@/lib/util/log';
import {Metadata} from 'next';

export const metadata: Metadata = {
  title: 'Changes - Prosper',
};

export default async function Page() {
  const auth = await getAuthContextOrRedirect();
  logRequest('changes', `userId:${auth.userId}`);
  const [core, txData, openBanking] = await Promise.all([
    fetchCoreData(auth),
    fetchTransactionData(auth),
    fetchRecordedOpenBankingTransactions(auth),
  ]);
  const entries = buildChangeFeed(
    txData.transactions,
    txData.ledgerAccounts,
    openBanking.transactions
  );
  return (
    <CoreDataContextProvider dbData={core}>
      <ChangesPage entries={entries} />
    </CoreDataContextProvider>
  );
}
