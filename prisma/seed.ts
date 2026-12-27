import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { hash } from "bcryptjs";
import { PrismaClient } from "../generated/prisma/client";

const DEFAULT_CATEGORIES = [
  { name: "Trabajo", type: "income" as const },
  { name: "Barbería", type: "income" as const },
  { name: "Ventas", type: "income" as const },
  { name: "Servicios", type: "income" as const },
  { name: "Transferencias recibidas de terceros", type: "income" as const },
  { name: "Otros ingresos", type: "income" as const },
  { name: "Alimentación", type: "expense" as const },
  { name: "Transporte", type: "expense" as const },
  { name: "Vivienda", type: "expense" as const },
  { name: "Servicios básicos", type: "expense" as const },
  { name: "Educación", type: "expense" as const },
  { name: "Salud", type: "expense" as const },
  { name: "Entretenimiento", type: "expense" as const },
  { name: "Compras personales", type: "expense" as const },
  { name: "Barbería", type: "expense" as const },
  { name: "Otros gastos", type: "expense" as const },
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("Falta la variable de entorno DATABASE_URL.");
  }

  const name = process.env.OWNER_NAME?.trim() || "Propietario";
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;

  if (!email || !password) {
    throw new Error("Define OWNER_EMAIL y OWNER_PASSWORD en el archivo .env.");
  }
  if (password.length < 8) {
    throw new Error("OWNER_PASSWORD debe tener al menos 8 caracteres.");
  }

  const prisma = new PrismaClient({ adapter: new PrismaMariaDb(url) });

  try {
    const passwordHash = await hash(password, 12);
    const user = await prisma.user.upsert({
      where: { email },
      update: { name, passwordHash },
      create: { name, email, passwordHash },
      select: { id: true, name: true, email: true },
    });

    for (const category of DEFAULT_CATEGORIES) {
      await prisma.category.upsert({
        where: { name_type: { name: category.name, type: category.type } },
        update: {},
        create: category,
      });
    }

    console.log(`Usuario propietario listo: ${user.email} (id ${user.id})`);
    console.log(`Categorías verificadas: ${DEFAULT_CATEGORIES.length}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
