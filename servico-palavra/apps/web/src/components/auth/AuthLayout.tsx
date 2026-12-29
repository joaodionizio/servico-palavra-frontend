import type { ReactNode } from "react";
import "./auth-experience.css";

const photos = {
  avif: [
    "/auth-assets/sentinelas-480-dc2971000d1c.avif 480w",
    "/auth-assets/sentinelas-768-40f2061247f5.avif 768w",
    "/auth-assets/sentinelas-832-e8af644af2ce.avif 832w",
    "/auth-assets/sentinelas-960-de015f7ea0f1.avif 960w",
    "/auth-assets/sentinelas-1200-d2c926cd7165.avif 1200w"
  ].join(", "),
  webp: [
    "/auth-assets/sentinelas-480-7cf0d2271e0a.webp 480w",
    "/auth-assets/sentinelas-768-9f31f241f8c1.webp 768w",
    "/auth-assets/sentinelas-832-343cc905a639.webp 832w",
    "/auth-assets/sentinelas-960-cf2d6e6df0b4.webp 960w",
    "/auth-assets/sentinelas-1200-13479b9bb3e9.webp 1200w"
  ].join(", ")
};
// Limita a transferência em celulares densos sem recortar a foto no refluxo.
const denseMobileAvif = photos.avif.split(", ").slice(0, -1).join(", ");
const photoSizes = "(min-width: 900px) 54vw, 100vw";
const fallbackWebp = [
  "/auth-assets/sentinelas-480-7cf0d2271e0a.webp 480w",
  "/auth-assets/sentinelas-640-d41678c18b37.webp 640w",
  "/auth-assets/sentinelas-768-7e2573a00db1.webp 768w",
  "/auth-assets/sentinelas-832-343cc905a639.webp 832w",
  "/auth-assets/sentinelas-960-cf2d6e6df0b4.webp 960w",
  "/auth-assets/sentinelas-1200-13479b9bb3e9.webp 1200w"
].join(", ");
const fallbackWebpSizes = "(min-width: 900px) 53vw, (min-resolution: 2.75dppx) 59vw, (min-resolution: 2.5dppx) 70vw, 89vw";
const logo = "/auth-assets/emblema-da9790294341.png";

type AuthLayoutProps = {
  variant: "login" | "register" | "recovery";
  children: ReactNode;
};

export function AuthLayout({ variant, children }: AuthLayoutProps) {
  const register = variant === "register";
  const recovery = variant === "recovery";

  return (
    <main className={`auth-experience auth-experience--${variant}`}>
      <section className="auth-visual" aria-label="Serviço da Palavra">
        {/* O navegador escolhe uma única imagem conforme formato, largura e densidade. */}
        <picture className="auth-photo-frame">
          <source media="(max-width: 599px) and (min-resolution: 2.5dppx)" type="image/avif" srcSet={denseMobileAvif} sizes={photoSizes} />
          <source type="image/avif" srcSet={photos.avif} sizes={photoSizes} />
          {/* O WebP só é escolhido se o navegador não aceitar AVIF. */}
          <source
            media="(max-width: 599px) and (min-resolution: 1.5dppx), (min-width: 900px) and (max-resolution: 1.49dppx)"
            type="image/webp"
            srcSet={fallbackWebp}
            sizes={fallbackWebpSizes}
          />
          <img
            className="auth-photo"
            src="/auth-assets/sentinelas-1200-13479b9bb3e9.webp"
            srcSet={photos.webp}
            sizes={photoSizes}
            width="1200"
            height="1600"
            alt=""
            fetchPriority="high"
            decoding="async"
          />
        </picture>
        <div className="auth-film" aria-hidden="true" />
        <p className="auth-wordmark">Sentinelas <em>da Manhã</em></p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="auth-emblem" src={logo} width="160" height="134" alt="" />
        <div className="auth-brand-copy">
          <h1>{register ? <>Serviço da <span>Palavra</span></> : <><span className="auth-title-uppercase">Serviço</span> <em>da Palavra</em></>}</h1>
          <p className="auth-mission">
            {register
              ? "Crie sua conta para acompanhar formações, favoritos, progresso e plano bíblico."
              : recovery
                ? "Sua caminhada de formação bíblica e espiritual em um só lugar."
                : "Acompanhe formações, favoritos, progresso e sua caminhada espiritual em um só lugar."}
          </p>
        </div>
        <p className="auth-quote">
          {register
            ? "“Tua palavra é lâmpada para os meus pés e luz para o meu caminho.”"
            : "“Ignorar as Escrituras é ignorar Cristo.” — São Jerônimo"}
        </p>
      </section>
      <section className="auth-area" aria-label={register ? "Cadastro" : recovery ? "Recuperação de senha" : "Acesso à conta"}>
        <div className="auth-card">{children}</div>
      </section>
    </main>
  );
}
