"use client";

import { useEffect, useRef, useState } from "react";
import { ContentPlayer } from "@/components/conteudos/ContentPlayer";
import { MaterialSupportList } from "@/components/conteudos/MaterialSupportList";
import { Badge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { EmptyState } from "@/components/ui/EmptyState";
import { Loading } from "@/components/ui/Loading";
import {
  concluirConteudo,
  desmarcarConclusaoConteudo,
  desfavoritarConteudo,
  favoritarConteudo,
  getConteudoBySlug
} from "@/services/contentService";
import type { Conteudo } from "@/types/conteudo";

type FormacaoDetailState =
  | { status: "loading"; conteudo: null; message?: never }
  | { status: "ready"; conteudo: Conteudo; message?: never }
  | { status: "error"; conteudo: null; message: string };

export function FormacaoDetailContent({ slug, returnHref }: { slug: string; returnHref: string }) {
  const [state, setState] = useState<FormacaoDetailState>({ status: "loading", conteudo: null });
  const [notice, setNotice] = useState<{ message: string; variant: "success" | "error"; action?: "favorito" | "conclusao" } | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);

  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const conteudo = await getConteudoBySlug(slug);
        if (current) setState({ status: "ready", conteudo });
      } catch {
        if (current) setState({ status: "error", conteudo: null, message: "Não foi possível carregar esta formação." });
      }
    }
    void load();
    return () => { current = false; };
  }, [slug]);

  async function toggleAction(action: "favorito" | "conclusao", undo = false) {
    if (state.status !== "ready" || pendingRef.current) return;
    const previous = state.conteudo;
    const isFavorite = action === "favorito";
    const next = isFavorite ? !previous.favorito : !previous.concluido;
    pendingRef.current = true;
    setPending(true);
    setNotice(null);
    setState({ status: "ready", conteudo: { ...previous, [isFavorite ? "favorito" : "concluido"]: next } });
    try {
      if (isFavorite) {
        if (next) await favoritarConteudo(previous.id);
        else await desfavoritarConteudo(previous.id);
      } else {
        if (next) await concluirConteudo(previous.id);
        else await desmarcarConclusaoConteudo(previous.id);
      }
      const message = isFavorite ? (next ? "Adicionado aos favoritos." : "Removido dos favoritos.")
        : (next ? "Formação concluída." : "Conclusão desfeita.");
      setNotice({ message, variant: "success", action: undo ? undefined : action });
    } catch {
      setState({ status: "ready", conteudo: previous });
      setNotice({ message: isFavorite ? "Não foi possível atualizar o favorito agora." : "Não foi possível atualizar a conclusão agora.", variant: "error" });
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  if (state.status === "loading") {
    return (
      <div className="mx-auto max-w-5xl">
        <Loading label="Carregando formação..." />
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="mx-auto max-w-5xl">
        <EmptyState title="Formação indisponível" description={state.message} />
      </div>
    );
  }

  const conteudo = state.conteudo;

  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <LinkButton href={returnHref} variant="ghost" className="justify-self-start">{returnHref === "/app/favoritos" ? "Voltar aos favoritos" : "Voltar às formações"}</LinkButton>
      <div className="content-detail-stage relative overflow-hidden rounded-[2rem] bg-[#003A70] p-8 text-white shadow-xl md:p-12">
        <div className="content-detail-light" aria-hidden="true" />
        <div className="relative z-10">
        <div className="flex flex-wrap items-center gap-3">
          {conteudo.categoria && <Badge>{conteudo.categoria.nome}</Badge>}
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white/65">{conteudo.tipoLabel ?? conteudo.tipo}</span>
          {conteudo.origemLabel && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white/65">{conteudo.origemLabel}</span>}
          {conteudo.duracao && <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white/65">{conteudo.duracao}</span>}
        </div>
        <h1 className="mt-5 max-w-4xl text-4xl font-black tracking-[-.045em] text-white md:text-6xl">{conteudo.titulo}</h1>
        <p className="mt-5 max-w-3xl leading-7 text-white/60">{conteudo.descricao}</p>
        </div>
      </div>

      <ContentPlayer conteudo={conteudo} />

      <div className="sp-detail-actions">
        <Button type="button" variant={conteudo.favorito ? "gold" : "secondary"} aria-pressed={Boolean(conteudo.favorito)} disabled={pending} onClick={() => void toggleAction("favorito")}>
          <Icon name="heart" filled={Boolean(conteudo.favorito)} /> {conteudo.favorito ? "Remover favorito" : "Favoritar"}
        </Button>
        <Button type="button" aria-pressed={Boolean(conteudo.concluido)} disabled={pending} onClick={() => void toggleAction("conclusao")}>
          <Icon name="check" /> {conteudo.concluido ? "Desmarcar conclusão" : "Marcar como concluído"}
        </Button>
      </div>
      {notice && <StatusNotice variant={notice.variant}>
        <span>{notice.message}</span>
        {notice.action && <button className="sp-undo" type="button" disabled={pending} onClick={() => void toggleAction(notice.action!, true)}>Desfazer</button>}
      </StatusNotice>}

      <MaterialSupportList materiais={conteudo.materiais} />
    </div>
  );
}
