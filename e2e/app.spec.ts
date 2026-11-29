import AxeBuilder from '@axe-core/playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './fixtures';

test('dodanie zadania, zapis po przeładowaniu i odhaczenie', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Zadania' })).toBeVisible();
  await page.getByLabel('Tytuł zadania').fill('Konspekt treningu U12');
  await page.getByLabel('Szacowany czas w minutach').fill('30');
  await page.getByRole('button', { name: 'Dodaj' }).click();
  await expect(page.getByText('Konspekt treningu U12')).toBeVisible();
  await expect(page.getByText('Praca · 30 min')).toBeVisible();

  await page.reload();
  const item = page.getByRole('checkbox', { name: 'Konspekt treningu U12' });
  await expect(item).toBeVisible();
  await item.click(); // zadanie przenosi się do grupy „Zrobione dziś”
  await expect(page.getByRole('heading', { name: /Zrobione dziś/ })).toBeVisible();
});

test('walidacja: puste zadanie i błędny czas nie są zapisywane', async ({ page }) => {
  await page.goto('/zadania');
  await page.getByRole('button', { name: 'Dodaj' }).click();
  await expect(page.getByRole('alert')).toHaveText('Wpisz tytuł zadania.');
  await page.getByLabel('Tytuł zadania').fill('X');
  await page.getByLabel('Szacowany czas w minutach').fill('abc');
  await page.getByRole('button', { name: 'Dodaj' }).click();
  await expect(page.getByRole('alert')).toContainText('liczba minut');
  await expect(page.getByText('Brak zadań')).toBeVisible();
});

test('usuwanie wymaga potwierdzenia', async ({ page }) => {
  await page.goto('/zadania');
  await page.getByLabel('Tytuł zadania').fill('Do usunięcia');
  await page.getByRole('button', { name: 'Dodaj' }).click();
  await page.getByRole('button', { name: 'Usuń zadanie: Do usunięcia' }).click();
  await page.getByRole('button', { name: 'Anuluj' }).click();
  await expect(page.getByText('Do usunięcia')).toBeVisible();
  await page.getByRole('button', { name: 'Usuń zadanie: Do usunięcia' }).click();
  await page.getByRole('button', { name: 'Usuń', exact: true }).click();
  await expect(page.getByText('Do usunięcia')).toHaveCount(0);
});

test('eksport i odtworzenie kopii w czystej przeglądarce', async ({ page, browser }) => {
  await page.goto('/zadania');
  await page.getByLabel('Tytuł zadania').fill('Zadanie z kopii');
  await page.getByRole('button', { name: 'Dodaj' }).click();
  await expect(page.getByText('Zadanie z kopii')).toBeVisible();
  await page.goto('/ustawienia');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Eksportuj dane (JSON)' }).click();
  // ścieżka bez polskich znaków: setInputFiles nie wczytuje plików z nazw katalogów testu zawierających diakrytyki
  const file = join(mkdtempSync(join(tmpdir(), 'lifeos-')), 'kopia.json');
  await (await download).saveAs(file);

  const fresh = await browser.newContext();
  const p2 = await fresh.newPage();
  await p2.goto('/ustawienia');
  await expect(p2.getByRole('heading', { name: 'Kopia zapasowa' })).toBeVisible();
  await p2.getByLabel('Plik kopii zapasowej').setInputFiles(file);
  await expect(p2.getByRole('status').filter({ hasText: /Dodano: \d/ })).toContainText('Dodano: 1,');
  await p2.goto('/zadania');
  await expect(p2.getByText('Zadanie z kopii')).toBeVisible();
  await fresh.close();
});

test('działa offline po pierwszym uruchomieniu (PWA)', async ({ page, context }) => {
  await page.goto('/zadania');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload(); // strona pod kontrolą service workera
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Zadania' })).toBeVisible();
  await page.getByLabel('Tytuł zadania').fill('Dodane offline');
  await page.getByRole('button', { name: 'Dodaj' }).click();
  await expect(page.getByText('Dodane offline')).toBeVisible();
  await context.setOffline(false);
});

test('nawigacja, motyw ciemny i brak poziomego przewijania', async ({ page }) => {
  await page.goto('/zadania');
  const nav = page.getByRole('navigation', { name: /Główna/ }).filter({ visible: true });
  await nav.getByRole('link', { name: 'Ustawienia' }).click();
  await expect(page.getByRole('heading', { name: 'Ustawienia' })).toBeVisible();
  await page.getByLabel('Ciemny').check();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

for (const theme of ['light', 'dark'] as const) {
  test(`dostępność WCAG 2.2 AA (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    for (const path of ['/zadania', '/ustawienia']) {
      await page.goto(path);
      if (path === '/zadania') {
        await page.getByLabel('Tytuł zadania').fill('Zadanie testowe');
        await page.getByRole('button', { name: 'Dodaj' }).click();
      }
      const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
    }
  });
}
