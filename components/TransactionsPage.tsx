"use client";

import { useEffect, useState } from "react";
import {
  apiFetch,
  buildQuery,
  formatDate,
  formatMoney,
  getErrorMessage,
  type Account,
  type Category,
  type PageInfo,
  type Transaction,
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
  Pagination,
  Spinner,
} from "@/components/ui";
import TransactionFormModal from "@/components/TransactionFormModal";

const PAGE_SIZE = 10;

const TYPE_META = {
  income: {
    title: "Ingresos",
    description: "Registra y consulta tus ingresos.",
    singular: "ingreso",
    button: "Nuevo ingreso",
    tone: "emerald" as const,
  },
  expense: {
    title: "Gastos",
    description: "Registra y consulta tus gastos.",
    singular: "gasto",
    button: "Nuevo gasto",
    tone: "red" as const,
  },
};

type Filters = {
  accountId: string;
  categoryId: string;
  from: string;
  to: string;
  search: string;
  minAmount: string;
  maxAmount: string;
};

const EMPTY_FILTERS: Filters = {
  accountId: "",
  categoryId: "",
  from: "",
  to: "",
  search: "",
  minAmount: "",
  maxAmount: "",
};

export default function TransactionsPage({ type }: { type: "income" | "expense" }) {
  const meta = TYPE_META[type];
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [pagination, setPagination] = useState<PageInfo>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ accounts: Account[] }>("/api/accounts"),
      apiFetch<{ categories: Category[] }>(`/api/categories?type=${type}`),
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
  }, [type]);

  useEffect(() => {
    let active = true;
    apiFetch<{ transactions: Transaction[]; pagination: PageInfo }>(
      `/api/transactions${buildQuery({
        type,
        ...filters,
        page,
        pageSize: PAGE_SIZE,
      })}`,
    )
      .then((data) => {
        if (!active) return;
        setTransactions(data.transactions);
        setPagination(data.pagination);
        if (data.pagination.totalPages > 0 && page > data.pagination.totalPages) {
          setPage(data.pagination.totalPages);
        }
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
  }, [type, filters, page, reloadKey]);

  function reload() {
    setLoading(true);
    setError(null);
    setReloadKey((value) => value + 1);
  }

  function changePage(nextPage: number) {
    setPage(nextPage);
    setLoading(true);
    setError(null);
  }

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setPage(1);
    setLoading(true);
    setError(null);
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    setPage(1);
    setLoading(true);
    setError(null);
  }

  const hasActiveFilters = Object.values(filters).some((value) => value !== "");
  const activeAccounts = accounts.filter((account) => account.active);
  const canCreate = activeAccounts.length > 0 && categories.length > 0;

  function openCreate() {
    if (!canCreate) return;
    setEditing(null);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
  }

  function handleSaved() {
    closeModal();
    reload();
  }

  async function handleDelete(transaction: Transaction) {
    const confirmed = window.confirm(
      `¿Eliminar el ${meta.singular} de ${formatMoney(transaction.amount)}?`,
    );
    if (!confirmed) return;
    setError(null);
    try {
      await apiFetch(`/api/transactions/${transaction.id}`, { method: "DELETE" });
      reload();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title={meta.title}
        description={meta.description}
        actions={
          <Button onClick={openCreate} disabled={!canCreate}>
            {meta.button}
          </Button>
        }
      />

      {baseError ? (
        <div className="mb-4">
          <Alert tone="error">{baseError}</Alert>
        </div>
      ) : null}

      {!baseError && !canCreate ? (
        <div className="mb-4">
          <Alert tone="info">
            Para registrar un {meta.singular} necesitas al menos una cuenta activa y
            una categoría de {type === "income" ? "ingresos" : "gastos"}. Créalas en{" "}
            <span className="font-medium">Mis cuentas</span> y{" "}
            <span className="font-medium">Configuración</span>.
          </Alert>
        </div>
      ) : null}

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      <Card className="mb-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor={`filter-search-${type}`} className={labelClass}>
              Buscar
            </label>
            <input
              id={`filter-search-${type}`}
              type="search"
              className={inputClass}
              placeholder="Descripción..."
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`filter-account-${type}`} className={labelClass}>
              Cuenta
            </label>
            <select
              id={`filter-account-${type}`}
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
            <label htmlFor={`filter-category-${type}`} className={labelClass}>
              Categoría
            </label>
            <select
              id={`filter-category-${type}`}
              className={inputClass}
              value={filters.categoryId}
              onChange={(event) => updateFilter("categoryId", event.target.value)}
            >
              <option value="">Todas</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`filter-from-${type}`} className={labelClass}>
              Desde
            </label>
            <input
              id={`filter-from-${type}`}
              type="date"
              className={inputClass}
              value={filters.from}
              onChange={(event) => updateFilter("from", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`filter-to-${type}`} className={labelClass}>
              Hasta
            </label>
            <input
              id={`filter-to-${type}`}
              type="date"
              className={inputClass}
              value={filters.to}
              onChange={(event) => updateFilter("to", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor={`filter-min-${type}`} className={labelClass}>
              Monto mínimo
            </label>
            <input
              id={`filter-min-${type}`}
              type="number"
              min="0"
              step="0.01"
              className={inputClass}
              value={filters.minAmount}
              onChange={(event) => updateFilter("minAmount", event.target.value)}
              placeholder="0.00"
            />
          </div>
          <div>
            <label htmlFor={`filter-max-${type}`} className={labelClass}>
              Monto máximo
            </label>
            <input
              id={`filter-max-${type}`}
              type="number"
              min="0"
              step="0.01"
              className={inputClass}
              value={filters.maxAmount}
              onChange={(event) => updateFilter("maxAmount", event.target.value)}
              placeholder="0.00"
            />
          </div>
        </div>
        {hasActiveFilters ? (
          <div className="mt-3">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Limpiar filtros
            </Button>
          </div>
        ) : null}
      </Card>

      <Card className="p-0">
        {loading ? (
          <Spinner label="Cargando movimientos..." />
        ) : transactions.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title={`Sin ${meta.title.toLowerCase()}`}
              description={
                hasActiveFilters
                  ? "Prueba con otros filtros."
                  : `Registra tu primer ${meta.singular} para verlo aquí.`
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Fecha</th>
                  <th className="px-4 py-3 font-medium">Categoría</th>
                  <th className="px-4 py-3 font-medium">Cuenta</th>
                  <th className="px-4 py-3 font-medium">Descripción</th>
                  <th className="px-4 py-3 text-right font-medium">Monto</th>
                  <th className="px-4 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((transaction) => (
                  <tr key={transaction.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(transaction.transactionDate)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={meta.tone}>{transaction.category.name}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {transaction.account.name}
                    </td>
                    <td
                      className="max-w-[240px] truncate px-4 py-3 text-slate-500"
                      title={transaction.description ?? ""}
                    >
                      {transaction.description || "—"}
                    </td>
                    <td
                      className={
                        type === "income"
                          ? "whitespace-nowrap px-4 py-3 text-right font-semibold text-emerald-600"
                          : "whitespace-nowrap px-4 py-3 text-right font-semibold text-red-600"
                      }
                    >
                      {type === "income" ? "+" : "−"}
                      {formatMoney(transaction.amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditing(transaction);
                            setModalOpen(true);
                          }}
                        >
                          Editar
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDelete(transaction)}
                        >
                          Eliminar
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="px-4 pb-4">
              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                total={pagination.total}
                onChange={changePage}
              />
            </div>
          </div>
        )}
      </Card>

      {modalOpen ? (
        <TransactionFormModal
          key={editing ? `edit-${editing.id}` : "new"}
          type={type}
          transaction={editing}
          accounts={accounts}
          categories={categories}
          onClose={closeModal}
          onSaved={handleSaved}
        />
      ) : null}
    </>
  );
}
