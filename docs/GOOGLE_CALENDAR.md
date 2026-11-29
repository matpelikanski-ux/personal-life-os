# Kalendarz Google — konfiguracja (ok. 10 minut, 0 zł, bez karty)

Life OS łączy się z Kalendarzem Google **bezpośrednio z przeglądarki** (Google Identity Services, model tokena).
Nie ma serwera pośredniczącego i nie ma tokenów odświeżania: dostęp trwa krótko (ok. godziny), potem aplikacja
prosi o potwierdzenie w okienku Google. Potrzebny jest jeden **Client ID** — to identyfikator publiczny, nie hasło.

Źródła: [Get your Google API client ID](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid),
[Manage OAuth Clients](https://support.google.com/cloud/answer/15549257),
[Using the token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model).
Nazwy menu w konsoli Google mogą się nieznacznie różnić.

## Kroki
1. Wejdź na https://console.cloud.google.com i utwórz nowy projekt, np. `life-os` (bez konta rozliczeniowego).
2. **Włącz API:** menu „APIs & Services” → „Library” → wyszukaj **Google Calendar API** → „Enable”.
3. **Ekran zgody** (menu „Google Auth Platform”):
   - „Branding”: nazwa aplikacji `Life OS`, Twój e-mail jako adres pomocy i kontaktu.
   - „Audience”: typ **External**, status **Testing**. W „Test users” dodaj swój adres Gmail.
   - „Data access”: dodaj zakres `https://www.googleapis.com/auth/calendar.events`.
   Aplikacja w trybie Testing nie wymaga weryfikacji przez Google; logować się mogą tylko dodani użytkownicy testowi.
4. **Client ID:** „Google Auth Platform” → „Clients” → „Create client” → typ **Web application**.
   W „Authorized JavaScript origins” dodaj:
   - `https://personal-life-os-592.pages.dev`
   - (opcjonalnie, do testów podglądu) `https://kalendarz-google.personal-life-os-592.pages.dev`
   Adresów przekierowania nie trzeba. Kliknij „Create” i skopiuj **Client ID** (kończy się na `.apps.googleusercontent.com`).
   **Client secret nie jest potrzebny — nie wklejaj go nigdzie.**
5. W Life OS: **Ustawienia → Kalendarz Google** → wklej Client ID → „Zapisz” → „Połącz i sprawdź”.
   Google pokaże ostrzeżenie „Google hasn't verified this app” (to Twoja własna aplikacja w trybie testowym) → „Continue”.
   Client ID trzeba wpisać na każdym urządzeniu (telefon, komputer).

## Co robi aplikacja
- Czyta wydarzenia z **kalendarza głównego** na dziś i pokazuje je na ekranie „Dziś”. Wydarzenia z godziną zmniejszają
  dostępny czas w kontroli planu (w godzinach pracy i poza nimi). Całodniowe nie zajmują godzin.
- Przycisk kalendarza przy zadaniu tworzy wydarzenie (dzień, godzina, czas trwania) w kalendarzu głównym.
- Wydarzenia z ostatnich 7 dni są przechowywane tylko lokalnie w przeglądarce (nie trafiają do Supabase).
- „Odłącz na tym urządzeniu” usuwa Client ID i zapisane wydarzenia z urządzenia. Dostęp można też cofnąć na
  https://myaccount.google.com/permissions.
