import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleError, parseBody, queryObject } from "@/lib/http";
import { listMovements } from "@/lib/movements";
import { movementListQuerySchema } from "@/lib/validators";

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    const query = parseBody(movementListQuerySchema, queryObject(request.nextUrl));
    const result = await listMovements(query);
    return NextResponse.json(result);
  } catch (error) {
    return handleError(error);
  }
}
