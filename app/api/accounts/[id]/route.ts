import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { getAccountsWithStats, getAccountBalanceDetails } from "@/lib/balances";
import { AppError, handleError, parseBody, parseId, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeAccount } from "@/lib/serializers";
import { accountUpdateSchema } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

async function loadSerializedAccount(id: number) {
  const accounts = await getAccountsWithStats();
  const account = accounts.find((item) => item.id === id);
  if (!account) {
    throw new AppError(404, "Cuenta no encontrada.", "ACCOUNT_NOT_FOUND");
  }
  return serializeAccount(account);
}

export async function GET(_request: Request, context: Context) {
  try {
    await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);
    const account = await loadSerializedAccount(id);
    return NextResponse.json({ account });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);
    const body = parseBody(accountUpdateSchema, await readJson(request));

    await prisma.$transaction(async (tx) => {
      const existing = await tx.account.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, "Cuenta no encontrada.", "ACCOUNT_NOT_FOUND");
      }

      if (body.initialBalance !== undefined) {
        const newInitial = new Prisma.Decimal(body.initialBalance);
        const delta = newInitial.minus(existing.initialBalance);
        if (!delta.isZero()) {
          const details = await getAccountBalanceDetails(id, tx);
          const resulting = details.currentBalance.plus(delta).toDecimalPlaces(2);
          if (!user.allowNegativeBalance && resulting.lessThan(0)) {
            throw new AppError(
              422,
              `El saldo inicial dejaría la cuenta con saldo negativo (${resulting.toFixed(2)}).`,
              "INSUFFICIENT_FUNDS",
            );
          }
        }
      }

      await tx.account.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.accountType !== undefined ? { accountType: body.accountType } : {}),
          ...(body.initialBalance !== undefined
            ? { initialBalance: new Prisma.Decimal(body.initialBalance) }
            : {}),
          ...(body.active !== undefined ? { active: body.active } : {}),
        },
      });
    });

    const account = await loadSerializedAccount(id);
    return NextResponse.json({ account });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);

    const existing = await prisma.account.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "Cuenta no encontrada.", "ACCOUNT_NOT_FOUND");
    }

    const [transactionCount, transferCount] = await Promise.all([
      prisma.transaction.count({ where: { accountId: id } }),
      prisma.transfer.count({
        where: {
          OR: [{ originAccountId: id }, { destinationAccountId: id }],
        },
      }),
    ]);

    if (transactionCount + transferCount > 0) {
      throw new AppError(
        409,
        "La cuenta tiene movimientos registrados. Puedes desactivarla en lugar de eliminarla.",
        "ACCOUNT_IN_USE",
      );
    }

    await prisma.account.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
