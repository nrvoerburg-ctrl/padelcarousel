export const LEVEL_MIN = 5;
export const LEVEL_MAX = 8;
export const LEVEL_STEP = 0.5;
export const LEVEL_DEFAULT = 6.5;

/** Maakt van "06-1234 5678", "+31 6 12345678" of "0031612345678" → "0612345678". Ongeldig → null. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/[^0-9+]/g, '');
  d = d.replace(/^\+31/, '0').replace(/^0031/, '0').replace(/^00(?=6)/, '0');
  d = d.replace(/\D/g, '');
  return /^06\d{8}$/.test(d) ? d : null;
}

export function formatPhone(p: string | null | undefined): string {
  if (!p) return '';
  return /^06\d{8}$/.test(p) ? `06 ${p.slice(2, 6)} ${p.slice(6)}` : p;
}

export function isValidLevel(n: number): boolean {
  return n >= LEVEL_MIN && n <= LEVEL_MAX && Number.isInteger(n * 2);
}

export function formatLevel(n: number | string | null | undefined): string {
  if (n === null || n === undefined || n === '') return '–';
  return Number(n).toFixed(1).replace('.', ',');
}
