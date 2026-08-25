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
 * 吹き出しの輪郭パス。viewBox の幅は BUBBLE_W 固定・高さは vh（既定 BUBBLE_H）。
 * 周上の点を結ぶ制御点を外へ張り出すと雲形、内へ引くとギザギザになる。
 * shape: 'cloud'=もこもこ雲形 / 'rough'=ギザギザ / 'round'=角丸（既定）
 *
 * vh を箱の実アスペクトに合わせるのが要点。SVG は preserveAspectRatio="none" で
 * 箱いっぱいに伸ばすので、viewBox を 100:60 に固定したままだと箱との比の差だけ
 * 輪郭も線幅も歪む（A4実寸の実測で、箱 28.1:22 に対し viewBox 100:60 ＝ 縦に約1.3倍
 * 引き伸ばされていた）。縦に伸ばした吹き出しほど雲形のスカラップが潰れる。
 */
function bubblePath_(shape, seed, vh) {
  var rnd = bubbleRand_(seed);
  var h = Number(vh) > 0 ? Number(vh) : BUBBLE_H;
  var n, bulge, jitter;
  if (shape === 'cloud') { n = 14; bulge = 1.35; jitter = 1.6; }
  else if (shape === 'rough') { n = 18; bulge = 0.72; jitter = 2.2; }
  // round は分割を粗く・揺らぎを大きくしないと機械描画の楕円に見えてしまう
  else { n = 12; bulge = 1.04; jitter = 2.4; }
  var cx = BUBBLE_W / 2, cy = h / 2;
  // 内側の逃げは軸ごとに比例させる。絶対値 4 のままだと縦長 viewBox で逃げが
  // 相対的に足りなくなり、膨らんだ輪郭が viewBox の上下で切れる
  var rx = cx - 4, ry = cy - 4 * (h / BUBBLE_H);
  // 揺らぎも軸ごとに比例させないと、縦長 viewBox では縦の揺らぎだけが相対的に消える
  var jy = jitter * (h / BUBBLE_H);
  var pts = [];
  for (var i = 0; i < n; i++) {
    var a = (i / n) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * (rx + (rnd() - 0.5) * jitter),
      cy + Math.sin(a) * (ry + (rnd() - 0.5) * jy)]);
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

/* 輪郭線の目標の太さ（紙幅比 = cqw）。viewBox 単位ではなく紙面上の見た目で揃える。
   0.34 では A4 で 0.78mm しかなく、参考写真のマーカー線（1.5〜2mm 相当）に対して細い。
   細い線は暗部を作らないので紙面が淡く見える。
   参考写真の締まりは「暗い画素の面積」が作っており（参考 16〜26% / 我々 1.9〜2.5%）、
   その大半は太い輪郭線と大きな黒文字＝インクそのもの。木の幹のような構造的な暗部を
   持たない案（c1/c2）では、線を太くするのが唯一の手段になる */
var BUBBLE_STROKE_CQW = 1.0;
/* ギザギザは同じ太さだと弱く見えるので少しだけ太くする（旧 .pop.chara.c2 の 1.5 相当） */
var BUBBLE_STROKE_ROUGH = 1.25;

/**
 * 輪郭 SVG。生成に失敗しても POP は出す（CSS の実線吹き出しのまま残る）。
 * shape をクラスに出すのは、輪郭が内側に食い込む rough だけ余白を広げる必要があるため
 * （外接矩形と同じ余白では文字が線を跨ぐ）。
 * wCqw（箱の幅）を渡すと線幅を紙面基準で揃える。3案でレイアウトが変わり
 * 吹き出しの幅が 25〜48cqw と倍近く開くため、viewBox 単位の固定値のままだと
 * 幅の広い案だけ線が倍近く太く出てしまう。
 */
function bubbleSvg_(shape, seed, vh, wCqw) {
  var h = Number(vh) > 0 ? Number(vh) : BUBBLE_H;
  var d;
  try { d = bubblePath_(shape, seed, h); } catch (e) { return ''; }
  var kind = CHARACTER_SHAPE_NAMES[shape] ? shape : 'round';
  var w = Number(wCqw);
  var st = '';
  if (w > 0) {
    var target = BUBBLE_STROKE_CQW * (kind === 'rough' ? BUBBLE_STROKE_ROUGH : 1);
    // path 自身に inline style を置かないと CSS の .bsvg path { stroke-width } に負ける
    st = ' style="stroke-width:' + bubbleFmt_(target * BUBBLE_W / w) + '"';
  }
  return '<svg class="bsvg bsvg-' + kind + '" viewBox="0 0 ' + BUBBLE_W + ' ' + bubbleFmt_(h) + '" ' +
    'preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '"' + st + '/></svg>';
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
/* 吹き出しごとに輪郭を変えるための seed オフセット（互いに素な奇数） */
var BUBBLE_SEED_STEP = 977;

/* ===== 紙面の座標系 =====
 * 単位は cqw。.chara の padding を 0 にしてあるので **1cqw = 紙幅の1%** で固定される
 * （padding を入れると cqw の基準が内容ボックスになり、variant ごとに縮尺が変わって
 *  座標が破綻する。2026-08-23 に padding 3% / 7.5% で実際に踏んだ）。
 * A4 は 100 × 141.4cqw。
 */
var PAPER_W = 100, PAPER_H = 141.4;

/* 参考写真の構造を測って決めた帯の割り当て（2026-08-24）。
 *   上帯   y 2〜27  … 前置き＋強調句（中央・幅は狭い）／左右の角に吹き出し
 *   題字帯 y 27〜50 … 商品名の袋文字（ここだけ全幅を使う）
 *   リング y 50〜   … キャラと残りの吹き出し
 *   下段   最下 26  … ひとこと・価格（無ければリングに回す）
 * 参考写真#1 は上部の角に吹き出しを置き、その間にキャッチと題字を挟んでいる。
 * 題字を全幅で置くと角の吹き出しと必ず衝突するので、上帯だけ幅を狭める。
 */
var CHARA_LEAD_TOP = 2.5;
var CHARA_TITLE_TOP = 27;
var CHARA_RING_TOP = 50;
var CHARA_RING_BOTTOM = 138;
/* 下段(ひとこと/価格)が無いとき、切り口は .cstamp として紙面左下角に固定位置
   (bottom:4cqw; left:5cqw) で描く。リングは「下段が無い＝空いた高さを使ってよい」
   前提で帯を紙面下端(band[1])まで広げるが、その帯が cstamp の場所まで届くと
   左列の最終行が印に重なる(2026-08-25 実機で確認: 「ジューシー」がバッジと重なった)。
   cstamp の実測高さ(4+font7.36+padding2.8+border1.6≈15.7cqw)に余白を足して確保する */
var CHARA_STAMP_RESERVE_CQW = 12;
/* 下段(ひとこと/価格)の高さ。26→28(2026-08-25)。
   生産者のひとこと(実運用12〜18字)が cloud 型の楕円フィットで 3.3cqw 止まりで
   「パディングで窮屈」と評価されたため、CHARA_QUOTE_H_CQW と揃えて広げた
   (3.3→3.4cqw)。32 まで上げると実運用の8件でリングの行が 9.5cqw まで潰れ、
   長文が輪郭から溢れる下限(10cqw、charaSlots_ のテストで検出)を割ったため、
   潰れない範囲の最大値に留めている。これ以上ひとことを大きくするには
   8件レイアウトの読みやすさとのトレードオフになる */
var CHARA_FOOT_H = 28;
/* 題字の幅の上限。左右の角に吹き出しを置くので全幅は使えない
   （参考写真#3 も題字の両脇に吹き出しがある） */
var CHARA_TITLE_W_MAX = 90;

/* 吹き出しの階層。参考写真は主・副・小で大きさが3倍近く開く。
 * 均等に置くと（実測で大きさ比1.4倍）どれも目に留まらない。 */
var BUBBLE_TIER_SCALE = { main: 1, sub: 0.84, small: 0.72 };

/**
 * 案ごとのスロット表。cx/cy は中心、w/h は箱の寸法、rot は傾き（度）。
 * すべて「下段なし」を基準に置き、下段があるときは charaSlots_ が縦に詰める。
 *
 * グリッドをやめて絶対配置にしたのは、参考写真が手描きのコラージュで
 * 「不均一・重なり・回転」で成り立っており、CSS Grid が強制する
 * 「均等・軸整列・非重複」とは器が違うため（2026-08-24 の実機評価「置いただけ」）。
 * スロットは固定寸法で、文字は既存の楕円フィッタでスロットに収めるので、
 * グリッドが担っていた「紙面外に出ない」保証はそのまま残る。
 */
/**
 * 案ごとの配置仕様。
 *   cols … リングの列。件数を列に振り、帯の中で等間隔に配る
 *   band … リングの上端・下端（下段があるときは charaSlots_ が詰める）
 *
 * 固定のスロット表をやめて「配る」方式にしたのは、4件のときに表の先頭4つを使うと
 * 紙面の下半分が丸ごと空くため。件数に応じて等間隔に配れば、どの件数でも散る。
 */
var CHARA_RING_SPEC = {
  /* c1: キャラ中央・吹き出しは左右2列（参考写真#1 梨ちゃん相当） */
  c1: {
    cols: [{ cx: 16, w: 30 }, { cx: 84, w: 30 }], minCols: 2,
    band: [58, 134], rowH: 23,
  },
  /* c2: 左右の列。キャラを c1 より大きく取り、地の絵（空と丘）で差を付ける。
     「吹き出しを上部の帯にしてキャラを下に大きく」は A4 の縦の予算に収まらなかった
     （題字48＋帯46＋キャラ45＝139cqw で、キャラが c1 より小さくなる本末転倒）。
     帯に閉じ込めると行が 9cqw まで潰れ、文字が 5mm 台に落ちた（実測） */
  /* 帯と行の高さは c1 と揃える。21 にしていたため同じ内容で c1 8.6mm / c2 7.1mm と
     案によって読みやすさが変わっていた。案の差は行の互い違い配置とキャラの位置、
     地の絵（空と丘）で付ける。stagger は右列の行を半ピッチずらす */
  c2: {
    cols: [{ cx: 15, w: 30 }, { cx: 85, w: 30 }], minCols: 2,
    band: [58, 134], rowH: 23, stagger: true,
  },
  /* c3: キャラ左寄せ・吹き出しは右に縦積み（参考写真#3 とうもろこし紳士相当） */
  c3: {
    cols: [{ cx: 76, w: 38 }, { cx: 17, w: 26 }], minCols: 1,
    band: [56, 134], rowH: 25,
  },
};

/* キャラの置き場所（案ごと）。cx/cy は中心、w/h は最大の入る枠。
   参考写真のキャラは紙幅の35〜45%あり、我々の 29.7% では小さすぎた */
/* 吹き出しを全件リングに置くようになったので、キャラは左右の列に幅を譲る。
   広く取ると列が食い込み制限で細くなり、文字が小さくなる（実測でこれが効いた） */
/* 幅は案ごとに揃える。c2 を 52cqw にしていたため列が細くなり、同じ内容で
   c1 6.3cqw / c2 4.6cqw と文字の大きさが1.4倍違った（案で読みやすさが変わるのは困る） */
/* キャラを広く取ると左右の列が細くなって文字が小さくなる。案ごとの差は
   キャラの大きさと位置＋地の絵で付け、文字が 8mm を割らない範囲に収める */
var CHARA_FIG_BOX = {
  c1: { cx: 50, cy: 96, w: 42, h: 84 },
  c2: { cx: 50, cy: 101, w: 42, h: 86 },
  c3: { cx: 30, cy: 94, w: 44, h: 86 },
};

/* 列が増えるときのキャラの枠。c3 は「キャラ左・吹き出し右1列」が骨格なので、
   件数が増えて左に列を足すとキャラに必ず重なる（実測 11.8cqw 食い込んだ）。
   列を足すときだけキャラを右に寄せて細くし、左に列の場所を作る */
var CHARA_FIG_BOX_WIDE = {
  c3: { cx: 40, cy: 94, w: 38, h: 86 },
};

/**
 * リングに必要な列数。キャラの枠を決める前に知る必要があるので、
 * charaSlots_ と同じ規則を独立して計算する（figBox に依存しない部分だけ）。
 * willStamp: 下段が無く、切り口の印を紙面左下角の .cstamp として描く場合に true。
 * charaSlots_ 側と同じ帯の下端を使わないと列数の見積もりがずれる。
 */
function charaColsNeeded_(variant, count, hasFoot, willStamp) {
  var spec = CHARA_RING_SPEC[variant] || CHARA_RING_SPEC.c1;
  var rest = Math.max(0, Math.floor(Number(count)) || 0);
  if (rest <= 0) return spec.minCols || spec.cols.length;
  var top = spec.band[0];
  var stampCut = willStamp ? CHARA_STAMP_RESERVE_CQW : 0;
  var bottom = spec.bandH
    ? Math.min(top + spec.bandH, spec.band[1] - (hasFoot === false ? stampCut : CHARA_FOOT_H))
    : (hasFoot === false ? spec.band[1] - stampCut : spec.band[1] - CHARA_FOOT_H);
  var minCols = spec.minCols || spec.cols.length;
  for (var k = minCols; k <= spec.cols.length; k++) {
    if (Math.min(spec.rowH, (bottom - top) / Math.ceil(rest / k) - 1.5) >= MIN_ROW_H) return k;
  }
  return spec.cols.length;
}

/* 位置と傾きの揺らぎ。すべて軸に揃うと「置いただけ」に見えるので seed で崩す */
var SLOT_JITTER_X = 3.5;
var SLOT_JITTER_Y = 2.5;
var SLOT_ROT = 3.4;
/* 紙の端から最低これだけ内側に置く。吹き出しの外側に出す飾り（-2.2cqw ＋ 字の大きさ）が
   紙面外で切れないための逃げ。揺らぎで端に寄っても切れないよう、ここで必ず挟む */
var SLOT_EDGE_CQW = 5;
/* 行の高さの下限。これを割ると長文が輪郭に収まらなくなる（実測で決めた） */
var MIN_ROW_H = 13;
/* 吹き出しは幅のこの倍より縦長にしない。短い文言（実運用は5〜14字）で縦に伸ばしても
   中身が白いまま大きくなるだけで、実ピクセルのインク率は上がらず「大きい割にスカスカ」
   に見える（実測で確認）。余った縦は地の絵とキャラに回す */
var CHARA_BUBBLE_RATIO_MAX = 1.35;

/* 輪郭の形ごとの補正。ギザギザ（rough）は内側に食い込むので使える楕円が
   雲形の 0.70/0.84 = 83% しかなく、同じ箱でも文字が 8.6mm→7.1mm と小さくなった。
   この値でキャラの幅を割り、そのぶん左右の列を広げて読みやすさを案で揃える */
var SHAPE_BOX_COMP = { cloud: 1, rough: 1.14, round: 1.02 };

/** スロットを紙面内に収める。揺らぎを掛けたあとに必ず通す */
function clampSlotX_(cx, w) {
  var half = w / 2;
  var lo = SLOT_EDGE_CQW + half, hi = PAPER_W - SLOT_EDGE_CQW - half;
  if (lo > hi) return PAPER_W / 2;
  return Math.min(hi, Math.max(lo, cx));
}

/* 吹き出しがキャラの枠に食い込んでよい深さ。参考写真も吹き出しがキャラの輪郭に
   重なっているが、深く入ると顔を覆って絵が読めない（実測で 24cqw 食い込み、腕が隠れた）。
   「顔の高さだけ浅く、胴体側は深く許す」案を試したが、8件では必ずどの列も顔の高さに
   行が掛かるため一度も発動せず、暗部（3.4%）も動かなかった。複雑さに見合わないので一定値 */
var SLOT_FIG_BITE_CQW = 7;

/**
 * キャラの枠に深く食い込まないよう幅を詰める。
 * キャラは中央寄り、吹き出しは左右の縁にあるので、内側の辺だけを見る。
 *
 * 縦に重なっていないスロットは詰めない。横だけで判定すると、キャラを下半分に置く案（c2）で
 * 上部の帯まで削られ、文字が下限の 3.2mm まで潰れる（実機相当の再現で確認）。
 * yTop/yBottom はスロットが占める縦の範囲。渡さなければ縦は重なっているものとして扱う。
 */
function fitSlotToFig_(cx, w, fig, yTop, yBottom) {
  if (!fig) return { cx: cx, w: w };
  if (yTop != null && yBottom != null) {
    var fT = fig.cy - fig.h / 2, fB = fig.cy + fig.h / 2;
    // 縦の重なりが無ければキャラを避ける必要がない
    if (Math.min(yBottom, fB) - Math.max(yTop, fT) <= 0) return { cx: cx, w: w };
  }
  var figL = fig.cx - fig.w / 2 + SLOT_FIG_BITE_CQW;
  var figR = fig.cx + fig.w / 2 - SLOT_FIG_BITE_CQW;
  if (figL >= figR) return { cx: cx, w: w };
  var l = cx - w / 2, r = cx + w / 2;
  if (cx <= fig.cx && r > figL) r = Math.max(l + 12, figL);        // 左側のスロット
  else if (cx > fig.cx && l < figR) l = Math.min(r - 12, figR);    // 右側のスロット
  var w2 = r - l;
  return { cx: clampSlotX_(l + w2 / 2, w2), w: w2 };
}

/**
 * 案・件数・下段の有無からスロットを配る。
 * 先頭2件は上帯の角（参考写真の構造）、残りをリングの列に等間隔で配る。
 * 傾きと位置の揺らぎは seed 固定なので、再印刷しても同じ紙面になる。
 */
function charaSlots_(variant, count, hasFoot, seed, ringTop, figBox, fontScale, willStamp) {
  var spec = CHARA_RING_SPEC[variant] || CHARA_RING_SPEC.c1;
  var n = Math.max(0, Math.floor(Number(count)) || 0);
  var rnd = bubbleRand_(Math.abs(Math.floor(Number(seed))) || 1);
  /* 上帯の角にスロットを置くのは止めた。題字・強調句・角の吹き出しが上部の幅を争い、
     「文字を大きく」すると題字が広がって角の吹き出しが逆に小さくなるという矛盾が出た
     （実測で 3.3→2.6cqw と逆転した）。さらに題字の幅を避ける計算が必要で、
     字数によって被る経路が残っていた。帯を素直に積み（上帯 → 題字帯 → リング）、
     吹き出しは全件リングに配る。題字が全幅を使えるので短い商品名でも紙面を埋めやすい */
  var out = [];
  var rest = n;
  if (rest > 0) {
    // 上端は題字の実高から決める。固定値だと短い商品名では題字に被り、
    // 長い商品名では題字とリングの間に帯状の空白が残る（実測で 17cqw 空いた）
    var top = Number(ringTop) > 0 ? Number(ringTop) : spec.band[0];
    /* bandH を持つ案（c2）はリングを上部の帯に閉じ込め、下半分をキャラに明け渡す。
       top より後で計算する（var の巻き上げで undefined を掛けると NaN になる） */
    // willStamp: 下段が無いとき紙面左下角に描く .cstamp と最終行が重ならない余白
    var stampCut = willStamp ? CHARA_STAMP_RESERVE_CQW : 0;
    var bottom = spec.bandH
      ? Math.min(top + spec.bandH, spec.band[1] - (hasFoot === false ? stampCut : CHARA_FOOT_H))
      : (hasFoot === false ? spec.band[1] - stampCut : spec.band[1] - CHARA_FOOT_H);
    /* 列数は件数から決める。1列に詰めると行の高さが潰れて文字が入らなくなる
       （c3 の8件で行が 7.2cqw になり、17字が輪郭から溢れた）。
       行が MIN_ROW_H を保てる最小の列数を使う。仕様の列は優先順に並べてあり、
       minCols で案としての下限を決める（c1/c2 は左右対称が案の骨格なので常に2列、
       c3 は右1列が骨格で、件数が増えたときだけ左の細い列を足す） */
    var minCols = spec.minCols || spec.cols.length;
    var cols = spec.cols.length;
    for (var k = minCols; k <= spec.cols.length; k++) {
      var rh = Math.min(spec.rowH, (bottom - top) / Math.ceil(rest / k) - 1.5);
      if (rh >= MIN_ROW_H) { cols = k; break; }
    }
    // 列ごとの行数。左から順に1件ずつ振るので差は最大1
    var per = [];
    for (var ci = 0; ci < cols; ci++) per.push(Math.floor(rest / cols) + (ci < rest % cols ? 1 : 0));
    var maxRows = Math.max.apply(null, per);
    /* 件数が少ないときは箱を大きくする。上限を固定にすると、リングに1件しか無いのに
       3行ぶんの大きさのまま置かれ、帯の残りが丸ごと空く（実測: 空白の塊 17%）。
       参考写真は8〜9件で埋まっているので、少件数では1枚を大きくして埋めるしかない */
    var few = maxRows <= 1 ? 1.45 : maxRows === 2 ? 1.18 : 1;
    /* 文字の大きさ（--fs）は箱に掛ける。吹き出しの文字は箱から自動算出しているので、
       文字側に --fs を掛けても輪郭を越えるだけで効かない（min() で頭打ちにしていた）。
       箱を伸縮させれば文字も追従する。帯は固定なので、行が詰まっているときは
       上限に当たって伸びない（物理的な限界。そのぶん題字と下段が大きくなる） */
    var fs = Number(fontScale) > 0 ? Number(fontScale) : 1;
    var rowH = Math.min(spec.rowH * few * fs, (bottom - top) / maxRows - 1.5);
    // 行間。縦の揺らぎはこの半分までに抑える。行間を超えて揺らすと隣の行と重なる
    var rowGap = maxRows > 1 ? (bottom - top - maxRows * rowH) / (maxRows - 1) : 0;
    var jy = Math.max(0, Math.min(SLOT_JITTER_Y, rowGap / 2 - 0.5));
    for (var c2 = 0; c2 < cols; c2++) {
      var rows = per[c2];
      /* 互い違い配置のずらし量。列を丸ごと下げるので、最下行が帯から出ない量に抑える。
         行ごとに個別にずらすと隣の行と重なる（実測で c2/4件が重なった） */
      var shift = 0;
      if (spec.stagger && c2 % 2 === 1 && rows > 0) {
        var lastCy = rows === 1 ? top + (bottom - top) * 0.38
          : bottom - rowH / 2;
        var pitch = rows > 1 ? (bottom - top - rowH) / (rows - 1) : (bottom - top - rowH);
        shift = Math.max(0, Math.min(pitch / 2, bottom - rowH / 2 - lastCy));
      }
      /* 幅は列ごとに1回決める。揺らぎを掛けた cx から個別に食い込みを詰めると、
         同じ列でも幅が変わって文字サイズがばらついた（実測 3.6cqw と 4.4cqw が混在）。
         幅を決めたあと、キャラに食い込まない範囲で cx だけ揺らす */
      var wNom = Math.min(spec.cols[c2].w * few * fs, PAPER_W - 2 * SLOT_EDGE_CQW);
      // 列が占める縦の範囲。キャラと縦に重ならない列は幅を詰めない
      var fixed = fitSlotToFig_(clampSlotX_(spec.cols[c2].cx, wNom), wNom, figBox, top, bottom);
      var colW = fixed.w;
      // 揺らぎの範囲: 紙の端と、キャラの食い込み限界の内側
      var jxLo = SLOT_EDGE_CQW + colW / 2, jxHi = PAPER_W - SLOT_EDGE_CQW - colW / 2;
      if (figBox) {
        if (fixed.cx <= figBox.cx) jxHi = Math.min(jxHi, figBox.cx - figBox.w / 2 + SLOT_FIG_BITE_CQW - colW / 2);
        else jxLo = Math.max(jxLo, figBox.cx + figBox.w / 2 - SLOT_FIG_BITE_CQW + colW / 2);
      }
      for (var r = 0; r < rows; r++) {
        // 帯の中で等間隔。1件なら少し上寄り（真ん中だと上下に大きな空きが残る）
        var cy = rows === 1 ? top + (bottom - top) * 0.38
          : top + rowH / 2 + ((bottom - top - rowH) * r) / (rows - 1);
        // 互い違い配置。右列を丸ごと下げると左右で高さが揃わず、
        // 同じ列構成でも一目で別のレイアウトに見える（c1 との差の付け方）
        cy += shift;
        var idx = out.length;
        var jx = fixed.cx + (rnd() - 0.5) * 2 * SLOT_JITTER_X;
        out.push({
          cx: bubbleFmt_(jxLo <= jxHi ? Math.min(jxHi, Math.max(jxLo, jx)) : fixed.cx),
          cy: bubbleFmt_(cy + (rnd() - 0.5) * 2 * jy),
          w: bubbleFmt_(colW),
          // 縦横比の上限を超えると細長い短冊になる
          h: bubbleFmt_(Math.min(rowH, colW * CHARA_BUBBLE_RATIO_MAX)),
          rot: bubbleFmt_((rnd() - 0.5) * 2 * SLOT_ROT),
          // 上のほうが大きい。参考写真も上段の吹き出しが一番大きい
          tier: idx < 3 ? 'sub' : 'small',
        });
      }
    }
  }
  return out;
}

/* 隙間に散らす飾り。参考写真は葉・キラキラ・音符・小さな脇役で埋まっており、
   密度そのものが手作り感を作っている。副次イラストの AI 生成は行わない方針なので、
   自作の記号で代替する。位置はスロットの隙間から計算するので文字には重ならない */
var GAP_DECOR_GLYPHS = ['✦', '♥', '♪', '✧', '✿'];
var GAP_DECOR_MIN_CQW = 6;      // これ未満の隙間には置かない
var GAP_DECOR_SIZE_MIN = 3.4;
var GAP_DECOR_SIZE_MAX = 6.2;

/**
 * スロットの縦の隙間に飾りを置く。スロットは列ごとに並んでいるので、
 * 隣り合う行の間が安全な置き場になる（文字の実位置を知らなくても重ならない）。
 */
function gapDecorHtml_(slots, seed) {
  if (!slots || slots.length < 2) return '';
  var rnd = bubbleRand_((Math.abs(Math.floor(Number(seed))) || 1) + 31337);
  // 列ごとにまとめる（cx が近いものを同じ列とみなす）
  var cols = {};
  slots.forEach(function (sl) {
    var key = Math.round(sl.cx / 12);
    if (!cols[key]) cols[key] = [];
    cols[key].push(sl);
  });
  var out = '';
  Object.keys(cols).forEach(function (k) {
    var list = cols[k].slice().sort(function (a, b) { return a.cy - b.cy; });
    for (var i = 0; i < list.length - 1; i++) {
      var a = list[i], b = list[i + 1];
      var gap = (b.cy - b.h / 2) - (a.cy + a.h / 2);
      if (gap < GAP_DECOR_MIN_CQW) continue;
      var g = GAP_DECOR_GLYPHS[Math.floor(rnd() * GAP_DECOR_GLYPHS.length) % GAP_DECOR_GLYPHS.length];
      var size = GAP_DECOR_SIZE_MIN + rnd() * (GAP_DECOR_SIZE_MAX - GAP_DECOR_SIZE_MIN);
      var cy = (a.cy + a.h / 2 + b.cy - b.h / 2) / 2;
      var cx = a.cx + (rnd() - 0.5) * a.w * 0.5;
      out += '<span class="gd d' + (i % 4) + '" style="left:' + bubbleFmt_(cx) +
        'cqw;top:' + bubbleFmt_(cy) + 'cqw;font-size:' + bubbleFmt_(size) +
        'cqw;transform:translate(-50%,-50%) rotate(' + bubbleFmt_(rnd() * 50 - 25) +
        'deg)">' + g + '</span>';
    }
  });
  return out;
}

/** 箱の縦横比に合わせた viewBox の高さ。極端な比は輪郭が破綻するので挟む */
function bubbleViewH_(box) {
  if (!(box.width > 0) || !(box.height > 0)) return BUBBLE_H;
  return Math.min(300, Math.max(20, BUBBLE_W * box.height / box.width));
}

/* ===== 背景（地の絵）=====
 * CSS のグラデーションで水玉やストライプを敷いても「Webページの背景」に見えるだけで、
 * 参考写真の「クレヨンで描いた木の幹」「川辺の情景」には全く届かなかった（実機評価）。
 * bubblePath_ と同じ方式で、seed 固定の純関数から SVG の絵を組む。
 * 色は --cg（accent 指定時はその色）を currentColor 経由で受ける。
 */

/** 幹の輪郭。まっすぐな矩形ではなく、左右に揺れる帯にして手描きに寄せる */
function trunkPath_(x, w, seed) {
  var rnd = bubbleRand_(seed);
  var steps = 9, d = '';
  var left = [], right = [];
  for (var i = 0; i <= steps; i++) {
    var y = (PAPER_H * i) / steps;
    var j = (rnd() - 0.5) * w * 0.28;
    left.push([bubbleFmt_(x + j), bubbleFmt_(y)]);
    right.push([bubbleFmt_(x + w + (rnd() - 0.5) * w * 0.28), bubbleFmt_(y)]);
  }
  d = 'M' + left[0][0] + ',' + left[0][1];
  for (var a = 1; a <= steps; a++) d += 'L' + left[a][0] + ',' + left[a][1];
  for (var b = steps; b >= 0; b--) d += 'L' + right[b][0] + ',' + right[b][1];
  return d + 'Z';
}

/** 幹の木目。縦に走る短い線を散らす */
function trunkGrain_(x, w, seed) {
  var rnd = bubbleRand_(seed);
  var out = '';
  for (var i = 0; i < 26; i++) {
    var gx = bubbleFmt_(x + 1 + rnd() * (w - 2));
    var gy = bubbleFmt_(rnd() * PAPER_H);
    var gl = bubbleFmt_(3 + rnd() * 9);
    out += '<path d="M' + gx + ',' + gy + ' q' + bubbleFmt_((rnd() - 0.5) * 1.6) + ',' +
      bubbleFmt_(gl / 2) + ' 0,' + gl + '" />';
  }
  return out;
}

/** 葉っぱ1枚。手描きの葉は左右非対称なので制御点をずらす */
function leafPath_(cx, cy, r, rot) {
  var a = (rot * Math.PI) / 180;
  var dx = Math.cos(a) * r, dy = Math.sin(a) * r;
  var px = -Math.sin(a) * r * 0.52, py = Math.cos(a) * r * 0.52;
  return 'M' + bubbleFmt_(cx - dx) + ',' + bubbleFmt_(cy - dy) +
    ' Q' + bubbleFmt_(cx + px) + ',' + bubbleFmt_(cy + py) + ' ' +
    bubbleFmt_(cx + dx) + ',' + bubbleFmt_(cy + dy) +
    ' Q' + bubbleFmt_(cx - px * 0.8) + ',' + bubbleFmt_(cy - py * 0.8) + ' ' +
    bubbleFmt_(cx - dx) + ',' + bubbleFmt_(cy - dy) + 'Z';
}

/** 草の株。地面から生える線を数本 */
function grassTuft_(x, baseY, h, seed) {
  var rnd = bubbleRand_(seed);
  var out = '';
  for (var i = 0; i < 5; i++) {
    var sx = bubbleFmt_(x + (i - 2) * 1.1 + (rnd() - 0.5));
    var tip = bubbleFmt_(x + (i - 2) * 2.4 + (rnd() - 0.5) * 2);
    out += '<path d="M' + sx + ',' + bubbleFmt_(baseY) + ' Q' + sx + ',' +
      bubbleFmt_(baseY - h * 0.6) + ' ' + tip + ',' + bubbleFmt_(baseY - h * (0.7 + rnd() * 0.5)) + '"/>';
  }
  return out;
}

/**
 * 案ごとの地の絵。返すのは .pop の直下に敷く1枚の SVG。
 * 塗りの面積を稼ぐのが目的なので、線画ではなく面で描く。
 */
function charaGroundSvg_(variant, seed, hasScene) {
  var s = Math.abs(Math.floor(Number(seed))) || 1;
  var vb = '0 0 ' + PAPER_W + ' ' + bubbleFmt_(PAPER_H);
  var g = '';
  if (variant === 'c3') {
    // 参考写真#3: 左右にクレヨン質感の幹。ここが色面積の大半を作る
    g += '<g class="bg-trunk">' +
      '<path d="' + trunkPath_(0, 9, s) + '"/>' +
      '<path d="' + trunkPath_(PAPER_W - 9, 9, s + 733) + '"/></g>' +
      '<g class="bg-grain">' + trunkGrain_(0, 9, s + 97) + trunkGrain_(PAPER_W - 9, 9, s + 199) + '</g>';
    g += '<g class="bg-ground"><path d="M0,' + bubbleFmt_(PAPER_H - 12) +
      ' Q' + (PAPER_W / 2) + ',' + bubbleFmt_(PAPER_H - 17) + ' ' + PAPER_W + ',' +
      bubbleFmt_(PAPER_H - 12) + ' L' + PAPER_W + ',' + bubbleFmt_(PAPER_H) +
      ' L0,' + bubbleFmt_(PAPER_H) + 'Z"/></g>';
    g += '<g class="bg-grass">';
    for (var i = 0; i < 7; i++) g += grassTuft_(10 + i * 13, PAPER_H - 12, 7, s + i * 41);
    g += '</g>';
  } else if (variant === 'c2') {
    // 情景の下地: 空の帯・遠くの丘・地面。
    // AI 情景を敷くときは全面の塗り（空・丘）を出さない。情景を隠してしまい、
    // 案ごとの地の差が消えて3案が同じに見える（実測で差分 84.6%→26.5% に落ちた）
    if (!hasScene) {
      g += '<g class="bg-sky"><rect x="0" y="0" width="' + PAPER_W + '" height="' +
        bubbleFmt_(PAPER_H * 0.66) + '"/></g>';
      // 太陽と雲。空が単色だと情景に見えない
      g += '<g class="bg-sun"><circle cx="' + bubbleFmt_(PAPER_W - 14) + '" cy="30" r="9"/></g>';
      g += '<g class="bg-cloud"><ellipse cx="20" cy="26" rx="11" ry="5"/>' +
        '<ellipse cx="28" cy="23" rx="8" ry="4.5"/>' +
        '<ellipse cx="62" cy="18" rx="9" ry="4"/></g>';
      g += '<g class="bg-hill"><path d="M0,' + bubbleFmt_(PAPER_H * 0.62) +
        ' Q25,' + bubbleFmt_(PAPER_H * 0.52) + ' 50,' + bubbleFmt_(PAPER_H * 0.61) +
        ' Q78,' + bubbleFmt_(PAPER_H * 0.7) + ' ' + PAPER_W + ',' + bubbleFmt_(PAPER_H * 0.6) +
        ' L' + PAPER_W + ',' + bubbleFmt_(PAPER_H) + ' L0,' + bubbleFmt_(PAPER_H) + 'Z"/></g>';
    }
    g += '<g class="bg-ground"><path d="M0,' + bubbleFmt_(PAPER_H - 22) +
      ' Q50,' + bubbleFmt_(PAPER_H - 30) + ' ' + PAPER_W + ',' + bubbleFmt_(PAPER_H - 20) +
      ' L' + PAPER_W + ',' + bubbleFmt_(PAPER_H) + ' L0,' + bubbleFmt_(PAPER_H) + 'Z"/></g>';
    g += '<g class="bg-grass">';
    for (var j = 0; j < 9; j++) g += grassTuft_(6 + j * 11, PAPER_H - 21, 9, s + j * 53);
    g += '</g>';
  } else {
    // c1: 上下に色の帯を通し、間に葉を散らす（参考写真#1 の地の作り）。
    // 帯を細くすると色画素率が参考の 1/3 に落ちる（実測）。面で塗るのが要点
    if (!hasScene) {
      g += '<g class="bg-band"><path d="M0,0 L' + PAPER_W + ',0 L' + PAPER_W + ',42 Q50,50 0,42Z"/></g>';
    }
    g += '<g class="bg-ground"><path d="M0,' + bubbleFmt_(PAPER_H - 26) +
      ' Q50,' + bubbleFmt_(PAPER_H - 34) + ' ' + PAPER_W + ',' + bubbleFmt_(PAPER_H - 25) +
      ' L' + PAPER_W + ',' + bubbleFmt_(PAPER_H) + ' L0,' + bubbleFmt_(PAPER_H) + 'Z"/></g>';
    // 紙の縁を色で締める。手描きPOPは縁に枠線や帯があり、白場が続かない
    g += '<g class="bg-edge"><path d="M0,0 L' + PAPER_W + ',0 L' + PAPER_W + ',' +
      bubbleFmt_(PAPER_H) + ' L0,' + bubbleFmt_(PAPER_H) + 'Z"/></g>';
    var rnd = bubbleRand_(s + 313);
    g += '<g class="bg-leaf">';
    for (var k = 0; k < 26; k++) {
      var lx = 4 + rnd() * (PAPER_W - 8), ly = 40 + rnd() * (PAPER_H - 60);
      // 中央（キャラの居場所）は避ける。葉がキャラに重なると絵が濁る
      if (lx > 28 && lx < 72 && ly > 46 && ly < 132) continue;
      g += '<path d="' + leafPath_(lx, ly, 2.6 + rnd() * 3, rnd() * 180) + '"/>';
    }
    g += '</g>';
  }
  return '<svg class="chara-bg" viewBox="' + vb + '" preserveAspectRatio="none" aria-hidden="true">' +
    g + '</svg>';
}

/** AI 生成の情景画像。データURI以外は敷かない（外部URL・javascript: の埋め込みを防ぐ） */
function charaSceneHtml_(f) {
  var src = String(f.背景イラスト || '');
  if (src.indexOf('data:image/') !== 0) return '';
  return '<img class="chara-scene" src="' + escapeHtml(src) + '" alt="">';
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

/**
 * 文字を収めてよい内接楕円の半径（箱の半分に対する比）。
 * bubblePath_ が実際に描くパスを数値サンプリングして測った値
 * （tests/popTemplates.test.js「輪郭の内側に BUBBLE_FIT の楕円が収まる」が検証する）。
 * rough は制御点を内へ引く（bulge 0.72）ぶん深く食い込むので他より小さい。
 */
var BUBBLE_FIT = { cloud: 0.84, rough: 0.7, round: 0.81 };
var BUBBLE_LH = 1.28;              // CSS の line-height と対
var BUBBLE_FS_MIN = 2.4;
/* これ以上は小さくしない下限。ここまで下げても入らない入力は諦めて溢れを許す
   （実運用の吹き出しは5〜14字で、下限に触るのは 8件×17字級の極端な入力だけ） */
var BUBBLE_FS_FLOOR = 1.5;
var BUBBLE_FS_MAX = 7;
var BUBBLE_FS_STEP = 0.1;
var BUBBLE_MAX_LINES = 5;
/* 折り返しの規則。日本語は字数で折ると語の途中で割れる。
   - この字数までは必ず1行にする。短い語を無理に折ると「ビタミ／ン豊富」のように
     必ず割れる（実機で確認）。1行なら幅で頭打ちになるが割れは起きない
   - これを超える長さは複数行を許すが、1行あたり BUBBLE_MIN_PER_LINE 字を下回らない
     （9字なら 5+4 で「水分補給に／ぴったり」と自然に割れる） */
var BUBBLE_ONE_LINE_MAX = 7;
var BUBBLE_MIN_PER_LINE = 4;
/* 楕円の判定に持たせる安全率。word-break:auto-phrase は文節で折るので、
   指定した折返し幅より手前で改行して行数が1行増えることがある */
var BUBBLE_FIT_MARGIN = 0.93;

/**
 * 吹き出しの文字サイズと折返し幅（ともに cqw）を決める。
 *
 * 固定サイズだと、3案でレイアウトが変わって箱の大きさが 22.5×45 から 48×7.5 まで
 * 開いたときに中身がすかすかになる。POP は「遠くから2秒で読ませる」ので、
 * 箱が大きいなら文字も大きくしないと意味がない。
 *
 * 収まり判定は矩形ではなく楕円で行う（輪郭は角丸ではなく丸い塊で、箱の四隅は輪郭の外）。
 * 行数も探索して折返し幅を span に明示するのが要点。ブラウザ任せに「入るだけ詰める」と
 * 横長の箱で文字列が幅いっぱいの1〜2行になり、楕円の細い端に文字が乗ってはみ出す。
 * 行を短く折れば縦に伸びても楕円の太い中央に収まり、結果として字を大きくできる。
 */
function bubbleTextFit_(text, box, shape, extraLines) {
  var n = Math.max(1, String(text == null ? '' : text).length);
  var extra = Math.max(0, Math.floor(Number(extraLines)) || 0);
  var fit = BUBBLE_FIT[shape] || BUBBLE_FIT.round;
  // CSS の padding は差し引かない。padding は文字を端から離すための仕組みで、
  // 実際の制約はこの楕円のほう（二重に引くと箱が横長のとき文字が不必要に小さくなる）
  var a = (box.width / 2) * fit * BUBBLE_FIT_MARGIN;
  var b = (box.height / 2) * fit * BUBBLE_FIT_MARGIN;
  var best = null;
  if (a > 0 && b > 0) {
    for (var f = BUBBLE_FS_MIN; f <= BUBBLE_FS_MAX + 1e-9; f += BUBBLE_FS_STEP) {
      var maxLines = n <= BUBBLE_ONE_LINE_MAX ? 1 : BUBBLE_MAX_LINES;
      for (var L = 1; L <= maxLines; L++) {
        var perLine = Math.ceil(n / L);
        if (perLine < BUBBLE_MIN_PER_LINE && L > 1) continue;
        var w = perLine * f;
        var h = (L + extra) * f * BUBBLE_LH;
        if (w > 2 * a) continue;
        if (Math.pow(w / (2 * a), 2) + Math.pow(h / (2 * b), 2) <= 1) {
          best = { size: f, width: w };
        }
      }
    }
  }
  if (!best && a > 0 && b > 0) {
    // 最小サイズでも入らない極端なケース（8件×17字＝136字など）。
    // 読みやすさより「輪郭から出さない」を優先し、楕円に収まる最小値まで下げる。
    // 溢れた文字は輪郭を跨いで読めなくなるので、小さくなるほうがまだ読める
    for (var f2 = BUBBLE_FS_MIN; f2 >= BUBBLE_FS_FLOOR; f2 -= BUBBLE_FS_STEP) {
      var maxLines2 = n <= BUBBLE_ONE_LINE_MAX ? 1 : BUBBLE_MAX_LINES;
      for (var L2 = 1; L2 <= maxLines2; L2++) {
        var per2 = Math.ceil(n / L2);
        var w2 = per2 * f2, h2 = (L2 + extra) * f2 * BUBBLE_LH;
        if (w2 > 2 * a) continue;
        if (Math.pow(w2 / (2 * a), 2) + Math.pow(h2 / (2 * b), 2) <= 1) { best = { size: f2, width: w2 }; break; }
      }
      if (best) break;
    }
  }
  if (!best) {
    best = { size: BUBBLE_FS_FLOOR, width: Math.max(BUBBLE_FS_FLOOR * 2, 2 * Math.max(a, 1) * 0.7) };
  }
  return { size: Math.round(best.size * 10) / 10, width: Math.round(best.width * 10) / 10 };
}

/** 互換用。文字サイズだけが要るとき（テストと呼び出し側の可読性のため） */
function bubbleFontSize_(text, box, shape) {
  return bubbleTextFit_(text, box, shape).size;
}

/**
 * 箱に合わせて算出した文字サイズを CSS 値にする。
 * --fs は掛けない。文字サイズは箱から算出しており、その箱のほうを charaSlots_ が
 * --fs で伸縮させている。ここでも掛けると二重適用になり輪郭から文字が出る。
 */
function bubbleFontStyle_(size) {
  return size + 'cqw';
}

/**
 * 吹き出し1枚。輪郭 SVG を背面に敷き、文字は span で前面に置く。
 * スロットに絶対配置するので、位置・寸法・傾きも inline style で渡す。
 */
function bubbleBoxHtml_(text, shape, seed, i, words, slot) {
  var s = String(text);
  var box = { width: slot.w, height: slot.h };
  var t = bubbleTextFit_(s, box, shape);
  var pos = 'left:' + bubbleFmt_(slot.cx - slot.w / 2) + 'cqw;' +
    'top:' + bubbleFmt_(slot.cy - slot.h / 2) + 'cqw;' +
    'width:' + bubbleFmt_(slot.w) + 'cqw;height:' + bubbleFmt_(slot.h) + 'cqw;' +
    'transform:rotate(' + slot.rot + 'deg);' +
    'font-size:' + bubbleFontStyle_(t.size);
  return '<div class="b h' + (i % 4) + ' t-' + slot.tier + '" style="' + pos + '">' +
    bubbleSvg_(shape, seed + i * BUBBLE_SEED_STEP, bubbleViewH_(box), box.width) +
    '<span style="max-width:' + t.width + 'cqw">' +
    emphasizeWords_(escapeHtml(s), words) + '</span>' +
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
var DECOR_GLYPHS = ['✦', '♥', '♪', '✧'];

function bubbleDecorHtml_(seed, i) {
  var rnd = bubbleRand_(seed + i * 7919 + 5381);
  var g = DECOR_GLYPHS[Math.floor(rnd() * DECOR_GLYPHS.length) % DECOR_GLYPHS.length];
  // 偶数番は左・奇数番は右の外側へ。上下にずらすと隣の吹き出しの文字に重なる
  var side = i % 2 === 0 ? 'left:-2.2cqw' : 'right:-2.2cqw';
  return '<span class="dc d' + (i % 4) + '" style="' + side +
    ';font-size:' + bubbleFmt_(2.6 + rnd() * 1.4) +
    'cqw;transform:translateY(' + bubbleFmt_(rnd() * 60 - 30) +
    '%) rotate(' + bubbleFmt_(rnd() * 40 - 20) + 'deg)">' + g + '</span>';
}

/* 生産者のひとこと（下段の吹き出し）。CSS 側も同じ寸法で固定する。
   高さを内容任せにすると輪郭の縦横比が毎回変わって viewBox を合わせられず、
   下段の高さも動くので吹き出しの寸法計算まで崩れる（4行のひとことで実際に破綻した）。
   輪郭は variant によらず cloud を使う。ひとことは20字を超える長文になり、
   内側に食い込む rough では 30cqw の高さを取っても最小サイズすら入らない */
var CHARA_QUOTE_W_CQW = 40;
/* CHARA_FOOT_H(下段の外枠) - 2(下端マージン) と揃える。ずれると chara-foot の
   高さと chara-quote の高さが食い違い、雲形の輪郭が縦につぶれて見える */
var CHARA_QUOTE_H_CQW = 26;
var CHARA_QUOTE_SHAPE = 'cloud';

/* ===== 見出しの合成 =====
 * 参考写真の見出しは1本の文字列ではなく「小さい前置き＋極大の強調語＋極大の商品名」の
 * 3段構成で、段ごとに大きさも色も違う（例: みんなだいすき!／あま〜い／とうもろこし!!）。
 * キャッチを小さく1行置くだけでは「ラベル」に見えて「叫び」にならない。
 */
var CHARA_MAIN_FIT_CQW = 90;      // 袋文字は nowrap なので字数×サイズをここに収める
/* 商品名の上限。28 にすると「なし」が 2字で紙面の縦 23%（67mm）を占め、
   参考写真の「梨ちゃん」（約18%）より大きくなる。加えて題字が縦を食うと
   リングと下段の余裕が無くなり、吹き出しの文字が 5mm 台まで落ちた（実測） */
var CHARA_MAIN_CAP = 22;
/* キャラ無しは題字が主役になるので上限を上げる。位置は動かさない（リングの上端が
   題字の実高から計算されるので、大きくすればリングが自動で下がる） */
var CHARA_MAIN_CAP_NOFIG = 30;
var CHARA_LEAD_FIT_CQW = 88;      // 前置き（上帯は全幅を使う）
var CHARA_LEAD_CAP = 5.5;
var CHARA_SHOUT_FIT_CQW = 90;     // 強調句（上帯は全幅を使う）
var CHARA_SHOUT_CAP = 13;
/* 強調句は1行で収める。word-break: auto-phrase は「甘くて美味しい」のような1文節を
   折らないので、2行を前提にサイズを決めると1行のまま帯から溢れる（実機で左右の角の
   吹き出しに被った）。折れる保証が無いものは1行で計算する */
var CHARA_SHOUT_MAX_LINES = 1;
/* キャッチからこの長さまでを「強調句」として切り出す。これを超える分は前置きに回す */
var CHARA_SHOUT_MAX_LEN = 6;

/* 袋文字のフチが左右に張り出す量（cqw）。-webkit-text-stroke は font-size ではなく
   絶対値で指定しているので、字数に関係なく一定量が横に足される。
   これを引かないと帯の幅を超え、上帯の題字が角の吹き出しに被る（実機で確認） */
var OUTLINE_BLEED_CQW = 4;

/**
 * 見出しの1段のサイズ（cqw）。
 * 文字サイズ調整（fontScale）はここで掛ける。CSS の var(--fs) で後掛けすると、
 * JS が計算した幾何（題字の幅・帯の高さ・スロットの位置）と食い違い、
 * 「大きめ」で題字が角の吹き出しに被る。キャラ型は座標を全部 JS で決めているので、
 * 拡大縮小も JS 側で完結させる。幅の上限（fit）は拡大後も守る。
 */
function charaFit_(text, cap, fit, outlined, fontScale) {
  var n = Math.max(1, String(text == null ? '' : text).length);
  var room = outlined ? fit - OUTLINE_BLEED_CQW : fit;
  var fs = Number(fontScale) > 0 ? Number(fontScale) : 1;
  // 切り上げると 字数×サイズ が上限を超えるので必ず切り捨てる
  return Math.floor(Math.min(cap * fs, Math.max(2, room) / n) * 10) / 10;
}

/**
 * キャッチを「前置き」と「強調句」に割る。
 * 前置きは小さく黒、強調句は極大で色を付ける（参考写真の「あま〜い」に相当）。
 * 区切りは句読点・感嘆符・空白を優先し、無ければ末尾から CHARA_SHOUT_MAX_LEN 字を取る。
 */
function splitCatch_(text) {
  var raw = String(text == null ? '' : text);
  // 手動改行があればそれを最優先で使う。3案画面は「改行したい所で Enter」を提供しており、
  // ユーザーが決めた区切りを勝手な推測で上書きしてはいけない。
  // 最終行を強調句、その手前をまとめて前置きにする
  if (/\r?\n/.test(raw)) {
    var lines = raw.split(/\r?\n/).map(function (x) { return x.trim(); })
      .filter(function (x) { return x !== ''; });
    if (lines.length >= 2) {
      return { lead: lines.slice(0, -1).join('\n'), shout: lines[lines.length - 1] };
    }
    if (lines.length === 1) return { lead: '', shout: lines[0] };
    return { lead: '', shout: '' };
  }
  var s = raw.trim();
  if (!s) return { lead: '', shout: '' };
  if (s.length <= CHARA_SHOUT_MAX_LEN) return { lead: '', shout: s };
  // 区切り記号があればそこで割る（最後の区切りを使う。前置きが長いほうが自然）
  var m = /^(.*[。、!！?？♪…・ ])(.+)$/.exec(s);
  if (m && m[2].length <= CHARA_SHOUT_MAX_LEN * 2) {
    return { lead: m[1].trim(), shout: m[2].trim() };
  }
  // 区切りが無ければ割らない。字数で機械的に切ると語の途中で割れる
  // （「みんなだいすき!」が「みん」＋「なだいすき!」になった）
  return { lead: '', shout: s };
}

/* 袋文字の行の高さ（font-size に対する倍率）。line-height 1.02 ＋ フチの張り出し */
var OUTLINE_LINE_H = 1.02;
var OUTLINE_BLEED_V_CQW = 2.4;

/** 題字帯の下端。リングの上端をここから決める */
function titleBottom_(size) {
  return CHARA_TITLE_TOP + size * OUTLINE_LINE_H + OUTLINE_BLEED_V_CQW;
}

/** 袋文字1段。-webkit-text-stroke は1本しか引けないので同じ文字を3枚重ねる（設計書 §4.3） */
/* サイズに var(--fs) は掛けない。charaFit_ が JS 側で掛けている（幾何と揃えるため） */
function outlinedHtml_(cls, text, size) {
  var e = escapeHtml(text);
  return '<div class="' + cls + '" style="font-size:' + size + 'cqw">' +
    '<span class="o3">' + e + '</span><span class="o2">' + e + '</span>' +
    '<span class="o1">' + e + '</span></div>';
}

/* 吹き出しがこの件数以下なら、キャラを大きくして紙面を埋める。
   参考写真は8〜9件で埋まっているので、少件数では主役を大きくするしかない */
var CHARA_FIG_FEW_COUNT = 4;
var CHARA_FIG_FEW_SCALE = 1.08;

/**
 * キャラを置く枠。スロットの食い込み判定と描画で同じ値を使う。
 *
 * 文字サイズ調整（fontScale）ではキャラを逆向きに伸縮させる。吹き出しの列幅は
 * キャラの食い込み制限で決まるので、キャラを縮めないと「大きめ」にしても
 * 文字が大きくならない（実測で 4.3→4.4cqw しか動かなかった）。
 * 「文字を大きく」＝文字に場所を譲る、という素直な対応にする。
 */
function charaFigRect_(variant, bubbleCount, fontScale, cols) {
  var spec = CHARA_RING_SPEC[variant] || CHARA_RING_SPEC.c1;
  var wide = Number(cols) > (spec.minCols || spec.cols.length);
  var b = (wide && CHARA_FIG_BOX_WIDE[variant])
    || CHARA_FIG_BOX[variant] || CHARA_FIG_BOX.c1;
  var k = Number(bubbleCount) <= CHARA_FIG_FEW_COUNT ? CHARA_FIG_FEW_SCALE : 1;
  var fs = Number(fontScale) > 0 ? Number(fontScale) : 1;
  var inv = Math.min(1.18, Math.max(0.85, 1 / fs));
  /* 輪郭の形の補正はキャラ側に掛ける。列の幅を決めているのはキャラの食い込み制限なので、
     箱の幅を広げても制限に吸収されて効かない（実測で 32.3cqw のまま動かなかった） */
  var comp = SHAPE_BOX_COMP[CHARACTER_SHAPES[variant]] || 1;
  var w = Math.min((b.w / comp) * k * inv, PAPER_W - 4);
  /* 高さは「下端が紙面の内側に入る」条件で決める。
     PAPER_H - cy + h/2 - 2 という式にしていたため下端が紙面を 0.3cqw 超えていた
     （中心を動かさない前提なら上限は 2 * (PAPER_H - 2 - cy)） */
  var h = Math.min(b.h * k * inv, 2 * (PAPER_H - 2 - b.cy), 2 * (b.cy - 2));
  return { cx: Math.max(2 + w / 2, b.cx), cy: b.cy, w: w, h: h };
}

/** キャラ画像。データURI以外は描かない（外部URL・javascript: の埋め込みを防ぐ） */
function charaFigHtml_(f, variant, bubbleCount, fontScale, cols) {
  var src = String(f.キャライラスト || '');
  if (src.indexOf('data:image/') !== 0) return '';
  var r = charaFigRect_(variant, bubbleCount, fontScale, cols);
  return '<div class="chara-mid" style="left:' + bubbleFmt_(r.cx - r.w / 2) + 'cqw;top:' +
    bubbleFmt_(r.cy - r.h / 2) + 'cqw;width:' + bubbleFmt_(r.w) + 'cqw;height:' +
    bubbleFmt_(r.h) + 'cqw"><img class="chara-fig" src="' + escapeHtml(src) + '" alt=""></div>';
}

/**
 * キャラクター型（A4）。紙面をレイヤーとして重ねる:
 *   地の絵 → AI情景 → 吹き出しのスロット → キャラ → 見出し → 下段
 * グリッドではなく絶対配置にした理由は CHARA_SLOTS のコメントを参照。
 */
function renderCharacter_(c) {
  var f = c.fields || {};
  var v = CHARACTER_SHAPES[c.variant] ? c.variant : 'c1';
  var shape = CHARACTER_SHAPES[v];
  var seed = Math.abs(Math.floor(Number(c.roughSeed))) || 1;
  /* キャッチは吹き出しを含む fields から「原文の語彙を保って」抜くので、
     構造的に必ず吹き出しの部分文字列になる（実機の3案すべてで
     「ジューシー」「水分補給にぴったり」「ビタミン豊富」が見出しと吹き出しに二重に出た）。
     キャッチのほうが大きく出るので、重複する吹き出しを落とす。
     文言は見出しとして残るため紙面から情報は失われない */
  var catchText = String(c.catch == null ? '' : c.catch).replace(/\s+/g, '');
  var list = (Array.isArray(f.吹き出し) ? f.吹き出し : [])
    .map(function (s) { return typeof s === 'string' ? s.trim() : ''; })
    .filter(function (s) { return s !== ''; })
    .filter(function (s) {
      if (!catchText) return true;
      var bare = s.replace(/\s+/g, '');
      return catchText.indexOf(bare) < 0 && bare.indexOf(catchText) < 0;
    });
  var words = Array.isArray(f.強調語) ? f.強調語 : [];
  // 下段（ひとこと/価格）が出るかどうかは、キャッチの分割やキャラの枠より前に決まる。
  // ここで先に確定させ、列数・スロットの両方に同じ値を渡す（食い違うと計算がずれる）
  var hasFoot = !!(stripQuotes_(f.生産者のひとこと) || shelfPriceHtml_(f.価格));
  var badgeText = (c.catchAngle && adjustOf_(c).badge !== false) ? escapeHtml(c.catchAngle) : '';
  // 下段が無いとき、切り口は紙面左下角の .cstamp（固定位置）として描く。
  // リングの最終行がそこに重ならないよう、列数・スロットの計算に伝える
  var willStamp = !hasFoot && !!badgeText;
  // 列数 → キャラの枠 → スロット の順に決める。キャラの幅が列の幅を決めるので、
  // 列数を先に知っておく必要がある（c3 は列が増えるときキャラを右に寄せて細くする）
  var colsNeeded = charaColsNeeded_(v, list.length, hasFoot, willStamp);
  var fig = charaFigHtml_(f, v, list.length, c.fontScale, colsNeeded);

  var q = stripQuotes_(f.生産者のひとこと);
  var who = f.生産者 ? escapeHtml(f.生産者) : '生産者';
  var qbox = { side: 0, width: CHARA_QUOTE_W_CQW, height: CHARA_QUOTE_H_CQW };
  // 署名（— ○○より）は display:block で必ず別行になるので、その1行ぶんを字数に足す
  var qt = q ? bubbleTextFit_(q + '「」', qbox, CHARA_QUOTE_SHAPE, 1) : null;
  var quote = q
    ? '<div class="chara-quote" style="font-size:' + bubbleFontStyle_(qt.size) + '">' +
      bubbleSvg_(CHARA_QUOTE_SHAPE, seed + 7919, bubbleViewH_(qbox), qbox.width) +
      '<span style="max-width:' + qt.width + 'cqw">「' + emphasizeWords_(escapeHtml(q), words) +
      '」<i>— ' + who + 'より</i></span></div>'
    : '';
  var price = shelfPriceHtml_(f.価格);
  var badge = hasFoot && badgeText ? '<span class="cbadge">' + badgeText + '</span>' : '';
  var stamp = !hasFoot && badgeText ? '<span class="cstamp">' + badgeText + '</span>' : '';

  // 見出しは2帯に分ける。上帯（前置き＋強調句）は幅を狭めて角の吹き出しを避け、
  // 題字帯（商品名の袋文字）だけが全幅を使う
  var cut = splitCatch_(c.catch);
  var name = String(f.商品名 || '');
  var lead = '';
  if (cut.lead) {
    lead += '<div class="lead" style="font-size:' +
      charaFit_(cut.lead, CHARA_LEAD_CAP, CHARA_LEAD_FIT_CQW) + 'cqw">' +
      nl2brHtml_(cut.lead) + '</div>';
  }
  var shoutSize = 0;
  if (cut.shout) {
    // 強調句も題字と同じ理由で調整を掛けない（上帯が伸びると本文が縮む）
    shoutSize = charaFit_(cut.shout, CHARA_SHOUT_CAP, CHARA_SHOUT_FIT_CQW, true);
    lead += outlinedHtml_('shout', cut.shout, shoutSize);
  }
  /* 帯は上から順に高さが決まる: 上帯（前置き＋強調句）→ 題字帯 → リング。
     固定位置にすると、字数で変わる各帯の高さと食い違って要素が被る。
     前置きが無い案（短いキャッチで splitCatch_ が割らなかった場合）でも
     前置き1行ぶんの高さは必ず確保する。3案は互いを見ずに独立描画するため、
     前置きの有無で題字位置がずれると3案を並べたとき「なし」の高さが
     不揃いに見える（2026-08-24 実機で確認：ジューシーのみの案だけ題字が上に寄った） */
  var leadH = 0;
  if (cut.shout) {
    leadH += charaFit_(cut.lead || '　', CHARA_LEAD_CAP, CHARA_LEAD_FIT_CQW) * 1.15;
    leadH += shoutSize * OUTLINE_LINE_H + OUTLINE_BLEED_V_CQW;
  }
  var titleTop = leadH > 0 ? CHARA_LEAD_TOP + leadH + 1 : CHARA_TITLE_TOP;
  // 題字は全幅を使わない。左右の角に吹き出しを置くため（参考写真#3 と同じ構造）
  /* 題字と強調句には文字サイズ調整を掛けない。題字が伸びると帯を食ってリングが縮み、
     「大きめ」にしたのに吹き出しの箱が縦に縮んで文字が小さくなる（実測 29.3x26.3 →
     32.3x23.6 で 11字の文言が 3.9→3.8cqw に落ちた）。題字は既に上限まで大きいので、
     調整は本文（吹き出し）と下段に効かせる */
  var titleSize = name
    ? charaFit_(name, fig ? CHARA_MAIN_CAP : CHARA_MAIN_CAP_NOFIG, CHARA_TITLE_W_MAX, true)
    : 0;
  var title = name ? outlinedHtml_('main', name, titleSize) : '';
  var titleH = name ? titleSize * OUTLINE_LINE_H + OUTLINE_BLEED_V_CQW : 0;
  // 題字の真下からリングを始める。空白の帯を残さないため
  var ringTop = name ? titleTop + titleH + 2 : CHARA_RING_TOP;

  // キャラがあるときだけ食い込みを制限する（無ければ吹き出しが中央まで使える）
  var figRect = fig ? charaFigRect_(v, list.length, c.fontScale, colsNeeded) : null;
  var slots = charaSlots_(v, list.length, hasFoot, seed, ringTop, figRect, c.fontScale, willStamp);
  var bubbles = list.slice(0, slots.length).map(function (s, i) {
    return bubbleBoxHtml_(s, shape, seed, i, words, slots[i]);
  }).join('');


  return [
    '<div class="pop chara ' + v + ' ' + themeClass_(c) + accentClass_(c) + frameClass_(c) +
      (fig ? '' : ' nofig') + (list.length ? '' : ' nobubbles') +
      (hasFoot ? '' : ' nofoot') + '"' + fsStyle_(c) + '>',
    charaSceneHtml_(f),
    charaGroundSvg_(v, seed, !!charaSceneHtml_(f)),
    stamp,
    fig,
    '<div class="chara-ring">' + bubbles + gapDecorHtml_(slots, seed) + '</div>',
    lead ? '<div class="chara-lead">' + lead + '</div>' : '',
    title ? '<div class="chara-title" style="top:' + bubbleFmt_(titleTop) + 'cqw">' +
      title + '</div>' : '',
    // 下段は「ひとこと｜切り口＋価格」の2列。1列に並べて折り返させると
    // 下段の高さが宣言（CHARA_FOOT_H）を超え、リングの計算とずれて最下段の
    // 吹き出しに重なる（実測で 26cqw の想定が 34.8cqw に膨らんだ）
    hasFoot
      ? '<div class="chara-foot">' + quote +
        ((badge || price) ? '<div class="chara-foot-r">' + badge + (price || '') + '</div>' : '') +
        '</div>'
      : '',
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
  module.exports = { renderPop, escapeHtml, bubblePath_, bubbleSvg_, bubbleFontSize_,
    charaSlots_, splitCatch_, charaGroundSvg_, CHARA_RING_SPEC };
}
