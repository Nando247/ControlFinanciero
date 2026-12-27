import { Prisma } from "../generated/prisma/client";
import type { Account, PrismaClient } from "../generated/prisma/client";
import { prisma } from "./prisma";
import { AppError } from "./http";

export type DbClient = Prisma.TransactionClient | PrismaClient;

export type AccountWithStats = {
  id: number;
  name: string;
  accountType: string;
  initialBalance: Prisma.Decimal;
  active: boolean;
  createdAt: Date;
  incomeTotal: Prisma.Decimal;
  expenseTotal: Prisma.Decimal;
  receivedTotal: Prisma.Decimal;
  sentTotal: Prisma.Decimal;
  currentBalance: Prisma.Decimal;
};

export type AccountBalanceDetails = {
  account: Pick<Account, "id" | "name" | "active" | "initialBalance">;
  incomeTotal: Prisma.Decimal;
  expenseTotal: Prisma.Decimal;
  receivedTotal: Prisma.Decimal;
  sentTotal: Prisma.Decimal;
  currentBalance: Prisma.Decimal;
};

export function zeroDecimal(): Prisma.Decimal {
  return new Prisma.Decimal(0);
}

function decimal(value: Prisma.Decimal | string | number | null | undefined): Prisma.Decimal {
  return new Prisma.Decimal(value ?? 0);
}

function computeBalance(
  initialBalance: Prisma.Decimal,
  incomeTotal: Prisma.Decimal,
  expenseTotal: Prisma.Decimal,
  receivedTotal: Prisma.Decimal,
  sentTotal: Prisma.Decimal,
): Prisma.Decimal {
  return decimal(initialBalance)
    .plus(incomeTotal)
    .minus(expenseTotal)
    .plus(receivedTotal)
    .minus(sentTotal)
    .toDecimalPlaces(2);
}

export function emptyAccountStats(account: Account): AccountWithStats {
  const zero = zeroDecimal();
  return {
    id: account.id,
    name: account.name,
    accountType: account.accountType,
    initialBalance: decimal(account.initialBalance),
    active: account.active,
    createdAt: account.createdAt,
    incomeTotal: zero,
    expenseTotal: zero,
    receivedTotal: zero,
    sentTotal: zero,
    currentBalance: decimal(account.initialBalance).toDecimalPlaces(2),
  };
}

/**
 * Calcula el saldo actual de una cuenta con la fórmula:
 * saldo inicial + ingresos - gastos + transferencias recibidas - transferencias enviadas.
 */
export async function getAccountBalanceDetails(
  accountId: number,
  db: DbClient = prisma,
): Promise<AccountBalanceDetails> {
  const account = await db.account.findUnique({
    where: { id: accountId },
    select: { id: true, name: true, active: true, initialBalance: true },
  });
  if (!account) {
    throw new AppError(404, "Cuenta no encontrada.", "ACCOUNT_NOT_FOUND");
  }

  const [incomeAgg, expenseAgg, receivedAgg, sentAgg] = await Promise.all([
    db.transaction.aggregate({
      where: { accountId, type: "income" },
      _sum: { amount: true },
    }),
    db.transaction.aggregate({
      where: { accountId, type: "expense" },
      _sum: { amount: true },
    }),
    db.transfer.aggregate({
      where: { destinationAccountId: accountId },
      _sum: { amount: true },
    }),
    db.transfer.aggregate({
      where: { originAccountId: accountId },
      _sum: { amount: true },
    }),
  ]);

  const incomeTotal = decimal(incomeAgg._sum.amount);
  const expenseTotal = decimal(expenseAgg._sum.amount);
  const receivedTotal = decimal(receivedAgg._sum.amount);
  const sentTotal = decimal(sentAgg._sum.amount);

  return {
    account,
    incomeTotal,
    expenseTotal,
    receivedTotal,
    sentTotal,
    currentBalance: computeBalance(
      account.initialBalance,
      incomeTotal,
      expenseTotal,
      receivedTotal,
      sentTotal,
    ),
  };
}

export async function getAccountBalance(
  accountId: number,
  db: DbClient = prisma,
): Promise<Prisma.Decimal> {
  const details = await getAccountBalanceDetails(accountId, db);
  return details.currentBalance;
}

export async function getAccountsWithStats(db: DbClient = prisma): Promise<AccountWithStats[]> {
  const [accounts, transactionGroups, sentGroups, receivedGroups] = await Promise.all([
    db.account.findMany({ orderBy: { id: "asc" } }),
    db.transaction.groupBy({
      by: ["accountId", "type"],
      _sum: { amount: true },
    }),
    db.transfer.groupBy({
      by: ["originAccountId"],
      _sum: { amount: true },
    }),
    db.transfer.groupBy({
      by: ["destinationAccountId"],
      _sum: { amount: true },
    }),
  ]);

  const income = new Map<number, Prisma.Decimal>();
  const expense = new Map<number, Prisma.Decimal>();
  const sent = new Map<number, Prisma.Decimal>();
  const received = new Map<number, Prisma.Decimal>();

  for (const group of transactionGroups) {
    const value = decimal(group._sum.amount);
    if (group.type === "income") {
      income.set(group.accountId, value);
    } else {
      expense.set(group.accountId, value);
    }
  }
  for (const group of sentGroups) {
    sent.set(group.originAccountId, decimal(group._sum.amount));
  }
  for (const group of receivedGroups) {
    received.set(group.destinationAccountId, decimal(group._sum.amount));
  }

  return accounts.map((account) => {
    const incomeTotal = income.get(account.id) ?? zeroDecimal();
    const expenseTotal = expense.get(account.id) ?? zeroDecimal();
    const sentTotal = sent.get(account.id) ?? zeroDecimal();
    const receivedTotal = received.get(account.id) ?? zeroDecimal();
    return {
      id: account.id,
      name: account.name,
      accountType: account.accountType,
      initialBalance: decimal(account.initialBalance),
      active: account.active,
      createdAt: account.createdAt,
      incomeTotal,
      expenseTotal,
      receivedTotal,
      sentTotal,
      currentBalance: computeBalance(
        account.initialBalance,
        incomeTotal,
        expenseTotal,
        receivedTotal,
        sentTotal,
      ),
    };
  });
}

/** Suma los saldos actuales de las cuentas activas. */
export function getTotalAvailableBalance(accounts: AccountWithStats[]): Prisma.Decimal {
  return accounts
    .filter((account) => account.active)
    .reduce((total, account) => total.plus(account.currentBalance), zeroDecimal())
    .toDecimalPlaces(2);
}

/**
 * Comprueba que un cambio (delta) en el saldo de una cuenta no deje saldo
 * negativo, salvo que el usuario permita saldos negativos.
 */
export async function assertBalanceChangeAllowed(
  db: DbClient,
  accountId: number,
  delta: Prisma.Decimal,
  allowNegativeBalance: boolean,
): Promise<void> {
  if (allowNegativeBalance) return;

  const details = await getAccountBalanceDetails(accountId, db);
  const resulting = details.currentBalance.plus(delta).toDecimalPlaces(2);
  if (resulting.lessThan(0)) {
    throw new AppError(
      422,
      `Saldo insuficiente en la cuenta "${details.account.name}". Saldo resultante: ${resulting.toFixed(2)}.`,
      "INSUFFICIENT_FUNDS",
    );
  }
}

export type BalanceDelta = {
  accountId: number;
  delta: Prisma.Decimal;
};

/** Valida varios cambios de saldo y aplica solo los que no quedan en cero. */
export async function assertBalanceChangesAllowed(
  db: DbClient,
  changes: BalanceDelta[],
  allowNegativeBalance: boolean,
): Promise<void> {
  const combined = new Map<number, Prisma.Decimal>();
  for (const change of changes) {
    const current = combined.get(change.accountId) ?? zeroDecimal();
    combined.set(change.accountId, current.plus(change.delta));
  }
  for (const [accountId, delta] of combined) {
    if (!delta.isZero()) {
      await assertBalanceChangeAllowed(db, accountId, delta, allowNegativeBalance);
    }
  }
}
