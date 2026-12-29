// 臺中版「📝 擬稿」：併辦公文的研習場次、簽辦與公告文字、AI 擬稿的遮蔽與開關
// 用法：node test/taichung-compose.js（文號、機關、人名、電話都是虛構）
const { JSDOM } = require(process.cwd() + '/node_modules/jsdom');
const { execFileSync } = require('child_process');
const fs = require('fs');
const res = [];
const check = (name, ok, info = '') => res.push(`${ok ? '通過' : '失敗'}：${name}${ok ? '' : `（${info}）`}`);
execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['tools/build_taichung.py'], { stdio: 'pipe' });
const EXT = 'dist/taichung';
const m = JSON.parse(fs.readFileSync(`${EXT}/manifest.json`, 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 公文系統「本文」網頁：編號自己一行、文字在下一格
const view = ({ agency = '虛構市立測試國民中學', subject, body, secret = '' }) => `<html><body><div id="area1"><table><tr><td><font>${agency} 函</font></td></tr></table><br>
<table><tr><td></td><td><font>承辦人：王虛構</font><br><font>電話：04-20000000#500</font><br></td></tr></table>
<table><tr><td><p><font>受文者：虛構市測試國民小學</font></p></td></tr></table><table><tr><td><font>密等及解密條件或保密期限：</font></td><td><font>${secret}</font></td></tr></table>
<table><tr><td><font>主旨：</font></td><td><font>${subject}</font></td></tr></table>
<table><tr><td><font>說明：</font></td></tr></table>${body.map(([n, t]) => `<table><tr><td>${n}</td><td><font>${t}</font></td></tr></table>`).join('')}
<table><tr><td>正本：</td><td>虛構市各國民小學</td></tr></table></div></body></html>`;
const DOCS = {
  1150009991: { subject: '虛構科技中心辦理教師增能研習，請轉知研習訊息，請查照。', body: [['一、', '依據虛構市政府教育局115年8月13日虛字第1150000001號函辦理。'],
    ['二、', '「虛構積木機器人」教師研習：'], ['', '(一)日期時間：115年12月30日(三) 13:20~16:20'], ['', '(二)講師：王虛構 老師'], ['', '(三)上課地點：虛構教室甲'], ['', '(四)課程代碼：9990001'],
    ['三、', '「【國中】-虛構紙飛機設計」教師研習：'], ['', '(一)日期時間：116年1月20日(三) 13:20~16:20'], ['', '(二)講師：李虛構 老師'], ['', '(三)上課地點：虛構教室乙'], ['', '(四)課程代碼：9990002']] },
  1150009992: { agency: '虛構市政府教育局', subject: '有關115年度「虛構學習計畫」閱讀工作坊-測試國小場次，場次3時間調整如說明，請查照。', body: [['一、', '依據本局115年12月14日虛字第1150000002號函辦理。'],
    ['二、', '旨揭研習場次3原訂於116年2月24日(星期三)下午1時30分至4時30分辦理，調整至116年5月19日(星期三)同時段。'], ['三、', '如有疑問，請洽測試國小陳虛構組長，電話：04-20000000分機764，信箱：test@example.com。']] },
  1150009993: { subject: '本中心辦理教師研習，請轉知。', body: [['一、', '依據虛構函辦理。'], ['二、', '課程主題及辦理資訊如下：'], ['(一)', '課程主題：虛構貼紙製作'], ['１、', '日期：116年1月13日(星期三)'], ['２、', '時間：下午1時30分至下午4時30分'], ['３、', '課程代碼：9990003']] },
  1150009994: { subject: '檢送虛構工作坊場次，請查照。', body: [['一、', '研習資訊：'], ['(一)', '場次：'], ['１、', '116年1月21日(星期四)上午9時至12時。'], ['２、', '116年2月2日(星期二)下午1時30分至4時30分。'], ['(二)', '地點：虛構國小(測試路1號)。']] },
  1150009995: { agency: '虛構市政府教育局', subject: '有關虛構大學辦理「115年度講師甄選計畫」，請踴躍報名。', body: [['一、', '依據虛構大學115年12月28日虛字第1150000003號函辦理。'], ['二、', '報名期程：請於116年1月11日(星期一)中午12時前報名。']] },
};
const NOS = Object.keys(DOCS);
const CONFIG = { uiButtons: { sign: true }, classes: [{ cls: '019', name: '虛構業務', caseNo: '01' }], templates: [{ label: '網路公告周知', text: '網路公告周知', level: '第二層決行' }, { label: '編號範本', text: '1.公告周知\n2.文存', level: '第三層決行' }] };

function list({ merge = true, ai = { ok: true, on: false }, docs = DOCS, config = CONFIG, tab = '主辦', path = 'USER_LIST_WORK.aspx' } = {}) {
  const pop = "OpenPopMenuUser(event,'1','1150009991','','','','')";
  const html = `<table><tr><td class="UltraWebTab1_2">${tab}公文(1)</td></tr></table><input type="submit" value="查  詢"><table><tr><td></td><td></td><td></td><td>公文文號</td><td>公文性質</td><td>來文機關</td><td>主旨</td><td>收創日期</td></tr>
<tr><td><a onclick="js_clsGDOC.EDOCWinOpen('1150009991','G%3d')"><img></a></td><td>${merge ? "<a onclick=\"javascript:js_clsGDOC.MERGEWinOpen('1150009991','G%3d');\"><img></a>" : ''}</td><td><input type="image" onclick="EDMS_Open_File('x')"></td>
<td onclick="${pop}"><a href="#">1150009991</a></td><td onclick="${pop}">一般案件</td><td onclick="${pop}">虛構市立測試國民中學</td><td onclick="${pop}">${DOCS[1150009991].subject}</td><td>115/12/21</td></tr></table>`;
  const w = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://odisedu.taichung.gov.tw/USER/' + path }).window;
  Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
  const log = { urls: [], stored: {}, sent: [], copied: '', opened: 0 };
  w.navigator.clipboard = { writeText: async (t) => { log.copied = t; } };
  w.chrome = {
    storage: { local: { get: (k, cb) => { const r = { gwConfig: config }; if (cb) cb(r); return Promise.resolve(r); }, set: (o) => { Object.assign(log.stored, o); return Promise.resolve(); }, remove: () => Promise.resolve() }, onChanged: { addListener() {} } },
    runtime: { id: 'x', getManifest: () => m, sendMessage: (msg, cb) => { log.sent.push(msg); if (cb) cb(msg.type === 'GW_AI_STATE' ? ai : msg.type === 'GW_AI_DRAFT' ? { ok: true, text: '1.虛構草稿，116年9月9日辦理\n2.公告周知', cut: false } : { ok: true }); } },
  };
  w.fetch = async (u) => {
    log.urls.push(String(u));
    const no = (String(u).match(/GDOC_PK=(\d+)/) || String(u).match(/xml=(\d+)/) || [])[1];
    const text = String(u).includes('USER_SHOW_MERGE') ? `<a onclick="js_clsGDOC.GdocDetailWinOpen_Sub('1150009991','G%3d')">1150009991</a><table id="FKI_GRID1"><tr><td>副案文號</td><td>收創日期</td><td>來文機關</td><td>主旨</td></tr>${NOS.slice(1).map((n) => `<tr><td><a onclick="javascript:js_clsGDOC.GdocDetailWinOpen_Sub('${n}','G%3d');">${n}</a></td><td>115/12/22</td><td>${DOCS[n].agency || '虛構市立測試國民中學'}</td><td>${DOCS[n].subject}</td></tr>`).join('')}</table>`
      : String(u).includes('EATTFILE') ? (docs[no] ? `<select id="DL_EattList"><option value="P${no}">387000000X_${no}_print.pdf</option></select><input type="button" onclick="fEatt_Download('GOVX')"><script>SetFrameData('../LIB/GDMS_Viewdi.aspx?xsl=gdms_view.xsl&xml=${no}');</script>` : '<p>沒有電子檔</p>') : String(u).includes('DownLoad') ? '' : view(docs[no]);
    return { ok: true, status: 200, text: async () => text, arrayBuffer: async () => new w.Uint8Array([37, 80, 68, 70]).buffer };
  };
  for (const f of m.content_scripts[0].js) w.eval(fs.readFileSync(`${EXT}/${f}`, 'utf8'));
  w.document.querySelector('input[onclick*="EDMS_Open_File"]').onclick = () => { log.opened += 1; };
  return { w, d: w.document, log };
}
async function openDraft(p) {
  await wait(150);
  p.d.querySelector('.gw-btn.draft').click();
  await wait(150);
  const box = p.d.getElementById('gw-compose');
  return { box, area: () => box.querySelector('textarea[aria-label="簽辦文字"]'), btn: (t) => [...box.querySelectorAll('button')].find((b) => b.textContent.includes(t)) };
}

(async () => {
  const p = list();
  const o = await openDraft(p);
  check('主辦清單有一個「擬稿」按鈕', p.d.querySelectorAll('.gw-btn.draft').length === 1);
  check('讀到主案和 4 份副案，標題寫出共 5 份', o.box.textContent.includes('併辦共 5 份') && p.log.urls.length === 1 + 5 * 2, p.log.urls.join('\n'));
  check('只讀公文系統的電子檔、併案資訊和本文檢視頁', p.log.urls.every((u) => /^(?:https:\/\/odisedu\.taichung\.gov\.tw)?\/(?:USER\/USER_SHOW_(?:MERGE|EATTFILE)|LIB\/GDMS_Viewdi)\.aspx\?/.test(u)), p.log.urls.join('\n'));
  const want = ['1.研習場次共6場，資訊如下：',
    '（一）虛構積木機器人：115年12月30日（三）13:20~16:20，虛構教室甲（講師王虛構老師，課程代碼9990001）。',
    '（二）【國中】-虛構紙飛機設計：116年1月20日（三）13:20~16:20，虛構教室乙（講師李虛構老師，課程代碼9990002）。',
    '（三）閱讀工作坊-測試國小場次：116年5月19日（星期三）下午1時30分至4時30分（原訂116年2月24日（星期三）下午1時30分至4時30分）。',
    '（四）虛構貼紙製作：116年1月13日（星期三）下午1時30分至下午4時30分（課程代碼9990003）。',
    '（五）虛構工作坊場次：116年1月21日（星期四）上午9時至12時、116年2月2日（星期二）下午1時30分至4時30分，虛構國小(測試路1號)。',
    '2.網路公告周知'].join('\n');
  check('各種寫法的場次都抓對，接在範本前面', o.area().value === want, o.area().value);
  check('只有報名期限的公文不當成場次，另外列出期限', o.box.textContent.includes('1150009995') && o.box.textContent.includes('期限 116年1月11日（星期一）中午12'), o.box.textContent);
  const boxes = [...o.box.querySelectorAll('label.c input')];
  for (const b of boxes.slice(1)) { b.checked = false; b.dispatchEvent(new p.w.Event('change')); }
  o.box.querySelector('select[aria-label="擬辦範本"]').value = '1';
  o.box.querySelector('select[aria-label="擬辦範本"]').dispatchEvent(new p.w.Event('change'));
  check('取消勾選就不寫；範本有編號時接著編', /^1\.研習場次共1場.*\n（一）虛構積木.*\n2\.公告周知\n3\.文存$/.test(o.area().value), o.area().value);
  o.btn('複製公告文字').click();
  await wait(20);
  check('公告文字一欄一行', p.log.copied === '一、虛構積木機器人\n日期時間：115年12月30日（三）13:20~16:20\n地點：虛構教室甲\n講師：王虛構老師\n課程代碼：9990001\n來文機關：虛構市立測試國民中學', p.log.copied);
  o.area().value += '\n4.自己加的';
  o.area().dispatchEvent(new p.w.Event('input'));
  boxes[1].checked = true;
  boxes[1].dispatchEvent(new p.w.Event('change'));
  check('改過的文字不會被選項蓋掉', o.area().value.includes('自己加的') && !o.btn('重新產生').hidden, o.area().value);
  check('沒開啟 AI 就沒有 AI 按鈕', !o.btn('AI'));
  o.btn('填進便簽').click();
  await wait(20);
  const job = p.log.stored.pendingSign;
  check('填進便簽：交給公文製作，不儲存、不傳送', p.log.opened === 1 && job && job.docNo === '1150009991' && job.text.includes('自己加的') && job.level === '第三層決行' && job.fileClass === '019' && job.autoSend === false && !p.d.getElementById('gw-compose'), JSON.stringify(job));

  const n = list();
  const no2 = await openDraft(n);
  const nb = [...no2.box.querySelectorAll('label.c input')];
  for (const i of [1, 3, 4]) nb[i].checked = false;
  no2.btn('送公告').click();
  await wait(150);
  const post = n.log.sent.find((x) => x.type === 'GW_HANDOFF');
  check('送公告：只帶勾選場次的那幾份公文', !!post && post.action === 'post' && post.files.map((f) => f.doc).join() === '1150009991,1150009992', JSON.stringify(post && post.files.map((f) => f.doc)));
  check('送公告：內容是場次，沒有便簽的擬辦', !!post && post.meta.news.title === '研習活動訊息彙整（共2項）' && post.meta.news.html.includes('<strong>一、虛構積木機器人</strong><br>日期時間：115年12月30日') && !post.meta.news.html.includes('網路公告周知') && !post.meta.news.html.includes('紙飛機') && n.log.opened === 0, JSON.stringify(post && post.meta.news));

  const one = list({ merge: false });
  const oo = await openDraft(one);
  check('沒有併辦時只讀這一份', !oo.box.textContent.includes('併辦共') && one.log.urls.length === 2 && oo.box.querySelectorAll('label.c').length === 2, one.log.urls.join());
  const gone = list({ docs: { ...DOCS, 1150009993: undefined } });
  const go = await openDraft(gone);
  check('有一份讀不到本文時照樣列出其他場次，並說明是哪一份', go.box.querySelectorAll('label.c').length === 4 && /1150009993.*找不到可以讀的本文/.test(go.box.textContent), go.box.textContent);

  // AI
  const on = { ok: true, on: true, label: 'Google Gemini', model: 'gemini-test' };
  const a = list({ ai: on });
  const ao = await openDraft(a);
  ao.btn('用 AI 擬稿').click();
  const out = ao.box.querySelector('textarea[aria-label="要傳出去的文字"]').value;
  check('AI：先給承辦人看要傳的文字，還沒有傳', out.includes('虛構積木機器人') && !a.log.sent.some((x) => x.type === 'GW_AI_DRAFT'));
  check('AI：電話、信箱、姓名先遮住，抬頭的承辦人不在裡面', !/20000000|example\.com|王虛構|李虛構|陳虛構|承辦人/.test(out) && /〔電話〕/.test(out) && /〔信箱〕/.test(out) && /〔姓名〕/.test(out), out);
  check('AI：課程代碼、日期不會被當成電話遮掉', ['9990001', '115年12月30日', '1150000001'].every((s) => out.includes(s)), out);
  ao.btn('傳給 Google Gemini').click();
  await wait(50);
  check('AI：草稿放進簽辦文字，來文沒有的日期會提醒', ao.area().value.startsWith('1.虛構草稿') && ao.box.textContent.includes('116年9月9日') && a.log.opened === 0 && !a.log.stored.pendingSign, ao.box.textContent);
  const sec = list({ ai: on, docs: { ...DOCS, 1150009992: { ...DOCS[1150009992], secret: '密' } } });
  const so = await openDraft(sec);
  check('AI：併辦裡有密件就不能用', !so.btn('用 AI 擬稿') && so.box.textContent.includes('不能用 AI 擬稿'), so.box.textContent);

  // 三家的要求格式與背景程式
  const bg = async (gwAi, reply) => {
    const w = new JSDOM('', { runScripts: 'outside-only', url: 'https://example.com' }).window;
    let on1; const calls = [];
    w.importScripts = () => {};
    w.AbortController = AbortController;
    w.chrome = { storage: { local: { get: async () => ({ gwAi }) } }, runtime: { onMessage: { addListener: (f) => { on1 = f; } } } };
    w.fetch = async (u, i) => { calls.push({ u, ...i, body: i.body && JSON.parse(i.body) }); return { ok: typeof reply.status !== 'number', status: typeof reply.status === 'number' ? reply.status : 200, json: async () => reply }; };
    w.eval(fs.readFileSync(`${EXT}/ai.js`, 'utf8'));
    const ask = (msg) => new Promise((r) => { if (!on1(msg, {}, r)) r(null); });
    return { ask, calls };
  };
  const cfg = (provider) => ({ on: true, provider, keys: { [provider]: 'KEY-TEST' }, models: {} });
  const g = await bg(cfg('gemini'), { candidates: [{ content: { parts: [{ text: '想', thought: true }, { text: '**一、重點**\n\n二、公告' }] }, finishReason: 'STOP' }] });
  const gr = await g.ask({ type: 'GW_AI_DRAFT', text: 'T' });
  check('Gemini：網址、金鑰標頭、回覆整理', gr.ok && gr.text === '1.重點\n2.公告' && g.calls[0].u.endsWith('/models/gemini-3.6-flash:generateContent') && g.calls[0].headers['x-goog-api-key'] === 'KEY-TEST' && !g.calls[0].u.includes('KEY'), JSON.stringify([gr, g.calls]));
  const c = await bg(cfg('claude'), { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '1.重點' }] });
  const cr = await c.ask({ type: 'GW_AI_DRAFT', text: 'T' });
  check('Claude：網址、標頭、回覆', cr.ok && cr.text === '1.重點' && c.calls[0].u === 'https://api.anthropic.com/v1/messages' && c.calls[0].headers['x-api-key'] === 'KEY-TEST' && !!c.calls[0].headers['anthropic-version'] && c.calls[0].body.model === 'claude-opus-5-6', JSON.stringify([cr, c.calls]));
  const cf = await bg(cfg('claude'), { stop_reason: 'refusal', content: [] });
  check('Claude：沒有回覆時說明清楚', /沒有回覆/.test((await cf.ask({ type: 'GW_AI_DRAFT', text: 'T' })).error));
  const q = await bg(cfg('gpt'), { status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: '1.重點' }] }] });
  const qr = await q.ask({ type: 'GW_AI_DRAFT', text: 'T' });
  check('GPT：網址、標頭、不留存', qr.ok && qr.text === '1.重點' && q.calls[0].u === 'https://api.openai.com/v1/responses' && q.calls[0].headers.Authorization === 'Bearer KEY-TEST' && q.calls[0].body.store === false, JSON.stringify([qr, q.calls]));
  check('問狀態時不把金鑰交給頁面', !JSON.stringify(await q.ask({ type: 'GW_AI_STATE' })).includes('KEY'));
  const off = await bg({ ...cfg('gpt'), on: false }, {});
  check('沒開啟時背景程式不會連線', !(await off.ask({ type: 'GW_AI_DRAFT', text: 'T' })).ok && off.calls.length === 0);
  const bad = await bg(cfg('gpt'), { status: 401, error: { message: 'bad key' } });
  check('金鑰錯誤時請使用者去設定頁', /金鑰不能用/.test((await bad.ask({ type: 'GW_AI_DRAFT', text: 'T' })).error));

  console.log(res.join('\n'));
  const fail = res.filter((r) => r.startsWith('失敗')).length;
  console.log(`\n${res.length - fail}/${res.length} 通過`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log(res.join('\n')); console.error(e); process.exit(1); });
