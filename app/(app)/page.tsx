"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  apiFetch,
  formatDate,
  formatMoney,
  formatSignedMoney,
  toNumber,
  type Account,
  type Movement,
} from "@/lib/client";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Spinner,
} from "@/components/ui";

type AccountsResponse = {
  accounts: Account[];
  totalBalance: string;
};

type MovementsResponse = {
  movements: Movement[];
};

type DashboardMonthResponse = {
  month: string;
  incomeTotal: string;
  expenseTotal: string;
  balance: string;
};

export default function DashboardPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [totalBalance, setTotalBalance] = useState("0.00");
  const [movements, setMovements] = useState<Movement[]>([]);
  const [monthly, setMonthly] = useState<DashboardMonthResponse>({
    month: "",
    incomeTotal: "0.00",
    expenseTotal: "0.00",
    balance: "0.00",
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<AccountsResponse>("/api/accounts"),
      apiFetch<MovementsResponse>("/api/movements?page=1&pageSize=8"),
      apiFetch<DashboardMonthResponse>("/api/dashboard"),
    ])
      .then(([accountsData, movementsData, monthlyData]) => {
        if (!active) return;
        setAccounts(accountsData.accounts);
        setTotalBalance(accountsData.totalBalance);
        setMovements(movementsData.movements);
        setMonthly(monthlyData);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "No se pudo cargar el dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const monthBalance = useMemo(() => toNumber(monthly.balance), [monthly.balance]);

  if (loading) return <Spinner label="Cargando dashboard..." />;

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Resumen de tus finanzas personales."
        actions={
          <>
            <Link
              href="/ingresos"
              className="inline-flex items-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-emerald-700"
            >
              + Ingreso
            </Link>
            <Link
              href="/gastos"
              className="inline-flex items-center rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
            >
              + Gasto
            </Link>
            <Link
              href="/transferencias"
              className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Transferir
            </Link>
          </>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-sm font-medium text-slate-500">Saldo total disponible</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">{formatMoney(totalBalance)}</p>
          <p className="mt-1 text-xs text-slate-500">Solo cuentas activas</p>
        </Card>
        <Card>
          <p className="text-sm font-medium text-slate-500">Ingresos del mes</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">
            {formatMoney(monthly.incomeTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Mes actual</p>
        </Card>
        <Card>
          <p className="text-sm font-medium text-slate-500">Gastos del mes</p>
          <p className="mt-2 text-2xl font-bold text-red-600">
            {formatMoney(monthly.expenseTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Mes actual</p>
        </Card>
        <Card>
          <p className="text-sm font-medium text-slate-500">Balance mensual</p>
          <p
            className={
              monthBalance >= 0
                ? "mt-2 text-2xl font-bold text-slate-900"
                : "mt-2 text-2xl font-bold text-red-600"
            }
          >
            {formatMoney(monthly.balance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Ingresos menos gastos del mes</p>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Mis cuentas</h2>
            <Link href="/cuentas" className="text-sm font-medium text-emerald-700 hover:underline">
              Ver todas
            </Link>
          </div>
          {accounts.length === 0 ? (
            <Card>
              <EmptyState
                title="Todavía no tienes cuentas"
                description="Crea tu primera cuenta financiera en Mis cuentas."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {accounts.map((account) => (
                <Card key={account.id} className="flex items-center justify-between gap-4 py-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">{account.name}</p>
                      {!account.active ? <Badge tone="slate">Inactiva</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{account.accountType}</p>
                  </div>
                  <p
                    className={
                      toNumber(account.currentBalance) < 0
                        ? "shrink-0 text-base font-bold text-red-600"
                        : "shrink-0 text-base font-bold text-slate-900"
                    }
                  >
                    {formatMoney(account.currentBalance)}
                  </p>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Movimientos recientes</h2>
            <Link href="/movimientos" className="text-sm font-medium text-emerald-700 hover:underline">
              Ver historial
            </Link>
          </div>
          <Card className="p-0">
            {movements.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="Sin movimientos"
                  description="Registra un ingreso o un gasto para verlo aquí."
                />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {movements.map((movement) => {
                  const isTransfer = movement.kind === "transfer";
                  const signedValue = Number(movement.signedAmount ?? movement.amount);
                  const title = isTransfer
                    ? "Transferencia"
                    : movement.category?.name ?? "Movimiento";
                  const detail = isTransfer
                    ? `${movement.originAccount?.name ?? ""} → ${movement.destinationAccount?.name ?? ""}`
                    : movement.account?.name ?? "";
                  return (
                    <li key={`${movement.kind}-${movement.id}`} className="flex items-center gap-3 px-4 py-3">
                      <span
                        className={
                          isTransfer
                            ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-700"
                            : movement.type === "income"
                              ? "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-700"
                              : "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-sm font-bold text-red-700"
                        }
                      >
                        {isTransfer ? "⇄" : movement.type === "income" ? "+" : "−"}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900">{title}</p>
                        <p className="truncate text-xs text-slate-500">
                          {formatDate(movement.date)}
                          {detail ? ` · ${detail}` : ""}
                        </p>
                      </div>
                      <p
                        className={
                          isTransfer
                            ? "shrink-0 text-sm font-semibold text-sky-700"
                            : signedValue >= 0
                              ? "shrink-0 text-sm font-semibold text-emerald-600"
                              : "shrink-0 text-sm font-semibold text-red-600"
                        }
                      >
                        {isTransfer
                          ? formatMoney(movement.amount)
                          : formatSignedMoney(movement.signedAmount, movement.amount)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </section>
      </div>
    </>
  );
}
