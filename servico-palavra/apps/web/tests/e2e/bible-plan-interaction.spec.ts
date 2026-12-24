import { expect, test, type Page, type Route } from "@playwright/test";

test.use({ timezoneId: "America/Sao_Paulo" });

const usuario = {
  id: "00000000-0000-0000-0000-000000000001",
  nome: "Pessoa Teste",
  email: "teste@example.com",
  roles: []
};

const planId = "11111111-1111-1111-1111-111111111111";

const planoAtivo = {
  id: planId,
  nome: "Plano adaptativo",
  duracaoDias: 365,
  duracaoAnos: 1,
  duracaoMeses: 0,
  dataInicio: "2026-10-29",
  dataFimPrevista: "2027-10-28",
  status: "Ativo"
};

const planoNovoAtivo = {
  ...planoAtivo,
  id: "22222222-2222-2222-2222-222222222222",
  duracaoDias: 180,
  duracaoAnos: 0,
  duracaoMeses: 6
};

const planoHistorico = {
  ...planoAtivo,
  id: "33333333-3333-3333-3333-333333333333",
  nome: "Plano anterior",
  status: "Substituido"
};

const initialDays = [
  {
    id: "dia-1",
    diaNumero: 1,
    mesNumero: 1,
    dataPrevista: "2026-10-29",
    leiturasTexto: "Gênesis 1–3",
    concluido: false
  },
  {
    id: "dia-2",
    diaNumero: 2,
    mesNumero: 1,
    dataPrevista: "2026-10-30",
    leiturasTexto: "Gênesis 4–6",
    concluido: false
  }
];

const reconciledDays = [
  {
    ...initialDays[0],
    concluido: true
  },
  initialDays[1]
];

const dashboard = {
  conteudosConcluidos: 0,
  favoritos: 0,
  possuiPlanoBiblicoAtivo: true,
  formacoesRecentes: [],
  favoritosRecentes: [],
  conteudosComProgresso: [],
  planoBiblicoAtivo: {
    id: planId,
    nome: "Plano adaptativo",
    duracaoDias: 365,
    duracaoAnos: 1,
    duracaoMeses: 0,
    dataInicio: "2026-10-29",
    dataFimPrevista: "2027-10-28",
    diasConcluidos: 0,
    totalDias: 365,
    percentual: 0
  },
  leituraHoje: initialDays[0],
  estatisticas: {
    totalFavoritos: 0,
    totalConteudosConcluidos: 0,
    percentualPlanoBiblico: 0
  }
};

async function json(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body)
  });
}

type MockOptions = {
  newContracts?: boolean;
  mutationFails?: boolean;
  mutationDelayMs?: number;
  startsWithoutPlan?: boolean;
  changeConflicts?: boolean;
};

async function mockApi(page: Page, options: MockOptions = {}) {
  let scheduleGets = 0;
  let mutationCompleted = false;
  let planExists = !options.startsWithoutPlan;
  let activePlan = planoAtivo;
  const changes: unknown[] = [];
  const progressWrites: string[] = [];

  await page.route("**/mock-api/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;

    if (path.endsWith("/api/auth/csrf")) {
      return json(route, { success: true, data: { token: "test-csrf-token" } });
    }

    if (path.endsWith("/api/auth/login") && request.method() === "POST") {
      return json(route, { success: true, data: { usuario } });
    }

    if (path.endsWith("/api/auth/me")) {
      return json(route, { success: true, data: usuario });
    }

    if (path.endsWith("/api/dashboard/me")) {
      return json(route, { success: true, data: dashboard });
    }

    if (path.endsWith("/api/planos-biblicos/me/ativo/resumo") ||
        path.endsWith("/api/planos-biblicos/me/ativo/cronograma")) {
      if (!options.newContracts) return json(route, { success: false }, 404);
      if (!planExists) return json(route, { success: true, data: null });
      const days = mutationCompleted ? reconciledDays : initialDays;
      return json(route, { success: true, data: path.endsWith("/resumo")
        ? { plano: activePlan, totalDias: days.length, diasConcluidos: days.filter(d => d.concluido).length,
          sequencia: days.findIndex(d => !d.concluido) < 0 ? days.length : days.findIndex(d => !d.concluido),
          proximaLeitura: days.find(d => !d.concluido) ?? null, primeirosDias: days }
        : { plano: activePlan, dias: days } });
    }

    if (path.endsWith("/api/planos-biblicos/ativo")) {
      return planExists
        ? json(route, { success: true, data: activePlan })
        : json(route, { success: false }, 404);
    }

    if (path.endsWith("/api/planos-biblicos/alterar") && request.method() === "POST") {
      changes.push(request.postDataJSON());
      activePlan = planoNovoAtivo;
      if (options.changeConflicts && changes.length === 1) {
        return json(route, { success: false, message: "Plano substituído." }, 409);
      }
      return json(route, { success: true, data: activePlan });
    }

    if (path.endsWith("/api/planos-biblicos/me/historico")) {
      return json(route, { success: true, data: [activePlan, planoHistorico] });
    }

    if (path.endsWith(`/api/planos-biblicos/${planoHistorico.id}/dias`)) {
      return json(route, {
        success: true,
        data: [
          { ...initialDays[0], id: "historico-1", leiturasTexto: "Êxodo 1", concluido: true },
          { ...initialDays[1], id: "historico-2", leiturasTexto: "Êxodo 2" }
        ]
      });
    }

    if (path.endsWith("/api/planos-biblicos") && request.method() === "POST") {
      planExists = true;
      return json(route, { success: true, data: planoAtivo });
    }

    if (path.endsWith(`/api/planos-biblicos/${activePlan.id}/dias`)) {
      scheduleGets += 1;
      return json(route, { success: true, data: mutationCompleted ? reconciledDays : initialDays });
    }

    if (path.includes("/api/planos-biblicos/dias/") && request.method() === "POST") {
      progressWrites.push(path);
    }
    if (path.endsWith("/api/planos-biblicos/dias/dia-1/concluir") && request.method() === "POST") {
      if (options.mutationDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.mutationDelayMs));
      }

      if (options.mutationFails) {
        return json(route, { success: false, message: "Falha simulada ao concluir a leitura." }, 500);
      }

      mutationCompleted = true;
      return json(route, { success: true });
    }

    if (path.endsWith("/api/auth/logout")) {
      return json(route, { success: true });
    }

    return json(route, { success: true, data: [] });
  });

  return {
    getScheduleGets: () => scheduleGets,
    changes,
    progressWrites
  };
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill("teste@example.com");
  await page.getByPlaceholder("Sua senha").fill("senha-teste");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/app(?:$|[/?#])/, { timeout: 10_000 });
  await expect(page.getByRole("heading", { name: "Sua jornada de formação" })).toBeVisible();
}

function getDayOneScheduleButton(page: Page) {
  return page.locator(".schedule-row").filter({ hasText: "Dia 1" }).getByRole("button");
}

function getDayTwoRow(page: Page) {
  return page.locator(".schedule-row").filter({ hasText: "Dia 2" });
}

test("usa o resumo e cronograma aditivos e atualiza a próxima leitura", async ({ page }) => {
  const api = await mockApi(page, { newContracts: true });
  await signIn(page);
  await page.goto("/app/plano-biblico");
  await expect(getDayOneScheduleButton(page)).toBeVisible();
  await getDayOneScheduleButton(page).click();
  await expect(page.getByText("Leitura concluída.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Gênesis 4–6" })).toBeVisible();
  await page.goto("/app/cronograma");
  await expect(page.getByText("Cronograma Completo")).toBeVisible();
  expect(api.getScheduleGets()).toBe(0);
});

test("cria sem enviar data inicial e exibe a data civil retornada pela API", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-10-30T00:30:00Z"));
  await mockApi(page, { startsWithoutPlan: true });
  await signIn(page);
  await page.goto("/app/plano-biblico/configurar");

  const creationRequest = page.waitForRequest(
    (request) => request.method() === "POST" && new URL(request.url()).pathname.endsWith("/api/planos-biblicos")
  );
  await page.getByRole("button", { name: "Criar plano", exact: true }).click();

  expect((await creationRequest).postDataJSON()).toEqual({
    nome: "Plano bíblico de 1 ano",
    duracaoAnos: 1,
    duracaoMeses: 0
  });
  await expect(page).toHaveURL(/\/app\/plano-biblico$/);
  const startDate = page.locator("time[datetime='2026-10-29']");
  await expect(startDate).toHaveText("29/10/2026");
  await expect(startDate).toHaveAttribute("datetime", "2026-10-29");
  await expect(getDayTwoRow(page).getByText("2026-10-30", { exact: true })).toBeVisible();
});

test("concluir leitura preserva datas e reconcilia progresso sem recarregar a página", async ({ page }) => {
  const api = await mockApi(page, { mutationDelayMs: 350 });
  await signIn(page);
  await page.goto("/app/plano-biblico");

  const dayTwoRow = getDayTwoRow(page);
  await expect(dayTwoRow.getByText("2026-10-30", { exact: true })).toBeVisible();

  const scheduleButton = getDayOneScheduleButton(page);
  await scheduleButton.click();

  await expect(scheduleButton).toHaveAttribute("aria-busy", "true");
  await expect(scheduleButton).toBeDisabled();
  await expect(scheduleButton).toContainText("Salvando");

  const successNotice = page.locator('.status-notice[role="status"]');
  await expect(successNotice).toContainText("Leitura concluída.");
  await expect(dayTwoRow.getByText("2026-10-30", { exact: true })).toBeVisible();
  expect(api.getScheduleGets()).toBeGreaterThanOrEqual(2);
});

test("envia o ativo esperado e recarrega o plano após conflito sem reenviar a alteração", async ({ page }) => {
  const api = await mockApi(page, { changeConflicts: true });
  await signIn(page);
  await page.goto("/app/plano-biblico/configurar");

  await expect(page.getByText("Plano atual de 1 ano")).toBeVisible();
  const save = page.getByRole("button", { name: "Salvar alteração" });
  await save.click();

  await expect(page.getByRole("status").filter({ hasText: "O plano ativo mudou" })).toBeVisible();
  await expect(page.getByText("Plano atual de 6 meses")).toBeVisible();
  await expect(save).toBeEnabled();
  await expect(page).toHaveURL(/\/plano-biblico\/configurar$/);
  expect(api.changes).toEqual([{ duracaoAnos: 1, duracaoMeses: 0, modo: 1, planoAtivoId: planId }]);

  await save.click();
  await expect(page).toHaveURL(/\/app\/plano-biblico$/);
  expect(api.changes).toHaveLength(2);
  expect(api.changes[1]).toEqual({ duracaoAnos: 1, duracaoMeses: 0, modo: 1, planoAtivoId: planoNovoAtivo.id });
});

test("consulta um plano substituído sem oferecer alterações de progresso", async ({ page }) => {
  const api = await mockApi(page);
  await signIn(page);
  await page.goto("/app/plano-biblico");
  await page.getByRole("link", { name: "Histórico de planos" }).click();

  await expect(page.getByRole("heading", { name: "Histórico de planos" })).toBeVisible();
  const plan = page.getByRole("combobox", { name: "Plano substituído" });
  await expect(plan).toHaveValue(planoHistorico.id);
  await expect(plan.getByRole("option")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Reajustar calendário" })).toHaveCount(0);
  await page.getByRole("button", { name: /Mês 1/ }).click();
  const schedule = page.getByRole("dialog");
  await expect(schedule.getByText("Êxodo 1", { exact: true })).toBeVisible();
  await expect(schedule.getByText("Êxodo 2", { exact: true })).toBeVisible();
  await expect(schedule.getByText("Concluído", { exact: true })).toBeVisible();
  await expect(schedule.getByRole("button", { name: /^(Concluir|Desmarcar)$/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(schedule).toBeHidden();
  expect(api.progressWrites).toHaveLength(0);
});

test("falha ao concluir leitura restaura estado anterior e anuncia erro", async ({ page }) => {
  await mockApi(page, { mutationFails: true });
  await signIn(page);
  await page.goto("/app/plano-biblico");

  const dayTwoRow = getDayTwoRow(page);
  const scheduleButton = getDayOneScheduleButton(page);
  await scheduleButton.click();

  const errorNotice = page.locator('.status-notice[role="alert"]');
  await expect(errorNotice).toContainText("Falha simulada ao concluir a leitura.");
  await expect(getDayOneScheduleButton(page)).toBeEnabled();
  await expect(getDayOneScheduleButton(page)).toContainText("Concluir");
  await expect(dayTwoRow.getByText("2026-10-30", { exact: true })).toBeVisible();
});
