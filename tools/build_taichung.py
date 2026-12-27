"""產生臺中市版外掛：extension/（桃園原版，不改）＋ taichung/（臺中的設定）→ dist/taichung/

用法：
  python tools/build_taichung.py          # 產生 dist/taichung/
  python tools/build_taichung.py --zip    # 另外打包 dist/gongwen-taichung-v版本.zip

原版檔案保持不動，之後合併阿凱老師的更新才不會衝突。
臺中要改的字句都列在 PATCHES，並檢查出現次數；原版改寫後對不上就中止，不會默默做出半套的外掛。
"""
import argparse
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'extension'
TC = ROOT / 'taichung'
OUT = ROOT / 'dist' / 'taichung'
FILES = ['background.js', 'diag.js', 'edms-main.js', 'edms.js', 'odis.js', 'parser.js', 'sign-templates.js']
OWN = ['manifest.json', 'edition.js', 'news.js', 'news-main.js', 'options.html', 'options.js']  # 臺中自己的檔案，整份取代
DIRS = ['icons', 'vendor']
ODIS = 'https://odisedu.taichung.gov.tw/'
EDMS = 'https://edmsedu.taichung.gov.tw/'  # 公文製作視窗
NEWS = 'https://school.tc.edu.tw/open-news/open-news-news/'  # 校務系統「訊息管理」

# 檔案 → [(原文, 換成, 應出現次數)]
PATCHES = {
    'background.js': [
        ("const ODIS_URL = 'https://odis.tycg.gov.tw/';", f"const ODIS_URL = '{ODIS}';", 1),
        # 送公告：全市學校都用校務系統同一個網址，不需要設定校網網址與處室
        ("    await forgetWrongOffice(cfg, cfg.gwConfig && cfg.gwConfig.office);\n    targetUrl = resolveCreateUrl(cfg, DEFAULT_CREATE_URL);\n", '    targetUrl = EDITION.newsUrl;\n', 1),
        ("    targetUrl = await ensureFullNewsCreateUrl(targetUrl, cfg.gwConfig && cfg.gwConfig.office);\n", '', 1),
        (r'edms\.tycg\.gov\.tw', r'edmsedu\.taichung\.gov\.tw', 3),
    ],
    # 簽辦只填便簽：頁面世界這一層也擋掉傳送與歸檔，就算收到要求也不會執行
    'edms-main.js': [
        ('edms.tycg.gov.tw/DocEditorHome', 'edmsedu.taichung.gov.tw/DocEditorHome', 1),
        ('const job = ev.data.job || {};', 'const job = { ...ev.data.job, autoSend: false, sendOnly: false };', 1),
        ('      await archive();\n', "      throw new Error('臺中版還沒有開放歸檔');\n", 1),
    ],
    'edms.js': [
        ('edms.tycg.gov.tw/DocEditorHome', 'edmsedu.taichung.gov.tw/DocEditorHome', 1),
        ('          <label class="note"><input type="checkbox" class="auto"> <span class="auto-label">填好後自動傳送（陳核／會辦／核稿，系統會先儲存）</span></label>\n',
         '          <p class="note">只填便簽，不會儲存或傳送。檢查後請自己按「儲存」「傳送」。</p>\n', 1),
        ("const autoSend = $('.auto').checked;", 'const autoSend = false;', 1),
        ('    if (running) return;\n    running = true;\n',
         '    if (running) return;\n    running = true;\n    job = { ...job, autoSend: false, sendOnly: false };\n', 1),
        # 決行公文的一鍵歸檔不顯示、也不執行
        ('modeArchive.hidden = !isArchiveMode;', 'modeArchive.hidden = true;', 1),
        ('    if (archiving) return;\n    cancelCloseEditor();\n',
         "    if (globalThis.GW_EDITION.lockedButtons.includes('archive')) return;\n    if (archiving) return;\n    cancelCloseEditor();\n", 1),
        # 臺中版的問題不要送到原作者的許願頁
        ("  const WISH_ACTION = { label: '💬 回報／許願', onClick: () => window.open('https://cagoooo.github.io/Akai/wish/', '_blank', 'noopener,noreferrer') };\n", '', 1),
        ('      WISH_ACTION,\n', '', 1),
        (', WISH_ACTION]', ']', 1),
        ('a@school.tyc.edu.tw, b@school.tyc.edu.tw', 'a@school.tc.edu.tw, b@school.tc.edu.tw', 1),
    ],
    'sign-templates.js': [
        # 還沒實測的按鈕鎖住：舊設定或匯入的設定檔也打不開
        ("        if (typeof u[k] === 'boolean') out[k] = u[k];\n      }\n    }\n    return out;",
         "        if (typeof u[k] === 'boolean') out[k] = u[k];\n      }\n    }\n    for (const k of E.lockedButtons || []) out[k] = false;\n    return out;", 1),
    ],
    'odis.js': [
        ('（odis.tycg.gov.tw）', '（odisedu.taichung.gov.tw）', 1),
        # 臺中的主辦清單第 2 格是「公文性質」，不是機關；改看「來文機關」欄，沒有這欄的分頁照原版往下找
        ("    const agencyText = popCells[1] ? cleanCellText(popCells[1]) : '';\n",
         "    const srcCol = colIndex(tr, /^來文機關$/);\n    const agencyText = srcCol >= 0 && tr.cells[srcCol] ? cleanCellText(tr.cells[srcCol]) : '';\n", 1),
        ("      if (mainTab) addSignButton(doc, wrap, tr, false);\n      if (reviewTab) addSignButton(doc, wrap, tr, true);\n      if (commitList) addArchiveButton(doc, wrap, tr);\n",
         "      const locked = (globalThis.GW_EDITION && GW_EDITION.lockedButtons) || [];\n"
         "      if (mainTab && !locked.includes('sign')) addSignButton(doc, wrap, tr, false);\n"
         "      if (reviewTab && !locked.includes('review')) addSignButton(doc, wrap, tr, true);\n"
         "      if (commitList && !locked.includes('archive')) addArchiveButton(doc, wrap, tr);\n", 1),
        ('<span class="gw-og-chip">📤 送校網（免下載發公告）</span>', '<span class="gw-og-chip">📤 送公告（填好校務系統公告）</span>', 1),
        ("post.textContent = '📤 送校網';", "post.textContent = '📤 送公告';", 1),
        ('取得本文與附件，打開校網新增公告並自動帶入', '讀取本文與附件，打開校務系統「新增訊息」並填好；上傳附件和儲存由您自己按', 1),
        ("'開啟校網…'", "'開啟校務系統…'", 1),
        ("`✓ 已送出 ${files.length} 個檔案${res.saved ? '，並存檔' : ''}`", "`✓ 已帶到校務系統（還沒有發布）${res.saved ? '，並存檔' : ''}`", 1),
        ('・送校網 ${post}・', '・送公告 ${post}・', 1),
        # 簽辦選單拿掉「自動傳送」勾選；沒有這個勾選框，交給公文製作視窗的一定是不傳送
        ("      <label class=\"gw-sm-auto\"><input type=\"checkbox\" name=\"gw-auto\" ${isReview ? '' : 'checked'}> 填好後自動傳送（陳核／會辦／核稿${globalThis.GW_ALLOW_DECISION_SEND ? '／決行' : ''}）</label>\n",
         '      <p class="gw-sm-auto">只填便簽，不會自動傳送</p>\n', 1),
        ("await chrome.storage.local.set({ ...(isReview ? {} : { signAutoSend: autoSend }), pendingSign:", 'await chrome.storage.local.set({ pendingSign:', 1),
        ('        <span class="gw-og-chip">✍ 簽辦（一鍵填便簽）</span>\n        <span class="gw-og-chip">🗄 歸檔（決行存查一鍵送出）</span>\n',
         '        <span class="gw-og-chip">✍ 簽辦（填便簽，不自動傳送）</span>\n        <span class="gw-og-chip">✉ 轉寄（Email 草稿、日曆、無障礙 HTML）</span>\n', 1),
        ("hidden ? '📤 顯示送校網' : '🙈 隱藏'", "hidden ? '📥 顯示按鈕' : '🙈 隱藏'", 1),
        ('「送校網／存檔」', '「送公告／存檔／轉寄／簽辦」', 2),
        ('近期亮點：決行「🗄 批次歸檔」支援一鍵展開最大筆數與續批提示（並修正憑證簽章中提前關窗）、存檔資料夾自選日期在前、窄螢幕「▤ 精簡模式」、純本機「✉ 轉寄 Email」。',
         '臺中版目前提供送公告（填好校務系統公告，不自動儲存）、存檔、簽辦（填便簽，不自動傳送）、轉寄、日曆、無障礙 HTML 與限辦提醒。', 1),
        ('<a class="gw-og-btn" href="https://cagoooo.github.io/Akai/wish/" target="_blank" rel="noopener noreferrer" style="text-decoration:none">💬 回饋／許願</a>\n        ', '', 1),
        ('a@school.tyc.edu.tw, b@school.tyc.edu.tw', 'a@school.tc.edu.tw, b@school.tc.edu.tw', 1),
    ],
}


class BuildError(Exception):
    pass


def patch(name: str, text: str) -> str:
    for old, new, count in PATCHES.get(name, []):
        found = text.count(old)
        if found != count:
            raise BuildError(f'{name}：預期 {count} 處、實際 {found} 處 → {old[:60]!r}\n原版可能改寫過，請更新 PATCHES')
        text = text.replace(old, new)
    return text


def check(out: Path):
    """確認沒有缺檔，也沒有留下其他縣市的公文系統網域或多餘權限。"""
    m = json.loads((out / 'manifest.json').read_text(encoding='utf-8'))
    need = [m['background']['service_worker'], m['options_ui']['page']]
    for cs in m['content_scripts']:
        need += cs['js']
    for args in re.findall(r'importScripts\(([^)]*)\)', (out / 'background.js').read_text(encoding='utf-8')):
        need += re.findall(r"'([^']+)'", args)
    need += re.findall(r'<script src="([^"]+)"', (out / 'options.html').read_text(encoding='utf-8'))
    missing = sorted({f for f in need if not (out / f).exists()})
    if missing:
        raise BuildError('缺檔：' + '、'.join(missing))
    if m['permissions'] != ['storage', 'downloads'] or m['host_permissions'] != [ODIS + '*']:
        raise BuildError('權限和預期不同，請確認後再更新這個檢查')
    sites = {u for cs in m['content_scripts'] for u in cs['matches']}
    if any(not u.startswith((ODIS, EDMS, NEWS)) for u in sites):
        raise BuildError('content_scripts 有臺中公文系統與校務系統公告以外的網站')
    for f in ('manifest.json', 'edition.js', 'background.js', 'edms.js', 'edms-main.js', 'odis.js', 'options.js', 'options.html'):
        t = (out / f).read_text(encoding='utf-8')
        if re.search(r"(?:odis|edms)\\?\.tycg\\?\.gov", t):
            raise BuildError(f'{f} 還有桃園公文系統網址')
    return m['version']


def build(out: Path = OUT) -> str:
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    for name in FILES:
        text = (SRC / name).read_bytes().decode('utf-8').replace('\r\n', '\n')
        (out / name).write_bytes(patch(name, text).encode('utf-8'))
    for d in DIRS:
        shutil.copytree(SRC / d, out / d)
    for name in OWN:
        shutil.copy(TC / name, out / name)
    shutil.copy(ROOT / 'LICENSE', out / 'LICENSE')
    return check(out)


def main():
    ap = argparse.ArgumentParser(description='產生臺中市版外掛')
    ap.add_argument('--zip', action='store_true')
    a = ap.parse_args()
    try:
        ver = build()
    except BuildError as e:
        print(f'✗ {e}')
        sys.exit(1)
    print(f'✓ 臺中版 v{ver} → {OUT.relative_to(ROOT).as_posix()}')
    if a.zip:
        z = OUT.parent / f'gongwen-taichung-v{ver}.zip'
        with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as f:
            for p in sorted(OUT.rglob('*')):
                if p.is_file():
                    f.write(p, Path('gongwen-taichung') / p.relative_to(OUT))
        print(f'✓ {z.relative_to(ROOT).as_posix()}')


if __name__ == '__main__':
    main()
