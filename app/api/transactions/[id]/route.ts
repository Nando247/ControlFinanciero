import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { assertBalanceChangesAllowed } from "@/lib/balances";
import { AppError, handleError, parseBody, parseId, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeTransaction } from "@/lib/serializers";
import {
  normalizeDescription,
  toUtcDate,
  transactionUpdateSchema,
} from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

const transactionInclude = {
  account: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, type: true } },
} satisfies Prisma.TransactionInclude;

export async function GET(_request: Request, context: Context) {
  try {
    await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);

    const transaction = await prisma.transaction.findUnique({
      where: { id },
      include: transactionInclude,
    });
    if (!transaction) {
      throw new AppError(404, "Movimiento no encontrado.", "TRANSACTION_NOT_FOUND");
    }

    return NextResponse.json({ transaction: serializeTransaction(transaction) });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);
    const body = parseBody(transactionUpdateSchema, await readJson(request));

    const transaction = await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, "Movimiento no encontrado.", "TRANSACTION_NOT_FOUND");
      }

      const accountId = body.accountId ?? existing.accountId;
      const categoryId = body.categoryId ?? existing.categoryId;
      const type = body.type ?? existing.type;
      const amount =
        body.amount !== undefined ? new Prisma.Decimal(body.amount) : existing.amount;
      const transactionDate =
        body.transactionDate !== undefined
          ? toUtcDate(body.transactionDate)
          : existing.transactionDate;
      const description =
        body.description !== undefined
          ? (normalizeDescription(body.description) ?? null)
          : existing.description;

      const account = await tx.account.findUnique({
        where: { id: accountId },
        select: { id: true, active: true },
      });
      if (!account) {
        throw new AppError(404, "Cuenta no encontrada.", "ACCOUNT_NOT_FOUND");
      }
      if (accountId !== existing.accountId && !account.active) {
        throw new AppError(
          422,
          "La cuenta seleccionada está inactiva.",
          "ACCOUNT_INACTIVE",
        );
      }

      const category = await tx.category.findUnique({ where: { id: categoryId } });
      if (!category) {
        throw new AppError(404, "Categoría no encontrada.", "CATEGORY_NOT_FOUND");
      }
      if (category.type !== type) {
        throw new AppError(
          422,
          "La categoría no corresponde al tipo de movimiento.",
          "CATEGORY_TYPE_MISMATCH",
        );
      }

      const oldEffect =
        existing.type === "income" ? existing.amount : existing.amount.negated();
      const newEffect = type === "income" ? amount : amount.negated();

      await assertBalanceChangesAllowed(
        tx,
        [
          { accountId: existing.accountId, delta: oldEffect.negated() },
          { accountId, delta: newEffect },
        ],
        user.allowNegativeBalance,
      );

      return tx.transaction.update({
        where: { id },
        data: { accountId, categoryId, type, amount, transactionDate, description },
        include: transactionInclude,
      });
    });

    return NextResponse.json({ transaction: serializeTransaction(transaction) });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, "Movimiento no encontrado.", "TRANSACTION_NOT_FOUND");
      }

      const oldEffect =
        existing.type === "income" ? existing.amount : existing.amount.negated();

      await assertBalanceChangesAllowed(
        tx,
        [{ accountId: existing.accountId, delta: oldEffect.negated() }],
        user.allowNegativeBalance,
      );

      await tx.transaction.delete({ where: { id } });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
