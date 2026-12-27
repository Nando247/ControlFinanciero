import { Prisma } from "../generated/prisma/client";
import { prisma } from "./prisma";
import { toUtcDate, type ReportQuery } from "./validators";

function zero(): Prisma.Decimal {
  return new Prisma.Decimal(0);
}

function dec(value: Prisma.Decimal | string | number | null | undefined): Prisma.Decimal {
  return new Prisma.Decimal(value ?? 0);
}

function monthKey(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function addMonth(key: string): string {
  const [year, month] = key.split("-").map(Number);
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
}

/** Lista de meses (YYYY-MM) entre dos claves, inclusive. */
function monthRange(from: string, to: string): string[] {
  const result: string[] = [];
  let current = from;
  for (let i = 0; i < 120 && current <= to; i += 1) {
    result.push(current);
    current = addMonth(current);
  }
  return result;
}

export async function buildReport(query: ReportQuery) {
  const now = new Date();
  const defaultFrom = `${now.getUTCFullYear()}-01-01`;
  const defaultTo = `${now.getUTCFullYear()}-12-31`;
  const from = query.from ?? defaultFrom;
  const to = query.to ?? defaultTo;

  const where: Prisma.TransactionWhereInput = {
    transactionDate: { gte: toUtcDate(from), lte: toUtcDate(to) },
  };
  if (query.accountId !== undefined) where.accountId = query.accountId;
  if (query.categoryId !== undefined) where.categoryId = query.categoryId;

  const [transactions, accounts, categories] = await Promise.all([
    prisma.transaction.findMany({
      where,
      include: {
        account: { select: { id: true, name: true } },
        category: { select: { id: true, name: true, type: true } },
      },
      orderBy: { transactionDate: "asc" },
    }),
    prisma.account.findMany({
      where: query.accountId !== undefined ? { id: query.accountId } : undefined,
      select: { id: true, name: true },
      orderBy: { id: "asc" },
    }),
    prisma.category.findMany({
      where: query.categoryId !== undefined ? { id: query.categoryId } : undefined,
      select: { id: true, name: true, type: true },
      orderBy: [{ type: "asc" }, { name: "asc" }],
    }),
  ]);

  let incomeTotal = zero();
  let expenseTotal = zero();

  const categoryMap = new Map<
    number,
    { id: number; name: string; type: "income" | "expense"; total: Prisma.Decimal; count: number }
  >();
  const accountMap = new Map<
    number,
    {
      id: number;
      name: string;
      incomeTotal: Prisma.Decimal;
      expenseTotal: Prisma.Decimal;
      count: number;
    }
  >();
  const monthMap = new Map<
    string,
    { month: string; incomeTotal: Prisma.Decimal; expenseTotal: Prisma.Decimal }
  >();

  for (const account of accounts) {
    accountMap.set(account.id, {
      id: account.id,
      name: account.name,
      incomeTotal: zero(),
      expenseTotal: zero(),
      count: 0,
    });
  }

  for (const tx of transactions) {
    const amount = dec(tx.amount);
    if (tx.type === "income") incomeTotal = incomeTotal.plus(amount);
    else expenseTotal = expenseTotal.plus(amount);

    const category = categoryMap.get(tx.categoryId) ?? {
      id: tx.categoryId,
      name: tx.category.name,
      type: tx.category.type,
      total: zero(),
      count: 0,
    };
    category.total = category.total.plus(amount);
    category.count += 1;
    categoryMap.set(tx.categoryId, category);

    const account = accountMap.get(tx.accountId) ?? {
      id: tx.accountId,
      name: tx.account.name,
      incomeTotal: zero(),
      expenseTotal: zero(),
      count: 0,
    };
    if (tx.type === "income") account.incomeTotal = account.incomeTotal.plus(amount);
    else account.expenseTotal = account.expenseTotal.plus(amount);
    account.count += 1;
    accountMap.set(tx.accountId, account);

    const key = monthKey(tx.transactionDate);
    const month = monthMap.get(key) ?? {
      month: key,
      incomeTotal: zero(),
      expenseTotal: zero(),
    };
    if (tx.type === "income") month.incomeTotal = month.incomeTotal.plus(amount);
    else month.expenseTotal = month.expenseTotal.plus(amount);
    monthMap.set(key, month);
  }

  const balance = incomeTotal.minus(expenseTotal).toDecimalPlaces(2);

  const byCategory = [...categoryMap.values()]
    .map((item) => {
      const base = item.type === "income" ? incomeTotal : expenseTotal;
      const share = base.isZero()
        ? 0
        : item.total.dividedBy(base).times(100).toDecimalPlaces(1).toNumber();
      return {
        id: item.id,
        name: item.name,
        type: item.type,
        total: item.total.toFixed(2),
        count: item.count,
        share,
      };
    })
    .sort((a, b) => Number(b.total) - Number(a.total));

  const byAccount = [...accountMap.values()]
    .map((item) => ({
      id: item.id,
      name: item.name,
      incomeTotal: item.incomeTotal.toFixed(2),
      expenseTotal: item.expenseTotal.toFixed(2),
      balance: item.incomeTotal.minus(item.expenseTotal).toDecimalPlaces(2).toFixed(2),
      count: item.count,
    }))
    .sort((a, b) => Number(b.balance) - Number(a.balance));

  const months = monthRange(from.slice(0, 7), to.slice(0, 7));
  const monthKeys = new Set([...months, ...monthMap.keys()]);
  const monthly = [...monthKeys]
    .sort()
    .map((key) => {
      const item = monthMap.get(key);
      const income = item?.incomeTotal ?? zero();
      const expense = item?.expenseTotal ?? zero();
      return {
        month: key,
        incomeTotal: income.toFixed(2),
        expenseTotal: expense.toFixed(2),
        balance: income.minus(expense).toDecimalPlaces(2).toFixed(2),
      };
    });

  return {
    period: { from, to },
    totals: {
      incomeTotal: incomeTotal.toFixed(2),
      expenseTotal: expenseTotal.toFixed(2),
      balance: balance.toFixed(2),
      transactionCount: transactions.length,
    },
    byCategory,
    byAccount,
    monthly,
    filters: {
      accountId: query.accountId ?? null,
      categoryId: query.categoryId ?? null,
      categories: categories.map((category) => ({
        id: category.id,
        name: category.name,
        type: category.type,
      })),
    },
  };
}

export type ReportResponse = Awaited<ReturnType<typeof buildReport>>;
