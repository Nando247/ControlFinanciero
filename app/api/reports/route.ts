import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleError, parseBody, queryObject } from "@/lib/http";
import { buildReport } from "@/lib/reports";
import { reportQuerySchema } from "@/lib/validators";

export async function GET(request: NextRequest) {
  try {
    await requireUser();
    const query = parseBody(reportQuerySchema, queryObject(request.nextUrl));
    const report = await buildReport(query);
    return NextResponse.json(report);
  } catch (error) {
    return handleError(error);
  }
}
