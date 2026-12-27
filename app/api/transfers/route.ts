import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { requireUser } from "@/lib/auth";
import { assertBalanceChangeAllowed } from "@/lib/balances";
import { AppError, handleError, parseBody, queryObject, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeTransfer } from "@/lib/serializers";
import {
  normalizeDescription,
  toUtcDate,
  transferCreateSchema,
  transferListQuerySchema,
} from "@/lib/validators";

const transferInclude = {
  originAccount: { select: { id: true, name: true } },
  destinationAccount: { select: { id: true, name: true } },
} satisfies Prisma.TransferInclude;

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    const query = parseBody(transferListQuerySchema, queryObject(request.nextUrl));
    const { accountId, from, to, search, minAmount, maxAmount, page, pageSize } = query;

    const where: Prisma.TransferWhereInput = {};
    if (accountId !== undefined) {
      where.OR = [{ originAccountId: accountId }, { destinationAccountId: accountId }];
    }
    if (from || to) {
      where.transferDate = {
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

    const [total, transfers] = await Promise.all([
      prisma.transfer.count({ where }),
      prisma.transfer.findMany({
        where,
        include: transferInclude,
        orderBy: [{ transferDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return NextResponse.json({
      transfers: transfers.map(serializeTransfer),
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
    const body = parseBody(transferCreateSchema, await readJson(request));
    const amount = new Prisma.Decimal(body.amount);

    const transfer = await prisma.$transaction(async (tx) => {
      const [origin, destination] = await Promise.all([
        tx.account.findUnique({
          where: { id: body.originAccountId },
          select: { id: true, active: true },
        }),
        tx.account.findUnique({
          where: { id: body.destinationAccountId },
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

      await assertBalanceChangeAllowed(
        tx,
        origin.id,
        amount.negated(),
        user.allowNegativeBalance,
      );

      return tx.transfer.create({
        data: {
          originAccountId: body.originAccountId,
          destinationAccountId: body.destinationAccountId,
          amount,
          transferDate: toUtcDate(body.transferDate),
          description: normalizeDescription(body.description) ?? null,
        },
        include: transferInclude,
      });
    });

    return NextResponse.json({ transfer: serializeTransfer(transfer) }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
