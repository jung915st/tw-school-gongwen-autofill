/*
 * 版本設定（臺中市學校版）。
 * 第一階段只開放「讀取」類功能：存檔、轉寄、日曆、複製無障礙 HTML、限辦提醒、複製清單。
 * 簽辦、歸檔要等公文製作視窗在臺中實測過才開放；送校網要等對接臺中的校網表單。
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
    lockedButtons: ['post', 'sign', 'archive'],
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
      uiButtons: { post: false, save: true, email: true, sign: false, archive: false },
    },
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
