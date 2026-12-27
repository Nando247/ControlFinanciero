# Arquitectura — MyFinance (Etapas 1 y 2)

## Etapa 1: Diseño y planificación

- **Estructura del proyecto:** App Router de Next.js 16 con TypeScript y Tailwind CSS 4.
- **Backend:** Route Handlers en `app/api/*`. Toda la lógica de negocio vive en `lib/`.
- **Base de datos:** MySQL con InnoDB. El SQL de creación está en `database/myfinance_db.sql` y el modelo ORM en `prisma/schema.prisma`.
- **Autenticación:** un único usuario propietario con correo y contraseña. La contraseña se guarda con hash bcrypt. La sesión es una cookie HttpOnly firmada con JWT (HS256, `jose`) que dura 7 días.
- **Interfaz:** se construye en la Etapa 3. El menú y las pantallas siguen la especificación.

### Relaciones de la base de datos

- `transactions.account_id` → `accounts.id`.
- `transactions.category_id` → `categories.id`.
- `transfers.origin_account_id` → `accounts.id`.
- `transfers.destination_account_id` → `accounts.id`.
- `categories` tiene una clave única por `(name, type)` para permitir "Barbería" en ingresos y en gastos.
- `users.allow_negative_balance` guarda el ajuste para permitir saldos negativos.

### Cálculo de saldos

Los saldos no se guardan como un campo mutable. Se calculan a partir del historial:

```
saldo actual = saldo inicial + ingresos - gastos + transferencias recibidas - transferencias enviadas
```

Esto permite reconstruir siempre los saldos desde los movimientos. La vista SQL `v_account_balances` hace el mismo cálculo para consultas directas.

## Etapa 2: Backend

### Carpetas

| Ruta | Contenido |
|---|---|
| `app/api/auth/*` | Login, logout y usuario actual. |
| `app/api/accounts/*` | CRUD de cuentas, saldos e historial por cuenta. |
| `app/api/categories/*` | CRUD de categorías. |
| `app/api/transactions/*` | CRUD de ingresos y gastos. |
| `app/api/transfers/*` | CRUD de transferencias. |
| `app/api/movements` | Historial general combinado. |
| `app/api/settings` | Ajuste de saldos negativos. |
| `lib/balances.ts` | Cálculo de saldos y validación de saldo suficiente. |
| `lib/validators.ts` | Validación de datos con Zod. |
| `lib/auth.ts` y `lib/session.ts` | Sesión y protección de rutas. |
| `lib/http.ts` | Respuestas de error y lectura de datos. |
| `prisma/seed.ts` | Crea el usuario propietario y las categorías iniciales. |
| `proxy.ts` | Redirige a `/login` las páginas privadas sin sesión. |

### Reglas de negocio aplicadas

1. Cada ingreso y gasto tiene cuenta y categoría obligatorias.
2. El tipo de la categoría debe coincidir con el tipo de movimiento.
3. Los gastos y las transferencias salientes validan saldo suficiente.
4. Las transferencias no se registran como ingreso ni gasto.
5. Origen y destino de una transferencia deben ser distintos y estar activos.
6. Crear, editar o eliminar movimientos revalida que ninguna cuenta quede negativa, salvo que el ajuste lo permita.
7. Las operaciones que tocan varias cuentas se ejecutan en una transacción de base de datos.
8. Las categorías y cuentas con movimientos no se pueden eliminar.
9. Máximo 4 cuentas.
10. No hay registro público de usuarios.

### Seguridad

- Todas las rutas de datos verifican la sesión y que el usuario exista en la base de datos.
- La cookie es HttpOnly, SameSite=Lax y Secure en producción.
- Las credenciales y el secreto de sesión están en variables de entorno (`.env`, ignorado por Git).
- Las consultas usan Prisma, que parametriza los valores.
- Los mensajes de error no exponen detalles internos.
