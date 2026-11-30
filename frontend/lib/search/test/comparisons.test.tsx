import {
  clearModel,
  expectSearch,
  modelParams,
  tx,
} from '@/lib/search/test/helpers';
import {test} from '@jest/globals';

beforeEach(clearModel);

describe('search: amount comparisons', () => {
  const params = modelParams([
    tx('Costa', 3, 'Amex > Gold', 'Coffee'),
    tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee'),
    tx('Electric', 4, 'HSBC > Current', 'Food'),
  ]);
  test('invalid amount', () => {
    expectSearch({q: {query: 'amount>3.03.03', ...params}, results: []});
  });
  test('impossible amount overlap', () => {
    expectSearch({q: {query: 'amount>3 amount<3', ...params}, results: []});
  });
  test('no results lt', () =>
    expectSearch({q: {query: 'amount<3', ...params}, results: []}));
  test('no results le', () => {
    expectSearch({q: {query: 'amount<=2', ...params}, results: []});
  });
  test('no results gt', () => {
    expectSearch({q: {query: 'amount>4', ...params}, results: []});
  });
  test('no results ge', () => {
    expectSearch({q: {query: 'amount>=5', ...params}, results: []});
  });
  test('no results eq', () => {
    expectSearch({q: {query: 'amount=5', ...params}, results: []});
  });
  test('equals match', () => {
    expectSearch({
      q: {query: 'amount=3', ...params},
      results: [{vendor: 'Costa', amountNanos: 3000000000n}],
    });
  });
  test('gt match', () => {
    expectSearch({
      q: {query: 'amount>3', ...params},
      results: [
        {vendor: 'Starbucks', amountNanos: 3250000000n},
        {vendor: 'Electric', amountNanos: 4000000000n},
      ],
    });
  });
  test('ge match', () => {
    expectSearch({
      q: {query: 'amount>=3.25', ...params},
      results: [
        {vendor: 'Starbucks', amountNanos: 3250000000n},
        {vendor: 'Electric', amountNanos: 4000000000n},
      ],
    });
  });
  test('overlapping match', () => {
    expectSearch({
      q: {query: 'amount>=3.25 amount<4', ...params},
      results: [{vendor: 'Starbucks', amountNanos: 3250000000n}],
    });
  });
});

describe('search: date comparisons', () => {
  const t1 = tx('Costa', 3, 'Amex > Gold', 'Coffee');
  const t2 = tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee');
  const t3 = tx('Electric', 4, 'HSBC > Current', 'Food');
  t1.timestampEpoch = new Date('2023-08-12 13:34 UTC').getTime();
  t2.timestampEpoch = new Date('2023-09-28 09:17 UTC').getTime();
  t3.timestampEpoch = new Date('2023-09-28 21:00 UTC').getTime();
  const params = modelParams([t1, t2, t3]);
  test('non existing date', () => {
    expectSearch({q: {query: 'date>2023-02-29', ...params}, results: []});
  });
  test('invalid date', () => {
    expectSearch({q: {query: 'date>monday', ...params}, results: []});
  });
  test('impossible date overlap', () => {
    expectSearch({
      q: {query: 'date>2023-02-02 date<2023-02-01', ...params},
      results: [],
    });
  });
  test('no results lt', () =>
    expectSearch({q: {query: 'date<2023-08-12', ...params}, results: []}));
  test('no results le', () => {
    expectSearch({q: {query: 'date<=2023-01-01', ...params}, results: []});
  });
  test('no results gt', () => {
    expectSearch({q: {query: 'date>2023-09-28', ...params}, results: []});
  });
  test('no results ge', () => {
    expectSearch({q: {query: 'date>2024-01-01', ...params}, results: []});
  });
  test('no results eq', () => {
    expectSearch({q: {query: 'date=2023-09-27', ...params}, results: []});
  });
  test('equals match', () => {
    expectSearch({
      q: {query: 'date=2023-08-12', ...params},
      results: [{vendor: 'Costa', amountNanos: 3000000000n}],
    });
  });
  test('gt match', () => {
    expectSearch({
      q: {query: 'date>2023-08-12', ...params},
      results: [
        {vendor: 'Starbucks', amountNanos: 3250000000n},
        {vendor: 'Electric', amountNanos: 4000000000n},
      ],
    });
  });
  test('ge match', () => {
    expectSearch({
      q: {query: 'date>=2023-09-28', ...params},
      results: [
        {vendor: 'Starbucks', amountNanos: 3250000000n},
        {vendor: 'Electric', amountNanos: 4000000000n},
      ],
    });
  });
  test('overlapping match', () => {
    expectSearch({
      q: {query: 'date>2023-08-11 date<2023-09-28', ...params},
      results: [{vendor: 'Costa', amountNanos: 3000000000n}],
    });
  });
});

describe('search: month comparisons', () => {
  const t1 = tx('Waitrose', 12, 'HSBC > Current', 'Groceries');
  const t2 = tx('Costa', 3, 'Amex > Gold', 'Coffee');
  const t3 = tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee');
  const t4 = tx('Tesco', 18, 'HSBC > Current', 'Groceries');
  t1.timestampEpoch = new Date('2026-03-31 10:00 UTC').getTime();
  t2.timestampEpoch = new Date('2026-04-01 12:00 UTC').getTime();
  t3.timestampEpoch = new Date('2026-04-30 12:00 UTC').getTime();
  t4.timestampEpoch = new Date('2026-05-01 12:00 UTC').getTime();
  const params = modelParams([t1, t2, t3, t4]);
  test('non existing month', () => {
    expectSearch({q: {query: 'date:2026-13', ...params}, results: []});
  });
  test('invalid month format', () => {
    expectSearch({q: {query: 'date:2026-4', ...params}, results: []});
    expectSearch({q: {query: 'date:26-04', ...params}, results: []});
  });
  test('no results eq', () => {
    expectSearch({q: {query: 'date:2026-06', ...params}, results: []});
  });
  test('colon match', () => {
    expectSearch({
      q: {query: 'date:2026-04', ...params},
      results: [
        {vendor: 'Costa', amountNanos: 3000000000n},
        {vendor: 'Starbucks', amountNanos: 3250000000n},
      ],
    });
  });
  test('equals match', () => {
    expectSearch({
      q: {query: 'date=2026-04', ...params},
      results: [
        {vendor: 'Costa', amountNanos: 3000000000n},
        {vendor: 'Starbucks', amountNanos: 3250000000n},
      ],
    });
  });
  test('lt match', () => {
    expectSearch({
      q: {query: 'date<2026-04', ...params},
      results: [{vendor: 'Waitrose', amountNanos: 12000000000n}],
    });
  });
  test('le match', () => {
    expectSearch({
      q: {query: 'date<=2026-04', ...params},
      results: [
        {vendor: 'Waitrose', amountNanos: 12000000000n},
        {vendor: 'Costa', amountNanos: 3000000000n},
        {vendor: 'Starbucks', amountNanos: 3250000000n},
      ],
    });
  });
  test('gt match', () => {
    expectSearch({
      q: {query: 'date>2026-04', ...params},
      results: [{vendor: 'Tesco', amountNanos: 18000000000n}],
    });
  });
  test('ge match', () => {
    expectSearch({
      q: {query: 'date>=2026-04', ...params},
      results: [
        {vendor: 'Costa', amountNanos: 3000000000n},
        {vendor: 'Starbucks', amountNanos: 3250000000n},
        {vendor: 'Tesco', amountNanos: 18000000000n},
      ],
    });
  });
});
