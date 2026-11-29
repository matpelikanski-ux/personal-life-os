import AxeBuilder from '@axe-core/playwright';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from './fixtures';

test('dodanie zadania, zapis po przeładowaniu i odhaczenie', async ({ page }) => {
  await page.goto('/zadania');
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
    for (const path of ['/nawyki', '/dzis', '/zadania', '/tydzien', '/ustawienia']) {
      await page.goto(path);
      if (path === '/nawyki') {
        await page.getByLabel('Nazwa').fill('Czytanie');
        await page.getByLabel('Wersja pełna').fill('20 stron');
        await page.getByRole('button', { name: 'Dodaj nawyk' }).click();
        await expect(page.getByRole('heading', { name: 'Czytanie' })).toBeVisible();
        await page.getByRole('button', { name: 'Rozpocznij Shugyō' }).click();
        await page.getByLabel('Próg zaliczenia na gorszy dzień').fill('5 stron');
        await page.getByRole('button', { name: 'Zaczynam dziś' }).click();
        await expect(page.getByRole('progressbar', { name: 'Postęp Shugyō' })).toBeVisible();
      }
      if (path === '/dzis') {
        await page.getByLabel('Nowy priorytet').fill('Priorytet testowy');
        await page.getByRole('button', { name: 'Dodaj priorytet' }).click();
        await page.getByRole('button', { name: 'Pełne' }).click();
        await expect(page.getByRole('button', { name: 'Pełne' })).toHaveAttribute('aria-pressed', 'true');
      }
      if (path === '/zadania') {
        await page.getByLabel('Tytuł zadania').fill('Zadanie testowe');
        await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
        await page.getByText('Wklej listę z Claude / ChatGPT').click();
      }
      if (path === '/tydzien') {
        await page.getByLabel('Nowy cel').fill('Cel testowy');
        await page.getByRole('button', { name: 'Dodaj cel' }).click();
        await expect(page.getByText('Cel testowy', { exact: true })).toBeVisible();
      }
      const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      expect(res.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
    }
  });
}

test('pętla dnia: priorytety, działanie 1%, nawyk, wynik i zamknięcie dnia', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/dzis$/);
  await expect(page.getByRole('heading', { name: 'Dziś', exact: true })).toBeVisible();
  await expect(page.getByText('Brak nawyków na dziś')).toBeVisible();

  await page.getByRole('link', { name: 'Dodaj pierwszy nawyk' }).click();
  await page.getByLabel('Nazwa').fill('Czytanie');
  await page.getByLabel('Wersja pełna').fill('20 stron');
  await page.getByLabel('Wersja minimum').fill('1 strona');
  await page.getByRole('button', { name: 'Dodaj nawyk' }).click();
  await expect(page.getByRole('heading', { name: 'Czytanie' })).toBeVisible();

  const nav = page.getByRole('navigation', { name: /Główna/ }).filter({ visible: true });
  await nav.getByRole('link', { name: 'Dziś' }).click();

  for (const t of ['Trening U12', 'Oferta PFG', 'Spacer']) {
    await page.getByLabel('Nowy priorytet').fill(t);
    await page.getByRole('button', { name: 'Dodaj priorytet' }).click();
    await expect(page.getByText(t)).toBeVisible();
  }
  await expect(page.getByLabel('Nowy priorytet')).toHaveCount(0); // limit 3 priorytetów

  await page.getByRole('checkbox', { name: 'Zrobione: Trening U12' }).click();
  await page.getByLabel('Działanie 1% na dziś').fill('10 stron książki');
  await page.getByLabel('Działanie 1% na dziś').press('Enter');
  await page.getByRole('checkbox', { name: 'Działanie 1% zrobione' }).click();
  await page.getByRole('button', { name: 'Minimum' }).click();
  // priorytety 1/3·40 + nawyk 0.5·40 + 1%·20 = 13.3 + 20 + 20 = 53
  await expect(page.getByLabel('Daily Score: 53 na 100')).toBeVisible();

  await page.getByText('Ograniczony').click();
  await expect(page.getByText('Minimum: 1 strona')).toBeVisible();
  await expect(page.getByLabel('Daily Score: 73 na 100')).toBeVisible();

  await page.reload();
  await expect(page.getByLabel('Daily Score: 73 na 100')).toBeVisible();
  await page.getByRole('radio', { name: '4' }).check({ force: true });
  await page.getByLabel('Co dziś zrobiłem dobrze?').fill('Zrobiłem trening');
  await page.getByRole('button', { name: /Zamknij dzień/ }).click();
  await expect(page.getByRole('heading', { name: 'Dzień zamknięty' })).toBeVisible();
  await expect(page.getByText('4/5')).toBeVisible();

  await nav.getByRole('link', { name: 'Nawyki' }).click();
  await expect(page.getByText('zrobione 1 z 1 ostatnich dni')).toBeVisible();
});

test('Shugyō: wymagany próg, start, zaliczenie dnia na ekranie Dziś i przerwanie', async ({ page }) => {
  await page.goto('/nawyki');
  for (const name of ['Zimny prysznic', 'Czytanie']) {
    await page.getByLabel('Nazwa').fill(name);
    await page.getByRole('button', { name: 'Dodaj nawyk' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await page.getByRole('button', { name: 'Rozpocznij Shugyō' }).last().click();
  await page.getByRole('button', { name: 'Zaczynam dziś' }).click();
  await expect(page.getByRole('alert')).toHaveText(/Ustal próg zaliczenia/);
  await page.getByLabel('Próg zaliczenia na gorszy dzień').fill('10 minut czytania');
  await page.getByRole('button', { name: 'Zaczynam dziś' }).click();

  const panel = page.getByRole('region', { name: 'Shugyō' });
  await expect(panel.getByRole('heading', { name: 'Czytanie' })).toBeVisible();
  await expect(panel.getByText('Próg zaliczenia: 10 minut czytania')).toBeVisible();
  // tylko jedno Shugyō naraz
  await expect(page.getByRole('button', { name: 'Rozpocznij Shugyō' })).toHaveCount(0);

  const nav = page.getByRole('navigation', { name: /Główna/ }).filter({ visible: true });
  await nav.getByRole('link', { name: 'Dziś' }).click();
  const today = page.getByRole('region', { name: 'Shugyō' });
  await expect(today.getByText('Zaliczone 0 z 100')).toBeVisible();
  await today.getByRole('button', { name: 'Minimum' }).click();
  await expect(today.getByText('Zaliczone 1 z 100')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('region', { name: 'Shugyō' }).getByText('Zaliczone 1 z 100')).toBeVisible();

  await nav.getByRole('link', { name: 'Nawyki' }).click();
  await page.getByRole('region', { name: 'Shugyō' }).getByRole('button', { name: 'Przerwij' }).click();
  await page.getByRole('button', { name: 'Przerwij Shugyō' }).click();
  await expect(page.getByRole('region', { name: 'Shugyō' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rozpocznij Shugyō' })).toHaveCount(2);
});

test('plan dnia: godziny w profilu, przeciążenie i przenoszenie na jutro', async ({ page }) => {
  await page.goto('/ustawienia');
  for (const [label, v] of [['Praca od', '08:00'], ['Praca do', '16:00'], ['Pobudka', '07:00'], ['Sen od', '23:00']] as const) {
    await page.getByLabel(label).fill(v);
    await page.getByLabel(label).blur();
  }
  // przejście w aplikacji (bez przeładowania), aby ostatni zapis godzin zdążył trafić do IndexedDB
  await page.getByRole('navigation', { name: /Główna/ }).filter({ visible: true }).getByRole('link', { name: 'Zadania' }).click();
  await page.getByLabel('Tytuł zadania').fill('Wielki projekt');
  await page.getByLabel('Szacowany czas w minutach').fill('1000');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await expect(page.getByText('Wielki projekt')).toBeVisible();
  await page.goto('/dzis');
  await expect(page.getByText('Plan jest większy niż dostępny czas')).toBeVisible();
  await expect(page.getByText('Dzisiejszy plan przekracza dostępny czas.')).toBeVisible();

  await page.goto('/zadania');
  await page.getByRole('button', { name: 'Przenieś na jutro: Wielki projekt' }).click();
  await expect(page.getByText('przeniesione 1×')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Zaplanowane później/ })).toBeVisible();
  await page.goto('/dzis');
  await expect(page.getByText('Plan jest większy niż dostępny czas')).toHaveCount(0);
});

test('import listy z ChatGPT z podglądem', async ({ page }) => {
  await page.goto('/zadania');
  await page.getByText('Wklej listę z Claude / ChatGPT').click();
  await page.getByLabel('Lista zadań').fill('## Plan\n1. **Oferta PFG** (45 min) #biznes\n2. Trening U12\n- [x] Zrobione');
  await page.getByRole('button', { name: 'Pokaż podgląd' }).click();
  const preview = page.getByRole('list', { name: 'Podgląd importu' });
  await expect(preview.getByRole('checkbox')).toHaveCount(2);
  await preview.getByRole('checkbox', { name: /Trening U12/ }).uncheck();
  await page.getByLabel('Termin domyślny').selectOption('today');
  await page.getByRole('button', { name: 'Dodaj 1 zadań' }).click();
  await expect(page.getByText('Dodano zadań: 1.')).toBeVisible();
  await expect(page.getByText('Biznes / PFG · 45 min')).toBeVisible();
  await expect(page.getByText('Trening U12')).toHaveCount(0);
});

test('tydzień: cele kwartalne (maks. 3) i usprawnienie', async ({ page }) => {
  await page.goto('/tydzien');
  await expect(page.getByRole('heading', { name: 'Tydzień', exact: true })).toBeVisible();
  for (const g of ['Cel A', 'Cel B', 'Cel C']) {
    await page.getByLabel('Nowy cel').fill(g);
    await page.getByRole('button', { name: 'Dodaj cel' }).click();
    await expect(page.getByText(g, { exact: true })).toBeVisible();
  }
  await expect(page.getByLabel('Nowy cel')).toHaveCount(0);
  await page.getByRole('button', { name: 'Osiągnięty' }).first().click();
  await expect(page.getByLabel('Nowy cel')).toBeVisible();

  await page.getByLabel('Co zmienię w kolejnym tygodniu?').fill('Telefon poza sypialnią');
  await page.getByRole('button', { name: 'Zapisz usprawnienie' }).click();
  await expect(page.getByText('Na kolejny tydzień:')).toBeVisible();
});

test('przypomnienia: plik kalendarza ICS', async ({ page }) => {
  await page.goto('/ustawienia');
  await expect(page.getByRole('button', { name: 'Pobierz przypomnienia (.ics)' })).toBeDisabled();
  await page.getByLabel('Poranny plan').fill('06:30');
  await page.getByLabel('Poranny plan').blur();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Pobierz przypomnienia (.ics)' }).click();
  const file = await (await download).path();
  const { readFileSync } = await import('node:fs');
  const ics = readFileSync(file, 'utf8');
  expect(ics).toContain('DTSTART;TZID=Europe/Warsaw:');
  expect(ics).toContain('T063000');
  expect(ics).toContain('SUMMARY:Daily 1%: plan dnia');
});

test('Kalendarz Google: połączenie, wydarzenia na ekranie Dziś i dodanie zadania (atrapa Google)', async ({ page }) => {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
  const posted: unknown[] = [];
  // Atrapa Google Identity Services: od razu przyznaje token
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: 'window.google={accounts:{oauth2:{initTokenClient:function(c){return{requestAccessToken:function(){setTimeout(function(){c.callback({access_token:"test-token",expires_in:3600})},0)}}}}}};',
    }),
  );
  await page.route('https://www.googleapis.com/calendar/v3/**', async (route) => {
    expect(route.request().headers()['authorization']).toBe('Bearer test-token');
    if (route.request().method() === 'POST') {
      posted.push(route.request().postDataJSON());
      return route.fulfill({ json: { id: 'new' } });
    }
    return route.fulfill({
      json: {
        items: [
          { id: 'a', summary: 'Spotkanie z klientem', start: { dateTime: `${today}T10:00:00+01:00` }, end: { dateTime: `${today}T11:00:00+01:00` } },
          { id: 'b', summary: 'Urodziny Ani', start: { date: today }, end: { date: '2099-01-01' } },
        ],
      },
    });
  });

  await page.goto('/ustawienia');
  await page.getByLabel('Client ID (z Google Cloud)').fill('zly-identyfikator');
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(/nie wygląda na Client ID/);
  await page.getByLabel('Client ID (z Google Cloud)').fill('123-abc.apps.googleusercontent.com');
  await page.getByRole('button', { name: 'Zapisz', exact: true }).click();
  await page.getByRole('button', { name: 'Połącz i sprawdź' }).click();
  await expect(page.getByText('Połączono. Wydarzenia na dziś: 2.')).toBeVisible();

  const nav = page.getByRole('navigation', { name: /Główna/ }).filter({ visible: true });
  await nav.getByRole('link', { name: 'Dziś' }).click();
  const cal = page.getByRole('region', { name: 'Kalendarz' });
  await expect(cal.getByText('Spotkanie z klientem')).toBeVisible();
  await expect(cal.getByText('cały dzień')).toBeVisible();
  // bez godzin w profilu plan nie liczy zajętego czasu (odejmowanie sprawdzają testy jednostkowe planCheck)

  await nav.getByRole('link', { name: 'Zadania' }).click();
  await page.getByLabel('Tytuł zadania').fill('Oferta PFG');
  await page.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await page.getByRole('button', { name: 'Dodaj do kalendarza: Oferta PFG' }).click();
  const form = page.getByRole('form', { name: 'Do kalendarza: Oferta PFG' });
  await form.getByLabel('Godzina').fill('14:30');
  await form.getByLabel('Czas (min)').fill('45');
  await form.getByRole('button', { name: 'Dodaj do kalendarza', exact: true }).click();
  await expect(page.getByText('Dodano do Kalendarza Google.')).toBeVisible();
  expect(posted).toEqual([
    expect.objectContaining({
      summary: 'Oferta PFG',
      start: { dateTime: `${today}T14:30:00`, timeZone: 'Europe/Warsaw' },
      end: { dateTime: `${today}T15:15:00`, timeZone: 'Europe/Warsaw' },
    }),
  ]);
});

test('komendy głosowe: wyłączone domyślnie, dodanie z potwierdzeniem „tak”, anulowanie „nie” (atrapa mowy)', async ({ page }) => {
  // Atrapa Web Speech API: kolejne wypowiedzi z kolejki window.__say
  await page.addInitScript(() => {
    const w = window as unknown as { __say: string[]; SpeechRecognition: unknown };
    w.__say = [];
    w.SpeechRecognition = class {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        setTimeout(() => {
          const t = w.__say.shift();
          if (t === undefined) this.onerror?.({ error: 'no-speech' });
          else this.onresult?.({ results: [[{ transcript: t }]] });
          this.onend?.();
        }, 50);
      }
      abort() {}
    };
  });
  const say = (...t: string[]) => page.evaluate((list) => (window as unknown as { __say: string[] }).__say.push(...list), t);

  await page.goto('/zadania');
  await expect(page.getByRole('button', { name: 'Polecenie głosowe' })).toHaveCount(0);

  await page.goto('/ustawienia');
  await page.getByLabel('Włącz komendy głosowe na tym urządzeniu').check();
  const nav = page.getByRole('navigation', { name: /Główna/ }).filter({ visible: true });
  await nav.getByRole('link', { name: 'Zadania' }).click();

  await say('Dodaj zadanie raport miesięczny na dziś 30 minut', 'tak');
  await page.getByRole('button', { name: 'Polecenie głosowe' }).click();
  const panel = page.getByRole('region', { name: 'Komendy głosowe' });
  await expect(panel.getByText(/Gotowe\. Dodać zadanie „Raport miesięczny” na dziś, 30 min/)).toBeVisible();
  await expect(page.getByText('Raport miesięczny', { exact: true })).toBeVisible();

  await say('usuń raport', 'nie');
  await page.getByRole('button', { name: 'Polecenie głosowe' }).click();
  await expect(panel.getByText('Anulowano. Nic nie zmieniłem.')).toBeVisible();
  await expect(page.getByText('Raport miesięczny', { exact: true })).toBeVisible();

  await say('zrobione raport miesięczny');
  await page.getByRole('button', { name: 'Polecenie głosowe' }).click();
  await expect(panel.getByText('Oznaczyć „Raport miesięczny” jako zrobione?')).toBeVisible();
  await panel.getByRole('button', { name: 'Potwierdź' }).click();
  await expect(page.getByRole('checkbox', { name: /Raport miesięczny/ })).toBeChecked();

  await say('jaka jest pogoda');
  await page.getByRole('button', { name: 'Polecenie głosowe' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Nie rozumiem: „jaka jest pogoda”.');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`)).toEqual([]);
  await panel.getByRole('button', { name: 'Zamknij' }).click();
  await expect(panel).toHaveCount(0);
});
