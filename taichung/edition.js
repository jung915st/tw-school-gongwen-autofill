/*
 * 版本設定（臺中市學校版）。
 * 開放：存檔、轉寄、日曆、複製無障礙 HTML、限辦提醒、複製清單，以及主辦公文的「簽辦」。
 * 簽辦只把檔號、決行層級、擬辦內容填進便簽，儲存與傳送一律由承辦人自己按。
 * 送公告：填好校務系統「新增訊息」表單，上傳附件與儲存由承辦人自己按。
 * 受會意見、歸檔還沒在臺中實測。
 */
(function (root) {
  'use strict';
  const TEMPLATES = [
    { label: '擬存參', text: '擬存參', level: '第二層決行' },
    { label: '網路公告周知', text: '網路公告周知', level: '第二層決行' },
    { label: '依說明辦理', text: '依說明辦理', level: '第二層決行' },
  ];
  root.GW_EDITION = {
    id: 'taichung',
    label: '臺中市學校版',
    odisUrl: 'https://odisedu.taichung.gov.tw/',
    // 還沒在臺中實測的功能：不顯示按鈕，設定頁也不能打開
    lockedButtons: ['review', 'archive'],
    newsUrl: 'https://school.tc.edu.tw/open-news/open-news-news/index', // 校務系統「訊息管理」，全市學校同一個網址
    convertHost: 'tw.edu.tc.gw_convert',
    defaultCreateUrl: '',
    openOptionsOnInstall: false,
    suggested: TEMPLATES,
    defaults: {
      configured: false,
      office: '',
      title: '',
      createUrl: '',
      classes: [],
      templates: TEMPLATES,
      uiButtons: { post: true, save: true, email: true, sign: true, archive: false },
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
