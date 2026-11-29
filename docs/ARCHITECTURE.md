# Architektura (Daily 1% Lite)

```
Przeglądarka / PWA (telefon, tablet, komputer)
 ├─ UI (React)  ──zapis──▶  repo.save()  ──▶  IndexedDB (Dexie): tabele + outbox
 │                                              │
 │                         sync/engine.ts  ◀────┘  (push outbox, pull po server_seq)
 │                                │ HTTPS (PostgREST, JWT użytkownika)
 ▼                                ▼
Cloudflare Pages (pliki statyczne)   Supabase: Auth + PostgreSQL (RLS, trigger lifeos_sync_guard)
```

## Model danych
| Tabela | Klucz | Uwagi |
| --- | --- | --- |
| profiles | `profile` | godziny pracy/snu, bufor %, godziny rytuałów |
| tasks | UUID v7 | obszar, projekt (etykieta), termin, plan na dzień, szacowany czas, status, licznik przeniesień |
| habits | UUID v7 | wersja pełna i minimum, dni tygodnia (maska bitowa pon=bit0) |
| habit_logs | `<habit_id>_<YYYY-MM-DD>` | status: full / minimal / rest / skipped |
| days | `YYYY-MM-DD` | tryb dnia, ≤3 priorytety, działanie 1%, energia, refleksja, wynik |
| goals | UUID v7 | cele kwartalne (`2027-Q1`), miernik, postęp |

Kolumny wspólne: `user_id` (tylko serwer), `id`, `updated_at`, `deleted_at`, `server_seq` (tylko serwer).

## Synchronizacja
1. Zapis lokalny + wpis w `outbox` w jednej transakcji.
2. Push: aktualne wersje rekordów z kolejki → `upsert` (on conflict `user_id,id`). Trigger odrzuca wersje starsze niż zapisana. Wpis znika z kolejki tylko, jeśli rekord nie zmienił się w trakcie wysyłki.
3. Pull: rekordy z `server_seq` > kursor (strony po 500), walidacja Zod, zapis jeśli `updated_at` ≥ lokalnej.
4. Wyzwalacze: 1,5 s po zmianie, powrót sieci, powrót do karty, co 5 min, przycisk „Synchronizuj teraz”.
