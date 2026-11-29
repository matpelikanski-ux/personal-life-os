# PROJECT_STATE

_Ostatnia aktualizacja: 2026-11-30_

## Aktualny etap
**Etapy 1–3 wersji Daily 1% Lite zrealizowane** (PR #3). Do zrobienia po stronie właściciela: sekrety dla kopii nocnej (docs/BACKUP.md), test synchronizacji na dwóch urządzeniach.

Dodatki po Lite (decyzja Mateusza 2026-11-29): **Kalendarz Google** (`src/lib/gcal.ts`, `src/domain/calendar.ts`, docs/GOOGLE_CALENDAR.md; wymaga Client ID z Google Cloud) i **komendy głosowe** (`src/domain/voice.ts`, `src/data/voice.ts`, `src/ui/VoiceButton.tsx`; domyślnie wyłączone, bo Chrome na Androidzie wysyła mowę do Google).

Dodatek po Lite: **Test Shugyō** (100 dni jednego nawyku, twardy reset), `src/domain/shugyo.ts`, `src/ui/ShugyoPanel.tsx`. Migracja `20261130000000_shugyo.sql` uruchomiona w Supabase 2026-11-29.

Plan Lite: Etap 1 Fundament → Etap 2 Pętla Daily 1% (ekran Dziś, nawyki, tryby dnia, poranek, zamknięcie dnia, Daily Score, heatmapa) → Etap 3 Tydzień i wdrożenie (przegląd tygodnia, cele kwartalne, import Claude/ChatGPT, przypomnienia ICS, kopia nocna, wdrożenie Cloudflare Pages).

## Zrealizowane w Etapie 1
- Szkielet: Vite 8 + React 19 + TypeScript 7 (strict, `noUncheckedIndexedAccess`), Tailwind 4, oxlint.
- Model danych (6 tabel): `profiles`, `goals`, `tasks`, `habits`, `habit_logs`, `days` — schematy Zod (`src/domain/schema.ts`) i migracja SQL z RLS (`supabase/migrations`).
- Magazyn lokalny IndexedDB (Dexie) z kolejką zmian `outbox`; zapis zawsze lokalny, walidowany.
- Silnik synchronizacji (push/pull, kursor `server_seq`, nowsza zmiana wygrywa, deterministyczne id wpisów nawyków i dni).
- Logowanie e-mail + hasło (Supabase Auth); wylogowanie czyści dane z urządzenia.
- Eksport pełnych danych do JSON i odtworzenie z pliku (walidacja, bez duplikatów, nowsza wersja wygrywa).
- Interfejs: nawigacja boczna (desktop) i dolna (telefon), lista zadań (dodawanie, odhaczanie, usuwanie z potwierdzeniem, grupy: zaległe/dziś/później/bez terminu/zrobione dziś), ustawienia, motyw jasny/ciemny/systemowy, wskaźnik synchronizacji.
- PWA: manifest PL, ikony, service worker (offline), baner „nowa wersja” zamiast samoczynnego przeładowania.
- Nagłówki bezpieczeństwa i CSP (`public/_headers`, Cloudflare Pages).
- CI GitHub Actions: lint, typecheck, testy, build, migracje + RLS na PostgreSQL 16, E2E.

## Wyniki testów (2026-11-29, środowisko chmurowe)
| Zestaw | Wynik |
| --- | --- |
| `npm run lint` (oxlint, ostrzeżenia = błędy) | 0 problemów |
| `npm run typecheck` | 0 błędów |
| `npm test` (Vitest) | 25/25 |
| `npm run test:db` (PostgreSQL 16, RLS, IDOR, konflikty, ograniczenia) | zaliczone |
| `npm run test:e2e` (Chromium: 1440 px, 820 px, Pixel 7; CSP produkcyjne; brak błędów konsoli; axe WCAG 2.2 AA jasny/ciemny) | 24/24 |
| `npm run build` | OK |

## Niezweryfikowane (wymaga Mateusza lub kont)
- Synchronizacja z prawdziwym projektem Supabase (czeka na Project URL i klucz anon). Logika jest przetestowana na atrapie serwera i na PostgreSQL z tymi samymi triggerami/RLS, ale nie na żywym Supabase/PostgREST.
- Instalacja PWA i działanie na fizycznym telefonie z Androidem.
- Wdrożenie na Cloudflare Pages (Etap 3).

## Otwarte problemy (KNOWN_ISSUES)
1. `npm audit`: 4 umiarkowane podatności w `glob`/`minimatch` używanych przez `workbox-build` (narzędzie budowania PWA, nie trafia do aplikacji). Poprawka wymaga obniżenia vite-plugin-pwa do 1.1 — czekamy na aktualizację.
2. Paczka JS ma ok. 550 kB (170 kB gzip), głównie klient Supabase. Do rozważenia ładowanie leniwe w Etapie 3.
3. Kursor synchronizacji opiera się na sekwencji: przy równoczesnych transakcjach na serwerze zmiana może zostać pominięta do pełnej resynchronizacji. Dla jednego użytkownika ryzyko bardzo małe; zabezpieczenie (okno nakładania kursora) planowane w Etapie 3.
4. Rozstrzyganie konfliktów opiera się na zegarze urządzenia (`updated_at`). Przy mocno przestawionym zegarze nowsza zmiana może przegrać.
5. Supabase Free wstrzymuje projekt po 7 dniach bez aktywności, a nocna kopia (która go podtrzymuje) powstaje w Etapie 3.

## Kolejne zadania
1. Mateusz: utworzyć prywatne repo `life-os` i projekt Supabase (Frankfurt, bez karty), uruchomić migrację w SQL Editor, przekazać Project URL + klucz anon.
2. Test synchronizacji na żywym Supabase (2 przeglądarki) i poprawki.
3. Po Lite (do decyzji Mateusza): dodatki z katalogu discovery, np. Google Calendar, moduły finansów/zdrowia, XP. Do rozważenia: podział paczki JS (code splitting), dni pracy konfigurowalne w profilu.
