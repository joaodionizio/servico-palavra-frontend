import { expect, test, type Page, type Route } from "@playwright/test";

const id = "11111111-2222-3333-4444-555555555555";

async function mockRecovery(page: Page, options: { forgot?: (route: Route) => Promise<void>; reset?: (route: Route) => Promise<void> } = {}) {
  const calls = { forgot: 0, reset: 0, login: 0 };
  await page.route("**/mock-api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (path.endsWith("/auth/csrf")) return json({ data: { token: "csrf-test" } });
    if (path.endsWith("/auth/password/forgot")) {
      calls.forgot++;
      return options.forgot ? options.forgot(route) : json({ success: true, message: "generic" });
    }
    if (path.endsWith("/auth/password/reset")) {
      calls.reset++;
      return options.reset ? options.reset(route) : json({ success: true });
    }
    if (path.endsWith("/auth/login")) calls.login++;
    return json({ success: false, message: "Sessão expirada." }, 401);
  });
  return calls;
}

test("e-mail acompanha navegação por teclado apenas em memória", async ({ page }) => {
  await mockRecovery(page);
  await page.goto("/login");
  await page.getByLabel("Endereço de e-mail").fill("pessoa@example.com");
  const link = page.getByRole("link", { name: "Esqueci minha senha" });
  await link.focus();
  await link.press("Enter");
  await expect(page.getByLabel("Endereço de e-mail")).toHaveValue("pessoa@example.com");
  await expect(page).toHaveURL(/\/esqueci-senha$/);
  expect(await page.evaluate(() => [...Object.values(localStorage), ...Object.values(sessionStorage), document.cookie]
    .some((value) => value.includes("pessoa@example.com")))).toBe(false);
  await page.reload();
  await expect(page.getByLabel("Endereço de e-mail")).toHaveValue("");
});

test("validação acessível, confirmação genérica e espera antes de nova tentativa", async ({ page }) => {
  await page.clock.install();
  const calls = await mockRecovery(page);
  await page.goto("/esqueci-senha");
  const email = page.getByLabel("Endereço de e-mail");
  await page.getByRole("button", { name: "Solicitar recuperação" }).click();
  await expect(page.locator("main").getByRole("alert")).toHaveText("Informe um endereço de e-mail válido.");
  await expect(email).toBeFocused();
  await email.fill("qualquer@example.com");
  await page.getByRole("button", { name: "Solicitar recuperação" }).click();
  await expect(page.getByRole("status")).toContainText("Se existir uma conta");
  await expect(page.getByText(/pasta de spam/)).toBeVisible();
  const retry = page.getByRole("button", { name: "Solicitar novamente" });
  await expect(retry).toBeDisabled();
  await page.clock.fastForward(300_001);
  await expect(retry).toBeEnabled();
  expect(calls.forgot).toBe(1);
  await retry.click();
  await expect(retry).toBeDisabled();
  await expect.poll(() => calls.forgot).toBe(2);
});

test("cold start não duplica a solicitação e anuncia espera", async ({ page }) => {
  await page.clock.install();
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  const calls = await mockRecovery(page, { forgot: async (route) => {
    await held;
    await route.fulfill({ json: { success: true } });
  } });
  await page.goto("/esqueci-senha");
  await page.getByLabel("Endereço de e-mail").fill("lento@example.com");
  await page.getByRole("button", { name: "Solicitar recuperação" }).click();
  try {
    await page.clock.fastForward(6000);
    await expect(page.getByRole("status")).toContainText("Estamos conectando");
    await expect(page.getByRole("button", { name: "Aguardando resposta..." })).toBeDisabled();
    expect(calls.forgot).toBe(1);
  } finally { release(); }
  await expect(page.getByRole("heading", { name: "Solicitação recebida" })).toBeVisible();
});

test("falha indeterminada não repete automaticamente e permite trocar endereço", async ({ page }) => {
  const calls = await mockRecovery(page, { forgot: (route) => route.abort("failed") });
  await page.goto("/esqueci-senha");
  await page.getByLabel("Endereço de e-mail").fill("falha@example.com");
  await page.getByRole("button", { name: "Solicitar recuperação" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("pode ter sido recebida");
  await expect(page.getByRole("button", { name: "Solicitar recuperação" })).toBeDisabled();
  await page.getByLabel("Endereço de e-mail").fill("outro@example.com");
  await expect(page.getByRole("button", { name: "Solicitar recuperação" })).toBeEnabled();
  expect(calls.forgot).toBe(1);
});

test("senhas independentes, política, foco e sucesso sem login", async ({ page }) => {
  const calls = await mockRecovery(page);
  await page.goto(`/redefinir-senha#userId=${id}&token=valid`);
  const password = page.getByLabel("Nova senha", { exact: true });
  const confirmation = page.getByLabel("Confirme a nova senha");
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  await page.getByRole("button", { name: "Mostrar nova senha" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(confirmation).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Mostrar confirmação da senha" }).click();
  await expect(confirmation).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ocultar nova senha" }).click();
  await page.getByRole("button", { name: "Redefinir senha" }).click();
  await expect(password).toBeFocused();
  await expect(page.locator("main").getByRole("alert")).toContainText("pelo menos 6 caracteres");
  await password.fill("NovaSenha123");
  await confirmation.fill("OutraSenha123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();
  await expect(confirmation).toBeFocused();
  await confirmation.fill("NovaSenha123");
  await page.getByRole("button", { name: "Redefinir senha" }).click();
  await expect(page.getByRole("heading", { name: "Senha redefinida" })).toBeVisible();
  await page.getByRole("link", { name: "Entrar com a nova senha" }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(calls.reset).toBe(1);
  expect(calls.login).toBe(0);
});

for (const kind of ["invalid", "connection"] as const) {
  test(`redefinição diferencia ${kind}`, async ({ page }) => {
    await mockRecovery(page, { reset: (route) => kind === "invalid"
      ? route.fulfill({ status: 400, json: { errors: ["Link de recuperacao invalido ou expirado."] } })
      : route.abort("failed") });
    await page.goto(`/redefinir-senha?userId=${id}&token=legacy`);
    await page.getByLabel("Nova senha", { exact: true }).fill("NovaSenha123");
    await page.getByLabel("Confirme a nova senha").fill("NovaSenha123");
    await page.getByRole("button", { name: "Redefinir senha" }).click();
    await expect(page.locator("main").getByRole("alert")).toContainText(kind === "invalid" ? "inválido ou expirou" : "Não foi possível confirmar");
    if (kind === "invalid") await expect(page.getByRole("link", { name: "Solicitar novo link" })).toBeVisible();
  });
}

for (const width of [320, 390, 768, 1440]) {
  for (const theme of ["light", "dark"]) {
    test(`recuperação e redefinição em ${width}px no tema ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await mockRecovery(page);
      for (const path of ["/esqueci-senha", `/redefinir-senha#userId=${id}&token=test`]) {
        await page.goto(path);
        await page.evaluate((value) => document.documentElement.classList.toggle("dark", value === "dark"), theme);
        await expect(page.getByRole("heading", { level: 2 })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
        await page.keyboard.press("Tab");
        await expect(page.locator(":focus")).toBeVisible();
      }
    });
  }
}

for (const theme of ["light", "dark"] as const) {
  test(`foco de teclado e contraste dos rótulos no tema ${theme}`, async ({ page }) => {
    await mockRecovery(page);
    await page.goto(`/redefinir-senha#userId=${id}&token=test`);
    await page.evaluate((dark) => document.documentElement.classList.toggle("dark", dark), theme === "dark");
    const input = page.getByLabel("Nova senha", { exact: true });
    await input.focus();
    await page.keyboard.press("Tab");
    const toggle = page.getByRole("button", { name: "Mostrar nova senha" });
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Enter");
    await expect(input).toHaveAttribute("type", "text");

    const color = await page.locator('label[for="new-password"]').evaluate((label) => getComputedStyle(label).color);
    const channels = color.match(/[\d.]+/g)?.map(Number).slice(0, 3);
    expect(channels).toHaveLength(3);
    function luminance(rgb: number[]) {
      const linear = rgb.map((value) => {
        const c = value / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    }
    const foreground = luminance(channels!);
    const surface = luminance(theme === "dark" ? [30, 31, 31] : [249, 246, 237]);
    expect((Math.max(foreground, surface) + 0.05) / (Math.min(foreground, surface) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
}

test("novo fragmento na mesma página substitui o link anterior", async ({ page }) => {
  await mockRecovery(page);
  await page.goto("/redefinir-senha");
  await expect(page.getByRole("heading", { name: "Link inválido" })).toBeVisible();
  await page.evaluate((userId) => { window.location.hash = `userId=${userId}&token=novo`; }, id);
  await expect(page.getByLabel("Nova senha", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  await page.evaluate((userId) => { window.location.hash = `userId=${userId}&token=outro`; }, id);
  await expect(page).toHaveURL(/\/redefinir-senha$/);
  await expect(page.getByLabel("Nova senha", { exact: true })).toBeVisible();
});
