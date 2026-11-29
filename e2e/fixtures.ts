import { test as base, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Ta sama polityka CSP co w produkcji (public/_headers) — wykrywa naruszenia już w testach.
const csp = /Content-Security-Policy: (.+)/.exec(readFileSync('public/_headers', 'utf8'))![1]!.trim();

// Automatyczny fixture: każdy test kończy się niepowodzeniem, jeśli w konsoli pojawi się błąd.
export const test = base.extend<{ consoleErrors: string[] }>({
  consoleErrors: [async ({ page }, provide) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', async (route) => {
      if (route.request().resourceType() !== 'document') return route.continue();
      const res = await route.fetch();
      await route.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } });
    });
    await provide(errors);
    expect(errors, 'Błędy w konsoli').toEqual([]);
  }, { auto: true }],
});
export { expect };
