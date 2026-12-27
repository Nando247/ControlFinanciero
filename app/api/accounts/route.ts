import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import {
  emptyAccountStats,
  getAccountsWithStats,
  getTotalAvailableBalance,
} from "@/lib/balances";
import { AppError, handleError, parseBody, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeAccount } from "@/lib/serializers";
import { accountCreateSchema } from "@/lib/validators";

const MAX_ACCOUNTS = 4;

export async function GET() {
  try {
    await requireUser();
    const accounts = await getAccountsWithStats();
    return NextResponse.json({
      accounts: accounts.map(serializeAccount),
      totalBalance: getTotalAvailableBalance(accounts).toFixed(2),
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireUser();
    const body = parseBody(accountCreateSchema, await readJson(request));

    const count = await prisma.account.count();
    if (count >= MAX_ACCOUNTS) {
      throw new AppError(
        409,
        `Solo se permiten ${MAX_ACCOUNTS} cuentas financieras.`,
        "MAX_ACCOUNTS",
      );
    }

    const account = await prisma.account.create({
      data: {
        name: body.name,
        accountType: body.accountType,
        initialBalance: new Prisma.Decimal(body.initialBalance ?? "0.00"),
        active: body.active ?? true,
      },
    });

    return NextResponse.json(
      { account: serializeAccount(emptyAccountStats(account)) },
      { status: 201 },
    );
  } catch (error) {
    return handleError(error);
  }
}
