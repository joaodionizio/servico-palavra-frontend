import { expect, test } from "@playwright/test";

for (const route of ["/login", "/cadastro"]) {
  for (const [width, dpr, expectedWidth] of [
    [320, 2, 640], [390, 2, 768], [390, 3, 768],
    [412, 2.625, 768], [430, 3, 768], [1280, 1, 768],
    [1440, 1, 768], [1920, 1, 1200], [1440, 2, 1200]
  ] as const) {
    test(`WebP de reserva em ${route}, ${width}px e DPR ${dpr}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        baseURL, viewport: { width, height: 900 }, deviceScaleFactor: dpr
      });
      try {
        const page = await context.newPage();
        const photos: string[] = [];
        page.on("request", request => {
          if (/\/auth-assets\/sentinelas-.*\.(avif|webp)$/.test(request.url())) photos.push(request.url());
        });
        await page.route(`**${route}`, async intercepted => {
          if (intercepted.request().resourceType() !== "document") return intercepted.continue();
          const response = await intercepted.fetch();
          const body = (await response.text()).replaceAll('type="image/avif"', 'type="image/x-disabled"');
          return intercepted.fulfill({ response, body });
        });
        await page.goto(route);
        const photo = page.locator(".auth-photo");
        await expect.poll(() => photo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
        const source = await photo.evaluate((image: HTMLImageElement) => image.currentSrc);
        expect(source).toContain(`sentinelas-${expectedWidth}-`);
        expect(source).toMatch(/\.webp$/);
        expect(photos).toHaveLength(1);
      } finally {
        await context.close();
      }
    });
  }
}

test("AVIF aprovado continua prioritário em telas móveis densas", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL, viewport: { width: 430, height: 932 }, deviceScaleFactor: 3
  });
  try {
    const page = await context.newPage();
    await page.goto("/login");
    await expect.poll(() => page.locator(".auth-photo").evaluate((image: HTMLImageElement) => image.currentSrc)).toMatch(/\.avif$/);
  } finally {
    await context.close();
  }
});
