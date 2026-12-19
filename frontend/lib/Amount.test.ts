import {Amount} from '@/lib/Amount';

describe('Amount.divide', () => {
  it('divides exact positive and fractional amounts without floating-point loss', () => {
    expect(Amount.fromDollar(1).divide(Amount.fromDollar(4)).nanos()).toBe(
      250_000_000n
    );
    expect(Amount.fromDollar(10).divide(Amount.fromDollar(2.5)).nanos()).toBe(
      4_000_000_000n
    );
    expect(Amount.ZERO.divide(Amount.fromDollar(3)).nanos()).toBe(0n);
  });

  it('rejects division by zero', () => {
    expect(() => Amount.fromDollar(100).divide(Amount.ZERO)).toThrow();
  });
});
