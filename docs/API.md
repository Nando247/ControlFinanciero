# API de MyFinance

Base: `/api`. Todas las respuestas son JSON.
Las rutas protegidas requieren la cookie de sesión `myfinance_session` (HttpOnly).
Si no hay sesión válida responden `401` con `{ "error": { "code": "UNAUTHORIZED", "message": "..." } }`.

Formato de error general:

```json
{
  "error": {
    "code": "CODIGO",
    "message": "Mensaje legible",
    "details": []
  }
}
```

Los montos se envían como texto o número con hasta 2 decimales y se devuelven como texto con 2 decimales (por ejemplo `"125.50"`). Las fechas usan el formato `YYYY-MM-DD`.

## Autenticación

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/login` | Inicia sesión. Body: `{ email, password }`. Crea la cookie de sesión. |
| POST | `/api/auth/logout` | Cierra la sesión y borra la cookie. |
| GET | `/api/auth/me` | Devuelve el usuario de la sesión. |

No existe registro público de usuarios. El propietario se crea con `npm run db:seed`.

## Dashboard

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/dashboard` | Totales del mes actual: `incomeTotal`, `expenseTotal` y `balance`. |

## Reportes

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/reports` | Reporte financiero del período. |

Filtros: `from`, `to`, `accountId`, `categoryId`. Si no se envía período, usa el año actual.
Solo cuenta ingresos y gastos; las transferencias no se incluyen.

Respuesta:

- `period`: `{ from, to }` del reporte.
- `totals`: `incomeTotal`, `expenseTotal`, `balance` y `transactionCount`.
- `byCategory`: total, cantidad y porcentaje por categoría y tipo.
- `byAccount`: ingresos, gastos, balance y cantidad por cuenta.
- `monthly`: ingresos, gastos y balance por mes (`YYYY-MM`).
- `filters`: filtros aplicados y categorías disponibles.

## Ajustes

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/settings` | Devuelve el usuario y sus ajustes (`allowNegativeBalance`). |
| PATCH | `/api/settings` | Body: `{ allowNegativeBalance: boolean }`. |

## Cuentas

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/accounts` | Lista las cuentas con saldos y total disponible de cuentas activas. |
| POST | `/api/accounts` | Crea una cuenta. Body: `{ name, accountType, initialBalance?, active? }`. Máximo 4 cuentas. |
| GET | `/api/accounts/[id]` | Detalle de una cuenta con saldos. |
| PATCH | `/api/accounts/[id]` | Edita `name`, `accountType`, `initialBalance` o `active`. |
| DELETE | `/api/accounts/[id]` | Elimina una cuenta sin movimientos. |
| GET | `/api/accounts/[id]/movements` | Historial de movimientos de la cuenta (mismos filtros que `/api/movements`). |

Saldo de cada cuenta devuelto:

- `initialBalance`: saldo inicial.
- `incomeTotal`, `expenseTotal`: ingresos y gastos.
- `receivedTotal`, `sentTotal`: transferencias recibidas y enviadas.
- `currentBalance`: saldo inicial + ingresos - gastos + transferencias recibidas - transferencias enviadas.

## Categorías

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/categories?type=income\|expense` | Lista categorías. El filtro `type` es opcional. |
| POST | `/api/categories` | Body: `{ name, type }`. |
| PATCH | `/api/categories/[id]` | Edita `name` o `type`. No cambia el tipo si la categoría tiene movimientos. |
| DELETE | `/api/categories/[id]` | Elimina una categoría sin movimientos. |

## Ingresos y gastos (`transactions`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/transactions` | Lista movimientos. Filtros: `type`, `accountId`, `categoryId`, `from`, `to`, `search`, `minAmount`, `maxAmount`, `page`, `pageSize`. |
| POST | `/api/transactions` | Body: `{ accountId, categoryId, type: "income"\|"expense", amount, transactionDate, description? }`. |
| GET | `/api/transactions/[id]` | Detalle. |
| PATCH | `/api/transactions/[id]` | Edita campos del movimiento. Valida de nuevo los saldos. |
| DELETE | `/api/transactions/[id]` | Elimina el movimiento y revalida saldos. |

Reglas:

- La cuenta debe existir y estar activa al crear el movimiento.
- La categoría debe existir y su tipo debe coincidir con el tipo de movimiento.
- Un gasto solo se acepta si la cuenta tiene saldo suficiente, salvo que `allowNegativeBalance` esté activo.
- Editar o eliminar un movimiento no puede dejar ninguna cuenta afectada con saldo negativo, salvo que los saldos negativos estén permitidos.

## Transferencias (`transfers`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/transfers` | Lista transferencias. Filtros: `accountId`, `from`, `to`, `search`, `minAmount`, `maxAmount`, `page`, `pageSize`. |
| POST | `/api/transfers` | Body: `{ originAccountId, destinationAccountId, amount, transferDate, description? }`. |
| GET | `/api/transfers/[id]` | Detalle. |
| PATCH | `/api/transfers/[id]` | Edita la transferencia y revalida saldos. |
| DELETE | `/api/transfers/[id]` | Elimina la transferencia y revalida saldos. |

Reglas:

- Origen y destino deben ser cuentas diferentes y estar activas.
- El origen debe tener saldo suficiente, salvo que los saldos negativos estén permitidos.
- La creación, edición y eliminación usan una transacción de base de datos (atómica).
- Las transferencias no cuentan como ingresos ni gastos.

## Historial general (`movements`)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/movements` | Une ingresos, gastos y transferencias ordenados por fecha descendente. |

Filtros: `type` (`income`, `expense`, `transfer`), `accountId`, `categoryId`, `from`, `to`, `search`, `minAmount`, `maxAmount`, `page`, `pageSize`.

Cada movimiento devuelve:

- Ingreso o gasto: `kind: "transaction"`, `type`, `amount`, `signedAmount` (`+` o `-`), `account`, `category`, `date`, `description`, `status: "confirmed"`.
- Transferencia: `kind: "transfer"`, `type: "transfer"`, `amount`, `originAccount`, `destinationAccount`, `date`, `description`, `status: "confirmed"`.

## Códigos de error frecuentes

| HTTP | Código | Motivo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Datos inválidos. |
| 400 | `INVALID_JSON`, `INVALID_ID` | JSON o identificador inválido. |
| 401 | `UNAUTHORIZED`, `INVALID_CREDENTIALS` | Sin sesión o credenciales incorrectas. |
| 404 | `ACCOUNT_NOT_FOUND`, `CATEGORY_NOT_FOUND`, `TRANSACTION_NOT_FOUND`, `TRANSFER_NOT_FOUND` | Registro inexistente. |
| 409 | `MAX_ACCOUNTS`, `DUPLICATE`, `CATEGORY_IN_USE`, `ACCOUNT_IN_USE` | Conflicto con las reglas. |
| 422 | `INSUFFICIENT_FUNDS`, `ACCOUNT_INACTIVE`, `CATEGORY_TYPE_MISMATCH`, `SAME_ACCOUNT` | Regla de negocio incumplida. |
| 500 | `INTERNAL_ERROR` | Error interno. |
