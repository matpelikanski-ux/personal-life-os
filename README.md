# Life OS · Daily 1%

Osobisty system codziennego rozwoju: 3 priorytety, nawyki w wersji pełnej i minimalnej, jedno działanie „1%” dziennie, zamknięcie dnia i przegląd tygodnia. Aplikacja PWA działa offline i synchronizuje dane między urządzeniami. Koszt utrzymania: 0 zł.

Stan prac: **Etap 1 – Fundament** (szczegóły w [PROJECT_STATE.md](PROJECT_STATE.md)).

## Technologia

React + Vite + TypeScript (strict), Tailwind CSS, IndexedDB (Dexie) jako główny magazyn danych na urządzeniu, Supabase (PostgreSQL + Auth + Row Level Security) do synchronizacji, hosting Cloudflare Pages. Uzasadnienia decyzji: [DECISIONS.md](DECISIONS.md).

## Uruchomienie lokalne

```bash
npm ci
npm run dev            # http://localhost:5173
```

Bez pliku `.env` aplikacja działa w trybie „tylko na tym urządzeniu”. Aby włączyć synchronizację, skopiuj `.env.example` do `.env.local` i wpisz **Project URL** oraz klucz **anon/publishable** z Supabase (Project Settings → API). Nigdy nie wpisuj klucza `service_role` ani hasła do bazy.

## Konfiguracja Supabase (jednorazowo)

1. Utwórz projekt na [supabase.com](https://supabase.com) (plan Free, region Central EU – Frankfurt, **bez karty płatniczej**).
2. Otwórz **SQL Editor**, wklej zawartość `supabase/migrations/20261129000000_init.sql` i uruchom.
3. W **Authentication → Providers → Email** zostaw włączone logowanie e-mailem i hasłem; minimalna długość hasła: 12.
4. W **Authentication → URL Configuration** ustaw adres aplikacji (po wdrożeniu).

## Polecenia

| Polecenie | Co robi |
| --- | --- |
| `npm run check` | lint + typecheck + testy jednostkowe + build produkcyjny |
| `npm test` | testy jednostkowe i synchronizacji (Vitest) |
| `npm run test:db` | migracje na czystym PostgreSQL + testy RLS (wymaga `PGURL`) |
| `npm run test:e2e` | testy E2E w Chromium: desktop, tablet, Android (Playwright) |

## Dokumentacja

- [PROJECT_STATE.md](PROJECT_STATE.md) – aktualny etap, wyniki testów, otwarte problemy, kolejne kroki
- [DECISIONS.md](DECISIONS.md) – zaakceptowane decyzje i ich uzasadnienie
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – architektura, model danych, synchronizacja
- [docs/SECURITY.md](docs/SECURITY.md) – bezpieczeństwo i prywatność
- [docs/TESTING.md](docs/TESTING.md) – strategia testów
- [CHANGELOG.md](CHANGELOG.md)
