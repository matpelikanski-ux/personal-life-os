-- Test Shugyō: jeden nawyk realizowany codziennie przez 100 kolejnych dni, pominięcie = powrót do dnia 1.
-- shugyo_start = dzień rozpoczęcia wyzwania (null = nawyk nie jest w Shugyō).
alter table public.habits add column if not exists shugyo_start date;
