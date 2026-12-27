import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { handleError } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await requireUser();

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth();
    const start = new Date(Date.UTC(year, month, 1));
    const end = new Date(Date.UTC(year, month + 1, 1));

    const groups = await prisma.transaction.groupBy({
      by: ["type"],
      where: { transactionDate: { gte: start, lt: end } },
      _sum: { amount: true },
    });

    let income = new Prisma.Decimal(0);
    let expense = new Prisma.Decimal(0);
    for (const group of groups) {
      const value = new Prisma.Decimal(group._sum.amount ?? 0);
      if (group.type === "income") income = income.plus(value);
      else expense = expense.plus(value);
    }

    const balance = income.minus(expense).toDecimalPlaces(2);
    const monthLabel = `${year}-${String(month + 1).padStart(2, "0")}`;

    return NextResponse.json({
      month: monthLabel,
      incomeTotal: income.toFixed(2),
      expenseTotal: expense.toFixed(2),
      balance: balance.toFixed(2),
    });
  } catch (error) {
    return handleError(error);
  }
}
