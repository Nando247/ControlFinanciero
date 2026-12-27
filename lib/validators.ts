import { z } from "zod";

const MONEY_REGEX = /^-?\d{1,10}(\.\d{1,2})?$/;
const NON_NEGATIVE_MONEY_REGEX = /^\d{1,10}(\.\d{1,2})?$/;
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidDateOnly(value: string): boolean {
  if (!DATE_ONLY_REGEX.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function toUtcDate(dateOnly: string): Date {
  return new Date(`${dateOnly}T00:00:00.000Z`);
}

export function normalizeDescription(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseMoneyInput(value: string | number): string | null {
  const raw = typeof value === "number" ? String(value) : value.trim();
  if (!MONEY_REGEX.test(raw)) return null;
  return raw;
}

export const positiveAmountSchema = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    const raw = parseMoneyInput(value);
    if (raw === null) {
      ctx.addIssue({
        code: "custom",
        message: "Monto inválido. Usa un número con hasta 2 decimales.",
      });
      return z.NEVER;
    }
    if (Number(raw) <= 0) {
      ctx.addIssue({
        code: "custom",
        message: "El monto debe ser mayor que 0.",
      });
      return z.NEVER;
    }
    return raw;
  });

export const balanceAmountSchema = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    const raw = parseMoneyInput(value);
    if (raw === null) {
      ctx.addIssue({
        code: "custom",
        message: "Saldo inválido. Usa un número con hasta 2 decimales.",
      });
      return z.NEVER;
    }
    return raw;
  });

const dateOnlySchema = z
  .string()
  .trim()
  .regex(DATE_ONLY_REGEX, "Fecha inválida. Usa el formato YYYY-MM-DD.")
  .refine(isValidDateOnly, "La fecha indicada no existe.");

const descriptionSchema = z.string().max(255, "La descripción no puede superar 255 caracteres.").nullable().optional();

const queryAmountSchema = z
  .string()
  .regex(NON_NEGATIVE_MONEY_REGEX, "Monto inválido. Usa un número con hasta 2 decimales.")
  .optional();

const paginationFields = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

function hasValidDateRange(query: { from?: string; to?: string }): boolean {
  if (!query.from || !query.to) return true;
  return query.from <= query.to;
}

// ----------------------- Autenticación y ajustes -----------------------

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => EMAIL_REGEX.test(value), "Correo electrónico inválido."),
  password: z.string().min(1, "La contraseña es obligatoria."),
});

export const settingsUpdateSchema = z
  .object({
    allowNegativeBalance: z.boolean(),
  })
  .strict();

// ----------------------- Cuentas -----------------------

export const accountCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre de la cuenta es obligatorio.")
    .max(100, "El nombre no puede superar 100 caracteres."),
  accountType: z
    .string()
    .trim()
    .min(1, "El tipo de cuenta es obligatorio.")
    .max(50, "El tipo de cuenta no puede superar 50 caracteres."),
  initialBalance: balanceAmountSchema.optional(),
  active: z.boolean().optional(),
});

export const accountUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre de la cuenta es obligatorio.")
      .max(100, "El nombre no puede superar 100 caracteres."),
    accountType: z
      .string()
      .trim()
      .min(1, "El tipo de cuenta es obligatorio.")
      .max(50, "El tipo de cuenta no puede superar 50 caracteres."),
    initialBalance: balanceAmountSchema,
    active: z.boolean(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debes enviar al menos un campo para actualizar.",
  });

// ----------------------- Categorías -----------------------

const categoryTypeSchema = z.enum(["income", "expense"], {
  message: "El tipo debe ser 'income' o 'expense'.",
});

export const categoryCreateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre de la categoría es obligatorio.")
    .max(100, "El nombre no puede superar 100 caracteres."),
  type: categoryTypeSchema,
});

export const categoryUpdateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "El nombre de la categoría es obligatorio.")
      .max(100, "El nombre no puede superar 100 caracteres."),
    type: categoryTypeSchema,
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debes enviar al menos un campo para actualizar.",
  });

// ----------------------- Transacciones -----------------------

export const transactionCreateSchema = z.object({
  accountId: z.coerce.number().int().positive("La cuenta es obligatoria."),
  categoryId: z.coerce.number().int().positive("La categoría es obligatoria."),
  type: z.enum(["income", "expense"], {
    message: "El tipo debe ser 'income' o 'expense'.",
  }),
  amount: positiveAmountSchema,
  transactionDate: dateOnlySchema,
  description: descriptionSchema,
});

export const transactionUpdateSchema = z
  .object({
    accountId: z.coerce.number().int().positive("La cuenta es obligatoria."),
    categoryId: z.coerce.number().int().positive("La categoría es obligatoria."),
    type: z.enum(["income", "expense"], {
      message: "El tipo debe ser 'income' o 'expense'.",
    }),
    amount: positiveAmountSchema,
    transactionDate: dateOnlySchema,
    description: descriptionSchema,
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debes enviar al menos un campo para actualizar.",
  });

export const transactionListQuerySchema = z
  .object({
    type: z.enum(["income", "expense"]).optional(),
    accountId: z.coerce.number().int().positive().optional(),
    categoryId: z.coerce.number().int().positive().optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    search: z.string().trim().max(255).optional(),
    minAmount: queryAmountSchema,
    maxAmount: queryAmountSchema,
    ...paginationFields,
  })
  .refine(hasValidDateRange, {
    message: "La fecha inicial no puede ser posterior a la fecha final.",
    path: ["from"],
  });

// ----------------------- Transferencias -----------------------

export const transferCreateSchema = z
  .object({
    originAccountId: z.coerce.number().int().positive("La cuenta de origen es obligatoria."),
    destinationAccountId: z
      .coerce.number()
      .int()
      .positive("La cuenta de destino es obligatoria."),
    amount: positiveAmountSchema,
    transferDate: dateOnlySchema,
    description: descriptionSchema,
  })
  .refine((data) => data.originAccountId !== data.destinationAccountId, {
    message: "La cuenta de origen y destino deben ser diferentes.",
    path: ["destinationAccountId"],
  });

export const transferUpdateSchema = z
  .object({
    originAccountId: z.coerce.number().int().positive("La cuenta de origen es obligatoria."),
    destinationAccountId: z
      .coerce.number()
      .int()
      .positive("La cuenta de destino es obligatoria."),
    amount: positiveAmountSchema,
    transferDate: dateOnlySchema,
    description: descriptionSchema,
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debes enviar al menos un campo para actualizar.",
  })
  .refine(
    (data) =>
      data.originAccountId === undefined ||
      data.destinationAccountId === undefined ||
      data.originAccountId !== data.destinationAccountId,
    {
      message: "La cuenta de origen y destino deben ser diferentes.",
      path: ["destinationAccountId"],
    },
  );

export const transferListQuerySchema = z
  .object({
    accountId: z.coerce.number().int().positive().optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    search: z.string().trim().max(255).optional(),
    minAmount: queryAmountSchema,
    maxAmount: queryAmountSchema,
    ...paginationFields,
  })
  .refine(hasValidDateRange, {
    message: "La fecha inicial no puede ser posterior a la fecha final.",
    path: ["from"],
  });

// ----------------------- Historial general -----------------------

export const movementListQuerySchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]).optional(),
    accountId: z.coerce.number().int().positive().optional(),
    categoryId: z.coerce.number().int().positive().optional(),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    search: z.string().trim().max(255).optional(),
    minAmount: queryAmountSchema,
    maxAmount: queryAmountSchema,
    ...paginationFields,
  })
  .refine(hasValidDateRange, {
    message: "La fecha inicial no puede ser posterior a la fecha final.",
    path: ["from"],
  });

// ----------------------- Reportes -----------------------

export const reportQuerySchema = z
  .object({
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
    accountId: z.coerce.number().int().positive().optional(),
    categoryId: z.coerce.number().int().positive().optional(),
  })
  .refine(hasValidDateRange, {
    message: "La fecha inicial no puede ser posterior a la fecha final.",
    path: ["from"],
  });

export type ReportQuery = z.infer<typeof reportQuerySchema>;
export type TransactionListQuery = z.infer<typeof transactionListQuerySchema>;
export type TransferListQuery = z.infer<typeof transferListQuerySchema>;
export type MovementListQuery = z.infer<typeof movementListQuerySchema>;
