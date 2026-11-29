# Testy

| Warstwa | Narzędzie | Pliki |
| --- | --- | --- |
| Jednostkowe: id, daty (Europe/Warsaw, zmiana czasu, rok przestępny, koniec miesiąca), walidacja, zapis | Vitest + fake-indexeddb | `src/**/*.test.ts` |
| Synchronizacja dwóch urządzeń: offline, konflikty, błąd sieci, edycja w trakcie wysyłki, duplikaty nawyków, usuwanie, paginacja | Vitest | `src/sync/engine.test.ts` |
| Kopia zapasowa: pełny cykl eksport → import, brak duplikatów, uszkodzone pliki | Vitest | `src/lib/backup.test.ts` |
| Baza: migracja od zera, RLS, IDOR, anon, konflikt wersji, ograniczenia | PostgreSQL 16 + psql | `supabase/tests` |
| E2E: kluczowe ścieżki, offline (service worker), responsywność, motyw, CSP, brak błędów konsoli, dostępność (axe, WCAG 2.2 AA) | Playwright (Chromium: desktop, tablet, Pixel 7) | `e2e/` |

Zasada: testu nie wyłączamy ani nie osłabiamy, aby przeszedł.

Lokalnie z preinstalowaną przeglądarką: `PW_CHROMIUM_PATH=/ścieżka/do/chromium npm run test:e2e`.
