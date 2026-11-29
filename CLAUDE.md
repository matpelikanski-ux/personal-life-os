# Instrukcje dla agentów (Claude Code i inni)

Przeczytaj najpierw **PROJECT_STATE.md** — zawiera aktualny etap, otwarte problemy i kolejne zadania.

## Zasady projektu
- Komunikacja z właścicielem (Mateusz) po polsku. Interfejs aplikacji po polsku.
- Budżet 0 zł/mies.: nie uruchamiaj płatnych usług, nie dodawaj zależności od płatnych API.
- Zakres: wersja „Daily 1% Lite” (DECISIONS.md). Funkcji spoza zakresu nie dodawaj bez akceptacji.
- Małe, odwracalne zmiany. Nie wyłączaj ani nie osłabiaj testów, aby przeszły.
- Funkcja jest ukończona dopiero po: implementacji, testach, `npm run check`, `npm run test:e2e`, `npm run test:db` (jeśli dotyczy bazy) i aktualizacji PROJECT_STATE.md.

## Architektura w skrócie
- Dane zawsze najpierw lokalnie (Dexie, `src/db`). Każdy zapis przez `save()`/`softDelete()` z `src/db/repo.ts` — waliduje (Zod, `src/domain/schema.ts`) i dodaje wpis do kolejki `outbox`.
- Synchronizacja: `src/sync/engine.ts` (push kolejki, pull po `server_seq`, nowsza zmiana `updated_at` wygrywa). Serwer egzekwuje to samo triggerem `lifeos_sync_guard`.
- Schemat bazy: `supabase/migrations`. Każda zmiana schematu = nowa migracja + aktualizacja `src/domain/schema.ts` + testy w `supabase/tests`.
- Brak twardego usuwania: `deleted_at`.
- Daty dnia jako `YYYY-MM-DD` w strefie Europe/Warsaw (`src/domain/dates.ts`).

## Bezpieczeństwo
- Żadnych sekretów w repozytorium ani we froncie. Front zna tylko publiczny klucz anon Supabase.
- RLS na każdej tabeli (test w `supabase/tests/10_rls_and_sync.sql` to wymusza).
- Dane z dziennika, zdrowia, finansów i pracy nie są wysyłane do zewnętrznych usług AI.
