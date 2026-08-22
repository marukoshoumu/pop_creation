/**
 * POP テンプレート（純粋関数）。ブラウザ（build 生成の popTemplatesJs.html）と
 * Node テストの両方から使う。GAS サーバーでは使わない。
 * 【生命線】fields の値は escapeHtml 以外の加工をせずそのまま出力する。
 */

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** エスケープ後、改行(\n)を <br> に変換（キャッチの任意改行を反映）。
 * 空行（連続改行）は1つの <br> にまとめる — 棚札の行数制限に空行が食われて文字が消えるのを防ぐ */
/* ===== 手描き風の吹き出し輪郭（依存なしの純関数） =====
 * DOM を触らないので renderPop が返す HTML 文字列にそのまま埋め込める。
 * 印刷経路（appJs の window.print()）は innerHTML 代入と同一タックで走るため、
 * DOM 測定後に描く後段パス方式では間に合わない。seed 固定で再印刷も同じ線になる。
 */
var BUBBLE_W = 100, BUBBLE_H = 60;
/* 有効な輪郭の種類。不正値は round 扱い */
var CHARACTER_SHAPE_NAMES = { cloud: 1, rough: 1, round: 1 };

/** 線形合同法。seed から 0〜1 の擬似乱数を順に返す（Math.random を使わない = 再現可能） */
function bubbleRand_(seed) {
  var s = Math.abs(Math.floor(Number(seed))) || 1;
  return function () {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function bubbleFmt_(v) { return Math.round(v * 10) / 10; }

/**
 * 吹き出しの輪郭パス（viewBox 0 0 100 60 前提。CSS 側で箱いっぱいに伸ばす）。
 * 周上の点を結ぶ制御点を外へ張り出すと雲形、内へ引くとギザギザになる。
 * shape: 'cloud'=もこもこ雲形 / 'rough'=ギザギザ / 'round'=角丸（既定）
 */
function bubblePath_(shape, seed) {
  var rnd = bubbleRand_(seed);
  var n, bulge, jitter;
  if (shape === 'cloud') { n = 14; bulge = 1.35; jitter = 1.6; }
  else if (shape === 'rough') { n = 18; bulge = 0.72; jitter = 2.2; }
  // round は分割を粗く・揺らぎを大きくしないと機械描画の楕円に見えてしまう
  else { n = 12; bulge = 1.04; jitter = 2.4; }
  var cx = BUBBLE_W / 2, cy = BUBBLE_H / 2;
  var rx = cx - 4, ry = cy - 4;
  var pts = [];
  for (var i = 0; i < n; i++) {
    var a = (i / n) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * (rx + (rnd() - 0.5) * jitter),
      cy + Math.sin(a) * (ry + (rnd() - 0.5) * jitter)]);
  }
  var d = 'M' + bubbleFmt_(pts[0][0]) + ',' + bubbleFmt_(pts[0][1]);
  for (var k = 0; k < n; k++) {
    var p = pts[k], q = pts[(k + 1) % n];
    var mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    d += 'Q' + bubbleFmt_(cx + (mx - cx) * bulge) + ',' + bubbleFmt_(cy + (my - cy) * bulge) +
      ' ' + bubbleFmt_(q[0]) + ',' + bubbleFmt_(q[1]);
  }
  return d + 'Z';
}

/**
 * 輪郭 SVG。生成に失敗しても POP は出す（CSS の実線吹き出しのまま残る）。
 * shape をクラスに出すのは、輪郭が内側に食い込む rough だけ余白を広げる必要があるため
 * （外接矩形と同じ余白では文字が線を跨ぐ）。
 */
function bubbleSvg_(shape, seed) {
  var d;
  try { d = bubblePath_(shape, seed); } catch (e) { return ''; }
  var kind = CHARACTER_SHAPE_NAMES[shape] ? shape : 'round';
  return '<svg class="bsvg bsvg-' + kind + '" viewBox="0 0 ' + BUBBLE_W + ' ' + BUBBLE_H + '" ' +
    'preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '"/></svg>';
}

function nl2brHtml_(s) {
  return escapeHtml(s).replace(/(?:[ \t]*\r?\n)+[ \t]*/g, '<br>');
}

/** 末尾の ？/? を強調 span で包む（見出し用）。改行も反映 */
function emphasizeQ_(s) {
  return nl2brHtml_(s).replace(/([？?])\s*$/, '<span class="qm">$1</span>');
}

function themeClass_(content) {
  var t = content.fontTheme;
  if (t !== 'pen' && t !== 'pop') t = 'fude';  // 既定=筆
  return 'theme-' + t;
}

/** 微調整: 文字サイズ倍率 --fs のインラインスタイル（既定 1） */
function fsStyle_(content) {
  var s = Number(content.fontScale);
  if (!isFinite(s) || s <= 0 || s === 1) return '';
  return ' style="--fs:' + s + '"';
}

function decoName_(content) {
  var d = content.decoTheme;
  if (d !== 'lively' && d !== 'season' && d !== 'wamodern') d = 'plain';  // 既定=素朴
  return d;
}

/* ===== 微調整B-lite: 色あい・パーツ表示/位置（内容JSONに保存され再印刷で復元） ===== */
var ACCENTS_ = { red: 1, green: 1, orange: 1, pink: 1 };

/** 色あい: accent-* が --ac を定義し、has-ac がアクセント要素を一括上書きする */
function accentClass_(content) {
  var a = content.accent;
  return ACCENTS_[a] ? ' accent-' + a + ' has-ac' : '';
}

function adjustOf_(content) {
  return content.adjust || {};
}

/** スタンプ位置(tr/tl/off)をルートクラスにも出す（見出しの逃げパディング切替用） */
function stampClass_(content) {
  var s = adjustOf_(content).stamp;
  if (s === 'tl') return ' stamp-tl';
  if (s === 'off') return ' stamp-off';
  return '';
}

/** 似顔絵の大きさ(s/m/l 既定m)・位置(l/r 既定l) */
function portraitAdjustClass_(content) {
  var a = adjustOf_(content);
  var cls = '';
  if (a.psize === 's' || a.psize === 'l') cls += ' psize-' + a.psize;
  if (a.ppos === 'r') cls += ' ppos-r';
  return cls;
}

/** 枠線プリセット(hand/dash/double/none)。未指定は案の標準枠 */
var FRAMES_ = { hand: 1, dash: 1, double: 1, none: 1 };
function frameClass_(content) {
  var f = adjustOf_(content).frame;
  return FRAMES_[f] ? ' frame-' + f : '';
}

/** 棚札の飾り(tape/osusume/shun)。スタンプ時はルートに sdeco-stamp（キャッチの逃げ用） */
function shelfDecoHtml_(content) {
  var d = adjustOf_(content).sdeco;
  if (d === 'tape') return '<div class="deco tape l"></div><div class="deco tape r"></div>';
  if (d === 'osusume') return '<div class="stamp sh">おす<br>すめ</div>';  // 折返し位置を固定（おすす/め は不自然）
  if (d === 'shun') return '<div class="stamp sh sk">旬</div>';
  return '';
}
function shelfDecoClass_(content) {
  var d = adjustOf_(content).sdeco;
  return (d === 'osusume' || d === 'shun') ? ' sdeco-stamp' : '';
}

/** 桜/角飾りの SVG（説明型 装飾用） */
function cornerSvg_(pos, kind) {
  if (kind === 'sakura') {
    return '<svg class="deco corner ' + pos + '" viewBox="0 0 50 50" fill="#e589a8">' +
      '<path d="M25 10 q4 6 0 12 q-4-6 0-12"/><path d="M39 20 q-6 4-12 0 q6-4 12 0"/>' +
      '<path d="M34 37 q-6-4-4-11 q5 4 4 11"/><path d="M16 37 q1-7 4-11 q2 7-4 11"/>' +
      '<path d="M11 20 q6-4 12 0 q-6 4-12 0"/><circle cx="25" cy="25" r="3" fill="#e8730c"/></svg>';
  }
  return '<svg class="deco corner ' + pos + '" viewBox="0 0 40 40" fill="none" stroke="#b98a3a" stroke-width="2.5" stroke-linecap="round">' +
    '<path d="M4 20 Q4 4 20 4"/><path d="M10 22 Q10 10 22 10"/><circle cx="6" cy="6" r="2" fill="#e8730c" stroke="none"/></svg>';
}

/** 装飾テーマに応じたオーバーレイ HTML（コンテンツの外側・.pop 直下に置く） */
function decoHtml_(deco, adjust) {
  var pos = (adjust || {}).stamp;
  var stamp = function (label, cls) {
    if (pos === 'off') return '';
    return '<div class="stamp' + (pos === 'tl' ? ' tl' : '') + (cls ? ' ' + cls : '') + '">' + label + '</div>';
  };
  if (deco === 'lively') {
    return '<div class="deco tape l"></div><div class="deco tape r"></div>' + stamp('おす<br>すめ');
  }
  if (deco === 'season') {
    return cornerSvg_('tl', 'sakura') + cornerSvg_('br', 'sakura') + stamp('旬', 'sk');
  }
  if (deco === 'wamodern') {
    return '<div class="inner-frame"></div>';
  }
  // plain（素朴）: 点線枠 + 四隅の飾り
  return '<div class="inner-frame"></div>' +
    cornerSvg_('tl') + cornerSvg_('tr') + cornerSvg_('bl') + cornerSvg_('br');
}

/* ===== 生産者の声（共通） ===== */
/** 先頭/末尾の「」を外す（テンプレート側で必ず付けるため二重を防ぐ） */
function stripQuotes_(s) {
  return String(s || '').replace(/^\s*「/, '').replace(/」\s*$/, '').trim();
}

/** 生産者の似顔絵。データURI画像のみ許可（外部URLやスクリプトを弾く） */
function portraitImg_(f, cls) {
  var src = String(f.生産者イラスト || '');
  if (src.indexOf('data:image/') !== 0) return '';
  return '<span class="pface' + (cls ? ' ' + cls : '') + '"><img src="' + escapeHtml(src) + '" alt=""></span>';
}

/**
 * 説明型用: 手描き吹き出し（生産者のひとこと）＋似顔絵。
 * ひとこと無しでも似顔絵があれば名札付きで出す。両方無ければ空
 */
function quoteHtml_(f) {
  var q = stripQuotes_(f.生産者のひとこと);
  var face = portraitImg_(f, 'big');
  var who = f.生産者 ? escapeHtml(f.生産者) : '生産者';
  if (!q) {
    if (!face) return '';
    return '<div class="quote-row noq">' + face + '<span class="pname">' + who + '</span></div>';
  }
  var quote = '<div class="quote"><div class="qtext">「' + escapeHtml(q) + '」</div>' +
    '<div class="qwho">— ' + who + 'より</div></div>';
  return face ? '<div class="quote-row">' + face + quote + '</div>' : quote;
}

/* ===== 商品型（棚札） ===== */
/**
 * 価格: 空なら price 要素ごと出さない（grid 右列が消え商品名が全幅に広がる）。
 * 数字のみ（カンマ許容）は従来の巨大数字＋円（税込）。それ以外（複数価格・時価等）は入力どおり印字
 */
function shelfPriceHtml_(価格) {
  var p = String(価格 === null || 価格 === undefined ? '' : 価格).trim();
  if (!p) return '';
  if (/^[0-9][0-9,，]*$/.test(p)) {
    return '<div class="price">' + escapeHtml(p) +
      '<span class="yen">円</span><span class="tax">（税込）</span></div>';
  }
  return '<div class="price free' + (p.length >= 12 ? ' long' : '') + '">' + escapeHtml(p) + '</div>';
}

function renderProduct_(c) {
  var f = c.fields;
  var badge = (c.catchAngle && adjustOf_(c).badge !== false)
    ? '<span class="zip">' + escapeHtml(c.catchAngle) + '</span>'
    : '';
  var q = stripQuotes_(f.生産者のひとこと);
  var footL = [
    portraitImg_(f),
    f.生産者 ? '<span class="ptag">' + escapeHtml(f.生産者) + '</span>' : '',
    q ? '<span class="pquote' + (q.length >= 15 ? ' long' : '') + '">「' + escapeHtml(q) + '」</span>' : '',
  ].filter(Boolean).join('');
  return [
    '<div class="pop shelf ' + escapeHtml(c.variant) + ' ' + themeClass_(c) + accentClass_(c) +
      portraitAdjustClass_(c) + frameClass_(c) + shelfDecoClass_(c) + '"' + fsStyle_(c) + '>',
    shelfDecoHtml_(c),
    // 手動改行があるキャッチは行数制限を緩めて（3行）文字が消えないようにする
    '  <div class="catch' + (/\n/.test(String(c.catch || '')) ? ' manual' : '') + '">' + badge + nl2brHtml_(c.catch) + '</div>',
    '  <div class="name-wrap"><div class="name' + (String(f.商品名 || '').length >= 8 ? ' long' : '') + '">' + escapeHtml(f.商品名) + '</div>',
    f.補足 ? '    <div class="reading">' + escapeHtml(f.補足) + '</div>' : '',
    '  </div>',
    shelfPriceHtml_(f.価格) ? '  ' + shelfPriceHtml_(f.価格) : '',
    '  <div class="foot"><div class="foot-l">' + footL + '</div><span class="amount"><b>' + escapeHtml(f.容量) + '</b></span></div>',
    '</div>',
  ].filter(Boolean).join('\n');
}

/* ===== 説明型の部品 ===== */
function validCompare_(list) {
  return (list || []).filter(function (d) {
    return isFinite(d.対象値) && isFinite(d.比較値) && d.比較値 > 0;
  }).slice(0, 2);
}

function chartsHtml_(list) {
  var items = validCompare_(list);
  if (items.length === 0) return '';
  var cls = ['', 'fe'];
  var html = items.map(function (d, i) {
    var ratio = d.対象値 / d.比較値;
    var hi = 100;
    var lo = Math.max(12, Math.min(96, Math.round(96 / ratio)));  // ratio>0 保証済み
    return [
      '<div class="chart ' + cls[i % 2] + '">',
      '  <div class="metric">' + escapeHtml(d.ラベル) + '</div>',
      '  <div class="mult">' + escapeHtml(ratio) + escapeHtml(d.単位 || '倍') + '！</div>',
      '  <div class="bars"><div class="bar hi" style="height:' + hi + '%"></div><div class="bar lo" style="height:' + lo + '%"></div></div>',
      '  <div class="lg"><span>' + escapeHtml(d.対象名 || '本品') + '</span><span>' + escapeHtml(d.比較名 || '一般品') + '</span></div>',
      d.補足 ? '  <div class="cap">' + escapeHtml(d.補足) + '</div>' : '',
      '</div>',
    ].filter(Boolean).join('\n');
  }).join('\n');
  return '<div class="charts">' + html + '</div>';
}

function numberCardsHtml_(list) {
  var items = validCompare_(list);
  if (items.length === 0) return '';
  var cls = ['g', 'p'];
  var cards = items.map(function (d, i) {
    var ratio = d.対象値 / d.比較値;
    return '<div class="numcard ' + cls[i % 2] + '">' +
      '<div class="label">' + escapeHtml(d.ラベル) + '</div>' +
      '<div class="big">' + escapeHtml(ratio) + escapeHtml(d.単位 || '倍') + '！</div>' +
      (d.補足 ? '<div class="vs">' + escapeHtml(d.補足) + '</div>' : '') +
      '</div>';
  }).join('');
  return '<div class="numbers">' + cards + '</div>';
}

function pointBoxesHtml_(bullets) {
  var items = (bullets || []).slice(0, 4);
  if (items.length === 0) return '';
  return '<div class="pointlist">' + items.map(function (s) {
    return '<div class="pointbox">' + escapeHtml(s) + '</div>';
  }).join('') + '</div>';
}

function listHtml_(bullets) {
  var items = (bullets || []).slice(0, 6);
  if (items.length === 0) return '';
  return '<ul class="list">' + items.map(function (s) {
    return '<li><span class="mark">✔</span><span>' + escapeHtml(s) + '</span></li>';
  }).join('') + '</ul>';
}

/**
 * 説明型は変種ごとに別レイアウト。
 * e1 問いかけ型 / e2 数字インパクト型 / e3 やさしい解説型。
 * 比較データが無い場合も箇条書き・説明文で見栄えするようフォールバック。
 */
function renderExplain_(c) {
  var f = c.fields;
  var v = (c.variant === 'e2' || c.variant === 'e3') ? c.variant : 'e1';
  var deco = decoName_(c);
  var header = [];  // 上部（見出し）
  var mid = [];     // 中央（残り高さいっぱいに広げる）
  var foot = '';    // 下部（締め）

  var quote = quoteHtml_(f);  // 生産者のひとこと吹き出し（あれば各レイアウトの下部に）

  if (v === 'e2') {
    // 数字インパクト型。ひとことがあれば機械的な定型文の代わりに「声」で締める
    header.push('<div class="theme">' + nl2brHtml_(c.catch) + '</div>');
    mid.push(numberCardsHtml_(f.比較データ) || pointBoxesHtml_(f.箇条書き));
    if (f.説明文) mid.push('<div class="body-text">' + escapeHtml(f.説明文) + '</div>');
    foot = quote || '<div class="foot">' + escapeHtml(f.主題) + '、いかがですか？</div>';
  } else if (v === 'e3') {
    // やさしい解説型
    if (f.フック) header.push('<div class="hook">' + escapeHtml(f.フック) + '</div>');
    header.push('<div class="theme">' + escapeHtml(f.主題) + '</div>');
    mid.push(listHtml_(f.箇条書き) ||
      (f.説明文 ? '<div class="body-text">' + escapeHtml(f.説明文) + '</div>' : ''));
    foot = quote + '<div class="foot">' + nl2brHtml_(c.catch) + '</div>';
  } else {
    // e1 問いかけ型
    header.push('<div class="q1">' + escapeHtml(f.主題) + '</div>');
    header.push('<div class="q2">' + emphasizeQ_(c.catch) + '</div>');
    mid.push(chartsHtml_(f.比較データ) || listHtml_(f.箇条書き) ||
      (f.説明文 ? '<div class="body-text">' + escapeHtml(f.説明文) + '</div>' : ''));
    foot = quote + '<div class="foot">' + escapeHtml(f.フック || f.説明文 || '') + '</div>';
  }

  return [
    '<div class="pop a4 ' + escapeHtml(c.variant) + ' ' + themeClass_(c) + ' deco-' + deco + accentClass_(c) +
      stampClass_(c) + portraitAdjustClass_(c) + frameClass_(c) + '"' + fsStyle_(c) + '>',
    decoHtml_(deco, adjustOf_(c)),
    '<div class="a4-body">',
    header.filter(Boolean).join('\n'),
    '<div class="a4-mid">' + mid.filter(Boolean).join('\n') + '</div>',
    foot,
    '</div>',
    '</div>',
  ].join('\n');
}

/* ===== キャラクター型（A4） ===== */
/* variant → 吹き出しの輪郭。c1=参考写真#1 相当 / c3=木の幹枠（参考写真#3 相当） */
var CHARACTER_SHAPES = { c1: 'cloud', c2: 'rough', c3: 'round' };
/* この文字数以上は縮小して収める（validation で19字以上は除外済み） */
var BUBBLE_LONG_LEN = 13;
/* 吹き出しごとに輪郭を変えるための seed オフセット（互いに素な奇数） */
var BUBBLE_SEED_STEP = 977;

/**
 * 袋文字の見出しサイズ。nowrap なので字数が多いと横にはみ出す
 * （2026-07-09 に商品型の .name.long で踏んだのと同じ罠）。
 * 字数から上限を計算して 86cqw に収める（残りは袋文字のフチの逃げ）。
 */
/* 上限は字数で変える。「なし」のような短い名前を 14cqw に抑えると
   紙面の28%しか埋まらず、POPの定石「一番伝えたい情報を大きく」に反する */
var CHARA_MAIN_SHORT_LEN = 4;   // ここまでを「短い商品名」とする
var CHARA_MAIN_CQW = 22;             // 5文字以上
var CHARA_MAIN_CQW_SHORT = 34;       // 4文字以下は思い切って大きく
/* キャラ無しは見出しが主役になるのでさらに大きく取る */
var CHARA_MAIN_CQW_NOFIG = 30;
var CHARA_MAIN_CQW_NOFIG_SHORT = 42;
var CHARA_MAIN_FIT_CQW = 88;

function charaMainStyle_(name, hasFig) {
  var n = Math.max(1, String(name || '').length);
  var short = n <= CHARA_MAIN_SHORT_LEN;
  var cap = hasFig
    ? (short ? CHARA_MAIN_CQW_SHORT : CHARA_MAIN_CQW)
    : (short ? CHARA_MAIN_CQW_NOFIG_SHORT : CHARA_MAIN_CQW_NOFIG);
  var size = Math.min(cap, CHARA_MAIN_FIT_CQW / n);
  // 切り上げると 字数×サイズ が上限を超えるので必ず切り捨てる
  return ' style="font-size:calc(' + (Math.floor(size * 10) / 10) + 'cqw * var(--fs,1))"';
}

/* 本文帯のおおよその高さ（cqw）。A4 は 141cqw 高、見出しと下段でこれくらい残る */
var CHARA_BODY_CQW = 84;
var CHARA_BODY_GAP_CQW = 2;

/**
 * 吹き出しの上限高さを片側の件数から決める。固定値だと4段（7〜8件）で列が溢れ、
 * flex が縮めきれずに文字が輪郭からはみ出す（実測で確認）。
 */
function charaBodyStyle_(count) {
  var per = Math.max(1, Math.ceil(count / 2));
  var max = (CHARA_BODY_CQW - (per - 1) * CHARA_BODY_GAP_CQW) / per;
  return ' style="--bmax:' + bubbleFmt_(Math.min(24, max)) + 'cqw"';
}

/** キャラ画像。データURI以外は描かない（外部URL・javascript: の埋め込みを防ぐ） */
function charaFigHtml_(f) {
  var src = String(f.キャライラスト || '');
  if (src.indexOf('data:image/') !== 0) return '';
  return '<img class="chara-fig" src="' + escapeHtml(src) + '" alt="">';
}

/**
 * 強調語を <em> で包む。POP の定石「一番伝えたい所だけ色を変える」を、
 * Gemini が返した語（吹き出しに実在するものだけ validation が残す）で行う。
 * エスケープ後の文字列に対して行うので、語自体もエスケープしてから探す。
 */
function emphasizeWords_(escaped, words) {
  if (!words || !words.length) return escaped;
  var out = escaped;
  for (var i = 0; i < words.length; i++) {
    var w = escapeHtml(words[i]);
    if (!w) continue;
    var at = out.indexOf(w);
    // 1つの吹き出しにつき1語だけ。全部に色を付けると何も目立たなくなる
    if (at >= 0 && out.indexOf('<em>') < 0) {
      out = out.slice(0, at) + '<em>' + w + '</em>' + out.slice(at + w.length);
    }
  }
  return out;
}

/** 吹き出し1枚。輪郭 SVG を背面に敷き、文字は span で前面に置く */
function bubbleBoxHtml_(text, shape, seed, i, words) {
  var s = String(text);
  // 色は4本をローテーション。参考の手書きPOPは吹き出しごとに色を変えている
  // （accent 指定時は CSS 側でその色に寄せて統一感を出す）
  return '<div class="b h' + (i % 4) + (s.length >= BUBBLE_LONG_LEN ? ' long' : '') + '">' +
    bubbleSvg_(shape, seed + i * BUBBLE_SEED_STEP) +
    '<span>' + emphasizeWords_(escapeHtml(s), words) + '</span>' +
    bubbleDecorHtml_(seed, i) + '</div>';
}

/**
 * 吹き出しに添える小さな飾り（キラキラ・ハート・音符）。
 * 手書きPOPの定石は「目立たせる」より「賑やかにする」で、密度そのものが効く。
 *
 * 紙面にランダムに散らす方式は採らない。純関数なので文字の実位置が分からず、
 * 見出しや吹き出しの文字に重なって読めなくなるため（実測で全ケース被った）。
 * 吹き出しの外側の角に付ければ、文字とは構造的に重ならない。
 */
var DECOR_GLYPHS = ['\u2726', '\u2665', '\u266a', '\u2727'];

function bubbleDecorHtml_(seed, i) {
  var rnd = bubbleRand_(seed + i * 7919 + 5381);
  var g = DECOR_GLYPHS[Math.floor(rnd() * DECOR_GLYPHS.length) % DECOR_GLYPHS.length];
  // 偶数番は左カラム＝紙の左余白側、奇数番は右カラム＝右余白側。
  // 上下にずらすと隣の吹き出しの文字に重なるので、外側の余白に逃がす
  var side = i % 2 === 0 ? 'left:-3.6cqw' : 'right:-3.6cqw';
  return '<span class="dc d' + (i % 4) + '" style="' + side +
    ';font-size:' + bubbleFmt_(2.6 + rnd() * 1.4) +
    'cqw;transform:translateY(' + bubbleFmt_(rnd() * 60 - 30) +
    '%) rotate(' + bubbleFmt_(rnd() * 40 - 20) + 'deg)">' + g + '</span>';
}

/**
 * 3カラムグリッド（吹き出し左 / キャラ / 吹き出し右）。
 * 偶数番を左・奇数番を右に振り、縦位置は CSS の space-around が配る。
 * 件数が増えたぶんはキャラが縮んで吸収するので紙面外に溢れない（設計書 §4.1）。
 */
function renderCharacter_(c) {
  var f = c.fields || {};
  var v = CHARACTER_SHAPES[c.variant] ? c.variant : 'c1';
  var shape = CHARACTER_SHAPES[v];
  var seed = Math.abs(Math.floor(Number(c.roughSeed))) || 1;
  var list = (Array.isArray(f.吹き出し) ? f.吹き出し : [])
    .map(function (s) { return typeof s === 'string' ? s.trim() : ''; })
    .filter(function (s) { return s !== ''; });
  var fig = charaFigHtml_(f);
  var words = Array.isArray(f.強調語) ? f.強調語 : [];
  var L = [], R = [];
  list.forEach(function (s, i) {
    (i % 2 === 0 ? L : R).push(bubbleBoxHtml_(s, shape, seed, i, words));
  });

  var q = stripQuotes_(f.生産者のひとこと);
  var who = f.生産者 ? escapeHtml(f.生産者) : '生産者';
  var quote = q
    ? '<div class="chara-quote">' + bubbleSvg_(shape, seed + 7919) +
      '<span>「' + emphasizeWords_(escapeHtml(q), words) + '」<i>— ' + who + 'より</i></span></div>'
    : '';
  var price = shelfPriceHtml_(f.価格);
  var name = escapeHtml(f.商品名 || '');
  // 切り口の印（参考写真の「旬菜」に相当）。下段が空のときに紙面が締まらないのを防ぐ。
  // 商品型では adjust.badge で消せるので、それに合わせる
  var badge = (c.catchAngle && adjustOf_(c).badge !== false)
    ? '<span class="cbadge">' + escapeHtml(c.catchAngle) + '</span>' : '';

  return [
    '<div class="pop chara ' + v + ' ' + themeClass_(c) + accentClass_(c) + frameClass_(c) +
      (fig ? '' : ' nofig') + (list.length ? '' : ' nobubbles') + '"' + fsStyle_(c) + '>',
    '<div class="chara-head">',
    c.catch ? '  <div class="sub">' + nl2brHtml_(c.catch) + '</div>' : '',
    // 袋文字: -webkit-text-stroke は1本しか引けないので同じ文字を3枚重ねる（設計書 §4.3）
    '  <div class="main"' + charaMainStyle_(f.商品名, !!fig) + '><span class="o3">' + name + '</span>' +
      '<span class="o2">' + name + '</span><span class="o1">' + name + '</span></div>',
    '</div>',
    '<div class="chara-body"' + charaBodyStyle_(list.length) + '>',
    '  <div class="chara-side l">' + L.join('') + '</div>',
    '  <div class="chara-mid">' + fig + '</div>',
    '  <div class="chara-side r">' + R.join('') + '</div>',
    '</div>',
    (quote || price || badge)
      ? '<div class="chara-foot">' + quote + badge + (price || '') + '</div>' : '',
    '</div>',
  ].filter(Boolean).join('\n');
}

function renderPop(content) {
  if (content.type === 'product') return renderProduct_(content);
  if (content.type === 'explain') return renderExplain_(content);
  if (content.type === 'character') return renderCharacter_(content);
  throw new Error('不明な POP 種別: ' + content.type);
}

if (typeof module !== 'undefined') {
  module.exports = { renderPop, escapeHtml, bubblePath_, bubbleSvg_ };
}
