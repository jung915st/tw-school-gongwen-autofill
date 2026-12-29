// 臺中版設定頁：只放這一版用得到的設定，存進原版共用的 gwConfig
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const MAX_GROUPS = 10;
  const FORMATS = ['docno_title', 'date_title', 'date_subject', 'date_docno_title'];
  const LEVELS = ['第一層決行', '第二層決行', '第三層決行'];
  let cfg = {};

  function input(value, label, placeholder = label) {
    const i = document.createElement('input');
    i.type = 'text'; i.value = value || ''; i.placeholder = placeholder; i.setAttribute('aria-label', label);
    return i;
  }
  function delButton(row, label) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = '刪除'; b.setAttribute('aria-label', label);
    b.addEventListener('click', () => row.remove());
    return b;
  }
  function addClass(c = {}) {
    const row = document.createElement('div');
    row.className = 'cls-row';
    row.append(input(c.cls, '分類號'), input(c.name, '名稱', '名稱，例如 綜合業務'), input(c.caseNo || '01', '案次號'), delButton(row, '刪除這個檔號'));
    $('classes').append(row);
  }
  function addTemplate(t = {}) {
    const row = document.createElement('div');
    row.className = 'tpl-row';
    row.original = t; // 這一頁沒顯示的欄位（例如匯入的會辦單位）原樣留著
    const level = document.createElement('select');
    level.setAttribute('aria-label', '決行層級');
    for (const v of LEVELS) level.add(new Option(v, v));
    level.value = LEVELS.includes(t.level) ? t.level : LEVELS[1];
    const text = document.createElement('textarea');
    text.rows = 2; text.value = t.text || ''; text.placeholder = '擬辦內容'; text.setAttribute('aria-label', '擬辦內容');
    row.append(input(t.label, '按鈕名稱'), level, delButton(row, '刪除這個範本'), text);
    $('templates').append(row);
  }
  function addReview(t = {}) {
    const row = document.createElement('div');
    row.className = 'rv-row';
    row.original = t;
    row.append(input(t.label, '按鈕名稱'), input(t.text, '會辦意見'), delButton(row, '刪除這個意見'));
    $('reviews').append(row);
  }
  // 從公文製作視窗帶過來的「要改哪一格」
  function showFix(fix) {
    if (!fix || Date.now() - fix.ts > 60000) return;
    chrome.storage.local.remove('gwFix');
    $('msg').textContent = fix.msg || '';
    if (fix.field !== 'cls') return;
    if (!$('classes').children.length) addClass();
    const i = $('classes').querySelector('input');
    i.classList.add('bad'); i.focus();
  }

  function addGroup(g = { name: '', to: '' }) {
    if ($('groups').children.length >= MAX_GROUPS) { $('msg').textContent = `最多 ${MAX_GROUPS} 組`; return; }
    const row = document.createElement('div');
    row.className = 'grp';
    const name = document.createElement('input');
    name.type = 'text'; name.value = g.name; name.placeholder = '群組名稱'; name.setAttribute('aria-label', '群組名稱');
    const to = document.createElement('input');
    to.type = 'text'; to.value = g.to; to.placeholder = 'a@school.tc.edu.tw, b@school.tc.edu.tw'; to.setAttribute('aria-label', '信箱');
    const del = document.createElement('button');
    del.type = 'button'; del.textContent = '刪除';
    del.addEventListener('click', () => row.remove());
    row.append(name, to, del);
    $('groups').append(row);
  }

  function render() {
    const ui = globalThis.GW_UI_BUTTONS || {};
    $('save-folder-format').value = FORMATS.includes(cfg.saveFolderFormat) ? cfg.saveFolderFormat : FORMATS[0];
    $('include-docno-main').checked = !!cfg.includeDocNoInMain;
    $('append-file-type').checked = !!cfg.appendFileType;
    for (const k of ['post', 'save', 'sign', 'archive', 'email']) {
      const v = cfg.uiButtons && cfg.uiButtons[k];
      $('btn-show-' + k).checked = typeof v === 'boolean' ? v : ui[k] !== false;
    }
    $('groups').replaceChildren();
    for (const g of cfg.emailGroups || []) addGroup(g);
    $('classes').replaceChildren();
    for (const c of cfg.classes || []) addClass(c);
    $('templates').replaceChildren();
    for (const t of (cfg.templates && cfg.templates.length ? cfg.templates : globalThis.GW_SUGGESTED_TEMPLATES)) addTemplate(t);
    const rv = cfg.reviewTemplates;
    $('reviews').replaceChildren();
    for (const t of (rv && rv.on && rv.co && rv.co.length ? rv.co : globalThis.GW_DEFAULT_REVIEW_TEMPLATES)) addReview(t);
  }

  async function save() {
    const rows = [...$('groups').children].map((r) => {
      const [name, to] = r.querySelectorAll('input');
      return { name: name.value.trim(), to: to.value.trim() };
    });
    if (rows.some((g) => !g.name !== !g.to)) { $('msg').textContent = '群組名稱和信箱都要填，才能儲存'; return; }
    const classes = [...$('classes').children].map((r) => {
      const [cls, name, caseNo] = [...r.querySelectorAll('input')].map((i) => i.value.trim());
      return { cls, name, caseNo: caseNo || '01' };
    }).filter((c) => c.cls || c.name);
    if (classes.some((c) => !/^\d{1,6}$/.test(c.cls))) { $('msg').textContent = '分類號要填 1 到 6 位數字，才能儲存'; return; }
    const templates = [...$('templates').children].map((r) => ({
      ...r.original,
      label: r.querySelector('input').value.trim(),
      text: r.querySelector('textarea').value.trimEnd(),
      level: r.querySelector('select').value,
    })).filter((t) => t.label || t.text);
    if (templates.some((t) => !t.label || !t.text)) { $('msg').textContent = '範本的按鈕名稱和擬辦內容都要填，才能儲存'; return; }
    const reviews = [...$('reviews').children].map((r) => {
      const [label, text] = [...r.querySelectorAll('input')].map((i) => i.value.trim());
      return { level: LEVELS[1], ...r.original, label, text };
    }).filter((t) => t.label || t.text);
    if (reviews.some((t) => !t.label || !t.text)) { $('msg').textContent = '會辦意見的按鈕名稱和內容都要填，才能儲存'; return; }
    cfg = {
      ...cfg,
      saveFolderFormat: $('save-folder-format').value,
      includeDocNoInMain: $('include-docno-main').checked,
      appendFileType: $('append-file-type').checked,
      uiButtons: { ...cfg.uiButtons, post: $('btn-show-post').checked, save: $('btn-show-save').checked, sign: $('btn-show-sign').checked, archive: $('btn-show-archive').checked, email: $('btn-show-email').checked },
      emailGroups: globalThis.GW_NORM_EMAIL_GROUPS(rows),
      classes,
      templates,
      reviewTemplates: { check: [], ...cfg.reviewTemplates, on: reviews.length > 0, co: reviews },
    };
    try {
      await chrome.storage.local.set({ gwConfig: cfg });
      $('msg').textContent = '已儲存，公文清單會立即套用';
    } catch (e) {
      $('msg').textContent = '儲存失敗：' + (e && e.message ? e.message : e);
    }
  }

  // ---------- AI 擬稿：金鑰存在 gwAi，和其他設定分開；只有背景程式會讀 ----------
  const AI = globalThis.GW_AI;
  let ai = {};
  function showAi() {
    const p = $('ai-provider').value;
    $('ai-fields').hidden = !p;
    $('ai-save').hidden = !p;
    $('ai-off').hidden = !(ai.keys && Object.keys(ai.keys).length);
    if (!p) return;
    $('ai-key-page').href = AI.PROVIDERS[p].keyPage;
    $('ai-key').value = (ai.keys && ai.keys[p]) || '';
    $('ai-model').value = (ai.models && ai.models[p]) || AI.PROVIDERS[p].model;
    $('ai-models').replaceChildren();
  }
  async function saveAi() {
    const p = $('ai-provider').value;
    const key = $('ai-key').value.trim();
    const model = $('ai-model').value.trim() || AI.PROVIDERS[p].model;
    const say = (t) => { $('ai-msg').textContent = t; };
    if (!key) { say('請先貼上 API 金鑰'); return; }
    try {
      // 要在按下按鈕的當下問，瀏覽器才會跳出允許視窗
      if (!(await chrome.permissions.request({ origins: [AI.PROVIDERS[p].origin] }))) { say(`沒有允許連到 ${AI.PROVIDERS[p].label}，AI 擬稿沒有開啟`); return; }
      say('檢查金鑰…');
      const list = await AI.models(p, key);
      $('ai-models').replaceChildren(...list.map((m) => new Option(m, m)));
      if (list.length && !list.includes(model)) { say(`金鑰可以用，但是找不到模型 ${model}。請從模型欄位的清單選一個，再按一次`); return; }
      ai = { on: true, provider: p, keys: { ...ai.keys, [p]: key }, models: { ...ai.models, [p]: model } };
      await chrome.storage.local.set({ gwAi: ai });
      showAi();
      say(`已開啟，使用 ${AI.PROVIDERS[p].label}（${model}）。檢查金鑰時沒有傳任何公文內容`);
    } catch (e) { say('✗ ' + ((e && e.message) || e)); }
  }
  async function dropAi() {
    ai = {};
    await chrome.storage.local.remove('gwAi');
    await chrome.permissions.remove({ origins: Object.values(AI.PROVIDERS).map((x) => x.origin) }).catch(() => {});
    $('ai-provider').value = '';
    $('ai-key').value = '';
    showAi();
    $('ai-msg').textContent = '已關閉，金鑰已從這個瀏覽器刪除';
  }
  $('ai-provider').add(new Option('不使用', ''));
  for (const [k, v] of Object.entries(AI.PROVIDERS)) $('ai-provider').add(new Option(v.label, k));
  $('ai-provider').addEventListener('change', () => { $('ai-msg').textContent = $('ai-provider').value || !ai.on ? '' : '還沒有關閉，要關閉請按「關閉並刪除金鑰」'; showAi(); });
  $('ai-save').addEventListener('click', saveAi);
  $('ai-off').addEventListener('click', dropAi);
  chrome.storage.local.get('gwAi').then((r) => { ai = (r && r.gwAi) || {}; $('ai-provider').value = ai.on ? ai.provider : ''; showAi(); });

  $('ver').textContent = 'v' + chrome.runtime.getManifest().version;
  $('add-group').addEventListener('click', () => addGroup());
  $('add-class').addEventListener('click', () => addClass());
  $('add-template').addEventListener('click', () => addTemplate());
  $('add-review').addEventListener('click', () => addReview());
  $('save').addEventListener('click', save);
  $('open-odis').addEventListener('click', () => chrome.tabs.create({ url: globalThis.GW_EDITION.odisUrl }));
  chrome.storage.local.get('gwConfig').then((r) => { cfg = (r && r.gwConfig) || {}; render(); return chrome.storage.local.get('gwFix'); }).then((r) => showFix(r && r.gwFix));
  // 設定頁已經開著時，從公文製作視窗存進檔號或要求修改，也要跟著更新
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.gwConfig && ch.gwConfig.newValue && JSON.stringify(ch.gwConfig.newValue) !== JSON.stringify(cfg)) {
      const known = new Set([...$('classes').children].map((r) => r.querySelector('input').value.trim()));
      const old = new Map((cfg.classes || []).map((c) => [c.cls, c.caseNo]));
      cfg = { ...cfg, ...ch.gwConfig.newValue };
      // 在公文清單按「一鍵改成貴校格式」：畫面上的案次號跟著換，自己正在改的那一格不動
      for (const r of $('classes').children) {
        const [cls, , caseNo] = r.querySelectorAll('input');
        const now = (cfg.classes || []).find((c) => c.cls === cls.value.trim());
        if (now && caseNo.value.trim() === old.get(now.cls)) caseNo.value = now.caseNo;
      }
      for (const c of cfg.classes || []) if (!known.has(c.cls)) addClass(c); // 只補新檔號，不蓋掉正在編輯的內容
    }
    if (ch.gwFix && ch.gwFix.newValue) showFix(ch.gwFix.newValue);
  });
})();
