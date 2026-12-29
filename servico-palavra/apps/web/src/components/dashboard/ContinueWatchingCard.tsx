"use client";

import { useState } from "react";
import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Progress } from "@/components/ui/Progress";
import { VisualArtwork } from "@/components/ui/VisualArtwork";
import { isBundledVisualArtwork } from "@/lib/visualArtwork";
import { getConteudoThumbnailUrl } from "@/lib/youtube";
import type { Conteudo } from "@/types/conteudo";

export function ContinueWatchingCard({ conteudo }: { conteudo: Conteudo & { progresso?: number } }) {
  const thumbnailUrl = getConteudoThumbnailUrl(conteudo);
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState<string | null>(null);
  const showThumbnail = Boolean(thumbnailUrl && failedThumbnailUrl !== thumbnailUrl);
  const progress = Math.max(0, Math.min(100, conteudo.progresso ?? 0));

  return (
    <section className="sp-continue-card">
      <div className="sp-continue-art">
        {showThumbnail && isBundledVisualArtwork(thumbnailUrl) ? <VisualArtwork title={conteudo.titulo} src={thumbnailUrl} sizes="(max-width: 679px) 35vw, 25vw" /> : showThumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbnailUrl!} alt="" onError={() => setFailedThumbnailUrl(thumbnailUrl)} />
        ) : <VisualArtwork title={conteudo.titulo} sizes="(max-width: 679px) 35vw, 25vw" />}
      </div>
      <div className="sp-continue-content">
        <p className="sp-card-kicker">Continuar formação</p>
        <h3>{conteudo.titulo}</h3>
        {progress > 0 && <div className="sp-continue-progress"><span>{Math.round(progress)}% concluído</span><Progress value={progress} label="Progresso da formação" /></div>}
        <LinkButton href={`/app/formacoes/${encodeURIComponent(conteudo.slug)}`} variant="secondary">Retomar <Icon name="play" /></LinkButton>
      </div>
    </section>
  );
}
