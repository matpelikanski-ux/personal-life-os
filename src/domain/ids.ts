/** UUID v7 (RFC 9562): sortowalny w czasie, generowany na urządzeniu — działa offline bez kolizji. */
export function uuidv7(now: number = Date.now()): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let ts = now;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ts % 256;
    ts = Math.floor(ts / 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x70;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Id wpisu nawyku jest deterministyczne: ten sam nawyk i dzień na dwóch urządzeniach = ten sam rekord. */
export const habitLogId = (habitId: string, date: string): string => `${habitId}_${date}`;
