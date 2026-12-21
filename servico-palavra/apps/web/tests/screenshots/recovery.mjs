// Run against the local Next dev server with NEXT_PUBLIC_API_URL=/mock-api.
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const output = fileURLToPath(new URL("../../../../docs/screenshots/entrega-2.3.5/", import.meta.url));
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [name, width, height] of [["desktop", 1440, 900], ["mobile", 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: "light" });
    await page.route("**/mock-api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const data = path.endsWith("/auth/csrf") ? { data: { token: "demo" } }
        : path.endsWith("/auth/me") ? { success: false, message: "Sessão expirada." }
        : { success: true };
      await route.fulfill({ status: path.endsWith("/auth/me") ? 401 : 200, json: data });
    });
    async function capture(state) {
      await page.screenshot({ path: `${output}/${name}-${state}.png`, fullPage: true, animations: "disabled", style: "nextjs-portal { display: none !important; }" });
    }
    await page.goto("http://127.0.0.1:31875/esqueci-senha");
    await page.getByLabel("Endereço de e-mail").waitFor();
    await capture("solicitacao");
    await page.getByRole("button", { name: "Solicitar recuperação" }).click();
    await page.getByText("Informe um endereço de e-mail válido.").waitFor();
    await capture("validacao");
    await page.getByLabel("Endereço de e-mail").fill("pessoa@example.com");
    await page.getByRole("button", { name: "Solicitar recuperação" }).click();
    await page.getByRole("heading", { name: "Solicitação recebida" }).waitFor();
    await capture("confirmacao");
    await page.goto("http://127.0.0.1:31875/redefinir-senha");
    await page.getByRole("heading", { name: "Link inválido" }).waitFor();
    await capture("link-invalido");
    await page.goto("http://127.0.0.1:31875/redefinir-senha#userId=11111111-2222-3333-4444-555555555555&token=demo");
    await page.getByLabel("Nova senha", { exact: true }).waitFor();
    await capture("redefinicao");
    await page.getByLabel("Nova senha", { exact: true }).fill("NovaSenha123");
    await page.getByLabel("Confirme a nova senha").fill("NovaSenha123");
    await page.getByRole("button", { name: "Redefinir senha" }).click();
    await page.getByRole("heading", { name: "Senha redefinida" }).waitFor();
    await capture("sucesso");
    await page.close();
  }
} finally {
  await browser.close();
}
