/**
 * キャラクター型POP のレイアウト検証ページを生成する。
 *
 *   node scripts/preview-chara.js && open $TMPDIR/hureai-preview/chara.html
 *
 * variant 3種 × 吹き出し0〜8件 / 長文 / キャラ無し / 長い商品名 / 自由価格 /
 * 文字サイズ、フォント3種、色あい5種を **A4実寸（210mm）** で描く。
 * cqw はコンテナ基準なので、実寸で描かないと印刷時の見た目と一致しない。
 * 表示用に transform: scale を掛けているが cqw の基準は実寸のまま。
 *
 * ブラウザのコンソールで下記を実行すると破綻を機械的に検査できる:
 *   [...document.querySelectorAll('.case')].flatMap(cs => {
 *     const pop = cs.querySelector('.pop.chara'), pr = pop.getBoundingClientRect(), iss = [];
 *     if (pop.scrollWidth > pop.clientWidth + 1) iss.push('横はみ出し');
 *     if (pop.scrollHeight > pop.clientHeight + 1) iss.push('縦はみ出し');
 *     pop.querySelectorAll('.b, .chara-quote').forEach((b, i) => {
 *       const br = b.getBoundingClientRect(), sp = b.querySelector('span').getBoundingClientRect();
 *       if (sp.height > br.height + 2) iss.push('#' + i + ' 文字が輪郭を超える');
 *       if (br.right > pr.right + 1 || br.left < pr.left - 1) iss.push('#' + i + ' POP外');
 *     });
 *     return iss.length ? [{ label: cs.dataset.label, iss }] : [];
 *   })
 */
const fs = require('fs'), path = require('path');
const OUT = process.env.PREVIEW_OUT || path.join(require('os').tmpdir(), 'hureai-preview');
fs.mkdirSync(OUT, { recursive: true });
const ROOT = path.join(__dirname, '..');
const t = require(path.join(ROOT, 'shared', 'popTemplates.js'));
const styles = [...fs.readFileSync(path.join(ROOT, 'src/popStyles.html'), 'utf8')
  .matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => '<style>' + m[1] + '</style>').join('\n');

const svg = (body) => 'data:image/svg+xml;base64,' + Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 320" width="200" height="320">' + body + '</svg>'
).toString('base64');
const CORN = svg('<ellipse cx="100" cy="70" rx="42" ry="60" fill="#f3c034" stroke="#2b2b2b" stroke-width="4"/>'
  + '<circle cx="86" cy="66" r="5" fill="#2b2b2b"/><circle cx="114" cy="66" r="5" fill="#2b2b2b"/>'
  + '<path d="M86 86 q14 12 28 0" stroke="#2b2b2b" stroke-width="4" fill="none"/>'
  + '<path d="M62 128 h76 q10 0 12 12 l10 108 q1 12-11 12 h-98 q-12 0-11-12 l10-108 q2-12 12-12z" fill="#2b2b2b" stroke="#111" stroke-width="3"/>'
  + '<path d="M62 138 l-40 58 15 11 38-49z M138 138 l40 58-15 11-38-49z" fill="#f3c034" stroke="#2b2b2b" stroke-width="4"/>'
  + '<ellipse cx="74" cy="268" rx="26" ry="11" fill="#111"/><ellipse cx="126" cy="268" rx="26" ry="11" fill="#111"/>');

const B = ['太陽の恵みをたっぷり!', 'シャキッと食感!', '一口でやみつき!', '旬の味わいをお届け!',
  '採れたて新鮮!', 'ジューシーな甘さ!', '食卓を笑顔に!', '元気いっぱい!'];
const base = {
  type: 'character', variant: 'c1', catch: 'みんなだいすき!', catchAngle: '食感',
  roughSeed: 48213, fontTheme: 'pop', characterFileId: 'X',
  fields: { 商品名: 'とうもろこし', 吹き出し: B.slice(0, 4),
    強調語: ['たっぷり', '食感', 'やみつき', '新鮮', '甘さ'], 生産者: '佐藤さん',
    生産者のひとこと: '今年は日照りが強くて、そのぶん甘くなったよ', 価格: '380', キャライラスト: CORN },
};
const mk = (label, over, fo) => ({ label,
  c: { ...base, ...over, fields: { ...base.fields, ...(fo || {}) } } });

const L18 = 'あまくておいしい旬のとうもろこし0';   // 17字
const cases = [];
['c1', 'c2', 'c3'].forEach((v) => {
  [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach((n) => {
    cases.push(mk(v + ' / ' + n + '件', { variant: v }, { 吹き出し: B.slice(0, n) }));
  });
  cases.push(mk(v + ' / 8件×17字', { variant: v }, { 吹き出し: Array.from({ length: 8 }, (_, i) => L18) }));
  cases.push(mk(v + ' / キャラ無し', { variant: v }, { キャライラスト: '' }));
  cases.push(mk(v + ' / キャラ無し8件17字', { variant: v }, { キャライラスト: '', 吹き出し: Array.from({ length: 8 }, () => L18) }));
  cases.push(mk(v + ' / 長い商品名', { variant: v }, { 商品名: 'ホワイトアスパラガス' }));
  cases.push(mk(v + ' / 価格free・ひとこと長文', { variant: v },
    { 価格: 'S 300円 / L 500円', 生産者のひとこと: '雪の下で越冬させたから、ほんとに甘いよ。だまされたと思って一度食べてみて' }));
  cases.push(mk(v + ' / 価格空・ひとこと空', { variant: v }, { 価格: '', 生産者のひとこと: '' }));
  cases.push(mk(v + ' / 文字大きめ', { variant: v, fontScale: 1.15 }, {}));
  cases.push(mk(v + ' / 文字小さめ', { variant: v, fontScale: 0.85 }, {}));
});
['fude', 'pen', 'pop'].forEach((ft) => cases.push(mk('font ' + ft, { fontTheme: ft }, {})));
['', 'red', 'green', 'orange', 'pink'].forEach((ac) => cases.push(mk('accent ' + (ac || 'none'), { accent: ac }, {})));

const cards = cases.map((x, i) =>
  `<div class="case" data-label="${x.label}"><div class="lbl">${i}: ${x.label}</div>${t.renderPop(x.c)}</div>`).join('');

fs.writeFileSync(path.join(OUT, 'chara.html'), `<!doctype html><meta charset=utf-8>
<link href="https://fonts.googleapis.com/css2?family=Yuji+Syuku&family=Klee+One:wght@600&family=Hachi+Maru+Pop&family=Dela+Gothic+One&family=Mochiy+Pop+One&family=Noto+Sans+JP:wght@400;500;700&display=swap" rel="stylesheet">
${styles}
<style>
body{margin:0;padding:8px;background:#999;font-family:'Noto Sans JP',sans-serif}
.wrap{display:flex;flex-wrap:wrap;gap:8px}
/* A4 実寸で描き、見る用に scale だけ掛ける（cqw の基準は実寸のまま） */
.case{width:210mm;height:297mm;transform:scale(.30);transform-origin:top left;margin:0 -148mm -208mm 0;position:relative}
.case .pop.chara{width:210mm;height:297mm}
.lbl{position:absolute;top:-2mm;left:0;font-size:5mm;font-weight:700;color:#fff;background:#333;padding:0 2mm;z-index:9}
</style>
<div class="wrap">${cards}</div>`);
console.log('verify.html:', cases.length, 'cases');
