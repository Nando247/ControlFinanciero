"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import {
  apiFetch,
  getErrorMessage,
  todayISO,
  type Account,
  type Transfer,
} from "@/lib/client";
import { Alert, Button, inputClass, labelClass, Modal } from "@/components/ui";

type Props = {
  transfer: Transfer | null;
  accounts: Account[];
  onClose: () => void;
  onSaved: () => void;
};

export default function TransferFormModal({
  transfer,
  accounts,
  onClose,
  onSaved,
}: Props) {
  const activeAccounts = accounts.filter((account) => account.active);
  const selectableAccounts = transfer ? accounts : activeAccounts;
  const firstActive = activeAccounts[0];
  const secondActive = activeAccounts.find(
    (account) => account.id !== firstActive?.id,
  );

  const [originAccountId, setOriginAccountId] = useState(
    transfer
      ? String(transfer.originAccountId)
      : String(firstActive?.id ?? ""),
  );
  const [destinationAccountId, setDestinationAccountId] = useState(
    transfer
      ? String(transfer.destinationAccountId)
      : String(secondActive?.id ?? ""),
  );
  const [amount, setAmount] = useState(transfer?.amount ?? "");
  const [transferDate, setTransferDate] = useState(
    transfer?.transferDate ?? todayISO(),
  );
  const [description, setDescription] = useState(transfer?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!originAccountId) {
      setError("Selecciona la cuenta de origen.");
      return;
    }
    if (!destinationAccountId) {
      setError("Selecciona la cuenta de destino.");
      return;
    }
    if (originAccountId === destinationAccountId) {
      setError("La cuenta de origen y destino deben ser diferentes.");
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
    if (!transferDate) {
      setError("La fecha es obligatoria.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        originAccountId: Number(originAccountId),
        destinationAccountId: Number(destinationAccountId),
        amount: amount.trim(),
        transferDate,
        description: description.trim() || null,
      };
      if (transfer) {
        await apiFetch(`/api/transfers/${transfer.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch("/api/transfers", {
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
      title={transfer ? "Editar transferencia" : "Nueva transferencia"}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <label htmlFor="transfer-origin" className={labelClass}>
            Cuenta de origen
          </label>
          <select
            id="transfer-origin"
            className={inputClass}
            value={originAccountId}
            onChange={(event) => setOriginAccountId(event.target.value)}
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
          <label htmlFor="transfer-destination" className={labelClass}>
            Cuenta de destino
          </label>
          <select
            id="transfer-destination"
            className={inputClass}
            value={destinationAccountId}
            onChange={(event) => setDestinationAccountId(event.target.value)}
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="transfer-amount" className={labelClass}>
              Monto
            </label>
            <input
              id="transfer-amount"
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
            <label htmlFor="transfer-date" className={labelClass}>
              Fecha
            </label>
            <input
              id="transfer-date"
              type="date"
              className={inputClass}
              value={transferDate}
              onChange={(event) => setTransferDate(event.target.value)}
            />
          </div>
        </div>

        <div>
          <label htmlFor="transfer-description" className={labelClass}>
            Descripción{" "}
            <span className="font-normal text-slate-400">(opcional)</span>
          </label>
          <input
            id="transfer-description"
            type="text"
            maxLength={255}
            className={inputClass}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Motivo de la transferencia"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving
              ? "Guardando..."
              : transfer
                ? "Guardar cambios"
                : "Registrar transferencia"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
