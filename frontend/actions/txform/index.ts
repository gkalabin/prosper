'use server';
import {
  originSchema,
  UpsertTransactionAPIResponse,
} from '@/actions/txform/types';
import {ExpenseFormSchema} from '@/components/txform/expense/types';
import {IncomeFormSchema} from '@/components/txform/income/types';
import {TransferFormSchema} from '@/components/txform/transfer/types';
import {
  TransactionFormSchema,
  transactionFormValidationSchema,
} from '@/components/txform/types';
import {assertDefined} from '@/lib/assert';
import {getAuthContextOrRedirect} from '@/lib/auth/user';
import {withAuth} from '@/lib/grpc/auth';
import {ledgerClient} from '@/lib/grpc/client';
import {
  ExpenseDraft,
  IncomeDraft,
  OriginKey,
  RepaymentDraft,
  SharingType,
  TransactionDraft,
  TransferDraft,
  WriteTransactionFormRequest,
} from '@/lib/grpc/gen/prosper/v1/ledger';
import {dateToTimestamp} from '@/lib/grpc/timestamp';
import {dollarToNanos} from '@/lib/util/util';
import {revalidatePath} from 'next/cache';
import {z} from 'zod';

export async function upsertTransaction(
  transactionId: number | null,
  unsafeOrigins: OriginKey[],
  unsafeData: TransactionFormSchema
): Promise<UpsertTransactionAPIResponse> {
  const auth = await getAuthContextOrRedirect();
  const validatedData = transactionFormValidationSchema.safeParse(unsafeData);
  if (!validatedData.success) {
    return {
      status: 'CLIENT_ERROR',
      errors: z.flattenError(validatedData.error),
    };
  }
  const data = validatedData.data;
  const origins = parseOrigins(unsafeOrigins);
  const request: Omit<WriteTransactionFormRequest, 'sessionId'> = {
    transactionIdToSupersede: transactionId ?? undefined,
    draft: buildDraft(data),
    origins,
  };
  await ledgerClient.writeTransactionForm(withAuth(request, auth));
  // Refresh every route so the new or updated transaction, along with any
  // tags or trips it created, shows up wherever it is displayed.
  revalidatePath('/', 'layout');
  return {status: 'SUCCESS'};
}

const originListSchema = z.array(originSchema);

function parseOrigins(unsafeOrigins: OriginKey[]): OriginKey[] {
  const validated = originListSchema.safeParse(unsafeOrigins);
  if (!validated.success) {
    console.warn('Invalid origins', validated.error);
    return [];
  }
  return validated.data;
}

function buildDraft(form: TransactionFormSchema): TransactionDraft {
  if (form.expense) {
    return {
      tagNames: form.expense.tagNames,
      variant: {oneofKind: 'expense', expense: expenseDraft(form.expense)},
    };
  }
  if (form.income) {
    return {
      tagNames: form.income.tagNames,
      variant: {oneofKind: 'income', income: incomeDraft(form.income)},
    };
  }
  if (form.transfer) {
    return {
      tagNames: form.transfer.tagNames,
      variant: {oneofKind: 'transfer', transfer: transferDraft(form.transfer)},
    };
  }
  throw new Error('No form variant present');
}

function expenseDraft(e: ExpenseFormSchema): ExpenseDraft {
  let repayment: RepaymentDraft | undefined;
  if (e.sharingType === SharingType.PAID_OTHER_REPAID) {
    assertDefined(e.repayment);
    repayment = {
      accountId: e.repayment.accountId,
      timestamp: formDateToTimestamp(e.repayment.timestamp),
      categoryId: e.repayment.categoryId,
    };
  }
  return {
    timestamp: formDateToTimestamp(e.timestamp),
    description: e.description ?? undefined,
    vendor: e.vendor,
    categoryId: e.categoryId,
    accountId: e.accountId ?? undefined,
    currency: e.currency ?? undefined,
    payer: e.payer ?? undefined,
    companion: e.companion ?? undefined,
    amountNanos: dollarToNanos(e.amount),
    ownShareNanos: dollarToNanos(e.ownShareAmount),
    tripName: e.tripName ?? undefined,
    sharingType: e.sharingType,
    repayment,
  };
}

function incomeDraft(in_: IncomeFormSchema): IncomeDraft {
  return {
    timestamp: formDateToTimestamp(in_.timestamp),
    description: in_.description ?? undefined,
    payer: in_.payer,
    categoryId: in_.categoryId,
    accountId: in_.accountId,
    amountNanos: dollarToNanos(in_.amount),
    isShared: in_.isShared,
    companion: in_.companion ?? undefined,
    ownShareNanos: dollarToNanos(in_.ownShareAmount),
    parentTransactionId: in_.parentTransactionId ?? undefined,
  };
}

function transferDraft(t: TransferFormSchema): TransferDraft {
  return {
    timestamp: formDateToTimestamp(t.timestamp),
    description: t.description ?? undefined,
    categoryId: t.categoryId,
    fromAccountId: t.fromAccountId,
    toAccountId: t.toAccountId,
    amountSentNanos: dollarToNanos(t.amountSent),
    amountReceivedNanos: dollarToNanos(t.amountReceived),
  };
}

// formDateToTimestamp converts a form-field timestamp into a wire
// Timestamp.
function formDateToTimestamp(t: Date | string) {
  const date = t instanceof Date ? t : new Date(t);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid form timestamp: ${JSON.stringify(t)}`);
  }
  return dateToTimestamp(date);
}
