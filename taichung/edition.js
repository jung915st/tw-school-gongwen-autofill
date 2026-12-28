/*
 * 版本設定（臺中市學校版）。
 * 開放：存檔、轉寄、日曆、複製無障礙 HTML、限辦提醒、複製清單、簽辦、會辦意見、歸檔、送公告。
 * 簽辦與會辦意見只填便簽，儲存與傳送一律由承辦人自己按。
 * 歸檔只打開「傳送歸檔」並核對對象，「確定」與 PIN 碼由承辦人自己處理；不提供批次歸檔。
 * 送公告：填好校務系統「新增訊息」表單，上傳附件與儲存由承辦人自己按。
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
    batchArchive: false,
    autoSend: false,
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
      uiButtons: { post: true, save: true, email: true, sign: true, archive: true },
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
