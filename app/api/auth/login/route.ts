import { NextResponse } from "next/server";
import { compare } from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession } from "@/lib/session";
import { AppError, handleError, parseBody, readJson } from "@/lib/http";
import { loginSchema } from "@/lib/validators";

export async function POST(request: Request) {
  try {
    const body = parseBody(loginSchema, await readJson(request));
    const user = await prisma.user.findUnique({ where: { email: body.email } });

    if (!user || !(await compare(body.password, user.passwordHash))) {
      throw new AppError(401, "Correo o contraseña incorrectos.", "INVALID_CREDENTIALS");
    }

    await createSession(user.id);

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        allowNegativeBalance: user.allowNegativeBalance,
      },
    });
  } catch (error) {
    return handleError(error);
  }
}
