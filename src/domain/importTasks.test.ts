import { describe, expect, it } from 'vitest';
import { parseMinutes, parseTaskList } from './importTasks';

const today = '2026-11-29';

describe('import zadań', () => {
  it('JSON z Claude w bloku kodu, różne nazwy pól', () => {
    const r = parseTaskList(
      '```json\n[{"title":"Konspekt treningu","area":"Piłka nożna","date":"jutro","estimate_min":30},{"tytuł":"Faktura","obszar":"finance","czas":"1,5 h"},"Zadzwonić do mamy"]\n```',
      today,
    );
    expect(r.error).toBeNull();
    expect(r.format).toBe('json');
    expect(r.items).toEqual([
      { title: 'Konspekt treningu', area: 'pilka', planned_for: '2026-11-30', estimate_min: 30 },
      { title: 'Faktura', area: 'finanse', planned_for: null, estimate_min: 90 },
      { title: 'Zadzwonić do mamy', area: null, planned_for: null, estimate_min: null },
    ]);
  });

  it('obiekt z polem tasks i błędny JSON', () => {
    expect(parseTaskList('{"tasks":[{"name":"A","due":"2026-12-05"}]}', today).items[0]).toMatchObject({ title: 'A', planned_for: '2026-12-05' });
    expect(parseTaskList('[{"title": "A",]', today).error).toContain('błąd składni');
    expect(parseTaskList('{"x": 1}', today).error).toContain('listy zadań');
  });

  it('lista Markdown z ChatGPT: pomija nagłówki, opisy i odhaczone', () => {
    const r = parseTaskList(
      '## Plan na jutro\nOto lista:\n1. **Oferta PFG** (45 min) #biznes\n2) Trening U12\n- [ ] Zakupy #dom\n- [x] Już zrobione\n* Spacer (1 h)',
      today,
    );
    expect(r.format).toBe('lista');
    expect(r.items.map((i) => i.title)).toEqual(['Oferta PFG', 'Trening U12', 'Zakupy', 'Spacer']);
    expect(r.items[0]).toMatchObject({ area: 'biznes', estimate_min: 45 });
    expect(r.items[3]!.estimate_min).toBe(60);
  });

  it('zwykłe linie bez punktorów i puste wejście', () => {
    expect(parseTaskList('A\n\nB', today).items.map((i) => i.title)).toEqual(['A', 'B']);
    expect(parseTaskList('   ', today).error).toBe('Wklej listę zadań.');
  });

  it('czas', () => {
    expect(parseMinutes('1 h 15 min')).toBe(75);
    expect(parseMinutes('20')).toBe(20);
    expect(parseMinutes('dużo')).toBeNull();
    expect(parseMinutes(5000)).toBeNull();
  });
});
