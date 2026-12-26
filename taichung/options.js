// 臺中版設定頁：只放這一版用得到的設定，存進原版共用的 gwConfig
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const MAX_GROUPS = 10;
  const FORMATS = ['docno_title', 'date_title', 'date_subject', 'date_docno_title'];
  let cfg = {};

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
    for (const k of ['save', 'email']) {
      const v = cfg.uiButtons && cfg.uiButtons[k];
      $('btn-show-' + k).checked = typeof v === 'boolean' ? v : ui[k] !== false;
    }
    $('groups').replaceChildren();
    for (const g of cfg.emailGroups || []) addGroup(g);
  }

  async function save() {
    const rows = [...$('groups').children].map((r) => {
      const [name, to] = r.querySelectorAll('input');
      return { name: name.value.trim(), to: to.value.trim() };
    });
    if (rows.some((g) => !g.name !== !g.to)) { $('msg').textContent = '群組名稱和信箱都要填，才能儲存'; return; }
    cfg = {
      ...cfg,
      saveFolderFormat: $('save-folder-format').value,
      includeDocNoInMain: $('include-docno-main').checked,
      appendFileType: $('append-file-type').checked,
      uiButtons: { ...cfg.uiButtons, save: $('btn-show-save').checked, email: $('btn-show-email').checked },
      emailGroups: globalThis.GW_NORM_EMAIL_GROUPS(rows),
    };
    try {
      await chrome.storage.local.set({ gwConfig: cfg });
      $('msg').textContent = '已儲存，公文清單會立即套用';
    } catch (e) {
      $('msg').textContent = '儲存失敗：' + (e && e.message ? e.message : e);
    }
  }

  $('ver').textContent = 'v' + chrome.runtime.getManifest().version;
  $('add-group').addEventListener('click', () => addGroup());
  $('save').addEventListener('click', save);
  $('open-odis').addEventListener('click', () => chrome.tabs.create({ url: globalThis.GW_EDITION.odisUrl }));
  chrome.storage.local.get('gwConfig').then((r) => { cfg = (r && r.gwConfig) || {}; render(); });
})();
