'use client';
import {useExchangedTransactions} from '@/app/(authenticated)/stats/modelHelpers';
import {Charts} from '@/components/charts';
import {ExchangedTransactions} from '@/lib/ExchangedTransactions';
import {useTransactionDataContext} from '@/lib/context/TransactionDataContext';
import {Trip} from '@/lib/model/Trip';
import {hasTrip} from '@/lib/model/transaction/Transaction';

export function YearlyTrend({tripsByYear}: {tripsByYear: Map<number, Trip[]>}) {
  const {transactions} = useTransactionDataContext();
  const {input: exchangedTransactions} = useExchangedTransactions(
    transactions.filter(hasTrip)
  );
  if (tripsByYear.size < 2) {
    return null;
  }
  const currency = exchangedTransactions.currency();
  const chronological = [...tripsByYear.entries()]
    .sort(([yearA], [yearB]) => yearA - yearB)
    .map(([year, yearTrips]) => {
      const tripIds = new Set(yearTrips.map(t => t.id));
      const yearTransactions = new ExchangedTransactions(
        exchangedTransactions
          .transactions()
          .filter(x => hasTrip(x.t) && tripIds.has(x.t.tripId)),
        currency
      );
      const yearTotal = yearTransactions
        .totalExpenses()
        .subtract(yearTransactions.totalIncome()).allParties;
      return {year, yearTotal};
    });
  return (
    <section className="px-1 py-4" aria-labelledby="yearly-trend-heading">
      <h2
        id="yearly-trend-heading"
        className="text-xs font-bold uppercase tracking-widest text-muted-foreground"
      >
        Yearly trend
      </h2>
      <div className="mt-2">
        <Charts.CompactBar
          title="Yearly travel spend"
          currency={currency}
          data={chronological.map(y => ({
            label: String(y.year),
            amount: y.yearTotal,
          }))}
        />
      </div>
    </section>
  );
}
