// TEST ONLY. Minimal stand-in for Supabase GoTrue + /rest/v1 gateway + /storage/v1 (enforcing REAL Postgres storage.objects RLS)
// so the Next.js app can be exercised end-to-end against REAL PostgREST + REAL migrations/RLS. Never use outside tests.
import http from 'node:http';
import crypto from 'node:crypto';
import pg from 'pg';

const { JWT_SECRET, DATABASE_URL, PGRST_URL = 'http://127.0.0.1:3001', PORT = '54321' } = process.env;
const db = new pg.Pool({ connectionString: DATABASE_URL, max: 6 });
const b64 = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
export const sign = (claims) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64(claims);
  return `${h}.${p}.${crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const verify = (t) => { const [h, p, s] = (t ?? '').split('.'); if (!s) return null;
  const ok = crypto.createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest('base64url') === s;
  if (!ok) return null; const c = JSON.parse(Buffer.from(p, 'base64url').toString()); return c.exp * 1000 > Date.now() ? c : null; };
const refreshTokens = new Map();
const fileBlobs = new Map(); // key = `${bucket}/${objectPath}` -> { buf: Buffer, contentType: string }

const userJson = (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: new Date().toISOString(),
  app_metadata: { provider: 'email', providers: ['email'], ...u.raw_app_meta_data }, user_metadata: u.raw_user_meta_data ?? {}, created_at: new Date().toISOString() });
const session = (u) => { const now = Math.floor(Date.now() / 1000), exp = now + 3600;
  const access = sign({ sub: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, exp, iat: now, app_metadata: u.raw_app_meta_data, user_metadata: u.raw_user_meta_data });
  const refresh = crypto.randomUUID(); refreshTokens.set(refresh, u.id);
  return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: refresh, user: userJson(u) }; };
const send = (res, code, body, headers = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body)); };
const readBody = (req) => new Promise((r) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => r(Buffer.concat(c))); });

async function withUserDb(uid, fn) {
  const client = await db.connect();
  try {
    await client.query('begin');
    await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]);
    await client.query('set local role authenticated');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/rest/v1/')) {                       // gateway -> PostgREST
      const body = await readBody(req);
      const headers = { ...req.headers }; delete headers.host; delete headers.connection; delete headers['content-length'];
      const r = await fetch(PGRST_URL + url.pathname.replace('/rest/v1', '') + url.search, { method: req.method, headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
      const out = Buffer.from(await r.arrayBuffer()); const h = {}; r.headers.forEach((v, k) => { if (!['content-encoding', 'transfer-encoding', 'content-length'].includes(k)) h[k] = v; });
      res.writeHead(r.status, h); return res.end(out);
    }

    // ---------- /storage/v1/object (REAL Postgres storage.objects RLS!) ----------
    if (url.pathname.startsWith('/storage/v1/object/')) {
      const c = verify((req.headers.authorization ?? '').replace(/^Bearer /i, ''));
      if (!c || c.role !== 'authenticated') return send(res, 401, { statusCode: '401', error: 'Unauthorized', message: 'Unauthorized' });

      const restPath = decodeURIComponent(url.pathname.slice('/storage/v1/object/'.length));
      const slash = restPath.indexOf('/');
      const bucket = slash < 0 ? restPath : restPath.slice(0, slash);
      const objPath = slash < 0 ? '' : restPath.slice(slash + 1);

      // Delete batch: DELETE /storage/v1/object/<bucket> with JSON { prefixes: [...] }
      if (req.method === 'DELETE' && !objPath) {
        const b = JSON.parse((await readBody(req)).toString() || '{}');
        const prefixes = Array.isArray(b.prefixes) ? b.prefixes : [];
        const deleted = [];
        for (const p of prefixes) {
          const rows = await withUserDb(c.sub, async (cl) => (await cl.query('delete from storage.objects where bucket_id=$1 and name=$2 returning name', [bucket, p])).rows);
          if (rows.length) { fileBlobs.delete(`${bucket}/${p}`); deleted.push({ name: p }); }
        }
        return send(res, 200, deleted);
      }

      // Upload: POST /storage/v1/object/<bucket>/<path>
      if ((req.method === 'POST' || req.method === 'PUT') && objPath) {
        const raw = await readBody(req);
        // Extract raw file bytes if multipart/form-data (supabase-js sends FormData or raw bytes)
        let bytes = raw;
        let contentType = String(req.headers['content-type'] ?? 'application/octet-stream');
        const mBoundary = contentType.match(/boundary=([^\s;]+)/i);
        if (mBoundary) {
          // Parse multipart part containing the file
          const bStr = `--${mBoundary[1].replace(/^"|"$/g, '')}`;
          const bBuf = Buffer.from(bStr);
          const idx1 = raw.indexOf(bBuf);
          if (idx1 >= 0) {
            const sep = Buffer.from('\r\n\r\n');
            let pos = idx1 + bBuf.length;
            while (pos < raw.length) {
              const hdrEnd = raw.indexOf(sep, pos);
              if (hdrEnd < 0) break;
              const hdr = raw.slice(pos, hdrEnd).toString('utf8');
              const bodyStart = hdrEnd + 4;
              const nextB = raw.indexOf(bBuf, bodyStart);
              if (nextB < 0) break;
              const partBody = raw.slice(bodyStart, nextB - 2);
              if (/name=""|filename=/i.test(hdr) || !/name="cacheControl"/i.test(hdr)) {
                bytes = partBody;
                const ctM = hdr.match(/content-type:\s*([^\r\n]+)/i);
                if (ctM) contentType = ctM[1].trim();
                break;
              }
              pos = nextB + bBuf.length;
            }
          }
        }
        // Check bucket file_size_limit
        const bRow = (await db.query('select file_size_limit from storage.buckets where id=$1', [bucket])).rows[0];
        if (!bRow) return send(res, 404, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
        if (bRow.file_size_limit && bytes.byteLength > Number(bRow.file_size_limit)) {
          return send(res, 413, { statusCode: '413', error: 'Payload too large', message: 'The object exceeded the maximum allowed size' });
        }
        try {
          await withUserDb(c.sub, async (cl) => {
            await cl.query('insert into storage.objects (bucket_id, name, owner) values ($1, $2, $3)', [bucket, objPath, c.sub]);
          });
        } catch (e) {
          return send(res, 403, { statusCode: '403', error: 'Unauthorized', message: String(e.message || e) });
        }
        fileBlobs.set(`${bucket}/${objPath}`, { buf: bytes, contentType });
        return send(res, 200, { Key: `${bucket}/${objPath}`, Id: crypto.randomUUID() });
      }

      // Download: GET /storage/v1/object/<bucket>/<path>
      if (req.method === 'GET' && objPath) {
        const rows = await withUserDb(c.sub, async (cl) => (await cl.query('select name from storage.objects where bucket_id=$1 and name=$2', [bucket, objPath])).rows);
        if (!rows.length) return send(res, 404, { statusCode: '404', error: 'not_found', message: 'Object not found or access denied' });
        const blob = fileBlobs.get(`${bucket}/${objPath}`);
        if (!blob) return send(res, 404, { statusCode: '404', error: 'not_found', message: 'Object bytes not found' });
        res.writeHead(200, { 'content-type': blob.contentType, 'content-length': String(blob.buf.byteLength) });
        return res.end(blob.buf);
      }
    }

    if (url.pathname === '/auth/v1/token' && req.method === 'POST') {
      const b = JSON.parse((await readBody(req)).toString() || '{}'); const grant = url.searchParams.get('grant_type');
      let u;
      if (grant === 'password') {
        u = (await db.query(`select id,email,raw_app_meta_data,raw_user_meta_data from auth.users where lower(email)=lower($1) and encrypted_password = crypt($2, encrypted_password)`, [b.email ?? '', b.password ?? ''])).rows[0];
        if (!u) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      } else if (grant === 'refresh_token') {
        const id = refreshTokens.get(b.refresh_token); if (!id) return send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
        refreshTokens.delete(b.refresh_token);
        u = (await db.query('select id,email,raw_app_meta_data,raw_user_meta_data from auth.users where id=$1', [id])).rows[0];
      } else return send(res, 400, { msg: 'unsupported grant' });
      return send(res, 200, session(u));
    }
    if (url.pathname === '/auth/v1/user') {
      const c = verify((req.headers.authorization ?? '').replace(/^Bearer /i, ''));
      if (!c || c.role !== 'authenticated') return send(res, 401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' });
      if (req.method === 'PUT') { const b = JSON.parse((await readBody(req)).toString() || '{}');
        if (b.password) await db.query(`update auth.users set encrypted_password = crypt($1, gen_salt('bf')) where id=$2`, [b.password, c.sub]); }
      const u = (await db.query('select id,email,raw_app_meta_data,raw_user_meta_data from auth.users where id=$1', [c.sub])).rows[0];
      return u ? send(res, 200, userJson(u)) : send(res, 401, { msg: 'user not found' });
    }
    if (url.pathname === '/auth/v1/logout') return send(res, 204, undefined);
    send(res, 404, { msg: 'not found' });
  } catch (e) { console.error(e); send(res, 500, { msg: String(e) }); }
}).listen(+PORT, '127.0.0.1', () => console.log('mock-auth on', PORT));
