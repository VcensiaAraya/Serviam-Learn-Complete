import pg from 'pg';
export const APP = process.env.APP_URL, API = process.env.API_URL;
export const db = new pg.Client({ connectionString: process.env.DATABASE_URL }); await db.connect();
export const q = async (sql, p = []) => (await db.query(sql, p)).rows;
const results = [];
export const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); if (!ok) console.log(`  ✖ ${name} ${detail}`); };
export const finish = async (label) => { const failed = results.filter((r) => !r.ok);
  console.log(`\n${label}: ${results.length - failed.length}/${results.length} passed`); failed.forEach((f) => console.log(' ✖', f.name, f.detail)); await db.end(); process.exit(failed.length ? 1 : 0); };
export class Browser {
  jar = new Map();
  async req(path, { method = 'GET', form, json, headers = {} } = {}) {
    const h = { ...headers, cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    let body; if (form) { body = new URLSearchParams(form).toString(); h['content-type'] = 'application/x-www-form-urlencoded'; } if (json !== undefined) { body = JSON.stringify(json); h['content-type'] = 'application/json'; }
    const res = await fetch(APP + path, { method, headers: h, body, redirect: 'manual' });
    for (const c of res.headers.getSetCookie?.() ?? []) { const [pair, ...attrs] = c.split(';'); const i = pair.indexOf('='); const k = pair.slice(0, i), v = pair.slice(i + 1);
      (!v || attrs.some((a) => /^\s*max-age=0/i.test(a))) ? this.jar.delete(k) : this.jar.set(k, v); }
    const text = res.status < 300 || res.status >= 400 ? await res.text() : '';
    const loc = res.headers.get('location'); const u = loc ? new URL(loc, APP) : null;
    return { status: res.status, location: u ? u.pathname + u.search : null, text, headers: res.headers };
  }
  async login(email, password = 'Demo12345!') { return this.req('/auth/login', { method: 'POST', form: { email, password }, headers: { origin: APP } }); }
  post(path, form = {}) { return this.req(path, { method: 'POST', form, headers: { origin: APP } }); }
  /** JSON API call (learning page endpoints) */
  async api(path, body = {}, extra = {}) { const r = await this.req(path, { method: 'POST', json: body, headers: { origin: APP, accept: 'application/json', ...extra } }); let j = {}; try { j = JSON.parse(r.text); } catch {} return { status: r.status, ...j }; }
  /** same endpoint the header modal uses (fetch + JSON) */
  async json(path, form = {}) { const r = await this.req(path, { method: 'POST', form, headers: { origin: APP, accept: 'application/json' } }); let j = {}; try { j = JSON.parse(r.text); } catch {} return { status: r.status, ...j }; }
}
export const text = (html) => html.replace(/<!-- -->/g, '').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
export const has = (t, s) => t.includes(s);
export const ID = (n) => `00000000-0000-0000-0000-0000000000${n}`;
export const token = async (email, password = 'Demo12345!') => (await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) })).json()).access_token;
export const rest = (tok, path, init = {}) => fetch(`${API}/rest/v1/${path}`, { ...init, headers: { apikey: process.env.ANON_KEY, authorization: `Bearer ${tok ?? process.env.ANON_KEY}`, 'content-type': 'application/json', prefer: 'return=representation', ...(init.headers ?? {}) } });
export const login = async (email) => { const b = new Browser(); await b.login(email); return b; };
