import {Trip as PbTrip} from '@/lib/grpc/gen/prosper/v1/ledger';
import {timestampToEpoch} from '@/lib/grpc/timestamp';
import {hasTrip, Transaction} from '@/lib/model/transaction/Transaction';

export type Trip = {
  id: number;
  name: string;
  country: string | null;
  destination: string | null;
  startEpoch: number | null;
  endEpoch: number | null;
};

export function tripModelFromDB(init: PbTrip): Trip {
  return {
    id: init.id,
    name: init.name,
    country: init.country ?? null,
    destination: init.destination ?? null,
    startEpoch: init.start ? timestampToEpoch(init.start) : null,
    endEpoch: init.end ? timestampToEpoch(init.end) : null,
  };
}

export function mustFindTrip(id: number, trips: Trip[]): Trip {
  const trip = trips.find(t => t.id == id);
  if (!trip) {
    throw new Error(`Cannot find trip with id ${id}`);
  }
  return trip;
}

export function tripPageURL(trip: Trip): string {
  return `/trips/${encodeURIComponent(trip.name)}`;
}

// Resolves trip dates from explicit start/end dates when present, falling back
// to the earliest and latest linked transaction timestamps.
// TODO: separate trip dates (for e.g. per night calculation) from trip total attribution to a given year.
export function tripDates(
  trip: Trip,
  allTransactions: Transaction[]
): {startEpoch: number; endEpoch: number} | null {
  const start = trip.startEpoch ?? trip.endEpoch;
  const end = trip.endEpoch ?? trip.startEpoch;
  if (start !== null && end !== null) {
    return {startEpoch: start, endEpoch: end};
  }

  let startEpoch: number | null = null;
  let endEpoch: number | null = null;
  for (const t of allTransactions) {
    if (!hasTrip(t) || t.tripId !== trip.id) {
      continue;
    }
    if (startEpoch === null || t.timestampEpoch < startEpoch) {
      startEpoch = t.timestampEpoch;
    }
    if (endEpoch === null || t.timestampEpoch > endEpoch) {
      endEpoch = t.timestampEpoch;
    }
  }
  if (startEpoch === null || endEpoch === null) {
    return null;
  }
  return {startEpoch, endEpoch};
}
