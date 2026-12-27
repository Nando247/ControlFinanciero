export type User = {
  id: number;
  name: string;
  email: string;
  allowNegativeBalance: boolean;
  createdAt?: string;
};

export type Account = {
  id: number;
  name: string;
  accountType: string;
  initialBalance: string;
  active: boolean;
  createdAt?: string;
  incomeTotal: string;
  expenseTotal: string;
  receivedTotal: string;
  sentTotal: string;
  currentBalance: string;
};

export type Category = {
  id: number;
  name: string;
  type: "income" | "expense";
  createdAt?: string;
};

export type Transaction = {
  id: number;
  type: "income" | "expense";
  amount: string;
  transactionDate: string;
  description: string | null;
  accountId: number;
  categoryId: number;
  account: { id: number; name: string };
  category: { id: number; name: string; type: "income" | "expense" };
  createdAt?: string;
  updatedAt?: string;
};

export type Transfer = {
  id: number;
  amount: string;
  transferDate: string;
  description: string | null;
  originAccountId: number;
  destinationAccountId: number;
  originAccount: { id: number; name: string };
  destinationAccount: { id: number; name: string };
  createdAt?: string;
};

export type Movement = {
  id: number;
  kind: "transaction" | "transfer";
  type: "income" | "expense" | "transfer";
  date: string;
  description: string | null;
  amount: string;
  signedAmount: string | null;
  status: string;
  accountId?: number;
  categoryId?: number;
  account?: { id: number; name: string };
  category?: { id: number; name: string } | null;
  originAccountId?: number;
  destinationAccountId?: number;
  originAccount?: { id: number; name: string };
  destinationAccount?: { id: number; name: string };
};

export type PageInfo = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

type ApiErrorBody = {
  error?: { code?: string; message?: string };
};

export async function apiFetch<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    credentials: "same-origin",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const body = data as ApiErrorBody | null;
    const message = body?.error?.message ?? "No se pudo completar la solicitud.";
    const code = body?.error?.code ?? "ERROR";

    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !input.startsWith("/api/auth/") &&
      window.location.pathname !== "/login"
    ) {
      window.location.replace(new URL("/login", window.location.href).toString());
    }

    throw new ApiError(message, code, response.status);
  }

  return data as T;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return "No se pudo completar la operación.";
}

const moneyFormatter = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  currencyDisplay: "narrowSymbol",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(value: string | number | null | undefined): string {
  const amount = typeof value === "number" ? value : Number(value ?? 0);
  return moneyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

export function formatSignedMoney(signedAmount: string | null, amount: string): string {
  if (signedAmount === null) return formatMoney(amount);
  const value = Number(signedAmount);
  const absolute = formatMoney(Math.abs(value));
  return value >= 0 ? `+${absolute}` : `-${absolute}`;
}

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function formatDate(value: string): string {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return value;
  return dateFormatter.format(parsed);
}

export function todayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function buildQuery(
  params: Record<string, string | number | undefined | null>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

export function toNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
