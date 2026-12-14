// =====================================================================
// OEFENVERSIE: een nep-database die alleen in de browser leeft.
// Wordt alleen gebruikt in de demo-build (/demo/). Niets komt in Supabase.
// Gegevens blijven bewaard tot je op "Opnieuw beginnen" klikt of het
// tabblad sluit (sessionStorage).
// =====================================================================
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type DB = Record<string, Row[]>;

const KEY = 'pc-demo-db';
const ME_KEY = 'pc-demo-me';
const ADMIN_ID = 'niels';
const uid = () => Math.random().toString(36).slice(2, 10);

const PLAYERS: [string, string, number, boolean][] = [
  ['niels', 'Niels', 6, true],
  ['sanne', 'Sanne V', 5, true],
  ['joost', 'Joost K', 5.5, true],
  ['mark', 'Mark B', 7, false],
  ['eva', 'Eva D', 6.5, true],
  ['tim', 'Tim S', 7.5, true],
  ['lotte', 'Lotte M', 8, false],
  ['bram', 'Bram H', 5, true],
  ['iris', 'Iris P', 6, true],
  ['daan', 'Daan W', 6.5, false],
  ['fleur', 'Fleur J', 7, true],
  ['koen', 'Koen L', 5.5, true],
  ['noor', 'Noor A', 8, true],
  ['ruben', 'Ruben T', 7.5, false],
  ['olivier', 'Olivier', 6, true],
  ['renske', 'Renske', 6.5, true],
  ['thijs', 'Thijs', 5.5, true],
  ['yvette', 'Yvette', 7, true],
];

function seed(): DB {
  const today = new Date();
  const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const db: DB = { profiles: [], player_details: [], tournaments: [], registrations: [], rounds: [], matches: [], admins: [] };
  PLAYERS.forEach(([id, name, level, member], i) => {
    db.profiles.push({ id, name, created_at: String(i) });
    db.player_details.push({ id, phone: '06' + String(10000000 + i * 1111111).slice(0, 8), member, level, note: null });
  });
  db.tournaments.push({ id: 'oefen', name: 'Oefentoernooi', date: iso, courts: [1, 2, 3], status: 'open', created_at: '' });
  PLAYERS.slice(0, 15).forEach(([id], i) =>
    db.registrations.push({ tournament_id: 'oefen', player_id: id, active: true, paid: false, paused: false, created_at: String(i) }),
  );
  db.admins.push({ email: 'niels@oefen.nl' });
  return db;
}

function load(): DB {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* geen opslag beschikbaar */
  }
  return seed();
}

let db = load();
const me = (() => {
  try {
    return sessionStorage.getItem(ME_KEY) || ADMIN_ID;
  } catch {
    return ADMIN_ID;
  }
})();
const emailOf = (id: string) => `${id}@oefen.nl`;

const listeners = new Set<() => void>();
function changed() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    /* negeren */
  }
  setTimeout(() => listeners.forEach((f) => f()), 30);
}

class Query {
  op = 'select';
  filters: [string, any][] = [];
  payload: any;
  ord: [string, boolean] | null = null;
  one = false;
  constructor(public table: string) {}
  select() { return this; }
  eq(c: string, v: any) { this.filters.push([c, v]); return this; }
  order(c: string, o?: { ascending?: boolean }) { this.ord = [c, o?.ascending !== false]; return this; }
  insert(p: any) { this.op = 'insert'; this.payload = p; return this; }
  update(p: any) { this.op = 'update'; this.payload = p; return this; }
  upsert(p: any) { this.op = 'upsert'; this.payload = p; return this; }
  delete() { this.op = 'delete'; return this; }
  maybeSingle() { this.one = true; return this; }
  single() { this.one = true; return this; }
  then(res: any, rej: any) { return Promise.resolve().then(() => this.exec()).then(res, rej); }
  private match(r: Row) { return this.filters.every(([c, v]) => r[c] === v); }
  private exec() {
    const rows = (db[this.table] ??= []);
    const isAdmin = me === ADMIN_ID;
    const adminOnly = ['tournaments', 'rounds', 'matches', 'admins'];
    if (this.op !== 'select' && adminOnly.includes(this.table) && !isAdmin) {
      return { data: null, error: { message: 'Alleen de beheerder mag dit' } };
    }
    if (this.op === 'insert') {
      const r = this.table === 'tournaments'
        ? { id: uid(), status: 'open', created_at: new Date().toISOString(), courts: [1, 2, 3, 4, 5, 6, 7, 8], ...this.payload }
        : { id: uid(), created_at: new Date().toISOString(), ...this.payload };
      if (this.table === 'matches') Object.assign(r, { score_a: null, score_b: null, entered_by: null });
      rows.push(r);
      changed();
      return { data: this.one ? r : [r], error: null };
    }
    if (this.op === 'upsert') {
      const p = this.payload;
      const ex = p.player_id ? rows.find((r) => r.tournament_id === p.tournament_id && r.player_id === p.player_id) : rows.find((r) => r.id === p.id);
      if (ex) Object.assign(ex, p);
      else rows.push({ paid: false, paused: false, created_at: new Date().toISOString(), ...p });
      changed();
      return { data: null, error: null };
    }
    if (this.op === 'update') {
      rows.filter((r) => this.match(r)).forEach((r) => Object.assign(r, this.payload));
      changed();
      return { data: null, error: null };
    }
    if (this.op === 'delete') {
      const gone = rows.filter((r) => this.match(r));
      db[this.table] = rows.filter((r) => !this.match(r));
      if (this.table === 'rounds') db.matches = db.matches.filter((m) => !gone.some((g) => g.id === m.round_id));
      if (this.table === 'tournaments') {
        for (const t of ['registrations', 'rounds', 'matches']) db[t] = db[t].filter((r) => !gone.some((g) => g.id === r.tournament_id));
      }
      changed();
      return { data: null, error: null };
    }
    let out = rows.filter((r) => this.match(r)).map((r) => structuredClone(r));
    if (this.table === 'player_details' && !isAdmin) out = out.filter((r) => r.id === me);
    if (this.table === 'admins' && !isAdmin) out = [];
    if (this.ord) {
      const [c, asc] = this.ord;
      out.sort((a, b) => (a[c] < b[c] ? -1 : a[c] > b[c] ? 1 : 0) * (asc ? 1 : -1));
    }
    return { data: this.one ? out[0] ?? null : out, error: null };
  }
}

function rpc(name: string, a: any) {
  const ok = (data: any = null) => ({ data, error: null });
  const err = (message: string) => ({ data: null, error: { message } });
  const t = a?.t ? db.tournaments.find((x) => x.id === a.t) : null;
  switch (name) {
    case 'is_admin':
      return ok(me === ADMIN_ID);
    case 'admin_players':
      if (me !== ADMIN_ID) return err('Alleen voor de beheerder');
      return ok(
        db.profiles
          .map((p) => {
            const d = db.player_details.find((x) => x.id === p.id) ?? {};
            return { id: p.id, name: p.name, email: emailOf(p.id), phone: d.phone ?? null, member: d.member ?? null, level: d.level ?? null, note: d.note ?? null, created_at: p.created_at };
          })
          .sort((x, y) => x.name.localeCompare(y.name)),
      );
    case 'set_registration': {
      if (!t) return err('Toernooi bestaat niet');
      if (t.status === 'finished') return err('Dit toernooi is al afgelopen');
      const ex = db.registrations.find((r) => r.tournament_id === a.t && r.player_id === me);
      if (a.want) {
        if (t.status === 'running' && ex && !ex.active) return err('Je bent gestopt met dit toernooi. Vraag de organisator als je toch weer mee wilt doen.');
        if (ex) Object.assign(ex, { active: true, paused: false });
        else db.registrations.push({ tournament_id: a.t, player_id: me, active: true, paid: false, paused: false, created_at: new Date().toISOString() });
      } else if (ex) Object.assign(ex, { active: false, paused: false });
      changed();
      return ok();
    }
    case 'set_pause': {
      if (t?.status !== 'running') return err('Het toernooi is niet bezig');
      const ex = db.registrations.find((r) => r.tournament_id === a.t && r.player_id === me && r.active);
      if (!ex) return err('Je doet niet (meer) mee aan dit toernooi');
      ex.paused = a.want;
      changed();
      return ok();
    }
    case 'submit_score': {
      const m = db.matches.find((x) => x.id === a.m);
      if (!m) return err('Wedstrijd niet gevonden');
      const admin = me === ADMIN_ID;
      if (!admin && ![m.a1, m.a2, m.b1, m.b2].includes(me)) return err('Alleen spelers van deze wedstrijd kunnen de score invoeren');
      if (!admin && m.score_a != null) return err('De score is al ingevoerd. Vraag de organisator om te corrigeren.');
      Object.assign(m, { score_a: a.sa, score_b: a.sb, entered_by: a.sa == null ? null : me });
      changed();
      return ok();
    }
    case 'create_round': {
      if (t?.status !== 'running') return ok(null);
      const max = Math.max(0, ...db.rounds.filter((r) => r.tournament_id === a.t).map((r) => r.number));
      if (a.num !== max + 1) return ok(null);
      if (db.matches.some((m) => m.tournament_id === a.t && m.score_a == null)) return ok(null);
      const rid = uid();
      db.rounds.push({ id: rid, tournament_id: a.t, number: a.num, sitouts: a.sitouts ?? [], rested: a.rested ?? [], created_at: new Date().toISOString() });
      for (const g of a.games) db.matches.push({ id: uid(), round_id: rid, tournament_id: a.t, score_a: null, score_b: null, entered_by: null, ...g });
      for (const r of db.registrations) if (r.tournament_id === a.t && (a.rested ?? []).includes(r.player_id)) r.paused = false;
      changed();
      return ok(rid);
    }
  }
  return err('Onbekende functie ' + name);
}

// ---------- Oefenbalk bovenin de pagina ----------
function scoreOthers() {
  let n = 0;
  for (const m of db.matches) {
    if (m.score_a != null || [m.a1, m.a2, m.b1, m.b2].includes(me)) continue;
    const loser = Math.floor(Math.random() * 20);
    if (Math.random() < 0.5) Object.assign(m, { score_a: 21, score_b: loser });
    else Object.assign(m, { score_a: loser, score_b: 21 });
    n++;
  }
  changed();
  return n;
}

function mountBar() {
  const bar = document.createElement('div');
  bar.id = 'demobar';
  bar.innerHTML = `
    <style>
      #demobar{position:relative;z-index:20;background:#d7f25c;color:#0f5132;font:600 13px system-ui,sans-serif;padding:6px 12px;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between}
      #demobar select,#demobar button{font:600 13px system-ui,sans-serif;min-height:32px;border-radius:8px;border:1px solid #0f5132;background:#fff;color:#0f5132;padding:4px 10px}
      #demobar .grp{display:flex;gap:6px;flex-wrap:wrap;align-items:center}#demobar label{display:flex;gap:6px;align-items:center}
    </style>
    <span>Oefenversie · niets wordt opgeslagen in de echte app</span>
    <span class="grp">
      <label>Bekijk als <select id="demo-me"></select></label>
      <button id="demo-score">Andere banen invullen</button>
      <button id="demo-reset">Opnieuw beginnen</button>
    </span>`;
  document.body.prepend(bar);
  const sel = bar.querySelector('#demo-me') as HTMLSelectElement;
  for (const p of db.profiles) {
    const o = document.createElement('option');
    o.value = p.id;
    o.textContent = p.id === ADMIN_ID ? `${p.name} (beheerder)` : p.name;
    o.selected = p.id === me;
    sel.append(o);
  }
  sel.addEventListener('change', () => {
    try { sessionStorage.setItem(ME_KEY, sel.value); } catch { /* negeren */ }
    location.reload();
  });
  bar.querySelector('#demo-score')!.addEventListener('click', () => scoreOthers());
  bar.querySelector('#demo-reset')!.addEventListener('click', () => {
    try { sessionStorage.removeItem(KEY); sessionStorage.removeItem(ME_KEY); } catch { /* negeren */ }
    location.hash = '';
    location.reload();
  });
}
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountBar);
  else mountBar();
}

// ---------- Zelfde vorm als de echte supabase-module ----------
export const isConfigured = true;
export const databaseHost = 'oefenversie';
export function normalizeUrl(raw: unknown) { return String(raw ?? ''); }
export function errorText(e: unknown): string {
  return typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : String(e);
}

const session = { user: { id: me, email: emailOf(me) } };
export const supabase: any = {
  from: (t: string) => new Query(t),
  rpc: (n: string, a?: any) => Promise.resolve(rpc(n, a)),
  channel: () => {
    const ch: any = { cbs: [] as (() => void)[] };
    ch.on = (_e: any, _f: any, cb: () => void) => { ch.cbs.push(cb); return ch; };
    ch.subscribe = () => { ch.fire = () => ch.cbs.forEach((f: () => void) => f()); listeners.add(ch.fire); return ch; };
    return ch;
  },
  removeChannel: (ch: any) => listeners.delete(ch.fire),
  auth: {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: async () => { alert('In de oefenversie kun je niet uitloggen. Kies bovenaan een andere speler.'); },
    signInWithPassword: async () => ({ data: {}, error: null }),
    signUp: async () => ({ data: {}, error: null }),
    resetPasswordForEmail: async () => ({ data: {}, error: null }),
    updateUser: async () => ({ data: {}, error: null }),
  },
};
