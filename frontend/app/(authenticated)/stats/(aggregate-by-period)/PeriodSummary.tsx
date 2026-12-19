'use client';
import {AmountWithCurrency} from '@/lib/AmountWithCurrency';
import {ExchangedIntervalTransactions} from '@/lib/ExchangedTransactions';
import {isExpense} from '@/lib/model/transaction/Transaction';

export function PeriodSummary({input}: {input: ExchangedIntervalTransactions}) {
  const expense = input.totalExpenses().ownShare;
  const income = input.totalIncome().ownShare;
  const expenseIncomePercent = income.isZero()
    ? Infinity
    : AmountWithCurrency.percentage({part: expense, total: income});
  let trips = AmountWithCurrency.zero(input.currency());
  for (const {t, ownShare} of input.expenses()) {
    if (!isExpense(t) || !t.tripId) {
      continue;
    }
    trips = trips.add(ownShare);
  }
  return (
    <ul className="text-lg">
      <li>Spent: {expense.round().format()}</li>
      <li>Received: {income.round().format()}</li>
      <li>Delta: {income.subtract(expense).round().format()}</li>
      <li>Spent/received: {Math.round(expenseIncomePercent)}%</li>
      <li>Trips: {trips.round().format()}</li>
    </ul>
  );
}
