import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleError, parseBody, parseId, queryObject } from "@/lib/http";
import { listMovements } from "@/lib/movements";
import { prisma } from "@/lib/prisma";
import { movementListQuerySchema } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, context: Context) {
  try {
    await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);

    const account = await prisma.account.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!account) {
      return NextResponse.json(
        { error: { code: "ACCOUNT_NOT_FOUND", message: "Cuenta no encontrada." } },
        { status: 404 },
      );
    }

    const query = parseBody(movementListQuerySchema, queryObject(request.nextUrl));
    const result = await listMovements({ ...query, accountId: id });

    return NextResponse.json({ accountId: id, ...result });
  } catch (error) {
    return handleError(error);
  }
}
