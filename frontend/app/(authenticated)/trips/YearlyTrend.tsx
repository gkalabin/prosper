'use client';
import {useExchangedTransactions} from '@/app/(authenticated)/stats/modelHelpers';
import {Charts} from '@/components/charts';
import {Card, CardContent, CardHeader} from '@/components/ui/card';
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
    <Card className="rounded-2xl">
      <CardHeader className="px-4 pb-0 pt-3">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Yearly trend
        </h2>
      </CardHeader>
      <CardContent className="px-4 pb-3 pt-1">
        <Charts.Sparkline
          title="Yearly travel spend"
          currency={currency}
          data={chronological.map(y => ({
            timestamp: Date.UTC(y.year, 0, 1),
            amount: y.yearTotal,
            label: String(y.year),
          }))}
        />
      </CardContent>
    </Card>
  );
}
