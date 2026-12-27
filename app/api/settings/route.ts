import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleError, parseBody, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { settingsUpdateSchema } from "@/lib/validators";

export async function GET() {
  try {
    const user = await requireUser();
    return NextResponse.json({ user });
  } catch (error) {
    return handleError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = parseBody(settingsUpdateSchema, await readJson(request));

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { allowNegativeBalance: body.allowNegativeBalance },
      select: {
        id: true,
        name: true,
        email: true,
        allowNegativeBalance: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    return handleError(error);
  }
}
