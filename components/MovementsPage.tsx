"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  apiFetch,
  buildQuery,
  formatDate,
  formatMoney,
  formatSignedMoney,
  getErrorMessage,
  type Account,
  type Category,
  type Movement,
  type PageInfo,
} from "@/lib/client";
import TransactionFormModal from "@/components/TransactionFormModal";
import TransferFormModal from "@/components/TransferFormModal";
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

const PAGE_SIZE = 15;

type TypeFilter = "" | "income" | "expense" | "transfer";

type Filters = {
  type: TypeFilter;
  accountId: string;
  categoryId: string;
  from: string;
  to: string;
  search: string;
  minAmount: string;
  maxAmount: string;
};

const EMPTY_FILTERS: Filters = {
  type: "",
  accountId: "",
  categoryId: "",
  from: "",
  to: "",
  search: "",
  minAmount: "",
  maxAmount: "",
};

const TYPE_META: Record<
  "income" | "expense" | "transfer",
  { label: string; tone: "emerald" | "red" | "sky" }
> = {
  income: { label: "Ingreso", tone: "emerald" },
  expense: { label: "Gasto", tone: "red" },
  transfer: { label: "Transferencia", tone: "sky" },
};

export default function MovementsPage() {
  const searchParams = useSearchParams();
  const initialAccountId = searchParams.get("accountId") ?? "";

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [pagination, setPagination] = useState<PageInfo>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [filters, setFilters] = useState<Filters>({
    ...EMPTY_FILTERS,
    accountId: initialAccountId,
  });
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [baseError, setBaseError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Movement | null>(null);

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
    apiFetch<{ movements: Movement[]; pagination: PageInfo }>(
      `/api/movements${buildQuery({
        ...filters,
        page,
        pageSize: PAGE_SIZE,
      })}`,
    )
      .then((data) => {
        if (!active) return;
        setMovements(data.movements);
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
  }, [filters, page, reloadKey]);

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
    setFilters((previous) => {
      const next = { ...previous, [key]: value };
      if (key === "type" && value === "transfer") next.categoryId = "";
      return next;
    });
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

  function openEdit(movement: Movement) {
    setEditing(movement);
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

  async function handleDelete(movement: Movement) {
    const label = movement.kind === "transfer" ? "transferencia" : movement.type === "income" ? "ingreso" : "gasto";
    const confirmed = window.confirm(
      `¿Eliminar este ${label} de ${formatMoney(movement.amount)}?`,
    );
    if (!confirmed) return;
    setError(null);
    try {
      const endpoint =
        movement.kind === "transfer"
          ? `/api/transfers/${movement.id}`
          : `/api/transactions/${movement.id}`;
      await apiFetch(endpoint, { method: "DELETE" });
      reload();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Movimientos"
        description="Historial general de ingresos, gastos y transferencias."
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

      <Card className="mb-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="mov-filter-search" className={labelClass}>
              Buscar
            </label>
            <input
              id="mov-filter-search"
              type="search"
              className={inputClass}
              placeholder="Descripción..."
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="mov-filter-type" className={labelClass}>
              Tipo
            </label>
            <select
              id="mov-filter-type"
              className={inputClass}
              value={filters.type}
              onChange={(event) =>
                updateFilter("type", event.target.value as TypeFilter)
              }
            >
              <option value="">Todos</option>
              <option value="income">Ingresos</option>
              <option value="expense">Gastos</option>
              <option value="transfer">Transferencias</option>
            </select>
          </div>
          <div>
            <label htmlFor="mov-filter-account" className={labelClass}>
              Cuenta
            </label>
            <select
              id="mov-filter-account"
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
            <label htmlFor="mov-filter-category" className={labelClass}>
              Categoría
            </label>
            <select
              id="mov-filter-category"
              className={inputClass}
              value={filters.categoryId}
              disabled={filters.type === "transfer"}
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
          <div>
            <label htmlFor="mov-filter-from" className={labelClass}>
              Desde
            </label>
            <input
              id="mov-filter-from"
              type="date"
              className={inputClass}
              value={filters.from}
              onChange={(event) => updateFilter("from", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="mov-filter-to" className={labelClass}>
              Hasta
            </label>
            <input
              id="mov-filter-to"
              type="date"
              className={inputClass}
              value={filters.to}
              onChange={(event) => updateFilter("to", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="mov-filter-min" className={labelClass}>
              Monto mínimo
            </label>
            <input
              id="mov-filter-min"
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
            <label htmlFor="mov-filter-max" className={labelClass}>
              Monto máximo
            </label>
            <input
              id="mov-filter-max"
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
        ) : movements.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Sin movimientos"
              description={
                hasActiveFilters
                  ? "Prueba con otros filtros."
                  : "Registra ingresos, gastos o transferencias para verlos aquí."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Fecha</th>
                  <th className="px-4 py-3 font-medium">Tipo</th>
                  <th className="px-4 py-3 font-medium">Detalle</th>
                  <th className="px-4 py-3 font-medium">Descripción</th>
                  <th className="px-4 py-3 text-right font-medium">Monto</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((movement) => {
                  const meta = TYPE_META[movement.type];
                  const isTransfer = movement.kind === "transfer";
                  const detail = isTransfer
                    ? `${movement.originAccount?.name ?? "?"} → ${movement.destinationAccount?.name ?? "?"}`
                    : movement.category?.name ?? "—";
                  const signedValue = Number(
                    movement.signedAmount ?? movement.amount,
                  );
                  return (
                    <tr
                      key={`${movement.kind}-${movement.id}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {formatDate(movement.date)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <p className="font-medium">{detail}</p>
                        {!isTransfer && movement.account ? (
                          <p className="text-xs text-slate-500">
                            {movement.account.name}
                          </p>
                        ) : null}
                      </td>
                      <td
                        className="max-w-[220px] truncate px-4 py-3 text-slate-500"
                        title={movement.description ?? ""}
                      >
                        {movement.description || "—"}
                      </td>
                      <td
                        className={
                          isTransfer
                            ? "whitespace-nowrap px-4 py-3 text-right font-semibold text-sky-700"
                            : signedValue >= 0
                              ? "whitespace-nowrap px-4 py-3 text-right font-semibold text-emerald-600"
                              : "whitespace-nowrap px-4 py-3 text-right font-semibold text-red-600"
                        }
                      >
                        {isTransfer
                          ? formatMoney(movement.amount)
                          : formatSignedMoney(
                              movement.signedAmount,
                              movement.amount,
                            )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge
                          tone={
                            movement.status === "confirmed" ? "emerald" : "amber"
                          }
                        >
                          {movement.status === "confirmed"
                            ? "Confirmado"
                            : movement.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex gap-2">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEdit(movement)}
                          >
                            Editar
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            onClick={() => handleDelete(movement)}
                          >
                            Eliminar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {modalOpen && editing ? (
        editing.kind === "transfer" ? (
          <TransferFormModal
            key={`edit-transfer-${editing.id}`}
            transfer={{
              id: editing.id,
              amount: editing.amount,
              transferDate: editing.date,
              description: editing.description,
              originAccountId: editing.originAccountId ?? 0,
              destinationAccountId: editing.destinationAccountId ?? 0,
              originAccount: editing.originAccount ?? { id: 0, name: "" },
              destinationAccount: editing.destinationAccount ?? { id: 0, name: "" },
            }}
            accounts={accounts}
            onClose={closeModal}
            onSaved={handleSaved}
          />
        ) : (
          <TransactionFormModal
            key={`edit-transaction-${editing.id}`}
            type={editing.type === "income" ? "income" : "expense"}
            transaction={{
              id: editing.id,
              type: editing.type === "income" ? "income" : "expense",
              amount: editing.amount,
              transactionDate: editing.date,
              description: editing.description,
              accountId: editing.accountId ?? 0,
              categoryId: editing.categoryId ?? 0,
              account: editing.account ?? { id: 0, name: "" },
              category: {
                id: editing.category?.id ?? 0,
                name: editing.category?.name ?? "",
                type: editing.type === "income" ? "income" : "expense",
              },
            }}
            accounts={accounts}
            categories={categories.filter(
              (category) => category.type === editing.type,
            )}
            onClose={closeModal}
            onSaved={handleSaved}
          />
        )
      ) : null}
    </>
  );
}
