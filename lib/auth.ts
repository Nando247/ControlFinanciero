import { prisma } from "./prisma";
import { getSession } from "./session";
import { AppError } from "./http";

export type SessionUser = {
  id: number;
  name: string;
  email: string;
  allowNegativeBalance: boolean;
  createdAt: Date;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await getSession();
  if (!session) return null;

  return prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      allowNegativeBalance: true,
      createdAt: true,
    },
  });
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AppError(401, "Debes iniciar sesión para continuar.", "UNAUTHORIZED");
  }
  return user;
}
