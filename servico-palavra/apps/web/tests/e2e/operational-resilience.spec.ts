import { expect, test, type Page, type Route } from "@playwright/test";

const origin = `http://127.0.0.1:${process.env.TEST_SESSION_PORT ?? "3103"}`;

async function setup(page: Page, handler: (route: Route, method: string) => Promise<void>) {
  await page.route(`${origin}/api/backend/**`, async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/auth/me")) return route.fulfill({ status: 401, json: { success: false } });
    if (path.endsWith("/auth/csrf")) return route.fulfill({ json: { data: { token: "synthetic" } } });
    return handler(route, request.method());
  });
  await page.goto(origin);
  await page.waitForFunction(() => Boolean(window.sessionApi));
}

test("leituras transitórias recuperam uma vez e limita tentativas concorrentes", async ({ page }) => {
  let calls = 0;
  await setup(page, async route => {
    calls++;
    return route.fulfill({ status: 503, json: { success: false } });
  });
  const result = await page.evaluate(async () => {
    const requests = Array.from({ length: 8 }, () => window.sessionApi.get("/api/dashboard/me").then(() => 200, () => 503));
    return Promise.all(requests);
  });
  expect(result).toEqual(Array(8).fill(503));
  expect(calls).toBe(10);
});

test("leitura recupera, respeita Retry-After e escrita não é repetida", async ({ page }) => {
  let reads = 0, writes = 0;
  await setup(page, async (route, method) => {
    if (method === "POST") { writes++; return route.fulfill({ status: 503, json: {} }); }
    reads++;
    if (reads === 1) return route.fulfill({ status: 502, json: {} });
    if (reads === 3) return route.fulfill({ status: 503, headers: { "Retry-After": "60" }, json: {} });
    return route.fulfill({ json: { data: "ok" } });
  });
  const result = await page.evaluate(async () => {
    const api = window.sessionApi;
    const first = await api.get("/api/dashboard/me");
    await api.get("/api/dashboard/me").catch(() => {});
    await api.post("/api/dashboard/me", {}).catch(() => {});
    return first;
  });
  expect(result).toEqual({ data: "ok" });
  expect(reads).toBe(3);
  expect(writes).toBe(1);
});

test("cancelamento durante backoff impede nova leitura", async ({ page }) => {
  let calls = 0;
  await setup(page, async route => {
    calls++;
    return route.fulfill({ status: 504, json: {} });
  });
  await page.evaluate(() => {
    const controller = new AbortController();
    window.sessionWork.cancel = window.sessionApi.get("/api/dashboard/me", { signal: controller.signal }).catch(() => "cancelled");
    setTimeout(() => controller.abort(), 200);
  });
  expect(await page.evaluate(() => window.sessionWork.cancel)).toBe("cancelled");
  expect(calls).toBe(1);
});
