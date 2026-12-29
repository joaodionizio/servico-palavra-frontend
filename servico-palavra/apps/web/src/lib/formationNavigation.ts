import type { TipoConteudo } from "@/types/conteudo";

export type FormationQuery = { busca: string; categoriaSlug: string; tipo: TipoConteudo | ""; pagina: number };
export const initialFormationQuery: FormationQuery = { busca: "", categoriaSlug: "todas", tipo: "", pagina: 1 };
const types: string[] = ["video", "audio", "documento", "link", "texto"];

export function readFormationQuery(search: string): FormationQuery {
  const params = new URLSearchParams(search);
  const tipo = params.get("tipo") ?? "";
  const page = Number(params.get("pagina") ?? 1);
  return {
    busca: params.get("busca") ?? "",
    categoriaSlug: params.get("categoria") || "todas",
    tipo: types.includes(tipo) ? tipo as TipoConteudo : "",
    pagina: Number.isSafeInteger(page) && page > 0 ? page : 1
  };
}

export function formationListHref(query: FormationQuery) {
  const params = new URLSearchParams();
  if (query.busca) params.set("busca", query.busca);
  if (query.categoriaSlug !== "todas") params.set("categoria", query.categoriaSlug);
  if (query.tipo) params.set("tipo", query.tipo);
  if (query.pagina > 1) params.set("pagina", String(query.pagina));
  const search = params.toString();
  return "/app/formacoes" + (search ? "?" + search : "");
}

export function safeFormationReturn(value: string | string[] | undefined) {
  if (typeof value !== "string" || /[\r\n\\#]/.test(value)) return "/app/formacoes";
  const [path, search = ""] = value.split("?", 2);
  if (path === "/app/favoritos" && !search) return path;
  if (path !== "/app/formacoes") return "/app/formacoes";
  return formationListHref(readFormationQuery(search));
}
