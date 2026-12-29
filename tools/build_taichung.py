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
OWN = ['manifest.json', 'edition.js', 'courses.js', 'ai.js', 'compose.js', 'news.js', 'news-main.js', 'options.html', 'options.js']  # 臺中自己的檔案，整份取代
DIRS = ['icons', 'vendor']
ODIS = 'https://odisedu.taichung.gov.tw/'
EDMS = 'https://edmsedu.taichung.gov.tw/'  # 公文製作視窗
NEWS = 'https://school.tc.edu.tw/open-news/open-news-news/'  # 校務系統「訊息管理」
# AI 擬稿：選填的權限，使用者在設定頁開啟時瀏覽器才會問；沒開啟的人不受影響
AI = ['https://generativelanguage.googleapis.com/*', 'https://api.anthropic.com/*', 'https://api.openai.com/*']

# 檔案 → [(原文, 換成, 應出現次數)]
PATCHES = {
    'background.js': [
        ("try { importScripts('parser.js'); }", "try { importScripts('ai.js'); } catch (e) { /* 沒載入就沒有 AI 擬稿 */ }\ntry { importScripts('parser.js'); }", 1),
        ("const ODIS_URL = 'https://odis.tycg.gov.tw/';", f"const ODIS_URL = '{ODIS}';", 1),
        # 「📝 擬稿」帶多份公文的附件去公告時不另外存檔，不同公文的檔案不會混進同一個資料夾
        ("(action === 'post' && cfg.saveCopy !== false)", "(action === 'post' && !meta.news && cfg.saveCopy !== false)", 1),
        # 送公告：全市學校都用校務系統同一個網址，不需要設定校網網址與處室
        ("    await forgetWrongOffice(cfg, cfg.gwConfig && cfg.gwConfig.office);\n    targetUrl = resolveCreateUrl(cfg, DEFAULT_CREATE_URL);\n", '    targetUrl = EDITION.newsUrl;\n', 1),
        ("    targetUrl = await ensureFullNewsCreateUrl(targetUrl, cfg.gwConfig && cfg.gwConfig.office);\n", '', 1),
        (r'edms\.tycg\.gov\.tw', r'edmsedu\.taichung\.gov\.tw', 3),
    ],
    # 簽辦只填便簽、歸檔只開到「線上簽核傳送」：頁面世界這一層也擋掉自動傳送與代按「確定」
    'edms-main.js': [
        ('edms.tycg.gov.tw/DocEditorHome', 'edmsedu.taichung.gov.tw/DocEditorHome', 1),
        ('const job = ev.data.job || {};', 'const job = { ...ev.data.job, autoSend: false, sendOnly: false };', 1),
        # 會辦意見：這份便簽已經有檔號（或沒有檔號欄位）就不動檔號和決行層級；已經有內容就停手，不換掉
        ("        if (!job.fileClass && !job.review) throw needFix(",
         "        const keepNo = !!job.review && (!!keepYear() || !sideBtn(/^檔\\s*號$/));\n        if (!job.fileClass && !job.review) throw needFix(", 1),
        ("        if (job.fileClass) { await setFileNo(job.fileClass, job.caseNo || '01'); steps.push('檔號'); }\n",
         "        if (keepNo) steps.push('檔號未更動');\n        else if (job.fileClass) { await setFileNo(job.fileClass, job.caseNo || '01'); steps.push('檔號'); }\n", 1),
        ("        await setLevel(job.level || '第二層決行'); steps.push('決行層級');\n",
         "        if (keepNo) steps.push('決行層級未更動');\n        else { await setLevel(job.level || '第二層決行'); steps.push('決行層級'); }\n", 1),
        ("    const yes = window.confirm('這份公文的便簽已經寫了內容：",
         "    if (job.review) throw Object.assign(new Error('這份便簽已經有內容，會辦意見沒有填入，原本的內容沒有改動。請自己加上意見'), { gwCancelled: true });\n    const yes = window.confirm('這份公文的便簽已經寫了內容：", 1),
        ('（請確認這份是否為主辦公文，受會／決行／唯讀公文沒有新增便簽按鈕）', '（決行、已送出或唯讀的公文沒有這個按鈕）', 1),
        ('（請改點左下角藍色「🗄 一鍵歸檔」）', '（請改點左下角藍色「🗄 歸檔」）', 1),
        # 歸檔：核對後停在「確定」，由承辦人自己按；不需要 debugger 權限，也不看 PIN 有沒有填
        ("    if (!d.getElementById('rtbcPIN_CODE').value) throw new Error('憑證 PIN 碼沒有記住，請在視窗裡自己輸入後按確定');\n", '', 1),
        ('      const auto = await trustedClickOk(f);\n', "      const auto = { ok: false, error: '' }; // 臺中版不代按「確定」\n", 1),
        ('`已核對：${what}、PIN 已記住。自動按確定沒成功（${auto.error}），請按紅框的「確定」完成簽章送出。`',
         '`已核對：${what}。還沒有送出：要歸檔請自己按紅框的「確定」（PIN 碼自己輸入），不要就按「離開」。`', 1),
    ],
    'edms.js': [
        ('edms.tycg.gov.tw/DocEditorHome', 'edmsedu.taichung.gov.tw/DocEditorHome', 1),
        ('          <label class="note"><input type="checkbox" class="auto"> <span class="auto-label">填好後自動傳送（陳核／會辦／核稿，系統會先儲存）</span></label>\n',
         '          <p class="note">只填便簽，不會儲存或傳送。檢查後請自己按「儲存」「傳送」。</p>\n', 1),
        ("const autoSend = $('.auto').checked;", 'const autoSend = false;', 1),
        ('    if (running) return;\n    running = true;\n',
         '    if (running) return;\n    running = true;\n    job = { ...job, autoSend: false, sendOnly: false };\n', 1),
        # 會辦沒有動到的欄位，訊息要說清楚
        ('檔號未填|檔號未更動)$/', '檔號未填|(?:檔號|決行層級)未更動)$/', 1),
        ("'檔號沒有更動，請檢查後'", "`${ev.data.steps.includes('決行層級未更動') ? '檔號和決行層級' : '檔號'}沒有更動，請檢查後`", 1),
        # 臺中版不會存檔，設定頁沒有「一鍵改案次號」的紅框；案次號提醒在簽辦選單和面板上
        ('，若只是案次號位數不同（01 與 1），直接點紅框裡的「✨ 一鍵把案次號改為 … 並儲存」就修好了；或照貴校', '，照貴校', 1),
        ('確認這份在「主辦公文」分頁（受會／決行公文不走簽辦）', '確認這份在「主辦公文」「受會公文」或「會核公文」分頁（決行公文不走簽辦）', 1),
        # 歸檔：只開到「線上簽核傳送」並核對，「確定」由承辦人自己按；送出後也不自動關視窗，避免簽章中途被關掉
        ("    clickAllowed = true;\n    window.postMessage({ type: 'GW_ARCHIVE', docNo }", "    window.postMessage({ type: 'GW_ARCHIVE', docNo }", 1),
        ("if (ev.data.ok) { bumpStat('archive'); closeEditorSoon('archive'); }", "if (ev.data.ok) bumpStat('archive');", 1),
        # 等承辦人按「確定」時，訊息移到右下角，不擋住傳送視窗
        ('      .toast.err {', '      .toast.low { left: auto; right: 18px; top: auto; bottom: 18px; transform: none; width: min(380px, calc(100vw - 32px)); }\n      .toast.err {', 1),
        ("if (ev.data.type === 'GW_ARCHIVE_ASK') say(ev.data.msg, false, 0);", "if (ev.data.type === 'GW_ARCHIVE_ASK') { say(ev.data.msg, false, 0); toast.classList.add('low'); }", 1),
        ('say(`歸檔中${docNo', 'say(`準備歸檔${docNo', 1),
        ("archiveText.textContent = '歸檔中…';", "archiveText.textContent = '等您按「確定」…';", 1),
        ("archiveText.textContent = '一鍵歸檔';", "archiveText.textContent = '歸檔';", 1),
        ('<span class="fab-text">一鍵歸檔</span>', '<span class="fab-text">歸檔</span>', 1),
        ('aria-label="一鍵歸檔功能引導"', 'aria-label="歸檔功能引導"', 1),
        ('🗄 決行公文可直接一鍵歸檔', '🗄 決行公文可以從這裡歸檔', 1),
        ('點下方按鈕就能自動「傳送歸檔 → 檔管人員」。', '點下方按鈕會打開「傳送歸檔」並核對對象，最後的「確定」由您自己按。', 1),
        ('立即一鍵歸檔 →', '開始歸檔 →', 1),
        ('title="存查歸檔：自動執行「傳送歸檔 → 檔管人員」並完成確定"', 'title="存查歸檔：打開「傳送歸檔」並核對對象，「確定」由您自己按"', 1),
        ('✓ 已送出存查歸檔（檔管人員）。公文系統清單重新整理後，這份會從決行公文消失。', '✓ 傳送歸檔視窗已關閉。請回決行公文清單確認這份已經不在，再關掉這個視窗。', 1),
        # 臺中版的問題不要送到原作者的許願頁
        ("  const WISH_ACTION = { label: '💬 回報／許願', onClick: () => window.open('https://cagoooo.github.io/Akai/wish/', '_blank', 'noopener,noreferrer') };\n", '', 1),
        ('      WISH_ACTION,\n', '', 1),
        (', WISH_ACTION]', ']', 1),
        ('a@school.tyc.edu.tw, b@school.tyc.edu.tw', 'a@school.tc.edu.tw, b@school.tc.edu.tw', 1),
    ],
    'sign-templates.js': [
        # 「首次試跑保護」是給自動傳送用的，臺中版本來就不自動傳送，不顯示
        ('    const s = st || {};\n    if (typeof s.signAutoSend', '    if (!root.GW_EDITION.autoSend) return false;\n    const s = st || {};\n    if (typeof s.signAutoSend', 1),
    ],
    'odis.js': [
        ('（odis.tycg.gov.tw）', '（odisedu.taichung.gov.tw）', 1),
        # 臺中的主辦清單第 2 格是「公文性質」，不是機關；改看「來文機關」欄，沒有這欄的分頁照原版往下找
        ("    const agencyText = popCells[1] ? cleanCellText(popCells[1]) : '';\n",
         "    const srcCol = colIndex(tr, /^來文機關$/);\n    const agencyText = srcCol >= 0 && tr.cells[srcCol] ? cleanCellText(tr.cells[srcCol]) : '';\n", 1),
        # 臺中的受會、會核清單在自己的框架裡，那一頁沒有分頁標籤，改看網址
        ('const isReviewTab = (doc) => isActiveTab(doc, /^受會/) || isActiveTab(doc, /^會核/);', 'const isReviewTab = () => /USER_LIST_WORK_(Support|Flow)\\.aspx/i.test(location.pathname);', 1),
        # 歸檔：送下一關的確認窗與最後的「確定」都由承辦人自己按；不提供批次歸檔
        ('    if (ok) ok.click();\n', "    if (ok) { ok.style.outline = '4px solid #c0392b'; ok.focus(); }\n", 1),
        ('    if (!cands.length || (globalThis.GW_UI_BUTTONS', '    if (!GW_EDITION.batchArchive || !cands.length || (globalThis.GW_UI_BUTTONS', 1),
        ('存查歸檔：自動走「傳送至下一關 → 傳送歸檔 → 檔管人員」並用已記住的憑證 PIN 確定', '存查歸檔：打開「傳送歸檔」並核對傳送對象是檔管人員，「確定」由您自己按', 1),
        ('`🗄 ${docNo} 存查歸檔中…（公文製作視窗會自動處理；若「確定」出現紅框請自己按）`', '`🗄 ${docNo} 準備歸檔：請按紅框的「確定」。公文製作沒有自動打開「傳送歸檔」時，按左下角「🗄 歸檔」`', 1),
        ('      send.click(); // 跟手動按「傳送至下一關」一樣\n', "      send.click(); // 跟手動按「傳送至下一關」一樣\n      setTimeout(() => { b.disabled = false; b.textContent = '🗄 歸檔'; }, 5000); // 中途離開也能再按一次\n", 1),
        ('<span class="gw-og-chip">📤 送校網（免下載發公告）</span>', '<span class="gw-og-chip">📤 送公告（填好校務系統公告）</span>', 1),
        ("post.textContent = '📤 送校網';", "post.textContent = '📤 送公告';", 1),
        ('取得本文與附件，打開校網新增公告並自動帶入', '讀取本文與附件，打開校務系統「新增訊息」並填好；上傳附件和儲存由您自己按', 1),
        ("'開啟校網…'", "'開啟校務系統…'", 1),
        ("`✓ 已送出 ${files.length} 個檔案${res.saved ? '，並存檔' : ''}`", "`✓ 已帶到校務系統（還沒有發布）${res.saved ? '，並存檔' : ''}`", 1),
        ('・送校網 ${post}・', '・送公告 ${post}・', 1),
        # 「📝 擬稿」：研習場次與 AI 擬稿都在 compose.js
        ("      if (commitList) addArchiveButton(doc, wrap, tr);\n",
         "      if (commitList) addArchiveButton(doc, wrap, tr);\n      if (mainTab || reviewTab) globalThis.GW_COMPOSE.addButton({ doc, wrap, tr, isReview: reviewTab, help: { rowMeta, trapFocus, fetchEattDoc, parseEattDoc, downloadFiles, sendToBackground, isCtxInvalid, showReloadCard, pencil: SEL_EDMS_OPEN } });\n", 1),
        # 簽辦選單拿掉「自動傳送」勾選；沒有這個勾選框，交給公文製作視窗的一定是不傳送
        ("      <label class=\"gw-sm-auto\"><input type=\"checkbox\" name=\"gw-auto\" ${isReview ? '' : 'checked'}> 填好後自動傳送（陳核／會辦／核稿${globalThis.GW_ALLOW_DECISION_SEND ? '／決行' : ''}）</label>\n",
         '      <p class="gw-sm-auto">只填便簽，不會自動傳送</p>\n', 1),
        ("await chrome.storage.local.set({ ...(shouldSaveAuto ? { signAutoSend: autoSend } : {}), pendingSign:", 'await chrome.storage.local.set({ pendingSign:', 1),
        ('        <span class="gw-og-chip">✍ 簽辦（一鍵填便簽）</span>\n        <span class="gw-og-chip">🗄 歸檔（決行存查一鍵送出）</span>\n',
         '        <span class="gw-og-chip">✍ 簽辦（填便簽，不自動傳送）</span>\n        <span class="gw-og-chip">✉ 轉寄（Email 草稿、日曆、無障礙 HTML）</span>\n', 1),
        ("hidden ? '📤 顯示送校網' : '🙈 隱藏'", "hidden ? '📥 顯示按鈕' : '🙈 隱藏'", 1),
        ('「送校網／存檔」', '「送公告／存檔／轉寄／簽辦／歸檔」', 2),
        ('近期亮點：決行「🗄 批次歸檔」支援一鍵展開最大筆數與續批提示（並修正憑證簽章中提前關窗）、存檔資料夾自選日期在前、窄螢幕「▤ 精簡模式」、純本機「✉ 轉寄 Email」。',
         '臺中版目前提供送公告（填好校務系統公告，不自動儲存）、存檔、簽辦與會辦意見（填便簽，不自動傳送）、歸檔（「確定」自己按）、轉寄、日曆、無障礙 HTML 與限辦提醒。', 1),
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
    if m.get('optional_host_permissions') != AI or 'optional_permissions' in m:
        raise BuildError('選填權限只能是三家 AI 服務，請確認後再更新這個檢查')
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
