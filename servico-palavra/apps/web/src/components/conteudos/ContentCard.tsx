"use client";

import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { getConteudoThumbnailUrl } from "@/lib/youtube";
import { VisualArtwork } from "@/components/ui/VisualArtwork";
import { isBundledVisualArtwork } from "@/lib/visualArtwork";
import { favoritarConteudo, desfavoritarConteudo } from "@/services/contentService";
import type { Conteudo } from "@/types/conteudo";

export function ContentCard({ conteudo, onFavoriteChange, returnHref }: { conteudo: Conteudo; onFavoriteChange?: (id: string, favorito: boolean) => void; returnHref?: string }) {
  const thumbnailUrl = getConteudoThumbnailUrl(conteudo);
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState<string | null>(null);
  const showThumbnail = Boolean(thumbnailUrl && failedThumbnailUrl !== thumbnailUrl);
  const [favorite, setFavorite] = useState(Boolean(conteudo.favorito));
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    function syncFavorite(event: Event) {
      const detail = (event as CustomEvent<{ id: string; favorito: boolean }>).detail;
      if (detail.id === conteudo.id) setFavorite(detail.favorito);
    }
    window.addEventListener("sp-favorite-change", syncFavorite);
    return () => window.removeEventListener("sp-favorite-change", syncFavorite);
  }, [conteudo.id]);

  async function toggleFavorite() {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setNotice(null);
    const next = !favorite;
    try {
      if (next) await favoritarConteudo(conteudo.id);
      else await desfavoritarConteudo(conteudo.id);
      setFavorite(next);
      setNotice({ text: next ? "Adicionado aos favoritos." : "Removido dos favoritos." });
      window.dispatchEvent(new CustomEvent("sp-favorite-change", { detail: { id: conteudo.id, favorito: next } }));
      onFavoriteChange?.(conteudo.id, next);
    } catch {
      setNotice({ text: "Não foi possível atualizar o favorito agora.", error: true });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <Card className="content-card sp-content-card">
      <div className="sp-content-cover">
        {showThumbnail && isBundledVisualArtwork(thumbnailUrl) ? <VisualArtwork title={conteudo.titulo} src={thumbnailUrl} /> : showThumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbnailUrl!} loading="lazy" decoding="async" alt="" onError={() => setFailedThumbnailUrl(thumbnailUrl)} />
        ) : <VisualArtwork title={conteudo.titulo} />}
      </div>
      <div className="sp-content-card-body">
        {conteudo.categoria && <Badge>{conteudo.categoria.nome}</Badge>}
        <h3>{conteudo.titulo}</h3>
        <p>{conteudo.resumo || conteudo.descricao}</p>
        <small>{conteudo.tipoLabel ?? conteudo.tipo}{conteudo.origemLabel ? ` · ${conteudo.origemLabel}` : ""}{conteudo.duracao ? ` · ${conteudo.duracao}` : ""}</small>
        <div className="sp-card-actions">
          <LinkButton href={`/app/formacoes/${encodeURIComponent(conteudo.slug)}${returnHref ? `?retorno=${encodeURIComponent(returnHref)}` : ""}`} variant="secondary">Ver formação <Icon name="right" /></LinkButton>
          <Button type="button" variant="ghost" aria-label={`${favorite ? "Remover favorito" : "Favoritar"}: ${conteudo.titulo}`} aria-pressed={favorite} disabled={pending} onClick={() => void toggleFavorite()}>
            <Icon name="heart" filled={favorite} />
          </Button>
        </div>
        {notice && <p role={notice.error ? "alert" : "status"}>{notice.text}</p>}
      </div>
    </Card>
  );
}
