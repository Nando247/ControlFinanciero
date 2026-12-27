# MyFinance – Control Financiero Personal

Aplicación web personal para registrar ingresos, gastos y transferencias entre cuatro cuentas financieras. Hecha con Next.js 16, TypeScript, Tailwind CSS 4, Prisma 7 y MySQL.

Las etapas 1 a 4 ya están implementadas: base de datos, backend, interfaz, reportes, gráficos y exportaciones.

## Requisitos

- Node.js 20.19 o superior (probado con Node 24).
- Un servidor MySQL 8 o compatible.

## Configuración

1. Instala dependencias:

```bash
npm install
```

2. Crea la base de datos con el SQL del proyecto:

```bash
mysql -u root -p < database/myfinance_db.sql
```

3. Copia `.env.example` a `.env` y ajusta:

```
DATABASE_URL="mysql://usuario:clave@host:3306/myfinance_db"
SESSION_SECRET="secreto-largo-de-32-o-mas-caracteres"
OWNER_NAME="Tu nombre"
OWNER_EMAIL="tu-correo@example.com"
OWNER_PASSWORD="tu-clave-de-al-menos-8-caracteres"
```

Si prefieres que Prisma cree las tablas, usa `npm run db:push` en lugar del SQL.

4. Crea el usuario propietario y las categorías iniciales:

```bash
npm run db:seed
```

El seed se puede ejecutar de nuevo: actualiza la clave del propietario y no duplica categorías.

5. Inicia la aplicación:

```bash
npm run dev
```

Abre `http://localhost:3000`.

## Scripts

| Script | Uso |
|---|---|
| `npm run dev` | Servidor de desarrollo. |
| `npm run build` | Genera el cliente Prisma y compila. |
| `npm run start` | Servidor de producción. |
| `npm run lint` | ESLint. |
| `npm run db:generate` | Regenera el cliente Prisma. |
| `npm run db:push` | Sincroniza el esquema Prisma con MySQL. |
| `npm run db:migrate` | Crea una migración de Prisma. |
| `npm run db:seed` | Crea el propietario y las categorías iniciales. |
| `npm run db:studio` | Abre Prisma Studio. |

## Documentación

- [API](docs/API.md): rutas, cuerpos, filtros y errores.
- [Arquitectura](docs/ARQUITECTURA.md): diseño, reglas de negocio y seguridad.
- [SQL de la base de datos](database/myfinance_db.sql).

## Estado

- [x] Etapa 1: diseño, esquema de base de datos y relaciones.
- [x] Etapa 2: backend (autenticación, CRUD, reglas de negocio y cálculo de saldos).
- [x] Etapa 3: frontend (dashboard, formularios, cuentas, movimientos, filtros).
- [x] Etapa 4: reportes por período, cuenta y categoría, gráficos y exportaciones a Excel (CSV) y PDF (imprimir).
- [ ] Etapa 5: pruebas y despliegue.
