// The whole app in a simulated iPhone against a simulated OneDrive: two Microsoft accounts, three devices.
// Run: node tests/family.browser.mjs (needs Playwright with Chromium). Not part of "node --test".
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
// The parts do not depend on each other and run at the same time. One alone: PART=alarms node tests/family.browser.mjs
const PART = process.env.PART;
if (!PART) {
  const codes = await Promise.all(['alarms', 'sharing', 'claude', 'list', 'photos', 'places', 'lookup', 'shopping', 'memories', 'guest'].map((part) => new Promise((done) => {
    let out = ''; const p = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, PART: part } });
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('close', (c) => { console.log('== ' + part + '\n' + out.trim()); done(c); });
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright'); }
const { chromium, devices } = pw;
const root = new URL('../', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', json: 'application/json', png: 'image/png' };
const server = createServer(async (q, r) => {
  const p = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
  try { const b = await readFile(new URL(p, root)); r.setHeader('content-type', types[p.split('.').pop()] || 'text/plain'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); }
}).listen(0);
const base = 'http://localhost:' + server.address().port + '/';

// ---- OneDrive ----
const nodes = new Map(); let n = 0, tick = 0;
const add = (drive, parent, name, folder) => { const x = { id: drive + '!' + ++n, drive, parent, name, folder, etag: 'e' + ++tick, body: '' }; nodes.set(x.id, x); return x; };
const roots = { DAD: add('DAD', null, 'root', true), KID: add('KID', null, 'root', true), OUT: add('OUT', null, 'root', true) };
const child = (p, name) => [...nodes.values()].find((x) => x.parent === p.id && x.name === name);
const invited = new Set(), granted = new Set(); let broken = false, full507 = false;
const localStorageHas = (s) => s.length > 60000 || /base64/.test(s);
const may = (u, x) => { for (let y = x; y; y = nodes.get(y.parent)) if (y.drive === u || granted.has(u + y.id)) return true; return false; };
const show = (x) => ({ id: x.id, name: x.name, eTag: x.etag, webUrl: 'https://onedrive.live.com/' + x.id, parentReference: { driveId: x.drive }, createdBy: { user: { displayName: x.drive === 'DAD' ? 'Dad' : 'Kid' } }, ...(/^event-/.test(x.name) && { '@microsoft.graph.downloadUrl': 'https://files.example/' + x.name }), ...(x.folder && { folder: {} }) });
function graph(u, method, path, headers, body) {
  if (path === '/me') return [200, { id: 'id-' + u, displayName: u === 'DAD' ? 'Dad' : u === 'KID' ? 'Kid' : 'Outsider', mail: u.toLowerCase() + '@example.com' }];
  if (path === '/me/drive/special/approot:/familjeappar.json:/content') { assert.equal(method, 'GET'); return u === 'DAD' ? [200, { claude: { apiKey: KEY } }] : [404, {}]; }
  let m;
  if ((m = path.match(/^\/shares\/u!([\w-]+)\/driveItem$/))) {
    const x = nodes.get(Buffer.from(m[1], 'base64url').toString().split('/').pop());
    if (!x || !invited.has(u.toLowerCase() + '@example.com' + x.id)) return [403, {}];
    assert.equal(headers.prefer, 'redeemSharingLink'); granted.add(u + x.id); return [200, show(x)];
  }
  let at, rest;
  if ((m = path.match(/^\/me\/drive\/root(?::\/([^:]*):?)?(\/.*)?$/))) { at = roots[u]; for (const p of (m[1] || '').split('/').filter(Boolean)) at = at && child(at, p); rest = m[2]; if (!at) return [404, {}]; }
  else if ((m = path.match(/^\/drives\/([^/]+)\/items\/([^/:]+)(?::\/([^:]+):)?(\/.*)?$/))) {
    const f = nodes.get(m[2]); if (!f) return [404, {}]; if (!may(u, f)) return [403, {}];
    if (broken && f.name === 'Headspace') return [503, {}];
    rest = m[4]; at = m[3] ? child(f, m[3]) : f;
    if (m[3] && method === 'PUT') {
      if (full507 && /^photo-/.test(m[3])) return [507, {}];
      if (at ? headers['if-match'] !== at.etag : headers['if-none-match'] !== '*') return [412, {}];
      at = at || add(f.drive, f.id, m[3], false); at.body = body; at.etag = 'e' + ++tick; return [200, show(at)];
    }
    if (!at) return [404, {}];
  } else throw new Error('unknown call ' + method + ' ' + path);
  if (rest === '/children' && method === 'POST') { const b = JSON.parse(body); if (child(at, b.name)) return [409, {}]; return [201, show(add(u, at.id, b.name, true))]; }
  if (rest === '/invite') { const b = JSON.parse(body); assert.equal(b.requireSignIn, true); for (const r of b.recipients) invited.add(r.email + at.id); return [200, { value: [{ id: 'p' }] }]; }
  if (method === 'DELETE') { nodes.delete(at.id); return [204, '']; }
  if (rest === '/content') return [200, at.body];
  return [200, show(at)];
}
const KEY = 'made-up-key-for-the-test-0001', asked = []; let answer = null;
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, content-type, if-match, if-none-match, prefer', 'access-control-allow-methods': '*' };

const browser = await chromium.launch(); const errors = [];
async function device(user) {
  const c = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' });
  await c.route('https://login.microsoftonline.com/**', (r) => r.fulfill({ status: 200, headers: cors, json: { access_token: user, refresh_token: user, expires_in: 3600 } }));
  await c.route('https://graph.microsoft.com/**', (r) => {
    const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const [status, b] = graph(user, q.method(), decodeURIComponent(q.url().slice('https://graph.microsoft.com/v1.0'.length)), q.headers(), /^image/.test(q.headers()['content-type'] || '') ? q.postDataBuffer() : q.postData());
    return r.fulfill({ status, headers: cors, contentType: 'application/json', body: typeof b === 'string' || Buffer.isBuffer(b) ? b : JSON.stringify(b) });
  });
  await c.route('https://api.anthropic.com/**', (r) => {
    const q = r.request(), h = q.headers(), wide = { ...cors, 'access-control-allow-headers': h['access-control-request-headers'] || '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: wide });
    asked.push({ user, key: (h.authorization || '').replace('Bearer ', '') || h['x-api-key'], body: q.postDataJSON() }); const a = answer(asked.length);
    return r.fulfill({ status: a.status || 200, headers: wide, json: a.error ? { type: 'error', error: a.error } : { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: a.stop || 'end_turn', content: a.places ? [{ type: 'server_tool_use', id: 'x', name: 'web_search', input: {} }, { type: 'text', text: a.stop ? '' : JSON.stringify({ places: a.places }) }] : a.items ? [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify({ items: a.items }) }] : [], usage: a.places ? { input_tokens: 10000, output_tokens: 1000, server_tool_use: { web_search_requests: 2 } } : { input_tokens: 1, output_tokens: 1 } } });
  });
  await c.addInitScript((u) => { if (location.protocol === 'about:') return; if (!localStorage.getItem('headspace.onedrive.v1')) localStorage.setItem('headspace.onedrive.v1', JSON.stringify({ refreshToken: u })); }, user);
  c.setDefaultTimeout(6000); const p = await c.newPage(); p.on('pageerror', (e) => errors.push(user + ': ' + e.message));
  p.dialogs = []; p.on('dialog', (d) => { p.dialogs.push(d.message()); d.accept(); });
  await p.goto(base); await settle(p); return p;
}
async function settle(p) {
  await p.waitForFunction(() => od !== null);
  for (let i = 0; i < 6; i++) {
    await p.evaluate(async () => { document.activeElement && document.activeElement.blur(); while (syncing) await new Promise((r) => setTimeout(r, 20)); clearTimeout(syncTimer); await sync(); });
    if (await p.evaluate(() => P.rev === rev && (!famOn() || !!famMsg || F.rev === rev))) return;
  }
  throw new Error('does not settle: ' + await p.textContent('#status'));
}
const note = (p, title, lines) => p.evaluate(([t, l]) => { const it = make(t, l, false); save(it); return it.id; }, [title, lines || '']);
const titles = (p) => p.$$eval('#list>.card[data-id]', (c) => c.map((x) => x.querySelector('.head b').textContent).sort());
const card = (p, title) => p.locator('#list>.card[data-id]', { has: p.locator('.head b', { hasText: title }) });
const file = (drive, name) => { const x = [...nodes.values()].find((y) => y.drive === drive && y.name === name); return x ? x.body : ''; };
const inEdit = async (p, title, button) => { await card(p, title).locator('button.edit').click(); await p.locator('.editing button', { hasText: button }).click(); };
const ok = (t) => console.log('ok  ' + t);

try {
  const [phone, pad, kid] = await Promise.all([device('DAD'), device('DAD'), device('KID')]);
  await note(phone, 'Secret'); await note(phone, 'Dinner', 'Buy fish\nBoil potatoes'); await note(kid, 'Diary');
  await settle(phone); await settle(pad); await settle(kid);
  assert.deepEqual(await titles(pad), ['Dinner', 'Secret']); assert.deepEqual(await titles(kid), ['Diary']);
  assert.equal(JSON.parse(file('DAD', 'headspace-personal.json')).schema, 1);
  ok('private notes sync as before, in the same file format, without a family folder');

  await phone.click('#gear'); await phone.click('#famStart'); await phone.waitForFunction(() => famOn()); await settle(phone);
  await phone.fill('#famEmail', 'kid@example.com'); await phone.click('#famInvite'); await phone.waitForFunction(() => document.getElementById('famLink').value);
  const link = await phone.inputValue('#famLink'); assert.ok(link.startsWith(base + '#join='));
  if (process.env.SHOTS) await phone.locator('#family').screenshot({ path: process.env.SHOTS + '/owner.png' });
  await phone.click('#settingsDone'); ok('start the folder and invite');

  const out = await device('OUT');
  await out.click('#gear'); await out.fill('#famPaste', link); await out.click('#famJoin');
  await out.waitForFunction(() => /cannot open/.test(document.getElementById('famMsg').textContent)); assert.equal(await out.evaluate(() => famOn()), false);
  await out.fill('#famPaste', 'rubbish'); await out.click('#famJoin'); await out.waitForFunction(() => /not a complete/.test(document.getElementById('famMsg').textContent));
  ok('someone who was not invited does not get in with the link');

  await kid.goto(link); await kid.reload(); await settle(kid);
  assert.equal(await kid.inputValue('#famPaste'), link); assert.equal(await kid.evaluate(() => famOn()), false);
  if (process.env.SHOTS) await kid.locator('#family').screenshot({ path: process.env.SHOTS + '/join.png' });
  await kid.click('#famJoin'); await kid.waitForFunction(() => famOn()); await settle(kid);
  assert.ok(kid.dialogs.some((d) => d.includes('family folder of Dad'))); await kid.click('#settingsDone');
  assert.deepEqual(await titles(kid), ['Diary']); ok('join with the link; nothing is shared by itself');

  await pad.evaluate(() => { window.realSync = sync; }); // the pad stays offline while the phone shares
  await pad.context().setOffline(true);
  await pad.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Dinner'); it.steps[1].done = true; save(it); });
  await phone.waitForTimeout(20);
  await inEdit(phone, 'Dinner', 'Share with the family'); await settle(phone); await settle(kid);
  assert.deepEqual(await titles(kid), ['Diary', 'Dinner']); assert.match(await card(kid, 'Dinner').innerText(), /Shared by Dad/);
  assert.ok(!file('DAD', 'headspace-family.json').includes('Secret')); assert.ok(!file('DAD', 'headspace-personal.json').includes('potatoes'));
  if (process.env.SHOTS) await kid.screenshot({ path: process.env.SHOTS + '/shared.png' });
  ok('one note is shared, the others stay private');

  await kid.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Dinner'); it.steps[0].done = true; it.collapsed = true; save(it); }); await settle(kid);
  await pad.context().setOffline(false); await settle(pad); await settle(pad); await settle(kid); await settle(phone);
  for (const p of [phone, pad, kid]) assert.deepEqual(await p.evaluate(() => Object.values(items).filter((i) => i.title === 'Dinner').map((i) => [i.shared, i.steps.map((s) => s.done), !!i.collapsed])), [[true, [true, true], p === kid]]);
  assert.ok(!file('DAD', 'headspace-family.json').includes('collapsed')); ok('steps ticked by different people at the same time; collapsed is per person');

  await kid.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Dinner'); it.hidden = true; save(it); }); await settle(kid);
  const kid2 = await device('KID'); await settle(kid2);
  assert.deepEqual(await titles(kid2), ['Diary']); assert.equal(await kid2.evaluate(() => Object.values(items).find((i) => i.title === 'Dinner').hidden), true);
  await kid2.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Dinner'); delete it.hidden; save(it); }); await settle(kid2); await settle(kid);
  assert.deepEqual(await titles(kid), ['Diary', 'Dinner']); ok('a new device joins by itself and gets the same view');

  if (PART === 'alarms') {
  const alarm = (p, title, ms) => p.evaluate(([t, m]) => { const it = Object.values(items).find((i) => i.title === t); it.steps.forEach((s) => { s.done = false; }); it.at = Date.now() + m; it.rang = false; if (it.shared) it.ring = 'yes'; save(it); }, [title, ms]);
  const open = (p, yes = true) => p.waitForSelector('#alert', { state: yes ? 'visible' : 'hidden', timeout: 9000 });
  const isOpen = (p) => p.locator('#alert').isVisible();
  await alarm(phone, 'Dinner', 3500); await settle(phone); await Promise.all([settle(kid), settle(pad)]);
  assert.match(await card(kid, 'Dinner').innerText(), /Let the alarm on this note sound for you/); assert.doesNotMatch(await card(phone, 'Dinner').innerText(), /Let the alarm/);
  if (process.env.SHOTS) await kid.screenshot({ path: process.env.SHOTS + '/ask.png' });
  await phone.locator('header h1').first().click(); await card(pad, 'Dinner').locator('button.edit').click(); await pad.fill('.editing input', 'Dinner, half written');
  await Promise.all([open(phone), open(pad)]); assert.equal(await phone.evaluate(() => sounds.length), 9);
  if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/alarm.png' });
  await phone.click('#ok'); await open(phone, false); await open(pad, false); assert.equal(await phone.evaluate(() => ringAt), 0);
  assert.equal(await pad.inputValue('.editing input'), 'Dinner, half written'); await pad.locator('.editing button', { hasText: 'Cancel' }).click();
  assert.equal(await isOpen(kid), false); ok('OK on one device stops the other, also while something is being edited; without a yes it is silent');

  await alarm(phone, 'Dinner', 60000); await settle(phone); await settle(kid);
  await card(kid, 'Dinner').locator('.ringrow button', { hasText: 'Yes' }).click(); assert.match(await card(kid, 'Dinner').locator('.ringrow').innerText().catch(() => ''), /sounds for you|^$/); await settle(kid); await settle(kid2);
  assert.equal(await kid2.evaluate(() => Object.values(items).find((i) => i.title === 'Dinner').ring), 'yes'); assert.ok(!/"(ring|ack)"/.test(file('DAD', 'headspace-family.json')));
  await alarm(phone, 'Dinner', 2500); await settle(phone); await settle(kid); await Promise.all([open(phone), open(kid)]); assert.equal(await isOpen(kid2), false);
  await kid.click('#ok'); await open(kid, false); await kid.waitForTimeout(1200); assert.equal(await isOpen(phone), true); await phone.click('#ok'); await settle(pad); await settle(kid2);
  ok('after a yes it sounds; one person\'s OK does not stop another person\'s alarm');

  await note(phone, 'Oven'); await phone.evaluate(() => { window.rounds = []; const real = play; window.play = (n) => { real(n); rounds.push([n, sounds.length]); }; });
  await alarm(phone, 'Oven', 900); await open(phone);
  for (let i = 0; i < 6; i++) { await phone.evaluate(() => { ringAt -= ROUND_MS; }); await phone.waitForTimeout(1100); }
  assert.deepEqual(await phone.evaluate(() => rounds), [[0, 9], [1, 9], [2, 9], [3, 8]]); assert.equal(await isOpen(phone), true); assert.equal(await phone.evaluate(() => Math.round(ROUND_MS - 3500)), 10000);
  await phone.click('#ok'); await settle(phone); await settle(pad); await open(pad, false); ok('four rounds of beeps with 10 seconds between, then quiet with the message left');

  await alarm(phone, 'Oven', 1200); await phone.evaluate(() => { const it = make('Laundry', '', false); it.at = Date.now() + 1300; save(it); }); await phone.goto('about:blank'); await phone.waitForTimeout(2000); await phone.goto(base);
  await open(phone); assert.equal(await phone.evaluate(() => ringAt), 0); const text = await phone.innerText('#alertText'); assert.match(text, /\d\d:\d\d\s+Oven/); assert.match(text, /Laundry/);
  if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/missed.png' });
  await phone.reload(); await open(phone); await phone.click('#ok'); await settle(phone); await phone.reload(); await phone.waitForTimeout(5200); assert.equal(await isOpen(phone), false);
  await pad.reload(); await settle(pad); await pad.waitForTimeout(1500); assert.equal(await isOpen(pad), false); ok('alarms that came while the app was closed: one silent message, until OK on any device');

  }
  if (PART === 'list') {
  const T = (p, title) => p.evaluate((t) => Object.values(items).find((i) => i.title === t).steps.map((s) => (s.done ? 'x ' : '') + s.t), title), row = (n) => card(phone, 'List').locator('.step .live').nth(n), k = phone.keyboard;
  await note(phone, 'List', 'one\nthree'); await row(0).click(); await k.press('End'); await k.press('Enter'); await k.type('two'); assert.deepEqual(await T(phone, 'List'), ['one', 'three']);
  await k.press('Enter'); assert.deepEqual(await T(phone, 'List'), ['one', 'two', 'three']); await k.type('two and a half 15 min'); await k.press('Enter'); await k.press('Enter');
  assert.equal(await phone.evaluate(() => document.activeElement === document.body), true); await phone.waitForTimeout(500); assert.equal(await card(phone, 'List').locator('.step').count(), 4);
  assert.deepEqual(await T(phone, 'List'), ['one', 'two', 'two and a half 15 min', 'three']); assert.equal(await card(phone, 'List').locator('button', { hasText: 'Start 15 min' }).count(), 1); ok('Enter gives a new step below; Enter on an empty one ends the list');
  await settle(phone); await settle(pad); assert.deepEqual(await T(pad, 'List'), ['one', 'two', 'two and a half 15 min', 'three']); ok('the same order on the other device');
  await card(phone, 'List').locator('input[type=checkbox]').nth(2).check(); await row(2).click(); await k.press('Home'); for (let i = 0; i < 3; i++) await k.press('ArrowRight'); await k.press('Enter'); await k.type('B: ');
  await phone.locator('h1').first().click(); await phone.waitForTimeout(500); assert.deepEqual(await T(phone, 'List'), ['one', 'two', 'x two', 'x B: and a half 15 min', 'three']); ok('Enter in the middle splits the step');
  await row(4).click(); await k.press('End'); await k.press('Enter'); await k.press('Backspace'); await k.type('!'); await phone.locator('h1').first().click(); await phone.waitForTimeout(500); assert.equal((await T(phone, 'List')).at(-1), 'three!'); assert.equal((await T(phone, 'List')).length, 5);
  await row(1).click(); await k.press('End'); for (let i = 0; i < 4; i++) await k.press('Backspace'); await k.type('+'); await phone.locator('h1').first().click(); await phone.waitForTimeout(500); assert.deepEqual((await T(phone, 'List')).slice(0, 2), ['one+', 'x two']); ok('backspace on an empty step removes it');
  await row(0).click(); await k.press('Home'); await k.press('Enter'); await k.type('zero'); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/list.png' }); await phone.locator('h1').first().click(); await phone.waitForTimeout(500); assert.deepEqual((await T(phone, 'List')).slice(0, 2), ['zero', 'one+']);
  await row(0).click(); await k.press('End'); await k.press('Enter'); await row(4).click(); await phone.waitForTimeout(500); assert.equal(await card(phone, 'List').locator('.step').count(), 5); await phone.locator('h1').first().click(); await phone.waitForTimeout(500); ok('Enter at the start gives a step above; an empty row is never saved');
  await card(phone, 'List').locator('button.edit').click(); const area = (n) => phone.locator('.editing textarea').nth(n); await area(1).click(); await k.press('End'); await k.press('Enter'); await k.type('new'); await k.press('Enter'); await k.press('Backspace'); await k.type('er'); await k.press('Home'); await k.press('Enter'); await k.type('up');
  await phone.locator('.editing button', { hasText: 'Save changes' }).click(); assert.deepEqual((await T(phone, 'List')).slice(0, 4), ['zero', 'one+', 'up', 'newer']); await settle(phone); await settle(pad); assert.deepEqual(await T(pad, 'List'), await T(phone, 'List')); ok('the same in Edit');
  await phone.evaluate(() => { document.getElementById('add').open = true; }); await note(phone, 'Call mum'); await note(phone, 'Boil eggs 10 min'); await phone.evaluate(() => { const it = make('A long title that needs more than one line on a phone', 'x', false); it.collapsed = true; it.at = Date.now() + 9e6; save(it); const o = make('Old', 'x', false); o.archived = Date.now(); save(o); });
  assert.deepEqual([await T(phone, 'Call mum'), await T(phone, 'Boil eggs 10 min')], [[], ['Boil eggs 10 min']]); assert.equal(await card(phone, 'Call mum').locator('.live[data-hint]').count(), 1);
  await card(phone, 'Call mum').locator('.live[data-hint]').click(); await k.type('Ask about Sunday'); await phone.locator('h1').first().click(); await phone.waitForTimeout(500); assert.deepEqual(await T(phone, 'Call mum'), ['Ask about Sunday']); ok('Save as is does not repeat the title; a timer keeps its step; an empty step to write in');
  const off = () => phone.evaluate(() => { const y = document.getElementById('sheet').getBoundingClientRect().top; return [...document.querySelectorAll('#sheet>.card:not(button),#list>.card,#list>.card>*:not(button)')].filter((e) => e.offsetHeight).map((e) => { const r = e.getBoundingClientRect(); return [e.className || e.tagName, (r.top - y) % 32, r.height % 32]; }).filter((x) => x[1] > .1 && x[1] < 31.9 || x[2] > .1 && x[2] < 31.9); });
  assert.deepEqual(await off(), []); await card(phone, 'List').locator('button.edit').click(); assert.deepEqual(await off(), []); if (process.env.SHOTS) await phone.locator('.editing').screenshot({ path: process.env.SHOTS + '/v17edit.png' }); await phone.locator('.editing button', { hasText: 'Cancel' }).click(); ok('everything is a whole number of lines high, also in Edit');
  const long = card(phone, 'A long title'), edge = (sel) => long.evaluate((c, s) => c.getBoundingClientRect().right - c.querySelector(s).getBoundingClientRect().right, sel), hit = () => long.evaluate((c) => { const r = c.querySelector('.head').getBoundingClientRect(), at = (x, y) => document.elementFromPoint(r.right - x, r.top + y).className; return [at(8, 16), at(35, 16)]; });
  await long.scrollIntoViewIfNeeded(); assert.ok(await edge('.time') <= 18.5); assert.deepEqual(await hit(), ['fold', 'fold']); await long.locator('button.fold').click(); assert.equal(await long.locator('button.fold').getAttribute('aria-expanded'), 'true');
  await long.scrollIntoViewIfNeeded(); assert.deepEqual(await long.evaluate((c) => { const r = c.querySelector('.head').getBoundingClientRect(), at = (x) => document.elementFromPoint(r.right - x, r.top + r.height / 2).className; return [at(8), at(35)]; }), ['fold', 'edit']); await long.locator('button.fold').click(); assert.equal(await long.locator('button.fold').getAttribute('aria-expanded'), 'false'); ok('the corner opens and closes a note; the time and the dots are at the edge');
  if (process.env.SHOTS) { await phone.evaluate(() => { document.getElementById('add').open = false; document.getElementById('open-archive').click(); document.body.classList.add('dark'); }); await phone.screenshot({ path: process.env.SHOTS + '/v17dark.png' }); await phone.evaluate(() => document.body.classList.remove('dark')); await phone.click('#gear'); await phone.screenshot({ path: process.env.SHOTS + '/v17set.png' }); await phone.click('#settingsDone'); }
  const said = () => phone.evaluate(() => [document.getElementById('status').textContent, document.getElementById('saved').textContent]), strip = () => phone.evaluate(() => Math.round(innerHeight - document.getElementById('carpet').getBoundingClientRect().bottom));
  await settle(phone); let s = await said(); assert.equal(s[0], ''); assert.match(s[1], /^Saved in OneDrive \d\d:\d\d$/); assert.equal(await phone.evaluate(() => document.getElementById('status').offsetHeight), 0);
  await phone.evaluate(() => setCloud('expired')); s = await said(); assert.match(s[0], /Sign in again/); assert.equal(s[1], ''); await phone.evaluate(() => setCloud('ok')); ok('the save status is at the bottom, problems at the top');
  await phone.evaluate(() => { document.getElementById('add').open = true; }); await phone.fill('#dump', 'Saved as it is\nstep'); const size = phone.viewportSize(); await phone.setViewportSize({ width: size.width, height: 300 }); await phone.waitForTimeout(100); await phone.setViewportSize(size); await phone.click('#addList'); await phone.waitForTimeout(1000);
  assert.equal(await strip(), 0); assert.equal(await phone.evaluate(() => document.getElementById('add').open), false); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/v19.png' });
  await phone.click('#undobar button'); assert.ok(!(await titles(phone)).includes('Saved as it is')); ok('Add closes after Save as is, with Undo; the strip is at the bottom after typing');
  await phone.evaluate(() => { const it = make('Tandis www.tandis.se', 'Mejla anna@example.com om tiden\nRing 08-123 45 67\nPlain', false); it.note = 'Se https://www.tandis.se/ och cnn.com/world.'; save(it); });
  const tand = card(phone, 'Tandis'), hrefs = () => tand.locator('a.call').evaluateAll((l) => l.map((a) => [a.textContent, a.getAttribute('href'), a.target])); await tand.waitFor();
  assert.deepEqual(await hrefs(), [['🔗 Open tandis.se', 'https://www.tandis.se/', '_blank'], ['🔗 Open cnn.com/world', 'https://cnn.com/world', '_blank'], ['✉️ Email anna@example.com', 'mailto:anna@example.com', ''], ['📞 Call 08-123 45 67', 'tel:081234567', '']]); assert.equal(await tand.locator('.link').count(), 0); assert.deepEqual(await off(), []);
  if (process.env.SHOTS) await tand.screenshot({ path: process.env.SHOTS + '/l1.png' }); ok('web and e-mail addresses get a row each, once');
  await phone.click('#gear'); await phone.click('[data-links=text]'); assert.equal(await phone.locator('[data-links=text]').getAttribute('aria-pressed'), 'true'); await phone.click('#settingsDone');
  assert.equal(await tand.locator('a.call').count(), 0); assert.equal(await tand.locator('.link').count(), 5); assert.deepEqual(await off(), []); if (process.env.SHOTS) await tand.screenshot({ path: process.env.SHOTS + '/l2.png' });
  const mail = tand.locator('.link', { hasText: 'anna@' }), menu = phone.locator('#linkmenu'); await mail.click(); assert.equal(await menu.locator('a').getAttribute('href'), 'mailto:anna@example.com'); assert.equal(await menu.locator('a').textContent(), 'Email'); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/l3.png' });
  await menu.locator('button', { hasText: 'Cancel' }).click(); assert.equal(await menu.count(), 0); assert.equal(await phone.evaluate(() => document.activeElement.isContentEditable), false);
  await mail.click(); await menu.locator('button', { hasText: 'Edit' }).click(); await k.type('.au'); await phone.locator('h1').first().click(); await phone.waitForTimeout(500); assert.equal((await T(phone, 'Tandis www.tandis.se'))[0], 'Mejla anna@example.com.au om tiden'); assert.equal(await mail.textContent(), 'anna@example.com.au');
  await tand.locator('.step .live').first().click({ position: { x: 8, y: 14 } }); assert.equal(await menu.count(), 0); assert.equal(await phone.evaluate(() => document.activeElement.isContentEditable), true); await k.press('End'); await k.press('Enter'); await k.type('www.ny.se'); await k.press('Enter'); await k.press('Backspace'); await k.press('End'); await k.type('/a'); await phone.locator('h1').first().click(); await phone.waitForTimeout(500);
  assert.deepEqual((await T(phone, 'Tandis www.tandis.se')).slice(0, 3), ['Mejla anna@example.com.au om tiden', 'www.ny.se/a', 'Ring 08-123 45 67']); await tand.locator('.head .link').click(); assert.equal(await menu.locator('a').getAttribute('href'), 'https://www.tandis.se/'); await k.press('Escape'); assert.equal(await menu.count(), 0);
  await tand.locator('button.fold').click(); assert.equal(await tand.locator('.link').count(), 0); await phone.reload(); await settle(phone); assert.equal(await phone.evaluate(() => linkStyle), 'text'); ok('links in the text: a tap asks, Edit and Enter work, the choice is remembered');
  assert.equal(await phone.locator('#noSort').isHidden(), true); await kid.evaluate(() => { document.getElementById('add').open = true; }); assert.match(await kid.textContent('#noSort'), /no Claude key/); assert.equal(await kid.locator('#noSort').isVisible(), true); ok('Add says why Claude cannot sort');
  }
  if (PART === 'sharing') {
  await card(kid, 'Dinner').locator('button.fold').click(); await settle(kid);
  await card(kid, 'Dinner').locator('button.edit').click(); assert.equal(await kid.locator('.editing button', { hasText: 'Make private' }).count(), 0); await kid.locator('.editing button', { hasText: 'Cancel' }).click();
  broken = true; await note(kid, 'Private while broken'); await settle(kid);
  assert.match(await kid.textContent('#famText'), /not updated/); assert.ok(file('KID', 'headspace-personal.json').includes('Private while broken'));
  await inEdit(phone, 'Secret', 'Share with the family'); await settle(phone); assert.ok(file('DAD', 'headspace-personal.json').includes('Secret'), 'must stay in the personal file until it is safe');
  broken = false; await settle(phone); await settle(phone); await settle(kid);
  assert.ok(!file('DAD', 'headspace-personal.json').includes('Secret')); assert.ok((await titles(kid)).includes('Secret')); ok('trouble with the family folder never loses or blocks a note');

  await inEdit(phone, 'Secret', 'Make private'); await phone.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Secret'); it.note = 'very private'; save(it); });
  await kid.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Secret'); it.title = 'Secret, edited late'; it.m.title = Date.now() + 5000; save(it); });
  await settle(phone); await settle(kid); await settle(phone); await settle(pad);
  assert.ok(!file('DAD', 'headspace-family.json').includes('very private')); assert.ok((await titles(pad)).includes('Secret')); assert.ok(!(await kid.evaluate(() => JSON.stringify(items))).includes('very private')); ok('make private: what is written afterwards never reaches the family');

  }
  if (PART === 'claude') {
  await card(phone, 'Dinner').waitFor(); await note(phone, 'Oven', 'very private');
  await phone.reload(); await settle(phone); await phone.evaluate(() => { document.getElementById('add').open = true; });
  await kid.evaluate(() => { document.getElementById('add').open = true; }); assert.equal(await kid.locator('#sort').isVisible(), false);
  answer = (n) => n === 1 ? { stop: 'schema_enforcement_failed' } : { items: [{ title: 'Ring tandläkaren', steps: ['Boka tid', 'Vila 15 min'], note: '08-123 45 67', date: null, time: '09:30' }, { title: ' ', steps: [], note: '', date: null, time: null }] };
  await phone.fill('#dump', 'ring tandläkaren halv tio 08-123 45 67'); await phone.click('#sort'); await phone.waitForFunction(() => /^Added 1/.test((document.getElementById('undobar') || {}).textContent)).catch(async (e) => { throw new Error(await phone.textContent('#msg') + ' ' + JSON.stringify(asked.map((a) => a.body && a.body.model)) + errors); });
  assert.equal(asked.length, 2); assert.equal(asked[1].key, KEY); const sent = JSON.stringify(asked[1].body); assert.equal(asked[1].body.model, 'claude-opus-5-6'); assert.ok(sent.includes('halv tio')); assert.ok(sent.includes('web address')); assert.ok(!/Dinner|very private|Oven/.test(sent));
  assert.deepEqual(await phone.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Ring tandläkaren'); return [it.steps.map((s) => s.min), new Date(it.at).getHours(), !!it.shared, document.getElementById('dump').value]; }), [[0, 15], 9, false, '']);
  if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/sorted.png' });
  assert.equal(await phone.evaluate(() => document.getElementById('add').open), false); assert.equal(await card(phone, 'Ring tandläkaren').locator('.step').first().isVisible(), true);
  await phone.click('#undobar button'); assert.ok(!(await titles(phone)).includes('Ring tandläkaren')); ok('Claude sorts text; only that text is sent; Add closes, the note is open; Undo works');
  answer = () => ({ items: [{ title: 'From the photo', steps: [], note: 'x', date: null, time: null }] });
  await phone.click('#photo').catch(() => {}); await phone.evaluate(() => { pickFor = ''; }); await phone.setInputFiles('#file', { name: 'a.png', mimeType: 'image/png', buffer: await kid.screenshot() }); await phone.locator('#linkmenu button', { hasText: 'do not keep' }).click(); await phone.waitForFunction(() => Object.values(items).some((i) => i.title === 'From the photo'));
  const pic = asked.at(-1).body.messages[0].content[0]; assert.equal(pic.source.media_type, 'image/jpeg'); assert.ok(Math.max(...await phone.evaluate(async (d) => { const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + d)).blob()); return [b.width, b.height]; }, pic.source.data)) <= 2000);
  answer = () => ({ status: 401, error: { type: 'authentication_error', message: 'no' } }); await phone.evaluate(() => { document.getElementById('add').open = true; }); await phone.fill('#dump', 'keep me'); await phone.click('#sort'); await phone.waitForFunction(() => /not accepted/.test(document.getElementById('msg').textContent)); assert.equal(await phone.inputValue('#dump'), 'keep me'); assert.equal(await phone.evaluate(() => document.getElementById('add').open), true); await phone.fill('#dump', '');
  await phone.locator('#undobar span').click(); assert.equal(await phone.locator('#undobar').count(), 0); assert.ok((await titles(phone)).includes('From the photo'));
  ok('Claude reads a photo, made smaller; an error keeps the text; a tap closes the message');
  await phone.click('#gear'); if (process.env.SHOTS) await phone.locator('#claude').screenshot({ path: process.env.SHOTS + '/claude.png' });
  await phone.click('#claudeShare'); await settle(phone); await settle(kid); assert.ok(file('DAD', 'headspace-family.json').includes(KEY)); assert.ok(!file('DAD', 'headspace-personal.json').includes(KEY));
  assert.ok(!(await phone.evaluate(() => exportText())).includes(KEY)); assert.equal(await kid.evaluate(() => document.getElementById('sort').style.display), '');
  answer = () => ({ items: [{ title: 'Sorted by kid', steps: [], note: '', date: null, time: null }] }); await kid.fill('#dump', 'x y'); await kid.click('#sort'); await kid.waitForFunction(() => Object.values(items).some((i) => i.title === 'Sorted by kid')); assert.equal(asked.at(-1).key, KEY); assert.equal(asked.at(-1).user, 'KID');
  await kid.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Sorted by kid'); remove(it.id); }); await settle(kid); assert.equal(await kid.evaluate(() => ownKey), '');
  await phone.click('#claudeShare'); await settle(phone); await settle(kid); assert.ok(!file('DAD', 'headspace-family.json').includes(KEY)); assert.equal(await kid.locator('#sort').isVisible(), false); await phone.click('#settingsDone');
  ok('the key can be shared with the family and taken back; never in exports or the personal file');

  const hist = card(phone, 'Dinner').locator('details'); await hist.locator('summary').click(); assert.match(await hist.innerText(), /^\s*History\s+Created [^\n]+\s+Last modified [^\n]+\s*$/); ok('History shows only created and last modified');
  }
  if (PART === 'lookup') {
  const menu = phone.locator('#linkmenu'), btn = (t) => menu.locator('button', { hasText: t }), shot = async (n) => { if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
  const P0 = { name: "Kenny's Gelato", address: 'Glassgatan 1, 903 26 Umeå', phone: '090-12 34 56', hours: 'mån-fre 11-19\nlör-sön 12-17', web: 'https://www.kennys.example/umea', source: 'https://www.kennys.example/umea' }, P1 = { name: "Kenny's Gelato Lund", address: 'Lilla gatan 3, Lund', phone: null, hours: null, web: null, source: 'https://lund.example/x' };
  await phone.waitForFunction(() => claudeKey()); await note(phone, 'Sunday', "Ice cream at Kenny's Gelato\nring vårdcentralen"); await note(phone, 'Private words', 'nobody else'); const c = card(phone, 'Sunday');
  await c.locator('button', { hasText: "Look up: Kenny's Gelato" }).waitFor(); assert.equal(await c.locator('button', { hasText: 'Look up' }).count(), 2); assert.equal(await c.locator('a', { hasText: 'Maps' }).count(), 2);
  await c.locator('button', { hasText: "Look up: Kenny's" }).click(); assert.equal(asked.length, 0); assert.match(await menu.innerText(), /home town/); assert.equal(await menu.locator('input').first().inputValue(), "Kenny's Gelato"); await shot('r0');
  answer = (n) => n === 1 ? { places: [], stop: 'pause_turn' } : { places: [P0, P1] }; await menu.locator('input').nth(1).fill('Umeå, Sweden'); await btn('Look up').click(); await btn('Lund').waitFor();
  assert.equal(asked.length, 2); const q = asked[0].body, all = JSON.stringify(q); assert.equal(q.tools[0].type, 'web_search_20260318'); assert.deepEqual(q.tools[0].user_location, { type: 'approximate', city: 'Umeå' }); assert.ok(all.includes("Ice cream at Kenny's Gelato") && !all.includes('vårdcentralen') && !all.includes('Private words') && !all.includes('Sunday')); assert.equal(asked[1].body.messages[1].role, 'assistant'); ok('asks for the home town once; only the name, its line and the area are sent; a paused search goes on');
  await shot('r1'); await btn('Umeå').click(); assert.match(await menu.innerText(), /09?0-12 34 56/); assert.match(await menu.innerText(), /\$0\.16/); await shot('r2'); await menu.locator('.pick', { hasText: 'kennys' }).locator('input').uncheck(); await btn('Save to the note').click();
  const spot = c.locator('.spot'); await spot.waitFor(); assert.match(await spot.innerText(), /090-12 34 56/); assert.match(await spot.innerText(), /lör-sön/); assert.equal(await spot.locator('a', { hasText: 'kennys' }).count(), 0); assert.equal(await spot.locator('a[href^="tel:"]').getAttribute('href'), 'tel:090123456'); assert.match(await spot.locator('a', { hasText: 'Glassgatan' }).getAttribute('href'), /maps\.apple\.com.*Kenny.*Glassgatan/);
  assert.equal(await c.locator('button', { hasText: "Look up: Kenny's" }).count(), 0); assert.deepEqual(await phone.evaluate(() => [...document.querySelectorAll('#list>.card,#list>.card>*:not(button)')].filter((e) => e.offsetHeight % 32).map((e) => e.className + e.offsetHeight)), []); await phone.locator('#undobar').waitFor({ state: 'detached' }); await shot('r3'); ok('choose the right one, choose what to save; it becomes a row in the note');
  await settle(phone); assert.equal(JSON.parse(file('DAD', 'headspace-personal.json')).schema, 4); await settle(pad); assert.match(await card(pad, 'Sunday').locator('.spot summary').innerText(), /Kenny/); assert.equal(await pad.evaluate(() => town()), 'Umeå, Sweden'); assert.ok(!file('DAD', 'headspace-family.json').includes('Umeå')); ok('the place and the home town are on the other device');

  asked.length = 0; answer = () => ({ places: [{ ...P0, hours: 'mån-sön 10-20', phone: null }] }); await spot.locator('button', { hasText: 'Update' }).click(); await btn('Save to the note').click(); await c.locator('.spot', { hasText: '10-20' }).waitFor(); assert.equal(await c.locator('.spot').count(), 1); assert.ok(JSON.stringify(asked[0].body).includes('already chosen')); ok('Update searches for the same place again');
  asked.length = 0; answer = (n) => ({ places: n === 1 ? [P1] : [{ ...P1, phone: '046-1 23' }] }); await c.locator('button', { hasText: 'Look up: vårdcentralen' }).click(); await btn('Lund').click(); await btn('Look for what is missing').click(); await menu.locator('.pick', { hasText: '046-1 23' }).waitFor(); assert.equal(await btn('Look for what is missing').count(), 0); await btn('Save to the note').click(); await c.locator('.spot').nth(1).waitFor(); assert.equal(await c.locator('button', { hasText: 'Look up' }).count(), 0); ok('what is missing can be looked for once more');
  await c.locator('.spot', { hasText: 'Lund' }).locator('button', { hasText: 'Remove' }).click(); assert.equal(await c.locator('.spot').count(), 1); await phone.locator('#undobar button').click(); assert.equal(await c.locator('.spot').count(), 2); ok('Remove, with Undo');

  answer = () => ({ places: [] }); await note(phone, 'Florian', 'Prata med Djurhuset'); await phone.evaluate(() => { const e = [...document.querySelectorAll('#list .step .live')].find((x) => x.textContent.includes('Djurhuset')), r = document.createRange(); r.setStart(e.firstChild, 10); r.setEnd(e.firstChild, 19); getSelection().removeAllRanges(); getSelection().addRange(r); }); await phone.locator('#pickbar').click(); await btn('Change the search').waitFor(); assert.match(await menu.innerText(), /did not find Djurhuset near Umeå/); await btn('Cancel').click(); ok('a name the app missed can be selected and looked up');
  answer = () => ({ status: 400, error: { type: 'invalid_request_error', message: 'web_search is not enabled for this organization' } }); await card(phone, 'Florian').locator('button.edit').click(); await phone.locator('.editing button', { hasText: 'Look up a place' }).click(); await menu.locator('input').first().fill('X'); await btn('Look up').click(); await btn('Try again').waitFor(); assert.match(await menu.innerText(), /not turned on/); await btn('Cancel').click(); ok('look up from Edit; web search that is turned off is explained');
  asked.length = 0; answer = () => ({ places: [P1] }); await menu.evaluate((m) => m.remove()).catch(() => {}); await note(phone, 'Order food', 'Från Bombay Taj\nAlu chop\npick up cake from Lilla Bageriet'); const o = card(phone, 'Order food'); await o.locator('button', { hasText: 'Look up: Bombay Taj' }).waitFor();
  const openLook = async (c) => { await c.locator('button.edit').click(); await phone.locator('.editing button', { hasText: 'Look up a place' }).click(); }; await openLook(o); assert.deepEqual(await menu.locator('input').evaluateAll((i) => i.map((x) => x.value)), ['Bombay Taj', 'Umeå, Sweden']); assert.equal(await phone.evaluate(() => typing()), false); assert.equal(await phone.locator('#carpet').isVisible(), false); await shot('p1');
  await btn('Or: Lilla Bageriet').click(); await btn('Lund').waitFor(); assert.ok(JSON.stringify(asked[0].body).includes('cake from Lilla Bageriet') && !JSON.stringify(asked[0].body).includes('Bombay')); await btn('Cancel').click(); assert.equal(await phone.locator('#carpet').isVisible(), true);
  await note(phone, 'Small letters', 'mat från bombay taj ikväll'); await openLook(card(phone, 'Small letters')); assert.equal(await menu.locator('input').first().inputValue(), 'bombay taj'); await btn('Cancel').click(); await note(phone, 'Nothing', 'Beställ raita'); await openLook(card(phone, 'Nothing')); assert.equal(await menu.locator('input').first().inputValue(), ''); await btn('Cancel').click(); ok('Look up a place has the name from the note, and lets one choose between more');
  // ---- Saved before ----
  await phone.evaluate(() => { for (const i of Object.values(items)) remove(i.id); const n = make("Kenny's Gelato", 'good ice cream', false); n.places = [{ id: 'old1', ts: Date.now() - 40 * 864e5, q: 'Kennys Gelato', name: "Kenny's Gelato", address: 'Glassgatan 1, Umeå', phone: '090-12 34 56', hours: 'mån-fre 11-19', src: 'https://www.kennys.example/' }]; n.archived = 5; save(n);
    const h = make('Hidden one', '', false); h.places = [{ id: 'old2', ts: 9, name: 'Secret Bar', address: 'Dold 1' }]; h.hidden = true; save(h); const m = make('Trip', 'Ate at Stora Hotellet', false); m.kept = 7; save(m); });
  asked.length = 0; await note(phone, 'Kennys Gelato'); const k = card(phone, 'Kennys Gelato'), use = (c) => c.locator('button', { hasText: '📍' }); assert.equal(await use(k).innerText(), '📍 Kennys Gelato: use saved details'); await use(k).click(); assert.match(await menu.innerText(), /090-12 34 56[^]*From “Kenny's Gelato” in Archive/); await shot('k1');
  await btn('Open the note').click(); assert.match(await menu.innerText(), /good ice cream/); await btn('Back').click(); await btn('Use these').click(); await k.locator('.spot').waitFor(); assert.match(await k.locator('.spot').innerText(), /Glassgatan 1/); assert.equal(await k.locator('.asLink', { hasText: '📍' }).count(), 0); assert.equal(asked.length, 0);
  const days = await phone.evaluate(() => { const p = Object.values(items).find((i) => i.title === 'Kennys Gelato').places[0]; return [Math.round((Date.now() - p.at) / 864e5), p.ts > Date.now() - 60000]; }); assert.deepEqual(days, [40, true]); await settle(phone); await settle(pad); assert.match(await card(pad, 'Kennys Gelato').locator('.spot').innerText(), /Kenny/); ok('a place saved in an archived note can be used again, without a search, with the date it was found');
  await note(phone, 'Later', 'Meet at Kenneth Gelato\nSecret Bar\nLunch at Stora Hotellet'); const l = card(phone, 'Later'); assert.deepEqual(await use(l).allInnerTexts(), ["📍 Did you mean Kenny's Gelato?"]); assert.deepEqual(await phone.evaluate(() => [...document.querySelectorAll('#shelf,#list>.card>*:not(button)')].filter((e) => e.offsetHeight % 32).map((e) => e.className + e.offsetHeight)), []); await shot('k2');
  answer = () => ({ places: [{ ...P1, name: 'Kenneth Gelato' }] }); await use(l).click(); await btn('Search for another one').click(); await btn('Kenneth').click(); await btn('Save to the note').click(); await l.locator('.spot', { hasText: 'Lund' }).waitFor(); assert.equal(await l.locator('.asLink', { hasText: '📍' }).count(), 0); assert.ok(JSON.stringify(asked.at(-1).body).includes('Kenneth Gelato') && !JSON.stringify(asked.at(-1).body).includes('Glassgatan')); ok('a close name only asks; another one can be searched for; Backspace is never used');
  asked.length = 0; await l.locator('button', { hasText: 'Look up: Stora Hotellet' }).click(); assert.match(await menu.innerText(), /another note, without saved details/); await btn('Read “Trip”').click(); assert.match(await menu.innerText(), /In Memories/); await btn('Close').click(); assert.equal(asked.length, 0);
  await note(phone, 'Again', 'Gelato\nsee you at Kennys Gelato'); const g = card(phone, 'Again'); await use(g).click(); answer = () => ({ places: [{ ...P0, hours: 'mån-sön 9-21' }] }); if (await btn('Which').count() || await menu.innerText().then((t) => /Which one/.test(t))) await btn('Glassgatan').click(); await btn('Look up again').click(); await btn('Save to the note').click(); await g.locator('.spot', { hasText: '9-21' }).waitFor(); assert.ok(JSON.stringify(asked[0].body).includes('already chosen')); ok('look up the same place again; a note that only mentions a name can be read first');
  await phone.click('#gear'); await phone.fill('#town', 'Lund'); await phone.locator('#town').blur(); await phone.click('#settingsDone'); await settle(phone); await settle(pad); assert.equal(await pad.evaluate(() => town()), 'Lund'); ok('the home town can be changed in Settings');
  }
  if (PART === 'places') {
  await note(phone, 'Old', 'one'); await phone.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Old'); setText(it.id, 'Www.cnn.com, a@b.se, sov i 10 min'); }); const old = card(phone, 'Old'), start = old.locator('button.asLink', { hasText: 'Start' }), alarm = old.locator('button.asLink', { hasText: 'Set alarm' }), of = () => phone.evaluate(() => Object.values(items).find((i) => i.title === 'Old'));
  assert.equal(await start.innerText(), '⏱️ Start 10 min: sov i 10 min'); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/t1.png' }); await start.click(); let o = await of(); assert.deepEqual(o.steps.map((s) => s.t), ['one', 'sov i 10 min']); assert.ok(o.steps[1].end > Date.now() + 590000); assert.equal(await start.count(), 0); assert.match(await old.locator('.step', { hasText: 'sov i 10 min' }).innerText(), /(9:5\d|10:00)/);
  if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/t2.png' }); await old.locator('.step', { hasText: 'sov i 10 min' }).locator('input').check(); await start.click(); o = await of(); assert.equal(o.steps.length, 2); assert.equal(o.steps[1].done, false); assert.ok(o.steps[1].end > 0); ok('a length of time in an old note starts a timer, as one step, also a second time');
  const inTwo = await phone.evaluate(() => { const d = new Date(Date.now() + 2 * 36e5); return hm(d.getTime()); }); await phone.evaluate((t) => { const it = Object.values(items).find((i) => i.title === 'Old'); it.log = [...(it.log || []), { ts: Date.now(), note: true, text: 'Hämta kl ' + t }]; save(it); }, inTwo); assert.equal((await of()).at, 0); await alarm.click(); o = await of(); assert.equal(new Date(o.at).getMinutes(), +inTwo.slice(3)); assert.equal(await alarm.count(), 0);
  await phone.locator('#undobar button').click(); assert.equal((await of()).at, 0); await alarm.click(); await phone.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Old'); setStep(it.id, it.steps[0].id, 'one kl 23:59'); }); phone.dialogs.length = 0; await alarm.click(); assert.match(phone.dialogs[0], /Replace the alarm/); assert.equal(await phone.evaluate(() => hm(Object.values(items).find((i) => i.title === 'Old').at)), '23:59'); ok('a clock time sets the alarm only after a tap, with Undo, and asks before it replaces one');
  assert.deepEqual(await phone.evaluate(() => { const T = (o) => timesIn({ title: 'x', note: '', steps: [], log: [], at: 0, created: Date.now(), ...o }).map((x) => x.min ? x.min + ' ' + x.t : 'at'); return [T({ note: 'koka 0,5 h. vila 5 min' }), T({ note: 'www.a.se/10min 072-7010155' }), T({ title: 'Sov i 10 min', steps: [{ t: 'Sov 10 min', min: 10 }] }), T({ note: 'mötet 3 jan 2020 kl 9' })]; }), [['30 koka 0,5 h', '5 vila 5 min'], [], [], []]);
  assert.deepEqual(await phone.evaluate(() => [...document.querySelectorAll('#list>.card,#list>.card>*:not(button)')].filter((e) => e.offsetHeight % 32).map((e) => e.className)), []); await phone.evaluate(() => remove(Object.values(items).find((i) => i.title === 'Old').id)); await phone.evaluate(() => { const b = document.getElementById('undobar'); if (b) b.remove(); });
  const y = new Date().getFullYear() + 1, row = (t, s) => card(phone, t).locator('.step', { hasText: s }), menu = phone.locator('#linkmenu');
  await note(phone, 'Dentist', 'Storgatan 12, 113 45 Stockholm\n15 jan ' + y + " kl 9\nIce cream at Kenny's Gelato");
  const maps = await row('Dentist', 'Open in Maps').locator('a').getAttribute('href'); assert.match(maps, /^https:\/\/maps\.apple\.com\/\?q=Storgatan%2012/); await phone.waitForFunction(() => claudeKey()); assert.match(await row('Dentist', 'Look up').locator('a', { hasText: 'Maps' }).getAttribute('href'), /maps\.apple\.com.*Kenny/); await phone.evaluate(() => { window.was = ownKey; ownKey = ''; render(); }); assert.match(await row('Dentist', 'Find in Maps').innerText(), /Kenny's Gelato/); assert.equal(await row('Dentist', 'Look up').count(), 0); await phone.evaluate(() => { ownKey = window.was; render(); }); ok('an address opens in Maps, a named place can be found there');
  assert.deepEqual(await phone.evaluate(() => [...document.querySelectorAll('#list>.card,#list>.card>*:not(button)')].filter((e) => e.offsetHeight % 32).map((e) => e.className)), []);
  assert.equal(await phone.evaluate(() => new Date(Object.values(items).find((i) => i.title === 'Dentist').at).toString().slice(4, 21)), 'Jan 15 ' + y + ' 09:00'); assert.match(await card(phone, 'Dentist').locator('.time').innerText(), /09:00/); assert.equal(await phone.evaluate(() => make('Old 3 jan 2020 kl 9', '', false).at), 0); ok('a date and a time on the same line set the alarm on that day');
  if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/q1.png' });
  await row('Dentist', 'Add to calendar').locator('button').click(); assert.match(await menu.innerText(), /Dentist.*15 Jan.*09:00.*Storgatan/); assert.match(await menu.locator('a', { hasText: 'Google' }).getAttribute('href'), new RegExp('dates=' + y + '0115T090000')); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/q2.png' });
  await phone.evaluate(() => { navigator.canShare = () => true; navigator.share = async (d) => { window.sent = [d.files[0].name, d.files[0].type, await d.files[0].text()]; }; }); const link = menu.locator('a', { hasText: 'Add to iPhone calendar' }); await link.waitFor(); const ics = () => [...nodes.values()].filter((x) => /^event-.*\.ics$/.test(x.name)); assert.equal(ics().length, 1); assert.equal(nodes.get(ics()[0].parent).name, 'Headspace Personal'); assert.equal(await link.getAttribute('href'), 'https://files.example/' + ics()[0].name); assert.equal(await link.getAttribute('target'), '_blank'); assert.ok(ics()[0].body.includes('SUMMARY:Dentist'));
  await phone.context().route('https://files.example/**', (r) => r.fulfill({ status: 200, contentType: 'text/plain', body: 'x' })); const [tab] = await Promise.all([phone.context().waitForEvent('page'), link.click()]); await tab.close(); await menu.waitFor({ state: 'detached' });
  await settle(phone); assert.equal(ics().length, 1); await phone.evaluate(() => { const l = JSON.parse(localStorage.getItem(KEYS.events)); l[0].ts -= 11 * 60000; localStorage.setItem(KEYS.events, JSON.stringify(l)); }); await settle(phone); assert.equal(ics().length, 0); assert.equal(await phone.evaluate(() => localStorage.getItem(KEYS.events)), null); ok('the iPhone calendar gets a web address in OneDrive, and the file is removed afterwards');
  await row('Dentist', 'Add to calendar').locator('button').click(); await menu.locator('button', { hasText: 'Share as a file' }).click(); await phone.waitForFunction(() => window.sent);
  const sent = await phone.evaluate(() => window.sent); assert.equal(sent[0], 'event.ics'); assert.match(sent[1], /^text\/calendar/); assert.ok(sent[2].includes('SUMMARY:Dentist') && sent[2].includes('DTSTART:' + y + '0115T090000')); assert.equal(await menu.count(), 0); ok('a date goes to the calendar app, with title and address, or to Google or Outlook');
  await phone.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Dentist'); it.at = new Date().setHours(0, 0, 0, 0) + 5 * 864e5 + 36e6; save(it); }); assert.equal(await row('Dentist', 'Add to calendar').count(), 2); ok('the alarm time can also go to the calendar');
  await phone.click('#gear'); await phone.click('[data-links=text]'); await phone.click('#settingsDone'); assert.equal(await row('Dentist', 'Open in Maps').count(), 0); await card(phone, 'Dentist').locator('.link', { hasText: 'Storgatan' }).click(); assert.match(await menu.innerText(), /Open in Maps\s+Copy\s+Edit\s+Cancel/); await menu.locator('button', { hasText: 'Cancel' }).click();
  await card(phone, 'Dentist').locator('.link', { hasText: '15 jan' }).click(); await menu.locator('button', { hasText: 'Add to calendar' }).click(); assert.match(await menu.innerText(), /Outlook/); await menu.locator('button', { hasText: 'Cancel' }).click(); assert.equal(await row('Dentist', 'Add to calendar').count(), 1);
  await phone.click('#gear'); await phone.click('[data-links=""]'); await phone.click('[data-suggest=no]'); await phone.click('#settingsDone'); assert.equal(await card(phone, 'Dentist').locator('button.asLink,a.call').count(), 0); await phone.reload(); await phone.waitForFunction(() => od !== null); assert.equal(await card(phone, 'Dentist').locator('button.asLink,a.call').count(), 0); ok('in the text works too, and the suggestions can be turned off');
  }
  if (PART === 'shopping') {
  // ---- Sums ----
  const it = (t) => phone.evaluate((t) => Object.values(items).find((i) => i.title.startsWith(t)), t), btn = (t, s) => card(phone, t).locator('button.asLink', { hasText: s }), menu = phone.locator('#linkmenu');
  const grid = async () => assert.deepEqual(await phone.evaluate(() => [...document.querySelectorAll('#list>.card,#list>.card>*:not(button)')].filter((e) => e.offsetHeight % 32).map((e) => e.className)), []);
  await note(phone, 'Money', 'Utgifter idag 150 plus 75 plus 10'); assert.equal(await btn('Money', '🧮').innerText(), '🧮 150 + 75 + 10 = 235'); await grid(); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/s1.png' });
  const text = async (t) => { const x = await it(t); return [x.note, ...x.steps.map((s) => s.t)].filter(Boolean).join('\n'); }; assert.equal(await text('Money'), 'Utgifter idag 150 plus 75 plus 10'); await btn('Money', '🧮').click(); assert.equal(await text('Money'), 'Utgifter idag 150 plus 75 plus 10 = 235'); assert.equal(await btn('Money', '🧮').count(), 0);
  await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Money'); if (i.steps.length) i.steps[0].t = i.steps[0].t.replace('plus 10', 'plus 30'); else i.note = i.note.replace('plus 10', 'plus 30'); save(i); });
  assert.equal(await btn('Money', '🧮').innerText(), '🧮 150 + 75 + 30 = 255 (change)'); await btn('Money', '🧮').click(); assert.equal(await text('Money'), 'Utgifter idag 150 plus 75 plus 30 = 255'); ok('a sum gets its answer after a tap, and a new answer when a number is changed');
  await note(phone, 'Utgifter idag', 'Mat 150\nBuss 75 kr\nKaffe 10'); assert.equal(await btn('Utgifter idag', '🧮').innerText(), '🧮 Summa: 235 kr'); await btn('Utgifter idag', '🧮').click(); assert.match(await text('Utgifter idag'), /Summa: 235 kr/); assert.equal(await btn('Utgifter idag', '🧮').count(), 0);
  await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Utgifter idag'); i.steps[2].t = 'Kaffe 20'; save(i); }); await btn('Utgifter idag', '🧮').click(); assert.equal((await it('Utgifter')).note, 'Summa: 245 kr');
  await note(phone, 'Plain', '2 mjölk\n3 bröd\nring 090-12 34 56\nöppet 11-19'); assert.equal(await btn('Plain', '🧮').count(), 0); await grid(); ok('amounts in a list are added up, but only when the note is about money');

  await note(phone, 'Kennys'); await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Kennys'); i.log = [{ ts: Date.now() - 9e5, note: true, text: 'Glass 50kr, öl 10kr blir' }, { ts: Date.now(), note: true, text: 'Kostnaden blev 10kr glas, 55kr gummi' }]; save(i); });
  assert.deepEqual(await btn('Kennys', '🧮').allInnerTexts(), ['🧮 50 + 10 = 60 kr', '🧮 10 + 55 = 65 kr']); await grid(); await card(phone, 'Kennys').scrollIntoViewIfNeeded(); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/t1.png' }); await btn('Kennys', '🧮').first().click(); await btn('Kennys', '🧮').click(); assert.equal(await btn('Kennys', '🧮').count(), 0); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/t2.png' });
  assert.deepEqual((await it('Kennys')).log.filter((e) => e.note).map((e) => e.text), ['Glass 50kr, öl 10kr blir 60 kr', 'Kostnaden blev 10kr glas, 55kr gummi = 65 kr']); ok('amounts in ordinary text get their sum, each note by itself');
  // ---- Shoppinglist ----
  const SKEY = 'made-up-key-for-the-test-0002', row = { id: 'fam', updated_at: '2026-12-31T00:00:00+00:00', data: { activeTrip: { id: 't', date: '2026-12-31', stores: [{ id: 'k', name: 'KFC', items: [], catOrder: [] }, { id: 'i', name: 'ICA', items: [{ id: 'm', t: 'Mjölk', qty: null, cat: 'Mejeri', by: 'Kid', d: false }], catOrder: ['Mejeri'] }] }, archive: [{ id: 'old', stores: [] }], members: [{ name: 'Kid' }], barcodes: { 73: 'x' } } }; let down = false, calls = 0;
  for (const p of [phone, pad]) await p.context().route('https://made-up.supabase.co/**', (r) => { const q = r.request(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type, prefer', 'access-control-allow-methods': '*' }; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h }); calls++;
    const u = new URL(q.url()).searchParams; if (down) return r.abort(); if (q.headers().apikey !== SKEY) return r.fulfill({ status: 401, headers: h, json: {} }); if (u.get('id') !== 'eq.fam') return r.fulfill({ status: 200, headers: h, json: [] });
    if (q.method() === 'PATCH') { if (u.get('updated_at') !== 'eq.' + row.updated_at) return r.fulfill({ status: 200, headers: h, json: [] }); Object.assign(row, q.postDataJSON()); return r.fulfill({ status: 200, headers: h, json: [{ id: 'fam' }] }); }
    return r.fulfill({ status: 200, headers: h, json: [{ data: row.data, updated_at: row.updated_at }] }); });
  await note(phone, 'Handla på ICA', 'mjölk\n2 bröd\nkaffe\nost'); await btn('Handla', '🛒').click(); assert.match(await menu.innerText(), /not connected/); assert.equal(calls, 0); await menu.locator('button', { hasText: 'Open Settings' }).click();
  const paste = async (o) => { await phone.fill('#shopPaste', 'shoppinglista-sync-v1:' + Buffer.from(JSON.stringify(o)).toString('base64')); await phone.click('#shopOn'); }, says = (re) => phone.waitForFunction((s) => new RegExp(s).test(document.getElementById('shopMsg').textContent), re);
  await phone.fill('#shopPaste', 'rubbish'); await phone.click('#shopOn'); await says('not a connection'); const con = { u: 'https://made-up.supabase.co', k: SKEY, c: 'fam' }; await paste({ ...con, k: 'wrong-key-wrong-key-wrong' }); await says('did not accept'); await paste({ ...con, c: 'other' }); await says('not found');
  if (process.env.SHOTS) await phone.locator('#shop').screenshot({ path: process.env.SHOTS + '/s2.png' }); await paste(con); await phone.waitForFunction(() => shopOn()); assert.equal(await phone.inputValue('#shopPaste'), ''); await phone.click('#settingsDone'); ok('connect with what Shoppinglist copies; wrong ones are refused');
  await btn('Handla', '🛒').click(); await menu.locator('select').waitFor(); assert.equal(await menu.locator('select').inputValue(), 'ICA'); const picks = () => menu.locator('.pick').allInnerTexts(); assert.deepEqual((await picks()).map((s) => s.trim()), ['Mjölk (already on the list)', 'Bröd, 2', 'Kaffe', 'Ost']); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/s3.png' });
  await menu.locator('.pick', { hasText: 'Ost' }).locator('input').uncheck(); row.data.activeTrip.stores[1].items.push({ id: 'x', t: 'Smör', d: false }); row.updated_at = '2026-12-31T00:01:00+00:00'; await menu.locator('button', { hasText: /^Add$/ }).click(); await menu.waitFor({ state: 'detached' });
  assert.deepEqual(row.data.activeTrip.stores[1].items.map((i) => [i.t, i.qty || null, i.by || null]), [['Mjölk', null, 'Kid'], ['Smör', null, null], ['Bröd', '2', 'Dad'], ['Kaffe', null, 'Dad']]); assert.deepEqual([row.data.archive.length, row.data.barcodes, row.data.members.length], [1, { 73: 'x' }, 1]);
  assert.match(await card(phone, 'Handla').innerText(), /🛒 Added to ICA: Bröd, Kaffe/); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/s4.png' }); await grid(); ok('chosen things go to the right shop; what is there already is left out, and nothing else changes');
  await btn('Handla', '🛒').click(); await menu.locator('select').waitFor(); await menu.locator('button', { hasText: '+ New shop' }).click(); assert.equal(await menu.locator('select').isVisible(), false); assert.equal(await phone.evaluate(() => document.activeElement.placeholder), 'Name of the shop'); await menu.locator('input[type=text]').fill('ica'); assert.match((await picks())[0], /already on the list/); await menu.locator('input[type=text]').fill('coop'); assert.equal(await menu.locator('.pick', { hasText: 'Mjölk' }).locator('input').isChecked(), true); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/n1.png' }); await menu.locator('input[type=text]').blur(); down = true; await menu.locator('button', { hasText: /^Add$/ }).click(); await menu.locator('button', { hasText: 'Try again' }).waitFor(); assert.match(await menu.innerText(), /No contact/); down = false; await menu.locator('button', { hasText: 'Try again' }).click(); await menu.waitFor({ state: 'detached' });
  assert.equal(row.data.activeTrip.stores[2].name, 'Coop'); ok('a new shop; without contact nothing is lost, and it can be tried again');
  await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Plain'); toShop(i.id, true); }); await menu.locator('select').waitFor(); assert.equal(await menu.locator('select').inputValue(), 'Coop'); await menu.locator('button', { hasText: 'Cancel' }).click();
  await settle(phone); await settle(pad); assert.equal(await pad.evaluate(() => shopOn()), true); assert.ok(!file('DAD', 'headspace-family.json').includes(SKEY)); assert.ok(!(await phone.evaluate(() => JSON.stringify(items))).includes(SKEY));
  // Shoppinglist opened from the same place: its connection is found, and only used after a tap.
  await kid.context().route('https://made-up.supabase.co/**', (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization' }, json: r.request().method() === 'OPTIONS' ? {} : r.request().headers().apikey === SKEY ? [{ data: row.data, updated_at: row.updated_at }] : [] }));
  const saved = JSON.stringify({ url: 'https://made-up.supabase.co', anonKey: SKEY, code: 'fam' }); await kid.evaluate((s) => localStorage.setItem('shoppinglista-sync-v1', s), saved); await note(kid, 'Köp mjölk och ost'); const km = kid.locator('#linkmenu');
  await card(kid, 'Köp mjölk').locator('button.asLink', { hasText: '🛒' }).click(); await km.locator('select').waitFor(); assert.equal(await kid.evaluate(() => shopOn()), true); await km.locator('button', { hasText: 'Cancel' }).click();
  const con2 = () => kid.evaluate(() => [shop.ts, shop.none || shop.code]); assert.deepEqual(await con2(), [1, 'fam']);
  // Changed in Shoppinglist: taken over once. A connection from another device is then left alone. After Disconnect it stays off, also after a restart.
  await kid.evaluate(() => { localStorage.setItem('shoppinglista-sync-v1', JSON.stringify({ url: 'https://made-up.supabase.co', anonKey: foundShop().key, code: 'fam2' })); return autoShop(); }); assert.equal((await con2())[1], 'fam2'); await kid.evaluate(() => { keepShop({ ...shop, ts: shop.ts + 1, code: 'other' }); return autoShop(); }); assert.equal((await con2())[1], 'other'); await kid.evaluate((s) => localStorage.setItem('shoppinglista-sync-v1', s), saved);
  await kid.evaluate(() => { keepShop(null); localStorage.removeItem(KEYS.shop); }); await kid.reload(); await kid.waitForFunction(() => shopOn()); await kid.click('#gear'); await kid.click('#shopOff'); await kid.reload(); await kid.waitForFunction(() => od !== null); await kid.evaluate(() => autoShop()); assert.equal(await kid.evaluate(() => shopOn()), false); await settle(kid); await kid.evaluate(() => document.getElementById('undobar')?.remove()); await kid.click('#gear'); await kid.click('#shopFound'); await kid.waitForFunction(() => shopOn()); await kid.click('#settingsDone'); assert.equal(await kid.evaluate(() => localStorage.getItem('shoppinglista-sync-v1')), saved); ok('the connection in Shoppinglist on the same device is used by itself, never changed, and not used after Disconnect');
  await pad.click('#gear'); await pad.click('#shopOff'); await pad.click('#settingsDone'); await settle(pad); await settle(phone); assert.equal(await phone.evaluate(() => shopOn()), false); ok('the connection follows the person to their other devices, and so does disconnecting');
  }
  if (PART === 'guest') {
  // A borrowed computer: nobody is signed in, and the browser may keep everything a real one would.
  await note(phone, 'Passport', 'In the blue box'); await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Passport'); i.hidden = true; save(i); }); await settle(phone);
  const c = await browser.newContext({ viewport: { width: 1000, height: 760 } }), went = []; c.setDefaultTimeout(6000);
  await c.route('https://login.microsoftonline.com/**', (r) => { const u = new URL(r.request().url()); went.push(u);
    if (/token$/.test(u.pathname)) return r.fulfill({ headers: cors, json: { access_token: 'DAD', refresh_token: 'refresh-DAD', expires_in: 3600 } });
    const to = /logout$/.test(u.pathname) ? u.searchParams.get('post_logout_redirect_uri') : u.searchParams.get('redirect_uri') + '?code=c1&state=' + u.searchParams.get('state'); return r.fulfill({ contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(to) + ')</' + 'script>' }); });
  await c.route('https://graph.microsoft.com/**', (r) => { const q = r.request(); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors }); const [status, b] = graph('DAD', q.method(), decodeURIComponent(q.url().slice('https://graph.microsoft.com/v1.0'.length)), q.headers(), q.postData()); if (/familjeappar.json/.test(q.url())) went.push('key'); return r.fulfill({ status, headers: cors, contentType: 'application/json', body: typeof b === 'string' ? b : JSON.stringify(b) }); });
  const p = await c.newPage(); p.dialogs = []; p.on('pageerror', (e) => errors.push('guest: ' + e.message)); p.on('dialog', (d) => { p.dialogs.push(d.type() + ':' + d.message()); d.accept(); });
  const left = () => p.evaluate(async () => ({ local: { ...localStorage }, session: Object.keys(sessionStorage), caches: await caches.keys(), sw: (await navigator.serviceWorker.getRegistrations()).length, dbs: (await indexedDB.databases()).map((d) => d.name) })), shot = async (n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
  await p.goto(base); await p.evaluate(() => navigator.serviceWorker.ready); await p.evaluate(() => { localStorage.setItem('ledger.x', 'keep'); }); await p.waitForFunction(() => caches.keys().then((k) => k.length)); await p.locator('#borrowed').waitFor(); await shot('g1');
  await p.click('#borrowed'); assert.match(await p.locator('#linkmenu').innerText(), /private window[^]*answer No[^]*Sign out/); await shot('g2'); await p.locator('#linkmenu button', { hasText: 'Continue' }).click();
  await p.locator('#list .card', { hasText: 'Dinner' }).waitFor(); await settle(p); const login = went.find((u) => /authorize$/.test(u.pathname)); assert.equal(login.searchParams.get('prompt'), 'select_account'); assert.equal(login.searchParams.get('login_hint'), null);
  assert.deepEqual(await left(), { local: { 'ledger.x': 'keep' }, session: ['headspace.guest'], caches: [], sw: 0, dbs: [] }); assert.match(await p.locator('#guestbar').innerText(), /Nothing is saved here/); assert.ok(!(await p.innerText('body')).includes('Passport')); await shot('g3');
  ok('on a borrowed computer the notes are read, and nothing is left in the browser, also not the saved app; other apps are left alone');
  assert.ok(!went.includes('key')); assert.equal(await p.evaluate(() => claudeKey()), ''); assert.equal(await p.locator('#sort').isVisible(), false); await p.click('#gear'); for (const x of ['#backup', '#claude', '#borrowed2']) assert.equal(await p.locator(x).isVisible(), false); await shot('g4'); await p.click('#settingsDone');
  await note(p, 'From the cafe', 'Call 0701234567'); await p.waitForFunction(() => P.rev === rev); assert.ok(file('DAD', 'headspace-personal.json').includes('From the cafe')); assert.equal(await p.evaluate(() => unsaved()), false); assert.deepEqual(Object.keys((await left()).local), ['ledger.x']); await settle(phone); assert.ok((await titles(phone)).includes('From the cafe')); ok('a change goes straight to OneDrive; Claude and export are off');
  await c.setOffline(true); await note(p, 'Offline one'); await p.waitForFunction(() => /not saved/.test(document.getElementById('status').textContent)); assert.equal(await p.evaluate(() => unsaved()), true); await c.setOffline(false); await p.waitForFunction(() => !unsaved()); assert.ok(file('DAD', 'headspace-personal.json').includes('Offline one'));
  await p.reload(); await p.locator('#signin').waitFor(); for (const x of ['#sheet', '#carpet']) assert.equal(await p.locator(x).isVisible(), false); assert.equal(await p.locator('#guestbar').isVisible(), true); await shot('g5'); await p.click('#signin'); await p.locator('#list .card', { hasText: 'Dinner' }).waitFor(); await settle(p); ok('offline it says that the change is not saved; a reload asks for the sign-in again');
  await note(p, 'Last words'); await p.click('#guestOut'); await p.waitForFunction(() => document.getElementById('borrowed') && !document.getElementById('borrowed').hidden); assert.ok(file('DAD', 'headspace-personal.json').includes('Last words')); assert.equal(went.filter((u) => /logout$/.test(u.pathname)).length, 1);
  let l = await left(); assert.deepEqual(l.session, []); assert.ok(!JSON.stringify(l.local).includes('DAD') && !JSON.stringify(l.local).includes('Dinner') && l.local['ledger.x'] === 'keep' && !l.local['headspace.data.v1'] && !l.local['headspace.onedrive.v1']); assert.equal(await p.locator('#guestbar').isVisible(), false);
  await p.goBack().catch(() => {}); await p.waitForTimeout(300); assert.ok(!(await p.innerText('body')).includes('Dinner')); assert.ok(!p.dialogs.some((d) => /^confirm/.test(d)), p.dialogs.join()); ok('Sign out saves the last change, signs out of Microsoft too, and Back shows nothing');
  // Someone else's notes on the computer are neither shown nor removed.
  await p.goto(base); await p.evaluate(() => { const i = make('Not yours', '', false); localStorage.setItem('headspace.data.v1', JSON.stringify({ [i.id]: i })); }); await p.reload(); await p.locator('#list .card', { hasText: 'Not yours' }).waitFor();
  await p.click('#borrowed'); await p.locator('#linkmenu button', { hasText: 'Continue' }).click(); await p.locator('#list .card', { hasText: 'Dinner' }).waitFor(); await settle(p); assert.ok(!(await titles(p)).includes('Not yours')); assert.ok(!file('DAD', 'headspace-personal.json').includes('Not yours'));
  await p.click('#guestOut'); await p.locator('#list .card', { hasText: 'Not yours' }).waitFor(); assert.ok(!(await titles(p)).includes('Dinner')); ok('notes that were on the computer before are neither shown, sent nor removed');
  }
  if (PART === 'memories') {
  const tab = (p) => p.locator('#open-memories'), get = (p, t) => p.evaluate((t) => Object.values(items).find((i) => i.title === t), t), mem = (p) => p.locator('#memories'), inMem = (p, t) => mem(p).locator('.card[data-id]', { hasText: t }), list = (p) => p.$$eval('#list>.card[data-id] .head b', (b) => b.map((x) => x.textContent));
  const shot = async (n) => { if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }); };
  const swipe = async (loc, by, pic) => { await loc.scrollIntoViewIfNeeded(); const r = await loc.locator('.head').boundingBox(), x = by > 0 ? 90 : 300, y = r.y + 12, m = phone.mouse; await m.move(x, y); await m.down(); for (let i = 1; i <= 8; i++) await m.move(x + by * i / 8, y); if (pic) await shot(pic); await m.up(); await phone.waitForTimeout(100); };
  // ---- The strip at the bottom ----
  const strip = () => phone.evaluate(async () => { await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 260))); const c = document.getElementById('carpet'), t = document.getElementById('saved').getBoundingClientRect(), y = document.getElementById('sheet').getBoundingClientRect().top; return [c.classList.contains('bare'), getComputedStyle(c).backgroundColor === 'rgba(0, 0, 0, 0)', Math.round(((t.bottom - y - 25) % 32 + 32) % 32) % 32, c.offsetHeight]; });
  await settle(phone); await phone.evaluate(() => { for (const i of Object.values(items)) { i.collapsed = true; save(i); } }); await settle(phone); assert.deepEqual(await strip(), [true, true, 0, 68]); await shot('b1');
  await phone.evaluate(() => { const i = make('Long one', Array.from({ length: 25 }, (_, n) => 'row ' + n).join('\n'), false); save(i); }); let b = await strip(); assert.deepEqual(b.slice(0, 2), [false, false]); await shot('b2');
  await phone.evaluate(() => scrollTo(0, 1e6)); assert.deepEqual((await strip()).slice(0, 3), [true, true, 0]); assert.ok(await phone.evaluate(() => document.getElementById('sheet').getBoundingClientRect().bottom >= innerHeight)); await shot('b3'); await phone.evaluate(() => scrollTo(0, 0)); assert.equal((await strip())[0], false);
  await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Long one'); i.collapsed = true; save(i); }); assert.equal((await strip())[0], true); await phone.locator('#carpet').dblclick(); assert.match(await phone.locator('#under').innerText(), /Backspace/); await phone.evaluate(() => { document.getElementById('under').remove(); remove(Object.values(items).find((i) => i.title === 'Long one').id); for (const i of Object.values(items)) { i.collapsed = false; save(i); } }); ok('the bottom looks like empty paper, and white when a note goes on behind it; two taps open Backspace');
  await note(phone, 'Vet about Florian', 'Give the pills with food\nwalk 20 min'); await note(phone, 'Later'); await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Vet about Florian'); i.at = Date.now() + 36e5; i.steps[1].end = Date.now() + 9e5; save(i); });
  const vet = card(phone, 'Vet about Florian'); await swipe(vet, 60); assert.ok((await list(phone)).includes('Vet about Florian')); await swipe(vet, 200, 'm1'); assert.ok(!(await list(phone)).includes('Vet about Florian')); assert.match(await phone.locator('#undobar').innerText(), /Moved to Memories\. Its alarm is off/);
  let v = await get(phone, 'Vet about Florian'); assert.ok(v.kept > 0 && !v.at && !v.steps[1].end); await phone.locator('#undobar button').click(); v = await get(phone, 'Vet about Florian'); assert.ok(!v.kept && v.at > Date.now() && v.steps[1].end > Date.now()); ok('swipe right moves a note to Memories, with its alarm off; Undo puts all of it back; a short swipe does nothing');
  await swipe(vet, 200); await note(phone, 'Wifi at the cabin', 'granskog 12'); await inEdit(phone, 'Wifi at the cabin', 'Move to Memories'); assert.equal(await tab(phone).innerText(), '▶\ufe0e Memories (2)'); assert.equal(await inMem(phone, 'Vet').count(), 0);
  await tab(phone).click(); assert.deepEqual(await mem(phone).locator('.card[data-id] .head b').allInnerTexts(), ['Wifi at the cabin', 'Vet about Florian']); await phone.fill('#memSearch', 'PILLS food'); assert.equal(await inMem(phone, 'Wifi').isVisible(), false); assert.equal(await inMem(phone, 'Vet').isVisible(), true); await shot('m2');
  await phone.fill('#memSearch', 'zebra'); assert.match(await mem(phone).innerText(), /Nothing found/); await phone.fill('#memSearch', ''); await phone.locator('#memSearch').blur(); await inMem(phone, 'Vet').locator('button.fold').click(); assert.equal(await inMem(phone, 'Vet').locator('button', { hasText: 'Start' }).count(), 0); await phone.evaluate(() => { document.getElementById('undobar')?.remove(); document.getElementById('memories').scrollIntoView(); }); await shot('m3');
  const off = () => phone.evaluate(() => [...document.querySelectorAll('#shelf,#memories>.card,#memories .card[data-id]>*:not(button)')].filter((e) => e.offsetHeight % 32 > 1 && e.offsetHeight % 32 < 31).map((e) => e.className + e.offsetHeight)); assert.deepEqual(await off(), []); ok('a folded section with a search in titles, steps and notes');
  // Backspace stays out of it, also for a shared note that someone else keeps.
  await inMem(phone, 'Vet').locator('.row input').fill('Paid 400'); await inMem(phone, 'Vet').locator('button[aria-label="Add note"]').click(); assert.equal((await get(phone, 'Vet about Florian')).log.at(-1).text, 'Paid 400');
  await phone.evaluate(() => { const i = Object.values(items).find((i) => i.title === 'Wifi at the cabin'); i.hidden = true; save(i); }); assert.match(await tab(phone).innerText(), /\(1\)/); assert.ok(!(await phone.locator('#sheet').innerText()).includes('Wifi')); ok('notes in Backspace are not in Memories and not in its number');
  await settle(phone); await settle(pad); assert.ok((await get(pad, 'Vet about Florian')).kept); assert.equal(JSON.parse(file('DAD', 'headspace-personal.json')).schema, 5); await inEdit(phone, 'Dinner', 'Move to Memories'); await settle(phone); await settle(kid); assert.ok(!(await list(kid)).includes('Dinner')); await tab(kid).click(); assert.equal(await inMem(kid, 'Dinner').count(), 1); ok('the same on other devices, and a shared note is moved for the whole family');
  await swipe(inMem(phone, 'Vet'), 200); assert.ok((await list(phone)).includes('Vet about Florian')); await swipe(vet, 200); await swipe(inMem(phone, 'Vet'), -200, 'm4'); v = await get(phone, 'Vet about Florian'); assert.ok(v.archived && !v.kept); await phone.locator('#undobar button').click(); v = await get(phone, 'Vet about Florian'); assert.ok(v.kept && !v.archived);
  await swipe(inMem(phone, 'Vet'), -200); const place = await phone.evaluate(() => { const [a, m, s] = ['open-archive', 'open-memories', 'shelf'].map((i) => document.getElementById(i).getBoundingClientRect()); return [a.top === m.top, a.left - s.left, s.right - m.right]; }); assert.ok(place[0] && place[1] === 18 && place[2] === 18, String(place)); await phone.click('#open-archive'); assert.equal(await mem(phone).count(), 0); assert.equal(await tab(phone).getAttribute('aria-expanded'), 'false'); assert.ok(!(await phone.content()).includes('🧠 ')); await phone.evaluate(() => { document.getElementById('undobar')?.remove(); document.getElementById('shelf').scrollIntoView(); }); await shot('m5'); await phone.locator('#archive .step', { hasText: 'Vet' }).locator('button', { hasText: 'Memories' }).click(); v = await get(phone, 'Vet about Florian'); assert.ok(v.kept && !v.archived); assert.equal(await phone.locator('#open-archive').count(), 0); await tab(phone).click(); assert.equal(await mem(phone).locator('button', { hasText: 'Delete' }).count(), 0);
  await inMem(phone, 'Vet').locator('button.fold').click(); await inMem(phone, 'Vet').locator('button.edit').click(); await phone.locator('.editing button', { hasText: 'Move to the list' }).click(); assert.ok((await list(phone)).includes('Vet about Florian')); ok('back to the list, to the archive, and from the archive to Memories');
  }
  if (PART === 'photos') {
  const pics = () => [...nodes.values()].filter((x) => /^photo-/.test(x.name)).map((x) => x.drive + '/' + nodes.get(x.parent).name).sort(), P = (p, t) => p.evaluate((t) => (Object.values(items).find((i) => i.title === t) || {}).photos?.length || 0, t);
  const make = (w, h, color) => phone.evaluate(async ([w, h, color]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fdfcf7'; x.fillRect(0, 0, w, h); for (let i = 0; i < 60000; i++) { x.fillStyle = 'hsl(' + Math.random() * 360 + ',30%,70%)'; x.fillRect(Math.random() * w, Math.random() * h, 9, 9); }
    x.fillStyle = color; x.font = 'bold ' + h / 9 + 'px sans-serif'; for (let i = 1; i < 8; i++) x.fillText('Kvitto ' + i * 111 + ' kr', w / 12, i * h / 8); const u = c.toDataURL('image/jpeg', .95); return u.split(',')[1]; }, [w, h, color]).then((b) => Buffer.from(b, 'base64'));
  const a = { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await make(3000, 4000, '#223') }, b = { name: 'b.jpg', mimeType: 'image/jpeg', buffer: await make(800, 600, '#722') };
  const clip = async (p, title, files) => { const [ch] = await Promise.all([p.waitForEvent('filechooser'), card(p, title).locator('button[aria-label="Add a photo"]').click()]); const n = await P(p, title); await ch.setFiles(files); await p.waitForFunction(([t, n]) => (Object.values(items).find((i) => i.title === t).photos || []).length > n, [title, n]); };
  const box = () => phone.locator('#viewer'), painted = (p, title, n) => p.waitForFunction(([t, n]) => [...document.querySelectorAll('#list>.card')].some((c) => c.querySelector('.head b').textContent === t && c.querySelectorAll('.thumb img').length === n), [title, n]);
  await note(phone, 'Receipt', 'x'); await clip(phone, 'Receipt', [a, b]); await painted(phone, 'Receipt', 2); await settle(phone);
  assert.deepEqual(pics(), ['DAD/Headspace Personal', 'DAD/Headspace Personal']); const sizes = [...nodes.values()].filter((x) => /^photo-/.test(x.name)).map((x) => x.body.length); assert.ok(a.buffer.length > 1.5e6 && Math.max(...sizes) <= 1.1e6 && sizes.every((s) => s > 5000), 'sizes ' + sizes);
  const doc = JSON.parse(file('DAD', 'headspace-personal.json')); assert.equal(doc.schema, 3); assert.ok(JSON.stringify(doc).length < 6000); assert.ok(!localStorageHas(await phone.evaluate(() => JSON.stringify(localStorage)))); ok('photos are made smaller and saved as files of their own, not in the notes');
  await settle(pad); await painted(pad, 'Receipt', 2); ok('the photos show on the other device');
  if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/p1.png' });
  const rows = await phone.evaluate(() => [...document.querySelectorAll('#list>.card,#list>.card>*:not(button)')].filter((e) => e.offsetHeight % 32).map((e) => e.className)); assert.deepEqual(rows, []);
  await card(phone, 'Receipt').locator('.thumb').first().click(); await box().locator('img').waitFor(); assert.match(await box().innerText(), /1 of 2/); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/p2.png' });
  const wide = () => box().locator('img').evaluate((i) => Math.round(i.getBoundingClientRect().width / i.offsetWidth * 10) / 10); assert.equal(await wide(), 1); await box().locator('.stage').dblclick({ position: { x: 100, y: 300 } }); assert.equal(await wide(), 2.5);
  const cdp = await phone.context().newCDPSession(phone), touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await box().locator('.stage').dblclick({ position: { x: 100, y: 300 } }); assert.equal(await wide(), 1); await touch('touchStart', [150, 300], [200, 300]); await touch('touchMove', [125, 300], [225, 300]); await touch('touchMove', [100, 300], [250, 300]); await touch('touchEnd'); assert.equal(await wide(), 3); ok('full screen, double tap and pinch zoom');
  await box().locator('button[aria-label="Next photo"]').click(); await box().locator('img[alt="Photo 2"]').waitFor(); assert.equal(await wide(), 1); const [dl] = await Promise.all([phone.waitForEvent('download', { timeout: 1500 }).catch(() => null), phone.evaluate(() => { navigator.canShare = undefined; }).then(() => box().locator('button', { hasText: 'Share' }).click())]); assert.match(dl.suggestedFilename(), /^photo-.*\.jpg$/);
  await box().locator('button', { hasText: 'Remove' }).click(); await box().locator('img[alt="Photo 1"]').waitFor(); await box().locator('button', { hasText: 'Done' }).click(); assert.equal(await box().count(), 0); assert.equal(await P(phone, 'Receipt'), 1);
  await settle(phone); await settle(phone); assert.equal(pics().length, 1); await settle(pad); assert.equal(await P(pad, 'Receipt'), 1); ok('share or save a photo; remove one, also in OneDrive and on the other device');

  await inEdit(pad, 'Receipt', 'Share with the family'); await settle(pad); await settle(pad); assert.deepEqual(pics(), ['DAD/Headspace']); assert.equal(JSON.parse(file('DAD', 'headspace-family.json')).schema, 3); await settle(kid); await painted(kid, 'Receipt', 1);
  await clip(kid, 'Receipt', b); await settle(kid); assert.deepEqual(pics(), ['DAD/Headspace', 'DAD/Headspace']); await settle(phone); await painted(phone, 'Receipt', 2); ok('a shared note takes its photos to the family folder; the other person sees them and can add more');
  await settle(pad); await inEdit(pad, 'Receipt', 'Make private'); await settle(pad); await settle(pad); assert.deepEqual(pics(), ['DAD/Headspace Personal', 'DAD/Headspace Personal']); await settle(phone); await settle(kid); assert.equal(await P(kid, 'Receipt'), 0); assert.equal(await P(phone, 'Receipt'), 2); ok('made private: the photos leave the family folder');
  await phone.evaluate(() => { const it = Object.values(items).find((i) => i.title === 'Receipt'); it.collapsed = true; save(it); }); assert.match(await card(phone, 'Receipt').innerText(), /📎 2/);
  if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/p3.png' });
  await phone.evaluate(() => remove(Object.values(items).find((i) => i.title === 'Receipt').id)); await settle(phone); await settle(phone); assert.deepEqual(pics(), []); assert.deepEqual(await phone.evaluate(() => jobs), { put: [], del: [] }); ok('deleting the note removes its photos; nothing is left to do');

  // Without internet: kept on the device, uploaded later. The rest of the notes still sync when a photo cannot be uploaded.
  await note(phone, 'Offline', 'x'); await settle(phone); full507 = true; await clip(phone, 'Offline', b); await settle(phone); assert.match(await phone.textContent('#status'), /not uploaded yet.*full/); assert.ok(file('DAD', 'headspace-personal.json').includes('Offline')); full507 = false;
  await phone.reload(); await phone.waitForFunction(() => od !== null); await settle(phone); await settle(phone); assert.equal(pics().length, 1); assert.equal(await phone.textContent('#status'), ''); ok('a photo that could not be uploaded waits on the device, and is uploaded later');

  await phone.evaluate(() => { document.getElementById('add').open = true; }); await phone.waitForFunction(() => claudeKey()); const choose = async (label) => { const [ch] = await Promise.all([phone.waitForEvent('filechooser'), phone.click('#photo')]); await ch.setFiles([a, b]); if (process.env.SHOTS) await phone.screenshot({ path: process.env.SHOTS + '/p4.png' }); await phone.locator('#linkmenu button', { hasText: label }).click(); };
  await phone.fill('#dump', 'Warranty\nkeep 3 years'); await choose('Keep the photos'); await phone.waitForFunction(() => Object.values(items).some((i) => i.title === 'Warranty')); assert.equal(await P(phone, 'Warranty'), 2); assert.equal(asked.length, 0); assert.equal(await phone.evaluate(() => document.getElementById('add').open), false); ok('Keep the photos: a new note, nothing is sent to Claude');
  await phone.evaluate(() => { document.getElementById('add').open = true; }); answer = () => ({ items: [{ title: 'Bill from the power company', steps: ['Pay 450 kr by 15 January'], note: '', date: null, time: null }, { title: 'Second', steps: [], note: '', date: null, time: null }] }); await choose('Keep, and let'); await phone.waitForFunction(() => Object.values(items).some((i) => i.title === 'Second'));
  assert.equal(await P(phone, 'Bill from the power company'), 2); assert.equal(await P(phone, 'Second'), 0); assert.equal(asked[0].body.messages[0].content.filter((c) => c.type === 'image').length, 2); assert.ok(JSON.stringify(asked[0].body.messages).includes('photo is kept'));
  await phone.evaluate(() => { document.getElementById('add').open = true; }); answer = () => ({ status: 401, error: { type: 'authentication_error', message: 'no' } }); await choose('Keep, and let'); await phone.waitForFunction(() => /not accepted.*saved as a note/.test(document.getElementById('msg').textContent)); ok('Keep and sort: the photos go with the first note, and are kept if Claude cannot sort');
  await settle(phone); await settle(phone); assert.equal(pics().length, 7); await phone.evaluate(() => remove(Object.values(items).find((i) => i.title === 'Second').id));
  }
  if (PART === 'sharing') {

  await phone.reload(); await settle(phone); assert.ok((await titles(phone)).includes('Dinner'));
  await kid.click('#gear'); await kid.click('#famLeave'); await kid.waitForFunction(() => !famOn()); await settle(kid); await settle(kid2); await settle(kid2); await settle(phone);
  for (const p of [kid, kid2]) assert.deepEqual(await titles(p), ['Diary', 'Private while broken']);
  assert.ok((await titles(phone)).includes('Dinner')); assert.ok(file('DAD', 'headspace-family.json').includes('Dinner')); ok('leave: shared notes go from all of that person\'s devices, and stay for the others');
  }
  assert.deepEqual(errors, []); console.log('all passed');
} finally { await browser.close(); server.close(); }
