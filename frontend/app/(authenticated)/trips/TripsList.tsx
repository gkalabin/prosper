'use client';
import {CurrencyExchangeFailed} from '@/app/(authenticated)/stats/CurrencyExchangeFailed';
import {useExchangedTransactions} from '@/app/(authenticated)/stats/modelHelpers';
import {TripYearSection} from '@/app/(authenticated)/trips/TripSections';
import {YearlyTrend} from '@/app/(authenticated)/trips/YearlyTrend';
import {
  isFullyConfigured,
  NotConfiguredYet,
} from '@/components/NotConfiguredYet';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {AppDataContextProviders} from '@/lib/context/AppDataContextProviders';
import {useCoreDataContext} from '@/lib/context/CoreDataContext';
import {useTransactionDataContext} from '@/lib/context/TransactionDataContext';
import {AppData} from '@/lib/model/AppDataModel';
import {Trip, tripDates} from '@/lib/model/Trip';
import {hasTrip} from '@/lib/model/transaction/Transaction';
import {DefaultMap} from '@/lib/util/DefaultMap';
import {PaperAirplaneIcon} from '@heroicons/react/24/outline';
import {getYear} from 'date-fns';
import Link from 'next/link';

function NonEmptyPageContent() {
  const {trips} = useCoreDataContext();
  const {transactions} = useTransactionDataContext();
  const tripTransactions = transactions.filter(hasTrip);
  const {failed} = useExchangedTransactions(tripTransactions);

  const tripsByYear = new DefaultMap<number, Trip[]>(() => []);
  for (const trip of trips) {
    const dates = tripDates(trip, tripTransactions);
    if (!dates) {
      continue;
    }
    tripsByYear.getOrCreate(getYear(dates.startEpoch)).push(trip);
  }

  if (tripsByYear.size === 0) {
    return <EmptyTripsState />;
  }

  const sorted = [...tripsByYear.entries()].sort(
    ([yearA], [yearB]) => yearB - yearA
  );

  return (
    <div className="space-y-8">
      <CurrencyExchangeFailed failedTransactions={failed} />
      <YearlyTrend tripsByYear={tripsByYear} />
      {sorted.map(([year, yearTrips]) => (
        <TripYearSection key={year} year={year} trips={yearTrips} />
      ))}
    </div>
  );
}

function EmptyTripsState() {
  return (
    <Card className="mx-auto my-12 max-w-md rounded-2xl">
      <CardContent className="flex flex-col items-center px-6 py-10 text-center">
        <span className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-muted-foreground">
          <PaperAirplaneIcon className="h-6 w-6" />
        </span>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          No trips yet
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Tag any expense with a trip name to start building your travel
          timeline.
        </p>
        <Button asChild className="mt-5">
          <Link href="/new">Add an expense</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export function TripsList({dbData}: {dbData: AppData}) {
  if (!isFullyConfigured(dbData)) {
    return <NotConfiguredYet />;
  }
  return (
    <AppDataContextProviders dbData={dbData}>
      <NonEmptyPageContent />
    </AppDataContextProviders>
  );
}
