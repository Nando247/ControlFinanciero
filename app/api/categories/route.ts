import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError, handleError, parseBody, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeCategory } from "@/lib/serializers";
import { categoryCreateSchema } from "@/lib/validators";

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    const typeParam = request.nextUrl.searchParams.get("type");

    if (typeParam !== null && typeParam !== "income" && typeParam !== "expense") {
      throw new AppError(400, "El tipo de categoría debe ser 'income' o 'expense'.", "INVALID_TYPE");
    }

    const categories = await prisma.category.findMany({
      where: typeParam ? { type: typeParam } : undefined,
      orderBy: [{ type: "asc" }, { name: "asc" }],
    });

    return NextResponse.json({ categories: categories.map(serializeCategory) });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireUser();
    const body = parseBody(categoryCreateSchema, await readJson(request));

    const category = await prisma.category.create({
      data: { name: body.name, type: body.type },
    });

    return NextResponse.json({ category: serializeCategory(category) }, { status: 201 });
  } catch (error) {
    return handleError(error);
  }
}
