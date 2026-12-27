import { Prisma } from "../generated/prisma/client";
import { prisma } from "./prisma";
import { serializeTransactionMovement, serializeTransferMovement } from "./serializers";
import { toUtcDate, type MovementListQuery } from "./validators";

type MovementItem =
  | ReturnType<typeof serializeTransactionMovement>
  | ReturnType<typeof serializeTransferMovement>;

export async function listMovements(query: MovementListQuery) {
  const { type, accountId, categoryId, from, to, search, minAmount, maxAmount, page, pageSize } = query;

  const includeTransactions = type !== "transfer";
  const includeTransfers =
    type !== "income" && type !== "expense" && categoryId === undefined;

  const transactionWhere: Prisma.TransactionWhereInput = {};
  if (type === "income" || type === "expense") transactionWhere.type = type;
  if (accountId !== undefined) transactionWhere.accountId = accountId;
  if (categoryId !== undefined) transactionWhere.categoryId = categoryId;
  if (from || to) {
    transactionWhere.transactionDate = {
      ...(from ? { gte: toUtcDate(from) } : {}),
      ...(to ? { lte: toUtcDate(to) } : {}),
    };
  }
  if (search) transactionWhere.description = { contains: search };
  if (minAmount || maxAmount) {
    transactionWhere.amount = {
      ...(minAmount ? { gte: minAmount } : {}),
      ...(maxAmount ? { lte: maxAmount } : {}),
    };
  }

  const transferWhere: Prisma.TransferWhereInput = {};
  if (accountId !== undefined) {
    transferWhere.OR = [
      { originAccountId: accountId },
      { destinationAccountId: accountId },
    ];
  }
  if (from || to) {
    transferWhere.transferDate = {
      ...(from ? { gte: toUtcDate(from) } : {}),
      ...(to ? { lte: toUtcDate(to) } : {}),
    };
  }
  if (search) transferWhere.description = { contains: search };
  if (minAmount || maxAmount) {
    transferWhere.amount = {
      ...(minAmount ? { gte: minAmount } : {}),
      ...(maxAmount ? { lte: maxAmount } : {}),
    };
  }

  const [transactions, transfers] = await Promise.all([
    includeTransactions
      ? prisma.transaction.findMany({
          where: transactionWhere,
          include: {
            account: { select: { id: true, name: true } },
            category: { select: { id: true, name: true, type: true } },
          },
        })
      : Promise.resolve([]),
    includeTransfers
      ? prisma.transfer.findMany({
          where: transferWhere,
          include: {
            originAccount: { select: { id: true, name: true } },
            destinationAccount: { select: { id: true, name: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const items: MovementItem[] = [
    ...transactions.map(serializeTransactionMovement),
    ...transfers.map(serializeTransferMovement),
  ];

  items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    const createdDiff = b.createdAt.getTime() - a.createdAt.getTime();
    if (createdDiff !== 0) return createdDiff;
    return b.id - a.id;
  });

  const total = items.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
  const start = (page - 1) * pageSize;
  const movements = items.slice(start, start + pageSize);

  return {
    movements,
    pagination: { page, pageSize, total, totalPages },
  };
}
