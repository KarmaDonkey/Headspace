/*
  OneDrive for Headspace, from Abroad's module. Sign-in with a personal
  Microsoft account (OAuth 2.0 with PKCE, no server and no secret) and
  Microsoft Graph. The Client ID is a public identifier, not a secret.

  Unlike Abroad: a file that cannot be read is an error and is never written
  over, a new file is only created if none exists, and sharedWithMe is not
  used (Microsoft has retired it).
*/
const AUTHORITY = 'https://login.microsoftonline.com/consumers';
// .All is for the shared family folder (v1.4), so that people approve only once.
const SCOPES = 'Files.ReadWrite.All offline_access User.Read';
const GRAPH = 'https://graph.microsoft.com/v1.0';

export function createOneDrive({ clientId, storeKey, sessionPrefix, redirectUri, store = localStorage }) {
  const read = () => { try { return JSON.parse(store.getItem(storeKey)) || {}; } catch (e) { return {}; } };
  const cfg = Object.assign({ refreshToken: null, account: '', accountId: null, folder: null, expired: false, silentAt: 0 }, read());
  const save = () => { try { store.setItem(storeKey, JSON.stringify(cfg)); } catch (e) { /* kept in memory */ } };
  let access = null, expiry = 0, renewing = null;

  const fail = (code, more) => Object.assign(new Error(code), { code }, more);
  const timed = (url, o) => fetch(url, Object.assign({ signal: AbortSignal.timeout(30000) }, o)).catch(() => { throw fail('network'); });
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = (n) => b64(crypto.getRandomValues(new Uint8Array(n)));

  // pick: always ask which account, and suggest none. For a borrowed computer, where someone else may be signed in.
  async function startLogin(silent, pick) {
    if (silent) { cfg.silentAt = Date.now(); save(); }
    const verifier = random(48), state = random(18);
    const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem(sessionPrefix + 'pkce', JSON.stringify({ verifier, state, silent: !!silent }));
    const p = new URLSearchParams({
      client_id: clientId, response_type: 'code', redirect_uri: redirectUri, response_mode: 'query',
      scope: SCOPES, code_challenge: challenge, code_challenge_method: 'S256', state
    });
    if (pick) p.set('prompt', 'select_account');
    else if (cfg.account.includes('@')) p.set('login_hint', cfg.account);
    if (silent) p.set('prompt', 'none');
    location.assign(AUTHORITY + '/oauth2/v2.0/authorize?' + p);
  }

  async function askToken(params) {
    const res = await timed(AUTHORITY + '/oauth2/v2.0/token', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(Object.assign({ client_id: clientId, scope: SCOPES }, params)).toString()
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.access_token) throw fail(json.error || 'token_error', { description: json.error_description });
    access = json.access_token;
    expiry = Date.now() + (json.expires_in || 0) * 1000 - 60000;
    if (json.refresh_token) cfg.refreshToken = json.refresh_token;
    cfg.expired = false;
    save();
  }

  // null: nothing to handle. Otherwise { ok } or { error }.
  async function handleRedirect() {
    const url = new URL(location.href), q = url.searchParams;
    const code = q.get('code'), error = q.get('error'), state = q.get('state'), description = q.get('error_description');
    if (!code && !error) return null;
    for (const k of ['code', 'state', 'session_state', 'error', 'error_description', 'error_uri']) q.delete(k);
    history.replaceState({}, '', url.pathname + url.search + url.hash);
    let mine = null;
    try { mine = JSON.parse(sessionStorage.getItem(sessionPrefix + 'pkce')); sessionStorage.removeItem(sessionPrefix + 'pkce'); } catch (e) { /* none */ }
    if (!mine || mine.state !== state) return { error: 'state_mismatch' };
    if (error) {
      if (mine.silent) { cfg.expired = true; save(); return { error, silent: true }; }
      return { error, description };
    }
    try {
      await askToken({ code, redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: mine.verifier });
      // It may be another account than last time: look up who it is and where its folder is.
      cfg.lastAccountId = cfg.accountId || cfg.lastAccountId || null;
      cfg.accountId = null; cfg.folder = null; save();
      return { ok: true };
    } catch (e) { return { error: e.code, description: e.description }; }
  }

  async function token() {
    if (access && Date.now() < expiry) return access;
    if (!cfg.refreshToken) throw fail('signed_out');
    renewing = renewing || askToken({ refresh_token: cfg.refreshToken, grant_type: 'refresh_token' }).finally(() => { renewing = null; });
    try { await renewing; return access; } catch (e) {
      if (e.code === 'invalid_grant' || e.code === 'interaction_required') {
        cfg.refreshToken = null; access = null; cfg.expired = true; save();
        throw fail('signed_out');
      }
      throw e;
    }
  }

  // Microsoft ends a web app's sign-in after 24 hours. Renew it without
  // questions, at start only and at most once per 10 minutes.
  function renewQuietly() {
    if (cfg.refreshToken || !cfg.expired || navigator.onLine === false || Date.now() - cfg.silentAt < 600000) return false;
    startLogin(true).catch(() => {});
    return true;
  }

  async function graph(path, o = {}, allow = []) {
    const res = await timed(path.startsWith('https://') ? path : GRAPH + path,
      Object.assign({ cache: 'no-store' }, o, { headers: Object.assign({}, o.headers, { Authorization: 'Bearer ' + await token() }) }));
    if (!res.ok && !allow.includes(res.status)) {
      if (res.status === 401) access = null;
      throw fail('graph_' + res.status, { status: res.status });
    }
    return res;
  }

  async function whoAmI() {
    const me = await (await graph('/me')).json();
    if (!me.id) throw fail('bad_reply');
    cfg.account = me.mail || me.userPrincipalName || ''; cfg.accountId = me.id; cfg.name = me.displayName || cfg.account.split('@')[0]; save();
  }

  const enc = (p) => p.split('/').map(encodeURIComponent).join('/');
  const at = (f, name) => '/drives/' + f.driveId + '/items/' + f.id + (name ? ':/' + enc(name) + ':' : '');
  const toRef = (j) => ({ driveId: j.parentReference.driveId, id: j.id });

  async function find(path) {
    const res = await graph('/me/drive/root:/' + enc(path), {}, [404]);
    return res.status === 404 ? null : toRef(await res.json());
  }
  // Finds or creates a folder in the signed-in person's own OneDrive.
  async function ownFolder(path) {
    const parts = path.split('/');
    for (let i = 1; i <= parts.length; i++) {
      const here = parts.slice(0, i).join('/');
      if (await find(here)) continue;
      const parent = i === 1 ? '/me/drive/root' : '/me/drive/root:/' + enc(parts.slice(0, i - 1).join('/')) + ':';
      await graph(parent + '/children', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: parts[i - 1], folder: {}, '@microsoft.graph.conflictBehavior': 'fail' })
      }, [409]);
    }
    const ref = await find(path);
    if (!ref) throw fail('no_folder');
    return ref;
  }

  // { missing }, { same } when nothing changed since known, or { data, etag }.
  async function readJson(folder, name, known) {
    const meta = await graph(at(folder, name), {}, [404]);
    if (meta.status === 404) return { missing: true };
    const m = await meta.json();
    if (!m.eTag) throw fail('bad_reply');
    if (known && m.eTag === known) return { same: true };
    const url = m['@microsoft.graph.downloadUrl'];
    const res = url ? await timed(url, { cache: 'no-store' }) : await graph(at(folder, name) + '/content');
    if (!res.ok) throw fail('graph_' + res.status, { status: res.status });
    let data;
    try { data = JSON.parse(await res.text()); } catch (e) { throw fail('bad_file'); }
    return { data, etag: m.eTag };
  }
  // { conflict } when someone else has saved since etag, or created the file.
  async function writeJson(folder, name, data, etag) {
    const res = await graph(at(folder, name) + '/content', {
      method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, etag ? { 'If-Match': etag } : { 'If-None-Match': '*' }),
      body: JSON.stringify(data)
    }, [409, 412]);
    if (!res.ok) return { conflict: true };
    return { etag: (await res.json().catch(() => ({}))).eTag || null };
  }

  // ---- Photos: one file each, never changed after it is written ----
  const slow = () => ({ signal: AbortSignal.timeout(120000) });
  // The file, or null when it is not there.
  async function readFile(folder, name) {
    const meta = await graph(at(folder, name), {}, [404]);
    if (meta.status === 404) return null;
    const url = (await meta.json())['@microsoft.graph.downloadUrl'];
    const res = url ? await timed(url, Object.assign({ cache: 'no-store' }, slow())) : await graph(at(folder, name) + '/content', slow());
    if (!res.ok) throw fail('graph_' + res.status, { status: res.status });
    return res.arrayBuffer().catch(() => { throw fail('network'); });
  }
  const hasFile = async (folder, name) => (await graph(at(folder, name), {}, [404])).ok;
  // A file that is already there is the same photo.
  const writeFile = (folder, name, data, type) => graph(at(folder, name) + '/content', Object.assign(slow(), {
    method: 'PUT', headers: { 'Content-Type': type, 'If-None-Match': '*' }, body: data
  }), [409, 412]);
  const removeFile = (folder, name) => graph(at(folder, name), { method: 'DELETE' }, [403, 404]);

  // An ordinary web address for the file, which works for about an hour without signing in.
  const fileLink = async (folder, name) => {
    const url = (await (await graph(at(folder, name))).json())['@microsoft.graph.downloadUrl'];
    if (!/^https:\/\//.test(url || '')) throw fail('bad_answer');
    return url;
  };

  // What all family apps share, in the app registration's own folder in the person's OneDrive.
  // Abroad writes the Claude key there. Headspace only reads. '' when there is no key.
  async function claudeKey() {
    const res = await graph('/me/drive/special/approot:/familjeappar.json:/content', {}, [404]);
    if (res.status === 404) return '';
    const f = await res.json().catch(() => { throw fail('bad_reply'); });
    return (f && f.claude && typeof f.claude.apiKey === 'string' && f.claude.apiKey.trim()) || '';
  }

  // ---- The family folder ----
  // Only the invited Microsoft account gets in: the link itself opens nothing.
  // Returns an address the invited person can open the folder with, if there is one.
  async function invite(folder, email) {
    const res = await graph(at(folder) + '/invite', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipients: [{ email }], roles: ['write'], requireSignIn: true, sendInvitation: true, message: 'Headspace: notes shared with the family.' })
    });
    const list = (await res.json().catch(() => ({}))).value || [];
    if (list.some((p) => p && p.error)) throw fail('not_invited');
    const link = list.map((p) => p && p.link && p.link.webUrl).find(Boolean);
    if (link) return link;
    try { return (await (await graph(at(folder))).json()).webUrl || ''; } catch (e) { return ''; }
  }
  // Finds the folder an invitation points at: { driveId, id, owner }.
  async function openInvite(inv) {
    let res = await graph(at(inv), {}, [400, 403, 404]);
    if (!res.ok && inv.url) {
      const share = 'u!' + b64(new TextEncoder().encode(inv.url));
      res = await graph('/shares/' + share + '/driveItem', { headers: { Prefer: 'redeemSharingLink' } }, [400, 403, 404]);
    }
    if (!res.ok) throw fail('no_access', { status: res.status });
    let j = await res.json();
    const from = [j.shared && j.shared.owner, j.createdBy].map((x) => x && x.user && x.user.displayName).find(Boolean) || '';
    j = j.remoteItem || j;
    if (!j.folder || !j.id || !j.parentReference || !j.parentReference.driveId) throw fail('bad_invite');
    return Object.assign(toRef(j), { owner: from });
  }

  function signOut() {
    access = null;
    cfg.lastAccountId = cfg.accountId || cfg.lastAccountId || null;
    Object.assign(cfg, { refreshToken: null, account: '', accountId: null, name: null, folder: null, expired: false });
    save();
  }

  // Microsoft's own page, which signs the browser out and then opens the app again.
  const signOutUrl = () => AUTHORITY + '/oauth2/v2.0/logout?' + new URLSearchParams({ post_logout_redirect_uri: redirectUri });

  return { cfg, save, signOutUrl, signedIn: () => !!cfg.refreshToken, startLogin, handleRedirect, token, renewQuietly, whoAmI, ownFolder, readJson, writeJson, readFile, hasFile, writeFile, removeFile, fileLink, claudeKey, invite, openInvite, signOut };
}

export function errorText(e) {
  const t = [e && (e.code || e.error || e.message), e && e.description].join(' ');
  if (/AADSTS50011|redirect_uri/i.test(t)) return 'Microsoft does not recognise this address. Check that https://karmadonkey.github.io/Headspace/ is added in Azure.';
  if (/access_denied|AADSTS65004/i.test(t)) return 'The sign-in was cancelled. Try again and choose Accept.';
  if (/state_mismatch/.test(t)) return 'The sign-in was interrupted. Try again.';
  if (/bad_file/.test(t)) return 'The Headspace file in OneDrive cannot be read. It has been left alone, and your notes are saved on this device.';
  if (/newer_file/.test(t)) return 'The file in OneDrive is from a newer Headspace. Close and reopen the app to update it.';
  if (/bad_invite/.test(t)) return 'This is not a complete Headspace invitation. Ask for a new one.';
  if (/not_ready/.test(t)) return 'The family folder is empty. Ask the person who invited you to open Headspace once, then try again.';
  if (/no_access/.test(t)) return 'This Microsoft account cannot open the family folder. Check that the invitation was sent to the account you are signed in with, and open the e-mail from OneDrive once.';
  if (/not_invited/.test(t)) return 'OneDrive could not invite that address. Check it and try again.';
  if (/graph_507/.test(t)) return 'Your OneDrive is full.';
  if (/network/.test(t)) return 'No contact with OneDrive. Your notes are saved on this device.';
  return 'Could not reach OneDrive (' + String((e && (e.code || e.error)) || 'unknown').slice(0, 60) + '). Your notes are saved on this device.';
}
