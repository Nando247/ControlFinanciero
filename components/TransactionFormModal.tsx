"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  apiFetch,
  getErrorMessage,
  todayISO,
  type Account,
  type Category,
  type Transaction,
} from "@/lib/client";
import { Alert, Button, inputClass, labelClass, Modal } from "@/components/ui";

type Props = {
  type: "income" | "expense";
  transaction: Transaction | null;
  accounts: Account[];
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
};

export default function TransactionFormModal({
  type,
  transaction,
  accounts,
  categories,
  onClose,
  onSaved,
}: Props) {
  const selectableAccounts = accounts.filter(
    (account) => account.active || account.id === transaction?.accountId,
  );
  const [accountId, setAccountId] = useState(
    transaction
      ? String(transaction.accountId)
      : String(selectableAccounts[0]?.id ?? ""),
  );
  const [categoryId, setCategoryId] = useState(
    transaction ? String(transaction.categoryId) : "",
  );
  const [amount, setAmount] = useState(transaction?.amount ?? "");
  const [transactionDate, setTransactionDate] = useState(
    transaction?.transactionDate ?? todayISO(),
  );
  const [description, setDescription] = useState(transaction?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const label = type === "income" ? "ingreso" : "gasto";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!accountId) {
      setError("Selecciona una cuenta.");
      return;
    }
    if (!categoryId) {
      setError("Selecciona una categoría.");
      return;
    }
    const parsedAmount = Number(amount);
    if (!amount.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("El monto debe ser mayor que 0.");
      return;
    }
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(amount.trim())) {
      setError("Usa un monto con hasta 2 decimales.");
      return;
    }
    if (!transactionDate) {
      setError("La fecha es obligatoria.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        accountId: Number(accountId),
        categoryId: Number(categoryId),
        type,
        amount: amount.trim(),
        transactionDate,
        description: description.trim() || null,
      };
      if (transaction) {
        await apiFetch(`/api/transactions/${transaction.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/transactions", {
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
    <Modal
      title={transaction ? `Editar ${label}` : `Nuevo ${label}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <label htmlFor="tx-account" className={labelClass}>
            Cuenta
          </label>
          <select
            id="tx-account"
            className={inputClass}
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
          >
            <option value="">Selecciona una cuenta</option>
            {selectableAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
                {!account.active ? " (inactiva)" : ""}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="tx-category" className={labelClass}>
            Categoría
          </label>
          <select
            id="tx-category"
            className={inputClass}
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">Selecciona una categoría</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="tx-amount" className={labelClass}>
              Monto
            </label>
            <input
              id="tx-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              className={inputClass}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="0.00"
            />
          </div>
          <div>
            <label htmlFor="tx-date" className={labelClass}>
              Fecha
            </label>
            <input
              id="tx-date"
              type="date"
              className={inputClass}
              value={transactionDate}
              onChange={(event) => setTransactionDate(event.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="tx-description" className={labelClass}>
            Descripción <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <input
            id="tx-description"
            type="text"
            maxLength={255}
            className={inputClass}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Detalle del movimiento"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving
              ? "Guardando..."
              : transaction
                ? "Guardar cambios"
                : `Registrar ${label}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
