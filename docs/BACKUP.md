# Kopia zapasowa i podtrzymanie Supabase

Workflow `.github/workflows/backup.yml` uruchamia się co noc (oraz ręcznie: Actions → Kopia nocna → Run workflow). Koszt: 0 zł (ok. 1 min z 2000 darmowych minut Actions miesięcznie).

## 1. Podtrzymanie projektu (zalecane, 2 minuty)
Darmowy Supabase usypia projekt po 7 dniach bez ruchu. Codzienne zapytanie temu zapobiega.

GitHub → repozytorium → **Settings → Secrets and variables → Actions → New repository secret**:
- `SUPABASE_URL` = `https://<projekt>.supabase.co`
- `SUPABASE_PUBLISHABLE_KEY` = klucz `sb_publishable_…` (ten sam co w Cloudflare)

## 2. Zaszyfrowana kopia bazy (opcjonalnie, 10 minut)
Kopia jest szyfrowana kluczem publicznym [age](https://github.com/FiloSottile/age); odszyfrować ją może tylko właściciel klucza prywatnego.

1. Na swoim komputerze zainstaluj age i wygeneruj klucz: `age-keygen -o lifeos-backup-key.txt`. Plik trzymaj bezpiecznie (np. menedżer haseł). **Bez niego kopii nie da się odczytać.**
2. Z pliku skopiuj linię `# public key: age1…` i dodaj sekret `BACKUP_AGE_RECIPIENT` = `age1…`.
3. W Supabase: **Connect → Session pooler** (adres IPv4, bo serwery GitHub nie mają IPv6), skopiuj connection string i wstaw w nim swoje hasło do bazy. Dodaj go jako sekret `SUPABASE_DB_URL`. Hasło wpisujesz tylko w GitHubie, nikomu go nie przekazuj.
4. Actions → Kopia nocna → **Run workflow**, sprawdź, że oba zadania są zielone, a w podsumowaniu jest artefakt `lifeos-RRRR-MM-DD.sql.age`.

Kopie są przechowywane 30 dni jako artefakty workflow (prywatne, widoczne tylko dla właściciela repozytorium).

## Odtworzenie
```sh
age -d -i lifeos-backup-key.txt lifeos-2026-12-01.sql.age > dump.sql
psql "<connection string nowej bazy>" -f dump.sql
```
Zrzut zawiera tylko schemat `public` (tabele aplikacji). Konta logowania (`auth`) tworzy się na nowo; po zalogowaniu dane są przypisane przez `user_id`, więc przy przenosinach do nowego projektu trzeba podmienić `user_id` na id nowego konta.

Niezależnie od tego w aplikacji jest **Ustawienia → Kopia zapasowa → Eksportuj dane (JSON)**, która działa bez żadnej konfiguracji.
