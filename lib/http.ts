import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { Prisma } from "../generated/prisma/client";
import type { z } from "zod";

export class AppError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = "ERROR", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonError(status: number, message: string, code = "ERROR", details?: unknown) {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status },
  );
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new AppError(400, "El cuerpo de la solicitud no es JSON válido.", "INVALID_JSON");
  }
}

export function parseBody<S extends z.ZodType>(
  schema: S,
  data: unknown,
): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    throw new AppError(
      400,
      issues[0]?.message ?? "Los datos enviados no son válidos.",
      "VALIDATION_ERROR",
      issues,
    );
  }
  return result.data;
}

export function queryObject(url: URL): Record<string, string> {
  const result: Record<string, string> = {};
  url.searchParams.forEach((value, key) => {
    if (value !== "") result[key] = value;
  });
  return result;
}

export function parseId(value: string): number {
  if (!/^\d+$/.test(value)) {
    throw new AppError(400, "Identificador inválido.", "INVALID_ID");
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new AppError(400, "Identificador inválido.", "INVALID_ID");
  }
  return id;
}

export function handleError(error: unknown) {
  unstable_rethrow(error);
  if (error instanceof AppError) {
    return jsonError(error.status, error.message, error.code, error.details);
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2025") {
      return jsonError(404, "Registro no encontrado.", "NOT_FOUND");
    }
    if (error.code === "P2002") {
      return jsonError(409, "Ya existe un registro con esos datos.", "DUPLICATE");
    }
    if (error.code === "P2003") {
      return jsonError(409, "El registro tiene movimientos asociados y no se puede eliminar.", "IN_USE");
    }
  }
  console.error("Error no controlado:", error);
  return jsonError(500, "Error interno del servidor.", "INTERNAL_ERROR");
}
