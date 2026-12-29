/*
 * 校務系統（school.tc.edu.tw）「訊息管理 → 新增訊息」：接手公文清單「📤 送公告」的公文，
 * 填好標題、內容、公告期間，並把附件放進「選取檔案」。
 * 分類、公開或內部由承辦人選；「開始上傳」和「儲存」一律由承辦人按，這支程式不會按。
 */
(function () {
  'use strict';
  if (window.top !== window) return;
  const P = globalThis.GongwenParser;
  const lib = globalThis.pdfjsLib;
  const DEFAULT_LIMIT = { mb: 10, exts: ['jpg', 'png', 'odt', 'ods', 'odp', 'odg', 'pdf', 'zip', '7z', 'doc', 'docx', 'xlsx'] };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(fn, ms = 10000) {
    for (const end = Date.now() + ms; ;) {
      const v = fn();
      if (v || Date.now() > end) return v;
      await sleep(200);
    }
  }

  // ---------- 右下角的說明視窗 ----------
  let box = null;
  function show(lines, { error = false, actions = [] } = {}) {
    if (!box) {
      const host = document.createElement('div');
      host.id = 'gw-news-panel';
      document.body.append(host);
      const root = host.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>
        section { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; width: 360px; max-width: calc(100vw - 32px); max-height: 60vh; overflow: auto;
          background: #fff; color: #1c2a21; border: 2px solid #2f6f3e; border-radius: 10px; padding: 14px 16px; box-shadow: 0 8px 24px rgba(0,0,0,.2);
          font: 15px/1.6 "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif; }
        section.err { border-color: #b42318; }
        h2 { font-size: 16px; margin: 0 32px 6px 0; }
        p { margin: 0 0 6px; overflow-wrap: anywhere; }
        .x { position: absolute; top: 8px; right: 8px; }
        button { font: inherit; font-size: 14px; padding: 4px 10px; margin: 4px 6px 0 0; border: 1px solid #2f6f3e; border-radius: 6px; background: #fff; color: #2f6f3e; cursor: pointer; }
        :focus-visible { outline: 3px solid #1d4ed8; outline-offset: 2px; }
      </style><section role="status"><h2>公文小幫手</h2><button class="x" type="button" aria-label="關閉">✕</button><div class="body"></div></section>`;
      root.querySelector('.x').addEventListener('click', () => { host.remove(); box = null; });
      box = root.querySelector('section');
    }
    box.classList.toggle('err', error);
    const body = box.querySelector('.body');
    body.replaceChildren(...lines.map((t) => { const p = document.createElement('p'); p.textContent = t; return p; }));
    for (const a of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = a.label;
      b.addEventListener('click', () => { b.disabled = true; a.onClick(); });
      body.append(b);
    }
  }

  // ---------- 讀公文 ----------
  const toFile = (f) => new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type || 'application/octet-stream' });
  const readPdf = async (file, maxPages) => P.readPdf(lib, new Uint8Array(await file.arrayBuffer()), { maxPages });
  // 內文已有「一、二、」，編輯器又會自動編號；直接寫在標籤上，編輯器和公告頁都不會重複
  const plainLists = (html) => html.replace(/<(ol|ul) class="list-unstyled/g, '<$1 style="list-style-type: none" class="list-unstyled');
  async function prepare(files, meta, cfg) {
    const main = files.find((f) => P.isMainDocName(f.name)) || files.find((f) => /\.pdf$/i.test(f.name));
    if (!main) throw new Error('找不到公文本文 PDF');
    const g = P.parseGongwen(await readPdf(main, 30));
    const scanned = !g.subject;
    if (scanned) Object.assign(g, { subject: meta.subject || '', agency: g.agency || meta.agency || '', date: g.date || meta.date || '' });
    const links = g.links.map((l) => ({ url: l.url, label: l.label || '' }));
    const others = files.filter((f) => f !== main);
    const usedNames = new Set(); // renameAttachment 用來編流水號
    const taken = new Set(); // 最後的檔名（含本文），重複時加「(2)」
    const mainName = P.uniqueFileName(P.mainDocFileName(g, { includeDocNoInMain: cfg.includeDocNoInMain, appendFileType: cfg.appendFileType, fallbackDate: meta.date }), taken);
    const attachments = [];
    for (const [i, f] of others.entries()) {
      const info = {};
      let name = P.renameAttachment(f.name, g, { total: others.length, order: i + 1, usedNames, meta: info });
      let pdfLinks = [];
      if (/\.pdf$/i.test(f.name)) {
        try {
          const pdf = await readPdf(f, 10);
          const title = info.inferred && P.extractAttachmentTitle(pdf, { maxPages: 2 });
          if (title) name = P.sanitizeFileName(title) + '.pdf';
          pdfLinks = P.labelLinks(pdf);
        } catch (e) { /* 附件讀不到文字：照樣帶入檔案 */ }
      }
      name = P.uniqueFileName(P.applyFormatTag(name, cfg.appendFileType), taken);
      for (const l of pdfLinks) if (!links.some((x) => x.url === l.url)) links.push({ url: l.url, label: l.label, from: name });
      attachments.push(new File([f], name, { type: f.type }));
    }
    const end = P.guessDisableTime(g, new Date());
    return {
      title: P.buildTitle(g), html: plainLists(P.buildHtml(g, { includeSubject: scanned, links })), end, scanned, attachments,
      mains: [new File([main], mainName, { type: main.type })],
    };
  }
  // 從「📝 擬稿」來的：標題和內容用勾選的研習場次，附件一份一份公文分別命名
  async function prepareCourses(files, meta, cfg) {
    const taken = new Set();
    const again = (f) => { const name = P.uniqueFileName(f.name, taken); return name === f.name ? f : new File([f], name, { type: f.type }); };
    const out = { title: meta.news.title, html: meta.news.html, scanned: false, attachments: [], mains: [], missed: [], courses: true };
    for (const no of new Set(files.map((f) => f.doc))) {
      let d;
      try { d = await prepare(files.filter((f) => f.doc === no).map(toFile), (meta.news.docs || []).find((x) => x.docNo === no) || {}, cfg); } catch (e) { out.missed.push(no); continue; }
      out.mains.push(...d.mains.map(again));
      out.attachments.push(...d.attachments.map(again));
    }
    out.end = P.guessDisableTime({ subject: '', paragraphs: { 說明: meta.news.times.map((text) => ({ text })) } }, new Date());
    return out;
  }

  // ---------- 填表單 ----------
  const fire = (el, ...types) => { for (const t of types) el.dispatchEvent(new Event(t, { bubbles: true })); };
  function setContent(html, force) {
    return new Promise((resolve) => {
      const on = (ev) => {
        if (ev.source !== window || !ev.data || ev.data.type !== 'GW_NEWS_CONTENT_DONE') return;
        window.removeEventListener('message', on);
        clearTimeout(timer);
        resolve(ev.data);
      };
      const timer = setTimeout(() => { window.removeEventListener('message', on); resolve({ ok: false, error: '內容編輯器沒有回應' }); }, 20000);
      window.addEventListener('message', on);
      window.postMessage({ type: 'GW_NEWS_CONTENT', html, force }, location.origin);
    });
  }
  function setPeriod(form, end) {
    const el = form.querySelector('#dateRange');
    const start = el && (el.value.match(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/) || [])[0]; // 開始時間沿用校務系統帶出的現在時間
    if (!start) return '';
    el.value = `${start} - ${end.value.slice(0, 16)}`;
    fire(el, 'input', 'keyup', 'change'); // 日期選擇器聽 keyup 更新內部的起迄
    // 日期選擇器會進位到 10 分鐘（23:59 變成隔天 00:00），以欄位最後的值告訴使用者
    return (el.value.match(/ - (\d{4}-\d{2}-\d{2} \d{2}:\d{2})$/) || [])[1] || '';
  }
  // 每校可以自己設定允許的格式與大小，以頁面上寫的為準
  function uploadLimit(form) {
    const m = (form.textContent || '').match(/檔案上傳格式[^0-9]{0,12}(\d+)\s*MB[^:：]{0,4}[:：]\s*([a-z0-9]+(?:\s*,\s*[a-z0-9]+)*)/i);
    return m ? { mb: Number(m[1]), exts: m[2].toLowerCase().split(/\s*,\s*/) } : DEFAULT_LIMIT;
  }
  async function pickFiles(form, files) {
    const { mb, exts } = uploadLimit(form);
    const why = (f) => (!exts.includes((f.name.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase()) ? '格式不能上傳' : f.size > mb * 1048576 ? `超過 ${mb}MB` : '');
    const good = files.filter((f) => !why(f));
    const bad = files.filter(why).map((f) => `${f.name}（${why(f)}）`);
    if (!good.length) return { good, bad };
    const input = await waitFor(() => form.querySelector('input[type=file]'));
    if (!input) return { good: [], bad: [...bad, ...good.map((f) => `${f.name}（找不到「選取檔案」）`)] };
    const put = (list) => {
      const target = form.querySelector('input[type=file]');
      const dt = new DataTransfer();
      for (const f of list) dt.items.add(f);
      target.files = dt.files;
      fire(target, 'change');
    };
    if (input.multiple) put(good);
    else for (const f of good) { put([f]); await sleep(200); }
    return { good, bad };
  }
  function countPost() {
    const d = new Date();
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    chrome.storage.local.get('gwStats', (r) => {
      const s = r && r.gwStats && r.gwStats.month === month ? { ...r.gwStats } : { month, sign: 0, archive: 0, post: 0, save: 0, email: 0 };
      s.post = (Number(s.post) || 0) + 1;
      chrome.storage.local.set({ gwStats: s });
    });
  }
  async function fill(doc, force = false) {
    const form = document.getElementById('newsForm');
    const title = form && form.querySelector('#title');
    if (!title) throw new Error('「新增訊息」表單沒有開出來');
    const askFirst = () => show(['表單裡已經有內容，還沒有改動。要換成這份公文嗎？'], { actions: [{ label: '換成這份公文', onClick: () => fill(doc, true).catch(fail) }] });
    if (!force && title.value.trim()) return askFirst();
    const r = await setContent(doc.html, force);
    if (r.notEmpty) return askFirst();
    if (!r.ok) throw new Error(r.error);
    title.value = doc.title;
    fire(title, 'input', 'change');
    const period = setPeriod(form, doc.end);
    const { good, bad } = await pickFiles(form, doc.attachments);
    countPost();
    const lines = ['已填好標題和內容' + (period ? `，公告期間到 ${period}。` : '。公告期間請自己設定。')];
    if (doc.courses) lines.push('內容是擬稿勾選的研習場次。報名方式、對象等說明請自己補上。');
    if (doc.missed && doc.missed.length) lines.push(`公文 ${doc.missed.join('、')} 的附件讀不到，沒有帶入，請自己加上。`);
    if (doc.scanned) lines.push('這份公文是掃描檔，讀不到內文，只帶入主旨，請自己補上說明。');
    if (doc.end.warning) lines.push(doc.end.warning);
    if (good.length) lines.push(`附件已選好 ${good.length} 個：${good.map((f) => f.name).join('、')}。請按「開始上傳」，再把附件連結插入內容。`);
    if (bad.length) lines.push('沒有帶入：' + bad.join('、'));
    lines.push('接著請選訊息分類、公開或內部，檢查後自己按「儲存」。');
    show(lines, {
      actions: [{
        label: '附件也加上公文本文',
        onClick: async () => {
          const m = await pickFiles(form, doc.mains);
          show([...lines, m.good.length ? '已加入公文本文。本文有承辦人姓名和電話，公開前請確認。' : '沒有帶入：' + m.bad.join('、')]);
        },
      }],
    });
  }
  const fail = (e) => show(['沒有完成：' + (e && e.message ? e.message : e), '表單不會自動儲存。可以回公文系統再按一次「📤 送公告」。'], { error: true });

  async function start() {
    const { pendingHandoff, gwConfig } = await chrome.storage.local.get(['pendingHandoff', 'gwConfig']);
    if (!pendingHandoff) return; // 平常打開訊息管理時完全不介入
    const addButton = () => document.querySelector('button[data-title="add"]');
    if (!(await waitFor(addButton, 8000))) {
      return show(['有一份公文等著送公告，但這一頁沒有「新增訊息」按鈕。', '請確認已經登入，而且你的帳號可以發布訊息，再重新整理這一頁。'], { error: true });
    }
    show(['正在讀取公文…']);
    const res = await chrome.runtime.sendMessage({ type: 'GW_TAKE' });
    if (!res || !res.ok) throw new Error((res && res.error) || '擴充功能沒有回應');
    if (!res.files || !res.files.length) return show(['公文已經超過 30 分鐘，請回公文系統再按一次「📤 送公告」。'], { error: true });
    const meta = res.meta || {};
    const doc = meta.news ? await prepareCourses(res.files, meta, gwConfig || {}) : await prepare(res.files.map(toFile), meta, gwConfig || {});
    if (!document.querySelector('#newsForm #title')) addButton().click();
    await waitFor(() => document.querySelector('#newsForm #title'), 15000);
    await fill(doc);
  }
  start().catch(fail);
})();
