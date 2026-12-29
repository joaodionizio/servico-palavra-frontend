"use client";

import { useEffect, useRef, useState } from "react";
import { formationListHref, initialFormationQuery, readFormationQuery, type FormationQuery } from "@/lib/formationNavigation";
import { ContentCard } from "@/components/conteudos/ContentCard";
import { ContentFilters } from "@/components/conteudos/ContentFilters";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { listCategoriasConteudo } from "@/services/categoryService";
import { listConteudos } from "@/services/contentService";
import type { CategoriaConteudo, Conteudo, ConteudoPage, TipoConteudo } from "@/types/conteudo";

type FormacoesState =
  | { status: "loading"; page: null; message?: never }
  | { status: "ready"; page: ConteudoPage; message?: never }
  | { status: "error"; page: null; message: string };

type CategoriasState =
  | { status: "loading"; categorias: CategoriaConteudo[]; message?: never }
  | { status: "ready"; categorias: CategoriaConteudo[]; message?: never }
  | { status: "error"; categorias: CategoriaConteudo[]; message: string };

function FormationGridSkeleton() {
  return (
    <div role="status" aria-label="Carregando formações" className="formation-grid grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
      {[0, 1, 2].map(item => (
        <div key={item} className="sp-content-skeleton" aria-hidden="true">
          <div className="sp-skeleton sp-content-skeleton-cover" />
          <div className="sp-skeleton sp-skeleton-line" />
          <div className="sp-skeleton sp-skeleton-bar" />
        </div>
      ))}
    </div>
  );
}

function fetchFormacoesPage({ busca, categoriaSlug, tipo, pagina }: FormationQuery) {
  return listConteudos({
    busca,
    categoriaSlug: categoriaSlug === "todas" ? "" : categoriaSlug,
    tipo,
    pagina,
    tamanhoPagina: 12
  });
}

export function FormacoesContent() {
  const [busca, setBusca] = useState("");
  const [categoriaSlug, setCategoriaSlug] = useState("todas");
  const [tipo, setTipo] = useState<TipoConteudo | "">("");
  const [pagina, setPagina] = useState(1);
  const [state, setState] = useState<FormacoesState>({ status: "loading", page: null });
  const [categoriasState, setCategoriasState] = useState<CategoriasState>({ status: "loading", categorias: [] });

  const applied = useRef<FormationQuery>(initialFormationQuery);
  const requestVersion = useRef(0);
  const loadingMore = useRef(false);
  const [morePending, setMorePending] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [returnHref, setReturnHref] = useState("/app/formacoes");

  async function loadFormacoes(query: FormationQuery, append = false, updateUrl = true) {
    if (append && loadingMore.current) return;
    const version = ++requestVersion.current;
    if (append) {
      loadingMore.current = true;
      setMorePending(true);
    } else {
      loadingMore.current = false;
      setMorePending(false);
      setState({ status: "loading", page: null });
    }
    setMoreError(false);
    try {
      let page = await fetchFormacoesPage(!updateUrl && query.pagina > 1 ? { ...query, pagina: 1 } : query);
      if (!updateUrl && query.pagina > 1) {
        const last = Math.min(query.pagina, page.totalPaginas);
        for (let index = 2; index <= last && version === requestVersion.current; index++) {
          const next = await fetchFormacoesPage({ ...query, pagina: index });
          page = { ...next, itens: [...page.itens, ...next.itens] };
        }
        query = { ...query, pagina: Math.max(1, last) };
      }
      if (version !== requestVersion.current) return;
      applied.current = query;
      setPagina(query.pagina);
      const href = formationListHref(query);
      setReturnHref(href);
      if (updateUrl) window.history.replaceState(null, "", href);
      setState(current => append && current.status === "ready"
        ? { status: "ready", page: { ...page, itens: [...current.page.itens, ...page.itens.filter(item => !current.page.itens.some(existing => existing.id === item.id))] } }
        : { status: "ready", page });
    } catch {
      if (version !== requestVersion.current) return;
      if (append) setMoreError(true);
      else setState({ status: "error", page: null, message: "Não foi possível carregar as formações agora." });
    } finally {
      if (version === requestVersion.current) {
        loadingMore.current = false;
        setMorePending(false);
      }
    }
  }

  useEffect(() => {
    let active = true;
    const version = requestVersion;
    void Promise.resolve().then(() => {
      if (!active) return;
      const query = readFormationQuery(window.location.search);
      setBusca(query.busca);
      setCategoriaSlug(query.categoriaSlug);
      setTipo(query.tipo);
      void loadFormacoes(query, false, false);
    });
    return () => { active = false; version.current++; };
  }, []);

  useEffect(() => {
    async function loadCategorias() {
      try {
        const categorias = await listCategoriasConteudo();
        setCategoriasState({ status: "ready", categorias });
      } catch {
        setCategoriasState({
          status: "error",
          categorias: [],
          message: "Não foi possível carregar as categorias agora."
        });
      }
    }

    void loadCategorias();
  }, []);

  const conteudos: Conteudo[] = state.status === "ready" ? state.page.itens : [];
  const hasMore = state.status === "ready" && state.page.pagina < state.page.totalPaginas;

  return (
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
      <section className="formation-hero relative overflow-hidden rounded-[var(--sp-radius-hero)] bg-[#003A70] p-6 text-white shadow-xl shadow-blue-950/10 sm:p-8 md:p-12 dark:bg-[#061D33]">
        <div className="formation-sculpture" aria-hidden="true"><i /><i /><i /></div>
        <div className="relative z-10 max-w-2xl">
          <p className="text-sm font-bold uppercase tracking-widest text-[#FFCC00]">Formação</p>
          <h1 className="mt-3 text-4xl font-black tracking-[-.05em] text-white sm:text-5xl md:text-7xl">Formações</h1>
          <p className="mt-4 max-w-xl text-white/75">Conteúdos bíblicos e espirituais para sua caminhada de formação.</p>
        </div>
      </section>

      <ContentFilters
        busca={busca}
        categoriaSlug={categoriaSlug}
        tipo={tipo}
        categorias={categoriasState.categorias}
        loading={state.status === "loading"}
        categoriasLoading={categoriasState.status === "loading"}
        categoriasError={categoriasState.status === "error" ? categoriasState.message : ""}
        onBuscaChange={setBusca}
        onCategoriaChange={setCategoriaSlug}
        onTipoChange={setTipo}
        onSubmit={() => void loadFormacoes({ busca, categoriaSlug, tipo, pagina: 1 })}
      />

      {categoriasState.status === "error" && <p role="status" className="text-sm font-semibold text-yellow-700 dark:text-yellow-300">{categoriasState.message}</p>}

      {state.status === "loading" && <FormationGridSkeleton />}
      {state.status === "error" && <>
        <EmptyState title="Não foi possível carregar" description={`${state.message} Tente novamente ou ajuste os filtros.`} />
        <Button onClick={() => void loadFormacoes({ busca, categoriaSlug, tipo, pagina: 1 })}>Tentar novamente</Button>
      </>}
      {state.status === "ready" && conteudos.length === 0 && (
        <EmptyState title="Nenhuma formação encontrada" description="Remova filtros, tente outra busca ou aguarde novas formações publicadas." />
      )}

      {conteudos.length > 0 && (
        <div className="formation-grid grid gap-4 sm:grid-cols-2 sm:gap-6 xl:grid-cols-3">
          {conteudos.map((conteudo) => (
            <ContentCard key={conteudo.id} conteudo={conteudo} returnHref={returnHref} />
          ))}
        </div>
      )}

      {moreError && <p role="alert">Não foi possível carregar mais formações. Tente novamente.</p>}
      {hasMore && (
        <div className="flex justify-center">
          <Button type="button" disabled={morePending} onClick={() => void loadFormacoes({ ...applied.current, pagina: pagina + 1 }, true)} className="w-full sm:w-auto">
            {morePending ? "Carregando..." : "Carregar mais"}
          </Button>
        </div>
      )}
    </div>
  );
}
