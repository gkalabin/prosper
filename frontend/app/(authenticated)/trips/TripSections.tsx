'use client';
import {useExchangedTransactions} from '@/app/(authenticated)/stats/modelHelpers';
import {Amount} from '@/lib/Amount';
import {AmountWithCurrency} from '@/lib/AmountWithCurrency';
import {assertDefined} from '@/lib/assert';
import {useTransactionDataContext} from '@/lib/context/TransactionDataContext';
import {Trip, tripDates, tripPageURL} from '@/lib/model/Trip';
import {hasTrip} from '@/lib/model/transaction/Transaction';
import {cn} from '@/lib/utils';
import {GlobeAltIcon} from '@heroicons/react/24/outline';
import {
  differenceInCalendarDays,
  format,
  isSameDay,
  isSameMonth,
  isSameYear,
} from 'date-fns';
import Link from 'next/link';

export function TripYearSection({year, trips}: {year: number; trips: Trip[]}) {
  const {transactions} = useTransactionDataContext();
  const tripIds = new Set(trips.map(t => t.id));
  const yearTransactions = transactions.filter(
    t => hasTrip(t) && tripIds.has(t.tripId)
  );
  const {input: exchangedYearTransactions} =
    useExchangedTransactions(yearTransactions);
  const yearTotal = exchangedYearTransactions
    .totalExpenses()
    .subtract(exchangedYearTransactions.totalIncome()).allParties;

  const sortedTrips = [...trips].sort((a, b) => {
    const aDates = tripDates(a, yearTransactions);
    const bDates = tripDates(b, yearTransactions);
    assertDefined(aDates, `Trip ${a.id} has no dates`);
    assertDefined(bDates, `Trip ${b.id} has no dates`);
    return bDates.startEpoch - aDates.startEpoch || b.id - a.id;
  });

  return (
    <section className="space-y-3.5">
      <div className="px-0.5">
        <span className="mb-1.5 block h-1 w-7 rounded-full bg-accent" />
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-mono text-2xl font-bold tracking-tight text-foreground">
            {year}
          </h2>
          <div className="flex-none font-mono text-xs tabular-nums text-muted-foreground">
            {sortedTrips.length} {sortedTrips.length === 1 ? 'trip' : 'trips'} ·{' '}
            <span className="font-semibold text-foreground">
              {yearTotal.round().format()}
            </span>
          </div>
        </div>
      </div>

      <ol
        className={cn(
          'relative ml-2 space-y-3 pl-4',
          sortedTrips.length > 1 &&
            'before:absolute before:bottom-6 before:left-0 before:top-6 before:w-0.5 before:bg-border'
        )}
      >
        {sortedTrips.map(trip => (
          <TripCard key={trip.id} trip={trip} yearTotal={yearTotal} />
        ))}
      </ol>
    </section>
  );
}

function TripCard({
  trip,
  yearTotal,
}: {
  trip: Trip;
  yearTotal: AmountWithCurrency;
}) {
  const {transactions} = useTransactionDataContext();
  const tripTransactions = transactions.filter(
    t => hasTrip(t) && t.tripId === trip.id
  );
  const {input: exchangedTripTransactions} =
    useExchangedTransactions(tripTransactions);
  const dates = tripDates(trip, tripTransactions);
  assertDefined(dates, `Trip ${trip.id} has no dates`);
  const {allParties, ownShare} = exchangedTripTransactions
    .totalExpenses()
    .subtract(exchangedTripTransactions.totalIncome());
  const nights = differenceInCalendarDays(dates.endEpoch, dates.startEpoch);
  const perNight =
    allParties.isPositive() && nights >= 1
      ? allParties.divide(Amount.fromDollar(nights))
      : null;
  const showOwnShare = !ownShare.equals(allParties);
  const shareOfYearPercent = yearTotal.isZero()
    ? 0
    : AmountWithCurrency.percentage({part: allParties, total: yearTotal});

  return (
    <li className="group relative">
      {/* -21px to center over the parent <ol>'s spine */}
      <span className="absolute -left-[21px] top-5 z-10 h-3 w-3 rounded-full border-2 border-accent bg-background transition-colors group-hover:bg-accent" />

      <Link
        href={tripPageURL(trip)}
        className="block overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-all hover:border-foreground/25 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-start justify-between gap-3 px-3.5 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <TripIcon trip={trip} />
              <span className="min-w-0 truncate text-sm font-bold tracking-tight text-foreground transition-colors group-hover:text-accent">
                {trip.name}
              </span>
            </div>

            <div className="mt-1 truncate text-xs text-muted-foreground">
              <TripDates
                startEpoch={dates.startEpoch}
                endEpoch={dates.endEpoch}
              />
            </div>
          </div>

          <div className="flex-none text-right">
            <div className="font-mono text-sm font-bold tabular-nums leading-snug text-foreground">
              {allParties.round().format()}
            </div>
            {showOwnShare && (
              <div className="mt-0.5 text-xs leading-tight text-muted-foreground">
                own{' '}
                <span className="font-mono tabular-nums">
                  {ownShare.round().format()}
                </span>
              </div>
            )}
            {perNight && (
              <div className="mt-0.5 text-xs leading-tight text-muted-foreground">
                <span className="font-mono tabular-nums">
                  {perNight.round().format()}
                </span>
                /night
              </div>
            )}
          </div>
        </div>

        <div className="h-1 w-full bg-secondary/70">
          {shareOfYearPercent > 0 && (
            <div
              className="h-full bg-foreground/30"
              style={{width: `${Math.round(shareOfYearPercent)}%`}}
            />
          )}
        </div>
      </Link>
    </li>
  );
}

function TripIcon({trip}: {trip: Trip}) {
  const flag = tripCountryFlag(trip);
  if (flag) {
    return <span className="flex-none text-lg leading-none">{flag}</span>;
  }
  return <GlobeAltIcon className="h-4 w-4 flex-none text-muted-foreground" />;
}

const REGIONAL_INDICATOR_OFFSET = 0x1f1e6 - 'A'.charCodeAt(0);

// Converts a canonical uppercase ISO 3166-1 alpha-2 country code on the trip to
// its flag emoji. Returns null when unset or invalid.
function tripCountryFlag(trip: Trip): string | null {
  if (!trip.country) {
    return null;
  }
  if (!/^[A-Z]{2}$/.test(trip.country)) {
    console.warn(
      `Ignoring invalid country code ${JSON.stringify(trip.country)} for trip ${trip.id}`
    );
    return null;
  }
  return String.fromCodePoint(
    trip.country.charCodeAt(0) + REGIONAL_INDICATOR_OFFSET,
    trip.country.charCodeAt(1) + REGIONAL_INDICATOR_OFFSET
  );
}

function TripDates({
  startEpoch,
  endEpoch,
}: {
  startEpoch: number;
  endEpoch: number;
}) {
  const nights = differenceInCalendarDays(endEpoch, startEpoch);
  const duration =
    nights === 0
      ? 'Day trip'
      : `${nights} ${nights === 1 ? 'night' : 'nights'}`;
  let range: string;
  if (isSameDay(startEpoch, endEpoch)) {
    range = format(startEpoch, 'd MMM');
  } else if (isSameMonth(startEpoch, endEpoch)) {
    range = `${format(startEpoch, 'd')}–${format(endEpoch, 'd MMM')}`;
  } else if (isSameYear(startEpoch, endEpoch)) {
    range = `${format(startEpoch, 'd MMM')} – ${format(endEpoch, 'd MMM')}`;
  } else {
    range = `${format(startEpoch, 'd MMM yyyy')} – ${format(endEpoch, 'd MMM yyyy')}`;
  }
  return (
    <>
      {range} · {duration}
    </>
  );
}
