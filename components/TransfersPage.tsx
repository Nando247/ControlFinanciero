"use client";

import { useEffect, useState } from "react";
import {
  apiFetch,
  buildQuery,
  formatDate,
  formatMoney,
  getErrorMessage,
  type Account,
  type PageInfo,
  type Transfer,
} from "@/lib/client";
import {
  Alert,
  Button,
  Card,
  EmptyState,
  inputClass,
  labelClass,
  PageHeader,
  Pagination,
  Spinner,
} from "@/components/ui";
import TransferFormModal from "@/components/TransferFormModal";

const PAGE_SIZE = 10;

type Filters = {
  accountId: string;
  from: string;
  to: string;
  search: string;
  minAmount: string;
  maxAmount: string;
};

const EMPTY_FILTERS: Filters = {
  accountId: "",
  from: "",
  to: "",
  search: "",
  minAmount: "",
  maxAmount: "",
};

export default function TransfersPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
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
  const [editing, setEditing] = useState<Transfer | null>(null);

  useEffect(() => {
    let active = true;
    apiFetch<{ accounts: Account[] }>("/api/accounts")
      .then((data) => {
        if (active) setAccounts(data.accounts);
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
    apiFetch<{ transfers: Transfer[]; pagination: PageInfo }>(
      `/api/transfers${buildQuery({
        ...filters,
        page,
        pageSize: PAGE_SIZE,
      })}`,
    )
      .then((data) => {
        if (!active) return;
        setTransfers(data.transfers);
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
  const canCreate = activeAccounts.length >= 2;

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

  async function handleDelete(transfer: Transfer) {
    const confirmed = window.confirm(
      `¿Eliminar la transferencia de ${formatMoney(transfer.amount)}?`,
    );
    if (!confirmed) return;
    setError(null);
    try {
      await apiFetch(`/api/transfers/${transfer.id}`, { method: "DELETE" });
      reload();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  return (
    <>
      <PageHeader
        title="Transferencias"
        description="Mueve dinero entre tus cuentas sin afectar ingresos ni gastos."
        actions={
          <Button onClick={openCreate} disabled={!canCreate}>
            Nueva transferencia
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
            Necesitas al menos dos cuentas activas para hacer una transferencia.
            Créalas o actívalas en <span className="font-medium">Mis cuentas</span>.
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
            <label htmlFor="transfer-filter-search" className={labelClass}>
              Buscar
            </label>
            <input
              id="transfer-filter-search"
              type="search"
              className={inputClass}
              placeholder="Descripción..."
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="transfer-filter-account" className={labelClass}>
              Cuenta
            </label>
            <select
              id="transfer-filter-account"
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
            <label htmlFor="transfer-filter-from" className={labelClass}>
              Desde
            </label>
            <input
              id="transfer-filter-from"
              type="date"
              className={inputClass}
              value={filters.from}
              onChange={(event) => updateFilter("from", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="transfer-filter-to" className={labelClass}>
              Hasta
            </label>
            <input
              id="transfer-filter-to"
              type="date"
              className={inputClass}
              value={filters.to}
              onChange={(event) => updateFilter("to", event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="transfer-filter-min" className={labelClass}>
              Monto mínimo
            </label>
            <input
              id="transfer-filter-min"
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
            <label htmlFor="transfer-filter-max" className={labelClass}>
              Monto máximo
            </label>
            <input
              id="transfer-filter-max"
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
          <Spinner label="Cargando transferencias..." />
        ) : transfers.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Sin transferencias"
              description={
                hasActiveFilters
                  ? "Prueba con otros filtros."
                  : "Registra tu primera transferencia para verla aquí."
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Fecha</th>
                  <th className="px-4 py-3 font-medium">Origen</th>
                  <th className="px-4 py-3 font-medium">Destino</th>
                  <th className="px-4 py-3 font-medium">Descripción</th>
                  <th className="px-4 py-3 text-right font-medium">Monto</th>
                  <th className="px-4 py-3 text-right font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transfers.map((transfer) => (
                  <tr key={transfer.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatDate(transfer.transferDate)}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {transfer.originAccount.name}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {transfer.destinationAccount.name}
                    </td>
                    <td
                      className="max-w-[240px] truncate px-4 py-3 text-slate-500"
                      title={transfer.description ?? ""}
                    >
                      {transfer.description || "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-sky-700">
                      {formatMoney(transfer.amount)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => {
                            setEditing(transfer);
                            setModalOpen(true);
                          }}
                        >
                          Editar
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDelete(transfer)}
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
        <TransferFormModal
          key={editing ? `edit-${editing.id}` : "new"}
          transfer={editing}
          accounts={accounts}
          onClose={closeModal}
          onSaved={handleSaved}
        />
      ) : null}
    </>
  );
}
