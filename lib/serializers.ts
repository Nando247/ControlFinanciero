import type { Account, Category, Transaction, Transfer } from "../generated/prisma/client";
import type { AccountWithStats } from "./balances";

export type TransactionWithRelations = Transaction & {
  account: Pick<Account, "id" | "name">;
  category: Pick<Category, "id" | "name" | "type">;
};

export type TransferWithRelations = Transfer & {
  originAccount: Pick<Account, "id" | "name">;
  destinationAccount: Pick<Account, "id" | "name">;
};

export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function serializeAccount(item: AccountWithStats) {
  return {
    id: item.id,
    name: item.name,
    accountType: item.accountType,
    initialBalance: item.initialBalance.toFixed(2),
    active: item.active,
    createdAt: item.createdAt,
    incomeTotal: item.incomeTotal.toFixed(2),
    expenseTotal: item.expenseTotal.toFixed(2),
    receivedTotal: item.receivedTotal.toFixed(2),
    sentTotal: item.sentTotal.toFixed(2),
    currentBalance: item.currentBalance.toFixed(2),
  };
}

export function serializeCategory(category: Category) {
  return {
    id: category.id,
    name: category.name,
    type: category.type,
    createdAt: category.createdAt,
  };
}

export function serializeTransaction(transaction: TransactionWithRelations) {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount.toFixed(2),
    transactionDate: toDateOnly(transaction.transactionDate),
    description: transaction.description,
    accountId: transaction.accountId,
    categoryId: transaction.categoryId,
    account: { id: transaction.account.id, name: transaction.account.name },
    category: {
      id: transaction.category.id,
      name: transaction.category.name,
      type: transaction.category.type,
    },
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
  };
}

export function serializeTransfer(transfer: TransferWithRelations) {
  return {
    id: transfer.id,
    amount: transfer.amount.toFixed(2),
    transferDate: toDateOnly(transfer.transferDate),
    description: transfer.description,
    originAccountId: transfer.originAccountId,
    destinationAccountId: transfer.destinationAccountId,
    originAccount: {
      id: transfer.originAccount.id,
      name: transfer.originAccount.name,
    },
    destinationAccount: {
      id: transfer.destinationAccount.id,
      name: transfer.destinationAccount.name,
    },
    createdAt: transfer.createdAt,
  };
}

export function serializeTransactionMovement(transaction: TransactionWithRelations) {
  const amount = transaction.amount.toFixed(2);
  return {
    id: transaction.id,
    kind: "transaction" as const,
    type: transaction.type,
    date: toDateOnly(transaction.transactionDate),
    description: transaction.description,
    category: { id: transaction.category.id, name: transaction.category.name },
    account: { id: transaction.account.id, name: transaction.account.name },
    accountId: transaction.accountId,
    categoryId: transaction.categoryId,
    amount,
    signedAmount: transaction.type === "income" ? `+${amount}` : `-${amount}`,
    status: "confirmed" as const,
    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
  };
}

export function serializeTransferMovement(transfer: TransferWithRelations) {
  return {
    id: transfer.id,
    kind: "transfer" as const,
    type: "transfer" as const,
    date: toDateOnly(transfer.transferDate),
    description: transfer.description,
    category: null,
    originAccount: {
      id: transfer.originAccount.id,
      name: transfer.originAccount.name,
    },
    destinationAccount: {
      id: transfer.destinationAccount.id,
      name: transfer.destinationAccount.name,
    },
    originAccountId: transfer.originAccountId,
    destinationAccountId: transfer.destinationAccountId,
    amount: transfer.amount.toFixed(2),
    signedAmount: null,
    status: "confirmed" as const,
    createdAt: transfer.createdAt,
    updatedAt: null,
  };
}
