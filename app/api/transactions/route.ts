import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { assertBalanceChangeAllowed } from "@/lib/balances";
import { AppError, handleError, parseBody, queryObject, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeTransaction } from "@/lib/serializers";
import {
  normalizeDescription,
  toUtcDate,
  transactionCreateSchema,
  transactionListQuerySchema,
} from "@/lib/validators";

const transactionInclude = {
  account: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, type: true } },
} satisfies Prisma.TransactionInclude;

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    const query = parseBody(transactionListQuerySchema, queryObject(request.nextUrl));
    const { type, accountId, categoryId, from, to, search, minAmount, maxAmount, page, pageSize } =
      query;

    const where: Prisma.TransactionWhereInput = {};
    if (type) where.type = type;
    if (accountId !== undefined) where.accountId = accountId;
    if (categoryId !== undefined) where.categoryId = categoryId;
    if (from || to) {
      where.transactionDate = {
        ...(from ? { gte: toUtcDate(from) } : {}),
        ...(to ? { lte: toUtcDate(to) } : {}),
      };
    }
    if (search) where.description = { contains: search };
    if (minAmount || maxAmount) {
      where.amount = {
        ...(minAmount ? { gte: new Prisma.Decimal(minAmount) } : {}),
        ...(maxAmount ? { lte: new Prisma.Decimal(maxAmount) } : {}),
      };
    }

    const [total, transactions] = await Promise.all([
      prisma.transaction.count({ where }),
      prisma.transaction.findMany({
        where,
        include: transactionInclude,
        orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return NextResponse.json({
      transactions: transactions.map(serializeTransaction),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = parseBody(transactionCreateSchema, await readJson(request));
    const amount = new Prisma.Decimal(body.amount);

    const transaction = await prisma.$transaction(async (tx) => {
      const account = await tx.account.findUnique({
        where: { id: body.accountId },
        select: { id: true, active: true },
      });
      if (!account) {
        throw new AppError(404, "Cuenta no encontrada.", "ACCOUNT_NOT_FOUND");
      }
      if (!account.active) {
        throw new AppError(
          422,
          "La cuenta seleccionada está inactiva.",
          "ACCOUNT_INACTIVE",
        );
      }

      const category = await tx.category.findUnique({ where: { id: body.categoryId } });
      if (!category) {
        throw new AppError(404, "Categoría no encontrada.", "CATEGORY_NOT_FOUND");
      }
      if (category.type !== body.type) {
        throw new AppError(
          422,
          "La categoría no corresponde al tipo de movimiento.",
          "CATEGORY_TYPE_MISMATCH",
        );
      }

      if (body.type === "expense") {
        await assertBalanceChangeAllowed(
          tx,
          body.accountId,
          amount.negated(),
          user.allowNegativeBalance,
        );
      }

      return tx.transaction.create({
        data: {
          accountId: body.accountId,
          categoryId: body.categoryId,
          type: body.type,
          amount,
          transactionDate: toUtcDate(body.transactionDate),
          description: normalizeDescription(body.description) ?? null,
        },
        include: transactionInclude,
      });
    });

    return NextResponse.json(
      { transaction: serializeTransaction(transaction) },
      { status: 201 },
    );
  } catch (error) {
    return handleError(error);
  }
}
