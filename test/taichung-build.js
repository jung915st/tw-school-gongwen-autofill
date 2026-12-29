// 臺中版：產生外掛後，用假資料重現臺中清單頁，確認只出現已開放的按鈕，且存檔讀的是正確的電子檔
// 用法：node test/taichung-build.js（文號、機關、主旨都是虛構）
const { JSDOM } = require(process.cwd() + '/node_modules/jsdom');
const { execFileSync } = require('child_process');
const fs = require('fs');
const res = [];
const check = (name, ok, info = '') => res.push(`${ok ? '通過' : '失敗'}：${name}${ok ? '' : `（${info}）`}`);
const PY = process.platform === 'win32' ? 'python' : 'python3';
execFileSync(PY, ['tools/build_taichung.py'], { stdio: 'pipe' });
const EXT = 'dist/taichung';
const m = JSON.parse(fs.readFileSync(`${EXT}/manifest.json`, 'utf8'));
check('只在臺中學校公文系統與校務系統的訊息管理執行', [...new Set(m.content_scripts.flatMap((c) => c.matches))].join() === 'https://odisedu.taichung.gov.tw/USER/*,https://odisedu.taichung.gov.tw/LIB/*,https://edmsedu.taichung.gov.tw/DocEditorHome*,https://school.tc.edu.tw/open-news/open-news-news/*');
check('只要求 storage、downloads 與臺中學校公文系統', JSON.stringify([m.permissions, m.host_permissions]) === JSON.stringify([['storage', 'downloads'], ['https://odisedu.taichung.gov.tw/*']]));

const EATT = '<select id="DL_EattList"><option value="P1">387000000X_1150009999_print.pdf</option><option value="P2">387000000X_1150009999_ATTACH1.pdf</option></select><input type="button" onclick="fEatt_Download(\'GOVX\')">';
const CONFIG = { uiButtons: { post: true, sign: true, archive: true }, classes: [{ cls: '019', name: '虛構業務', caseNo: '01' }], templates: [{ label: '擬存參', text: '擬存參', level: '第二層決行' }] };
function list(path, tab, config = CONFIG, more = { signAutoSend: true }) {
  const tabs = ['主辦', '受會', '決行', '會核', '未簽收'].map((n) => `<td class="UltraWebTab1_${n === tab ? 2 : 0}">${n}公文(1)</td>`).join('');
  const pop = "OpenPopMenuUser(event,'1','1150009999','','','','')";
  const html = `<table><tr>${tabs}</tr></table><input type="submit" value="查  詢"><table>
<tr><td></td><td></td><td></td><td>公文文號</td><td>公文性質</td><td>來文機關</td><td>主旨</td><td>收創日期</td><td>限辦日期</td><td>結案方式</td></tr>
<tr><td><a onclick="js_clsGDOC.EDOCWinOpen('DOCPK','GOVFK')"><img></a></td><td><input type="image" onclick="EDMS_Open_File('x')"></td><td><input type="image" onclick="GDMS_Message('x')"></td>
<td onclick="${pop}"><a href="#">1150009999</a></td><td onclick="${pop}">一般案件</td><td onclick="${pop}">虛構市立測試國民中學</td><td onclick="${pop}">辦理虛構研習活動，請查照。</td><td>115/12/21</td><td>115/12/30</td><td>存查</td></tr></table>`;
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://odisedu.taichung.gov.tw/USER/' + path });
  const w = dom.window;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } }); // jsdom 沒有 innerText
  const sent = [];
  const urls = [];
  const stored = {};
  w.chrome = {
    storage: { local: { get: (k, cb) => { const r = { ...more, gwConfig: config }; if (cb) cb(r); return Promise.resolve(r); }, set: (o) => { Object.assign(stored, o); return Promise.resolve(); }, remove: () => Promise.resolve() }, onChanged: { addListener() {} } },
    runtime: { id: 'x', getManifest: () => m, sendMessage: (msg, cb) => { sent.push(msg); if (cb) cb({ ok: true, saved: (msg.files || []).length }); } },
  };
  w.fetch = async (u) => {
    urls.push(String(u));
    return { ok: true, status: 200, text: async () => EATT, arrayBuffer: async () => new w.Uint8Array([37, 80, 68, 70]).buffer };
  };
  for (const f of m.content_scripts[0].js) w.eval(fs.readFileSync(`${EXT}/${f}`, 'utf8'));
  return { w, sent, urls, stored };
}

// 公文製作視窗：檔號、決行層級、便簽編輯器的假頁面。job 故意要求自動傳送，確認臺中版不會照做
async function editor(job, { text = '', year = '' } = {}) {
  const dom = new JSDOM(`<body><div class="RadMenu" id="menu"></div><div id="side"><div class="contentFormat" id="b-file">檔號</div><div class="contentFormat" id="b-level">決行層級</div></div>
<ol id="檔號"><li data-bullet="保存年限：">${year}</li></ol><div><select id="decisionSelector"><option>第二層決行</option></select><span class="ui-selectmenu-button">第二層決行</span></div>
<div id="paper"><div id="不分段有項次" prngroup="不分段有項次" contenteditable="true">${text || '&nbsp;'}</div></div></body>`, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://edmsedu.taichung.gov.tw/DocEditorHome' });
  const w = dom.window;
  const d = w.document;
  w.Element.prototype.getClientRects = function () { return this.isConnected ? [{ width: 1, height: 1 }] : []; };
  const log = { menu: [], cls: '', caseNo: '' };
  w.$find = (id) => (id === 'menu' ? { findItemByText: (t) => ({ get_visible: () => true, get_enabled: () => true, click: () => log.menu.push(t) }) } : null);
  const paper = d.getElementById('paper');
  const wrap = (el) => el && { $: el, setHtml(h) { el.innerHTML = h; }, setText(t) { el.textContent = t; }, getText: () => el.textContent };
  w.CKEDITOR = { instances: { editor1: { editable: () => ({ $: paper, findOne: (s) => wrap(paper.querySelector(s)) }), focus() {}, fire() {}, focusManager: { blur() {} }, createRange: () => ({ moveToElementEditEnd() {}, select() {} }) } } };
  d.getElementById('b-file').addEventListener('click', () => {
    const f = d.createElement('iframe');
    d.body.append(f);
    const fd = f.contentWindow.document;
    f.contentWindow.Element.prototype.getClientRects = () => [{ width: 1, height: 1 }];
    fd.body.innerHTML = '<table><tr class="rgRow"><td>019</td><td>虛構業務</td></tr></table><input id="rtbcFILE_FK"><input id="rtbcCASE_NO"><button id="RadButtonOK">確定</button>';
    fd.querySelector('.rgRow').addEventListener('click', () => { fd.getElementById('rtbcFILE_FK').value = '019'; });
    fd.getElementById('RadButtonOK').addEventListener('click', () => {
      log.cls = fd.getElementById('rtbcFILE_FK').value;
      log.caseNo = fd.getElementById('rtbcCASE_NO').value;
      d.querySelector('ol li').textContent = '10';
      f.remove();
    });
  });
  // jsdom 的 postMessage 沒有 source，補上才像瀏覽器
  w.postMessage = (data) => setTimeout(() => w.dispatchEvent(new w.MessageEvent('message', { data, source: w })), 0);
  w.eval(fs.readFileSync(`${EXT}/edms-main.js`, 'utf8'));
  const once = (type) => new Promise((ok) => w.addEventListener('message', (e) => { if (e.data.type === type) ok(e.data); }));
  const signed = once('GW_SIGN_DONE');
  w.postMessage({ type: 'GW_SIGN_FILL', job });
  const done = await signed;
  await wait(300);
  return { done, log, paper: paper.textContent.trim() };
}

// 決行模式的假公文製作視窗：按「傳送歸檔」會開出「線上簽核傳送」。user 是傳送對象；press 是承辦人自己按的按鈕
async function archive(user, press) {
  const dom = new JSDOM('<body><div class="RadMenu" id="menu"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://edmsedu.taichung.gov.tw/DocEditorHome' });
  const w = dom.window;
  const d = w.document;
  const log = { menu: [], ok: 0, okBeforeUser: 0, ask: '', trusted: 0 };
  const seen = (win) => { win.Element.prototype.getClientRects = function () { return this.isConnected ? [{ width: 1, height: 1 }] : []; }; };
  seen(w);
  const open = (t) => {
    log.menu.push(t);
    const f = d.createElement('iframe');
    d.body.append(f);
    seen(f.contentWindow);
    f.contentWindow.$find = () => null;
    const fd = f.contentWindow.document;
    fd.body.innerHTML = `<input id="rcbcEVN_NAME_Input" value="存查歸檔"><input id="rcbcUSER_NAME_Input" value="${user}"><input id="rtbcPIN_CODE"><button id="RadButtonOK">確定</button><button id="RadButtonCancel">離開</button>`;
    fd.getElementById('RadButtonOK').addEventListener('click', () => { log.ok += 1; log.menu.push('送出'); f.remove(); });
    fd.getElementById('RadButtonCancel').addEventListener('click', () => f.remove());
  };
  w.$find = (id) => (id === 'menu' ? { findItemByText: (t) => (t === '傳送歸檔' && !log.ok ? { get_visible: () => true, get_enabled: () => true, click: () => open(t) } : null) } : null);
  w.postMessage = (data) => setTimeout(() => w.dispatchEvent(new w.MessageEvent('message', { data, source: w })), 0);
  w.eval(fs.readFileSync(`${EXT}/edms-main.js`, 'utf8'));
  w.addEventListener('message', (e) => {
    if (e.data.type === 'GW_TRUSTED_CLICK') log.trusted += 1;
    if (e.data.type !== 'GW_ARCHIVE_ASK') return;
    log.ask = e.data.msg;
    setTimeout(() => { log.okBeforeUser = log.ok; d.querySelector('iframe').contentWindow.document.getElementById(press).click(); }, 800);
  });
  const done = new Promise((ok) => w.addEventListener('message', (e) => { if (e.data.type === 'GW_ARCHIVE_DONE') ok(e.data); }));
  w.postMessage({ type: 'GW_ARCHIVE', docNo: '1150009999' });
  return { done: await done, log };
}

// 校務系統「新增訊息」的假表單：確認只填欄位、選檔案，不按「開始上傳」「儲存」
async function news({ content = '', permitted = true, atts = ['ATTACH1.docx', 'ATTACH2.exe'], title = '', gwConfig, take } = {}) {
  const dom = new JSDOM(`<body>${permitted ? '<button type="button" data-title="add">新增訊息</button>' : ''}<div id="area"></div></body>`, { runScripts: 'outside-only', url: 'https://school.tc.edu.tw/open-news/open-news-news/index' });
  const w = dom.window;
  const d = w.document;
  const log = { content, files: [], clicks: [], taken: 0 };
  d.addEventListener('submit', (e) => { e.preventDefault(); log.clicks.push('submit'); });
  if (permitted) d.querySelector('[data-title=add]').addEventListener('click', () => {
    d.getElementById('area').innerHTML = `<form id="newsForm"><input id="title"><input type="radio" name="is_inside" id="in0"><input type="radio" name="is_inside" id="in1"><input id="dateRange" value="2026-12-27 22:40 - 2027-01-03 22:40"><textarea id="contentData"></textarea>
      <input type="file" multiple><button type="button" id="up">開始上傳</button><p>檔案上傳格式(大小不超過10MB)：<span>jpg,pdf,docx</span></p><button type="submit" id="save">儲存</button></form>`;
    for (const id of ['up', 'save']) d.getElementById(id).addEventListener('click', () => log.clicks.push(id));
    const input = d.querySelector('input[type=file]');
    Object.defineProperty(input, 'files', { set(v) { log.files.push(...[...v].map((f) => f.name)); }, get() { return []; } });
  });
  w.tinymce = { get: () => ({ initialized: true, getContent: () => log.content, setContent: (h) => { log.content = h; }, save() {} }) };
  w.DataTransfer = class { constructor() { this.files = []; this.items = { add: (f) => this.files.push(f) }; } };
  w.File.prototype.arrayBuffer = async () => new w.ArrayBuffer(4);
  w.postMessage = (data) => setTimeout(() => w.dispatchEvent(new w.MessageEvent('message', { data, source: w })), 0);
  const store = { pendingHandoff: 1, gwConfig };
  const file = (name) => ({ name, type: '', b64: 'JVBERg==' });
  w.chrome = {
    storage: { local: { get: (k, cb) => { if (cb) cb(store); return Promise.resolve(store); }, set: (o) => { Object.assign(store, o); return Promise.resolve(); } } },
    runtime: { sendMessage: async () => { log.taken += 1; if (take) return { ok: true, meta: take.meta, files: take.files.map(([doc, n]) => ({ ...file(n), doc })) }; return { ok: true, meta: { docNo: '1150009999', subject: '辦理虛構研習活動，請查照。', date: '115/12/21' }, files: ['print.pdf', ...atts].map((n) => file('387000000X_1150009999_' + n)) }; } },
  };
  w.eval(fs.readFileSync(`${EXT}/parser.js`, 'utf8'));
  w.GongwenParser.readPdf = async () => ({ numPages: 1, pages: [] }); // 當成掃描檔，標題改用清單的主旨
  if (title) Object.assign(w.GongwenParser, { extractAttachmentTitle: () => title, labelLinks: () => [] });
  for (const f of ['news-main.js', 'news.js']) w.eval(fs.readFileSync(`${EXT}/${f}`, 'utf8'));
  await wait(900);
  const panel = d.getElementById('gw-news-panel');
  return { d, log, store, text: panel ? panel.shadowRoot.querySelector('.body').textContent : '' };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const p = list('USER_LIST_WORK.aspx', '主辦');
  await wait(150);
  const d = p.w.document;
  const has = (c) => d.querySelectorAll('.gw-btns .gw-btn.' + c).length;
  check('主辦清單有存檔、轉寄', has('save') === 1 && has('email') === 1, `${has('save')}/${has('email')}`);
  check('主辦清單有簽辦、送公告，沒有歸檔', has('sign') === 1 && has('archive') === 0 && has('post') === 1 && !d.documentElement.classList.contains('gw-hide-post') && d.querySelector('.gw-btn.post').textContent.includes('送公告'));
  check('按鈕放在公文文號那一格', !!d.querySelector('.gw-btns') && /^\s*1150009999/.test(d.querySelector('.gw-btns').closest('td').textContent));
  d.querySelector('.gw-btn.save').click();
  await wait(150);
  const h = p.sent.find((x) => x.type === 'GW_HANDOFF');
  check('存檔讀到本文與附件共 2 個檔案', !!h && h.action === 'save' && h.files.length === 2, JSON.stringify(p.sent.map((x) => x.type)));
  check('文號、主旨、來文機關正確', !!h && h.meta.docNo === '1150009999' && h.meta.subject === '辦理虛構研習活動，請查照。' && h.meta.agency === '虛構市立測試國民中學', h && JSON.stringify(h.meta));
  check('只呼叫公文系統的檢視與下載網址', p.urls.length === 3 && p.urls.every((u) => /^\/USER\/(USER_SHOW_EATTFILE\.aspx|USER_LIST_EATT_DownLoad\.ashx)\?/.test(u)), p.urls.join(' '));

  const pencil = d.querySelector('input[onclick*="EDMS_Open_File"]');
  let opened = 0;
  pencil.onclick = () => { opened += 1; };
  d.querySelector('.gw-btn.sign').click();
  const menu = d.querySelector('.gw-signmenu');
  check('簽辦選單沒有「自動傳送」勾選', !!menu && !menu.querySelector('input[name=gw-auto]') && menu.textContent.includes('不會自動傳送'), menu && menu.textContent);
  menu.querySelector('.gw-sm-tpl[data-i="0"]').click();
  await wait(50);
  const job = p.stored.pendingSign;
  check('選範本後打開公文製作，交接的工作一定不傳送', opened === 1 && !!job && job.docNo === '1150009999' && job.fileClass === '019' && job.autoSend === false, JSON.stringify(job));

  // 原版 v1.9.91：從辦過的公文看出學校的案次號是 1 不是 01，選單提醒並可一鍵修正
  const cs = list('USER_LIST_WORK.aspx', '主辦', CONFIG, { gwSchoolCaseStyle: { style: 'unpadded', sample: '1' } });
  await wait(150);
  const csd = cs.w.document;
  csd.querySelector('.gw-btn.sign').click();
  await wait(50);
  const tip = csd.querySelector('.gw-signmenu .gw-sm-casewarn');
  check('案次號格式和學校不同時提醒，不出現自動傳送的試跑說明', !!tip && tip.textContent.includes('306') && !csd.querySelector('.gw-sm-firstguard') && !csd.querySelector('.gw-signmenu').textContent.includes('試跑'), csd.querySelector('.gw-signmenu').textContent);
  tip.querySelector('.gw-sm-casebtn').click();
  await wait(50);
  check('一鍵把案次號改成學校格式，其他設定保留', !!cs.stored.gwConfig && cs.stored.gwConfig.classes[0].caseNo === '1' && cs.stored.gwConfig.classes[0].cls === '019' && cs.stored.gwConfig.templates.length === 1 && cs.stored.gwConfig.uiButtons.sign === true, JSON.stringify(cs.stored));

  const fill = { text: '擬存參', label: '擬存參', level: '第二層決行', fileClass: '019', caseNo: '01' };
  const [e, so] = await Promise.all([editor({ ...fill, autoSend: true }), editor({ ...fill, sendOnly: true })]);
  check('公文製作：檔號、案次號、內容都填好', e.done.ok && e.log.cls === '019' && e.log.caseNo === '01' && e.paper === '擬存參', JSON.stringify(e));
  check('公文製作：就算要求自動傳送也不儲存、不傳送', e.log.menu.length === 0 && !e.done.steps.includes('傳送'), JSON.stringify(e.log));
  check('公文製作：「只傳送」的要求也不會傳送', so.log.menu.length === 0 && !so.done.steps.includes('傳送'), JSON.stringify(so.log));
  const co = { text: '敬悉。', label: '敬悉', level: '第二層決行', fileClass: '019', caseNo: '01', review: true, autoSend: true };
  const [r1, r2, r3, r4, s4] = await Promise.all([editor(co, { year: '5' }), editor(co), editor(co, { text: '別人寫的意見', year: '5' }), editor({ ...co, fileClass: '' }), editor({ ...fill, fileClass: '' })]);
  check('會辦：沒設定常用檔號也能填意見，並提醒檔號還沒填', r4.done.ok && r4.log.cls === '' && r4.paper === '敬悉。' && r4.done.steps.some((s) => s.startsWith('檔號未填')) && r4.log.menu.length === 0, JSON.stringify(r4));
  check('簽辦：沒設定檔號仍然先請使用者填設定', !s4.done.ok && s4.done.fix && s4.done.fix.field === 'cls' && s4.paper !== '擬存參', JSON.stringify(s4));
  check('會辦：已有檔號就不動檔號與決行層級，只填意見', r1.done.ok && r1.log.cls === '' && r1.paper === '敬悉。' && r1.done.steps.includes('檔號未更動') && r1.log.menu.length === 0, JSON.stringify(r1));
  check('會辦：沒有檔號時照設定填', r2.done.ok && r2.log.cls === '019' && r2.paper === '敬悉。' && r2.log.menu.length === 0, JSON.stringify(r2));
  check('會辦：便簽已有內容就停手，不換掉', !r3.done.ok && r3.done.cancelled && r3.paper === '別人寫的意見' && r3.log.cls === '', JSON.stringify(r3));

  const [a1, a2, a3] = await Promise.all([archive('檔管人員', 'RadButtonOK'), archive('虛構人員', 'RadButtonOK'), archive('檔管人員', 'RadButtonCancel')]);
  check('歸檔：核對後停在「確定」，承辦人按了才算完成', a1.done.ok && a1.log.okBeforeUser === 0 && a1.log.ok === 1 && a1.log.trusted === 0 && a1.log.ask.includes('還沒有送出'), JSON.stringify(a1));
  check('歸檔：對象不是檔管人員就停手', !a2.done.ok && /檔管人員/.test(a2.done.msg) && a2.log.ok === 0 && !a2.log.ask, JSON.stringify(a2));
  check('歸檔：按「離開」不會送出', !a3.done.ok && a3.log.ok === 0 && /沒有送出/.test(a3.done.msg), JSON.stringify(a3));

  d.querySelector('.gw-btn.post').click();
  await wait(150);
  check('送公告把本文與附件交給背景程式', p.sent.some((x) => x.type === 'GW_HANDOFF' && x.action === 'post' && x.files.length === 2));
  const n = await news();
  const val = (id) => n.d.getElementById(id).value;
  check('校務系統：標題、內容、公告期間都填好', val('title').includes('虛構研習活動') && n.log.content.includes('虛構研習活動') && /^2026-12-27 22:40 - \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(val('dateRange')) && !val('dateRange').endsWith('2027-01-03 22:40'), `${val('title')}|${n.log.content}|${val('dateRange')}`);
  check('校務系統：只選允許的附件，不自動放本文', n.log.files.length === 1 && n.log.files[0].endsWith('.docx') && n.text.includes('格式不能上傳'), JSON.stringify([n.log.files, n.text]));
  check('校務系統：不按「開始上傳」「儲存」，公開或內部也不代選', n.log.clicks.length === 0 && !n.d.querySelector('[name=is_inside]:checked'), JSON.stringify(n.log.clicks));
  const same = await news({ atts: ['ATTACH1.pdf', 'ATTACH2.pdf', 'ATTACH3.pdf'], title: '虛構研習實施計畫', gwConfig: { appendFileType: true } });
  check('校務系統：附件抓到同一個標題時檔名不重複', same.log.files.length === 3 && new Set(same.log.files).size === 3 && same.log.files.every((f) => f.startsWith('虛構研習實施計畫') && f.endsWith('.pdf')), JSON.stringify(same.log.files));
  [...same.d.getElementById('gw-news-panel').shadowRoot.querySelectorAll('.body button')].find((b) => b.textContent.includes('公文本文')).click();
  await wait(50);
  check('校務系統：補上本文時附件還在，檔名格式和附件一致', same.log.files.length === 4 && /（公文）.*\(PDF\)\.pdf$/.test(same.log.files[3]), JSON.stringify(same.log.files));
  const y = new Date().getFullYear() - 1911 + 1;
  const many = await news({ title: '虛構場次表', take: { meta: { docNo: '1150009991', news: { title: '研習活動訊息彙整（共2項）', html: '<p><strong>一、虛構甲</strong></p>', times: [`${y}年1月13日（三）13:20~16:20`, `${y}年5月19日（三）下午1時30分`] } },
    files: [['1150009991', '387000000X_1150009991_print.pdf'], ['1150009992', '387000000E_1150009992_print.pdf'], ['1150009992', '387000000E_1150009992_ATTACH1.pdf'], ['1150009993', '387000000E_1150009993_print.pdf'], ['1150009993', '387000000E_1150009993_ATTACH1.pdf']] } });
  const mv = (id) => many.d.getElementById(id).value;
  check('校務系統：擬稿帶來的場次當標題和內容，公告到最後一場之後', mv('title') === '研習活動訊息彙整（共2項）' && many.log.content.includes('虛構甲') && new RegExp(` - ${y + 1911}-05-(?:19|20) `).test(mv('dateRange')), `${mv('title')}|${many.log.content}|${mv('dateRange')}`);
  check('校務系統：多份公文的附件都選好、檔名不重複，不放本文，不按任何送出', many.log.files.length === 2 && new Set(many.log.files).size === 2 && many.log.clicks.length === 0, JSON.stringify(many.log));
  const n2 = await news({ content: '自己寫的內容' });
  check('校務系統：表單已有內容時先問，不直接蓋掉', n2.log.content === '自己寫的內容' && n2.d.getElementById('title').value === '' && n2.text.includes('已經有內容'), n2.text);

  const c = list('USER_LIST_WORK_Commit.aspx', '');
  await wait(150);
  const cd = c.w.document;
  check('決行清單有歸檔，沒有批次歸檔', !!cd.querySelector('.gw-btn.archive') && !cd.querySelector('.gw-btn.batch-archive'));
  const noClass = { ...CONFIG, classes: [] }; // 只改過會辦意見、沒填常用檔號的老師
  for (const [path, name, config] of [['USER_LIST_WORK_Support.aspx', '受會'], ['USER_LIST_WORK_Flow.aspx', '會核'], ['USER_LIST_WORK_Support.aspx', '沒設定檔號的受會', noClass]]) {
    const r = list(path, '', config); // 真實頁面的分頁標籤在外層，這一頁裡沒有
    await wait(150);
    const rd = r.w.document;
    rd.querySelector('input[onclick*="EDMS_Open_File"]').onclick = () => {};
    const btn = rd.querySelector('.gw-btn.sign.review');
    if (btn) btn.click();
    const item = rd.querySelector('.gw-signmenu .gw-sm-tpl[data-i="0"]');
    if (item) item.click();
    await wait(50);
    const j = r.stored.pendingSign;
    check(`${name}清單有會辦，交接的工作一定不傳送`, !!j && j.review === true && j.autoSend === false && j.text === '敬悉。' && !rd.querySelector('.gw-btn.archive'), JSON.stringify(j));
  }
  const un = list('USER_LIST_WORK_Sign.aspx', '');
  await wait(150);
  check('未簽收清單沒有簽辦、會辦、歸檔', !un.w.document.querySelector('.gw-btn.sign, .gw-btn.archive'));
  console.log(res.join('\n'));
  process.exit(res.every((x) => x.startsWith('通過')) ? 0 : 1);
})();
