# Changelog

## 0.5.0 – 2026-11-30 (Kalendarz Google i komendy głosowe)
- Kalendarz Google bez serwera (Google Identity Services, model tokena): dzisiejsze wydarzenia na ekranie „Dziś”, zajęty czas odejmowany od planu dnia (w pracy i poza nią), przycisk „Do kalendarza” przy zadaniu (dzień, godzina, czas trwania). Client ID zapisany lokalnie; instrukcja w docs/GOOGLE_CALENDAR.md.
- Komendy głosowe po polsku (Web Speech API, reguły bez AI), domyślnie wyłączone: dodawanie zadań i nawyków (termin, minuty, obszar), odhaczanie, cofanie, przenoszenie, usuwanie, status nawyku, tryb dnia. Każda zmiana wymaga potwierdzenia „tak”/„nie” albo przyciskiem. Informacja, że mowę przetwarza Google.
- Nagłówki: CSP dopuszcza accounts.google.com/gsi i www.googleapis.com/calendar, COOP same-origin-allow-popups (okno logowania Google), mikrofon dozwolony dla aplikacji.

## 0.4.0 – 2026-11-30 (Test Shugyō)
- Test Shugyō 修行: jeden wybrany nawyk codziennie przez 100 kolejnych dni. Pełna wersja lub minimum zalicza dzień; odpoczynek, pominięcie albo brak wpisu po zakończeniu dnia = powrót do dnia 1 (bez wyjątków, także w dni regeneracji i dni spoza harmonogramu nawyku).
- Start wymaga ustalenia progu zaliczenia na gorszy dzień (wersja minimum). Aktywne może być jedno Shugyō naraz.
- Karta Shugyō na ekranach „Dziś” i „Nawyki”: dzień X z 100, pasek postępu, najlepsza seria, liczba resetów, przerwanie z potwierdzeniem, komunikat po ukończeniu.
- Baza: nowa kolumna `habits.shugyo_start` (migracja `20261130000000_shugyo.sql`).

## 0.3.0 – 2026-11-29 (Etap 2, część 2 i Etap 3)
- Ustawienia „Mój dzień”: godziny pracy, pobudki i snu, porannego planu i zamknięcia dnia, bufor (domyślnie 20%), dzień przeglądu tygodnia.
- Kontrola realności planu na ekranie „Dziś”: zadania „Praca” vs godziny pracy (pn–pt), pozostałe vs czas wolny, oba z buforem.
- Ostrzeżenia: przeciążony dzień, zadanie przeniesione 3 razy, nawyk pominięty 3 zaplanowane dni z rzędu. Przycisk „Na jutro” przy zadaniach (licznik przeniesień).
- Nawyki: edycja i zmiana kolejności; statystyki liczą się od dnia utworzenia nawyku.
- Ekran „Tydzień”: wyniki tygodnia (średni wynik, nawyki, priorytety, działania 1%, wynik każdego dnia), wykres 30 dni, maks. 3 cele kwartalne z postępem, jedno usprawnienie na kolejny tydzień (trafia do zadań na poniedziałek).
- Import zadań z Claude/ChatGPT: wklejenie JSON lub listy Markdown, podgląd, wybór, obszar i termin domyślny.
- Przypomnienia: plik kalendarza ICS (poranny plan, zamknięcie dnia, przegląd tygodnia) do dodania w Kalendarzu Google.
- GitHub Actions „Kopia nocna”: codzienne podtrzymanie Supabase i opcjonalna zaszyfrowana (age) kopia bazy jako artefakt na 30 dni (docs/BACKUP.md).
- Poprawka: kolumny typu `time` z Postgresa (GG:MM:SS) są akceptowane przy synchronizacji.

## 0.2.0 – 2026-11-29 (Etap 2, część 1 – ekran „Dziś” i nawyki)
- Ekran „Dziś” jako start aplikacji: Daily Score (priorytety 40%, nawyki 40%, działanie 1% 20%; brakujący składnik przelicza wagi), tryb dnia (normalny / ograniczony / regeneracja), 3 priorytety z wyborem z zadań, działanie 1% z podpowiedziami z poprzednich dni, nawyki na dziś (pełne / minimum / odpoczynek / pominięte, seria), podsumowanie zadań na dziś, zamknięcie dnia (energia 1–5, dwa pytania, zapis wyniku).
- Ekran „Nawyki”: dodawanie z wersją pełną i minimum oraz dniami tygodnia, seria, heatmapa 8 tygodni, usuwanie z potwierdzeniem.
- Seria nawyku nie przerywa się w dni wolne, dni „odpoczynek” i dni regeneracji.

## 0.1.1 – 2026-11-29 (czytelność interfejsu)
- Nowy wygląd, mobile-first: tekst 16–17 px, mocniejszy kontrast, karty, wyraźne nagłówki sekcji.
- Karta „Dzisiejszy postęp” z paskiem, data dnia nad tytułem.
- Formularz zadania: jedna linia z przyciskiem „Dodaj”, wybór terminu jako przełącznik Dziś/Jutro/Bez terminu.
- Okrągłe pola odhaczania, kolor obszaru, ikona kosza zamiast tekstu „Usuń”.
- Konto: link z maila wraca na adres aplikacji, z której zakładasz konto; przycisk „Wyślij link ponownie”; polskie komunikaty (wygasły link, niepotwierdzone konto, limit maili).
- Dolna nawigacja z podświetleniem aktywnej zakładki, odznaka synchronizacji w kolorze stanu.

## 0.1.0 – 2026-11-29 (Etap 1 – Fundament)
- Szkielet PWA, model danych, magazyn lokalny, synchronizacja, logowanie, lista zadań, eksport/import, motywy, CI.
