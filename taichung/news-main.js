// 校務系統「新增訊息」（頁面世界）：TinyMCE 編輯器只能在這裡操作。只寫入內容，不按任何按鈕。
(function () {
  'use strict';
  const reply = (data) => window.postMessage({ type: 'GW_NEWS_CONTENT_DONE', ...data }, location.origin);
  async function readyEditor() {
    for (let i = 0; i < 75; i++) {
      const e = window.tinymce && window.tinymce.get('contentData');
      if (e && e.initialized) return e;
      await new Promise((r) => setTimeout(r, 200));
    }
    return null;
  }
  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || !ev.data || ev.data.type !== 'GW_NEWS_CONTENT') return;
    const e = await readyEditor();
    if (!e) return reply({ ok: false, error: '內容編輯器沒有開出來' });
    if (!ev.data.force && e.getContent({ format: 'text' }).trim()) return reply({ ok: false, notEmpty: true });
    e.setContent(String(ev.data.html || ''));
    e.save(); // 同步回表單欄位，不會送出
    reply({ ok: true });
  });
})();
