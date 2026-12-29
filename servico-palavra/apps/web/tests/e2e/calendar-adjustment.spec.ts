import { expect, test, type BrowserContext, type Page, type Route } from "@playwright/test";

const planPage = "/app/plano-biblico";
const firstPlan = "11111111-1111-1111-1111-111111111111";
const secondPlan = "22222222-2222-2222-2222-222222222222";
const firstUser = "00000000-0000-0000-0000-000000000001";
const secondUser = "00000000-0000-0000-0000-000000000002";
const originalEnd = "2026-12-10";
const newEnd = "2026-12-15";
const overdueDate = "2026-11-26";
const movedDate = "2026-12-04";
const historyDate = "2026-11-25";

function gate() {
  let release!: () => void;
  const untilReleased = new Promise<void>((resolve) => { release = resolve; });
  return { release, untilReleased };
}

type MockOptions = {
  overdue?: number;
  confirmOutcomes?: Array<409 | 429 | "lost" | "ok">;
  holdFirstSimulation?: ReturnType<typeof gate>;
  holdConfirmation?: ReturnType<typeof gate>;
  expired?: boolean;
  inlineSignals?: boolean;
  estimatedEnd?: string;
};

async function mockCalendar(context: BrowserContext, options: MockOptions = {}) {
  let activePlan = firstPlan;
  let account = firstUser;
  let today = "2026-12-04";
  let end = originalEnd;
  let applied = false;
  let simulationCount = 0;
  let statusCount = 0;
  let dashboardGets = 0;
  const posts: Array<{ planId: string; token: string; csrf: string | undefined }> = [];
  await context.route("**/mock-api/**", async (route: Route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace("/mock-api", "");
    if (/\/api\/planos-biblicos\/me\/ativo\/(resumo|cronograma)$/.test(path)) return route.fulfill({ status: 404 });
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data } });
    const overdue = applied ? 0 : options.overdue ?? 5;
    const plan = {
      id: activePlan, nome: "Plano Pastoral", duracaoDias: 30, duracaoMeses: 1,
      dataInicio: "2026-11-25", dataFimPrevista: end, status: "Ativo", totalDias: 30, diasConcluidos: 1,
      calendarioAtrasos: options.inlineSignals ? { hoje: today, diasEmAtraso: overdue } : undefined
    };
    const days = [
      { id: "history", diaNumero: 1, dataPrevista: historyDate, leiturasTexto: "São João 1", concluido: true },
      { id: "pending", diaNumero: 2, dataPrevista: applied ? movedDate : overdueDate, leiturasTexto: "São João 2", concluido: false }
    ];
    const usuario = { id: account, nome: "Pessoa Teste", email: "teste@example.test", roles: [] };
    if (path === "/api/auth/me") return ok(usuario);
    if (path === "/api/auth/csrf") return ok({ token: "csrf-de-teste" });
    if (path === "/api/auth/login") return ok({ usuario });
    if (path === "/api/auth/logout") return ok(null);
    if (path === "/api/dashboard/me") {
      dashboardGets++;
      return ok({ planoBiblicoAtivo: plan, possuiPlanoBiblicoAtivo: true, leituraHoje: days[1] });
    }
    if (path === "/api/planos-biblicos/ativo") return ok(plan);
    if (path === `/api/planos-biblicos/${activePlan}/dias`) return ok(days);

    const calendarMatch = /^\/api\/planos-biblicos\/([^/]+)\/calendario\/(\w+)$/.exec(path);
    if (!calendarMatch) return ok([]);
    const [, planId, action] = calendarMatch;
    if (options.expired) return route.fulfill({ status: 401, json: { errors: ["Sessão expirada."] } });
    if (planId !== activePlan) return route.fulfill({ status: 404 });

    const situation = { planoId: planId, hoje: today, diasEmAtraso: overdue, leiturasPendentes: 29,
      dataFimPrevista: end, podeSimular: overdue > 0 };
    if (action === "atrasos") {
      statusCount++;
      return ok(situation);
    }
    if (action === "simulacao") {
      const count = ++simulationCount;
      if (count === 1 && options.holdFirstSimulation) await options.holdFirstSimulation.untilReleased;
      await ok({
        situacao: situation, dataFimEstimada: overdue > 0 ? options.estimatedEnd ?? newEnd : end,
        temAlteracoes: overdue > 0, tokenSimulacao: overdue > 0 ? `simulacao-${count}` : null
      }).catch(() => undefined);
      return;
    }

    posts.push({ planId, token: request.postDataJSON().tokenSimulacao, csrf: request.headers()["x-csrf-token"] });
    if (options.holdConfirmation) await options.holdConfirmation.untilReleased;
    const outcome = options.confirmOutcomes?.shift() ?? "ok";
    if (outcome === 409) return route.fulfill({ status: 409, json: { errors: ["Simulação obsoleta."] } });
    if (outcome === 429) return route.fulfill({ status: 429, headers: { "Retry-After": "2" } });
    applied = true;
    end = newEnd;
    if (outcome === "lost") return route.abort("connectionreset");
    return ok({ planoId: planId, dataFimPrevista: newEnd, diasReajustados: 29 });
  });

  return {
    posts,
    get simulations() { return simulationCount; },
    get statuses() { return statusCount; },
    get dashboardGets() { return dashboardGets; },
    setPlan: (planId: string) => { activePlan = planId; },
    setAccount: (userId: string) => { account = userId; },
    setCivilDay: (day: string) => { today = day; }
  };
}

function dialog(page: Page) {
  return page.getByRole("dialog");
}

async function dismiss(page: Page) {
  await dialog(page).getByRole("button", { name: "Fechar diálogo do calendário" }).click();
  await expect(dialog(page)).toHaveCount(0);
}

async function manual(page: Page) {
  await page.getByRole("button", { name: "Reajustar calendário", exact: true }).click();
  await expect(dialog(page)).toBeVisible();
}

async function chooseAdjustment(page: Page) {
  await dialog(page).getByRole("button", { name: "Reajustar meu calendário" }).click();
  await expect(dialog(page).getByRole("heading", { name: "Confirmar reajuste" })).toBeFocused();
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill("teste@example.test");
  await page.getByLabel("Sua senha", { exact: true }).fill("senha-de-teste");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/app(?:$|[/?#])/);
}

test("oferece o reajuste no dashboard, compartilha a sessão e fecha sem decidir ou gravar", async ({ context, page }) => {
  const api = await mockCalendar(context);
  await signIn(page);
  await expect(dialog(page).getByRole("heading", { name: "Vamos retomar sua caminhada?" })).toBeFocused();
  await expect(dialog(page)).toContainText("5 dias de leitura em atraso");
  await expect(dialog(page)).toContainText("10/12/2026");
  await expect(dialog(page)).toContainText("15/12/2026");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  await page.getByRole("link", { name: /^Plano(?: bíblico)?$/ }).click();
  await expect(page.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
  expect(api.simulations).toBe(1);
  expect(api.posts).toHaveLength(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes(":decisao:")))).toEqual([]);
});

test("sem atrasos não há oferta automática e a ação manual informa a situação", async ({ context, page }) => {
  const api = await mockCalendar(context, { overdue: 0 });
  await page.goto(planPage);
  await expect.poll(() => api.statuses).toBeGreaterThan(0);
  await expect(dialog(page)).toHaveCount(0);
  expect(api.simulations).toBe(0);
  await manual(page);
  await expect(dialog(page)).toContainText("Você está em dia com suas leituras.");
  await expect(dialog(page)).toContainText("Nenhum reajuste está disponível");
  await expect(dialog(page).getByRole("button", { name: "Reajustar meu calendário" })).toHaveCount(0);
});

test("oferta é única entre abas que consultam simultaneamente", async ({ context, page }) => {
  const api = await mockCalendar(context);
  const other = await context.newPage();
  await Promise.all([page.goto("/app"), other.goto(planPage)]);
  await expect.poll(async () => (await dialog(page).count()) + (await dialog(other).count())).toBe(1);
  await expect(other.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
  await expect.poll(() => api.statuses).toBeGreaterThanOrEqual(1);
  const displayed = await dialog(page).count() ? page : other;
  await dismiss(displayed);
  await Promise.all([page.reload(), other.reload()]);
  await expect(page.getByRole("heading", { name: /^Olá, / })).toBeVisible();
  await expect(other.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  await expect(dialog(other)).toHaveCount(0);
});

test("manter exige confirmação, respeita conta, plano e dia civil e libera a ação manual", async ({ context, page }) => {
  const api = await mockCalendar(context);
  await page.goto(planPage);
  const keepOption = dialog(page).getByRole("button", { name: "Manter calendário atual" });
  await keepOption.click();
  await expect(dialog(page)).toContainText("Você poderá reajustar seu calendário");
  await dialog(page).getByRole("button", { name: "Voltar" }).click();
  await keepOption.click();
  expect(await page.evaluate(() => Object.keys(localStorage).some((key) => key.includes(":decisao:")))).toBe(false);
  await dialog(page).getByRole("button", { name: "Manter meu calendário" }).click();
  await expect(dialog(page)).toContainText("Calendário mantido");
  await dismiss(page);

  await signIn(page);
  await expect.poll(() => api.statuses).toBeGreaterThanOrEqual(2);
  await expect(dialog(page)).toHaveCount(0);
  await page.goto(planPage);
  await manual(page);
  await expect(keepOption).toBeVisible();
  await dismiss(page);

  api.setPlan(secondPlan);
  await signIn(page);
  await expect(keepOption).toBeVisible();
  await dismiss(page);
  api.setAccount(secondUser);
  api.setPlan(firstPlan);
  await signIn(page);
  await expect(keepOption).toBeVisible();
  await dismiss(page);

  api.setAccount(firstUser);
  api.setCivilDay("2026-12-05");
  await signIn(page);
  await expect(keepOption).toBeVisible();
  expect(api.posts).toHaveLength(0);
});

test("confirma uma vez, exibe as novas datas e preserva o histórico", async ({ context, page }) => {
  const hold = gate();
  const api = await mockCalendar(context, { holdConfirmation: hold });
  await page.goto(planPage);
  await chooseAdjustment(page);
  expect(api.posts).toHaveLength(0);
  await dialog(page).getByRole("button", { name: "Voltar" }).click();
  await chooseAdjustment(page);
  const confirm = dialog(page).getByRole("button", { name: "Confirmar reajuste", exact: true });
  try {
    await confirm.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(dialog(page)).toContainText("Confirmando o reajuste");
    await expect.poll(() => api.posts.length).toBe(1);
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toBeVisible();
  } finally {
    hold.release();
  }
  await expect(dialog(page)).toContainText("Calendário reajustado");
  await dismiss(page);
  await expect(page.locator('.sp-upcoming li[data-day="2"] time')).toHaveAttribute("datetime", movedDate);
  const history = page.locator('.sp-upcoming li[data-day="1"]');
  await expect(history.locator("time")).toHaveAttribute("datetime", historyDate);
  await expect(history.getByRole("button", { name: /Desmarcar leitura/ })).toBeVisible();
  expect(api.posts).toEqual([{ planId: firstPlan, token: "simulacao-1", csrf: "csrf-de-teste" }]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("simulacao-1");
});

test("conflito carrega outra simulação e só grava com nova confirmação explícita", async ({ context, page }) => {
  const api = await mockCalendar(context, { confirmOutcomes: [409, "ok"] });
  await page.goto("/app");
  await chooseAdjustment(page);
  await dialog(page).getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
  await expect(dialog(page)).toContainText("Confira a proposta atualizada");
  expect(api.posts).toHaveLength(1);
  await chooseAdjustment(page);
  await dialog(page).getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
  await expect(dialog(page)).toContainText("Calendário reajustado");
  expect(api.posts.map((post) => post.token)).toEqual(["simulacao-1", "simulacao-2"]);
  expect(api.dashboardGets).toBeGreaterThanOrEqual(3);
});

test("resposta perdida reconcilia o calendário antes de permitir reenvio do mesmo token", async ({ context, page }) => {
  const api = await mockCalendar(context, { confirmOutcomes: ["lost", "ok"] });
  await page.goto(planPage);
  await chooseAdjustment(page);
  await dialog(page).getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
  await expect(dialog(page)).toContainText("A confirmação ficou sem resposta");
  await expect(dialog(page)).toContainText("A previsão registrada é 15/12/2026");
  expect(api.posts).toHaveLength(1);
  expect(api.statuses).toBeGreaterThanOrEqual(2);
  await dismiss(page);
  await manual(page);
  await expect(dialog(page)).toContainText("A confirmação ficou sem resposta");
  await dialog(page).getByRole("button", { name: "Reenviar confirmação" }).click();
  await expect(dialog(page)).toContainText("Calendário reajustado");
  expect(api.posts.map((post) => post.token)).toEqual(["simulacao-1", "simulacao-1"]);
});

test("429 respeita Retry-After e não confirma automaticamente", async ({ context, page }) => {
  const api = await mockCalendar(context, { confirmOutcomes: [429] });
  await page.goto(planPage);
  await chooseAdjustment(page);
  await dialog(page).getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
  await expect(dialog(page)).toContainText("Muitas solicitações");
  await expect(dialog(page).getByRole("button", { name: "Aguarde para tentar novamente" })).toBeDisabled();
  const retry = dialog(page).getByRole("button", { name: "Tentar novamente", exact: true });
  await expect(retry).toBeEnabled();
  await retry.click();
  await expect(dialog(page).getByRole("button", { name: "Reajustar meu calendário" })).toBeVisible();
  expect(api.posts).toHaveLength(1);
});

test("401 na consulta usa o fluxo de sessão expirada", async ({ context, page }) => {
  const api = await mockCalendar(context, { expired: true });
  await page.goto(planPage);
  await expect(page).toHaveURL(/\/login\?expired=1&redirect=/);
  expect(api.posts).toHaveLength(0);
});

test("descarta a simulação da tela anterior quando o plano muda durante a consulta", async ({ context, page }) => {
  const hold = gate();
  const api = await mockCalendar(context, { holdFirstSimulation: hold });
  try {
    await page.goto("/app");
    await expect.poll(() => api.simulations).toBe(1);
    api.setPlan(secondPlan);
    await page.getByRole("link", { name: /^Plano(?: bíblico)?$/ }).click();
    await expect.poll(() => api.simulations).toBe(2);
    await expect(dialog(page)).toHaveCount(1);
  } finally {
    hold.release();
  }
  await chooseAdjustment(page);
  await dialog(page).getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
  await expect(dialog(page)).toContainText("Calendário reajustado");
  expect(api.posts[0]).toMatchObject({ planId: secondPlan, token: "simulacao-2" });
});

test("conta nova não reaproveita proposta que chegou depois da saída da tela", async ({ context, page }) => {
  const hold = gate();
  const api = await mockCalendar(context, { holdFirstSimulation: hold });
  try {
    await page.goto("/app");
    await expect.poll(() => api.simulations).toBe(1);
    api.setAccount(secondUser);
    api.setPlan(secondPlan);
    await signIn(page);
    await expect(dialog(page)).toHaveCount(1);
  } finally {
    hold.release();
  }
  await chooseAdjustment(page);
  await dialog(page).getByRole("button", { name: "Confirmar reajuste", exact: true }).click();
  await expect(dialog(page)).toContainText("Calendário reajustado");
  expect(api.posts[0]).toMatchObject({ planId: secondPlan, token: "simulacao-2" });
});

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`diálogo mantém foco e cabe em ${width}px no modo escuro com movimento reduzido`, async ({ context, page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 590 : 840 });
    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await mockCalendar(context);
    await page.goto(planPage);
    await expect(dialog(page)).toBeVisible();
    await dismiss(page);
    const trigger = page.getByRole("button", { name: "Reajustar calendário", exact: true });
    await manual(page);
    const adjust = dialog(page).getByRole("button", { name: "Reajustar meu calendário" });
    const keep = dialog(page).getByRole("button", { name: "Manter calendário atual" });
    await expect(adjust).toBeVisible();
    const adjustBox = (await adjust.boundingBox())!;
    const keepBox = (await keep.boundingBox())!;
    expect(Math.abs(adjustBox.width - keepBox.width)).toBeLessThan(1);
    if (width >= 640) expect(Math.abs(adjustBox.y - keepBox.y)).toBeLessThan(1);
    else expect(keepBox.y).toBeGreaterThan(adjustBox.y);
    const box = await dialog(page).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await expect(dialog(page).getByRole("heading")).toBeFocused();
    for (let tab = 0; tab < 5; tab++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate(() => document.activeElement === document.body)) {
        await page.keyboard.press("Tab");
      }
      await expect.poll(() => dialog(page).evaluate((node) => node.contains(document.activeElement))).toBe(true);
    }
    await page.keyboard.press("Escape");
    await expect(dialog(page)).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}

test("sinal no dashboard e no plano elimina a consulta de atrasos e compartilha a simulação pendente", async ({ context, page }) => {
  const hold = gate();
  const api = await mockCalendar(context, { inlineSignals: true, holdFirstSimulation: hold });
  try {
    await page.goto("/app");
    await expect.poll(() => api.simulations).toBe(1);
    await page.getByRole("link", { name: /^Plano(?: bíblico)?$/ }).click();
    await expect(page.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
  } finally {
    hold.release();
  }
  await expect(dialog(page).getByRole("heading", { name: "Vamos retomar sua caminhada?" })).toBeVisible();
  expect(api.statuses).toBe(0);
  expect(api.simulations).toBe(1);
});

test("sinal de zero atrasos dispensa chamadas extras, inclusive ao navegar para o plano", async ({ context, page }) => {
  const api = await mockCalendar(context, { inlineSignals: true, overdue: 0 });
  await page.goto("/app");
  await page.getByRole("link", { name: /^Plano(?: bíblico)?$/ }).click();
  await expect(page.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  expect(api.statuses).toBe(0);
  expect(api.simulations).toBe(0);
  await manual(page);
  await expect(dialog(page)).toContainText("Nenhum reajuste está disponível");
  expect(api.statuses).toBe(0);
  expect(api.simulations).toBe(1);
});

test("sem Web Locks, a oferta ocorre uma vez por aba na sessão", async ({ context, page }) => {
  await context.addInitScript(() => Object.defineProperty(navigator, "locks", { value: undefined }));
  const api = await mockCalendar(context, { inlineSignals: true });
  await page.goto("/app");
  await expect(dialog(page)).toBeVisible();
  await dismiss(page);
  await page.getByRole("link", { name: /^Plano(?: bíblico)?$/ }).click();
  await expect(page.getByRole("button", { name: "Reajustar calendário", exact: true })).toBeVisible();
  await expect(dialog(page)).toHaveCount(0);
  expect(api.simulations).toBe(1);
  const another = await context.newPage();
  await another.goto(planPage);
  await expect(dialog(another)).toBeVisible();
  expect(api.simulations).toBe(2);
});

test("login e logout não esperam pelo bloqueio da oferta em outra aba", async ({ context, page }) => {
  await mockCalendar(context, { inlineSignals: true, overdue: 0 });
  const lockHolder = await context.newPage();
  await lockHolder.goto("/login");
  await lockHolder.evaluate(async (key) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    window.addEventListener("calendar-test-release", release, { once: true });
    await new Promise<void>((ready) => {
      void navigator.locks.request(key, () => {
        ready();
        return held;
      });
    });
  }, `servico-palavra:calendario:v1:oferta:${firstUser}`);
  try {
    await signIn(page);
    await expect(page.getByRole("heading", { name: /^Olá, / })).toBeVisible();
    await page.getByRole("button", { name: /Sair$/ }).click();
    await expect(page).toHaveURL(/\/login$/);
  } finally {
    await lockHolder.evaluate(() => window.dispatchEvent(new Event("calendar-test-release")));
  }
});

for (const { estimatedEnd, label } of [
  { estimatedEnd: "2026-12-11", label: "1 dia a mais na previsão de término." },
  { estimatedEnd: "2026-12-08", label: "2 dias a menos na previsão de término." },
  { estimatedEnd: "2026-12-10", label: "A previsão de término permanece a mesma." }
]) {
  test(`diferença civil da previsão: ${label}`, async ({ context, page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 320, height: 580 });
    await mockCalendar(context, { inlineSignals: true, estimatedEnd });
    await page.goto(planPage);
    await expect(dialog(page)).toContainText(label);
    await chooseAdjustment(page);
    await expect(dialog(page)).toContainText(label);
  });
}
