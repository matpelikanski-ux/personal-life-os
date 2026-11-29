import { describe, expect, it } from 'vitest';
import { habitLogId, uuidv7 } from './ids';

describe('uuidv7', () => {
  it('ma format UUID w wersji 7 i wariancie RFC', () => {
    expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it('jest unikalny i sortowalny w czasie', () => {
    const a = uuidv7(1_000);
    const b = uuidv7(2_000);
    expect(a < b).toBe(true);
    expect(new Set(Array.from({ length: 1000 }, () => uuidv7())).size).toBe(1000);
  });
  it('id wpisu nawyku jest deterministyczne', () => {
    expect(habitLogId('h1', '2026-11-29')).toBe('h1_2026-11-29');
  });
});
