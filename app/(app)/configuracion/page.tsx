"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import {
  apiFetch,
  getErrorMessage,
  type Category,
  type User,
} from "@/lib/client";
import {
  Alert,
  Button,
  Card,
  inputClass,
  labelClass,
  Modal,
  PageHeader,
  Spinner,
} from "@/components/ui";

function CategoryFormModal({
  category,
  onClose,
  onSaved,
}: {
  category: Category;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(category.name);
  const [type, setType] = useState<"income" | "expense">(category.type);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("El nombre de la categoría es obligatorio.");
      return;
    }
    setSaving(true);
    try {
      await apiFetch(`/api/categories/${category.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: name.trim(), type }),
      });
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Editar categoría" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? <Alert tone="error">{error}</Alert> : null}

        <div>
          <label htmlFor="category-edit-name" className={labelClass}>
            Nombre
          </label>
          <input
            id="category-edit-name"
            type="text"
            maxLength={100}
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div>
          <label htmlFor="category-edit-type" className={labelClass}>
            Tipo
          </label>
          <select
            id="category-edit-type"
            className={inputClass}
            value={type}
            onChange={(event) =>
              setType(event.target.value as "income" | "expense")
            }
          >
            <option value="income">Ingreso</option>
            <option value="expense">Gasto</option>
          </select>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "Guardando..." : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [savingSetting, setSavingSetting] = useState(false);
  const [settingError, setSettingError] = useState<string | null>(null);
  const [settingNotice, setSettingNotice] = useState<string | null>(null);

  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryType, setNewCategoryType] = useState<"income" | "expense">(
    "expense",
  );
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [categoryNotice, setCategoryNotice] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<{ user: User }>("/api/settings"),
      apiFetch<{ categories: Category[] }>("/api/categories"),
    ])
      .then(([settingsData, categoriesData]) => {
        if (!active) return;
        setUser(settingsData.user);
        setCategories(categoriesData.categories);
      })
      .catch((err) => {
        if (active) setLoadError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function reloadCategories() {
    const data = await apiFetch<{ categories: Category[] }>("/api/categories");
    setCategories(data.categories);
  }

  async function toggleNegativeBalance() {
    if (!user || savingSetting) return;
    setSettingError(null);
    setSettingNotice(null);
    setSavingSetting(true);
    try {
      const data = await apiFetch<{ user: User }>("/api/settings", {
        method: "PATCH",
        body: JSON.stringify({
          allowNegativeBalance: !user.allowNegativeBalance,
        }),
      });
      setUser(data.user);
      setSettingNotice(
        data.user.allowNegativeBalance
          ? "Ahora se permiten saldos negativos."
          : "Ya no se permiten saldos negativos.",
      );
    } catch (err) {
      setSettingError(getErrorMessage(err));
    } finally {
      setSavingSetting(false);
    }
  }

  async function handleAddCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCategoryError(null);
    setCategoryNotice(null);
    const name = newCategoryName.trim();
    if (!name) {
      setCategoryError("El nombre de la categoría es obligatorio.");
      return;
    }
    setCategoryBusy(true);
    try {
      await apiFetch("/api/categories", {
        method: "POST",
        body: JSON.stringify({ name, type: newCategoryType }),
      });
      setNewCategoryName("");
      await reloadCategories();
      setCategoryNotice("Categoría creada.");
    } catch (err) {
      setCategoryError(getErrorMessage(err));
    } finally {
      setCategoryBusy(false);
    }
  }

  async function handleDeleteCategory(category: Category) {
    const confirmed = window.confirm(
      `¿Eliminar la categoría "${category.name}"?`,
    );
    if (!confirmed) return;
    setCategoryError(null);
    setCategoryNotice(null);
    setCategoryBusy(true);
    try {
      await apiFetch(`/api/categories/${category.id}`, { method: "DELETE" });
      await reloadCategories();
      setCategoryNotice("Categoría eliminada.");
    } catch (err) {
      setCategoryError(getErrorMessage(err));
    } finally {
      setCategoryBusy(false);
    }
  }

  async function handleCategorySaved() {
    setEditingCategory(null);
    setCategoryError(null);
    setCategoryNotice("Categoría actualizada.");
    try {
      await reloadCategories();
    } catch (err) {
      setCategoryError(getErrorMessage(err));
    }
  }

  if (loading) return <Spinner label="Cargando configuración..." />;

  return (
    <>
      <PageHeader
        title="Configuración"
        description="Ajustes de tu cuenta y administración de categorías."
      />

      {loadError ? (
        <div className="mb-4">
          <Alert tone="error">{loadError}</Alert>
        </div>
      ) : null}

      <div className="space-y-6">
        {user ? (
          <Card>
            <h2 className="mb-3 text-base font-semibold text-slate-900">
              Cuenta
            </h2>
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-slate-500">Nombre</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {user.name}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Correo electrónico</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {user.email}
                </dd>
              </div>
            </dl>
          </Card>
        ) : null}

        <Card>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Preferencias
          </h2>

          {settingError ? (
            <div className="mb-3">
              <Alert tone="error">{settingError}</Alert>
            </div>
          ) : null}
          {settingNotice ? (
            <div className="mb-3">
              <Alert tone="success">{settingNotice}</Alert>
            </div>
          ) : null}

          {user ? (
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={user.allowNegativeBalance}
                disabled={savingSetting}
                onChange={toggleNegativeBalance}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>
                <span className="block text-sm font-medium text-slate-900">
                  Permitir saldos negativos
                </span>
                <span className="block text-sm text-slate-500">
                  Si está activo, los gastos y las transferencias pueden dejar
                  una cuenta con saldo negativo.
                </span>
              </span>
            </label>
          ) : null}
        </Card>

        <Card>
          <h2 className="mb-3 text-base font-semibold text-slate-900">
            Categorías
          </h2>

          {categoryError ? (
            <div className="mb-3">
              <Alert tone="error">{categoryError}</Alert>
            </div>
          ) : null}
          {categoryNotice ? (
            <div className="mb-3">
              <Alert tone="success">{categoryNotice}</Alert>
            </div>
          ) : null}

          <form
            onSubmit={handleAddCategory}
            className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end"
            noValidate
          >
            <div className="flex-1">
              <label htmlFor="new-category-name" className={labelClass}>
                Nueva categoría
              </label>
              <input
                id="new-category-name"
                type="text"
                maxLength={100}
                className={inputClass}
                value={newCategoryName}
                onChange={(event) => setNewCategoryName(event.target.value)}
                placeholder="Nombre de la categoría"
              />
            </div>
            <div className="sm:w-40">
              <label htmlFor="new-category-type" className={labelClass}>
                Tipo
              </label>
              <select
                id="new-category-type"
                className={inputClass}
                value={newCategoryType}
                onChange={(event) =>
                  setNewCategoryType(event.target.value as "income" | "expense")
                }
              >
                <option value="expense">Gasto</option>
                <option value="income">Ingreso</option>
              </select>
            </div>
            <Button type="submit" disabled={categoryBusy}>
              {categoryBusy ? "Guardando..." : "Agregar"}
            </Button>
          </form>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {(["income", "expense"] as const).map((catType) => {
              const items = categories.filter(
                (category) => category.type === catType,
              );
              return (
                <div key={catType}>
                  <h3 className="mb-2 text-sm font-semibold text-slate-900">
                    {catType === "income" ? "Ingresos" : "Gastos"}
                  </h3>
                  <div className="space-y-2">
                    {items.length === 0 ? (
                      <p className="text-sm text-slate-500">Sin categorías.</p>
                    ) : (
                      items.map((category) => (
                        <div
                          key={category.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2"
                        >
                          <span className="min-w-0 truncate text-sm text-slate-700">
                            {category.name}
                          </span>
                          <div className="flex shrink-0 gap-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setEditingCategory(category)}
                            >
                              Editar
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => handleDeleteCategory(category)}
                              disabled={categoryBusy}
                            >
                              Eliminar
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {editingCategory ? (
        <CategoryFormModal
          key={editingCategory.id}
          category={editingCategory}
          onClose={() => setEditingCategory(null)}
          onSaved={handleCategorySaved}
        />
      ) : null}
    </>
  );
}
