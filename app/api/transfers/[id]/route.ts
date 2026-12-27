import { NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { assertBalanceChangesAllowed } from "@/lib/balances";
import { AppError, handleError, parseBody, parseId, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeTransfer } from "@/lib/serializers";
import {
  normalizeDescription,
  toUtcDate,
  transferUpdateSchema,
} from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

const transferInclude = {
  originAccount: { select: { id: true, name: true } },
  destinationAccount: { select: { id: true, name: true } },
} satisfies Prisma.TransferInclude;

export async function GET(_request: Request, context: Context) {
  try {
    await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);

    const transfer = await prisma.transfer.findUnique({
      where: { id },
      include: transferInclude,
    });
    if (!transfer) {
      throw new AppError(404, "Transferencia no encontrada.", "TRANSFER_NOT_FOUND");
    }

    return NextResponse.json({ transfer: serializeTransfer(transfer) });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request, context: Context) {
  try {
    const user = await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);
    const body = parseBody(transferUpdateSchema, await readJson(request));

    const transfer = await prisma.$transaction(async (tx) => {
      const existing = await tx.transfer.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, "Transferencia no encontrada.", "TRANSFER_NOT_FOUND");
      }

      const originAccountId = body.originAccountId ?? existing.originAccountId;
      const destinationAccountId =
        body.destinationAccountId ?? existing.destinationAccountId;
      const amount =
        body.amount !== undefined ? new Prisma.Decimal(body.amount) : existing.amount;
      const transferDate =
        body.transferDate !== undefined
          ? toUtcDate(body.transferDate)
          : existing.transferDate;
      const description =
        body.description !== undefined
          ? (normalizeDescription(body.description) ?? null)
          : existing.description;

      if (originAccountId === destinationAccountId) {
        throw new AppError(
          422,
          "La cuenta de origen y destino deben ser diferentes.",
          "SAME_ACCOUNT",
        );
      }

      const [origin, destination] = await Promise.all([
        tx.account.findUnique({
          where: { id: originAccountId },
          select: { id: true, active: true },
        }),
        tx.account.findUnique({
          where: { id: destinationAccountId },
          select: { id: true, active: true },
        }),
      ]);
      if (!origin) {
        throw new AppError(404, "Cuenta de origen no encontrada.", "ACCOUNT_NOT_FOUND");
      }
      if (!destination) {
        throw new AppError(404, "Cuenta de destino no encontrada.", "ACCOUNT_NOT_FOUND");
      }
      if (!origin.active || !destination.active) {
        throw new AppError(
          422,
          "Las cuentas de origen y destino deben estar activas.",
          "ACCOUNT_INACTIVE",
        );
      }

      await assertBalanceChangesAllowed(
        tx,
        [
          { accountId: existing.originAccountId, delta: existing.amount },
          {
            accountId: existing.destinationAccountId,
            delta: existing.amount.negated(),
          },
          { accountId: originAccountId, delta: amount.negated() },
          { accountId: destinationAccountId, delta: amount },
        ],
        user.allowNegativeBalance,
      );

      return tx.transfer.update({
        where: { id },
        data: {
          originAccountId,
          destinationAccountId,
          amount,
          transferDate,
          description,
        },
        include: transferInclude,
      });
    });

    return NextResponse.json({ transfer: serializeTransfer(transfer) });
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
      const existing = await tx.transfer.findUnique({ where: { id } });
      if (!existing) {
        throw new AppError(404, "Transferencia no encontrada.", "TRANSFER_NOT_FOUND");
      }

      await assertBalanceChangesAllowed(
        tx,
        [
          { accountId: existing.originAccountId, delta: existing.amount },
          {
            accountId: existing.destinationAccountId,
            delta: existing.amount.negated(),
          },
        ],
        user.allowNegativeBalance,
      );

      await tx.transfer.delete({ where: { id } });
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
