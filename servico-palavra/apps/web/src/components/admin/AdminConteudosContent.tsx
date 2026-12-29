"use client";

import { useEffect, useRef, useState } from "react";
import { DeleteConfirmation } from "./DeleteConfirmation";
import { Badge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Loading } from "@/components/ui/Loading";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { ApiError } from "@/lib/api";
import { deleteAdminConteudo, listAdminConteudos, TIPO_CONTEUDO_OPTIONS, updateAdminConteudoPublicacao } from "@/services/adminContentService";
import type { AdminConteudo, AdminConteudoPage } from "@/types/conteudo";
import { listAdminCategorias } from "@/services/adminCategoryService";
import type { CategoriaConteudo } from "@/types/conteudo";

type AdminConteudosState =
  | { status: "loading"; page: null; message?: never }
  | { status: "ready"; page: AdminConteudoPage; message?: never }
  | { status: "error"; page: null; message: string };

type AdminConteudosQuery = {
  busca: string;
  categoriaSlug: string;
  tipo: string;
  publicado: string;
  pagina: number;
};

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 403) {
    return "Você não tem permissão para gerenciar conteúdos.";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Não foi possível carregar os conteúdos.";
}

function fetchAdminConteudosPage({ busca, categoriaSlug, tipo, publicado, pagina }: AdminConteudosQuery) {
  return listAdminConteudos({
    busca,
    categoriaSlug,
    tipo: tipo ? Number(tipo) : "",
    publicado: publicado === "" ? "" : publicado === "true",
    pagina,
    tamanhoPagina: 20
  });
}

export function AdminConteudosContent() {
  const [busca, setBusca] = useState("");
  const [categoriaSlug, setCategoriaSlug] = useState("");
  const [tipo, setTipo] = useState("");
  const [publicado, setPublicado] = useState("");
  const [categorias, setCategorias] = useState<CategoriaConteudo[]>([]);
  const [categoriaError, setCategoriaError] = useState("");
  const [state, setState] = useState<AdminConteudosState>({ status: "loading", page: null });
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [publishingId, setPublishingId] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<AdminConteudo | null>(null);
  const requestVersion = useRef(0);
  const mutation = useRef(false);
  const busy = Boolean(deletingId || publishingId);

  async function loadConteudos(nextPage = 1) {
    const version = ++requestVersion.current;
    setState({ status: "loading", page: null });
    setActionError("");

    try {
      const page = await fetchAdminConteudosPage({ busca, categoriaSlug, tipo, publicado, pagina: nextPage });
      if (version === requestVersion.current) setState({ status: "ready", page });
    } catch (error) {
      if (version === requestVersion.current) setState({ status: "error", page: null, message: getErrorMessage(error) });
    }
  }

  useEffect(() => {
    let active = true;
    async function loadCategorias() {
      try {
        const categorias = await listAdminCategorias();
        if (active) setCategorias(categorias);
      } catch (error) {
        if (active) setCategoriaError(getErrorMessage(error));
      }
    }

    void loadCategorias();
    const version = ++requestVersion.current;
    void fetchAdminConteudosPage({ busca: "", categoriaSlug: "", tipo: "", publicado: "", pagina: 1 })
      .then(page => { if (active && version === requestVersion.current) setState({ status: "ready", page }); })
      .catch(error => { if (active && version === requestVersion.current) setState({ status: "error", page: null, message: getErrorMessage(error) }); });
    return () => { active = false; };
  }, []);

  async function togglePublicacao(conteudo: AdminConteudo) {
    if (mutation.current) return;
    mutation.current = true;
    setActionError("");
    setActionMessage("");
    setPublishingId(conteudo.id);

    try {
      await updateAdminConteudoPublicacao(conteudo.id, !conteudo.publicado);
      setActionMessage(conteudo.publicado ? "Conteúdo despublicado." : "Conteúdo publicado.");
      await loadConteudos(state.status === "ready" ? state.page.pagina : 1);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      mutation.current = false;
      setPublishingId("");
    }
  }

  async function excluirConteudo(conteudo: AdminConteudo) {
    if (mutation.current) return;
    mutation.current = true;
    setConfirmDelete(null);
    setDeletingId(conteudo.id);
    setActionError("");
    setActionMessage("");

    try {
      await deleteAdminConteudo(conteudo.id);
      setActionMessage("Conteúdo excluído.");
      setState((current) => {
        if (current.status !== "ready") {
          return current;
        }

        const itens = current.page.itens.filter((item) => item.id !== conteudo.id);

        return {
          status: "ready",
          page: {
            ...current.page,
            itens,
            totalItens: Math.max(0, current.page.totalItens - 1)
          }
        };
      });
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      mutation.current = false;
      setDeletingId("");
    }
  }

  const conteudos = state.status === "ready" ? state.page.itens : [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="admin-stage flex flex-wrap items-start justify-between gap-4 p-8 md:p-12">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-[#FFCC00]">Admin</p>
          <h1 className="mt-3 text-5xl font-black tracking-[-.05em] text-white md:text-6xl">Conteúdos</h1>
          <p className="mt-2 text-white/60">Listar, criar, editar, publicar e despublicar conteúdos.</p>
        </div>
        <div className="admin-actions flex flex-wrap gap-3">
          <LinkButton href="/admin/categorias" variant="secondary">
            Categorias
          </LinkButton>
          <LinkButton href="/admin/conteudos/novo">Novo conteúdo</LinkButton>
        </div>
      </div>

      <form
        className="admin-filter-grid grid gap-3 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm md:grid-cols-[1fr_180px_160px_160px_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          if (!mutation.current) void loadConteudos(1);
        }}
      >
        <input aria-label="Buscar conteúdo" value={busca} onChange={(event) => setBusca(event.target.value)} placeholder="Buscar conteúdo" className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
        <select aria-label="Filtrar por categoria" value={categoriaSlug} onChange={(event) => setCategoriaSlug(event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10">
          <option value="">Todas</option>
          {categorias.map((categoria) => (
            <option key={categoria.id} value={categoria.slug ?? categoria.id}>
              {categoria.nome}
            </option>
          ))}
        </select>
        <select aria-label="Filtrar por tipo" value={tipo} onChange={(event) => setTipo(event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10">
          <option value="">Todos os tipos</option>
          {TIPO_CONTEUDO_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <select aria-label="Filtrar por publicação" value={publicado} onChange={(event) => setPublicado(event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10">
          <option value="">Todos</option>
          <option value="true">Publicados</option>
          <option value="false">Rascunhos</option>
        </select>
        <Button type="submit" disabled={busy} loading={state.status === "loading"} loadingLabel="Buscando">
          Buscar
        </Button>
      </form>

      {confirmDelete && <DeleteConfirmation name={`o conteúdo “${confirmDelete.titulo}”`}
        onClose={() => setConfirmDelete(null)} onConfirm={() => void excluirConteudo(confirmDelete)} />}
      {categoriaError && <StatusNotice variant="info">{categoriaError}</StatusNotice>}
      {actionMessage && <StatusNotice variant="success">{actionMessage}</StatusNotice>}
      {actionError && <StatusNotice variant="error">{actionError}</StatusNotice>}

      {state.status === "loading" && <Loading label="Carregando conteúdos..." />}
      {state.status === "error" && <div className="grid gap-3"><EmptyState title="Não foi possível carregar" description={state.message} />
        <Button type="button" variant="secondary" onClick={() => void loadConteudos(1)}>Tentar novamente</Button></div>}
      {state.status === "ready" && conteudos.length === 0 && (
        <EmptyState title="Nenhum conteúdo encontrado" description="Limpe os filtros ou crie uma nova formação para começar o catálogo." />
      )}

      {conteudos.length > 0 && (
        <div className="admin-list-panel">
          {conteudos.map((conteudo) => (
            <div key={conteudo.id} className="admin-list-row grid gap-3 border-b border-gray-100 p-5 last:border-0 md:grid-cols-[1fr_120px_120px_300px] md:items-center">
              <div className="min-w-0">
                <strong className="block break-words text-[#004B87]">{conteudo.titulo}</strong>
                <p className="mt-1 text-sm text-gray-500">{conteudo.categoria?.nome ?? "Sem categoria"}</p>
              </div>
              <Badge>{conteudo.tipoLabel ?? conteudo.tipo}</Badge>
              <span className="text-sm font-semibold text-gray-500 dark:text-slate-300">{conteudo.publicado ? "Publicado" : "Rascunho"}</span>
              <div className="admin-actions flex flex-wrap gap-2 md:justify-end">
                <Button
                  type="button"
                  variant={conteudo.publicado ? "secondary" : "gold"}
                  disabled={busy} loading={publishingId === conteudo.id}
                  loadingLabel="Atualizando"
                  onClick={() => togglePublicacao(conteudo)}
                >
                  {conteudo.publicado ? "Despublicar" : "Publicar"}
                </Button>
                <LinkButton href={`/admin/conteudos/${conteudo.id}/editar`} variant="secondary">
                  Editar
                </LinkButton>
                <Button
                  type="button"
                  variant="danger"
                  disabled={busy} loading={deletingId === conteudo.id}
                  loadingLabel="Excluindo"
                  onClick={() => setConfirmDelete(conteudo)}
                >
                  Excluir
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {state.status === "ready" && state.page.totalPaginas > 1 && (
        <div className="admin-actions flex flex-wrap items-center justify-center gap-3">
          <Button type="button" variant="secondary" disabled={state.page.pagina <= 1} onClick={() => loadConteudos(state.page.pagina - 1)}>
            Anterior
          </Button>
          <span className="admin-pagination-label text-sm font-bold text-gray-500">
            Página {state.page.pagina} de {state.page.totalPaginas}
          </span>
          <Button type="button" variant="secondary" disabled={state.page.pagina >= state.page.totalPaginas} onClick={() => loadConteudos(state.page.pagina + 1)}>
            Próxima
          </Button>
        </div>
      )}
    </div>
  );
}
