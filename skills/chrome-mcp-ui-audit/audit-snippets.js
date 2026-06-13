// Chrome DevTools MCP `evaluate_script` 用スニペット集
// 使い方: 各関数本体を mcp__chrome-devtools__evaluate_script の `function` パラメータにコピペする。
//   呼び出し例: { "function": "() => { ...本体... }" }
// すべて副作用なし（読み取り専用）。

// ───────────────────────────────────────────────
// WCAG コントラスト比サンプリング
//   透明背景(rgba(0,0,0,0))は親要素を辿って実背景を取得する点が肝。
//   本文系で 4.5:1 未満は Low〜Medium で報告。
// ───────────────────────────────────────────────
const contrastSampler = () => {
  function parseRGB(s) {
    const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  function getEffectiveBg(el) {
    let node = el;
    while (node && node !== document.body) {
      const bg = getComputedStyle(node).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
      node = node.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor || 'rgb(255,255,255)';
  }
  function lum(rgb) {
    return rgb.map(v => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }).reduce((a, c, i) => a + [0.2126, 0.7152, 0.0722][i] * c, 0);
  }
  function contrast(fg, bg) {
    const L1 = Math.max(lum(fg), lum(bg)), L2 = Math.min(lum(fg), lum(bg));
    return +((L1 + 0.05) / (L2 + 0.05)).toFixed(2);
  }
  // グレー系テキスト（R≈G≈B かつ中間輝度）を自動抽出してサンプリング
  const out = [];
  for (const el of document.querySelectorAll('span,p,div,time,small')) {
    const st = getComputedStyle(el);
    const fg = parseRGB(st.color);
    if (!fg) continue;
    const [r, g, b] = fg, avg = (r + g + b) / 3;
    const txt = (el.textContent || '').trim();
    if (Math.abs(r - g) < 30 && Math.abs(g - b) < 30 && avg > 80 && avg < 210 && txt.length > 0 && txt.length < 60) {
      const bg = parseRGB(getEffectiveBg(el));
      out.push({ text: txt.slice(0, 30), color: st.color, fontSize: st.fontSize, contrast: bg ? contrast(fg, bg) : 'n/a' });
      if (out.length >= 5) break;
    }
  }
  return out; // contrast < 4.5 が WCAG AA 未達候補
};

// ───────────────────────────────────────────────
// アイコンボタンの accessible name 欠落検出
//   FAIL が空配列なら PASS。
// ───────────────────────────────────────────────
const accessibleNameCheck = () => {
  const fails = [];
  for (const el of document.querySelectorAll('button, a[href]')) {
    const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim();
    if (!name) fails.push({ tag: el.tagName, html: el.outerHTML.slice(0, 80) });
  }
  return { fails, ok: fails.length === 0 };
};

// ───────────────────────────────────────────────
// 旧用語検出（<script> 除外が肝）
//   除外しないと SSR ペイロード(例: Next.js の __next_f)内の
//   meta description が誤検出される。
//   meta description 内の旧用語は SEO 観点で別途報告すること。
//   ▼ OLD 配列はプロジェクト固有の旧用語に置き換えて使う。
// ───────────────────────────────────────────────
const oldTermDetector = () => {
  const OLD = ['OldTermA', 'OldTermB', 'LegacyName']; // ← プロジェクト固有の旧用語に置換
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const hits = [];
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement && node.parentElement.tagName === 'SCRIPT') continue; // 重要: SSRペイロード除外
    const txt = node.nodeValue;
    for (const t of OLD) {
      if (txt.includes(t)) hits.push({ term: t, text: txt.trim().slice(0, 60), tag: node.parentElement && node.parentElement.tagName });
    }
  }
  return { url: location.href, hits, ok: hits.length === 0 };
};

// ───────────────────────────────────────────────
// 不正URL（/undefined, /null）検出
//   i18n 等で言語プレフィックスを検査したい場合は filter に条件を追加する。
// ───────────────────────────────────────────────
const badUrlCheck = () => {
  const bad = [...document.querySelectorAll('a[href]')].map(a => a.href)
    .filter(h => h.includes('/undefined') || h.includes('null'));
  return { url: location.href, bad, ok: bad.length === 0 };
};

// ───────────────────────────────────────────────
// 補助: モーダル/パネルが開いているか確認（クリック遷移前のガード）
// ───────────────────────────────────────────────
const modalOpenCheck = () => {
  const dialogs = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')];
  // role未指定パネルも拾う: 画面下部固定の設定パネル等は heading で判定
  const panel = [...document.querySelectorAll('h2,h3')].find(h => /設定|メニュー|Settings|Menu/i.test(h.textContent || ''));
  return { dialogCount: dialogs.length, hasPanelHeading: !!panel };
};
