/* Signarama Belle Meade — Site Survey app
   Runs fully offline. Data is kept on the device in IndexedDB. */
(function () {
  'use strict';

  const BRAND = { red: '#AF1E2D', gray: '#939496', ink: '#1D1D1F' };
  const COMPANY_LINE = 'Signarama Belle Meade  •  95 White Bridge Pk., Suite 104, Nashville, TN 37205  •  (615) 891-1012  •  Signarama-BelleMeade.com';
  const MARK_COLORS = ['#E3001B', '#FFD400', '#FFFFFF', '#00A3FF', '#111111'];
  const MAX_PHOTO = 2400;           // longest side stored, px
  const HANDLE_R = 26;              // touch radius for line handles, css px
  const Bridge = window.AndroidBridge || null;

  // ---------- tiny helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  function fmtDate(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  // Ignore repeat taps while an async action is still running (prevents double saves)
  function once(fn) {
    let running = false;
    return async function (...args) {
      if (running) return;
      running = true;
      try { return await fn.apply(this, args); } finally { running = false; }
    };
  }
  let toastTimer;
  function toast(msg, ms = 2600) {
    const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
  }
  function busy(msg) {
    const d = document.createElement('div'); d.className = 'busy';
    d.innerHTML = '<div class="spinner"></div><div class="busy-msg">' + esc(msg) + '</div>';
    document.body.appendChild(d);
    return { set: (m) => { d.querySelector('.busy-msg').textContent = m; }, close: () => d.remove() };
  }

  // ---------- storage ----------
  // Primary: IndexedDB. Every write is also mirrored to Cache Storage as a backup copy,
  // and restored from there if IndexedDB ever comes back empty. If IndexedDB can't be
  // opened at all, the backup copy becomes the main store. Memory-only is the last resort
  // and shows a permanent warning so work is never lost silently.
  let dbp, backend = 'idb';
  const mem = { projects: new Map(), items: new Map() };
  const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } }
  };
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  function openIDB(waitMs) {
    return new Promise((res, rej) => {
      let r;
      try { r = indexedDB.open('site-survey', 1); } catch (e) { return rej(e); }
      const t = setTimeout(() => rej(new Error('storage did not open')), waitMs);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('projects')) d.createObjectStore('projects', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('items')) d.createObjectStore('items', { keyPath: 'id' }).createIndex('projectId', 'projectId');
      };
      r.onsuccess = () => { clearTimeout(t); res(r.result); };
      r.onerror = () => { clearTimeout(t); rej(r.error); };
    });
  }
  // Backup copy in Cache Storage (one JSON entry per project / item)
  const BK = 'survey-data-backup';
  const bkUrl = (kind, id) => new URL('__survey-data/' + kind + '/' + encodeURIComponent(id), location.href).href;
  const bk = {
    ok: typeof caches !== 'undefined',
    async put(kind, obj) { if (!bk.ok) return; const c = await caches.open(BK); await c.put(bkUrl(kind, obj.id), new Response(JSON.stringify(obj), { headers: { 'Content-Type': 'application/json' } })); },
    async del(kind, id) { if (!bk.ok) return; const c = await caches.open(BK); await c.delete(bkUrl(kind, id)); },
    async get(kind, id) { if (!bk.ok) return undefined; const c = await caches.open(BK); const r = await c.match(bkUrl(kind, id)); return r ? r.json() : undefined; },
    async all(kind) {
      if (!bk.ok) return [];
      const c = await caches.open(BK), prefix = new URL('__survey-data/' + kind + '/', location.href).href;
      const keys = (await c.keys()).filter(k => k.url.startsWith(prefix));
      return Promise.all(keys.map(k => c.match(k).then(r => r.json())));
    }
  };
  const mirror = (p) => p.catch(e => console.warn('backup write failed', e));

  function db() {
    if (dbp) return dbp;
    dbp = (async () => {
      if (!window.__FORCE_MEM) {
        try { if (indexedDB.databases) await Promise.race([indexedDB.databases(), new Promise(r => setTimeout(r, 1500))]); } catch (e) { /* Safari wake-up poke */ }
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const d = await openIDB(8000);
            backend = 'idb';
            await restoreFromBackup(d);
            return d;
          } catch (e) { console.warn('IndexedDB open failed', attempt, e); }
        }
        try { await caches.open(BK); backend = 'cache'; return null; } catch (e) { /* no cache storage either */ }
      }
      backend = 'mem';
      return null;
    })();
    dbp.then(() => showStorageStatus());
    return dbp;
  }
  async function restoreFromBackup(d) {
    try {
      const count = await idbTx(d, 'projects', 'readonly', s => reqP(s.count()));
      if (count > 0 || !bk.ok) return;
      const [ps, its] = await Promise.all([bk.all('project'), bk.all('item')]);
      if (!ps.length) return;
      await idbTx(d, 'projects', 'readwrite', s => Promise.all(ps.map(p => reqP(s.put(p)))));
      await idbTx(d, 'items', 'readwrite', s => Promise.all(its.map(i => reqP(s.put(i)))));
      setTimeout(() => toast('Restored ' + ps.length + ' survey(s) from the backup copy.', 5000), 400);
    } catch (e) { console.warn('restore failed', e); }
  }
  function idbTx(d, store, mode, fn) {
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then(v => { out = v; }, e => { try { t.abort(); } catch (x) { /* ignore */ } rej(e); });
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error || new Error('Storage aborted'));
    });
  }
  async function tx(store, mode, fn) { return idbTx(await db(), store, mode, fn); }
  async function mode() { await db(); return backend; }

  const Store = {
    async allProjects() {
      const m = await mode();
      if (m === 'idb') return tx('projects', 'readonly', s => reqP(s.getAll()));
      if (m === 'cache') return bk.all('project');
      return [...mem.projects.values()].map(clone);
    },
    async getProject(id) {
      const m = await mode();
      if (m === 'idb') return tx('projects', 'readonly', s => reqP(s.get(id)));
      if (m === 'cache') return bk.get('project', id);
      return clone(mem.projects.get(id));
    },
    async putProject(p) {
      const m = await mode();
      if (m === 'idb') { await tx('projects', 'readwrite', s => reqP(s.put(p))); return mirror(bk.put('project', p)); }
      if (m === 'cache') return bk.put('project', p);
      mem.projects.set(p.id, clone(p));
    },
    async getItem(id) {
      const m = await mode();
      if (m === 'idb') return tx('items', 'readonly', s => reqP(s.get(id)));
      if (m === 'cache') return bk.get('item', id);
      return clone(mem.items.get(id));
    },
    async putItem(it) {
      const m = await mode();
      if (m === 'idb') { await tx('items', 'readwrite', s => reqP(s.put(it))); return mirror(bk.put('item', it)); }
      if (m === 'cache') return bk.put('item', it);
      mem.items.set(it.id, clone(it));
    },
    async deleteItem(id) {
      const m = await mode();
      if (m === 'idb') { await tx('items', 'readwrite', s => reqP(s.delete(id))); return mirror(bk.del('item', id)); }
      if (m === 'cache') return bk.del('item', id);
      mem.items.delete(id);
    },
    async items(projectId) {
      const m = await mode();
      let list;
      if (m === 'idb') list = await tx('items', 'readonly', s => reqP(s.index('projectId').getAll(projectId)));
      else if (m === 'cache') list = (await bk.all('item')).filter(i => i.projectId === projectId);
      else list = [...mem.items.values()].filter(i => i.projectId === projectId).map(clone);
      return list.sort((a, b) => a.seq - b.seq);
    },
    async deleteProject(id) {
      const its = await Store.items(id);
      for (const i of its) await Store.deleteItem(i.id);
      const m = await mode();
      if (m === 'idb') { await tx('projects', 'readwrite', s => reqP(s.delete(id))); return mirror(bk.del('project', id)); }
      if (m === 'cache') return bk.del('project', id);
      mem.projects.delete(id);
    }
  };
  function showStorageStatus() {
    if (backend !== 'mem' || window.__FORCE_MEM) return;
    const bar = document.createElement('div');
    bar.style.cssText = 'background:#AF1E2D;color:#fff;font-weight:700;padding:10px 16px;text-align:center;font-size:15px';
    bar.textContent = '⚠ This device is not letting the app save. Surveys will be lost when the app closes — export a PDF before closing.';
    const top = document.querySelector('.topbar'); if (top) top.after(bar);
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ---------- modals ----------
  function modal({ title, body = '', buttons = [], onOpen }) {
    return new Promise(resolve => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = '<div class="modal" role="dialog">' + (title ? '<h2>' + esc(title) + '</h2>' : '') + body +
        '<div class="row">' + buttons.map((b, i) => '<button class="btn ' + (b.cls || 'btn-secondary') + '" data-i="' + i + '">' + b.label + '</button>').join('') + '</div></div>';
      $('#modalRoot').appendChild(back);
      const close = (v) => { back.remove(); modal.open = modal.open.filter(x => x !== api); resolve(v); };
      const api = { close, el: back };
      modal.open = modal.open || []; modal.open.push(api);
      back.querySelectorAll('.row > button[data-i]').forEach(btn => {
        btn.addEventListener('click', () => {
          const b = buttons[+btn.dataset.i];
          if (b.validate && !b.validate(back)) return;
          close(b.value !== undefined ? (typeof b.value === 'function' ? b.value(back) : b.value) : b.label);
        });
      });
      if (onOpen) onOpen(back, close);
    });
  }
  modal.open = [];
  const confirmBox = (title, msg, yes = 'Yes', no = 'Cancel', danger = false) =>
    modal({ title, body: '<p>' + esc(msg) + '</p>', buttons: [{ label: no, value: false }, { label: yes, cls: danger ? 'btn-danger' : 'btn-primary', value: true }] });
  const infoBox = (title, msg, ok = 'OK') => modal({ title, body: '<p>' + esc(msg) + '</p>', buttons: [{ label: ok, cls: 'btn-primary', value: true }] });

  function promptText({ title, message = '', value = '', placeholder = '', okLabel = 'Save', required = true, cancel = 'Cancel', extra }) {
    const body = (message ? '<p>' + esc(message) + '</p>' : '') +
      '<div class="input-mic"><input type="text" id="pmt" value="' + esc(value) + '" placeholder="' + esc(placeholder) + '">' + micHTML('pmt') + '</div><div class="err" id="pmtErr"></div>';
    const buttons = [];
    if (extra) buttons.push(extra);
    if (cancel) buttons.push({ label: cancel, value: null });
    buttons.push({
      label: okLabel, cls: 'btn-primary',
      validate: (el) => { const v = $('#pmt', el).value.trim(); if (required && !v) { $('#pmtErr', el).textContent = 'This is required.'; return false; } return true; },
      value: (el) => $('#pmt', el).value.trim()
    });
    return modal({
      title, body, buttons, onOpen: (el) => {
        const inp = $('#pmt', el); wireMics(el);
        setTimeout(() => inp.focus(), 60);
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') el.querySelector('.btn-primary').click(); });
      }
    });
  }

  // ---------- dictation (speech to text) ----------
  const webSpeech = window.SpeechRecognition || window.webkitSpeechRecognition;
  const dictationAvailable = !window.__NO_DICTATION && (!!(Bridge && Bridge.startDictation) || !!webSpeech);
  let dictTarget = null;
  function micHTML(targetId) {
    return dictationAvailable ? '<button type="button" class="mic-btn" data-mic="' + targetId + '" aria-label="Dictate">🎤</button>' : '';
  }
  function insertDictation(text) {
    const el = dictTarget; dictTarget = null;
    document.querySelectorAll('.mic-btn.listening').forEach(b => b.classList.remove('listening'));
    if (!el || !text) return;
    const cur = el.value;
    el.value = cur + (cur && !/\s$/.test(cur) ? ' ' : '') + text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  window.onDictation = (text) => insertDictation(text);
  window.onDictationError = (msg) => { insertDictation(''); if (msg) toast(msg); };
  function wireMics(root) {
    root.querySelectorAll('[data-mic]').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.mic);
        dictTarget = target; btn.classList.add('listening');
        if (Bridge && Bridge.startDictation) { Bridge.startDictation(); return; }
        try {
          const r = new webSpeech(); r.lang = 'en-US'; r.interimResults = false;
          r.onresult = (e) => insertDictation(e.results[0][0].transcript);
          r.onerror = () => window.onDictationError('Could not hear that — try again.');
          r.onend = () => btn.classList.remove('listening');
          r.start();
        } catch (e) { window.onDictationError('Dictation is not available.'); }
      });
    });
  }

  // ---------- navigation ----------
  let view = { name: 'home' };
  let leaveGuard = null;   // async fn returning true if OK to leave
  const backBtn = $('#backBtn');
  function setTop(title, showBack, menu) {
    const t = $('#topTitle');
    closeTopMenu();
    if (menu) {
      t.innerHTML = '<button class="top-menu-btn" id="topMenuBtn" aria-haspopup="true">' + esc(title || 'Site Survey') + ' <span class="caret">▾</span></button>';
      $('#topMenuBtn').onclick = (e) => { e.stopPropagation(); toggleTopMenu(); };
    } else t.textContent = title || 'Site Survey';
    backBtn.classList.toggle('hidden', !showBack);
  }
  function closeTopMenu() { const m = $('#topMenu'); if (m) m.remove(); }
  function toggleTopMenu() {
    if ($('#topMenu')) return closeTopMenu();
    const m = document.createElement('div');
    m.id = 'topMenu'; m.className = 'top-menu';
    m.innerHTML = '<button data-go="hub"' + (view.name === 'hub' ? ' class="current"' : '') + '>🏠 Main Menu</button>' +
      '<button data-go="home"' + (view.name === 'home' ? ' class="current"' : '') + '>📋 Site Surveys</button>' +
      '<button data-go="help"' + (view.name === 'help' ? ' class="current"' : '') + '>❓ Instructions</button>';
    document.body.appendChild(m);
    m.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { closeTopMenu(); if (view.name !== b.dataset.go) go({ name: b.dataset.go }); });
  }
  document.addEventListener('click', (e) => { if (!e.target.closest('#topMenu') && !e.target.closest('#topMenuBtn')) closeTopMenu(); });
  async function go(v) {
    if (leaveGuard) { const ok = await leaveGuard(); if (!ok) return; }
    leaveGuard = null; teardownEditor();
    const wasEditing = view.name === 'item';
    view = v;
    if (wasEditing) Backup.schedule(3000);
    if (v.name === 'home') return renderHome();
    if (v.name === 'projectForm') return renderProjectForm(v.id);
    if (v.name === 'project') return renderProject(v.id, v.askPhotos, v.addTo);
    if (v.name === 'item') return renderItem(v.projectId, v.itemId, v.kind, v.parentId);
    if (v.name === 'parent') return renderParent(v.projectId, v.itemId);
    if (v.name === 'backup') return renderBackup();
    if (v.name === 'help') return renderHelp();
    if (window.Hub) return window.Hub.render(v);
  }
  function parentOf(v) {
    if (v.name === 'item' || v.name === 'parent') return { name: 'project', id: v.projectId };
    if (v.name === 'projectForm' && v.id) return { name: 'project', id: v.id };
    if (v.name === 'home') return { name: 'install' };
    if (window.Hub && window.Hub.owns(v)) return window.Hub.parentOf(v);
    return { name: 'home' };
  }
  backBtn.addEventListener('click', () => goBack());
  function goBack() {
    if (modal.open.length) return true;           // ignore while a dialog is up
    if (view.name === 'hub') return false;
    if (window.Hub && window.Hub.handleBack && window.Hub.handleBack()) return true;
    go(parentOf(view)); return true;
  }
  // Called by the Android back button. Returns "true" if handled.
  window.appBack = () => (goBack() ? 'true' : 'false');

  // ---------- HOME ----------
  async function renderHome() {
    setTop('Site Survey', true, true);
    const projects = (await Store.allProjects()).sort((a, b) => b.created - a.created);
    const counts = {};
    for (const p of projects) counts[p.id] = (await Store.items(p.id)).length;
    app.innerHTML =
      '<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:18px">' +
      '<div><h1>Site Surveys</h1><p class="sub" style="margin:0">Start a new survey or open a saved one.</p></div>' +
      '<div class="row"><button class="btn btn-secondary" id="backupBtn">☁ Backup</button><button class="btn btn-primary" id="newProj">＋ New Survey</button></div></div>' +
      (projects.length ? '<div class="list">' + projects.map(p =>
        '<div class="card proj" data-id="' + p.id + '">' + (p.thumb ? '<img class="proj-card-img" src="' + p.thumb + '" alt="">' : '') + '<h3>' + esc(p.name) + '</h3><div class="meta">' + (p.client ? esc(p.client) + '<br>' : '') +
        esc(fmtDate(p.date)) + '<br>' + (p.address ? esc(p.address) + '<br>' : '') + 'Surveyed by ' + esc(p.surveyor) + '<br><b>' + counts[p.id] + ' item' + (counts[p.id] === 1 ? '' : 's') + '</b></div></div>').join('') + '</div>'
        : '<div class="card empty"><h2>No surveys yet</h2><p>Tap <b>New Survey</b> to get started.</p></div>');
    app.insertAdjacentHTML('beforeend', '<div id="storeInfo" style="text-align:center;color:#888;font-size:13px;margin-top:28px"></div>');
    (async () => {
      let persisted = false;
      try { persisted = navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : false; } catch (e) { /* ignore */ }
      const label = { idb: 'Saved on this device', cache: 'Saved on this device (backup store)', mem: 'NOT saving on this device' }[backend];
      const el = $('#storeInfo'); if (el) el.textContent = label + (backend === 'idb' ? ' · backup copy on' : '') + (persisted ? ' · protected' : '');
    })();
    $('#newProj').onclick = () => go({ name: 'projectForm' });
    $('#backupBtn').onclick = () => go({ name: 'backup' });
    app.querySelectorAll('.proj').forEach(c => c.onclick = () => go({ name: 'project', id: c.dataset.id }));
  }

  // ---------- INSTRUCTIONS ----------
  function renderHelp() {
    setTop('Instructions', true, true);
    const tablet = !!(Bridge && Bridge.savePdf);
    const sec = (id, title, body) => '<section class="help-sec" id="' + id + '"><h2>' + title + '</h2>' + body + '</section>';
    const steps = (arr) => '<ol>' + arr.map(x => '<li>' + x + '</li>').join('') + '</ol>';
    const list = (arr) => '<ul>' + arr.map(x => '<li>' + x + '</li>').join('') + '</ul>';
    const topics = [['h-start', 'Start a survey'], ['h-items', 'Add items'], ['h-mark', 'Measure on the photo'], ['h-finish', 'Finish an item'], ['h-photos', 'Project photos'], ['h-pdf', 'Make the PDF report'], ['h-save', 'Saving & backup'], ['h-tips', 'Tips']];
    app.innerHTML = '<div class="form help"><div class="card">' +
      '<h1>How to use SAR BM: Site Survey</h1><p class="sub">A quick guide for surveyors. Tap a topic to jump to it.</p>' +
      '<div class="help-toc">' + topics.map(t => '<button data-jump="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>' +
      sec('h-start', '1 · Start a survey', steps([
        'On the main screen tap <b>＋ New Survey</b>.',
        'First choose <b>New Client</b> or <b>Existing Client</b>. For a new client the building photo and address are required; for an existing client they are skipped.',
        '<b>Step 1 — The project:</b> take a photo of the <b>entire building</b> (new clients), then enter the <b>Client name</b> and <b>Project name</b>.',
        '<b>Step 2 — Details:</b> check the date, enter the project address (new clients) and your name, then tap <b>Create Survey</b>.',
        'To change any of this later, open the survey and tap <b>Edit Info</b>.'])) +
      sec('h-items', '2 · Add items', '<p>Inside a survey, tap <b>＋ New Item</b> and pick the kind of item:</p>' + list([
        '<b>📏 Single Item</b> — one thing with one width and height (a wall sign, a monument face).',
        '<b>🔲 Multiple Items</b> — one photo that shows several things to measure (a bank of 4 windows). Each one gets a letter: A, B, C…',
        '<b>📁 Parent Item</b> — a group with its own photo, name and description (e.g. "East side storefront"). After saving it, add Single or Multiple items under it with <b>＋ Add Item</b> on the group.']) +
        '<p>Items you add with <b>＋ New Item</b> on the survey page are not part of any group, so a survey can mix groups and standalone items.</p>' +
        '<p><b>Single Item:</b> take the photo, name the item, then add measurement marks.</p>' +
        '<p><b>Multiple Items:</b> take one photo and name it, tap <b>📍 Select Item in Photo</b>, then tap the area you are about to measure. A lettered marker appears there. Draw that item’s lines, tap <b>Done Marking</b>, fill in its size and notes, then tap <b>📍 Select Next Item in Photo</b> for the next one. Tap a letter on the photo (or its chip on the right) to go back to an item.</p>') +
      sec('h-mark', '3 · Measure on the photo', list([
        '<b>📏 Draw Line:</b> drag across the photo (or tap for a starter line). Drag the small rings at each end to line them up with the edges, then tap <b>✓ Set Line</b> — end caps are added to box out the measurement.',
        'Tap a set line to <b>Adjust</b> or <b>Delete</b> it.',
        '<b>🔤 Text:</b> tap where the label goes and type the measurement, e.g. <b>96" W</b> or <b>60" H</b>. Drag a label to move it; tap it to edit, resize (A+ / A−) or delete.',
        'Pick a color for single items with the color dots. In a Multiple Items photo each lettered item has its own color automatically.',
        'Labels ending in <b>W</b> or <b>H</b> fill in the <b>Width</b> and <b>Height</b> boxes for you — check them before saving.'])) +
      sec('h-finish', '4 · Notes and finishing an item', list([
        'After <b>Done Marking → Notes</b>, enter the <b>Width</b> and <b>Height</b> (these go in the summary table) and any notes — materials, mounting, access, power, anything unusual.',
        tablet ? 'Tap 🎤 next to a box to speak instead of typing.' : 'To speak instead of typing, use the microphone key on the keyboard.',
        '<b>Save and Create Next Item</b> saves and starts another item (inside the same group if you are in one).',
        '<b>Finish</b> saves and returns to the survey page.',
        'Leaving with the ← arrow before saving asks whether to discard the item.'])) +
      sec('h-photos', '5 · Project photos', list([
        'When you tap <b>Finish</b>, the app asks for <b>project photos</b> — extra photos of the whole site. Add a description for each one.',
        'You can also add them any time with <b>📷 Add Project Photos</b> on the survey page. Tap a photo to edit its description or delete it.',
        'In the PDF they appear under the summary table, two per row with their descriptions.'])) +
      sec('h-pdf', '6 · Make the PDF report', list([
        'On the survey page tap <b>⤓ Save as PDF</b>.',
        'The report has a cover page (client, project, date, address, surveyor, item list), one page per item (multiple-item photos include a small table of each lettered item), and a summary page with the building photo, the size table and the project photos.',
        tablet ? 'The PDF is saved to <b>Downloads › Site Surveys</b> on the tablet, and you can tap <b>Share / Email</b> or <b>Open</b> right away.'
               : 'Tap <b>Save or Send</b>, then choose <b>Save to Files</b>, Mail, Messages or AirDrop.',
        'The file name starts with the client name, then the project name and date.'])) +
      sec('h-save', '7 · Saving & backup', list([
        'There is no save button for the survey itself: everything is saved on this device as soon as you tap <b>Create Survey</b>, <b>Save</b>, <b>Finish</b> or <b>Save and Create Next Item</b>. Closing the app does not lose saved work.',
        'An item you are still working on is not saved until you tap Finish or Save and Create Next Item.',
        tablet ? '<b>WorkDrive backup:</b> tap <b>☁ Backup</b> on the main screen to connect Zoho WorkDrive once. After that every survey uploads automatically (PDF + data file) to <i>your folder › Client › Project</i> whenever there is signal. Each survey page shows when it was last backed up.'
               : 'Surveys live on this phone in the home-screen app. Export a PDF of each finished survey.',
        '<b>Restore:</b> tap <b>☁ Backup › Choose backup file…</b> and pick a survey’s <i>survey data.json</i> file to bring it back.',
        'Do not uninstall the app or clear its storage — that erases surveys on this device.'])) +
      sec('h-tips', '8 · Tips', list([
        'Every delete asks you to confirm first.',
        'Retaking an item’s photo clears its marks, so the app asks first.',
        'Photos are also kept in your device’s Pictures › Site Surveys folder' + (tablet ? '.' : ' (tablet app only).'),
        'Questions or ideas for the app? Contact Barton.'])) +
      '<p class="sub" id="verInfo" style="margin-top:22px;font-size:13px"></p>' +
      '</div></div>';
    try {
      const info = Bridge && Bridge.appInfo ? JSON.parse(Bridge.appInfo()) : null;
      $('#verInfo').textContent = info ? 'App build ' + info.app + ' · screens version ' + info.screens + ' · updates install automatically when there is signal' : '';
    } catch (e) { /* ignore */ }
    app.querySelectorAll('[data-jump]').forEach(b => b.onclick = () => { const el = document.getElementById(b.dataset.jump); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  // ---------- PROJECT FORM ----------
  async function renderProjectForm(id) {
    const p = id ? await Store.getProject(id) : { id: uid(), client: '', name: '', date: todayISO(), address: '', surveyor: ls.get('lastSurveyor') || '' };
    setTop(id ? 'Edit Survey Info' : 'New Survey', true);
    let photo = p.photo || null, thumb = p.thumb || null;
    // New vs existing client: surveys made before this choice existed count as new (they have a photo and address)
    let ctype = p.clientType || (id ? 'new' : '');
    app.innerHTML = '<div class="form"><div class="card">' +
      '<h1>' + (id ? 'Edit Survey Info' : 'New Site Survey') + '</h1><p class="sub">All fields are required.</p>' +
      '<fieldset class="ctype"><legend>Client <span class="req">*</span></legend>' +
      '<label class="ctype-opt"><input type="radio" name="ctype" value="new"' + (ctype === 'new' ? ' checked' : '') + '> New Client</label>' +
      '<label class="ctype-opt"><input type="radio" name="ctype" value="existing"' + (ctype === 'existing' ? ' checked' : '') + '> Existing Client</label></fieldset>' +
      '<h2 class="step">Step 1 · The project</h2>' +
      '<div id="photoWrap"><label class="field">Photo of the entire building <span class="req">*</span></label>' +
      '<div class="proj-photo" id="pPhoto"></div></div>' +
      field('fClient', 'Client name', p.client || '', 'text', 'e.g. Acme Property Management') +
      field('fName', 'Project name', p.name, 'text', 'e.g. Hillsboro Village Apartments') +
      '<h2 class="step">Step 2 · Details</h2>' +
      field('fDate', 'Date', p.date, 'date') +
      '<div id="addrWrap">' + field('fAddr', 'Project address', p.address, 'text', 'Street, city, state') + '</div>' +
      field('fWho', 'Your name (surveyor)', p.surveyor, 'text') +
      '<div class="err" id="fErr"></div>' +
      '<button class="btn btn-primary btn-block" id="fSave">' + (id ? 'Save Changes' : 'Create Survey') + '</button></div></div>';
    wireMics(app);
    const drawPhoto = () => {
      $('#pPhoto').innerHTML = photo
        ? '<img src="' + (thumb || photo) + '" alt="Building photo"><button type="button" class="btn btn-secondary" id="pRetake">↻ Retake photo</button>'
        : '<button type="button" class="photo-cta" id="pTake"><span>📷</span>Take a photo of the entire building</button>';
      const btn = $('#pTake') || $('#pRetake');
      btn.onclick = () => {
        const input = $('#photoInput'); input.value = '';
        input.onchange = async () => {
          const f = input.files && input.files[0]; if (!f) return;
          const b = busy('Loading photo…');
          try {
            photo = await shrinkPhoto(f);
            thumb = await composite({ photo, marks: [] }, 900, 0.8);
          } catch (e) { b.close(); infoBox('Photo problem', 'That photo could not be loaded. Please try again.'); return; }
          b.close(); drawPhoto(); $('#fErr').textContent = '';
        };
        input.click();
      };
    };
    drawPhoto();
    // Existing client: no building photo or address. New client: both required.
    const applyCtype = () => {
      const isNew = ctype !== 'existing';
      $('#photoWrap').hidden = !isNew;
      $('#addrWrap').hidden = !isNew;
    };
    app.querySelectorAll('input[name="ctype"]').forEach(r => r.onchange = () => { ctype = r.value; applyCtype(); $('#fErr').textContent = ''; });
    applyCtype();
    $('#fSave').onclick = once(async () => {
      const isNew = ctype === 'new';
      const v = { client: $('#fClient').value.trim(), name: $('#fName').value.trim(), date: $('#fDate').value, address: isNew ? $('#fAddr').value.trim() : '', surveyor: $('#fWho').value.trim() };
      v.photo = isNew ? photo : null; v.thumb = isNew ? thumb : null;
      v.clientType = ctype;
      const need = [['client', 'Client name'], ['name', 'Project name'], ['date', 'Date'], ['surveyor', 'Your name']];
      if (isNew) need.unshift(['photo', 'Building photo']), need.push(['address', 'Project address']);
      const missing = need.filter(([k]) => !v[k]).map(x => x[1]);
      if (!ctype) missing.unshift('New or Existing Client');
      if (missing.length) { $('#fErr').textContent = 'Please fill in: ' + missing.join(', '); return; }
      const proj = Object.assign({}, p, v, { id: p.id || uid(), created: p.created || Date.now() });
      try { await Store.putProject(proj); }
      catch (e) { $('#fErr').textContent = 'Could not save: ' + (e && e.message ? e.message : e); return; }
      Backup.markDirty(proj.id);
      ls.set('lastSurveyor', v.surveyor);
      go({ name: 'project', id: proj.id });
    });
  }
  function field(id, label, value, type, ph = '') {
    const mic = type === 'text' ? micHTML(id) : '';
    return '<label class="field">' + esc(label) + ' <span class="req">*</span><div class="input-mic"><input id="' + id + '" type="' + type + '" value="' + esc(value) + '" placeholder="' + esc(ph) + '">' + mic + '</div></label>';
  }

  // ---------- PROJECT PAGE ----------
  async function renderProject(id, askPhotos, addTo) {
    const p = await Store.getProject(id);
    if (!p) return go({ name: 'home' });
    const items = await Store.items(id);
    const outline = buildOutline(items);
    const measured = flatMeasured(outline);
    setTop(p.name, true);
    app.innerHTML =
      '<div class="card proj-head">' + (p.thumb || p.photo ? '<img class="proj-thumb" src="' + (p.thumb || p.photo) + '" alt="">' : '') + '<div class="proj-info"><h1>' + esc(p.name) + '</h1><div class="meta">' + (p.client ? '<b>Client:</b> ' + esc(p.client) + '<br>' : '') + esc(fmtDate(p.date)) + '<br>' + (p.address ? esc(p.address) + '<br>' : '') + 'Surveyed by ' + esc(p.surveyor) + '</div></div>' +
      '<div class="row"><button class="btn btn-secondary" id="editP">Edit Info</button>' +
      '<button class="btn btn-secondary" id="pdfP"' + (measured.length ? '' : ' disabled') + '>⤓ Save as PDF</button>' +
      '<button class="btn btn-primary" id="newItem">＋ New Item</button></div></div>' +
      '<div id="bkStatus" class="bk-status"></div>' +
      '<h2>Survey Items (' + measured.length + ')</h2>' +
      (outline.length ? '<div class="list">' + outline.map(n => kindOf(n.it) === 'parent' ? groupHTML(n) : itemCardHTML(n)).join('') + '</div>'
        : '<div class="card empty"><h2>No items yet</h2><p>Tap <b>New Item</b> to add a single item, multiple items in one photo, or a parent item (group).</p></div>') +
      projectPhotosHTML(p) +
      '<div style="margin-top:30px;text-align:center"><button class="btn btn-ghost" id="delP">Delete this survey</button></div>';
    Backup.showStatus(id);
    wireProjectPhotos(p);
    $('#editP').onclick = () => go({ name: 'projectForm', id });
    $('#newItem').onclick = () => chooseNewItem(id, null);
    app.querySelectorAll('[data-gadd]').forEach(b => b.onclick = (e) => { e.stopPropagation(); const g = items.find(x => x.id === b.dataset.gadd); chooseNewItem(id, g.id, g.name); });
    app.querySelectorAll('[data-gedit]').forEach(b => b.onclick = (e) => { e.stopPropagation(); go({ name: 'parent', projectId: id, itemId: b.dataset.gedit }); });
    if (addTo) { const g = items.find(x => x.id === addTo); if (g) setTimeout(() => chooseNewItem(id, g.id, g.name, true), 200); }
    $('#pdfP').onclick = async () => {
      if (!(p.extraPhotos || []).length) {
        const ans = await modal({ title: 'Add project photos?', body: '<p>This survey has no project photos yet. They appear under the table on the summary page, with your description for each.</p>',
          buttons: [{ label: 'Skip', value: 'skip' }, { label: '📷 Add Project Photos', cls: 'btn-primary', value: 'add' }] });
        if (ans === 'add') return addProjectPhotos(p.id);
        if (ans !== 'skip') return;
      }
      exportPDF(p, items);
    };
    if (askPhotos && measured.length) {
      setTimeout(async () => {
        const n = (p.extraPhotos || []).length;
        const ans = await modal({ title: 'Project photos', body: '<p>' + (n ? 'Done adding items? You can add more photos of the full project, with a description for each.' : 'Done adding items? Now take photos of the full project and add a description for each.') + '</p>',
          buttons: [{ label: n ? 'No, thanks' : 'Later', value: null }, { label: '📷 Add Project Photos', cls: 'btn-primary', value: 'add' }] });
        if (ans === 'add') addProjectPhotos(p.id);
      }, 250);
    }
    $('#delP').onclick = async () => {
      if (await confirmBox('Delete survey?', 'This permanently deletes "' + p.name + '" and all ' + measured.length + ' item(s). This cannot be undone.', 'Delete', 'Cancel', true)) {
        await Store.deleteProject(id); Backup.forget(id); toast('Survey deleted'); go({ name: 'home' });
      }
    };
    app.querySelectorAll('.item-card').forEach(c => c.onclick = () => go({ name: 'item', projectId: id, itemId: c.dataset.id }));
  }

  // ---------- ITEM TYPES: single, multiple (several areas in one photo), parent (group) ----------
  const kindOf = (it) => (it && it.kind) || 'single';
  const letter = (i) => { let s = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  const AREA_COLORS = ['#E3001B', '#00A3FF', '#FFD400', '#22C55E', '#FF7A00', '#C026D3', '#14B8A6', '#F472B6'];
  const areaColor = (i) => AREA_COLORS[i % AREA_COLORS.length];
  const dimText = (a) => (a.width || a.height) ? (a.width || '?') + ' × ' + (a.height || '?') : 'not sized yet';
  // Top-level entries numbered 1, 2, 3…; items inside a parent numbered 3.1, 3.2…
  function buildOutline(items) {
    const bySeq = (a, b) => (a.seq || 0) - (b.seq || 0);
    const parents = new Set(items.filter(i => kindOf(i) === 'parent').map(i => i.id));
    const top = items.filter(i => !i.parentId || !parents.has(i.parentId)).sort(bySeq);
    return top.map((it, k) => {
      const label = String(k + 1);
      const children = kindOf(it) === 'parent'
        ? items.filter(c => c.parentId === it.id).sort(bySeq).map((c, j) => ({ it: c, label: label + '.' + (j + 1), parent: it, children: [] }))
        : [];
      return { it, label, children };
    });
  }
  // Items that get their own page (singles and multiples), in report order
  function flatMeasured(outline) {
    const out = [];
    outline.forEach(n => {
      if (kindOf(n.it) === 'parent') n.children.forEach((c, j) => out.push(Object.assign({ firstOfParent: j === 0, parentLabel: n.label }, c)));
      else out.push(n);
    });
    return out;
  }
  function labelFor(items, id) {
    for (const n of buildOutline(items)) { if (n.it.id === id) return n.label; for (const c of n.children) if (c.it.id === id) return c.label; }
    return '';
  }
  function itemCardHTML(node) {
    const it = node.it, multi = kindOf(it) === 'multi', n = (it.areas || []).length;
    const sub = multi ? n + ' item' + (n === 1 ? '' : 's') + ' measured in this photo' : (it.notes || '');
    return '<div class="card item-card" data-id="' + it.id + '"><img src="' + (it.thumb || it.photo) + '" alt=""><div class="body"><div class="num">ITEM ' + node.label + (multi ? ' · MULTIPLE' : '') + '</div><div class="name">' + esc(it.name) + '</div><div class="notes">' + esc(sub) + '</div></div></div>';
  }
  function groupHTML(node) {
    const g = node.it;
    return '<div class="card group"><div class="group-head">' + (g.thumb || g.photo ? '<img src="' + (g.thumb || g.photo) + '" alt="">' : '') +
      '<div class="gi"><div class="num">PARENT ITEM ' + node.label + '</div><div class="name">' + esc(g.name) + '</div>' + (g.notes ? '<div class="notes">' + esc(g.notes) + '</div>' : '') + '</div>' +
      '<div class="row"><button class="btn btn-secondary" data-gedit="' + g.id + '">Edit</button><button class="btn btn-primary" data-gadd="' + g.id + '">＋ Add Item</button></div></div>' +
      (node.children.length ? '<div class="list">' + node.children.map(itemCardHTML).join('') + '</div>' : '<p class="sub" style="margin:12px 0 0">No items under this parent yet. Tap <b>＋ Add Item</b>.</p>') + '</div>';
  }
  async function chooseNewItem(pid, parentId, parentName, justCreated) {
    const opts = [['single', '📏', 'Single Item', 'One width and height measurement'],
      ['multi', '🔲', 'Multiple Items', 'Several areas in one photo, e.g. a bank of windows']];
    if (!parentId) opts.push(['parent', '📁', 'Parent Item', 'A group with its own photo; add items under it']);
    const pick = await modal({
      title: parentId ? (justCreated ? 'Add items to ' : 'Add to ') + parentName : 'New item',
      body: (justCreated ? '<p>Now add the items that belong under this parent.</p>' : '') + '<div class="type-list">' + opts.map(o => '<button class="type-opt" data-k="' + o[0] + '"><span class="ico">' + o[1] + '</span><span class="tx"><b>' + o[2] + '</b><small>' + o[3] + '</small></span></button>').join('') + '</div>',
      buttons: [{ label: justCreated ? 'Later' : 'Cancel', value: null }],
      onOpen: (el, close) => el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => close(b.dataset.k))
    });
    if (!pick) return null;
    if (pick === 'parent') go({ name: 'parent', projectId: pid });
    else go({ name: 'item', projectId: pid, kind: pick, parentId: parentId || null });
    return pick;
  }
  async function renderParent(projectId, itemId) {
    const p = await Store.getProject(projectId);
    const isNew = !itemId;
    const g = (itemId && await Store.getItem(itemId)) || { id: uid(), projectId, kind: 'parent', name: '', notes: '', photo: null, thumb: null, created: Date.now() };
    setTop(p.name + ' — ' + (isNew ? 'New Parent Item' : 'Parent Item'), true);
    let photo = g.photo, thumb = g.thumb;
    app.innerHTML = '<div class="form"><div class="card"><h1>' + (isNew ? 'New Parent Item' : 'Edit Parent Item') + '</h1>' +
      '<p class="sub">A group, like a bank of windows. After saving, add single or multiple items under it.</p>' +
      '<label class="field">Photo <span class="req">*</span></label><div class="proj-photo" id="gPhoto"></div>' +
      field('gName', 'Name', g.name, 'text', 'e.g. Bank of windows — east side') +
      '<label class="field">Description <span style="color:#777;font-weight:400">(optional)</span><div class="input-mic"><textarea id="gDesc" rows="3" placeholder="What this group covers">' + esc(g.notes || '') + '</textarea>' + micHTML('gDesc') + '</div></label>' +
      '<div class="err" id="gErr"></div><button class="btn btn-primary btn-block" id="gSave">' + (isNew ? 'Create Parent Item' : 'Save Changes') + '</button>' +
      (isNew ? '' : '<div style="text-align:center;margin-top:16px"><button class="btn btn-ghost" id="gDel">Delete this parent item</button></div>') + '</div></div>';
    wireMics(app);
    const drawPhoto = () => {
      $('#gPhoto').innerHTML = photo
        ? '<img src="' + (thumb || photo) + '" alt=""><button type="button" class="btn btn-secondary" id="gRetake">↻ Retake photo</button>'
        : '<button type="button" class="photo-cta" id="gTake"><span>📷</span>Take a photo of the whole group</button>';
      ($('#gTake') || $('#gRetake')).onclick = async () => { const shot = await pickPhoto(); if (shot) { photo = shot.photo; thumb = shot.thumb; drawPhoto(); $('#gErr').textContent = ''; } };
    };
    drawPhoto();
    $('#gSave').onclick = once(async () => {
      const name = $('#gName').value.trim();
      const miss = []; if (!photo) miss.push('Photo'); if (!name) miss.push('Name');
      if (miss.length) { $('#gErr').textContent = 'Please fill in: ' + miss.join(', '); return; }
      Object.assign(g, { name, notes: $('#gDesc').value.trim(), photo, thumb, kind: 'parent', updated: Date.now() });
      if (isNew) { const ex = await Store.items(projectId); g.seq = ex.length ? Math.max(...ex.map(x => x.seq || 0)) + 1 : 1; }
      await Store.putItem(g); Backup.markDirty(projectId);
      toast('Saved "' + name + '"');
      go({ name: 'project', id: projectId, addTo: isNew ? g.id : null });
    });
    if ($('#gDel')) $('#gDel').onclick = async () => {
      const kids = (await Store.items(projectId)).filter(x => x.parentId === g.id);
      if (!(await confirmBox('Delete parent item?', 'Delete "' + g.name + '"' + (kids.length ? ' and the ' + kids.length + ' item(s) under it' : '') + '? This cannot be undone.', 'Delete', 'Cancel', true))) return;
      for (const k of kids) await Store.deleteItem(k.id);
      await Store.deleteItem(g.id); Backup.markDirty(projectId); toast('Deleted'); go({ name: 'project', id: projectId });
    };
  }

  // ---------- PROJECT PHOTOS (extra photos of the whole project) ----------
  function projectPhotosHTML(p) {
    const ex = p.extraPhotos || [];
    return '<div class="pp-head"><h2>Project Photos (' + ex.length + ')</h2><button class="btn btn-secondary" id="addPP">📷 Add Project Photos</button></div>' +
      (ex.length ? '<div class="list pp-grid">' + ex.map((x, i) =>
        '<div class="card item-card pp" data-i="' + i + '"><img src="' + (x.thumb || x.photo) + '" alt=""><div class="body"><div class="num">PHOTO ' + (i + 1) + '</div><div class="notes">' + (x.note ? esc(x.note) : '<i>No description</i>') + '</div></div></div>').join('') + '</div>'
        : '<div class="card empty"><p>Photos of the full project, each with a description. They print under the table on the summary page.</p></div>');
  }
  function wireProjectPhotos(p) {
    const add = $('#addPP'); if (add) add.onclick = () => addProjectPhotos(p.id);
    app.querySelectorAll('.pp').forEach(c => c.onclick = () => editProjectPhoto(p.id, +c.dataset.i));
  }
  function pickPhoto() {
    return new Promise((res) => {
      const input = $('#photoInput'); input.value = '';
      input.onchange = async () => {
        const f = input.files && input.files[0]; if (!f) return res(null);
        const b = busy('Loading photo…');
        try { const photo = await shrinkPhoto(f); const thumb = await composite({ photo, marks: [] }, 900, 0.8); b.close(); res({ photo, thumb }); }
        catch (e) { b.close(); infoBox('Photo problem', 'That photo could not be loaded. Please try again.'); res(null); }
      };
      input.click();
    });
  }
  function describePhoto(src, note, extraBtn) {
    const buttons = [];
    if (extraBtn) buttons.push(extraBtn);
    buttons.push({ label: 'Cancel', value: null });
    buttons.push({ label: 'Save', cls: 'btn-primary', value: (el) => ({ note: $('#ppNote', el).value.trim() }) });
    return modal({
      title: 'Describe this photo',
      body: '<img class="pp-preview" src="' + src + '" alt=""><div class="input-mic"><textarea id="ppNote" rows="3" placeholder="e.g. North elevation from parking lot — main entrance and existing wall sign">' + esc(note || '') + '</textarea>' + micHTML('ppNote') + '</div>',
      buttons, onOpen: (el) => { wireMics(el); setTimeout(() => $('#ppNote', el).focus(), 80); }
    });
  }
  async function addProjectPhotos(pid) {
    while (true) {
      const shot = await pickPhoto();
      if (!shot) break;
      const d = await describePhoto(shot.thumb, '');
      if (!d) break;
      const p = await Store.getProject(pid);
      p.extraPhotos = (p.extraPhotos || []).concat([{ id: uid(), photo: shot.photo, thumb: shot.thumb, note: d.note, created: Date.now() }]);
      await Store.putProject(p); Backup.markDirty(pid);
      if (view.name === 'project' && view.id === pid) await renderProject(pid);
      const again = await modal({ title: 'Photo saved', body: '<p>Add another project photo?</p>',
        buttons: [{ label: 'Done', value: false }, { label: '📷 Take Another', cls: 'btn-primary', value: true }] });
      if (!again) break;
    }
  }
  async function editProjectPhoto(pid, i) {
    const p = await Store.getProject(pid); const x = (p.extraPhotos || [])[i]; if (!x) return;
    const d = await describePhoto(x.thumb || x.photo, x.note, { label: 'Delete', cls: 'btn-danger', value: 'delete' });
    if (d === 'delete') {
      if (!(await confirmBox('Delete photo?', 'Remove this project photo? This cannot be undone.', 'Delete', 'Cancel', true))) return;
      p.extraPhotos.splice(i, 1);
    } else if (d && typeof d === 'object') { x.note = d.note; }
    else return;
    await Store.putProject(p); Backup.markDirty(pid); renderProject(pid);
  }

  // ---------- ITEM EDITOR ----------
  let ed = null;
  function teardownEditor() {
    if (!ed) return;
    window.removeEventListener('resize', ed.onResize);
    if (ed.ro) ed.ro.disconnect();
    ed = null;
  }

  async function renderItem(projectId, itemId, kind, parentId) {
    const p = await Store.getProject(projectId);
    let item, isNew = !itemId;
    if (itemId) item = await Store.getItem(itemId);
    if (!item) {
      isNew = true;
      item = { id: uid(), projectId, kind: kind === 'multi' ? 'multi' : 'single', parentId: parentId || null, name: '', photo: null, imgW: 0, imgH: 0, marks: [], notes: '', created: Date.now() };
      if (item.kind === 'multi') item.areas = [];
    }
    if (kindOf(item) === 'multi' && !item.areas) item.areas = [];
    const existing = await Store.items(projectId);
    const label = isNew ? '' : labelFor(existing, item.id);
    const parent = item.parentId ? existing.find(x => x.id === item.parentId) : null;
    setTop(p.name + ' — ' + (label ? 'Item ' + label : 'New ' + (item.kind === 'multi' ? 'multiple items' : 'item')) + (parent ? ' (' + parent.name + ')' : ''), true);

    ed = {
      p, item, isNew, itemNo: label, stage: isNew ? 'photo' : 'notes', tool: null, color: MARK_COLORS[0],
      selected: -1, drag: null, img: null, dirty: false, fit: null,
      area: kindOf(item) === 'multi' ? (item.areas.length ? 0 : -1) : -1, placing: false
    };
    if (ed.area >= 0) { ed.color = areaColor(0); ed.tool = 'line'; }

    app.innerHTML =
      '<div class="editor">' +
      '<div class="photo-pane" id="pane">' +
      '<div class="photo-empty" id="photoEmpty"><div style="font-size:60px">📷</div><h2 style="color:#fff">' + (item.kind === 'multi' ? 'Multiple items: take a photo' : 'Take a photo of the item') + '</h2><div>' + (item.kind === 'multi' ? 'Take one photo that shows all the items you will measure.' : 'A photo is required for every survey item.') + '</div><button class="btn btn-primary" id="takePhoto">Take Photo</button></div>' +
      '<canvas id="cv" class="hidden"></canvas>' +
      '<div class="float-bar hidden" id="floatBar"></div>' +
      '</div>' +
      '<div class="side-pane" id="side"></div></div>';

    $('#takePhoto').onclick = () => takePhoto();
    ed.onResize = () => layoutCanvas();
    window.addEventListener('resize', ed.onResize);
    if (window.ResizeObserver) { ed.ro = new ResizeObserver(() => layoutCanvas()); ed.ro.observe($('#pane')); }
    setupCanvasInput();

    leaveGuard = async () => {
      if (!ed || !ed.dirty) return true;
      return confirmBox(ed.isNew ? 'Discard this item?' : 'Discard changes?', ed.isNew ? 'This item has not been saved. Leave and discard it?' : 'You have unsaved changes to this item. Leave without saving?', 'Discard', 'Keep Editing', true);
    };

    if (item.photo) await loadPhoto(item.photo);
    renderSide();
  }

  const isMulti = () => !!ed && kindOf(ed.item) === 'multi';
  const area = () => (isMulti() && ed.area >= 0) ? ed.item.areas[ed.area] : null;
  const NO_MARKS = [];
  function curMarks() { if (isMulti()) { const a = area(); return a ? a.marks : NO_MARKS; } return ed.item.marks; }
  function allMarks(it) { return kindOf(it) === 'multi' ? (it.areas || []).flatMap(a => a.marks) : (it.marks || []); }
  function startPlacing() {
    if (!finishPending()) return;
    ed.placing = true; ed.area = -1; ed.selected = -1;
    renderSide(); draw();
    toast('Tap the area of the photo you are going to measure.');
  }

  function renderSide() {
    const side = $('#side'); if (!side || !ed) return;
    const it = ed.item, st = ed.stage, multi = isMulti(), tgt = multi ? area() : it;
    let h = '';
    h += '<div class="card"><div class="item-name-display"><span>' + (it.name ? esc(it.name) : '<span style="color:#999">' + (multi ? 'Multiple items' : 'New item') + '</span>') + '</span>' +
      (it.name ? '<button class="btn btn-secondary" id="renameBtn">Rename</button>' : '') + '</div>' +
      (it.photo ? '<button class="btn btn-ghost" id="retakeBtn" style="padding:6px 0;min-height:0">↻ Retake photo</button>' : '') + '</div>';

    if (multi && st !== 'photo') {
      h += '<div class="card"><b>Items in this photo</b>' +
        (it.areas.length ? '<div class="areas">' + it.areas.map((a, i) => '<button class="area-chip' + (i === ed.area ? ' active' : '') + '" data-area="' + i + '" style="--c:' + areaColor(i) + '"><span class="dot">' + letter(i) + '</span><span class="dt">' + esc(dimText(a)) + '</span></button>').join('') + '</div>' : '') +
        (ed.placing ? '<div class="hint place-hint">👆 Tap the area of the photo you are going to measure.</div>' + (it.areas.length ? '<button class="btn btn-secondary btn-block" id="cancelPlace">Cancel</button>' : '')
          : (!it.areas.length ? '<button class="btn btn-primary btn-block" id="selectArea" style="margin-top:10px">📍 Select Item in Photo</button>' : '')) + '</div>';
    }
    const canMark = (st === 'mark' || st === 'notes') && (!multi || (tgt && !ed.placing));
    if (canMark) {
      h += '<div class="card"><b>' + (multi ? 'Measure item ' + letter(ed.area) : 'Measurement marks') + '</b><div class="tools" style="margin-top:10px">' +
        '<button class="tool' + (ed.tool === 'line' ? ' active' : '') + '" data-tool="line">📏 Draw Line</button>' +
        '<button class="tool' + (ed.tool === 'text' ? ' active' : '') + '" data-tool="text">🔤 Text</button></div>' +
        (multi ? '' : '<div class="colors">' + MARK_COLORS.map(c => '<button class="swatch' + (c === ed.color ? ' active' : '') + '" data-color="' + c + '" style="background:' + c + '"></button>').join('') + '</div>') +
        '<div class="hint">' + toolHint() + '</div></div>';
    }
    if (st === 'mark' && canMark) {
      h += '<div class="actions"><button class="btn btn-primary btn-block" id="doneMarks">Done Marking → Notes</button></div>';
    }
    if (st === 'notes' && canMark) {
      h += '<div class="card"><b>Size' + (multi ? ' of item ' + letter(ed.area) : '') + '</b> <span style="color:#777;font-weight:400">(for the summary table)</span>' +
        '<div class="dims"><label>Width<input type="text" id="dimW" value="' + esc(tgt.width || '') + '" placeholder="e.g. 96&quot;"></label>' +
        '<label>Height<input type="text" id="dimH" value="' + esc(tgt.height || '') + '" placeholder="e.g. 60&quot;"></label></div></div>';
      h += '<div class="card"><b>Notes' + (multi ? ' for item ' + letter(ed.area) : '') + '</b> <span style="color:#777;font-weight:400">(optional)</span>' +
        '<div class="input-mic"><textarea id="notes" rows="' + (multi ? 3 : 5) + '" placeholder="Unique features, materials, mounting, access, power…">' + esc(tgt.notes || '') + '</textarea>' + micHTML('notes') + '</div></div>';
    }
    if (st === 'notes' && (!multi || it.areas.length)) {
      h += '<div class="actions">' +
        (multi ? '<button class="btn btn-primary btn-block" id="nextArea">📍 Select Next Item in Photo</button>' +
                 '<button class="btn btn-secondary btn-block" id="finish">Finish</button>' +
                 '<button class="btn btn-secondary btn-block" id="saveNext">Save and Create Next Item</button>' +
                 (tgt && !ed.placing ? '<button class="btn btn-ghost" id="delArea">Delete item ' + letter(ed.area) + '</button>' : '')
               : '<button class="btn btn-primary btn-block" id="saveNext">Save and Create Next Item</button>' +
                 '<button class="btn btn-secondary btn-block" id="finish">Finish</button>') +
        (!ed.isNew ? '<button class="btn btn-ghost" id="delItem">Delete ' + (multi ? 'this whole photo' : 'this item') + '</button>' : '') +
        '</div>';
    }
    side.innerHTML = h;
    wireMics(side);

    const q = (s) => side.querySelector(s);
    if (q('#renameBtn')) q('#renameBtn').onclick = askName;
    if (q('#retakeBtn')) q('#retakeBtn').onclick = async () => {
      const has = multi ? it.areas.length : it.marks.length;
      if (has && !(await confirmBox('Retake photo?', multi ? 'Retaking the photo removes the items you selected and their measurements.' : 'Retaking the photo removes the measurement marks on this item.', 'Retake', 'Cancel'))) return;
      takePhoto(true);
    };
    side.querySelectorAll('[data-area]').forEach(b => b.onclick = () => {
      const i = +b.dataset.area; if (i === ed.area && !ed.placing) return;
      if (!finishPending()) return;
      ed.area = i; ed.placing = false; ed.selected = -1; ed.color = areaColor(i); ed.tool = ed.tool || 'line';
      if (ed.stage !== 'mark') ed.stage = 'notes';
      renderSide(); draw();
    });
    if (q('#selectArea')) q('#selectArea').onclick = () => startPlacing();
    if (q('#nextArea')) q('#nextArea').onclick = () => { if (!finishPending()) return; ed.stage = 'mark'; startPlacing(); };
    if (q('#cancelPlace')) q('#cancelPlace').onclick = () => { ed.placing = false; ed.area = it.areas.length - 1; ed.stage = 'notes'; ed.color = areaColor(ed.area); renderSide(); draw(); };
    if (q('#delArea')) q('#delArea').onclick = async () => {
      if (!(await confirmBox('Delete item ' + letter(ed.area) + '?', 'Remove item ' + letter(ed.area) + ' and its measurements from this photo?', 'Delete', 'Cancel', true))) return;
      it.areas.splice(ed.area, 1);
      it.areas.forEach((a, i) => a.marks.forEach(m => { m.color = areaColor(i); }));
      ed.area = it.areas.length ? Math.min(ed.area, it.areas.length - 1) : -1; ed.selected = -1; ed.dirty = true;
      if (ed.area >= 0) ed.color = areaColor(ed.area);
      renderSide(); draw();
    };
    side.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { if (!finishPending()) return; ed.tool = b.dataset.tool; ed.selected = -1; renderSide(); draw(); });
    side.querySelectorAll('[data-color]').forEach(b => b.onclick = () => {
      ed.color = b.dataset.color;
      if (ed.selected >= 0 && curMarks()[ed.selected]) { curMarks()[ed.selected].color = ed.color; ed.dirty = true; draw(); }
      renderSide();
    });
    if (q('#doneMarks')) q('#doneMarks').onclick = async () => {
      if (!finishPending()) return;
      ed.selected = -1; draw(); updateFloat();
      await infoBox('Notes', 'Make note of any unique features of the surveyed item' + (multi ? ' ' + letter(ed.area) : '') + '.');
      guessDims(tgt);
      ed.stage = 'notes'; renderSide();
      const n = $('#notes'); if (n) n.focus();
    };
    if (q('#dimW')) q('#dimW').addEventListener('input', (e) => { tgt.width = e.target.value; ed.dirty = true; refreshChips(); });
    if (q('#dimH')) q('#dimH').addEventListener('input', (e) => { tgt.height = e.target.value; ed.dirty = true; refreshChips(); });
    if (q('#notes')) q('#notes').addEventListener('input', (e) => { tgt.notes = e.target.value; ed.dirty = true; });
    if (q('#saveNext')) q('#saveNext').onclick = () => saveItem(true);
    if (q('#finish')) q('#finish').onclick = () => saveItem(false);
    if (q('#delItem')) q('#delItem').onclick = async () => {
      if (await confirmBox(multi ? 'Delete this photo?' : 'Delete item?', 'Delete "' + it.name + '"' + (multi ? ' and all ' + it.areas.length + ' item(s) measured in it' : '') + ' from this survey? This cannot be undone.', 'Delete', 'Cancel', true)) {
        await Store.deleteItem(it.id); Backup.markDirty(it.projectId); ed.dirty = false; toast('Item deleted'); go({ name: 'project', id: ed.p.id });
      }
    };
  }
  function refreshChips() {
    if (!isMulti()) return;
    document.querySelectorAll('.area-chip .dt').forEach((el, i) => { const a = ed.item.areas[i]; if (a) el.textContent = dimText(a); });
  }
  // Fill Width/Height from text labels like 96" W or H: 60" if the fields are empty
  function guessDims(it) {
    if (!it) return;
    for (const m of it.marks || []) {
      if (m.type !== 'text') continue;
      const t = m.text.trim();
      let x;
      if (!it.width && (x = t.match(/^(?:w(?:idth)?\s*[:=]?\s*)(.+)$/i) || t.match(/^(.+?)\s*(?:w|wide|width)\.?$/i))) it.width = x[1].trim();
      else if (!it.height && (x = t.match(/^(?:h(?:eight)?\s*[:=]?\s*)(.+)$/i) || t.match(/^(.+?)\s*(?:h|high|tall|height)\.?$/i))) it.height = x[1].trim();
    }
  }
  function toolHint() {
    if (ed.tool === 'line') return 'Tap or drag on the photo to draw a line. Drag the round handles to adjust each end, then tap <b>Set Line</b>. Tap a set line to adjust or delete it.';
    if (ed.tool === 'text') return 'Tap the photo where you want a label (e.g. 48" W). Drag a label to move it; tap it to edit or delete.';
    return 'Pick <b>Draw Line</b> or <b>Text</b> to mark the photo.';
  }

  // returns false (and nags) if a line is still waiting for Set Line
  function finishPending() {
    const i = curMarks().findIndex(m => m.type === 'line' && !m.set);
    if (i < 0) return true;
    ed.selected = i; draw(); updateFloat();
    toast('Tap "Set Line" to lock in your line first (or delete it).');
    return false;
  }

  async function askName() {
    const v = await promptText({
      title: isMulti() ? 'Name this photo' : 'Name this item', message: isMulti() ? 'What does this photo show?' : 'What is the item in the photo?', value: ed.item.name,
      placeholder: isMulti() ? 'e.g. Bank of windows — lobby' : 'e.g. Monument sign — north entrance', okLabel: 'Save Name', cancel: ed.item.name ? 'Cancel' : null
    });
    if (v) { ed.item.name = v; ed.dirty = true; renderSide(); }
    return v;
  }

  // ---- photo ----
  function takePhoto(retake) {
    const input = $('#photoInput');
    input.value = '';
    input.onchange = async () => {
      const f = input.files && input.files[0]; if (!f) return;
      const b = busy('Loading photo…');
      try {
        const dataUrl = await shrinkPhoto(f);
        ed.item.photo = dataUrl; ed.item.marks = []; ed.selected = -1; ed.dirty = true;
        if (isMulti()) { ed.item.areas = []; ed.area = -1; ed.placing = false; }
        await loadPhoto(dataUrl);
      } catch (e) { b.close(); infoBox('Photo problem', 'That photo could not be loaded. Please try again.'); return; }
      b.close();
      if (retake) { renderSide(); return; }
      // forced flow: name -> marks prompt
      if (!ed.item.name) { while (!(await askName())) { /* name is required */ } }
      ed.stage = 'mark';
      if (isMulti()) {
        await modal({
          title: 'Multiple items',
          body: '<p>Tap <b>Select Item in Photo</b>, then tap the first area of the photo you are going to measure. Each item gets its own letter, lines, size and notes.</p>',
          buttons: [{ label: '📍 Select Item in Photo', cls: 'btn-primary', value: true }]
        });
        ed.tool = 'line';
        startPlacing();
        return;
      }
      const choice = await modal({
        title: 'Measurements',
        body: '<p>Add measurement marks to the item in the photo.</p><div class="choice-row">' +
          '<button class="btn btn-primary" data-pick="line"><span class="ico">📏</span>Draw Measurement Line</button>' +
          '<button class="btn btn-secondary" data-pick="text"><span class="ico">🔤</span>Text</button></div>',
        buttons: [],
        onOpen: (el, close) => el.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => close(b.dataset.pick))
      });
      ed.tool = choice || 'line';
      renderSide(); draw();
    };
    input.click();
  }
  function shrinkPhoto(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        let w = im.naturalWidth, h = im.naturalHeight;
        const k = Math.min(1, MAX_PHOTO / Math.max(w, h));
        w = Math.round(w * k); h = Math.round(h * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        res(c.toDataURL('image/jpeg', 0.88));
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
      im.src = url;
    });
  }
  function loadPhoto(src) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => {
        if (!ed) return res();
        ed.img = im; ed.item.imgW = im.naturalWidth; ed.item.imgH = im.naturalHeight;
        $('#photoEmpty').classList.add('hidden'); $('#cv').classList.remove('hidden');
        layoutCanvas(); res();
      };
      im.onerror = rej; im.src = src;
    });
  }

  // ---- canvas geometry ----
  function layoutCanvas() {
    if (!ed || !ed.img) return;
    const cv = $('#cv'), pane = $('#pane'); if (!cv || !pane) return;
    const W = pane.clientWidth, H = pane.clientHeight, dpr = window.devicePixelRatio || 1;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const iw = ed.item.imgW, ih = ed.item.imgH;
    const s = Math.min(W / iw, H / ih);
    ed.fit = { W, H, dpr, s, ox: (W - iw * s) / 2, oy: (H - ih * s) / 2 };
    draw();
  }
  const toScreen = (x, y) => [ed.fit.ox + x * ed.item.imgW * ed.fit.s, ed.fit.oy + y * ed.item.imgH * ed.fit.s];
  const toNorm = (sx, sy) => [clamp01((sx - ed.fit.ox) / (ed.item.imgW * ed.fit.s)), clamp01((sy - ed.fit.oy) / (ed.item.imgH * ed.fit.s))];
  const clamp01 = (v) => Math.max(0, Math.min(1, v));

  // Shared renderer for screen + PDF. map(x,y)->[px,py]; unit = px per image-px.
  function drawMarks(ctx, marks, map, imgW, imgH, unit, opts = {}) {
    const base = Math.max(imgW, imgH);
    const lw = Math.max(2, base * 0.0045 * unit);
    const cap = base * 0.022 * unit;
    marks.forEach((m, i) => {
      const sel = opts.selected === i;
      if (m.type === 'line') {
        const [x1, y1] = map(m.x1, m.y1), [x2, y2] = map(m.x2, m.y2);
        const segs = [[x1, y1, x2, y2]];
        if (m.set) {
          const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
          const px = -dy / L * cap, py = dx / L * cap;
          segs.push([x1 - px, y1 - py, x1 + px, y1 + py], [x2 - px, y2 - py, x2 + px, y2 + py]);
        }
        ctx.lineCap = 'round';
        // dark halo for visibility on any photo
        ctx.strokeStyle = isLight(m.color) ? 'rgba(0,0,0,.65)' : 'rgba(255,255,255,.85)';
        ctx.lineWidth = lw + Math.max(2, lw * 0.9);
        segs.forEach(s => { ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.stroke(); });
        ctx.strokeStyle = m.color; ctx.lineWidth = lw;
        if (!m.set) ctx.setLineDash([lw * 3, lw * 2]);
        segs.forEach(s => { ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.stroke(); });
        ctx.setLineDash([]);
        if (opts.editing && (!m.set || sel)) {
          [[x1, y1], [x2, y2]].forEach(([hx, hy]) => {
            // small see-through ring; the touch area stays large (HANDLE_R)
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,.95)';
            ctx.beginPath(); ctx.arc(hx, hy, 8, 0, Math.PI * 2); ctx.stroke();
            ctx.lineWidth = 1.5; ctx.strokeStyle = BRAND.red;
            ctx.beginPath(); ctx.arc(hx, hy, 8, 0, Math.PI * 2); ctx.stroke();
          });
        }
        if (opts.editing && sel && m.set) {
          ctx.lineWidth = 2; ctx.strokeStyle = '#00A3FF'; ctx.setLineDash([6, 5]);
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.setLineDash([]);
        }
      } else if (m.type === 'text') {
        const fs = base * 0.034 * (m.size || 1) * unit;
        ctx.font = '700 ' + fs + 'px "Helvetica Neue", Roboto, Arial, sans-serif';
        ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
        let [tx, ty] = map(m.x, m.y);
        const tw = ctx.measureText(m.text).width, pad = fs * 0.35;
        // keep the whole label on the photo
        const [lx, ly] = map(0, 0), [rx, ry] = map(1, 1);
        tx = Math.max(lx + tw / 2 + pad, Math.min(rx - tw / 2 - pad, tx));
        ty = Math.max(ly + fs / 2 + pad, Math.min(ry - fs / 2 - pad, ty));
        const bx = tx - tw / 2 - pad, by = ty - fs / 2 - pad * 0.7, bw = tw + pad * 2, bh = fs + pad * 1.4;
        ctx.fillStyle = isLight(m.color) ? 'rgba(0,0,0,.72)' : 'rgba(255,255,255,.88)';
        roundRect(ctx, bx, by, bw, bh, fs * 0.25); ctx.fill();
        ctx.fillStyle = m.color; ctx.fillText(m.text, tx, ty + fs * 0.04);
        m._box = opts.editing ? [bx, by, bw, bh] : m._box;
        if (opts.editing && sel) { ctx.lineWidth = 3; ctx.strokeStyle = '#00A3FF'; ctx.setLineDash([6, 5]); roundRect(ctx, bx - 4, by - 4, bw + 8, bh + 8, 8); ctx.stroke(); ctx.setLineDash([]); }
      }
    });
  }
  // Lettered markers for the items in a Multiple Items photo
  function markerRadius(imgW, imgH, unit) { return Math.max(11, Math.max(imgW, imgH) * 0.026 * unit); }
  function drawAreaMarkers(ctx, it, map, imgW, imgH, unit, active) {
    const r = markerRadius(imgW, imgH, unit);
    (it.areas || []).forEach((a, i) => {
      const [x, y] = map(a.x, a.y), c = areaColor(i), dark = isLight(c);
      if (i === active) {
        ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(2, r * 0.18); ctx.strokeStyle = '#fff'; ctx.setLineDash([r * 0.45, r * 0.3]); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill();
      ctx.lineWidth = Math.max(2, r * 0.16); ctx.strokeStyle = dark ? '#111' : '#fff'; ctx.stroke();
      ctx.fillStyle = dark ? '#111' : '#fff'; ctx.font = '800 ' + (r * 1.15) + 'px "Helvetica Neue", Roboto, Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(letter(i), x, y + r * 0.06);
    });
  }
  // All marks of an item (single or multiple), for thumbnails and the PDF
  function drawItemMarks(ctx, it, map, imgW, imgH, unit) {
    if (kindOf(it) === 'multi') {
      (it.areas || []).forEach(a => drawMarks(ctx, a.marks, map, imgW, imgH, unit, {}));
      drawAreaMarkers(ctx, it, map, imgW, imgH, unit, -1);
    } else drawMarks(ctx, it.marks || [], map, imgW, imgH, unit, {});
  }
  function isLight(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function draw() {
    if (!ed || !ed.img || !ed.fit) return;
    const cv = $('#cv'), ctx = cv.getContext('2d'), f = ed.fit;
    ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
    ctx.clearRect(0, 0, f.W, f.H);
    ctx.drawImage(ed.img, f.ox, f.oy, ed.item.imgW * f.s, ed.item.imgH * f.s);
    if (isMulti()) {
      ed.item.areas.forEach((a, i) => drawMarks(ctx, a.marks, toScreen, ed.item.imgW, ed.item.imgH, f.s, i === ed.area ? { editing: true, selected: ed.selected } : {}));
      drawAreaMarkers(ctx, ed.item, toScreen, ed.item.imgW, ed.item.imgH, f.s, ed.area);
    } else {
      drawMarks(ctx, ed.item.marks, toScreen, ed.item.imgW, ed.item.imgH, f.s, { editing: true, selected: ed.selected });
    }
    updateFloat();
  }

  function updateFloat() {
    const bar = $('#floatBar'); if (!bar || !ed) return;
    const m = curMarks()[ed.selected];
    if (!m) { bar.classList.add('hidden'); bar.innerHTML = ''; bar.dataset.sig = ''; return; }
    let h = '';
    if (m.type === 'line' && !m.set) h = '<button class="btn btn-primary" data-act="set">✓ Set Line</button><button class="btn btn-secondary" data-act="del">Delete</button>';
    else if (m.type === 'line') h = '<button class="btn btn-secondary" data-act="adjust">Adjust</button><button class="btn btn-secondary" data-act="del">Delete</button><button class="btn btn-primary" data-act="done">Done</button>';
    else h = '<button class="btn btn-secondary" data-act="edit">Edit Text</button><button class="btn btn-secondary" data-act="bigger">A+</button><button class="btn btn-secondary" data-act="smaller">A−</button><button class="btn btn-secondary" data-act="del">Delete</button><button class="btn btn-primary" data-act="done">Done</button>';
    if (bar.dataset.sig === h) { bar.classList.remove('hidden'); return; }
    bar.dataset.sig = h; bar.innerHTML = h; bar.classList.remove('hidden');
    bar.querySelectorAll('[data-act]').forEach(b => b.onclick = async (e) => {
      e.stopPropagation();
      const mk = curMarks()[ed.selected]; if (!mk) return;
      const a = b.dataset.act;
      if (a === 'set') { mk.set = true; ed.selected = -1; }
      else if (a === 'adjust') { mk.set = false; }
      else if (a === 'del') {
        const what = mk.type === 'text' ? 'label "' + mk.text + '"' : 'measurement line';
        if (!(await confirmBox('Delete ' + (mk.type === 'text' ? 'label' : 'line') + '?', 'Delete this ' + what + ' from the photo?', 'Delete', 'Cancel', true))) return;
        curMarks().splice(ed.selected, 1); ed.selected = -1;
      }
      else if (a === 'done') { ed.selected = -1; }
      else if (a === 'bigger') { mk.size = Math.min(3, (mk.size || 1) * 1.25); }
      else if (a === 'smaller') { mk.size = Math.max(0.4, (mk.size || 1) / 1.25); }
      else if (a === 'edit') { const v = await promptText({ title: 'Edit label', value: mk.text }); if (v) mk.text = v; }
      ed.dirty = true; draw();
    });
  }

  function markerHit(sx, sy) {
    if (!isMulti()) return -1;
    const r = markerRadius(ed.item.imgW, ed.item.imgH, ed.fit.s) + 10;
    for (let i = ed.item.areas.length - 1; i >= 0; i--) {
      const [x, y] = toScreen(ed.item.areas[i].x, ed.item.areas[i].y);
      if (Math.hypot(sx - x, sy - y) < r) return i;
    }
    return -1;
  }
  function hitTest(sx, sy) {
    const marks = curMarks();
    // handles of editable lines first
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i];
      if (m.type === 'line' && (!m.set || ed.selected === i)) {
        const [x1, y1] = toScreen(m.x1, m.y1), [x2, y2] = toScreen(m.x2, m.y2);
        if (Math.hypot(sx - x1, sy - y1) < HANDLE_R) return { i, part: 'p1' };
        if (Math.hypot(sx - x2, sy - y2) < HANDLE_R) return { i, part: 'p2' };
      }
    }
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i];
      if (m.type === 'text' && m._box) {
        const [bx, by, bw, bh] = m._box;
        if (sx >= bx - 8 && sx <= bx + bw + 8 && sy >= by - 8 && sy <= by + bh + 8) return { i, part: 'body' };
      } else if (m.type === 'line') {
        const [x1, y1] = toScreen(m.x1, m.y1), [x2, y2] = toScreen(m.x2, m.y2);
        if (distSeg(sx, sy, x1, y1, x2, y2) < 20) return { i, part: 'body' };
      }
    }
    return null;
  }
  function distSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy;
    let t = L2 ? ((px - x1) * dx + (py - y1) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function setupCanvasInput() {
    const cv = $('#cv');
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', async (e) => {
      if (!ed || !ed.img || ed.stage === 'photo') return;
      e.preventDefault(); cv.setPointerCapture(e.pointerId);
      const [sx, sy] = pos(e);
      if (isMulti()) {
        if (ed.placing) {
          const [nx, ny] = toNorm(sx, sy);
          ed.item.areas.push({ id: uid(), x: nx, y: ny, marks: [], width: '', height: '', notes: '' });
          ed.area = ed.item.areas.length - 1; ed.placing = false; ed.stage = 'mark'; ed.tool = 'line'; ed.color = areaColor(ed.area); ed.dirty = true;
          renderSide(); draw();
          toast('Item ' + letter(ed.area) + ' selected. Draw its width and height lines.');
          return;
        }
        const mi = markerHit(sx, sy);
        if (mi >= 0 && mi !== ed.area) {
          if (!finishPending()) return;
          ed.area = mi; ed.selected = -1; ed.color = areaColor(mi); ed.tool = ed.tool || 'line'; if (ed.stage !== 'mark') ed.stage = 'notes';
          renderSide(); draw(); return;
        }
        if (!area()) { toast(ed.item.areas.length ? 'Tap a letter to pick an item, or Select Next Item in Photo.' : 'Tap "Select Item in Photo" first.'); return; }
      }
      const marks = curMarks();
      const pending = marks.findIndex(m => m.type === 'line' && !m.set);
      const hit = hitTest(sx, sy);

      if (pending >= 0 && !(hit && hit.i === pending)) {
        // something else touched while a line is unset
        ed.selected = pending; draw();
        toast('Tap "Set Line" to lock in this line (or Delete it).');
        return;
      }
      if (hit) {
        const m = marks[hit.i];
        if (ed.selected !== hit.i) { ed.selected = hit.i; if (m.color) ed.color = m.color; renderSide(); }
        ed.drag = { i: hit.i, part: hit.part, sx, sy, moved: false, orig: JSON.parse(JSON.stringify(m)) };
        draw(); return;
      }
      ed.selected = -1;
      if (ed.tool === 'line') {
        const [nx, ny] = toNorm(sx, sy);
        marks.push({ type: 'line', x1: nx, y1: ny, x2: nx, y2: ny, color: ed.color, set: false });
        ed.selected = marks.length - 1;
        ed.drag = { i: ed.selected, part: 'p2', sx, sy, moved: false, isNew: true };
        ed.dirty = true; draw(); return;
      }
      if (ed.tool === 'text') {
        draw();
        const [nx, ny] = toNorm(sx, sy);
        const v = await promptText({ title: 'Add label', message: 'Type the measurement or note to place on the photo.', placeholder: 'e.g. 48" W  or  36" H', okLabel: 'Add' });
        if (v) { marks.push({ type: 'text', x: nx, y: ny, text: v, color: ed.color, size: 1 }); ed.selected = marks.length - 1; ed.dirty = true; }
        draw(); return;
      }
      draw();
      toast('Choose Draw Line or Text first.');
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ed || !ed.drag) return;
      const [sx, sy] = pos(e), d = ed.drag, m = curMarks()[d.i]; if (!m) return;
      if (Math.hypot(sx - d.sx, sy - d.sy) > 6) d.moved = true;
      if (!d.moved) return;
      const [nx, ny] = toNorm(sx, sy);
      if (d.part === 'p1') { m.x1 = nx; m.y1 = ny; }
      else if (d.part === 'p2') { m.x2 = nx; m.y2 = ny; }
      else if (d.part === 'body' && (m.type === 'text' || !m.set)) {
        const ddx = (sx - d.sx) / (ed.item.imgW * ed.fit.s), ddy = (sy - d.sy) / (ed.item.imgH * ed.fit.s);
        if (m.type === 'text') { m.x = clamp01(d.orig.x + ddx); m.y = clamp01(d.orig.y + ddy); }
        else { m.x1 = clamp01(d.orig.x1 + ddx); m.y1 = clamp01(d.orig.y1 + ddy); m.x2 = clamp01(d.orig.x2 + ddx); m.y2 = clamp01(d.orig.y2 + ddy); }
      }
      ed.dirty = true; draw();
    });
    const end = () => {
      if (!ed || !ed.drag) return;
      const d = ed.drag, m = curMarks()[d.i];
      if (d.isNew && m) {
        const [x1, y1] = toScreen(m.x1, m.y1), [x2, y2] = toScreen(m.x2, m.y2);
        if (Math.hypot(x2 - x1, y2 - y1) < 30) {
          // a simple tap: drop a default-length horizontal line centred on the tap
          const half = 0.12 * ed.item.imgW * ed.fit.s;
          const [ax, ay] = toNorm(x1 - half, y1), [bx] = toNorm(x1 + half, y1);
          m.x1 = ax; m.y1 = ay; m.x2 = bx; m.y2 = ay;
        }
      }
      ed.drag = null; draw();
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  // ---- save ----
  const saveItem = once(saveItemNow);
  async function saveItemNow(next) {
    const it = ed.item;
    if (!it.photo) { infoBox('Photo required', 'Take a photo of the item first.'); return; }
    if (!it.name) { if (!(await askName())) return; }
    if (!finishPending()) return;
    const multi = isMulti();
    if (multi && !it.areas.length) { infoBox('Select an item in the photo', 'Tap "Select Item in Photo" and measure at least one item before saving.'); return; }
    const tgt = multi ? area() : it;
    if (tgt) {
      const n = $('#notes'); if (n) tgt.notes = n.value.trim();
      const dw = $('#dimW'), dh = $('#dimH');
      if (dw) tgt.width = dw.value.trim();
      if (dh) tgt.height = dh.value.trim();
    }
    const b = busy('Saving…');
    try {
      allMarks(it).forEach(m => delete m._box);
      if (ed.isNew) {
        const ex = await Store.items(it.projectId);
        it.seq = ex.length ? Math.max(...ex.map(x => x.seq || 0)) + 1 : 1;
      }
      it.thumb = await composite(it, 640, 0.8);
      it.updated = Date.now();
      await Store.putItem(it);
      Backup.markDirty(it.projectId);
    } catch (e) {
      b.close(); infoBox('Could not save', 'Something went wrong saving this item: ' + e.message); return;
    }
    b.close();
    ed.dirty = false;
    toast('Saved "' + it.name + '"');
    const pid = it.projectId;
    if (next) {
      const parent = it.parentId ? await Store.getItem(it.parentId) : null;
      const picked = await chooseNewItem(pid, parent ? parent.id : null, parent && parent.name);
      if (!picked) go({ name: 'project', id: pid });
    }
    else go({ name: 'project', id: pid, askPhotos: true });
  }

  // Render photo + marks into a JPEG data URL, longest side = maxSide
  function composite(it, maxSide, q = 0.85) {
    return new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, maxSide / Math.max(im.naturalWidth, im.naturalHeight));
        const w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(im, 0, 0, w, h);
        drawItemMarks(ctx, it, (x, y) => [x * w, y * h], im.naturalWidth, im.naturalHeight, k);
        res({ url: c.toDataURL('image/jpeg', q), w, h }.url);
      };
      im.onerror = () => rej(new Error('photo could not be read'));
      im.src = it.photo;
    });
  }
  function compositeSized(it, maxSide, q) {
    return composite(it, maxSide, q).then(url => new Promise(res => { const i = new Image(); i.onload = () => res({ url, w: i.naturalWidth, h: i.naturalHeight }); i.src = url; }));
  }

  // ---------- PDF ----------
  let logoCache = null;
  function logoData() {
    if (logoCache) return Promise.resolve(logoCache);
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(im, 0, 0);
        logoCache = { url: c.toDataURL('image/jpeg', 0.92), w: im.naturalWidth, h: im.naturalHeight }; res(logoCache);
      };
      im.onerror = () => res(null);
      im.src = 'logo.png';
    });
  }

  // Builds the report. progress(msg) is optional.
  async function buildPDF(p, items, progress = () => {}) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
    // The built-in PDF fonts only cover Western characters (WinAnsi). Drop anything else
    // (emoji, symbols) so it doesn't print as garbage; curly quotes, accents, ½, ° etc. are kept.
    const WIN_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
    const SWAP = { '\u2032': "'", '\u2033': '"', '\u2034': "'''", '\u2044': '/', '\u2153': '1/3', '\u2154': '2/3', '\u215B': '1/8', '\u215C': '3/8', '\u215D': '5/8', '\u215E': '7/8',
      '\u2248': '~', '\u2264': '<=', '\u2265': '>=', '\u2212': '-', '\u2011': '-', '\u00A0': ' ', '\u2009': ' ', '\u2713': 'Yes', '\u2714': 'Yes', '\u2717': 'No', '\u2192': '->', '\u2190': '<-' };
    const pdfSafe = (t) => String(t == null ? '' : t).normalize('NFC')
      .replace(/[\u2032\u2033\u2034\u2044\u2153\u2154\u215B-\u215E\u2248\u2264\u2265\u2212\u2011\u00A0\u2009\u2713\u2714\u2717\u2192\u2190]/g, c => SWAP[c])
      .split('').filter(c => c.charCodeAt(0) <= 255 || WIN_EXTRA.includes(c)).join('').replace(/ {2,}/g, '  ');
    const _text = doc.text.bind(doc), _split = doc.splitTextToSize.bind(doc);
    doc.text = (t, ...a) => _text(Array.isArray(t) ? t.map(pdfSafe) : pdfSafe(t), ...a);
    doc.splitTextToSize = (t, ...a) => _split(pdfSafe(t), ...a);
    const PW = 612, PH = 792, M = 40;
    const logo = await logoData();
    const red = [175, 30, 45], gray = [120, 121, 123], ink = [29, 29, 31];

    // Shorten text to fit a width (adds …) and cap wrapped text to a number of lines
    const fitOne = (text, maxW) => {
      let t = String(text || '');
      if (doc.getTextWidth(t) <= maxW) return t;
      while (t.length > 1 && doc.getTextWidth(t + '…') > maxW) t = t.slice(0, -1);
      return t.trimEnd() + '…';
    };
    const capLines = (lines, n, maxW) => {
      if (lines.length <= n) return lines;
      const out = lines.slice(0, n);
      out[n - 1] = fitOne(out[n - 1] + ' …', maxW);
      if (!out[n - 1].endsWith('…')) out[n - 1] += '…';
      return out;
    };
    const headName = (p.client ? p.client + '  —  ' : '') + p.name;
    const outline = buildOutline(items);
    const imgDims = (src) => new Promise(res => { const im = new Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res(null); im.src = src; });
    // Summary rows: headings for parents and multi-item photos, then a row per measurement
    const srows = [];
    const pushItem = (n, level) => {
      if (kindOf(n.it) === 'multi') {
        srows.push({ head: n.label + '.  ' + n.it.name, level, shade: [238, 238, 240] });
        (n.it.areas || []).forEach((a, i) => srows.push({ cells: ['Item ' + n.label + letter(i), a.width || '—', a.height || '—', a.notes || ''], level: level + 1 }));
      } else srows.push({ cells: [n.label + '. ' + n.it.name, n.it.width || '—', n.it.height || '—', n.it.notes || ''], level });
    };
    outline.forEach(n => {
      if (kindOf(n.it) === 'parent') { srows.push({ head: n.label + '.  ' + n.it.name, level: 0, shade: [222, 222, 226], parent: true }); n.children.forEach(c => pushItem(c, 1)); }
      else pushItem(n, 0);
    });
    const measuredCount = srows.filter(r => r.cells).length;
    // Pages in order: each single / multiple item; a parent shows as a heading on its first item's page
    const pages = [];
    outline.forEach(n => {
      if (kindOf(n.it) === 'parent') {
        if (!n.children.length) pages.push({ parentOnly: n });
        n.children.forEach((c, j) => pages.push(Object.assign({ parentNode: j === 0 ? n : null }, c)));
      } else pages.push(n);
    });
    const footer = () => {
      doc.setDrawColor(...red); doc.setLineWidth(1.5); doc.line(M, PH - 46, PW - M, PH - 46);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...gray);
      doc.text(COMPANY_LINE, PW / 2, PH - 32, { align: 'center' });
    };

    // Cover page
    if (logo) { const lw = 300, lh = lw * logo.h / logo.w; doc.addImage(logo.url, 'JPEG', (PW - lw) / 2, 70, lw, lh); }
    let y = 70 + (logo ? 300 * logo.h / logo.w : 0) + 50;
    doc.setFillColor(...red); doc.rect(M, y, PW - 2 * M, 4, 'F'); y += 44;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...red);
    doc.text('SITE SURVEY', PW / 2, y, { align: 'center' }); y += 34;
    doc.setFontSize(26); doc.setTextColor(...ink);
    capLines(doc.splitTextToSize(p.client || p.name, PW - 2 * M - 40), 3, PW - 2 * M - 40).forEach(l => { doc.text(l, PW / 2, y, { align: 'center' }); y += 32; });
    if (p.client) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(19); doc.setTextColor(...gray);
      capLines(doc.splitTextToSize(p.name, PW - 2 * M - 40), 2, PW - 2 * M - 40).forEach(l => { doc.text(l, PW / 2, y - 4, { align: 'center' }); y += 24; });
    }
    y += 20;
    const rows = [['Client', p.client || '—'], ['Project', p.name], ['Date', fmtDate(p.date)], ['Address', p.address || (p.clientType === 'existing' ? 'Existing Client' : '—')], ['Surveyed by', p.surveyor], ['Items surveyed', String(measuredCount)]];
    rows.forEach(([k, v]) => {
      if (y > PH - 100) { footer(); doc.addPage(); y = 70; }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...gray); doc.text(k.toUpperCase(), 130, y);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(13); doc.setTextColor(...ink);
      const lines = capLines(doc.splitTextToSize(v, PW - 270 - M), 3, PW - 270 - M); doc.text(lines, 260, y); y += 22 * Math.max(1, lines.length) + 6;
    });
    y += 16;
    doc.setDrawColor(220); doc.setLineWidth(0.75); doc.line(150, y, PW - 150, y); y += 26;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...red); doc.text('ITEMS', 150, y); y += 20;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5); doc.setTextColor(...ink);
    const coverLine = (text, x) => {
      if (y > PH - 80) {
        footer(); doc.addPage(); y = 70;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...red); doc.text('ITEMS (continued)', 150, y); y += 20;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5); doc.setTextColor(...ink);
      }
      doc.text(fitOne(text, PW - 150 - x), x, y); y += 18;
    };
    outline.forEach(n => {
      const k = kindOf(n.it), cnt = (n.it.areas || []).length;
      coverLine(n.label + '.  ' + n.it.name + (k === 'multi' ? '  (' + cnt + ' items)' : ''), 150);
      n.children.forEach(c => coverLine(c.label + '  ' + c.it.name + (kindOf(c.it) === 'multi' ? '  (' + (c.it.areas || []).length + ' items)' : ''), 172));
    });
    footer();

    // One page per single / multiple item (parents appear as a heading block)
    const pageHead = (right) => {
      if (logo) { const lh = 30, lw = lh * logo.w / logo.h; doc.addImage(logo.url, 'JPEG', M, 26, lw, lh); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...gray);
      doc.text(fitOne(headName, 330), PW - M, 38, { align: 'right' });
      doc.text(fitOne(right, 330), PW - M, 51, { align: 'right' });
      doc.setFillColor(...red); doc.rect(M, 66, PW - 2 * M, 3, 'F');
    };
    const parentBlock = async (pn, yy) => {
      const g = pn.it, bw = 130, bh = 96, tx = M + bw + 26, tw = PW - M - tx - 12;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5);
      const desc = g.notes ? capLines(doc.splitTextToSize(g.notes, tw), 8, tw) : [];
      const h = Math.max(bh + 16, 52 + desc.length * 13 + 12);
      doc.setFillColor(246, 246, 247); doc.rect(M, yy, PW - 2 * M, h, 'F');
      doc.setFillColor(...red); doc.rect(M, yy, 4, h, 'F');
      const src = g.thumb || g.photo;
      if (src) {
        const d = await imgDims(src);
        if (d) { const k = Math.min(bw / d.w, bh / d.h), w = d.w * k, hh = d.h * k; doc.addImage(src, 'JPEG', M + 12 + (bw - w) / 2, yy + 8 + (bh - hh) / 2, w, hh); }
      }
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...red); doc.text('PARENT ITEM ' + pn.label, tx, yy + 22);
      doc.setFontSize(14); doc.setTextColor(...ink); doc.text(doc.splitTextToSize(g.name, tw)[0], tx, yy + 40);
      if (desc.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(70, 70, 72); doc.text(desc, tx, yy + 58, { lineHeightFactor: 1.24 }); }
      return yy + h + 18;
    };
    // small table of the items inside a Multiple Items photo
    const aCols = [{ h: 'Item', w: 74 }, { h: 'Width', w: 84 }, { h: 'Height', w: 84 }, { h: 'Notes', w: PW - 2 * M - 242 }];
    const areaRows = (node) => (node.it.areas || []).map((a, i) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      const cells = [node.label + letter(i), a.width || '—', a.height || '—', a.notes || ''];
      const wrapped = cells.map((t, k) => k === 3 ? doc.splitTextToSize(String(t), aCols[k].w - 12) : capLines(doc.splitTextToSize(String(t), aCols[k].w - 12), 3, aCols[k].w - 12));
      return { i, wrapped, h: Math.max(...wrapped.map(w => w.length)) * 12.5 + 12 };
    });

    for (let pi = 0; pi < pages.length; pi++) {
      const pg = pages[pi];
      progress('Adding page ' + (pi + 1) + ' of ' + pages.length + '…');
      doc.addPage();
      if (pg.parentOnly) {
        pageHead('Parent item ' + pg.parentOnly.label);
        await parentBlock(pg.parentOnly, 90);
        footer(); continue;
      }
      const it = pg.it, multi = kindOf(it) === 'multi';
      pageHead('Item ' + pg.label);
      let yy = 90;
      if (pg.parentNode) yy = await parentBlock(pg.parentNode, yy);
      yy += 6;
      doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ink);
      const title = capLines(doc.splitTextToSize(pg.label + '.  ' + it.name, PW - 2 * M), 3, PW - 2 * M);
      doc.text(title, M, yy); yy += 22 * title.length + 6;
      if (!multi && (it.width || it.height)) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(12); doc.setTextColor(...gray);
        doc.text(fitOne('Width: ' + (it.width || '—') + '     Height: ' + (it.height || '—'), PW - 2 * M), M, yy - 4); yy += 14;
      }

      doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5);
      const notesLines = !multi && it.notes ? doc.splitTextToSize(it.notes, PW - 2 * M) : [];
      const notesH = notesLines.length ? Math.min(notesLines.length, 14) * 15 + 40 : 0;
      const rowsA = multi ? areaRows(pg) : [];
      const tableH = multi ? 22 + rowsA.reduce((a, r) => a + r.h, 0) + 24 : 0;
      const maxW = PW - 2 * M, maxH = Math.max(220, PH - 70 - yy - notesH - tableH - 10);
      const img = await compositeSized(it, 1600, 0.82);
      const s = Math.min(maxW / img.w, maxH / img.h);
      const iw = img.w * s, ih = img.h * s;
      doc.addImage(img.url, 'JPEG', M + (maxW - iw) / 2, yy, iw, ih);
      doc.setDrawColor(200); doc.setLineWidth(0.5); doc.rect(M + (maxW - iw) / 2, yy, iw, ih);
      yy += ih + 24;

      if (multi) {
        const head = () => {
          doc.setFillColor(...red); doc.rect(M, yy, PW - 2 * M, 22, 'F');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(255, 255, 255);
          let x = M; aCols.forEach(c => { doc.text(c.h, x + 6, yy + 15); x += c.w; }); yy += 22;
        };
        const firstH = rowsA[0] ? Math.min(rowsA[0].h, 3 * 12.5 + 12) : 0;
        if (yy + 22 + firstH > PH - 64) { footer(); doc.addPage(); pageHead('Item ' + pg.label + ' (continued)'); yy = 90; }
        head();
        rowsA.forEach((r, n) => {
          // a row taller than the space left is continued on the next page
          const total = Math.max(...r.wrapped.map(w => w.length));
          let start = 0;
          while (start < total) {
            const fit = Math.floor((PH - 64 - yy - 12) / 12.5);
            if (fit < 1 || (start === 0 && fit < Math.min(total, 3))) { footer(); doc.addPage(); pageHead('Item ' + pg.label + ' (continued)'); yy = 90; head(); continue; }
            const cnt = Math.min(fit, total - start), rh = cnt * 12.5 + 12;
            if (n % 2 === 1) { doc.setFillColor(246, 246, 247); doc.rect(M, yy, PW - 2 * M, rh, 'F'); }
            if (start === 0) { // colored dot matching the letter on the photo
              const rgb = parseInt(areaColor(r.i).slice(1), 16);
              doc.setFillColor(rgb >> 16, (rgb >> 8) & 255, rgb & 255); doc.circle(M + 10, yy + 10.5, 4, 'F');
            }
            let x = M;
            r.wrapped.forEach((lines, k) => {
              doc.setFont('helvetica', k === 0 ? 'bold' : 'normal'); doc.setFontSize(10); doc.setTextColor(...ink);
              const part = lines.slice(start, start + cnt);
              if (part.length) doc.text(part, x + (k === 0 ? 19 : 6), yy + 15, { lineHeightFactor: 1.25 });
              x += aCols[k].w;
            });
            doc.setDrawColor(215); doc.setLineWidth(0.5); doc.line(M, yy + rh, PW - M, yy + rh);
            yy += rh; start += cnt;
          }
        });
      }

      if (notesLines.length) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...red); doc.text('NOTES', M, yy); yy += 17;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5); doc.setTextColor(...ink);
        for (const line of notesLines) {
          if (yy > PH - 64) { footer(); doc.addPage(); pageHead('Item ' + pg.label + ' (continued)'); yy = 96; doc.setFont('helvetica', 'normal'); doc.setFontSize(11.5); doc.setTextColor(...ink); }
          doc.text(line, M, yy); yy += 15;
        }
      }
      footer();
    }

    // Summary table
    progress('Adding summary…');
    doc.addPage();
    const summaryHeader = () => {
      if (logo) { const lh = 30, lw = lh * logo.w / logo.h; doc.addImage(logo.url, 'JPEG', M, 26, lw, lh); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...gray);
      doc.text(fitOne(headName, 330), PW - M, 38, { align: 'right' });
      doc.text('Summary', PW - M, 51, { align: 'right' });
      doc.setFillColor(...red); doc.rect(M, 66, PW - 2 * M, 3, 'F');
    };
    summaryHeader();
    let ty = 96;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...ink);
    doc.text('Summary of Surveyed Items', M, ty); ty += 16;
    if (p.photo) {
      const ph = await new Promise((res) => { const im = new Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res(null); im.src = p.photo; });
      if (ph) {
        const maxW = PW - 2 * M, maxH = 250, k = Math.min(maxW / ph.w, maxH / ph.h);
        const w = ph.w * k, h = ph.h * k, x = M + (maxW - w) / 2;
        doc.addImage(p.photo, 'JPEG', x, ty, w, h);
        doc.setDrawColor(200); doc.setLineWidth(0.5); doc.rect(x, ty, w, h);
        ty += h + 18;
      }
    } else { ty += 6; }
    const cols = [{ h: 'Item Name', w: 176 }, { h: 'Width', w: 72 }, { h: 'Height', w: 72 }, { h: 'Notes', w: PW - 2 * M - 320 }];
    const pad = 6, lineH = 12.5;
    const drawHead = () => {
      doc.setFillColor(...red); doc.rect(M, ty, PW - 2 * M, 22, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(255, 255, 255);
      let x = M; cols.forEach(c => { doc.text(c.h, x + pad, ty + 15); x += c.w; }); ty += 22;
    };
    drawHead();
    doc.setFontSize(10);
    let stripe = 0;
    srows.forEach((r) => {
      const indent = r.level * 12;
      if (r.head) {
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
        const lines = capLines(doc.splitTextToSize(r.head, PW - 2 * M - pad * 2 - indent), 2, PW - 2 * M - pad * 2 - indent);
        const rh = lines.length * lineH + pad * 2;
        if (ty + rh + 26 > PH - 64) { footer(); doc.addPage(); summaryHeader(); ty = 90; drawHead(); }
        doc.setFillColor(...r.shade); doc.rect(M, ty, PW - 2 * M, rh, 'F');
        if (r.parent) { doc.setFillColor(...red); doc.rect(M, ty, 3, rh, 'F'); }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.setTextColor(...ink);
        doc.text(lines, M + pad + indent, ty + pad + 9, { lineHeightFactor: lineH / 10.5 });
        doc.setDrawColor(215); doc.setLineWidth(0.5); doc.line(M, ty + rh, PW - M, ty + rh);
        ty += rh; stripe = 0; return;
      }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      const wrapped = r.cells.map((t, k) => { const w = cols[k].w - pad * 2 - (k === 0 ? indent : 0); return capLines(doc.splitTextToSize(String(t), w), k === 3 ? 12 : 4, w); });
      const rh = Math.max(...wrapped.map(w => w.length)) * lineH + pad * 2;
      if (ty + rh > PH - 64) { footer(); doc.addPage(); summaryHeader(); ty = 90; drawHead(); doc.setFont('helvetica', 'normal'); doc.setFontSize(10); }
      if (stripe++ % 2 === 1) { doc.setFillColor(248, 248, 249); doc.rect(M, ty, PW - 2 * M, rh, 'F'); }
      let x = M;
      wrapped.forEach((lines, k) => {
        doc.setFont('helvetica', k === 0 ? 'bold' : 'normal'); doc.setTextColor(...ink);
        doc.text(lines, x + pad + (k === 0 ? indent : 0), ty + pad + 9, { lineHeightFactor: lineH / 10 });
        x += cols[k].w;
      });
      doc.setDrawColor(215); doc.setLineWidth(0.5); doc.line(M, ty + rh, PW - M, ty + rh);
      ty += rh;
    });

    // Project photos: two per row, each with its description
    const extras = (p.extraPhotos || []).filter(x => x && x.photo);
    if (extras.length) {
      const gap = 16, cw = (PW - 2 * M - gap) / 2, boxH = 175;
      const capH = (lines) => lines.length ? lines.length * 12 + 8 : 0;
      const newPage = () => { footer(); doc.addPage(); summaryHeader(); ty = 90; };
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
      const firstRowH = boxH + 14 + Math.max(...extras.slice(0, 2).map((x, k) => capH(doc.splitTextToSize((k + 1) + '. ' + (x.note || ''), cw - 4).slice(0, 8))));
      if (ty + 36 + firstRowH > PH - 64) newPage(); else ty += 24;   // keep the heading with the first row
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(...ink);
      doc.text('Project Photos', M, ty); ty += 12;
      const dims = await Promise.all(extras.map(x => new Promise(res => { const im = new Image(); im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight }); im.onerror = () => res(null); im.src = x.photo; })));
      for (let i = 0; i < extras.length; i += 2) {
        progress('Adding project photos…');
        const row = [0, 1].map(k => i + k).filter(k => k < extras.length);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
        const caps = row.map(k => capLines(doc.splitTextToSize((k + 1) + '. ' + (extras[k].note || ''), cw - 4), 10, cw - 4));
        const rowH = boxH + Math.max(...caps.map(capH)) + 14;
        if (ty + rowH > PH - 64) newPage();
        row.forEach((k, c) => {
          const x0 = M + c * (cw + gap), d = dims[k];
          doc.setFillColor(242, 242, 243); doc.rect(x0, ty, cw, boxH, 'F');
          if (d) {
            const s2 = Math.min(cw / d.w, boxH / d.h), w = d.w * s2, h = d.h * s2;
            doc.addImage(extras[k].photo, 'JPEG', x0 + (cw - w) / 2, ty + (boxH - h) / 2, w, h);
          }
          doc.setDrawColor(200); doc.setLineWidth(0.5); doc.rect(x0, ty, cw, boxH);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...ink);
          doc.text(caps[c], x0 + 2, ty + boxH + 14, { lineHeightFactor: 1.2 });
        });
        ty += rowH;
      }
    }
    footer();

    // page numbers
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...gray);
      doc.text('Page ' + i + ' of ' + n, PW - M, PH - 20, { align: 'right' });
    }

    // keep the "- Site Survey - date.pdf" ending even when client/project names are very long
    const fname = ((p.client ? p.client + ' - ' : '') + p.name).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90).trim() + ' - Site Survey - ' + p.date + '.pdf';
    return { doc, fname };
  }

  async function exportPDF(p, items) {
    if (!items.length) return;
    const b = busy('Building PDF…');
    try {
      const { doc, fname } = await buildPDF(p, items, (m) => b.set(m));
      b.set('Saving PDF…');
      if (Bridge && Bridge.savePdf) {
        const b64 = doc.output('datauristring').split(',')[1];
        let msg;
        if (Bridge.stageChunk && Bridge.savePdfStaged) {
          const job = 'pdf' + uid();
          try { stageToNative(job, 0, fname, 'application/pdf', 'b64', b64); msg = Bridge.savePdfStaged(job, fname); }
          catch (e) { Bridge.stageDiscard(job); msg = 'The PDF could not be saved: ' + e.message; }
        } else msg = Bridge.savePdf(b64, fname);
        b.close();
        toast(msg || ('Saved to Downloads as ' + fname), 5000);
      } else if (window.__savePdf) {
        b.close();
        try { await window.__savePdf(doc.output('blob'), fname); toast('PDF saved'); }
        catch (e) { infoBox('PDF not saved', 'The PDF was not saved' + (e && e.message ? ': ' + e.message : '.')); }
      } else if (navigator.canShare && navigator.share) {
        // iPhone / home-screen app: hand the PDF to the share sheet (Save to Files, Mail, Messages, AirDrop)
        const file = new File([doc.output('blob')], fname, { type: 'application/pdf' });
        b.close();
        if (!navigator.canShare({ files: [file] })) { doc.save(fname); toast('PDF downloaded'); return; }
        await modal({
          title: 'PDF ready', body: '<p>' + esc(fname) + '</p><p>Tap <b>Save or Send</b>, then choose <b>Save to Files</b>, Mail or Messages.</p>',
          buttons: [{ label: 'Close', value: null }],
          onOpen: (el, close) => {
            const btn = document.createElement('button');
            btn.className = 'btn btn-primary'; btn.textContent = 'Save or Send';
            btn.onclick = () => {
              navigator.share({ files: [file], title: fname.replace(/\.pdf$/, '') })
                .then(() => { close(); toast('PDF shared'); })
                .catch(err => { if (err && err.name !== 'AbortError') { doc.save(fname); } });
            };
            el.querySelector('.row').appendChild(btn);
          }
        });
      } else {
        doc.save(fname); b.close(); toast('PDF downloaded');
      }
    } catch (e) {
      b.close(); infoBox('PDF problem', 'The PDF could not be created: ' + e.message);
    }
  }

  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; toast('Error: ' + (r && r.message ? r.message : r), 6000); });
  // only report errors from this app's own code (ignore browser/extension noise like "Script error.")
  window.addEventListener('error', (e) => {
    if (!e.filename || e.message === 'Script error.' || new URL(e.filename, location.href).origin !== location.origin) return;
    toast('Error: ' + e.message, 6000);
  });


  // Hand a big string to the Android app in ~1 MB pieces (one giant string can run the WebView out of memory)
  function stageToNative(jobId, idx, name, mime, enc, str) {
    const CH = 1 << 20;   // a multiple of 4, so base64 pieces decode on their own
    let i = 0;
    do {
      let end = Math.min(str.length, i + CH);
      // never split an emoji (surrogate pair) across two text pieces
      if (enc === 'text' && end < str.length) { const c = str.charCodeAt(end - 1); if (c >= 0xD800 && c <= 0xDBFF) end--; }
      const err = Bridge.stageChunk(jobId, idx, name, mime, enc, str.slice(i, end));
      if (err) throw new Error(err);
      i = end;
    } while (i < str.length);
  }

  // ---------- WorkDrive backup (Android app) + restore from file ----------
  const Backup = (() => {
    const canZoho = !!(Bridge && (Bridge.zohoUploadStaged || Bridge.zohoUpload));
    const pending = {};
    let seq = 0, running = false, timer = null;
    window.onZohoResult = (id, ok, data) => { const p = pending[id]; if (!p) return; delete pending[id]; ok ? p.res(data) : p.rej(new Error(data || 'Upload failed')); };
    const call = (method, payload) => new Promise((res, rej) => { const id = 'z' + (++seq); pending[id] = { res, rej }; Bridge[method](JSON.stringify(payload), id); });
    const readJSON = (k, d) => { try { return JSON.parse(ls.get(k) || '') || d; } catch (e) { return d; } };
    const queue = () => readJSON('backupQueue', {});
    const info = () => readJSON('backupInfo', {});
    const saveQ = (q) => ls.set('backupQueue', JSON.stringify(q));
    const saveI = (i) => ls.set('backupInfo', JSON.stringify(i));
    function status() { if (!canZoho) return { configured: false }; try { return JSON.parse(Bridge.zohoStatus()); } catch (e) { return { configured: false }; } }
    const ready = () => canZoho && status().configured;

    function markDirty(pid) { if (!canZoho) return; const q = queue(); q[pid] = Date.now(); saveQ(q); schedule(5000); }
    function forget(pid) { const q = queue(); delete q[pid]; saveQ(q); const i = info(); delete i[pid]; saveI(i); }
    function schedule(ms) { if (!canZoho) return; clearTimeout(timer); timer = setTimeout(run, ms); }

    function b64FromString(str) {
      const bytes = new TextEncoder().encode(str);
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    }
    const clean = (t) => String(t || '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Untitled';

    // Calls add(file) for each photo: building photo, every item photo with its marks (as in the report), project photos
    async function eachPhotoFile(p, items, add) {
      const outline = buildOutline(items);
      const jpg = (url) => String(url).split(',')[1];
      const nm = (t, n) => clean(t).slice(0, n || 70).trim();
      const pad = (label) => { const [a, ...rest] = String(label).split('.'); return [a.padStart(outline.length >= 10 ? 2 : 1, '0')].concat(rest).join('.'); };
      if (p.photo) await add({ name: '00 Building - ' + nm(p.name) + '.jpg', mime: 'image/jpeg', b64: jpg(p.photo) });
      const one = async (n) => {
        const it = n.it, parent = kindOf(it) === 'parent';
        if (!it.photo) return;
        const url = parent ? it.photo : await composite(it, 2400, 0.9);
        await add({ name: 'Item ' + pad(n.label) + ' - ' + nm(it.name) + (parent ? ' (parent)' : '') + '.jpg', mime: 'image/jpeg', b64: jpg(url) });
      };
      for (const n of outline) { await one(n); for (const c of n.children) await one(c); }
      const ex = p.extraPhotos || [];
      for (let i = 0; i < ex.length; i++) {
        if (!ex[i].photo) continue;
        await add({ name: 'Project photo ' + String(i + 1).padStart(ex.length >= 10 ? 2 : 1, '0') + (ex[i].note ? ' - ' + nm(ex[i].note, 50) : '') + '.jpg', mime: 'image/jpeg', b64: jpg(ex[i].photo) });
      }
    }
    // Upload a set of files to WorkDrive folder path. produce(add) calls add(file) for each file;
    // on the Android app each file is handed over in pieces as soon as it is ready.
    async function uploadFiles(path, produce) {
      if (Bridge.stageChunk && Bridge.zohoUploadStaged) {
        const job = 'bk' + uid();
        let n = 0;
        try {
          await produce((f) => stageToNative(job, n++, f.name, f.mime, f.text != null ? 'text' : 'b64', f.text != null ? f.text : f.b64));
        } catch (e) { Bridge.stageDiscard(job); throw e; }
        if (!n) { Bridge.stageDiscard(job); return; }
        await new Promise((res, rej) => { const id = 'z' + (++seq); pending[id] = { res, rej }; Bridge.zohoUploadStaged(job, JSON.stringify({ path }), id); });
      } else {
        const files = [];
        await produce((f) => { files.push(f); });
        if (files.length) await call('zohoUpload', { path, files });
      }
    }

    async function backupProject(p) {
      const items = await Store.items(p.id);
      // thumbnails are left out (they are rebuilt on restore) to keep the file smaller
      const proj = Object.assign({}, p); delete proj.thumb;
      if (proj.extraPhotos) proj.extraPhotos = proj.extraPhotos.map(x => { const c = Object.assign({}, x); delete c.thumb; return c; });
      const data = { format: 'sar-bm-site-survey', version: 1, exportedAt: new Date().toISOString(), project: proj,
        items: items.map(i => { const c = Object.assign({}, i); delete c.thumb; return c; }) };
      const base = clean((p.client ? p.client + ' - ' : '') + p.name);
      // sent as plain text (not base64) to keep the hand-off to the uploader a third smaller
      const files = [{ name: base + ' - survey data.json', mime: 'application/json', text: JSON.stringify(data) }];
      if (items.length) {
        const { doc } = await buildPDF(p, items);
        files.push({ name: base + ' - Site Survey.pdf', mime: 'application/pdf', b64: doc.output('datauristring').split(',')[1] });
      }
      const path = [p.client || 'No client', p.name];
      await uploadFiles(path, (add) => files.forEach(add));
      // the photos, as separate image files, in a Photos folder next to the report
      await uploadFiles(path.concat('Photos'), (add) => eachPhotoFile(p, items, add));
    }

    async function run() {
      if (running || !ready()) return;
      if (view.name === 'item' || modal.open.length) { schedule(20000); return; }
      if (navigator.onLine === false) return;
      const q = queue(); const ids = Object.keys(q); if (!ids.length) return;
      running = true;
      try {
        for (const pid of ids) {
          if (view.name === 'item') { schedule(20000); break; }
          const stamp = q[pid];
          const p = await Store.getProject(pid);
          const inf = info();
          if (!p) { forget(pid); continue; }
          inf[pid] = Object.assign({}, inf[pid], { trying: Date.now() }); saveI(inf);
          refresh(pid);
          try {
            await backupProject(p);
            const q2 = queue(); if (q2[pid] === stamp) { delete q2[pid]; saveQ(q2); }
            const i2 = info(); i2[pid] = { at: Date.now() }; saveI(i2);
          } catch (e) {
            const i2 = info(); i2[pid] = Object.assign({}, i2[pid], { error: e.message, trying: 0 }); saveI(i2);
          }
          refresh(pid);
        }
      } finally { running = false; if (view.name === 'backup') updateBackupCount(); }
    }
    function refresh(pid) {
      if (view.name === 'project' && view.id === pid) showStatus(pid);
      if (view.name === 'backup') updateBackupCount();
    }
    // keep the "waiting to back up" number on the Backup screen current while backups run
    async function updateBackupCount() {
      const el = document.getElementById('bkWaiting'); if (!el) return;
      const projects = await Store.allProjects(), q = queue(), inf = info();
      const waiting = projects.filter(p => q[p.id]).length;
      const failed = projects.filter(p => q[p.id] && inf[p.id] && inf[p.id].error && !inf[p.id].trying).length;
      el.innerHTML = '<b>' + projects.length + '</b> survey(s) on this tablet · <b>' + waiting + '</b> waiting to back up' +
        (waiting && running ? ' <span class="bk-live">· backing up now…</span>' : '') +
        (!waiting ? ' <span class="bk-done">✓ all backed up</span>' : '') +
        (failed && !running ? ' <span class="bk-err">· ' + failed + ' couldn\'t back up (will retry)</span>' : '');
    }

    function showStatus(pid) {
      const el = $('#bkStatus'); if (!el) return;
      if (!ready()) { el.innerHTML = ''; return; }
      const q = queue(), i = info()[pid] || {};
      const t = (ms) => new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      if (q[pid] && i.error) { el.className = 'bk-status bad'; el.textContent = '⚠ Backup will retry: ' + i.error; return; }
      if (q[pid]) { el.className = 'bk-status wait'; el.textContent = running ? '☁ Backing up to WorkDrive…' : '☁ Waiting to back up to WorkDrive' + (navigator.onLine === false ? ' (no signal)' : ''); return; }
      if (i.at) { el.className = 'bk-status ok'; el.textContent = '✓ Backed up to WorkDrive ' + t(i.at); return; }
      el.className = 'bk-status'; el.textContent = '';
    }

    function queueAll(projects) { const q = queue(); const now = Date.now(); projects.forEach(p => { q[p.id] = now; }); saveQ(q); schedule(500); }

    if (canZoho) {
      window.addEventListener('online', () => schedule(2000));
      setInterval(() => run(), 5 * 60 * 1000);
      schedule(4000);
    }
    return { canZoho, ready, status, call, markDirty, forget, schedule, run, showStatus, queueAll, queue, info, updateBackupCount };
  })();

  async function renderBackup() {
    setTop('Backup & Restore', true);
    const st = Backup.status();
    const regions = [['com', 'zoho.com (United States)'], ['eu', 'zoho.eu (Europe)'], ['in', 'zoho.in (India)'], ['com.au', 'zoho.com.au (Australia)'], ['jp', 'zoho.jp (Japan)']];
    let h = '<div class="form">';
    if (Backup.canZoho && st.configured) {
      const projects = await Store.allProjects();
      const q = Backup.queue();
      const waiting = projects.filter(p => q[p.id]).length;
      h += '<div class="card"><h1>☁ WorkDrive Backup</h1>' +
        '<p class="sub">Connected. Surveys back up automatically to <b>' + esc(st.folderName || st.folderId) + '</b> › Client › Project whenever there is signal.</p>' +
        '<p id="bkWaiting"><b>' + projects.length + '</b> survey(s) on this tablet · <b>' + waiting + '</b> waiting to back up</p>' +
        '<div class="row"><button class="btn btn-primary" id="bkAll">Back up all surveys now</button><button class="btn btn-secondary" id="bkFolder">Change folder</button><button class="btn btn-danger" id="bkOff">Disconnect</button></div></div>';
    } else if (Backup.canZoho && st.connected) {
      h += '<div class="card"><h1>☁ Choose a backup folder</h1><p class="sub">Your Zoho account is connected. Pick the WorkDrive folder the surveys should go in.</p>' +
        '<div class="row"><button class="btn btn-primary" id="bkFolder">Choose folder</button><button class="btn btn-danger" id="bkOff">Disconnect</button></div></div>';
    } else if (Backup.canZoho) {
      h += '<div class="card"><h1>☁ Connect Zoho WorkDrive</h1>' +
        '<p class="sub">One-time setup. After this, every survey backs up automatically.</p>' +
        '<ol class="steps">' +
        '<li>On a computer or this tablet, open <a href="https://api-console.zoho.com" target="_blank">api-console.zoho.com</a> and sign in.</li>' +
        '<li>Tap <b>Add Client</b> › <b>Self Client</b> › <b>Create</b>.</li>' +
        '<li>Open the <b>Client Secret</b> tab. Copy the <b>Client ID</b> and <b>Client Secret</b> into the boxes below.</li>' +
        '<li>Open the <b>Generate Code</b> tab. For <b>Scope</b> paste:<br><code class="scope">WorkDrive.files.ALL,WorkDrive.teamfolders.READ,WorkDrive.team.READ,WorkDrive.users.READ</code><br>Time duration: <b>10 minutes</b>. Description: <b>Site Survey</b>. Tap <b>Create</b>, pick your WorkDrive account if asked, then copy the code into the <b>Code</b> box.</li>' +
        '<li>Tap <b>Connect</b> within 10 minutes of making the code, then pick your backup folder from the list.</li></ol>' +
        '<label class="field">Client ID<input type="text" id="zId" autocomplete="off"></label>' +
        '<label class="field">Client Secret<input type="text" id="zSecret" autocomplete="off"></label>' +
        '<label class="field">Code<input type="text" id="zCode" autocomplete="off"></label>' +
        '<label class="field">Zoho region<select id="zRegion">' + regions.map(r => '<option value="' + r[0] + '">' + r[1] + '</option>').join('') + '</select></label>' +
        '<div class="err" id="zErr"></div><button class="btn btn-primary btn-block" id="zConnect">Connect</button></div>';
    }
    h += '<div class="card"><h2>Restore from a backup file</h2>' +
      '<p class="sub">Brings back a survey from a <b>survey data.json</b> file' + (Backup.canZoho ? ' saved in WorkDrive. Download it from WorkDrive to this tablet first.' : '.') + ' A survey that is already here gets replaced by the backup copy.</p>' +
      '<button class="btn btn-secondary" id="restoreBtn">Choose backup file…</button>' +
      '<input type="file" id="restoreInput" accept=".json,application/json" class="hidden"></div></div>';
    app.innerHTML = h;

    const q = (sel) => app.querySelector(sel);
    if (q('#bkAll')) q('#bkAll').onclick = async () => { Backup.queueAll(await Store.allProjects()); toast('Backing up all surveys…'); Backup.updateBackupCount(); setTimeout(() => Backup.updateBackupCount(), 1500); };
    if (q('#bkFolder')) q('#bkFolder').onclick = () => folderPicker(!st.configured);
    Backup.updateBackupCount();
    if (q('#bkOff')) q('#bkOff').onclick = async () => {
      if (await confirmBox('Disconnect WorkDrive?', 'Automatic backups will stop. Files already in WorkDrive stay there.', 'Disconnect', 'Cancel', true)) { Bridge.zohoDisconnect(); renderBackup(); }
    };
    if (q('#zConnect')) q('#zConnect').onclick = async () => {
      const args = { clientId: q('#zId').value.trim(), clientSecret: q('#zSecret').value.trim(), code: q('#zCode').value.trim(), region: q('#zRegion').value };
      const miss = [['clientId', 'Client ID'], ['clientSecret', 'Client Secret'], ['code', 'Code']].filter(([k]) => !args[k]).map(x => x[1]);
      if (miss.length) { q('#zErr').textContent = 'Please fill in: ' + miss.join(', '); return; }
      const b = busy('Connecting to WorkDrive…');
      try {
        await Backup.call('zohoConnect', args);
        b.close();
        folderPicker(true);
      } catch (e) { b.close(); q('#zErr').textContent = e.message; }
    };
    q('#restoreBtn').onclick = () => q('#restoreInput').click();
    q('#restoreInput').onchange = async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (data.format !== 'sar-bm-site-survey' || !data.project || !Array.isArray(data.items)) throw new Error('That file is not a Site Survey backup.');
        const p = data.project;
        if (!(await confirmBox('Restore survey?', 'Restore "' + (p.client ? p.client + ' — ' : '') + p.name + '" with ' + data.items.length + ' item(s)?', 'Restore', 'Cancel'))) return;
        const b = busy('Restoring…');
        if (p.photo && !p.thumb) p.thumb = await composite({ photo: p.photo, marks: [] }, 900, 0.8);
        for (const x of p.extraPhotos || []) if (x.photo && !x.thumb) x.thumb = await composite({ photo: x.photo, marks: [] }, 900, 0.8);
        await Store.putProject(p);
        for (const it of data.items) { if (!it.thumb && it.photo) it.thumb = await composite(it, 640, 0.8); await Store.putItem(it); }
        b.close();
        toast('Survey restored');
        go({ name: 'project', id: p.id });
      } catch (err) { infoBox('Could not restore', err.message); }
    };
  }
  // Browse WorkDrive Team Folders and pick the backup destination
  async function folderPicker(firstTime) {
    setTop('Choose backup folder', true);
    const trail = [{ kind: 'root', id: '', name: 'Team Folders' }];
    const show = async () => {
      const here = trail[trail.length - 1];
      app.innerHTML = '<div class="form"><div class="card"><h1>Choose backup folder</h1>' +
        '<div class="crumbs">' + trail.map((t, i) => '<button class="crumb" data-i="' + i + '">' + esc(t.name) + '</button>').join('<span>›</span>') + '</div>' +
        (here.kind !== 'root' ? '<button class="btn btn-primary btn-block" id="useHere">Use “' + esc(here.name) + '”</button>' : '<p class="sub">Tap a Team Folder to open it.</p>') +
        '<div id="fl" class="folder-list"><div class="sub" style="padding:14px">Loading…</div></div></div></div>';
      app.querySelectorAll('.crumb').forEach(c => c.onclick = () => { trail.length = +c.dataset.i + 1; show(); });
      const use = $('#useHere');
      if (use) use.onclick = async () => {
        const label = trail.slice(1).map(t => t.name).join(' › ');
        Bridge.zohoSetFolder(here.id, label);
        await infoBox('Backup folder set', 'Surveys will back up to ' + label + ' › Client › Project.' + (firstTime ? ' Your existing surveys will back up now.' : ''));
        Backup.queueAll(await Store.allProjects());
        go({ name: 'backup' });
      };
      let list;
      try { list = await Backup.call('zohoBrowse', { kind: here.kind, id: here.id }); }
      catch (e) { $('#fl').innerHTML = '<div class="err" style="padding:14px">' + esc(e.message) + '</div>'; return; }
      list.sort((a, b) => (/site survey/i.test(b.name) - /site survey/i.test(a.name)) || a.name.localeCompare(b.name));
      $('#fl').innerHTML = list.length ? list.map((f, i) =>
        '<button class="folder" data-i="' + i + '"><span class="ico">📁</span><span class="nm">' + esc(f.name) + (f.team ? '<small>' + esc(f.team) + '</small>' : '') + '</span><span class="go">›</span></button>').join('')
        : '<div class="sub" style="padding:14px">' + (here.kind === 'root' ? 'No Team Folders found.' : 'No folders inside. You can use this one.') + '</div>';
      $('#fl').querySelectorAll('.folder').forEach(b => b.onclick = () => { const f = list[+b.dataset.i]; trail.push({ kind: f.kind, id: f.id, name: f.name }); show(); });
    };
    show();
  }
  function folderIdFromLink(link) {
    if (!link) return '';
    const m = link.match(/\/folders\/([A-Za-z0-9]+)/);
    if (m && m[1] !== 'files') return m[1];
    const ws = link.match(/\/ws\/([A-Za-z0-9]+)/);
    if (ws) return ws[1];
    return /^[A-Za-z0-9]{20,}$/.test(link) ? link : '';
  }

  // test hook
  window.__survey = { Store, go, get ed() { return ed; }, buildPDF, buildOutline, composite, Backup, get view() { return view; } };

  // ---------- app updates (Android app) ----------
  // A newer version of these screens was downloaded in the background.
  window.onAppUpdateReady = (v) => {
    if (!(Bridge && Bridge.applyUpdate)) return;
    if ((view.name === 'hub' || view.name === 'home') && !modal.open.length && !document.querySelector('.busy')) Bridge.applyUpdate();
    else toast('App update downloaded. It will be used next time you open the app.', 5000);
  };

  if (window.Hub) window.Hub.init({ go, setTop, esc, toast, modal, app, $, Bridge, get view() { return view; } });
  go({ name: window.Hub ? 'hub' : 'home' }).then(() => { if (Bridge && Bridge.bootOk) Bridge.bootOk(); });
})();
