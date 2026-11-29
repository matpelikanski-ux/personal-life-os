# Bezpieczeństwo i prywatność

- **Dostęp do danych:** RLS włączone i wymuszone (`force`) na każdej tabeli; polityki `user_id = auth.uid()` dla SELECT/INSERT/UPDATE; brak DELETE; rola `anon` bez dostępu. Testy: `supabase/tests/10_rls_and_sync.sql` (odczyt, zmiana i podszycie się pod innego użytkownika, anon, DELETE, zmiana id).
- **Sekrety:** w repozytorium i w kodzie frontu brak sekretów. Front zna tylko publiczny URL i klucz anon Supabase (`.env.local`, poza repo).
- **Walidacja:** Zod po stronie klienta (zapis, import, dane z serwera) + ograniczenia CHECK w PostgreSQL.
- **XSS:** React escapuje treść; brak `dangerouslySetInnerHTML`; CSP `script-src 'self'` bez `unsafe-inline` (`public/_headers`), testowana w E2E.
- **Nagłówki:** CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `frame-ancestors 'none'`, COOP.
- **Sesja:** Supabase Auth (JWT, automatyczne odświeżanie); hasło min. 12 znaków; wylogowanie usuwa dane lokalne.
- **Prywatność:** brak analityki i usług zewnętrznych poza Supabase; dane w regionie UE (Frankfurt).
