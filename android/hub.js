/* Signarama Belle Meade — app home and sections (Owner, Sales, Installation, Production).
   The site-survey screens live in app.js; this file adds everything around them.
   Works fully offline: all content is bundled with the app. */
(function () {
  'use strict';
  let C = null;                          // context from app.js: go, setTop, esc, toast, modal, app, $
  const esc = (s) => C.esc(s);
  const S = window.SALES_DATA, P = window.PRODUCTION_DATA, K = window.CODE_DATA;

  const VIEWS = {
    hub: renderHub,
    owner: renderOwner, ownerCodes: renderOwnerCodes, ownerCode: renderOwnerCode, ownerCalc: renderCalc,
    sales: renderSales, products: renderProducts, product: renderProduct, signTypes: renderSignTypes, signType: renderSignType,
    oneSheets: renderOneSheets, oneSheet: renderOneSheet,
    install: renderInstall, codes: renderCodes, code: renderCode, safety: renderSafety,
    production: renderProduction, materials: renderMaterials, specs: renderSpecs, specTemplates: renderSpecTemplates, spec: renderSpec, ada: renderAda,
  };
  const PARENT = {
    owner: 'hub', ownerCodes: 'owner', ownerCode: 'ownerCodes', ownerCalc: 'owner',
    sales: 'hub', products: 'sales', product: 'products', signTypes: 'sales', signType: 'signTypes', oneSheets: 'sales', oneSheet: 'oneSheets',
    install: 'hub', codes: 'install', code: 'codes', safety: 'install',
    production: 'hub', materials: 'production', specs: 'production', specTemplates: 'specs', spec: 'specs', ada: 'production',
  };

  const Hub = {
    init(ctx) { C = ctx; },
    owns(v) { return !!VIEWS[v.name]; },
    render(v) {
      const fn = VIEWS[v.name]; if (!fn) return;
      C.app.scrollTop = 0; document.querySelector('main').scrollTop = 0;
      if (v.name.startsWith('owner') && v.name !== 'owner' && !Owner.data) return C.go({ name: 'owner' });
      return fn(v);
    },
    parentOf(v) {
      if (v.name === 'materials' && v.from === 'sales') return { name: 'sales' };
      if (v.name === 'product') return { name: 'products', group: v.group };
      if (v.name === 'spec' && P.artSpecs[v.i] && !/for clients/.test(P.artSpecs[v.i].name)) return { name: 'specTemplates' };
      return { name: PARENT[v.name] || 'hub' };
    },
    handleBack() { if (Presenter.open) { Presenter.close(); return true; } return false; },
  };
  window.Hub = Hub;

  // ---------- shared bits ----------
  function menu(items) {
    return '<div class="hub-menu">' + items.map((it, i) =>
      '<button class="hub-row" data-i="' + i + '"><span class="hub-row-ico">' + it.ico + '</span><span class="hub-row-txt"><b>' + esc(it.title) + '</b>' +
      (it.sub ? '<small>' + esc(it.sub) + '</small>' : '') + '</span><span class="hub-chev">›</span></button>').join('') + '</div>';
  }
  function bindMenu(items) {
    C.app.querySelectorAll('.hub-row').forEach(b => b.onclick = () => items[+b.dataset.i].go());
  }
  function head(title, sub) { return '<h1>' + esc(title) + '</h1>' + (sub ? '<p class="sub">' + esc(sub) + '</p>' : ''); }

  // ---------- HOME ----------
  function renderHub() {
    C.setTop('Signarama Belle Meade', false, false);
    const tiles = [
      { id: 'install', ico: '🛠️', name: 'Installation', sub: 'Site Surveys · Sign Codes' },
      { id: 'sales', ico: '💼', name: 'Sales', sub: 'Products · One-Sheets' },
      { id: 'production', ico: '🏭', name: 'Production', sub: 'Materials · Art Specs ADA' },
      { id: 'owner', ico: '🔒', name: 'Owner', sub: '' },
    ];
    C.app.innerHTML = '<div class="hub-home">' + tiles.map(t =>
      '<button class="hub-tile hub-tile-' + t.id + '" data-go="' + t.id + '"><span class="hub-tile-ico">' + t.ico + '</span><span class="hub-tile-name">' + t.name +
      '</span>' + (t.sub ? '<span class="hub-tile-sub">' + t.sub + '</span>' : '') + '</button>').join('') + '</div>';
    C.app.querySelectorAll('.hub-tile').forEach(b => b.onclick = () => C.go({ name: b.dataset.go }));
  }

  // =====================================================================
  // OWNER (encrypted)
  // =====================================================================
  const Owner = {
    data: null, timer: null, fails: 0, waitUntil: 0,
    IDLE_MS: 30 * 60 * 1000,
    touch() {
      if (!this.data) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.lock(true), this.IDLE_MS);
    },
    lock(auto) {
      if (!this.data) return;
      this.data = null; clearTimeout(this.timer);
      if (auto) C.toast('Owner section locked');
      if (C.view && C.view.name.startsWith('owner')) C.go({ name: 'owner' });
    },
    async unlock(pass) {
      const enc = window.OWNER_ENC;
      if (!enc) throw new Error('missing');
      if (!(window.crypto && crypto.subtle)) throw new Error('nocrypto');
      const S2 = crypto.subtle, b = (x) => Uint8Array.from(atob(x), c => c.charCodeAt(0));
      const base = await S2.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
      const kek = await S2.deriveKey({ name: 'PBKDF2', salt: b(enc.wrapped.salt), iterations: enc.wrapped.iter, hash: 'SHA-256' },
        base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const pkcs8 = await S2.decrypt({ name: 'AES-GCM', iv: b(enc.wrapped.iv) }, kek, b(enc.wrapped.ct));   // throws if wrong passcode
      const priv = await S2.importKey('pkcs8', pkcs8, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
      const epk = await S2.importKey('jwk', enc.epk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const aes = await S2.deriveKey({ name: 'ECDH', public: epk }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const plain = await S2.decrypt({ name: 'AES-GCM', iv: b(enc.iv) }, aes, b(enc.ct));
      this.data = JSON.parse(new TextDecoder().decode(plain));
      this.touch();
    },
  };
  ['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => Owner.touch(), { passive: true }));
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > Owner.IDLE_MS) Owner.lock(true);   // lock if the app sat in the background past the idle limit
  });

  function renderOwner() {
    if (Owner.data) {
      C.setTop('Owner', true, false);
      const items = [
        { ico: '📚', title: 'Sign Code Library', sub: 'Full breakdowns for all ' + Object.keys(K.jurisdictions).length + ' jurisdictions. Searchable.', go: () => C.go({ name: 'ownerCodes' }) },
        { ico: '🧮', title: 'Outside Services Pricing', sub: 'What to charge so you still make money after taxes, royalties and fees', go: () => C.go({ name: 'ownerCalc' }) },
        { ico: '🔒', title: 'Lock now', sub: 'Locks again by itself after 30 minutes idle', go: () => { Owner.lock(false); C.toast('Locked'); } },
      ];
      C.app.innerHTML = head('Owner', 'Unlocked on this device until you lock it or leave it idle.') + menu(items);
      bindMenu(items);
      return;
    }
    C.setTop('Owner', true, false);
    const LEN = 7;
    let code = '';
    C.app.innerHTML = '<div class="card lock-card"><div class="lock-ico">🔒</div><h2>Owner only</h2>' +
      '<p class="sub">Enter the owner code.</p>' +
      '<div class="pin-dots" id="pinDots">' + Array.from({ length: LEN }, () => '<span></span>').join('') + '</div>' +
      '<div class="err" id="ownErr"></div>' +
      '<div class="pin-pad">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clr', '0', 'del'].map(k =>
        '<button class="pin-key' + (k.length > 1 ? ' pin-fn' : '') + '" data-k="' + k + '" aria-label="' + (k === 'del' ? 'Delete' : k === 'clr' ? 'Clear' : k) + '">' +
        (k === 'del' ? '⌫' : k === 'clr' ? 'Clear' : k) + '</button>').join('') + '</div></div>';
    const dots = C.$('#pinDots'), err = C.$('#ownErr'), pad = C.app.querySelector('.pin-pad');
    let busy = false;
    const draw = () => dots.querySelectorAll('span').forEach((d, i) => d.classList.toggle('on', i < code.length));
    const tryIt = async () => {
      const now = Date.now();
      if (now < Owner.waitUntil) { err.textContent = 'Too many tries. Wait ' + Math.ceil((Owner.waitUntil - now) / 1000) + ' seconds.'; code = ''; draw(); return; }
      busy = true; pad.classList.add('busy-pad'); err.textContent = 'Checking…';
      try {
        await Owner.unlock(code);
        Owner.fails = 0; document.removeEventListener('keydown', onKey); C.go({ name: 'owner' });
      } catch (e) {
        Owner.fails++;
        if (Owner.fails >= 5) { Owner.waitUntil = Date.now() + 30000; Owner.fails = 0; }
        err.textContent = e.message === 'nocrypto' ? 'This browser can\'t unlock the owner section.' : 'Wrong code. Try again.';
        dots.classList.add('shake'); setTimeout(() => dots.classList.remove('shake'), 400);
        code = ''; draw();
      } finally { busy = false; pad.classList.remove('busy-pad'); }
    };
    const press = (k) => {
      if (busy) return;
      if (k === 'del') code = code.slice(0, -1);
      else if (k === 'clr') code = '';
      else if (/^\d$/.test(k) && code.length < LEN) code += k;
      if (code.length) err.textContent = '';
      draw();
      if (code.length === LEN) tryIt();
    };
    pad.querySelectorAll('.pin-key').forEach(b => b.onclick = () => press(b.dataset.k));
    function onKey(e) {
      if (!C.view || C.view.name !== 'owner' || Owner.data) { document.removeEventListener('keydown', onKey); return; }
      if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del');
    }
    document.addEventListener('keydown', onKey);
  }

  // ---------- Sign Code Library ----------
  function allSections(id) {
    const j = K.jurisdictions[id];
    return (j.install || []).concat((Owner.data.codes && Owner.data.codes[id]) || []);
  }
  function renderOwnerCodes(v) {
    C.setTop('Sign Code Library', true, false);
    const ids = Object.keys(K.jurisdictions);
    C.app.innerHTML = head('Sign Code Library', 'Researched ' + K.researched + '. Search any word, e.g. "feather", "monument", "15 ft", "banner permit".') +
      '<input type="search" id="codeQ" class="hub-search" placeholder="Search all jurisdictions…" value="' + esc(v.q || '') + '">' +
      '<div id="codeRes"></div>';
    const q = C.$('#codeQ'), res = C.$('#codeRes');
    const draw = () => {
      const term = q.value.trim().toLowerCase();
      C.view.q = q.value;
      if (!term) {
        res.innerHTML = '<div class="hub-list">' + ids.map(id => {
          const j = K.jurisdictions[id];
          return '<button class="hub-card" data-id="' + id + '"><b>' + esc(j.name) + '</b>' + badge(j) + '<small>' + esc(j.county) + ' County · ' + esc(j.headline) + '</small></button>';
        }).join('') + '</div>';
      } else {
        const hits = [];
        ids.forEach(id => {
          const j = K.jurisdictions[id];
          const lines = [];
          if ((j.name + ' ' + j.covers).toLowerCase().includes(term)) lines.push({ h: 'Covers', t: j.covers });
          allSections(id).forEach(s => s.items.forEach(t => { if ((s.h + ' ' + t).toLowerCase().includes(term)) lines.push({ h: s.h, t }); }));
          if (lines.length) hits.push({ id, j, lines });
        });
        res.innerHTML = hits.length ? hits.map(h => '<div class="card hit"><button class="hit-head" data-id="' + h.id + '"><b>' + esc(h.j.name) + '</b> ' + badge(h.j) + ' <span class="hub-chev">›</span></button>' +
          h.lines.slice(0, 6).map(l => '<div class="hit-line"><small>' + esc(l.h) + '</small>' + hilite(l.t, term) + '</div>').join('') +
          (h.lines.length > 6 ? '<div class="hit-more">+' + (h.lines.length - 6) + ' more matches</div>' : '') + '</div>').join('')
          : '<div class="card empty">No matches for “' + esc(q.value) + '”.</div>';
      }
      res.querySelectorAll('[data-id]').forEach(b => b.onclick = () => C.go({ name: 'ownerCode', id: b.dataset.id, q: q.value }));
    };
    q.oninput = draw; draw();
  }
  function hilite(t, term) {
    const s = String(t), i = s.toLowerCase().indexOf(term);
    if (i < 0) return esc(s);
    return esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + term.length)) + '</mark>' + esc(s.slice(i + term.length));
  }
  function badge(j) { return j.status === 'partial' ? '<span class="badge badge-warn">Partial – verify</span>' : ''; }
  function jurisdictionBody(j, sections, term) {
    return '<div class="card"><div class="code-head"><div><h2 style="margin:0">' + esc(j.name) + '</h2><div class="sub" style="margin:4px 0 0">' + esc(j.county) + ' County</div></div>' + badge(j) + '</div>' +
      '<p class="code-covers"><b>Covers:</b> ' + esc(j.covers) + '</p>' +
      '<div class="code-headline">📏 ' + esc(j.headline) + '</div></div>' +
      sections.map(s => '<div class="card"><h3 class="code-h">' + esc(s.h) + '</h3><ul class="code-ul">' + s.items.map(t => '<li>' + (term ? hilite(t, term) : esc(t)) + '</li>').join('') + '</ul></div>').join('') +
      '<div class="card"><h3 class="code-h">Permit office</h3><p style="margin:0 0 6px">' + esc(j.contact.office) + '</p>' +
      (j.contact.phone ? '<p style="margin:0 0 6px"><a href="tel:' + esc(j.contact.phone.replace(/\D/g, '')) + '">📞 ' + esc(j.contact.phone) + '</a></p>' : '') +
      '<p style="margin:0"><a href="' + esc(j.contact.web) + '" target="_blank" rel="noopener">' + esc(j.contact.web) + '</a></p></div>' +
      '<div class="card"><h3 class="code-h">Sources</h3><ul class="code-ul">' + j.sources.map(s => '<li><a href="' + esc(s.u) + '" target="_blank" rel="noopener">' + esc(s.t) + '</a></li>').join('') + '</ul>' +
      '<p class="fine">Researched ' + esc(K.researched) + '. Ordinances change. The permit and the city inspector have the final say.</p></div>';
  }
  function renderOwnerCode(v) {
    const j = K.jurisdictions[v.id]; if (!j) return C.go({ name: 'ownerCodes' });
    C.setTop(j.name, true, false);
    C.app.innerHTML = jurisdictionBody(j, allSections(v.id), (v.q || '').trim().toLowerCase());
  }

  // ---------- Outside Services Pricing ----------
  const CALC_KEY = 'sarbm.ownerCalc.v1';
  function calcSettings() {
    let s = {}; try { s = JSON.parse(localStorage.getItem(CALC_KEY) || '{}'); } catch (e) { /* ignore */ }
    return Object.assign({}, Owner.data.calcDefaults || {}, s);
  }
  function saveCalc(s) { try { localStorage.setItem(CALC_KEY, JSON.stringify(s)); } catch (e) { /* ignore */ } }
  const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (n) => (Math.round(n * 10) / 10).toFixed(1) + '%';

  // Price math. P = selling price before sales tax.
  function priceFor(inp) {
    const t = inp.taxMode === 'none' ? 0 : inp.salesTax / 100;
    const r = (inp.royalty + inp.adFund) / 100;
    const c = (inp.cardFee / 100) * (inp.cardShare / 100) * (1 + t);     // card fees are charged on the total incl. tax
    const T = inp.stateExcise / 100 + (inp.fedTax / 100) * (1 - inp.stateExcise / 100);   // state excise is deductible federally
    const k = 1 - r - c, cost = inp.vendor + inp.other;
    let P;
    if (inp.targetMode === 'dollars') P = (cost + inp.targetDollars / (1 - T)) / k;
    else { const d = k - (inp.targetMargin / 100) / (1 - T); P = d > 0 ? cost / d : NaN; }
    return { P, t, T };
  }
  function breakdown(inp, P, t, T) {
    const tax = P * t, total = P + tax;
    const roy = P * inp.royalty / 100, ad = P * inp.adFund / 100, card = total * (inp.cardFee / 100) * (inp.cardShare / 100);
    const pbt = P - inp.vendor - inp.other - roy - ad - card;
    const itax = Math.max(0, pbt) * T, net = pbt - itax;
    return { P, tax, total, roy, ad, card, pbt, itax, net, margin: P ? net / P * 100 : 0, markup: inp.vendor ? P / inp.vendor : 0 };
  }

  function renderCalc() {
    C.setTop('Outside Services Pricing', true, false);
    const s = calcSettings();
    const f = (id, label, val, suf, step, help) => '<label class="field calc-f">' + label + (help ? ' <small>' + help + '</small>' : '') +
      '<div class="calc-in">' + (suf === '$' ? '<span>$</span>' : '') + '<input type="number" inputmode="decimal" step="' + (step || 'any') + '" id="' + id + '" value="' + esc(val) + '">' + (suf === '%' ? '<span>%</span>' : '') + '</div></label>';
    C.app.innerHTML = head('Outside Services Pricing', 'Enter what the vendor charges you. You get the price that leaves your target profit after sales tax, royalties, card fees and income taxes.') +
      '<div class="calc-grid"><div class="card">' +
      '<h3 class="code-h">This job</h3>' +
      f('cVendor', 'Vendor cost', s.vendor || '', '$', '0.01', 'what the vendor bills you, incl. any tax they charge you') +
      f('cOther', 'Other job costs', s.other || '', '$', '0.01', 'freight, permits, your labor, etc.') +
      '<label class="field">Profit goal<div class="seg" id="cMode"><button data-v="margin">% of price</button><button data-v="dollars">$ amount</button></div></label>' +
      '<div id="cTargetWrap"></div>' +
      '<label class="field">Sales tax<div class="seg" id="cTax"><button data-v="add">Add on top</button><button data-v="included">Built into price</button><button data-v="none">None/exempt</button></div></label>' +
      '<label class="field">Round price up to<div class="seg" id="cRound"><button data-v="0.01">Exact</button><button data-v="1">$1</button><button data-v="5">$5</button><button data-v="10">$10</button></div></label>' +
      '</div><div class="card calc-out" id="cOut"></div></div>' +
      '<details class="card calc-rates"><summary><b>Your rates</b> (saved on this device)</summary>' +
      f('cTaxRate', 'Sales tax rate', s.salesTax, '%', '0.01', 'Davidson & Williamson: 9.25%') +
      f('cRoy', 'Royalty', s.royalty, '%', '0.01', '% of sales, before tax') +
      f('cAd', 'Ad fund / brand fund', s.adFund, '%', '0.01') +
      f('cCard', 'Card processing fee', s.cardFee, '%', '0.01') +
      f('cCardShare', 'Share of jobs paid by card', s.cardShare, '%', '1') +
      f('cFed', 'Federal income tax rate', s.fedTax, '%', '0.1', 'your effective or marginal rate') +
      f('cState', 'TN excise tax', s.stateExcise, '%', '0.1', '6.5% on net earnings for LLCs/corps') +
      '<p class="fine">These start as placeholders. Set them to your actual franchise agreement and your CPA\'s numbers. They stay on this device only.</p></details>';

    let mode = s.targetMode || 'margin', taxMode = s.taxMode || 'add', round = String(s.round || '1');
    const seg = (id, val, set) => {
      const el = C.$('#' + id);
      el.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v === val); b.onclick = () => { set(b.dataset.v); el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); update(); }; });
    };
    const targetUI = () => {
      C.$('#cTargetWrap').innerHTML = mode === 'margin' ? f('cTarget', 'Net profit after taxes, as % of price', s.targetMargin, '%', '0.5')
        : f('cTarget', 'Net profit after taxes, in dollars', s.targetDollars, '$', '1');
      C.$('#cTarget').oninput = update;
    };
    seg('cMode', mode, v => { mode = v; targetUI(); });
    seg('cTax', taxMode, v => { taxMode = v; });
    seg('cRound', round, v => { round = v; });
    targetUI();
    const num = (id) => { const x = parseFloat(C.$('#' + id).value); return isFinite(x) ? x : 0; };
    function update() {
      const inp = {
        vendor: num('cVendor'), other: num('cOther'), targetMode: mode, taxMode,
        targetMargin: mode === 'margin' ? num('cTarget') : s.targetMargin, targetDollars: mode === 'dollars' ? num('cTarget') : s.targetDollars,
        salesTax: num('cTaxRate'), royalty: num('cRoy'), adFund: num('cAd'), cardFee: num('cCard'), cardShare: num('cCardShare'),
        fedTax: num('cFed'), stateExcise: num('cState'), round: parseFloat(round),
      };
      Object.assign(s, inp); saveCalc(s);
      const out = C.$('#cOut');
      if (!inp.vendor && !inp.other) { out.innerHTML = '<div class="calc-empty">Enter a vendor cost to see your price.</div>'; return; }
      let { P, t, T } = priceFor(inp);
      if (!isFinite(P) || P <= 0) { out.innerHTML = '<div class="calc-empty err">That profit goal isn\'t reachable with these rates. Lower the margin.</div>'; return; }
      // rounding: round the number the customer sees
      const step = inp.round || 0.01;
      if (taxMode === 'included') { const Cc = Math.ceil(P * (1 + t) / step) * step; P = Cc / (1 + t); }
      else P = Math.ceil(P / step) * step;
      const b = breakdown(inp, P, t, T);
      const quoteLabel = taxMode === 'included' ? 'Quote (tax included)' : taxMode === 'none' ? 'Quote' : 'Quote (before tax)';
      const quote = taxMode === 'included' ? b.total : b.P;
      const row = (l, v, cls) => '<tr class="' + (cls || '') + '"><td>' + l + '</td><td>' + v + '</td></tr>';
      out.innerHTML = '<div class="calc-big"><small>' + quoteLabel + '</small><div>' + money(quote) + '</div>' +
        '<span>' + (b.markup ? b.markup.toFixed(2) + '× vendor cost' : '') + '</span></div>' +
        '<table class="calc-tbl">' +
        row('Selling price (before tax)', money(b.P)) +
        (t ? row('Sales tax collected (' + inp.salesTax + '%)', money(b.tax)) + row('Customer pays', money(b.total), 'b') : '') +
        row('Vendor cost', '−' + money(inp.vendor)) +
        (inp.other ? row('Other job costs', '−' + money(inp.other)) : '') +
        row('Royalty (' + inp.royalty + '%)', '−' + money(b.roy)) +
        row('Ad fund (' + inp.adFund + '%)', '−' + money(b.ad)) +
        row('Card fees', '−' + money(b.card)) +
        row('Profit before income tax', money(b.pbt), 'b') +
        row('Income taxes (' + pct(T * 100) + ' combined)', '−' + money(b.itax)) +
        row('You keep', money(b.net), 'keep') +
        row('Net margin', pct(b.margin)) + '</table>' +
        '<p class="fine">Sales tax you collect goes to the state (TNTAP). It is never profit. Income-tax figures are estimates; confirm with your CPA.</p>';
    }
    C.app.querySelectorAll('input').forEach(i => i.addEventListener('input', update));
    update();
  }

  // =====================================================================
  // SALES
  // =====================================================================
  function renderSales() {
    C.setTop('Sales', true, false);
    const items = [
      { ico: '🛍️', title: 'Standard Products', sub: S.productGroups.reduce((n, g) => n + g.items.length, 0) + ' products with photos. Present mode for clients.', go: () => C.go({ name: 'products' }) },
      { ico: '🏢', title: 'Sign Types', sub: 'Monument · Channel Letters · Lightboxes · Dimensional Letters', go: () => C.go({ name: 'signTypes' }) },
      { ico: '📄', title: 'Industry One-Sheets', sub: S.oneSheets.length + ' industries · Present or email as a PDF', go: () => C.go({ name: 'oneSheets' }) },
      { ico: '🧱', title: 'Materials Guide', sub: 'Answer "what\'s it made of / how long will it last?"', go: () => C.go({ name: 'materials', from: 'sales' }) },
    ];
    C.app.innerHTML = head('Sales', 'Show clients in the field. No pricing appears anywhere in this section.') + menu(items);
    bindMenu(items);
  }
  function allProducts() { const a = []; S.productGroups.forEach(g => g.items.forEach((p, i) => a.push(Object.assign({ group: g.id, gname: g.name, idx: i }, p)))); return a; }
  function productSlides(list) { return list.map(p => ({ img: p.img, title: p.name, caption: p.blurb })); }
  function renderProducts(v) {
    C.setTop('Standard Products', true, false);
    const group = v.group || 'all';
    const groups = [{ id: 'all', name: 'All' }].concat(S.productGroups.map(g => ({ id: g.id, name: g.name })));
    const list = allProducts().filter(p => group === 'all' || p.group === group);
    C.app.innerHTML = '<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:10px"><h1 style="margin:0">Standard Products</h1>' +
      '<button class="btn btn-primary" id="present">▶ Present</button></div>' +
      '<div class="chips">' + groups.map(g => '<button class="chip' + (g.id === group ? ' on' : '') + '" data-g="' + g.id + '">' + esc(g.name) + '</button>').join('') + '</div>' +
      '<div class="prod-grid">' + list.map((p, i) => '<button class="prod-card" data-i="' + i + '"><div class="prod-img"><img src="' + p.img + '" alt="" loading="lazy"></div>' +
        '<div class="prod-name">' + esc(p.name) + '</div><div class="prod-where">' + esc(p.where) + '</div></button>').join('') + '</div>';
    C.app.querySelectorAll('.chip').forEach(b => b.onclick = () => C.go({ name: 'products', group: b.dataset.g }));
    C.app.querySelectorAll('.prod-card').forEach(b => b.onclick = () => { const p = list[+b.dataset.i]; C.go({ name: 'product', group, pg: p.group, idx: p.idx }); });
    C.$('#present').onclick = () => Presenter.show(productSlides(list), 0);
  }
  function renderProduct(v) {
    const g = S.productGroups.find(x => x.id === v.pg); const p = g && g.items[v.idx];
    if (!p) return C.go({ name: 'products' });
    C.setTop(g.name, true, false);
    C.app.innerHTML = '<div class="prod-detail card"><div class="prod-detail-img"><img src="' + p.img + '" alt=""></div><div class="prod-detail-txt">' +
      '<h1>' + esc(p.name) + '</h1><div class="prod-where" style="margin-bottom:12px">' + esc(p.where) + '</div><p class="prod-blurb">' + esc(p.blurb) + '</p>' +
      '<button class="btn btn-primary" id="present">▶ Present full screen</button></div></div>';
    C.$('#present').onclick = () => Presenter.show(productSlides(g.items), v.idx);
  }

  function renderSignTypes() {
    C.setTop('Sign Types', true, false);
    C.app.innerHTML = head('Sign Types', 'Permanent signage. Tap a type to see examples and what to ask the client.') +
      '<div class="prod-grid">' + S.signTypes.map(t => '<button class="prod-card" data-id="' + t.id + '"><div class="prod-img svg">' + drawing((t.drawings || [t.id])[0]) + '</div>' +
        '<div class="prod-name">' + esc(t.name) + '</div></button>').join('') + '</div>';
    C.app.querySelectorAll('.prod-card').forEach(b => b.onclick = () => C.go({ name: 'signType', id: b.dataset.id }));
  }
  function renderSignType(v) {
    const t = S.signTypes.find(x => x.id === v.id); if (!t) return C.go({ name: 'signTypes' });
    C.setTop('Sign Types', true, false);
    // drawings show on the Sign Types tiles; inside a category show real job photos (drawing only if none yet)
    const pics = t.photos.length ? t.photos.map(src => ({ img: src })) : (t.drawings || [t.id]).map(d => ({ svg: drawing(d) }));
    C.app.innerHTML = '<div class="row" style="justify-content:space-between;align-items:center;margin-bottom:8px"><h1 style="margin:0">' + esc(t.name) + '</h1>' +
      '<button class="btn btn-primary" id="present">▶ Present</button></div>' +
      '<p class="prod-blurb">' + esc(t.blurb) + '</p>' +
      '<div class="gallery">' + pics.map((p, i) => '<button class="gal-item" data-i="' + i + '">' + (p.img ? '<img src="' + p.img + '" alt="">' : p.svg) + '</button>').join('') + '</div>' +
      '<div class="card"><h3 class="code-h">Ask the client</h3><ul class="code-ul">' + t.ask.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul></div>';
    const slides = pics.map(p => ({ img: p.img, svg: p.svg, title: t.name, caption: t.blurb }));
    C.app.querySelectorAll('.gal-item').forEach(b => b.onclick = () => Presenter.show(slides, +b.dataset.i));
    C.$('#present').onclick = () => Presenter.show(slides, 0);
  }

  // Opens the device's email app with the one-sheet PDF attached (works offline: the PDFs ship with the app).
  async function emailOneSheet(o, btn) {
    const fname = o.file || (o.name + '.pdf');
    const subject = o.subject || ('Signarama Belle Meade – ' + o.name + ' Signage');
    const body = (o.body || ('Hi,\n\nAttached is our ' + o.name + ' signage overview. I\'d be glad to walk your property and put together a plan.\n\n')) +
      'Signarama Belle Meade\n(615) 891-1012\nwww.signarama-bellemeade.com\n95 White Bridge Pk., Suite 104, Nashville, TN 37205';
    const label = btn.textContent; btn.disabled = true; btn.textContent = 'Preparing…';
    try {
      const buf = await (await fetch(o.pdf)).arrayBuffer();
      const B = C.Bridge;
      if (B && B.stageChunk && (B.emailPdfStaged || B.savePdfStaged)) {
        const job = 'mail' + Date.now();
        const bytes = new Uint8Array(buf), step = 192 * 1024;   // multiple of 3 so each piece is valid base64
        for (let i = 0, k = 0; i < bytes.length; i += step) {
          let bin = ''; const part = bytes.subarray(i, i + step);
          for (let j = 0; j < part.length; j += 8192) bin += String.fromCharCode.apply(null, part.subarray(j, j + 8192));
          const err = B.stageChunk(job, 0, fname, 'application/pdf', 'b64', btoa(bin));
          if (err) { B.stageDiscard(job); throw new Error(err); }
        }
        if (B.emailPdfStaged) {
          const err = B.emailPdfStaged(job, fname, subject, body);
          if (err) throw new Error(err);
        } else {
          // Older installed app: save the PDF; its dialog has a Share / Email button.
          C.toast(B.savePdfStaged(job, fname) + ' Tap Share / Email. (Update the app for one-tap email.)');
        }
        return;
      }
      const file = new File([buf], fname, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: subject, text: body }); }
        catch (e) { if (e.name !== 'AbortError') throw e; }
        return;
      }
      // Computer or older browser: download the PDF, then open a new email to attach it to.
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = fname;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      location.href = 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      C.toast('PDF downloaded. Attach it to the email that just opened.');
    } catch (e) {
      C.toast('Could not email the PDF: ' + e.message);
    } finally { btn.disabled = false; btn.textContent = label; }
  }

  function renderOneSheets() {
    C.setTop('Industry One-Sheets', true, false);
    C.app.innerHTML = head('Industry One-Sheets', 'Tap one to view, Present it full screen, or email it as a PDF.') +
      '<div class="prod-grid">' + S.oneSheets.map(o => '<button class="prod-card" data-id="' + o.id + '"><div class="prod-img sheet"><img src="' + o.pages[0] + '" alt="" loading="lazy"></div>' +
        '<div class="prod-name">' + esc(o.name) + '</div><div class="prod-where">' + o.pages.length + ' page' + (o.pages.length > 1 ? 's' : '') + '</div></button>').join('') + '</div>';
    C.app.querySelectorAll('.prod-card').forEach(b => b.onclick = () => C.go({ name: 'oneSheet', id: b.dataset.id }));
  }
  function renderOneSheet(v) {
    const o = S.oneSheets.find(x => x.id === v.id); if (!o) return C.go({ name: 'oneSheets' });
    C.setTop(o.name, true, false);
    C.app.innerHTML = '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px"><h1 style="margin:0">' + esc(o.name) + '</h1>' +
      '<div class="row" style="gap:8px">' + (o.pdf ? '<button class="btn" id="emailPdf">✉ Email PDF</button>' : '') + '<button class="btn btn-primary" id="present">▶ Present</button></div></div>' +
      '<div class="sheet-pages">' + o.pages.map((p, i) => '<button class="sheet-page" data-i="' + i + '"><img src="' + p + '" alt="Page ' + (i + 1) + '"></button>').join('') + '</div>';
    const slides = o.pages.map(p => ({ img: p, page: true }));
    C.app.querySelectorAll('.sheet-page').forEach(b => b.onclick = () => Presenter.show(slides, +b.dataset.i));
    C.$('#present').onclick = () => Presenter.show(slides, 0);
    const eb = C.$('#emailPdf'); if (eb) eb.onclick = () => emailOneSheet(o, eb);
  }

  // =====================================================================
  // INSTALLATION
  // =====================================================================
  function renderInstall() {
    C.setTop('Installation', true, false);
    const items = [
      { ico: '📋', title: 'Site Surveys', sub: 'Start or open a survey, photos, measurements, PDF', go: () => C.go({ name: 'home' }) },
      { ico: '📏', title: 'Sign Code Field Guide', sub: 'Pick the city: how far from the street, heights, temporary sign rules', go: () => C.go({ name: 'codes' }) },
      { ico: '⛑️', title: 'Before You Dig & Safety', sub: 'Tennessee 811, right-of-way, 20 ft work-height limit', go: () => C.go({ name: 'safety' }) },
    ];
    C.app.innerHTML = head('Installation') + menu(items);
    bindMenu(items);
  }
  function renderCodes() {
    C.setTop('Sign Code Field Guide', true, false);
    const cities = K.cities.slice().sort((a, b) => a.name.localeCompare(b.name));
    C.app.innerHTML = head('Which city is the job in?', 'Use the city the property is actually in (city limits), not the mailing address.') +
      '<div class="city-grid">' + cities.map(c => {
        const j = K.jurisdictions[c.j];
        return '<button class="city-btn" data-c="' + esc(c.name) + '"><b>' + esc(c.name) + '</b><small>' + esc(j.headline) + '</small>' + (j.status === 'partial' ? '<span class="badge badge-warn">Partial</span>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="card" style="margin-top:18px"><h3 class="code-h">Everywhere</h3><ul class="code-ul">' + K.everywhere.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul></div>';
    C.app.querySelectorAll('.city-btn').forEach(b => b.onclick = () => { const c = K.cities.find(x => x.name === b.dataset.c); C.go({ name: 'code', j: c.j, city: c.name }); });
  }
  function renderCode(v) {
    const j = K.jurisdictions[v.j]; if (!j) return C.go({ name: 'codes' });
    C.setTop(v.city || j.name, true, false);
    C.app.innerHTML = (j.status === 'partial' ? '<div class="warn-bar">⚠️ Only partly researched so far. Call the permit office before installing anything not listed here.</div>' : '') +
      jurisdictionBody(j, j.install, '');
  }
  function renderSafety() {
    C.setTop('Before You Dig & Safety', true, false);
    C.app.innerHTML = head('Before You Dig & Safety') +
      '<div class="card big-alert"><div class="big-num">811</div><div><b>Call before you dig. Every post hole, every time.</b><br>Dial 811 or go to tn811.com at least 3 working days before digging. Wait until every utility has marked or cleared, and hand-dig near the paint and flags.</div></div>' +
      '<div class="card"><h3 class="code-h">Right-of-way check</h3><ul class="code-ul">' + K.everywhere.slice(0, 3).map(t => '<li>' + esc(t) + '</li>').join('') +
      '<li>Measure from the right-of-way line (or edge of pavement where the city says so), not from the middle of the road, unless the city guide says centerline.</li>' +
      '<li>Match the stamped permit drawing. If the site doesn\'t match the drawing, stop and call the shop.</li></ul></div>' +
      '<div class="card big-alert alert-red"><div class="big-num">20 ft</div><div><b>Work-height limit.</b><br>Our insurance covers work at 20 ft and below. Don\'t work above 20 ft unless the owner has OK\'d it for that job.</div></div>' +
      '<div class="card"><h3 class="code-h">Job-site basics</h3><ul class="code-ul">' +
      '<li>Lit signs: power must be off and locked out before opening a cabinet or touching wiring</li>' +
      '<li>Ladders and lifts on firm, level ground. Watch for overhead power lines: keep the lift and long panels well clear</li>' +
      '<li>Cones and a spotter when working near traffic or a driveway</li>' +
      '<li>Take before and after photos for the job file</li></ul></div>';
  }

  // =====================================================================
  // PRODUCTION
  // =====================================================================
  function renderProduction() {
    C.setTop('Production', true, false);
    const items = [
      { ico: '🧱', title: 'Materials Guide', sub: P.materials.length + ' substrates and films: thickness, life span, best uses', go: () => C.go({ name: 'materials' }) },
      { ico: '📐', title: 'Art Specs & Templates', sub: P.artSpecs.map(a => a.name.split(' (')[0]).join(' · '), go: () => C.go({ name: 'specs' }) },
      { ico: '♿', title: 'ADA Sign Quick Reference', sub: 'Mounting heights, tactile text, braille, contrast', go: () => C.go({ name: 'ada' }) },
    ];
    C.app.innerHTML = head('Production') + menu(items);
    bindMenu(items);
  }
  function renderMaterials(v) {
    C.setTop('Materials Guide', true, false);
    C.app.innerHTML = head('Materials Guide', 'Life spans are typical outdoor ranges. Sun, ink and laminate all change the real number.') +
      '<input type="search" id="matQ" class="hub-search" placeholder="Search materials or uses (e.g. monument, window, yard)…"><div id="matRes"></div>';
    const q = C.$('#matQ'), res = C.$('#matRes');
    const draw = () => {
      const t = q.value.trim().toLowerCase();
      const list = P.materials.filter(m => !t || JSON.stringify(m).toLowerCase().includes(t));
      res.innerHTML = list.map(m => '<div class="card mat"><h3 class="code-h">' + esc(m.name) + '</h3><div class="mat-tags"><span>' + esc(m.where) + '</span><span>' + esc(m.thick) + '</span><span>' + esc(m.life) + '</span></div>' +
        '<p><b>Best for:</b> ' + esc(m.uses) + '</p><p class="mat-tip">💡 ' + esc(m.tips) + '</p></div>').join('') || '<div class="card empty">No matches.</div>';
    };
    q.oninput = draw; draw();
  }
  function renderSpecs() {
    C.setTop('Art Specs & Templates', true, false);
    const guides = P.artSpecs.map((a, i) => ({ a, i })).filter(x => /for clients/.test(x.a.name));
    const nTpl = P.artSpecs.length - guides.length;
    const items = guides.map(({ a, i }) => ({ ico: '📘', title: a.name.replace(/\s*\(for clients\)/, ''), sub: 'Client guide · Email PDF', go: () => C.go({ name: 'spec', i }) }))
      .concat([{ ico: '📁', title: 'Product Artwork Templates', sub: nTpl + ' vendor templates · bleed, safe and finished sizes', go: () => C.go({ name: 'specTemplates' }) }]);
    C.app.innerHTML = head('Art Specs & Templates', 'Client artwork guides and product templates. Open one to view it or email the PDF.') + menu(items);
    bindMenu(items);
  }
  function renderSpecTemplates() {
    C.setTop('Product Artwork Templates', true, false);
    const items = P.artSpecs.map((a, i) => ({ a, i })).filter(x => !/for clients/.test(x.a.name))
      .map(({ a, i }) => ({ ico: '📐', title: a.name, sub: 'Vendor template · Email PDF', go: () => C.go({ name: 'spec', i }) }));
    C.app.innerHTML = head('Product Artwork Templates', 'Bleed, safe and finished sizes from the vendor templates.') + menu(items);
    bindMenu(items);
  }
  function renderSpec(v) {
    const a = P.artSpecs[v.i]; if (!a) return C.go({ name: 'specs' });
    const pages = a.pages || [a.img];
    C.setTop('Art Specs', true, false);
    C.app.innerHTML = '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:12px"><h1 style="margin:0">' + esc(a.name) + '</h1>' +
      (a.pdf ? '<button class="btn" id="emailPdf">✉ Email PDF</button>' : '') + '</div>' +
      '<div class="spec-pages">' + pages.map((src, k) => '<button class="card spec-img" data-k="' + k + '"><img src="' + src + '" alt="Page ' + (k + 1) + '"></button>').join('') + '</div>' +
      '<div class="card"><table class="calc-tbl spec-tbl">' +
      a.rows.map(r => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>').join('') + '</table></div>';
    C.app.querySelectorAll('.spec-img').forEach(b => b.onclick = () => Presenter.show(pages.map(src => ({ img: src, page: true })), +b.dataset.k));
    const eb = C.$('#emailPdf'); if (eb) eb.onclick = () => emailOneSheet({ name: a.name, pdf: a.pdf, file: a.file,
      subject: a.subject || ('Signarama Belle Meade – ' + a.name + ' Art Specs'),
      body: a.body || 'Hi,\n\nAttached are the artwork specs and template for the ' + a.name + '. Please set your file up to these sizes (bleed, safe area and finished size), and let us know if you have any questions.\n\n' }, eb);
  }
  function renderAda() {
    C.setTop('ADA Quick Reference', true, false);
    C.app.innerHTML = head('ADA Sign Quick Reference', P.ada.note) +
      '<div class="ada-fig card">' + adaFigure() + '</div>' +
      P.ada.sections.map(s => '<div class="card"><h3 class="code-h">' + esc(s.title) + '</h3><ul class="code-ul">' + s.items.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul></div>').join('');
  }

  // =====================================================================
  // PRESENTER (full-screen slides: swipe, arrows, tap edges)
  // =====================================================================
  const Presenter = {
    open: false, slides: [], i: 0, el: null,
    show(slides, i) {
      this.slides = slides; this.i = i || 0; this.open = true;
      const el = document.createElement('div'); el.className = 'presenter'; this.el = el;
      el.innerHTML = '<div class="pr-stage"></div><button class="pr-x" aria-label="Close">✕</button>' +
        '<button class="pr-nav pr-prev" aria-label="Previous">‹</button><button class="pr-nav pr-next" aria-label="Next">›</button><div class="pr-count"></div>';
      document.body.appendChild(el);
      el.querySelector('.pr-x').onclick = () => this.close();
      el.querySelector('.pr-prev').onclick = (e) => { e.stopPropagation(); this.go(-1); };
      el.querySelector('.pr-next').onclick = (e) => { e.stopPropagation(); this.go(1); };
      let x0 = null;
      el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
      el.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) this.go(dx < 0 ? 1 : -1); x0 = null; });
      this.key = (e) => { if (e.key === 'ArrowRight') this.go(1); else if (e.key === 'ArrowLeft') this.go(-1); else if (e.key === 'Escape') this.close(); };
      document.addEventListener('keydown', this.key);
      try { if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); } catch (e) { /* ignore */ }
      this.draw();
    },
    go(d) { const n = this.i + d; if (n < 0 || n >= this.slides.length) return; this.i = n; this.draw(); },
    draw() {
      const s = this.slides[this.i], st = this.el.querySelector('.pr-stage');
      st.innerHTML = '<div class="pr-slide' + (s.page ? ' pr-page' : '') + '">' +
        '<div class="pr-media">' + (s.img ? '<img src="' + s.img + '" alt="">' : (s.svg || '')) + '</div>' +
        (s.title || s.caption ? '<div class="pr-text">' + (s.title ? '<h2>' + esc(s.title) + '</h2>' : '') + (s.caption ? '<p>' + esc(s.caption) + '</p>' : '') +
          '<div class="pr-brand">Signarama Belle Meade · (615) 891-1012 · Signarama-BelleMeade.com</div></div>' : '') + '</div>';
      this.el.querySelector('.pr-count').textContent = this.slides.length > 1 ? (this.i + 1) + ' / ' + this.slides.length : '';
      this.el.querySelector('.pr-prev').style.visibility = this.i > 0 ? 'visible' : 'hidden';
      this.el.querySelector('.pr-next').style.visibility = this.i < this.slides.length - 1 ? 'visible' : 'hidden';
    },
    close() {
      if (!this.open) return;
      this.open = false; document.removeEventListener('keydown', this.key);
      try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* ignore */ }
      this.el.remove(); this.el = null;
    },
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && Presenter.open && Presenter._wasFs) Presenter.close(); Presenter._wasFs = !!document.fullscreenElement; });

  // =====================================================================
  // DRAWINGS (stand-ins until real job photos are added)
  // =====================================================================
  function drawing(id) {
    const sky = '<rect width="400" height="300" fill="#EEF2F5"/>';
    const red = '#AF1E2D';
    const d = {
      monument: sky + '<rect y="230" width="400" height="70" fill="#9CC17F"/><ellipse cx="200" cy="248" rx="170" ry="14" fill="#7FA866"/>' +
        '<rect x="80" y="110" width="240" height="135" rx="4" fill="#B8A58C"/><rect x="80" y="110" width="240" height="135" rx="4" fill="url(#st)" opacity=".35"/>' +
        '<rect x="70" y="98" width="260" height="18" rx="3" fill="#8D7B65"/><rect x="104" y="128" width="192" height="80" rx="3" fill="#F6F4EF"/>' +
        '<text x="200" y="166" text-anchor="middle" font-family="Georgia,serif" font-size="28" fill="' + red + '" font-weight="700">LAKESIDE</text>' +
        '<text x="200" y="192" text-anchor="middle" font-family="Helvetica,Arial" font-size="13" letter-spacing="4" fill="#444">APARTMENTS</text>' +
        '<text x="200" y="234" text-anchor="middle" font-family="Helvetica,Arial" font-size="14" fill="#F6F4EF" font-weight="700">1200</text>' +
        '<g fill="#6E9A55"><circle cx="70" cy="238" r="18"/><circle cx="330" cy="238" r="18"/><circle cx="98" cy="244" r="12"/><circle cx="302" cy="244" r="12"/></g>' +
        '<defs><pattern id="st" width="40" height="20" patternUnits="userSpaceOnUse"><path d="M0 20H40M20 0V10M0 10H40M0 0V10" stroke="#6b5a44" stroke-width="1" fill="none"/></pattern></defs>',
      channel: '<rect width="400" height="300" fill="#1E2A38"/><rect y="40" width="400" height="260" fill="#C9C3B8"/>' +
        '<g stroke="#B5AEA2" stroke-width="1">' + Array.from({ length: 13 }, (_, r) => '<line x1="0" y1="' + (40 + r * 20) + '" x2="400" y2="' + (40 + r * 20) + '"/>').join('') + '</g>' +
        '<rect x="48" y="112" width="304" height="10" rx="2" fill="#6C6F73"/>' +
        '<g font-family="Helvetica,Arial" font-weight="900" font-size="52" text-anchor="middle" filter="url(#gl)"><text x="200" y="108" fill="' + red + '" stroke="#5c0f17" stroke-width="2" paint-order="stroke">CEDAR &amp; CO</text></g>' +
        '<rect x="30" y="150" width="340" height="150" fill="#2D3E50"/><rect x="40" y="160" width="155" height="140" fill="#6F92B0"/><rect x="205" y="160" width="155" height="140" fill="#6F92B0"/>' +
        '<path d="M40 160 L120 160 L40 240Z M205 160 L270 160 L205 225Z" fill="#fff" opacity=".18"/><rect x="170" y="200" width="60" height="100" fill="#22303D"/>' +
        '<rect x="30" y="140" width="340" height="12" fill="' + red + '"/>' +
        '<defs><filter id="gl" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>',
      lightbox: '<rect width="400" height="300" fill="#1E2A38"/><rect y="30" width="400" height="270" fill="#D8D2C6"/>' +
        '<g stroke="#C4BDB0" stroke-width="1">' + Array.from({ length: 14 }, (_, r) => '<line x1="0" y1="' + (30 + r * 20) + '" x2="400" y2="' + (30 + r * 20) + '"/>').join('') + '</g>' +
        '<ellipse cx="200" cy="95" rx="190" ry="70" fill="#FFF3C4" opacity=".18"/>' +
        '<rect x="62" y="52" width="276" height="86" rx="5" fill="#2B2F35"/>' +
        '<rect x="70" y="60" width="260" height="70" rx="2" fill="#FFFDF4"/><rect x="70" y="60" width="260" height="70" rx="2" fill="url(#lbg)"/>' +
        '<text x="200" y="104" text-anchor="middle" font-family="Helvetica,Arial" font-size="34" font-weight="900" fill="' + red + '">BLUE OAK</text>' +
        '<text x="200" y="123" text-anchor="middle" font-family="Helvetica,Arial" font-size="11" letter-spacing="4" fill="#333">COFFEE &amp; BAKERY</text>' +
        '<rect x="30" y="160" width="340" height="140" fill="#2D3E50"/><rect x="40" y="170" width="150" height="130" fill="#6F92B0"/><rect x="210" y="170" width="150" height="130" fill="#6F92B0"/>' +
        '<path d="M40 170 L110 170 L40 240Z M210 170 L270 170 L210 230Z" fill="#fff" opacity=".18"/><rect x="172" y="205" width="56" height="95" fill="#22303D"/>' +
        '<path d="M24 150 H376 L360 168 H40Z" fill="' + red + '"/>' +
        '<defs><radialGradient id="lbg" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#F2E6B8" stop-opacity=".5"/></radialGradient></defs>',
      pylon: '<rect width="400" height="300" fill="#EEF2F5"/><rect y="270" width="400" height="30" fill="#9CC17F"/>' +
        '<rect x="168" y="150" width="16" height="125" fill="#6C7177"/><rect x="216" y="150" width="16" height="125" fill="#6C7177"/>' +
        '<rect x="110" y="20" width="180" height="140" rx="4" fill="#30343A"/>' +
        '<rect x="118" y="28" width="164" height="42" fill="' + red + '"/><text x="200" y="57" text-anchor="middle" font-family="Helvetica,Arial" font-size="17" font-weight="800" fill="#fff">OAKVIEW PLAZA</text>' +
        '<rect x="118" y="74" width="164" height="26" fill="#fff"/><text x="200" y="93" text-anchor="middle" font-family="Helvetica,Arial" font-size="14" font-weight="700" fill="#2F3A45">Bluebird Café</text>' +
        '<rect x="118" y="103" width="164" height="26" fill="#fff"/><text x="200" y="122" text-anchor="middle" font-family="Georgia,serif" font-size="14" font-weight="700" fill="#2E7D32">Maple Dental</text>' +
        '<rect x="118" y="132" width="164" height="22" fill="#fff"/><text x="200" y="148" text-anchor="middle" font-family="Helvetica,Arial" font-size="12" font-weight="700" fill="#555">NOW LEASING</text>' +
        '<rect x="140" y="262" width="120" height="14" rx="3" fill="#B8A58C"/>',
      neon: '<rect width="400" height="300" fill="#1B1B22"/><rect x="60" y="60" width="280" height="170" rx="16" fill="#fff" opacity=".06" stroke="#fff" stroke-opacity=".15"/>' +
        '<g fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#ng)">' +
        '<text x="200" y="135" text-anchor="middle" font-family="Brush Script MT,Segoe Script,cursive" font-style="italic" font-size="64" stroke="#FF4FD8" stroke-width="3">Good Vibes</text>' +
        '<text x="200" y="200" text-anchor="middle" font-family="Helvetica,Arial" font-weight="700" font-size="36" letter-spacing="6" stroke="#4FE3FF" stroke-width="2.5">ONLY</text></g>' +
        '<path d="M200 230 C 205 260, 190 270, 200 300" stroke="#888" stroke-width="1.5" fill="none"/>' +
        '<defs><filter id="ng" x="-20%" y="-40%" width="140%" height="180%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>',
      'dim-int': '<rect width="400" height="300" fill="#F4F1EC"/><rect y="230" width="400" height="70" fill="#C9B79C"/><rect x="0" y="226" width="400" height="6" fill="#B09B7D"/>' +
        '<rect x="70" y="60" width="260" height="120" fill="#2F3A45"/><g filter="url(#sh)"><text x="200" y="128" text-anchor="middle" font-family="Helvetica,Arial" font-size="34" font-weight="300" letter-spacing="4" fill="#D9DDE1">NORTHGATE</text>' +
        '<rect x="120" y="144" width="160" height="4" fill="' + red + '"/></g><text x="200" y="168" text-anchor="middle" font-family="Helvetica,Arial" font-size="12" letter-spacing="5" fill="#B5BCC3">PARTNERS</text>' +
        '<rect x="140" y="195" width="120" height="34" rx="4" fill="#E6DED1"/><rect x="132" y="190" width="136" height="8" rx="2" fill="#D3C7B4"/>' +
        '<defs><filter id="sh"><feDropShadow dx="3" dy="4" stdDeviation="2" flood-opacity=".5"/></filter></defs>',
      'dim-ext': sky + '<rect y="60" width="400" height="240" fill="#B5674D"/><g stroke="#9A5640" stroke-width="1">' +
        Array.from({ length: 12 }, (_, r) => '<line x1="0" y1="' + (60 + r * 20) + '" x2="400" y2="' + (60 + r * 20) + '"/>').join('') + '</g>' +
        '<g filter="url(#sh2)"><text x="200" y="140" text-anchor="middle" font-family="Georgia,serif" font-size="48" font-weight="700" fill="#2B2B2B">HARPETH</text>' +
        '<text x="200" y="176" text-anchor="middle" font-family="Helvetica,Arial" font-size="18" letter-spacing="8" fill="#2B2B2B">HARDWARE</text></g>' +
        '<rect x="150" y="210" width="100" height="90" fill="#2B3A42"/><rect x="0" y="292" width="400" height="8" fill="#888"/>' +
        '<defs><filter id="sh2"><feDropShadow dx="4" dy="4" stdDeviation="2" flood-opacity=".45"/></filter></defs>',
      window: '<rect width="400" height="300" fill="#E9E4DC"/><rect y="270" width="400" height="30" fill="#B7B0A6"/>' +
        '<rect x="30" y="40" width="340" height="232" fill="#2B2B2B"/>' +
        '<rect x="40" y="50" width="200" height="214" fill="#9FB8C6"/><rect x="250" y="50" width="110" height="214" fill="#9FB8C6"/>' +
        '<path d="M40 50 L120 50 L40 160 Z M250 50 L300 50 L250 120 Z" fill="#fff" opacity=".22"/>' +
        '<rect x="40" y="150" width="200" height="56" fill="#fff" opacity=".55"/>' +
        '<text x="140" y="186" text-anchor="middle" font-family="Helvetica,Arial" font-weight="700" font-size="26" letter-spacing="5" fill="#9FB8C6">MAPLE</text>' +
        '<text x="140" y="110" text-anchor="middle" font-family="Georgia,serif" font-size="30" fill="#fff">Maple &amp; Co.</text>' +
        '<text x="140" y="132" text-anchor="middle" font-family="Helvetica,Arial" font-size="11" letter-spacing="4" fill="#fff">BOUTIQUE · GIFTS</text>' +
        '<g fill="#fff" font-family="Helvetica,Arial" text-anchor="middle"><text x="305" y="118" font-size="11" font-weight="700">HOURS</text>' +
        '<text x="305" y="136" font-size="9">MON–SAT 10–7</text><text x="305" y="150" font-size="9">SUN 12–5</text></g>' +
        '<rect x="342" y="150" width="6" height="40" rx="3" fill="#C9C9C9"/>' +
        '<g fill="' + red + '"><circle cx="70" cy="236" r="3"/><circle cx="210" cy="236" r="3"/></g><rect x="70" y="234" width="140" height="4" fill="' + red + '" opacity=".8"/>',
    };
    return '<svg viewBox="0 0 400 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Illustration">' + (d[id] || sky) + '</svg>';
  }
  function adaFigure() {
    return '<svg viewBox="0 0 420 300" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="ADA mounting diagram">' +
      '<rect width="420" height="300" fill="#fff"/><line x1="20" y1="270" x2="400" y2="270" stroke="#333" stroke-width="3"/>' +
      '<rect x="60" y="40" width="110" height="230" fill="#E9E2D6" stroke="#8D7B65" stroke-width="3"/><circle cx="155" cy="160" r="6" fill="#8D7B65"/><text x="115" y="30" text-anchor="middle" font-size="13" font-family="Helvetica,Arial" fill="#333">Door</text>' +
      '<rect x="200" y="96" width="70" height="70" rx="4" fill="#2F3A45"/><text x="235" y="124" text-anchor="middle" font-size="14" font-weight="700" font-family="Helvetica,Arial" fill="#fff">ROOM</text>' +
      '<text x="235" y="142" text-anchor="middle" font-size="14" font-weight="700" font-family="Helvetica,Arial" fill="#fff">104</text><g fill="#fff">' +
      [0, 1, 2, 3, 4].map(i => '<circle cx="' + (217 + i * 9) + '" cy="154" r="2"/>').join('') + '</g>' +
      '<line x1="290" y1="140" x2="290" y2="270" stroke="#AF1E2D" stroke-width="2"/><line x1="282" y1="140" x2="298" y2="140" stroke="#AF1E2D" stroke-width="2"/>' +
      '<text x="300" y="210" font-size="14" font-family="Helvetica,Arial" fill="#AF1E2D" font-weight="700">48" min to baseline</text>' +
      '<text x="300" y="228" font-size="12" font-family="Helvetica,Arial" fill="#AF1E2D">of lowest tactile line</text>' +
      '<line x1="330" y1="112" x2="330" y2="270" stroke="#333" stroke-width="1.5" stroke-dasharray="4 3"/><line x1="322" y1="112" x2="338" y2="112" stroke="#333" stroke-width="1.5"/>' +
      '<text x="340" y="106" font-size="13" font-family="Helvetica,Arial" fill="#333" font-weight="700">60" max</text>' +
      '<text x="235" y="190" text-anchor="middle" font-size="12" font-family="Helvetica,Arial" fill="#555">latch side</text>' +
      '<rect x="190" y="276" width="90" height="16" fill="none" stroke="#2E7D32" stroke-dasharray="4 3"/><text x="235" y="288" text-anchor="middle" font-size="10" font-family="Helvetica,Arial" fill="#2E7D32">18"×18" clear floor</text></svg>';
  }
})();
