# DECISIONS

| Data | Decyzja | Uzasadnienie |
| --- | --- | --- |
| 2026-11-29 | Zakres „Daily 1% Lite”: pętla rano / dzień / wieczór / niedziela, ok. 5 min dziennie | Mateusz poprosił o uproszczenie; pełna specyfikacja to katalog dodatków na później |
| 2026-11-29 | PWA React + Vite + TS, dane local-first w IndexedDB, Supabase (Auth, Postgres, RLS), Cloudflare Pages; bez serwerów funkcji | 0 zł, offline od pierwszego dnia, kontrola dostępu w bazie, łatwa migracja (standardowy Postgres) |
| 2026-11-29 | 6 tabel: profiles, tasks, habits, habit_logs, days, goals | Minimalny model pokrywający zakres Lite |
| 2026-11-29 | Przypomnienia przez plik ICS zamiast push | Brak serwera = brak kosztów i złożoności; Android obsłuży przypomnienia z kalendarza |
| 2026-11-29 | Import z Claude/ChatGPT przez wklejenie JSON/Markdown; bez serwera MCP na start | Prostota; MCP jako możliwy dodatek |
| 2026-11-29 | Dane z Media Technology tylko jako ogólne tytuły zadań | Ochrona danych pracodawcy |
| 2026-11-29 | Konta Supabase i Cloudflare bez karty płatniczej, prywatne repo GitHub | Przekroczenie limitu = blokada, nie opłata |
| 2026-11-29 | Konflikty: nowsza zmiana rekordu (`updated_at`) wygrywa, egzekwowane po stronie klienta i triggerem w bazie | Jeden użytkownik, rzadkie konflikty; prostsze niż scalanie pól |
| 2026-11-29 | Klucz główny (user_id, id) z id tekstowym generowanym na urządzeniu; id wpisu nawyku = `<habit>_<data>`, id dnia = data | Brak duplikatów przy pracy offline na dwóch urządzeniach |
| 2026-11-29 | Brak DELETE przez API; usuwanie = `deleted_at` | Usunięcie synchronizuje się jak zmiana; ochrona przed utratą danych |
| 2026-11-29 | Wylogowanie czyści dane lokalne | Bezpieczeństwo na urządzeniu współdzielonym |
| 2026-11-29 | Nowa wersja PWA: baner „Odśwież” zamiast automatycznego przeładowania | Automatyczne przeładowanie mogło przerwać wpisywanie |
