/** Ilustrações decorativas presentes no protótipo V14 aprovado. */
export function getVisualArtwork(title: string) {
  const normalized = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (normalized.includes("oracao")) return "/visual/v14-oracao.jpg";
  if (normalized.includes("palavra na vida")) return "/visual/v14-palavra.jpg";
  return "/visual/v14-estudo.jpg";
}

/** Only the bundled illustrations have local, matching AVIF variants. */
export function isBundledVisualArtwork(src: string | null): src is string {
  return src !== null && /^\/visual\/v14-(biblia|estudo|oracao|palavra)\.jpg$/.test(src);
}
