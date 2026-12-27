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
check('只在臺中學校公文系統的清單與公文製作視窗執行', [...new Set(m.content_scripts.flatMap((c) => c.matches))].join() === 'https://odisedu.taichung.gov.tw/USER/*,https://odisedu.taichung.gov.tw/LIB/*,https://edmsedu.taichung.gov.tw/DocEditorHome*');
check('只要求 storage、downloads 與臺中學校公文系統', JSON.stringify([m.permissions, m.host_permissions]) === JSON.stringify([['storage', 'downloads'], ['https://odisedu.taichung.gov.tw/*']]));

const EATT = '<select id="DL_EattList"><option value="P1">387000000X_1150009999_print.pdf</option><option value="P2">387000000X_1150009999_ATTACH1.pdf</option></select><input type="button" onclick="fEatt_Download(\'GOVX\')">';
const CONFIG = { uiButtons: { post: true, sign: true, archive: true }, classes: [{ cls: '019', name: '虛構業務', caseNo: '01' }], templates: [{ label: '擬存參', text: '擬存參', level: '第二層決行' }] };
function list(path, tab) {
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
    storage: { local: { get: (k, cb) => { const r = { signAutoSend: true, gwConfig: CONFIG }; if (cb) cb(r); return Promise.resolve(r); }, set: (o) => { Object.assign(stored, o); return Promise.resolve(); }, remove: () => Promise.resolve() }, onChanged: { addListener() {} } },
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
async function editor(job) {
  const dom = new JSDOM(`<body><div class="RadMenu" id="menu"></div><div id="side"><div class="contentFormat" id="b-file">檔號</div><div class="contentFormat" id="b-level">決行層級</div></div>
<ol id="檔號"><li data-bullet="保存年限："></li></ol><div><select id="decisionSelector"><option>第二層決行</option></select><span class="ui-selectmenu-button">第二層決行</span></div>
<div id="paper"><div id="不分段有項次" prngroup="不分段有項次" contenteditable="true">&nbsp;</div></div></body>`, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://edmsedu.taichung.gov.tw/DocEditorHome' });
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
  const archived = once('GW_ARCHIVE_DONE');
  w.postMessage({ type: 'GW_ARCHIVE', docNo: '1150009999' });
  const arch = await archived;
  await wait(300);
  return { done, arch, log, paper: paper.textContent.trim() };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const p = list('USER_LIST_WORK.aspx', '主辦');
  await wait(150);
  const d = p.w.document;
  const has = (c) => d.querySelectorAll('.gw-btns .gw-btn.' + c).length;
  check('主辦清單有存檔、轉寄', has('save') === 1 && has('email') === 1, `${has('save')}/${has('email')}`);
  check('主辦清單有簽辦、沒有歸檔；送校網藏起來', has('sign') === 1 && has('archive') === 0 && d.documentElement.classList.contains('gw-hide-post'));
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

  const fill = { text: '擬存參', label: '擬存參', level: '第二層決行', fileClass: '019', caseNo: '01' };
  const [e, so] = await Promise.all([editor({ ...fill, autoSend: true }), editor({ ...fill, sendOnly: true })]);
  check('公文製作：檔號、案次號、內容都填好', e.done.ok && e.log.cls === '019' && e.log.caseNo === '01' && e.paper === '擬存參', JSON.stringify(e));
  check('公文製作：就算要求自動傳送也不儲存、不傳送', e.log.menu.length === 0 && !e.done.steps.includes('傳送'), JSON.stringify(e.log));
  check('公文製作：「只傳送」的要求也不會傳送', so.log.menu.length === 0 && !so.done.steps.includes('傳送'), JSON.stringify(so.log));
  check('公文製作：歸檔要求會被拒絕', e.arch.ok === false && /還沒有開放/.test(e.arch.msg), JSON.stringify(e.arch));

  const c = list('USER_LIST_WORK_Commit.aspx', '決行');
  await wait(150);
  check('決行清單沒有歸檔與批次歸檔', !c.w.document.querySelector('.gw-btn.archive, .gw-btn.batch-archive') && !!c.w.document.querySelector('.gw-btn.save'));
  const r = list('USER_LIST_WORK_Support.aspx', '受會');
  await wait(150);
  check('受會清單沒有會辦按鈕', !r.w.document.querySelector('.gw-btn.sign'));
  console.log(res.join('\n'));
  process.exit(res.every((x) => x.startsWith('通過')) ? 0 : 1);
})();
