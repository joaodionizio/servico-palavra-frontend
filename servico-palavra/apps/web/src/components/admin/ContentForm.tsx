"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { StatusNotice } from "@/components/ui/StatusNotice";
import { Button, LinkButton } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input } from "@/components/ui/Input";
import { ApiError } from "@/lib/api";
import {
  createAdminConteudo,
  getAdminConteudo,
  getOrigemConteudoNumber,
  getTipoConteudoNumber,
  getTipoMaterialApoioNumber,
  ORIGEM_CONTEUDO_OPTIONS,
  TIPO_CONTEUDO_OPTIONS,
  TIPO_MATERIAL_APOIO_OPTIONS,
  updateAdminConteudo
} from "@/services/adminContentService";
import type { AdminConteudoPayload, AdminMaterialApoioPayload } from "@/services/adminContentService";
import { listAdminCategorias } from "@/services/adminCategoryService";
import type { AdminMaterialApoio, CategoriaConteudo } from "@/types/conteudo";

type ContentFormProps = {
  mode?: "create" | "edit";
  conteudoId?: string;
};

type MaterialForm = {
  titulo: string;
  descricao: string;
  tipo: string;
  url: string;
};

const initialForm = {
  titulo: "",
  descricao: "",
  resumo: "",
  tipo: "1",
  origem: "1",
  url: "",
  urlThumbnail: "",
  duracaoMinutos: "",
  categoriaConteudoId: "",
  destaque: false,
  ordem: ""
};

const emptyMaterial: MaterialForm = {
  titulo: "",
  descricao: "",
  tipo: "1",
  url: ""
};

function isCategoriaNaoEncontrada(message: string) {
  const normalized = message
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  return normalized.includes("categoria") && normalized.includes("nao encontrada");
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 409) {
    return "O conteúdo foi alterado ou está em conflito. Suas edições foram preservadas. Confira os dados antes de salvar novamente.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Você não tem permissão para gerenciar conteúdos.";
  }

  if (error instanceof Error && error.message) {
    if (isCategoriaNaoEncontrada(error.message)) {
      return "Categoria não encontrada. Escolha uma categoria existente ou mantenha a opção Sem categoria.";
    }

    return error.message;
  }

  return "Não foi possível salvar o conteúdo. Verifique os dados e tente novamente.";
}

function toMaterialForm(material: AdminMaterialApoio): MaterialForm {
  return {
    titulo: material.titulo,
    descricao: material.descricao ?? "",
    tipo: String(getTipoMaterialApoioNumber(material.tipo)),
    url: material.url
  };
}

function buildMaterialPayload(material: MaterialForm): AdminMaterialApoioPayload | null {
  if (!material.titulo.trim() && !material.url.trim()) {
    return null;
  }

  return {
    titulo: material.titulo.trim(),
    descricao: material.descricao.trim() || undefined,
    tipo: Number(material.tipo),
    url: material.url.trim()
  };
}

export function ContentForm({ mode = "create", conteudoId }: ContentFormProps) {
  const router = useRouter();
  const [form, setForm] = useState(initialForm);
  const [categorias, setCategorias] = useState<CategoriaConteudo[]>([]);
  const [materiais, setMateriais] = useState<MaterialForm[]>([]);
  const [materiaisTouched, setMateriaisTouched] = useState(mode === "create");
  const [loading, setLoading] = useState(mode === "edit");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [loaded, setLoaded] = useState(mode === "create");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadCategorias() {
      try {
        const nextCategorias = await listAdminCategorias();

        if (active) {
          setCategorias(nextCategorias);
        }
      } catch (currentError) {
        if (active) {
          setError(getErrorMessage(currentError));
        }
      }
    }

    void loadCategorias();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (mode !== "edit" || !conteudoId) {
      return;
    }

    let active = true;
    const id = conteudoId;

    async function loadConteudo() {
      setLoading(true);
      setLoaded(false);
      setError("");

      try {
        const conteudo = await getAdminConteudo(id);

        if (!active) {
          return;
        }

        setForm({
          titulo: conteudo.titulo,
          descricao: conteudo.descricao,
          resumo: conteudo.resumo ?? "",
          tipo: String(getTipoConteudoNumber(conteudo.tipo)),
          origem: String(conteudo.origem ? getOrigemConteudoNumber(conteudo.origem) : 3),
          url: conteudo.url ?? "",
          urlThumbnail: conteudo.urlThumbnail ?? "",
          duracaoMinutos: conteudo.duracaoMinutos ? String(conteudo.duracaoMinutos) : "",
          categoriaConteudoId: conteudo.categoriaConteudoId || conteudo.categoria?.id || "",
          destaque: conteudo.destaque ?? false,
          ordem: String(conteudo.ordem ?? 0)
        });
        setMateriais((conteudo.materiais ?? []).map(toMaterialForm));
        setMateriaisTouched(false);
        setLoaded(true);
      } catch (currentError) {
        if (active) {
          setError(getErrorMessage(currentError));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadConteudo();

    return () => {
      active = false;
    };
  }, [conteudoId, mode]);

  function updateField(field: keyof typeof initialForm, value: string | boolean) {
    setForm((current) => ({ ...current, [field]: value }));
    setMessage("");
  }

  function updateMaterial(index: number, field: keyof MaterialForm, value: string | boolean) {
    setMateriaisTouched(true);
    setMateriais((current) => current.map((material, materialIndex) => (materialIndex === index ? { ...material, [field]: value } : material)));
  }

  function addMaterial() {
    setMateriaisTouched(true);
    setMateriais((current) => [...current, { ...emptyMaterial }]);
  }

  function removeMaterial(index: number) {
    setMateriaisTouched(true);
    setMateriais((current) => current.filter((_, materialIndex) => materialIndex !== index));
  }

  function buildPayload(options: { draft?: boolean } = {}): AdminConteudoPayload {
    const payload: AdminConteudoPayload = {
      titulo: form.titulo.trim(),
      descricao: form.descricao.trim() || undefined,
      resumo: form.resumo.trim() || undefined,
      tipo: Number(form.tipo),
      origem: Number(form.origem),
      url: form.url.trim(),
      urlThumbnail: form.urlThumbnail.trim() || undefined,
      duracaoMinutos: form.duracaoMinutos ? Number(form.duracaoMinutos) : undefined,
      ordem: form.ordem ? Number(form.ordem) || 0 : undefined
    };

    if (form.destaque || mode === "edit") {
      payload.destaque = form.destaque;
    }

    if (form.categoriaConteudoId) {
      payload.categoriaConteudoId = form.categoriaConteudoId;
    } else if (mode === "edit") {
      payload.categoriaConteudoId = null;
    }

    if (mode === "create" && options.draft) {
      payload.publicado = false;
    }

    const materiaisPayload = materiais.map(buildMaterialPayload).filter((material): material is AdminMaterialApoioPayload => Boolean(material));

    if ((mode === "create" && materiaisPayload.length > 0) || (mode === "edit" && materiaisTouched)) {
      payload.materiaisApoio = materiaisPayload;
    }

    return payload;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || !loaded) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const submitter = (event.nativeEvent as SubmitEvent).submitter;
      const draft = submitter instanceof HTMLButtonElement && submitter.value === "draft";
      const payload = buildPayload({ draft });

      if (mode === "edit" && conteudoId) {
        await updateAdminConteudo(conteudoId, payload);
        setMateriaisTouched(false);
        setMessage("Conteúdo atualizado com sucesso.");
      } else {
        const created = await createAdminConteudo(payload);
        router.push(`/admin/conteudos/${created.id}/editar`);
      }
    } catch (currentError) {
      setError(getErrorMessage(currentError));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="rounded-2xl border border-gray-100 bg-white p-8 text-center font-bold text-[#004B87] shadow-sm">Carregando conteúdo...</div>;
  }

  if (mode === "edit" && !loaded) {
    return <div className="grid gap-4"><StatusNotice variant="error">{error || "Não foi possível carregar o conteúdo."}</StatusNotice>
      <Button type="button" variant="secondary" onClick={() => window.location.reload()}>Tentar novamente</Button>
      <LinkButton href="/admin/conteudos" variant="secondary">Voltar</LinkButton></div>;
  }

  return (
    <form className="grid gap-6 rounded-[2rem] border border-slate-200/70 bg-[#FDFDFB] p-8 shadow-sm md:p-10" onSubmit={handleSubmit}>
      {error && <StatusNotice variant="error">{error}</StatusNotice>}
      {message && <StatusNotice variant="success">{message}</StatusNotice>}

      <fieldset disabled={saving} className="contents">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm font-bold text-gray-600 md:col-span-2">
          Título <span className="text-xs font-semibold text-[#004B87]">Obrigatório</span>
          <input value={form.titulo} onChange={(event) => updateField("titulo", event.target.value)} required className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
        </label>
        <label className="grid gap-2 text-sm font-bold text-gray-600 md:col-span-2">
          URL do conteúdo <span className="text-xs font-semibold text-[#004B87]">Obrigatório</span>
          <input type="url" value={form.url} onChange={(event) => updateField("url", event.target.value)} required className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
        </label>
        <label className="grid gap-2 text-sm font-bold text-gray-600">
          Tipo <span className="text-xs font-semibold text-[#004B87]">Obrigatório</span>
          <select value={form.tipo} onChange={(event) => updateField("tipo", event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10">
            {TIPO_CONTEUDO_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-bold text-gray-600">
          Origem <span className="text-xs font-semibold text-[#004B87]">Obrigatório</span>
          <select value={form.origem} onChange={(event) => updateField("origem", event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10">
            {ORIGEM_CONTEUDO_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section className="grid gap-4 border-t border-gray-100 pt-6">
        <div>
          <h2 className="text-xl font-black text-[#004B87]">Informações opcionais</h2>
          <p className="mt-1 text-sm text-gray-500">Use estes campos apenas quando fizerem sentido para a formação.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2 text-sm font-bold text-gray-600 md:col-span-2">
            Descrição <span className="text-xs font-semibold text-gray-400">Opcional</span>
            <textarea value={form.descricao} onChange={(event) => updateField("descricao", event.target.value)} className="min-h-28 rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
          </label>
          <label className="grid gap-2 text-sm font-bold text-gray-600 md:col-span-2">
            Resumo <span className="text-xs font-semibold text-gray-400">Opcional</span>
            <textarea value={form.resumo} onChange={(event) => updateField("resumo", event.target.value)} className="min-h-20 rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
          </label>
          <label className="grid gap-2 text-sm font-bold text-gray-600">
            Categoria <span className="text-xs font-semibold text-gray-400">Opcional</span>
            <select value={form.categoriaConteudoId} onChange={(event) => updateField("categoriaConteudoId", event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10">
              <option value="">Sem categoria</option>
              {categorias.map((categoria) => (
                <option key={categoria.id} value={categoria.id}>
                  {categoria.nome}
                </option>
              ))}
            </select>
            {categorias.length === 0 && <span className="text-xs font-semibold text-gray-400">Nenhuma categoria cadastrada.</span>}
          </label>
          <label className="grid gap-2 text-sm font-bold text-gray-600">
            Duração em minutos <span className="text-xs font-semibold text-gray-400">Opcional</span>
            <input type="number" min="0" value={form.duracaoMinutos} onChange={(event) => updateField("duracaoMinutos", event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
          </label>
          <label className="grid gap-2 text-sm font-bold text-gray-600 md:col-span-2">
            URL da thumbnail <span className="text-xs font-semibold text-gray-400">Opcional</span>
            <input type="url" value={form.urlThumbnail} onChange={(event) => updateField("urlThumbnail", event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
          </label>
          <label className="grid gap-2 text-sm font-bold text-gray-600">
            Ordem <span className="text-xs font-semibold text-gray-400">Opcional</span>
            <input type="number" value={form.ordem} onChange={(event) => updateField("ordem", event.target.value)} className="rounded-xl border border-gray-200 bg-gray-50/50 px-5 py-3.5 outline-none focus:border-[#004B87] focus:bg-white focus:ring-4 focus:ring-[#004B87]/10" />
          </label>
          <div className="flex flex-wrap items-center gap-5 pt-7">
            <label className="inline-flex items-center gap-2 text-sm font-bold text-gray-600">
              <input type="checkbox" checked={form.destaque} onChange={(event) => updateField("destaque", event.target.checked)} />
              Destaque
            </label>
          </div>
        </div>
      </section>

      <section className="grid gap-4 border-t border-gray-100 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-[#004B87]">Materiais de apoio</h2>
            <p className="mt-1 text-sm text-gray-500">Na V2 inicial, materiais de apoio são links externos. Upload de arquivos poderá ser implementado futuramente com storage próprio.</p>
          </div>
          <Button type="button" variant="secondary" onClick={addMaterial}>
            Adicionar material
          </Button>
        </div>

        {materiais.length === 0 && <p className="text-sm text-gray-500">Adicione materiais apenas quando houver links de apoio para esta formação.</p>}

        {materiais.map((material, index) => (
          <div key={index} className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50 p-4 md:grid-cols-2">
            <Input label={`Título do material ${index + 1}`} value={material.titulo}
              onChange={(event) => updateMaterial(index, "titulo", event.target.value)} required />
            <Field label={`Tipo do material ${index + 1}`}>
              {(attributes) => <select {...attributes} value={material.tipo} onChange={(event) => updateMaterial(index, "tipo", event.target.value)}>
                {TIPO_MATERIAL_APOIO_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>}
            </Field>
            <Field label={`URL do material ${index + 1}`}>
              {(attributes) => <input {...attributes} type="url" value={material.url} onChange={(event) => updateMaterial(index, "url", event.target.value)} placeholder="https://..." required />}
            </Field>
            <Field label={`Descrição do material ${index + 1} (opcional)`}>
              {(attributes) => <input {...attributes} value={material.descricao} onChange={(event) => updateMaterial(index, "descricao", event.target.value)} />}
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-3 md:col-span-2">
              <Button type="button" variant="ghost" onClick={() => removeMaterial(index)}>
                Remover
              </Button>
            </div>
          </div>
        ))}
      </section>

      <div className="admin-actions admin-form-actions flex flex-wrap gap-3">
        <Button type="submit" disabled={saving} value="publish">
          {saving ? "Salvando..." : mode === "edit" ? "Salvar alterações" : "Criar e publicar"}
        </Button>
        {mode === "create" && (
          <Button type="submit" variant="secondary" disabled={saving} value="draft">
            Salvar como rascunho
          </Button>
        )}
        <LinkButton href="/admin/conteudos" variant="secondary">
          Voltar
        </LinkButton>
      </div>
      </fieldset>
    </form>
  );
}
