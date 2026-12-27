import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError, handleError, parseBody, parseId, readJson } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { serializeCategory } from "@/lib/serializers";
import { categoryUpdateSchema } from "@/lib/validators";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);
    const body = parseBody(categoryUpdateSchema, await readJson(request));

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "Categoría no encontrada.", "CATEGORY_NOT_FOUND");
    }

    if (body.type !== undefined && body.type !== existing.type) {
      const usage = await prisma.transaction.count({ where: { categoryId: id } });
      if (usage > 0) {
        throw new AppError(
          409,
          "No puedes cambiar el tipo de una categoría que ya tiene movimientos.",
          "CATEGORY_IN_USE",
        );
      }
    }

    const category = await prisma.category.update({
      where: { id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
      },
    });

    return NextResponse.json({ category: serializeCategory(category) });
  } catch (error) {
    return handleError(error);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    await requireUser();
    const { id: rawId } = await context.params;
    const id = parseId(rawId);

    const existing = await prisma.category.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError(404, "Categoría no encontrada.", "CATEGORY_NOT_FOUND");
    }

    const usage = await prisma.transaction.count({ where: { categoryId: id } });
    if (usage > 0) {
      throw new AppError(
        409,
        "La categoría tiene movimientos registrados y no se puede eliminar.",
        "CATEGORY_IN_USE",
      );
    }

    await prisma.category.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
