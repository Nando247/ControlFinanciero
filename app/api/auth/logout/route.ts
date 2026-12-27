import { NextResponse } from "next/server";
import { deleteSession } from "@/lib/session";
import { handleError } from "@/lib/http";

export async function POST() {
  try {
    await deleteSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleError(error);
  }
}
