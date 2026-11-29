import { describe, expect, it } from 'vitest';
import { bestMatch, normalize, parseVoice } from './voice';

const today = '2026-12-02'; // środa
const p = (s: string) => parseVoice(s, today);

describe('parseVoice', () => {
  it('dodawanie zadań z terminem, czasem i obszarem', () => {
    expect(p('Dodaj zadanie oferta PFG na jutro')).toEqual({ kind: 'add-task', title: 'Oferta PFG', date: '2026-12-03', area: 'inne', minutes: null });
    expect(p('dodaj zadanie raport 30 minut na piątek obszar praca')).toEqual({ kind: 'add-task', title: 'Raport', date: '2026-12-04', area: 'praca', minutes: 30 });
    expect(p('dodaj kupić mleko')).toMatchObject({ kind: 'add-task', title: 'Kupić mleko', date: null });
    expect(p('dodaj zadanie trening na środę')).toMatchObject({ date: '2026-12-09' }); // dziś środa → następna
    expect(p('dodaj zadanie spacer dzisiaj pół godziny')).toMatchObject({ title: 'Spacer', date: today, minutes: 30 });
  });

  it('nawyki, odhaczanie, usuwanie, przenoszenie', () => {
    expect(p('dodaj nawyk zimny prysznic')).toEqual({ kind: 'add-habit', name: 'Zimny prysznic' });
    expect(p('Dodaj nawyk ćwiczenia oddechowe')).toEqual({ kind: 'add-habit', name: 'Ćwiczenia oddechowe' });
    expect(p('Czytanie minimum')).toEqual({ kind: 'habit', target: 'czytanie', status: 'minimal' });
    expect(p('nawyk trening pełne')).toEqual({ kind: 'habit', target: 'trening', status: 'full' });
    expect(p('Zrobione trening U12')).toEqual({ kind: 'done', target: 'trening u12' });
    expect(p('raport zrobione')).toEqual({ kind: 'done', target: 'raport' });
    expect(p('usuń spacer')).toEqual({ kind: 'delete', target: 'spacer' });
    expect(p('przenieś raport na poniedziałek')).toEqual({ kind: 'postpone', target: 'raport', date: '2026-12-07' });
    expect(p('przesuń raport')).toEqual({ kind: 'postpone', target: 'raport', date: '2026-12-03' });
    expect(p('odznacz raport')).toEqual({ kind: 'undone', target: 'raport' });
  });

  it('potwierdzenie, anulowanie, tryb dnia, nieznane', () => {
    expect(p('Tak')).toEqual({ kind: 'confirm' });
    expect(p('potwierdzam.')).toEqual({ kind: 'confirm' });
    expect(p('Anuluj')).toEqual({ kind: 'cancel' });
    expect(p('tryb ograniczony')).toEqual({ kind: 'mode', mode: 'limited' });
    expect(p('jaka jest pogoda')).toEqual({ kind: 'unknown', text: 'jaka jest pogoda' });
  });
});

describe('bestMatch', () => {
  const tasks = ['Trening U12', 'Oferta PFG', 'Spacer z psem', 'Raport miesięczny', 'Raport tygodniowy'];
  const m = (q: string) => bestMatch(q, tasks, (t) => t);
  it('bez polskich znaków i wielkości liter, częściowe nazwy', () => {
    expect(m('trening u12').item).toBe('Trening U12');
    expect(m('spacer').item).toBe('Spacer z psem');
    expect(m('raport miesieczny').item).toBe('Raport miesięczny');
    expect(m('oferte').item).toBe('Oferta PFG');
  });
  it('niejednoznaczne albo brak dopasowania', () => {
    expect(m('raport')).toMatchObject({ item: null, candidates: ['Raport miesięczny', 'Raport tygodniowy'] });
    expect(m('basen')).toEqual({ item: null, candidates: [] });
  });
  it('normalize', () => {
    expect(normalize('  Żółć, Łódź! ')).toBe('zolc lodz');
  });
});
