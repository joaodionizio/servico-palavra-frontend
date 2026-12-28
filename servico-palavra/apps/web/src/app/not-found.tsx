export const metadata = { title: "Página não encontrada | Serviço da Palavra" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--sp-canvas)] px-5 py-10 text-center text-[var(--sp-text)]">
      <section aria-labelledby="missing-title" className="w-full max-w-lg rounded-[var(--sp-radius-hero)] border border-[var(--sp-border)] bg-[var(--sp-surface)] px-6 py-12 sm:px-12">
        <span role="img" aria-label="Sentinelas da Manhã" className="mx-auto block h-20 w-24 bg-[url('/sentinelas-96.png')] bg-contain bg-center bg-no-repeat" />
        <p className="mt-4 font-bold text-[var(--sp-brand)]">Serviço da Palavra</p>
        <p className="mt-8 inline-block rounded-full bg-[#ffcc00] px-4 py-1 font-bold text-[#003366]">Erro 404</p>
        <h1 id="missing-title" className="mt-4 font-[family-name:var(--sp-font-display)] text-3xl font-bold">Página não encontrada</h1>
        <p className="my-6 text-[var(--sp-text-muted)]">Confira o endereço ou volte ao início para continuar sua caminhada.</p>
        <a href="/app" className="ui-control ui-button-primary inline-flex items-center justify-center px-5 py-3 text-sm font-bold">
          Voltar ao início
        </a>
      </section>
    </main>
  );
}
