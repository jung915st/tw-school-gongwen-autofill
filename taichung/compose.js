/*
 * 「📝 擬稿」視窗（臺中版）：
 *   讀這份公文和併辦公文的本文 → 列出研習場次 → 產生簽辦說明或公告文字。
 * 只讀公文系統的「電子檔」「併案(彙辦)資訊」檢視頁；填進便簽後，儲存與傳送仍由承辦人自己按。
 */
(function (root) {
  'use strict';
  const C = root.GW_COURSES;
  const EATT = '/USER/USER_SHOW_EATTFILE.aspx';
  const MERGE = '/USER/USER_SHOW_MERGE.aspx';
  const VIEW = '/LIB/GDMS_Viewdi.aspx';
  const NEED = '找不到可以讀的本文（可能是紙本或掃描）';

  async function page(url) {
    const r = await fetch(url, { credentials: 'include' });
    if (!r.ok) throw new Error(`公文系統回應 ${r.status}（可能已登出）`);
    return r.text();
  }
  const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
  const args = (el, name) => ((el && el.getAttribute('onclick')) || '').match(new RegExp(name + "\\('([^']+)'\\s*,\\s*'([^']+)'\\)"));
  const query = (m) => `?GDOC_PK=${m[1]}&GOV_FK=${m[2]}`; // 清單上的值已經是網址編碼

  // 主案＋併辦的副案；沒有併辦就只有自己
  async function listDocs(tr, meta) {
    const own = args(tr.querySelector('a[onclick*="EDOCWinOpen"]'), 'EDOCWinOpen');
    if (!own) throw new Error('找不到這份公文的電子檔');
    const docs = [{ docNo: meta.docNo, agency: meta.agency, subject: meta.subject, key: own }];
    const link = args(tr.querySelector('a[onclick*="MERGEWinOpen"]'), 'MERGEWinOpen');
    if (!link) return docs;
    const d = parse(await page(MERGE + query(link)));
    for (const a of d.querySelectorAll('#FKI_GRID1 a[onclick*="WinOpen_Sub"]')) {
      const key = args(a, 'WinOpen_Sub');
      const docNo = a.textContent.trim();
      const cells = [...a.closest('tr').cells].map((c) => c.textContent.trim());
      if (key && !docs.some((x) => x.docNo === docNo)) docs.push({ docNo, agency: cells[2] || '', subject: cells[3] || '', key });
    }
    return docs;
  }
  async function readDoc(doc) {
    const html = await page(EATT + query(doc.key) + '&LINK_DB=');
    const m = html.match(/[^'"\s]*GDMS_Viewdi\.aspx[^'"\s]*/);
    const url = m && new URL(m[0].replace(/&amp;/g, '&'), location.origin + '/USER/');
    if (!url || url.origin !== location.origin || url.pathname !== VIEW) return { ...doc, error: NEED };
    const t = C.readPage(parse(await page(url.href)));
    if (!t.ok) return { ...doc, error: NEED };
    const full = { ...doc, subject: t.subject || doc.subject, agency: doc.agency || t.agency, body: t.body, secret: t.secret };
    const got = C.extract(full);
    return { ...full, deadline: got.deadline, courses: got.courses.map((c) => ({ ...c, agency: full.agency, docNo: full.docNo })) };
  }
  async function readAll(tr, meta, progress) {
    const docs = await listDocs(tr, meta);
    const out = [];
    for (const d of docs) {
      progress(`讀取公文 ${out.length + 1}／${docs.length}…`);
      try { out.push(await readDoc(d)); } catch (e) { if (docs.length === 1) throw e; out.push({ ...d, error: (e && e.message) || String(e) }); }
    }
    return out;
  }

  // 傳給 AI 的文字：只有機關、主旨、說明，個人資料先遮住
  const forAi = (docs) => root.GW_AI.mask(docs.filter((d) => d.body).map((d, i, all) => `${all.length > 1 ? `【來文 ${i + 1}】\n` : ''}來文機關：${d.agency}\n主旨：${d.subject}\n${d.body}`).join('\n\n'));

  const send = (msg) => new Promise((resolve, reject) => chrome.runtime.sendMessage(msg, (r) => {
    if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
    if (!r || !r.ok) return reject(new Error((r && r.error) || '擴充功能沒有回應'));
    resolve(r);
  }));

  function style(doc) {
    if (doc.getElementById('gw-compose-style')) return;
    const st = doc.createElement('style');
    st.id = 'gw-compose-style';
    st.textContent = `
      .gw-btn.draft { background: #fff; border-color: #8a4b08; color: #8a4b08; }
      html.gw-hide-sign .gw-btn.draft { display: none !important; }
      #gw-compose .gw-modal { width: min(820px, 100%); text-align: left; }
      #gw-compose .gw-modal-h { background: #8a4b08; }
      #gw-compose .gw-mbtn.pri { background: #8a4b08; border-color: #8a4b08; }
      #gw-compose h4 { margin: 14px 0 6px; font-size: 14px; }
      #gw-compose h4:first-child { margin-top: 0; }
      #gw-compose label.c { display: flex; gap: 10px; align-items: flex-start; padding: 7px 10px; border: 1px solid #e2e8f0; border-radius: 8px; margin: 0 0 6px; cursor: pointer; }
      #gw-compose label.c input { width: 17px; height: 17px; margin: 3px 0 0; flex: none; }
      #gw-compose label.c small, #gw-compose .n { display: block; font-size: 13px; color: #475569; }
      #gw-compose .n { margin: 0 0 4px; }
      #gw-compose .o { display: flex; flex-wrap: wrap; gap: 6px 16px; align-items: center; margin: 8px 0; }
      #gw-compose textarea, #gw-compose select, #gw-compose .ask { font: 14px/1.6 "Microsoft JhengHei", sans-serif; border: 1px solid #94a3b8; border-radius: 6px; padding: 7px 10px; background: #fff; color: #1e293b; }
      #gw-compose textarea, #gw-compose .ask { width: 100%; box-sizing: border-box; }
      #gw-compose .warn { background: #fffbeb; border: 1px solid #d97706; color: #78350f; border-radius: 8px; padding: 7px 10px; margin: 8px 0; font-size: 13px; }
      #gw-compose .ai { border: 1px solid #c4b5fd; border-radius: 8px; padding: 10px 12px; margin: 12px 0 0; }
      #gw-compose .st { margin-right: auto; font-size: 13px; color: #6b3a06; }
      #gw-compose :focus-visible { outline: 2px solid #c0392b; outline-offset: 1px; }`;
    (doc.head || doc.documentElement).append(st);
  }

  // h('label', {className}, 子節點…)：一律用文字節點，公文內容不會被當成 HTML
  function maker(doc) {
    return (tag, props, ...kids) => { const n = Object.assign(doc.createElement(tag), props || {}); n.append(...kids.filter((k) => k !== null && k !== undefined && k !== '')); return n; };
  }

  async function open(ctx, anchor) {
    const { doc, tr, isReview, help } = ctx;
    const old = doc.getElementById('gw-compose');
    if (old) old.remove();
    style(doc);
    const h = maker(doc);
    const meta = help.rowMeta(tr);
    const status = h('span', { className: 'st' });
    status.setAttribute('role', 'status');
    const body = h('div', { className: 'gw-modal-b' });
    const foot = h('div', { className: 'gw-modal-f' }, status);
    const title = h('span', {}, `📝 擬稿 ${meta.docNo}`);
    const x = h('button', { type: 'button', className: 'gw-modal-x', textContent: '✕' });
    x.setAttribute('aria-label', '關閉');
    const box = h('div', { className: 'gw-modal' }, h('div', { className: 'gw-modal-h' }, title, x), body, foot);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', `擬稿 ${meta.docNo}`);
    const back = h('div', { id: 'gw-compose', className: 'gw-modal-back' }, box);
    let release = () => {};
    const close = () => { release(); back.remove(); };
    x.addEventListener('click', close);
    // 視窗裡的點擊和按鍵不要傳到公文清單；Esc 關閉
    for (const ev of ['click', 'mousedown', 'mouseup', 'dblclick']) back.addEventListener(ev, (e) => e.stopPropagation());
    back.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    doc.body.append(back);
    release = help.trapFocus(back, anchor);

    status.textContent = '讀取公文…';
    let docs;
    try { docs = await readAll(tr, meta, (t) => { status.textContent = t; }); } catch (e) { status.textContent = '✗ ' + ((e && e.message) || e); return; }
    if (!back.isConnected) return;
    status.textContent = '';
    if (docs.length > 1) title.textContent += `（併辦共 ${docs.length} 份）`;

    // ---- 場次 ----
    const courses = docs.flatMap((d) => d.courses || []);
    const picks = courses.map((c) => {
      const cb = h('input', { type: 'checkbox', checked: true });
      const more = [c.place, c.speaker && `講師 ${c.speaker}`, c.code && `代碼 ${c.code}`, c.note].filter(Boolean).join('｜');
      body.append(h('label', { className: 'c' }, cb, h('span', {}, h('b', {}, c.name), h('small', {}, c.times.join('、')), more ? h('small', {}, more) : '', docs.length > 1 ? h('small', {}, `${c.docNo} ${c.agency}`) : '')));
      return cb;
    });
    body.prepend(h('h4', {}, courses.length ? `找到 ${courses.length} 項研習或會議` : '沒有找到研習或會議的場次'));
    const none = docs.filter((d) => !(d.courses || []).length);
    if (none.length && (courses.length || docs.length > 1 || none[0].error)) {
      body.append(h('h4', {}, courses.length ? '這些公文沒有列入，請自己看一下' : '讀過的公文'));
      for (const d of none) body.append(h('span', { className: 'n' }, `${d.docNo} ${d.subject.slice(0, 50)}${d.subject.length > 50 ? '…' : ''}${d.error ? `（${d.error}）` : d.deadline ? `（期限 ${d.deadline}）` : ''}`));
    }

    // ---- 選項與簽辦文字 ----
    const opt = {};
    const flag = (key, text) => { opt[key] = h('input', { type: 'checkbox', checked: true }); return h('label', {}, opt[key], ' ' + text); };
    const mine = isReview ? root.GW_REVIEW_TEMPLATES : null;
    const T = isReview ? (mine ? [...mine.co, ...mine.check] : root.GW_DEFAULT_REVIEW_TEMPLATES || []) : root.GW_SIGN_TEMPLATES || [];
    const K = root.GW_FILE_CLASSES || [];
    const tpl = h('select', {}, ...T.map((t, i) => h('option', { value: String(i) }, t.label)), h('option', { value: '' }, '不加'));
    tpl.setAttribute('aria-label', isReview ? '會辦意見' : '擬辦範本');
    const rec = root.GW_RECOMMEND_TEMPLATE ? root.GW_RECOMMEND_TEMPLATE(T, meta.subject) : null;
    if (rec) tpl.value = String(rec.index);
    const cls = h('select', {}, ...K.map((c) => h('option', { value: c.cls }, `${c.cls} ${c.name || ''}`)));
    cls.setAttribute('aria-label', '檔號');
    if (courses.length) body.append(h('div', { className: 'o' }, '寫進去：', flag('place', '地點'), flag('speaker', '講師'), flag('code', '課程代碼')));
    body.append(h('div', { className: 'o' }, h('label', {}, isReview ? '會辦意見 ' : '擬辦 ', tpl), K.length ? h('label', {}, '檔號 ', cls) : ''));
    const area = h('textarea', { rows: 9 });
    area.setAttribute('aria-label', '簽辦文字');
    const redo = h('button', { type: 'button', className: 'gw-mbtn', textContent: '照上面的選項重新產生', hidden: true });
    body.append(h('h4', {}, '簽辦文字（可以直接改）'), area, redo);

    const chosen = () => courses.filter((c, i) => picks[i].checked);
    const flags = () => Object.fromEntries(Object.entries(opt).map(([k, v]) => [k, v.checked]));
    const template = () => (tpl.value === '' ? null : T[Number(tpl.value)]);
    let edited = false;
    const make = () => { area.value = C.signText(chosen(), (template() || {}).text, flags()); edited = false; redo.hidden = true; };
    const changed = () => { if (edited) redo.hidden = false; else make(); }; // 改過的文字不自動蓋掉
    for (const el of [...picks, ...Object.values(opt), tpl]) el.addEventListener('change', changed);
    area.addEventListener('input', () => { edited = true; });
    redo.addEventListener('click', make);
    make();

    // ---- 複製與填進便簽 ----
    const btn = (text, pri, fn) => { const b = h('button', { type: 'button', className: 'gw-mbtn' + (pri ? ' pri' : ''), textContent: text }); b.addEventListener('click', fn); foot.append(b); return b; };
    const copy = async (text, done) => {
      try { await navigator.clipboard.writeText(text); } catch (e) {
        const tmp = h('textarea', { value: text });
        back.append(tmp); tmp.select(); doc.execCommand('copy'); tmp.remove();
      }
      status.textContent = done;
    };
    if (courses.length) btn('📋 複製公告文字', false, () => { const c = chosen(); if (!c.length) { status.textContent = '請先勾選至少一場'; return; } copy(C.newsText(c, flags()), '已複製，可以貼到校務系統公告'); });
    // 只帶勾選的場次和那幾份公文的附件；便簽的擬辦是內部文字，不會帶到公告
    if (courses.length) {
      const post = btn('📤 送公告', false, async () => {
        const c = chosen();
        if (!c.length) { status.textContent = '請先勾選至少一場'; return; }
        const from = docs.filter((d) => c.some((k) => k.docNo === d.docNo));
        post.disabled = true;
        try {
          const files = [];
          for (const [i, d] of from.entries()) {
            const { gov, items } = help.parseEattDoc(await help.fetchEattDoc(d.key[1], d.key[2]));
            const got = await help.downloadFiles(gov, items, (t) => { status.textContent = `公文 ${i + 1}／${from.length}：${t}`; });
            files.push(...got.map((f) => ({ ...f, doc: d.docNo })));
          }
          // 瀏覽器一次最多交接 64MB
          if (files.reduce((n, f) => n + f.b64.length, 0) > 60e6) throw new Error('附件加起來太大，請少勾幾場，分次送公告');
          status.textContent = '開啟校務系統…';
          await help.sendToBackground('post', { ...meta, news: { title: C.newsTitle(c), html: C.newsHtml(c, flags()), times: c.flatMap((k) => k.times), docs: from.map((d) => ({ docNo: d.docNo, subject: d.subject, agency: d.agency })) } }, files);
          status.textContent = `✓ 已把 ${c.length} 項研習帶到校務系統（還沒有發布）`;
        } catch (e) {
          if (help.isCtxInvalid(e)) { close(); help.showReloadCard(doc); return; }
          status.textContent = '✗ ' + ((e && e.message) || e);
        } finally { post.disabled = false; }
      });
      post.title = '打開校務系統「新增訊息」，填好勾選的研習場次並選好附件；上傳和儲存由您自己按';
    }
    btn('📋 複製簽辦文字', false, () => copy(area.value, '已複製簽辦文字'));
    btn('✍ 填進便簽', true, async () => {
      const text = area.value.trim();
      const pencil = tr.querySelector(help.pencil);
      if (!text) { status.textContent = '簽辦文字是空的'; return; }
      if (!pencil) { status.textContent = '找不到這列的「公文製作」按鈕，請用複製的'; return; }
      if (!isReview && !K.length) { status.textContent = '第一次使用請先設定檔號'; send({ type: 'GW_OPEN_OPTIONS' }).catch(() => {}); return; }
      const t = template() || {};
      const c = K.find((k) => k.cls === cls.value) || { cls: '', caseNo: '01' };
      const job = { docNo: meta.docNo, ts: Date.now(), label: '擬稿', text, level: t.level || '第二層決行', coUnit: t.coUnit || '', coUnitParent: t.coUnitParent || '', coUnits: t.coUnits || [], review: isReview, reviewKind: t.kind || '', fileClass: c.cls, caseNo: c.caseNo, autoSend: false, allowDecisionSend: false };
      try { await chrome.storage.local.set({ pendingSign: job }); } catch (e) { if (help.isCtxInvalid(e)) { close(); help.showReloadCard(doc); return; } status.textContent = '✗ ' + e.message; return; }
      close();
      const note = tr.querySelector('.gw-msg');
      if (note) note.textContent = '✍ 開啟公文製作，填入擬稿…';
      pencil.click();
    });

    // ---- AI 擬稿（使用者在設定頁開啟才出現） ----
    const ai = await send({ type: 'GW_AI_STATE' }).catch(() => null);
    if (!ai || !ai.on || !back.isConnected) return;
    const panel = h('div', { className: 'ai' });
    area.parentNode.insertBefore(panel, area.previousSibling);
    const secret = docs.find((d) => d.secret);
    if (secret) { panel.append(h('span', { className: 'n' }, `🤖 ${secret.docNo} 標示「${secret.secret}」，不能用 AI 擬稿`)); return; }
    const start = h('button', { type: 'button', className: 'gw-mbtn', textContent: '🤖 用 AI 擬稿' });
    panel.append(start);
    start.addEventListener('click', () => {
      const ask = h('input', { type: 'text', className: 'ask', placeholder: '想怎麼辦理？例如：公告周知，並派資訊組長參加（可以不填）' });
      ask.setAttribute('aria-label', '辦理方向');
      const out = h('textarea', { rows: 7, value: forAi(docs) });
      out.setAttribute('aria-label', '要傳出去的文字');
      const go = h('button', { type: 'button', className: 'gw-mbtn', textContent: `傳給 ${ai.label} 擬稿` });
      const say = h('div', { className: 'n' });
      say.setAttribute('role', 'status');
      panel.replaceChildren(h('div', { className: 'warn' }, `按下「傳給 ${ai.label} 擬稿」後，下面的文字會傳到校外（模型 ${ai.model}）。電話、信箱和認得出的姓名已經先遮住，請再看一次，不該外傳的請刪掉。附件不會傳。`), ask, h('h4', {}, '要傳出去的文字'), out, h('div', { className: 'o' }, go), say);
      ask.focus();
      go.addEventListener('click', async () => {
        const source = out.value.trim();
        if (!source) { say.textContent = '沒有可以傳的文字'; return; }
        const way = ask.value.trim();
        go.disabled = true;
        say.textContent = '擬稿中，通常要幾秒到一分鐘…';
        try {
          const r = await send({ type: 'GW_AI_DRAFT', text: `${source}\n\n【辦理方向】${way || '沒有指定，請依來文擬最一般的辦法'}` });
          area.value = r.text;
          edited = true;
          redo.hidden = false;
          const odd = root.GW_AI.unseen(r.text, source + way);
          say.className = 'warn';
          say.textContent = [r.cut ? '草稿太長，後面被截斷了。' : '', odd.length ? `來文找不到這些數字，請核對：${odd.join('、')}。` : '', '草稿已放進下面的簽辦文字，請逐字核對後再填進便簽。'].join('');
        } catch (e) {
          say.className = 'warn';
          say.textContent = '✗ ' + ((e && e.message) || e);
        } finally { go.disabled = false; }
      });
    });
  }

  // odis.js 每次整理清單都會呼叫；已經有按鈕就不重複加
  function addButton(ctx) {
    const { doc, wrap, tr, isReview, help } = ctx;
    if (!tr.querySelector(help.pencil) || wrap.querySelector('.gw-btn.draft')) return;
    style(doc);
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = 'gw-btn draft';
    b.textContent = '📝 擬稿';
    b.title = '列出這份公文和併辦公文的研習場次，產生簽辦說明或公告文字；填進便簽後由您自己儲存';
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); open({ doc, tr, isReview, help }, b); });
    wrap.insertBefore(b, wrap.querySelector('.gw-msg'));
  }
  root.GW_COMPOSE = { addButton };
})(typeof globalThis !== 'undefined' ? globalThis : this);
