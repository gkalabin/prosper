import {Amount} from '@/lib/Amount';
import {AmountWithCurrency} from '@/lib/AmountWithCurrency';
import {Currency, mustFindByCode} from '@/lib/model/Currency';

const GBP = mustFindByCode('GBP');
const USD = mustFindByCode('USD');

function money(dollars: number, currency: Currency = GBP): AmountWithCurrency {
  return new AmountWithCurrency({
    amountNanos: Amount.fromDollar(dollars).nanos(),
    currency,
  });
}

describe('AmountWithCurrency.percentage', () => {
  it('computes part as a percentage of total', () => {
    expect(
      AmountWithCurrency.percentage({part: money(50), total: money(200)})
    ).toBe(25);
    expect(
      AmountWithCurrency.percentage({part: money(0.29), total: money(1)})
    ).toBe(29);
    expect(
      AmountWithCurrency.percentage({part: money(0), total: money(100)})
    ).toBe(0);
  });

  it('rejects zero total', () => {
    expect(() =>
      AmountWithCurrency.percentage({part: money(10), total: money(0)})
    ).toThrow();
  });

  it('rejects mismatched currencies', () => {
    expect(() =>
      AmountWithCurrency.percentage({
        part: money(10, GBP),
        total: money(100, USD),
      })
    ).toThrow();
  });
});
