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
check('只要求 storage、downloads 與臺中學校公文系統', JSON.stringify([m.permissions, m.host_permissions]) === JSON.stringify([['storage', 'downloads'], ['https://odisedu.taichung.gov.tw/*']]));

const EATT = '<select id="DL_EattList"><option value="P1">387000000X_1150009999_print.pdf</option><option value="P2">387000000X_1150009999_ATTACH1.pdf</option></select><input type="button" onclick="fEatt_Download(\'GOVX\')">';
function list(path, tab, extraCell = '') {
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
  w.chrome = {
    storage: { local: { get: (k, cb) => { const r = { gwConfig: { uiButtons: { post: true, sign: true, archive: true } } }; if (cb) cb(r); return Promise.resolve(r); }, set: () => Promise.resolve(), remove: () => Promise.resolve() }, onChanged: { addListener() {} } },
    runtime: { id: 'x', getManifest: () => m, sendMessage: (msg, cb) => { sent.push(msg); if (cb) cb({ ok: true, saved: (msg.files || []).length }); } },
  };
  w.fetch = async (u) => {
    urls.push(String(u));
    return { ok: true, status: 200, text: async () => EATT, arrayBuffer: async () => new w.Uint8Array([37, 80, 68, 70]).buffer };
  };
  for (const f of m.content_scripts[0].js) w.eval(fs.readFileSync(`${EXT}/${f}`, 'utf8'));
  return { w, sent, urls };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const p = list('USER_LIST_WORK.aspx', '主辦');
  await wait(150);
  const d = p.w.document;
  const has = (c) => d.querySelectorAll('.gw-btns .gw-btn.' + c).length;
  check('主辦清單有存檔、轉寄', has('save') === 1 && has('email') === 1, `${has('save')}/${has('email')}`);
  check('主辦清單沒有簽辦、歸檔；送校網藏起來', has('sign') === 0 && has('archive') === 0 && d.documentElement.classList.contains('gw-hide-post'));
  check('按鈕放在公文文號那一格', !!d.querySelector('.gw-btns') && /^\s*1150009999/.test(d.querySelector('.gw-btns').closest('td').textContent));
  d.querySelector('.gw-btn.save').click();
  await wait(150);
  const h = p.sent.find((x) => x.type === 'GW_HANDOFF');
  check('存檔讀到本文與附件共 2 個檔案', !!h && h.action === 'save' && h.files.length === 2, JSON.stringify(p.sent.map((x) => x.type)));
  check('文號、主旨、來文機關正確', !!h && h.meta.docNo === '1150009999' && h.meta.subject === '辦理虛構研習活動，請查照。' && h.meta.agency === '虛構市立測試國民中學', h && JSON.stringify(h.meta));
  check('只呼叫公文系統的檢視與下載網址', p.urls.length === 3 && p.urls.every((u) => /^\/USER\/(USER_SHOW_EATTFILE\.aspx|USER_LIST_EATT_DownLoad\.ashx)\?/.test(u)), p.urls.join(' '));

  const c = list('USER_LIST_WORK_Commit.aspx', '決行');
  await wait(150);
  check('決行清單沒有歸檔與批次歸檔', !c.w.document.querySelector('.gw-btn.archive, .gw-btn.batch-archive') && !!c.w.document.querySelector('.gw-btn.save'));
  const r = list('USER_LIST_WORK_Support.aspx', '受會');
  await wait(150);
  check('受會清單沒有會辦按鈕', !r.w.document.querySelector('.gw-btn.sign'));
  console.log(res.join('\n'));
  process.exit(res.every((x) => x.startsWith('通過')) ? 0 : 1);
})();
