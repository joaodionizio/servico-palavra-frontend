import { safeFormationReturn } from "@/lib/formationNavigation";
import { FormacaoDetailContent } from "@/components/conteudos/FormacaoDetailContent";

export default async function FormacaoDetailPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ retorno?: string | string[] }> }) {
  const { slug } = await params;
  const retorno = safeFormationReturn((await searchParams).retorno);
  return <FormacaoDetailContent key={slug} slug={slug} returnHref={retorno} />;
}
