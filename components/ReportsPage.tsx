"use client";

import { useEffect, useMemo, useState } from "react";
import {
  apiFetch,
  buildQuery,
  formatMoney,
  getErrorMessage,
  type Account,
  type Category,
} from "@/lib/client";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  inputClass,
  labelClass,
  PageHeader,
  Spinner,
} from "@/components/ui";

type ReportCategory = {
  id: number;
  name: string;
  type: "income" | "expense";
  total: string;
  count: number;
  share: number;
};

type ReportAccount = {
  id: number;
  name: string;
  incomeTotal: string;
  expenseTotal: string;
  balance: string;
  count: number;
};

type ReportMonth = {
  month: string;
  incomeTotal: string;
  expenseTotal: string;
  balance: string;
};

type ReportResponse = {
  period: { from: string; to: string };
  totals: {
    incomeTotal: string;
    expenseTotal: string;
    balance: string;
    transactionCount: number;
  };
  byCategory: ReportCategory[];
  byAccount: ReportAccount[];
  monthly: ReportMonth[];
  filters: {
    accountId: number | null;
    categoryId: number | null;
  };
};

type Filters = {
  from: string;
  to: string;
  accountId: string;
  categoryId: string;
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function localISO(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function yearRange(): { from: string; to: string } {
  const year = new Date().getFullYear();
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

function monthRange(): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { from: localISO(start), to: localISO(end) };
}

function lastTwelveMonthsRange(): { from: string; to: string } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return { from: localISO(start), to: localISO(end) };
}

const MONTH_NAMES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

function monthLabel(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1] ?? month} ${String(year).slice(2)}`;
}

function csvEscape(value: string | number): string {
  const text = String(value ?? "");
  if (/[",\n;]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildCsv(report: ReportResponse, accountName: string, categoryName: string): string {
  const lines: string[] = [];
  const row = (...cells: Array<string | number>) => lines.push(cells.map(csvEscape).join(";"));

  row("Reporte financiero MyFinance");
  row("Desde", report.period.from, "Hasta", report.period.to);
  row("Cuenta", accountName || "Todas");
  row("Categoría", categoryName || "Todas");
  row("");
  row("Resumen");
  row("Concepto", "Monto");
  row("Ingresos", report.totals.incomeTotal);
  row("Gastos", report.totals.expenseTotal);
  row("Balance", report.totals.balance);
  row("Movimientos", report.totals.transactionCount);
  row("");
  row("Por categoría");
  row("Tipo", "Categoría", "Monto", "Movimientos", "Porcentaje");
  for (const item of report.byCategory) {
    row(item.type === "income" ? "Ingreso" : "Gasto", item.name, item.total, item.count, `${item.share}%`);
  }
  row("");
  row("Por cuenta");
  row("Cuenta", "Ingresos", "Gastos", "Balance", "Movimientos");
  for (const item of report.byAccount) {
    row(item.name, item.incomeTotal, item.expenseTotal, item.balance, item.count);
  }
  row("");
  row("Por mes");
  row("Mes", "Ingresos", "Gastos", "Balance");
  for (const item of report.monthly) {
    row(item.month, item.incomeTotal, item.expenseTotal, item.balance);
  }
  return lines.join("\r\n");
}

export default function ReportsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filters, setFilters] = useState<Filters>(() => ({
    ...yearRange(),
    accountId: "",
    categoryId: "",
  }));
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [baseError, setBaseError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ accounts: Account[] }>("/api/accounts"),
      apiFetch<{ categories: Category[] }>("/api/categories"),
    ])
      .then(([accountsData, categoriesData]) => {
        if (!active) return;
        setAccounts(accountsData.accounts);
        setCategories(categoriesData.categories);
      })
      .catch((err) => {
        if (active) setBaseError(getErrorMessage(err));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<ReportResponse>(`/api/reports${buildQuery(filters)}`)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters]);

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setLoading(true);
    setError(null);
    setFilters((previous) => ({ ...previous, [key]: value }));
  }

  function applyPreset(range: { from: string; to: string }) {
    setLoading(true);
    setError(null);
    setFilters((previous) => ({ ...previous, ...range }));
  }

  const maxMonth = useMemo(() => {
    if (!report) return 0;
    let max = 0;
    for (const item of report.monthly) {
      max = Math.max(max, Number(item.incomeTotal), Number(item.expenseTotal));
    }
    return max;
  }, [report]);

  const accountName = accounts.find((a) => String(a.id) === filters.accountId)?.name ?? "";
  const categoryName =
    categories.find((c) => String(c.id) === filters.categoryId)?.name ?? "";

  function handleExportCsv() {
    if (!report) return;
    const csv = buildCsv(report, accountName, categoryName);
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `reporte_${report.period.from}_${report.period.to}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  function handlePrint() {
    window.print();
  }

  const incomeCategories = report?.byCategory.filter((item) => item.type === "income") ?? [];
  const expenseCategories = report?.byCategory.filter((item) => item.type === "expense") ?? [];

  return (
    <>
      <PageHeader
        title="Reportes"
        description="Estadísticas de tus finanzas por período, cuenta y categoría."
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="secondary" onClick={handleExportCsv} disabled={!report || loading}>
              Exportar Excel (CSV)
            </Button>
            <Button variant="secondary" onClick={handlePrint} disabled={!report || loading}>
              Exportar PDF
            </Button>
          </div>
        }
      />

      {baseError ? (
        <div className="mb-4">
          <Alert tone="error">{baseError}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <Card className="mb-4 print:hidden">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="report-from" className={labelClass}>
              Desde
            </label>
            <input
              id="report-from"
              type="date"
              className={inputClass}
              value={filters.from}
              onChange={(event) => updateFilter("from", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="report-to" className={labelClass}>
              Hasta
            </label>
            <input
              id="report-to"
              type="date"
              className={inputClass}
              value={filters.to}
              onChange={(event) => updateFilter("to", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="report-account" className={labelClass}>
              Cuenta
            </label>
            <select
              id="report-account"
              className={inputClass}
              value={filters.accountId}
              onChange={(event) => updateFilter("accountId", event.target.value)}
            >
              <option value="">Todas</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="report-category" className={labelClass}>
              Categoría
            </label>
            <select
              id="report-category"
              className={inputClass}
              value={filters.categoryId}
              onChange={(event) => updateFilter("categoryId", event.target.value)}
            >
              <option value="">Todas</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name} ({category.type === "income" ? "ingreso" : "gasto"})
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={() => applyPreset(monthRange())}>
            Este mes
          </Button>
          <Button variant="ghost" size="sm" onClick={() => applyPreset(lastTwelveMonthsRange())}>
            Últimos 12 meses
          </Button>
          <Button variant="ghost" size="sm" onClick={() => applyPreset(yearRange())}>
            Este año
          </Button>
        </div>
      </Card>

      {loading ? (
        <Spinner label="Cargando reporte..." />
      ) : report ? (
        <>
          <div className="mb-2 text-sm text-slate-500">
            Período: {report.period.from} a {report.period.to}
            {accountName ? ` · Cuenta: ${accountName}` : ""}
            {categoryName ? ` · Categoría: ${categoryName}` : ""}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <p className="text-sm font-medium text-slate-500">Ingresos</p>
              <p className="mt-2 text-2xl font-bold text-emerald-600">
                {formatMoney(report.totals.incomeTotal)}
              </p>
            </Card>
            <Card>
              <p className="text-sm font-medium text-slate-500">Gastos</p>
              <p className="mt-2 text-2xl font-bold text-red-600">
                {formatMoney(report.totals.expenseTotal)}
              </p>
            </Card>
            <Card>
              <p className="text-sm font-medium text-slate-500">Balance</p>
              <p
                className={
                  Number(report.totals.balance) >= 0
                    ? "mt-2 text-2xl font-bold text-slate-900"
                    : "mt-2 text-2xl font-bold text-red-600"
                }
              >
                {formatMoney(report.totals.balance)}
              </p>
            </Card>
            <Card>
              <p className="text-sm font-medium text-slate-500">Movimientos</p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {report.totals.transactionCount}
              </p>
            </Card>
          </div>

          <Card className="mt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">Ingresos y gastos por mes</h2>
              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Ingresos
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Gastos
                </span>
              </div>
            </div>
            {maxMonth === 0 ? (
              <EmptyState
                title="Sin datos en el período"
                description="Registra ingresos o gastos para ver el gráfico."
              />
            ) : (
              <div className="overflow-x-auto">
                <div className="flex min-w-[520px] items-end gap-2 border-b border-slate-200 pb-2">
                  {report.monthly.map((item) => {
                    const incomeHeight = Math.round((Number(item.incomeTotal) / maxMonth) * 140);
                    const expenseHeight = Math.round((Number(item.expenseTotal) / maxMonth) * 140);
                    return (
                      <div key={item.month} className="flex min-w-[36px] flex-1 flex-col items-center gap-1">
                        <div className="flex h-40 w-full items-end justify-center gap-0.5">
                          <div
                            className="w-1/2 max-w-4 rounded-t bg-emerald-500"
                            style={{ height: `${Math.max(incomeHeight, Number(item.incomeTotal) > 0 ? 2 : 0)}px` }}
                            title={`Ingresos ${monthLabel(item.month)}: ${formatMoney(item.incomeTotal)}`}
                          />
                          <div
                            className="w-1/2 max-w-4 rounded-t bg-red-500"
                            style={{ height: `${Math.max(expenseHeight, Number(item.expenseTotal) > 0 ? 2 : 0)}px` }}
                            title={`Gastos ${monthLabel(item.month)}: ${formatMoney(item.expenseTotal)}`}
                          />
                        </div>
                        <span className="text-[11px] text-slate-500">{monthLabel(item.month)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 text-base font-semibold text-slate-900">Ingresos por categoría</h2>
              {incomeCategories.length === 0 ? (
                <EmptyState title="Sin ingresos" description="No hay ingresos en el período." />
              ) : (
                <ul className="space-y-3">
                  {incomeCategories.map((item) => (
                    <li key={`income-${item.id}`}>
                      <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-slate-700">{item.name}</span>
                        <span className="shrink-0 font-semibold text-emerald-600">
                          {formatMoney(item.total)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.max(item.share, 1)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.count} movimiento{item.count === 1 ? "" : "s"} · {item.share}%
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <h2 className="mb-3 text-base font-semibold text-slate-900">Gastos por categoría</h2>
              {expenseCategories.length === 0 ? (
                <EmptyState title="Sin gastos" description="No hay gastos en el período." />
              ) : (
                <ul className="space-y-3">
                  {expenseCategories.map((item) => (
                    <li key={`expense-${item.id}`}>
                      <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-slate-700">{item.name}</span>
                        <span className="shrink-0 font-semibold text-red-600">
                          {formatMoney(item.total)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-red-500"
                          style={{ width: `${Math.max(item.share, 1)}%` }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {item.count} movimiento{item.count === 1 ? "" : "s"} · {item.share}%
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="mt-6 p-0">
            <div className="px-5 py-4">
              <h2 className="text-base font-semibold text-slate-900">Resumen por cuenta</h2>
            </div>
            {report.byAccount.length === 0 ? (
              <div className="p-5">
                <EmptyState title="Sin cuentas" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="border-y border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Cuenta</th>
                      <th className="px-4 py-3 text-right font-medium">Ingresos</th>
                      <th className="px-4 py-3 text-right font-medium">Gastos</th>
                      <th className="px-4 py-3 text-right font-medium">Balance</th>
                      <th className="px-4 py-3 text-right font-medium">Movimientos</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.byAccount.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium text-slate-700">{item.name}</td>
                        <td className="px-4 py-3 text-right text-emerald-600">
                          {formatMoney(item.incomeTotal)}
                        </td>
                        <td className="px-4 py-3 text-right text-red-600">
                          {formatMoney(item.expenseTotal)}
                        </td>
                        <td
                          className={
                            Number(item.balance) < 0
                              ? "px-4 py-3 text-right font-semibold text-red-600"
                              : "px-4 py-3 text-right font-semibold text-slate-900"
                          }
                        >
                          {formatMoney(item.balance)}
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">
                          <Badge tone="slate">{item.count}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </>
  );
}
