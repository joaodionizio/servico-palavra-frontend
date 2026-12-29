"use client";

import { useRef, useState } from "react";
import { PageHeading } from "@/components/ui/PageHeading";
import { StatusNotice } from "@/components/ui/StatusNotice";
import "../../profile-experience.css";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

function getProfileErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 409) {
    return "Este email já está em uso por outra conta.";
  }

  if (error instanceof Error && error.message) {
    const normalized = error.message
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

    if (normalized.includes("email") && (normalized.includes("uso") || normalized.includes("existe") || normalized.includes("duplic"))) {
      return "Este email já está em uso por outra conta.";
    }

    return error.message;
  }

  return "Não foi possível atualizar seu perfil. Verifique os dados e tente novamente.";
}

export default function PerfilPage() {
  const { usuario, loading, updateProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function startEditing() {
    setNome(usuario?.nome ?? "");
    setEmail(usuario?.email ?? "");
    setMessage("");
    setError("");
    setEditing(true);
  }

  function cancelEditing() {
    setMessage("");
    setError("");
    setEditing(false);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    setMessage("");
    setError("");

    const normalizedNome = nome.trim();
    const normalizedEmail = email.trim();

    if (!normalizedNome) {
      setError("Informe seu nome.");
      return;
    }

    if (!normalizedEmail) {
      setError("Informe seu email.");
      return;
    }

    if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      setError("Informe um email válido.");
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      await updateProfile({
        nome: normalizedNome,
        email: normalizedEmail
      });
      setEditing(false);
      setMessage("Perfil atualizado com sucesso.");
    } catch (currentError) {
      setError(getProfileErrorMessage(currentError));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const roles = usuario?.roles?.length ? usuario.roles.join(", ") : "Usuário";
  const accessLabel = usuario?.perfil === "admin" ? "Admin" : "Usuário";

  return (
    <div className="mx-auto max-w-5xl space-y-6 animate-fade-in">
      <PageHeading eyebrow="Perfil" title="Perfil" description="Confira e atualize seus dados básicos de acesso." />

      <Card className="profile-card p-6 md:p-10">
        {loading && <p role="status">Carregando perfil...</p>}

        {!loading && !usuario && <p className="text-gray-500">Não foi possível carregar os dados do perfil. Entre novamente para continuar.</p>}

        {usuario && (
          <div className="grid gap-6">
            {message && <StatusNotice variant="success">{message}</StatusNotice>}
            {error && <StatusNotice variant="error">{error}</StatusNotice>}

            {editing ? (
              <form className="grid gap-6" onSubmit={handleSubmit} noValidate>
                <div className="profile-data grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm font-bold profile-field">
                    Nome
                    <input
                      value={nome}
                      onChange={(event) => setNome(event.target.value)}
                      disabled={saving}
                      autoComplete="name"
                      className="rounded-xl border border-gray-200 bg-white px-5 py-3.5 text-gray-900 outline-none transition-all disabled:text-gray-500 focus:border-[#004B87] focus:ring-4 focus:ring-[#004B87]/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>

                  <label className="grid gap-2 text-sm font-bold profile-field">
                    Email
                    <input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      disabled={saving}
                      autoComplete="email"
                      className="rounded-xl border border-gray-200 bg-white px-5 py-3.5 text-gray-900 outline-none transition-all disabled:text-gray-500 focus:border-[#004B87] focus:ring-4 focus:ring-[#004B87]/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button type="submit" disabled={saving}>
                    {saving ? "Salvando..." : "Salvar alterações"}
                  </Button>
                  <Button type="button" variant="secondary" disabled={saving} onClick={cancelEditing}>
                    Cancelar
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <div className="profile-data grid gap-4 md:grid-cols-2">
                  <div className="profile-value">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--sp-text-muted)]">Nome</p>
                    <p className="mt-2 font-bold text-[#004B87] dark:text-white">{usuario.nome}</p>
                  </div>
                  <div className="profile-value">
                    <p className="text-xs font-bold uppercase tracking-wider text-[var(--sp-text-muted)]">Email</p>
                    <p className="mt-2 break-all font-bold text-[#004B87] dark:text-white">{usuario.email}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button type="button" onClick={startEditing}>
                    Editar perfil
                  </Button>
                </div>
              </>
            )}

            <div className="profile-data grid gap-4 md:grid-cols-2">
              <div className="profile-value">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--sp-text-muted)]">Tipo de acesso</p>
                <p className="mt-2 font-bold text-[#004B87] dark:text-white">{accessLabel}</p>
              </div>
              <div className="profile-value">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--sp-text-muted)]">Roles</p>
                <p className="mt-2 font-bold text-[#004B87] dark:text-white">{roles}</p>
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
