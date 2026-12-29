/*
 * 從公文「說明」找出研習、會議的場次：名稱、日期時間、地點、講師、課程代碼。
 * 一份公文可以有好幾場，併辦的公文一份一份分別讀。全部在本機執行。
 * 讀不準的地方交給承辦人在視窗裡改，所以寧可少抓，不亂猜。
 */
(function (root) {
  'use strict';
  const CN = '一二三四五六七八九十';
  const DATE = '(?:\\d{2,3}年)?\\d{1,2}月\\d{1,2}日|(?<![\\d/])(?:\\d{2,3}\\/)?\\d{1,2}\\/\\d{1,2}(?![\\d/])';
  const RE_DATE = new RegExp(DATE);
  const RE_CLOCK = /\d{1,2}[:：]\d{2}|\d{1,2}[時點]/;
  const DEADLINE = /報名|申請|截止|繳交|繳件|徵件|收件|受理|送件|填報|填寫|回覆|回傳|上傳|公告|錄取|薦送|期限/;
  const EVENT = /研習|工作坊|課程|講座|說明會|座談|研討|論壇|培訓|增能|會議|活動|營|競賽|比賽|參訪|觀摩|成果發表|場次|典禮|大會/;
  // 「(一)研習資訊如下：」這種只是標題，不是研習名稱
  const GENERIC = /資訊|如下|時間[、及與和]|說明|事項|內容|辦理方式|規劃|安排|^(?:研習|課程|活動|場次|日期|時間|地點)$/;
  const LABELS = [
    ['name', /^(?:課程|研習|活動|講座|會議|工作坊)?(?:名稱|主題)$/],
    ['code', /^(?:全國教師在職進修資訊網|全教網)?(?:課程|研習)?代碼$/],
    ['date', /^(?:研習|課程|活動|會議|辦理|上課|講座|開會)?(?:日期|時間|日期時間|日期及時間|日期與時間|日期[、\/]時間|時間日期|場次|梯次|場次時間|日期場次)$/],
    ['place', /^(?:研習|課程|活動|會議|辦理|上課|講座|開會)?(?:地點|場地)$/],
    ['speaker', /^(?:授課|主講)?(?:講師|講座|主講人|講者|教師)$/],
  ];
  const half = (s) => s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/：(?=\d{2}(?!\d))/g, (c, i, all) => (/\d/.test(all[i - 1] || '') ? ':' : c)).replace(/[～﹣－](?=\d)/g, (c) => (c === '～' ? '~' : '-'));

  function marker(t) {
    let m;
    if ((m = t.match(new RegExp('^[' + CN + ']+、')))) return [1, m[0].length];
    if ((m = t.match(new RegExp('^[（(][' + CN + ']+[)）]')))) return [2, m[0].length];
    if ((m = t.match(/^[0-9０-９]{1,2}(?:、|[.．](?![0-9０-９]))/))) return [3, m[0].length];
    if ((m = t.match(/^[（(][0-9０-９]{1,2}[)）]/))) return [4, m[0].length];
    return null;
  }

  // 說明文字 → 條列樹
  function outline(body) {
    const top = { level: 0, text: '', kids: [], parent: null };
    let cur = top;
    for (const raw of String(body || '').split('\n')) {
      let t = raw.replace(/[ \t　]+/g, '');
      if (!t) continue;
      const m = marker(t);
      if (!m) { cur.text += t; continue; } // 折行，或編號自己一行、文字在下一行
      let up = cur;
      while (up.level >= m[0]) up = up.parent;
      cur = { level: m[0], text: t.slice(m[1]), kids: [], parent: up };
      up.kids.push(cur);
    }
    return top;
  }

  function field(node) {
    const m = half(node.text).match(/^([^：:]{1,12})[：:](.*)$/);
    if (!m) return null;
    const hit = LABELS.find(([, re]) => re.test(m[1]));
    return { key: hit ? hit[0] : '', label: m[1], value: m[2].trim() };
  }
  const trimEnd = (s) => s.replace(/[，,。；;、\s]+$/, '');
  const tidyTime = (s) => trimEnd(half(s)).replace(/\(/g, '（').replace(/\)/g, '）');

  // 主旨 → 研習名稱
  function nameFromSubject(subject) {
    let s = String(subject || '').replace(/\s+/g, '').split(/[，。；]|(?:一|乙)案|事宜/)[0];
    s = s.replace(/^(?:(?:轉知|檢送|函轉|檢附|有關|關於|為|茲|惠請|敬請)+)/, '');
    const held = s.match(/(?:辦理|舉辦|召開|主辦)(?:之|的)?(?:\d{2,3}年度?)?[「『](.+?)[」』](?!\S*計畫)/);
    if (held && EVENT.test(held[1] + s)) return held[1];
    // 「115年度「…計畫」B3…工作坊」：前面的是計畫名稱，後面才是活動
    const after = s.replace(/^(?:\d{2,3}年度?)?[「『][^」』]*[」』]/, '');
    if (after !== s && after.length >= 6 && EVENT.test(after)) return after;
    const quoted = s.match(/[「『](.+?)[」』]/);
    if (quoted) return quoted[1];
    const m = s.match(/(?:辦理|舉辦|召開|主辦)(?:之|的)?(.+)$/);
    return m ? m[1] : s;
  }
  // 「課程主題：…」「「…」教師研習：」→ 名稱；標題性文字回傳空字串
  function nameFromNode(node) {
    const f = field(node);
    if (f && f.key === 'name' && f.value) return trimEnd(f.value);
    let t = trimEnd(node.text).replace(/[：:]$/, '');
    if (!t || t.length > 90 || /^依據|函辦理/.test(t)) return '';
    const q = t.match(/^[「『](.+)[」』](?:之|的)?(?:教師|增能|專業|實作|線上|課程|主題|研習|工作坊|講座|活動)*$/);
    if (q) return q[1];
    if (GENERIC.test(t) && !/[「『【]/.test(t)) return '';
    return t;
  }
  function nameFor(group, subject) {
    for (const k of group.kids) { const f = field(k); if (f && f.key === 'name' && f.value) return trimEnd(f.value); }
    for (let n = group; n && n.level > 0; n = n.parent) { const s = nameFromNode(n); if (s) return s; }
    return nameFromSubject(subject);
  }

  // 一組條列（同一個上層）→ 一場研習；找不到日期就回傳 null
  function fromGroup(group, subject) {
    const got = { times: [], place: '', speaker: '', code: '' };
    let day = '';
    let clock = '';
    for (const k of group.kids) {
      const f = field(k);
      if (!f || !f.key) continue;
      if (f.key !== 'date') { if (f.key !== 'name' && !got[f.key]) got[f.key] = trimEnd(f.key === 'code' ? (f.value.match(/[A-Za-z0-9]+/) || [''])[0] : f.value); continue; }
      const under = k.kids.map((x) => x.text).filter((x) => RE_DATE.test(half(x)));
      if (under.length) { got.times.push(...under.map(tidyTime)); continue; }
      const v = tidyTime(f.value);
      if (RE_DATE.test(v)) { if (RE_CLOCK.test(v)) got.times.push(v); else day = day || v; } else if (RE_CLOCK.test(v)) clock = clock || v;
    }
    if (day) got.times.unshift(day + clock);
    if (!got.times.length) return null;
    return { name: nameFor(group, subject), ...got, note: '' };
  }

  // 沒有條列欄位時看敘述句：「訂於 日期 辦理…」「原訂於 日期 辦理，調整至 日期 同時段」
  const SPAN = '(?:' + DATE + ')(?:[（(][^）)]{1,4}[）)])?(?:(?:上午|下午|中午|晚上|早上)?\\d{1,2}(?:[:：]\\d{2}|[時點](?:\\d{1,2}分|整|半)?)(?:起?(?:至|到|~|-|–|—)(?:上午|下午|中午|晚上)?\\d{1,2}(?:[:：]\\d{2}|[時點](?:\\d{1,2}分|整|半)?))?)?';
  function fromSentence(node, subject) {
    const t = half(node.text);
    if (/依據|字第/.test(t)) return null;
    const moved = t.match(new RegExp('(' + SPAN + ')[^。；]*?(?:調整|更改|改|延期?|變更|異動)(?:為|至|到|於)+(' + SPAN + ')(同時段|同時間)?'));
    if (moved) {
      const clock = (moved[1].match(/(?:上午|下午|中午|晚上|早上)?\d{1,2}(?:[:：]\d{2}|[時點]).*$/) || [''])[0];
      const time = moved[3] && !RE_CLOCK.test(moved[2]) ? moved[2] + clock : moved[2];
      return { name: nameFromSubject(subject), times: [tidyTime(time)], place: '', speaker: '', code: '', note: `原訂${tidyTime(moved[1])}` };
    }
    const m = t.match(new RegExp('(?:訂|定|擬|預定|預計|謹訂)於(' + SPAN + ')([^。；]*)'));
    if (!m || !/辦理|舉辦|召開|進行|舉行/.test(m[2]) || DEADLINE.test(m[2].split('，')[0])) return null;
    const place = (m[2].match(/(?:假|在|於)([^，。；]{2,30}?)(?=辦理|舉辦|召開|進行|舉行)/) || [])[1] || '';
    return { name: nameFromSubject(subject), times: [tidyTime(m[1])], place, speaker: '', code: '', note: '' };
  }

  function extract({ subject = '', body = '' }) {
    const top = outline(String(body).replace(/^\s*說\s*明\s*[：:]/, ''));
    const list = [];
    const inherit = (n, key) => { for (let g = n.parent; g; g = g.parent) for (const k of g.kids) { const f = field(k); if (f && f.key === key && f.value) return trimEnd(f.value); } return ''; };
    (function walk(n) {
      const c = fromGroup(n, subject);
      if (c) {
        for (const k of ['place', 'speaker']) if (!c[k]) c[k] = inherit(n, k);
        list.push(c);
      }
      n.kids.forEach(walk);
    })(top);
    if (!list.length) {
      (function walk(n) { const c = n.level || n.text ? fromSentence(n, subject) : null; if (c) list.push(c); n.kids.forEach(walk); })(top);
    }
    let deadline = '';
    if (!list.length) {
      const flat = half(String(body).replace(/\s+/g, ''));
      const m = flat.match(new RegExp('(?:報名|申請|收件|徵件|截止)[^。；]{0,14}?(' + SPAN + ')前?'));
      if (m) deadline = tidyTime(m[1]);
    }
    return { courses: list, deadline };
  }

  // 公文系統「本文」網頁（GDMS_Viewdi.aspx）→ 機關、主旨、說明、密等
  function readPage(doc) {
    const box = doc.body.cloneNode(true);
    box.querySelectorAll('script,style').forEach((n) => n.remove());
    box.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
    box.querySelectorAll('tr,p,div').forEach((n) => n.append('\n'));
    const t = box.textContent.replace(/[ \t　\u00a0]+/g, '').replace(/\r/g, '').replace(/\n{2,}/g, '\n').trim();
    const cut = (re) => { const i = t.search(re); return i < 0 ? '' : t.slice(i); };
    const end = /\n(?:正本|副本|抄本|出席者|列席者)[：:]/;
    const body = cut(/(?:^|\n)(?:說明|公告事項|依據)[：:]/).trim().split(end)[0];
    const subject = ((t.match(/主旨[：:]([\s\S]*?)(?=\n(?:說明|公告事項|依據|辦法|正本|副本)[：:]|$)/) || [])[1] || '').replace(/\n/g, '');
    const secret = ((t.match(/密等及解密條件或保密期限[：:]([^\n]*)/) || [])[1] || '').replace(/普通/, '');
    const agency = (t.split('\n')[0] || '').replace(/(?:書函|函|開會通知單|公告|令)$/, '');
    return { subject, body, secret, agency, ok: !!subject };
  }

  // ---------- 輸出 ----------
  const strip = (s) => s.replace(/^\s*\d+[.．、]\s*/, '');
  // 1 → 一、12 → 十二、23 → 二十三
  const nth = (i) => {
    const n = i + 1;
    return n <= 10 ? CN[n - 1] : n < 20 ? '十' + CN[n - 11] : CN[Math.floor(n / 10) - 1] + '十' + (n % 10 ? CN[n % 10 - 1] : '');
  };
  // 簽辦：一場一行，放在「說明」的第一項
  function lines(courses, opt = {}) {
    return courses.map((c, i) => {
      const extra = [opt.speaker !== false && c.speaker ? `講師${c.speaker}` : '', opt.code !== false && c.code ? `課程代碼${c.code}` : '', c.note].filter(Boolean).join('，');
      return `（${nth(i)}）${c.name}：${c.times.join('、')}${opt.place !== false && c.place ? `，${c.place}` : ''}${extra ? `（${extra}）` : ''}。`;
    });
  }
  function signText(courses, tail, opt) {
    const head = courses.length ? [`1.研習場次共${courses.reduce((n, c) => n + c.times.length, 0)}場，資訊如下：`, ...lines(courses, opt)].join('\n') : '';
    const rest = String(tail || '').trim();
    if (!head) return rest;
    if (!rest) return head;
    // 範本自己有編號就接著編；沒有編號就當成第 2 項
    let n = 1;
    const numbered = /^\s*\d+[.．、]/m.test(rest);
    const more = numbered ? rest.split('\n').map((l) => (/^\s*\d+[.．、]/.test(l) ? `${++n}.${strip(l)}` : l)).join('\n') : `2.${rest}`;
    return `${head}\n${more}`;
  }
  // 公告：一場一段，方便直接貼到校務系統
  function newsText(courses, opt = {}) {
    return courses.map((c, i) => [
      `${nth(i)}、${c.name}`,
      ...(c.times.length > 1 ? ['日期時間：', ...c.times.map((t, k) => `${k + 1}. ${t}`)] : [`日期時間：${c.times[0]}`]),
      opt.place !== false && c.place ? `地點：${c.place}` : '',
      opt.speaker !== false && c.speaker ? `講師：${c.speaker}` : '',
      opt.code !== false && c.code ? `課程代碼：${c.code}` : '',
      c.agency ? `來文機關：${c.agency}` : '',
      c.note ? `備註：${c.note}` : '',
    ].filter(Boolean).join('\n')).join('\n\n');
  }

  // 帶到校務系統的標題與內容：一場一段，不含便簽的擬辦
  const escHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const newsHtml = (courses, opt) => newsText(courses, opt).split('\n\n').map((block) => {
    const [name, ...rest] = block.split('\n').map(escHtml);
    return `<p><strong>${name}</strong>${rest.map((l) => '<br>' + l).join('')}</p>`;
  }).join('');
  const newsTitle = (courses) => (courses.length === 1 ? courses[0].name : `研習活動訊息彙整（共${courses.length}項）`);

  root.GW_COURSES = { extract, outline, readPage, nameFromSubject, signText, newsText, newsHtml, newsTitle, lines };
})(typeof globalThis !== 'undefined' ? globalThis : this);
