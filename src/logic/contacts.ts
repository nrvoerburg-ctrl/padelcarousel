// Export van spelers naar een CSV die Google Contacten kan importeren.

export interface ContactRow {
  name: string;
  email: string;
  phone: string | null; // 06xxxxxxxx
  member: boolean | null;
  level: number | string | null;
}

export const SUFFIX = 'PM PC';
export const LABEL = 'Padel Carousel';

const HEADERS = [
  'Name',
  'Given Name',
  'Family Name',
  'Group Membership',
  'E-mail 1 - Type',
  'E-mail 1 - Value',
  'Phone 1 - Type',
  'Phone 1 - Value',
  'Notes',
];

function cell(v: string): string {
  return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function internationalPhone(p: string | null): string {
  if (!p) return '';
  return /^06\d{8}$/.test(p) ? `+31 6 ${p.slice(2, 6)} ${p.slice(6)}` : p;
}

export function contactName(name: string): { full: string; given: string; family: string } {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const given = parts[0] ?? '';
  const family = [...parts.slice(1), SUFFIX].join(' ');
  return { full: `${[given, family].filter(Boolean).join(' ')}`, given, family };
}

export function toGoogleCsv(rows: ContactRow[]): string {
  const lines = [HEADERS.join(',')];
  for (const r of rows) {
    const n = contactName(r.name);
    const notes = [
      r.level != null && r.level !== '' ? `Niveau ${Number(r.level).toFixed(1).replace('.', ',')}` : '',
      r.member === true ? 'lid Pim Mulier' : r.member === false ? 'geen lid Pim Mulier' : '',
    ]
      .filter(Boolean)
      .join(' · ');
    lines.push(
      [
        n.full,
        n.given,
        n.family,
        `${LABEL} ::: * myContacts`,
        r.email ? 'Home' : '',
        r.email,
        r.phone ? 'Mobile' : '',
        internationalPhone(r.phone),
        notes,
      ]
        .map(cell)
        .join(','),
    );
  }
  // BOM zodat Excel en Google de é en ü goed lezen
  return '﻿' + lines.join('\r\n') + '\r\n';
}
