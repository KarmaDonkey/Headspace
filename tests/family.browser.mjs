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
  const codes = await Promise.all(['alarms', 'sharing', 'claude', 'list'].map((part) => new Promise((done) => {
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
const invited = new Set(), granted = new Set(); let broken = false;
const may = (u, x) => { for (let y = x; y; y = nodes.get(y.parent)) if (y.drive === u || granted.has(u + y.id)) return true; return false; };
const show = (x) => ({ id: x.id, name: x.name, eTag: x.etag, webUrl: 'https://onedrive.live.com/' + x.id, parentReference: { driveId: x.drive }, createdBy: { user: { displayName: x.drive === 'DAD' ? 'Dad' : 'Kid' } }, ...(x.folder && { folder: {} }) });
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
      if (at ? headers['if-match'] !== at.etag : headers['if-none-match'] !== '*') return [412, {}];
      at = at || add(f.drive, f.id, m[3], false); at.body = body; at.etag = 'e' + ++tick; return [200, show(at)];
    }
    if (!at) return [404, {}];
  } else throw new Error('unknown call ' + method + ' ' + path);
  if (rest === '/children' && method === 'POST') { const b = JSON.parse(body); if (child(at, b.name)) return [409, {}]; return [201, show(add(u, at.id, b.name, true))]; }
  if (rest === '/invite') { const b = JSON.parse(body); assert.equal(b.requireSignIn, true); for (const r of b.recipients) invited.add(r.email + at.id); return [200, { value: [{ id: 'p' }] }]; }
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
    const [status, b] = graph(user, q.method(), decodeURIComponent(q.url().slice('https://graph.microsoft.com/v1.0'.length)), q.headers(), q.postData());
    return r.fulfill({ status, headers: cors, contentType: 'application/json', body: typeof b === 'string' ? b : JSON.stringify(b) });
  });
  await c.route('https://api.anthropic.com/**', (r) => {
    const q = r.request(), h = q.headers(), wide = { ...cors, 'access-control-allow-headers': h['access-control-request-headers'] || '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: wide });
    asked.push({ user, key: (h.authorization || '').replace('Bearer ', '') || h['x-api-key'], body: q.postDataJSON() }); const a = answer(asked.length);
    return r.fulfill({ status: a.status || 200, headers: wide, json: a.error ? { type: 'error', error: a.error } : { id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: a.stop || 'end_turn', content: a.items ? [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: JSON.stringify({ items: a.items }) }] : [], usage: { input_tokens: 1, output_tokens: 1 } } });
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
  if (process.env.SHOTS) { await phone.evaluate(() => { document.getElementById('add').open = false; document.querySelector('#list>details').open = true; document.body.classList.add('dark'); }); await phone.screenshot({ path: process.env.SHOTS + '/v17dark.png' }); await phone.evaluate(() => document.body.classList.remove('dark')); await phone.click('#gear'); await phone.screenshot({ path: process.env.SHOTS + '/v17set.png' }); await phone.click('#settingsDone'); }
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
  await phone.setInputFiles('#file', { name: 'a.png', mimeType: 'image/png', buffer: await kid.screenshot() }); await phone.waitForFunction(() => Object.values(items).some((i) => i.title === 'From the photo'));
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
  if (PART === 'sharing') {

  await phone.reload(); await settle(phone); assert.ok((await titles(phone)).includes('Dinner'));
  await kid.click('#gear'); await kid.click('#famLeave'); await kid.waitForFunction(() => !famOn()); await settle(kid); await settle(kid2); await settle(kid2); await settle(phone);
  for (const p of [kid, kid2]) assert.deepEqual(await titles(p), ['Diary', 'Private while broken']);
  assert.ok((await titles(phone)).includes('Dinner')); assert.ok(file('DAD', 'headspace-family.json').includes('Dinner')); ok('leave: shared notes go from all of that person\'s devices, and stay for the others');
  }
  assert.deepEqual(errors, []); console.log('all passed');
} finally { await browser.close(); server.close(); }
