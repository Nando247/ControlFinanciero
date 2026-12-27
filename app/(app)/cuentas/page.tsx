"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  apiFetch,
  formatMoney,
  getErrorMessage,
  toNumber,
  type Account,
} from "@/lib/client";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  inputClass,
  labelClass,
  Modal,
  PageHeader,
  Spinner,
} from "@/components/ui";

const MAX_ACCOUNTS = 4;

const linkButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50";

function AccountFormModal({
  account,
  onClose,
  onSaved,
}: {
  account: Account | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [accountType, setAccountType] = useState(account?.accountType ?? "");
  const [initialBalance, setInitialBalance] = useState(
    account?.initialBalance ?? "0.00",
  );
  const [active, setActive] = useState(account?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("El nombre de la cuenta es obligatorio.");
      return;
    }
    if (!accountType.trim()) {
      setError("El tipo de cuenta es obligatorio.");
      return;
    }
    const balance = initialBalance.trim() === "" ? "0.00" : initialBalance.trim();
    if (!/^-?\d{1,10}(\.\d{1,2})?$/.test(balance)) {
      setError("Saldo inicial inválido. Usa hasta 2 decimales.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        accountType: accountType.trim(),
        initialBalance: balance,
        active,
      };
      if (account) {
        await apiFetch(`/api/accounts/${account.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/accounts", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={account ? "Editar cuenta" : "Nueva cuenta"} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <label htmlFor="account-name" className={labelClass}>
            Nombre
          </label>
          <input
            id="account-name"
            type="text"
            maxLength={100}
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Cuenta de nómina"
          />
        </div>

        <div>
          <label htmlFor="account-type" className={labelClass}>
            Tipo de cuenta
          </label>
          <input
            id="account-type"
            type="text"
            maxLength={50}
            list="account-type-options"
            className={inputClass}
            value={accountType}
            onChange={(event) => setAccountType(event.target.value)}
            placeholder="Efectivo, débito, ahorro..."
          />
          <datalist id="account-type-options">
            <option value="Efectivo" />
            <option value="Débito" />
            <option value="Ahorro" />
            <option value="Crédito" />
            <option value="Inversión" />
          </datalist>
        </div>

        <div>
          <label htmlFor="account-initial" className={labelClass}>
            Saldo inicial
          </label>
          <input
            id="account-initial"
            type="number"
            inputMode="decimal"
            step="0.01"
            className={inputClass}
            value={initialBalance}
            onChange={(event) => setInitialBalance(event.target.value)}
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          Cuenta activa
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving
              ? "Guardando..."
              : account
                ? "Guardar cambios"
                : "Crear cuenta"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [totalBalance, setTotalBalance] = useState("0.00");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<{ accounts: Account[]; totalBalance: string }>(
        "/api/accounts",
      );
      setAccounts(data.accounts);
      setTotalBalance(data.totalBalance);
      setError(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiFetch<{ accounts: Account[]; totalBalance: string }>("/api/accounts")
      .then((data) => {
        if (!active) return;
        setAccounts(data.accounts);
        setTotalBalance(data.totalBalance);
        setError(null);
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
  }, []);

  function openCreate() {
    setEditing(null);
    setModalOpen(true);
  }

  function openEdit(account: Account) {
    setEditing(account);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
  }

  async function handleSaved() {
    closeModal();
    setActionError(null);
    await load();
  }

  async function toggleActive(account: Account) {
    setActionError(null);
    setBusyId(account.id);
    try {
      await apiFetch(`/api/accounts/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !account.active }),
      });
      await load();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(account: Account) {
    const confirmed = window.confirm(`¿Eliminar la cuenta "${account.name}"?`);
    if (!confirmed) return;
    setActionError(null);
    setBusyId(account.id);
    try {
      await apiFetch(`/api/accounts/${account.id}`, { method: "DELETE" });
      await load();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  const atLimit = accounts.length >= MAX_ACCOUNTS;

  return (
    <>
      <PageHeader
        title="Mis cuentas"
        description="Administra tus cuentas financieras y consulta sus saldos."
        actions={
          <Button onClick={openCreate} disabled={atLimit || loading}>
            Nueva cuenta
          </Button>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="error">{error}</Alert>
        </div>
      ) : null}

      {actionError ? (
        <div className="mb-4">
          <Alert tone="error">{actionError}</Alert>
        </div>
      ) : null}

      <Card className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">
            Saldo total disponible
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {formatMoney(totalBalance)}
          </p>
        </div>
        <p className="text-sm text-slate-500">
          {accounts.length} de {MAX_ACCOUNTS} cuentas creadas
          {atLimit ? " · límite alcanzado" : ""}
        </p>
      </Card>

      {loading ? (
        <Spinner label="Cargando cuentas..." />
      ) : accounts.length === 0 ? (
        <Card>
          <EmptyState
            title="Todavía no tienes cuentas"
            description="Crea hasta 4 cuentas financieras para empezar."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {accounts.map((account) => (
            <Card key={account.id} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">
                      {account.name}
                    </h2>
                    {account.active ? (
                      <Badge tone="emerald">Activa</Badge>
                    ) : (
                      <Badge tone="slate">Inactiva</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {account.accountType}
                  </p>
                </div>
              </div>

              <p
                className={
                  toNumber(account.currentBalance) < 0
                    ? "mt-4 text-2xl font-bold text-red-600"
                    : "mt-4 text-2xl font-bold text-slate-900"
                }
              >
                {formatMoney(account.currentBalance)}
              </p>
              <p className="text-xs text-slate-500">Saldo actual</p>

              <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Saldo inicial</dt>
                  <dd className="font-medium text-slate-700">
                    {formatMoney(account.initialBalance)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Ingresos</dt>
                  <dd className="font-medium text-emerald-700">
                    {formatMoney(account.incomeTotal)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Gastos</dt>
                  <dd className="font-medium text-red-700">
                    {formatMoney(account.expenseTotal)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Recibido</dt>
                  <dd className="font-medium text-slate-700">
                    {formatMoney(account.receivedTotal)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2 sm:col-span-2">
                  <dt className="text-slate-500">Enviado</dt>
                  <dd className="font-medium text-slate-700">
                    {formatMoney(account.sentTotal)}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                <Link
                  href={`/movimientos?accountId=${account.id}`}
                  className={linkButtonClass}
                >
                  Movimientos
                </Link>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openEdit(account)}
                  disabled={busyId === account.id}
                >
                  Editar
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => toggleActive(account)}
                  disabled={busyId === account.id}
                >
                  {account.active ? "Desactivar" : "Activar"}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleDelete(account)}
                  disabled={busyId === account.id}
                >
                  Eliminar
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {modalOpen ? (
        <AccountFormModal
          key={editing ? `edit-${editing.id}` : "new"}
          account={editing}
          onClose={closeModal}
          onSaved={handleSaved}
        />
      ) : null}
    </>
  );
}
