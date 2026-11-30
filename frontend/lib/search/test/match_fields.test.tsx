import {
  clearModel,
  expectSearch,
  modelParams,
  tx,
} from '@/lib/search/test/helpers';
import {test} from '@jest/globals';

beforeEach(clearModel);

describe('search: match individual fields', () => {
  test('can find by vendor', () => {
    const params = modelParams([
      tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee'),
      tx('Tesco', 10, 'HSBC > Current', 'Food'),
    ]);
    expectSearch({
      q: {query: 'tESCO', ...params},
      results: [{vendor: 'Tesco', amountNanos: 10000000000n}],
    });
  });

  test('can find by amount', () => {
    const params = modelParams([
      tx('Starbucks', 3.2, 'Amex > Gold', 'Coffee'),
      tx('BP', 13.25, 'HSBC > Current', 'Gas'),
      tx('Esso', 3.25, 'HSBC > Current', 'Gas'),
    ]);
    expectSearch({
      q: {query: '3.2', ...params},
      results: [{vendor: 'Starbucks', amountNanos: 3200000000n}],
    });
  });

  test('can find by bank', () => {
    const params = modelParams([
      tx('Starbucks', 3.2, 'Amex > Gold', 'Coffee'),
      tx('BP', 10, 'HSBC > Current', 'Gas'),
    ]);
    expectSearch({
      q: {query: 'amex', ...params},
      results: [{vendor: 'Starbucks', amountNanos: 3200000000n}],
    });
  });

  test('can find by account', () => {
    const params = modelParams([
      tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee'),
      tx('BP', 10, 'HSBC > Current', 'Gas'),
    ]);
    expectSearch({
      q: {query: 'current', ...params},
      results: [{vendor: 'BP', amountNanos: 10000000000n}],
    });
  });

  test('can find by category', () => {
    const params = modelParams([
      tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee'),
      tx('BP', 10, 'HSBC > Current', 'Gas'),
    ]);
    expectSearch({
      q: {query: 'gas', ...params},
      results: [{vendor: 'BP', amountNanos: 10000000000n}],
    });
  });

  test('can find by transaction ID', () => {
    const t1 = tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee');
    const t2 = tx('Esso', 4.15, 'HSBC > Current', 'Gas');
    const t3 = tx('Tesco', 2.49, 'Amex > Gold', 'Food');
    t1.id = 5;
    t2.id = 15;
    t3.id = 50;
    const params = modelParams([t1, t2, t3]);
    expectSearch({
      q: {query: '5', ...params},
      results: [{id: 5, vendor: 'Starbucks', amountNanos: 3250000000n}],
    });
  });

  test('can find by month without field prefix', () => {
    const t1 = tx('Starbucks', 3.25, 'Amex > Gold', 'Coffee');
    const t2 = tx('Tesco', 10, 'HSBC > Current', 'Food');
    t1.timestampEpoch = new Date('2026-04-15 10:00 UTC').getTime();
    t2.timestampEpoch = new Date('2026-05-02 10:00 UTC').getTime();
    const params = modelParams([t1, t2]);
    expectSearch({
      q: {query: '2026-04', ...params},
      results: [{vendor: 'Starbucks', amountNanos: 3250000000n}],
    });
  });
});
