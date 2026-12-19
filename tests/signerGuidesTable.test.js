import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import handler, { PER_PAGE } from '../api/guide-source.js';
import { GUIDE_FILES, SIGNERS } from './signers.js';

const ask = (query, method = 'GET') => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } }; handler({ method, query }, res); return res; };

test('each guide has its own file, named after its address, with a place of its own in the order', () => {
  assert.equal(new Set(GUIDE_FILES.map(g => g.position)).size, GUIDE_FILES.length);
  for (const g of GUIDE_FILES) assert.equal(g.file, g.slug + '.json');
});

test('the source feed hands out every guide once, page by page, and an empty page after the last', () => {
  const pages = Math.ceil(GUIDE_FILES.length / PER_PAGE), all = [];
  for (let n = 1; n <= pages; n++) all.push(...JSON.parse(ask({ page: String(n) }).body).guides);
  assert.deepEqual(all.map(g => g.slug), GUIDE_FILES.map(g => g.slug));
  assert.deepEqual(JSON.parse(ask({ page: String(pages + 1) }).body), { guides: [] });
  assert.equal(ask({ page: '0' }).statusCode, 400); assert.equal(ask({ page: 'x' }).statusCode, 400); assert.equal(ask({}, 'POST').statusCode, 405);
  assert.equal(ask({}).headers['X-Robots-Tag'], 'noindex');
});

test('the database copies the guides from the site, keeps its copy through an outage, and visitors can only read', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role; create schema net; create schema cron;
      create table net._http_response(id bigint primary key, status_code integer, content text);
      create table net.asked(id bigint generated always as identity primary key, url text);
      create function net.http_get(url text, timeout_milliseconds integer) returns bigint language sql as $$insert into net.asked(url) values($1) returning id$$;
      create function cron.schedule(text, text, text) returns bigint language sql as $$select 1::bigint$$; grant usage on schema public to anon, authenticated;`);
    await db.exec(await readFile(new URL('../supabase/migrations/20261219040000_signer_guides.sql', import.meta.url), 'utf8'));
    const sync = async () => (await db.query('select public.sync_signer_guides() r')).rows[0].r;
    let down = false, answered = 0;
    const answer = async () => { for (const r of (await db.query('select id, url from net.asked where id > $1 order by id', [answered])).rows) { answered = Number(r.id);
      const page = ask({ page: new URL(r.url).searchParams.get('page') }); await db.query('insert into net._http_response values($1,$2,$3)', [r.id, down ? 500 : 200, down ? 'no' : page.body]); } };
    for (let i = 0; i < 6; i++) { await sync(); await answer(); }
    assert.deepEqual(await sync(), { stored: 0, refused: [], failed: 0 }, 'a copy with no changes writes nothing');
    const rows = (await db.query('select slug, guide, updated_at from public.signer_guides order by position')).rows;
    assert.deepEqual(rows.map(r => r.guide), SIGNERS);
    down = true; await answer(); assert.ok((await sync()).failed > 0);
    assert.equal((await db.query('select count(*)::int n from public.signer_guides')).rows[0].n, SIGNERS.length);

    const store = async guides => (await db.query('select public.store_signer_guides($1) r', [JSON.stringify(guides)])).rows[0].r;
    const ruth = { position: 1, ...SIGNERS[0] };
    const mixed = await store([{ ...ruth, sales: [] }, { ...ruth, slug: 'Bad Slug' }, { ...ruth, teaser: 'New words' }]);
    assert.equal(mixed.stored, 1); assert.equal(mixed.refused.length, 2, 'a broken guide is left out, the good one still goes in');
    await db.query("update public.signer_guides set withdrawn_at = now() where slug = $1", [ruth.slug]);
    await store([ruth]);
    await db.exec('set role anon');
    assert.equal((await db.query('select 1 from public.signer_guides where slug = $1', [ruth.slug])).rows.length, 0, 'a withdrawn guide stays down');
    assert.equal((await db.query('select 1 from public.signer_guides')).rows.length, SIGNERS.length - 1);
    for (const sql of ["delete from public.signer_guides", "update public.signer_guides set position = 1", "select * from public.signer_guide_requests", "select public.sync_signer_guides()", "select public.store_signer_guides('[]')"]) await assert.rejects(db.query(sql), /permission denied/);
  } finally { await db.close(); }
});
