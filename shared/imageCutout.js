/**
 * 似顔絵の白背景切り抜き（純粋関数・Node テスト可能）
 * 画像の四辺を起点にフラッドフィルし、端に連結した「ほぼ白」領域だけを透明化する。
 * 端連結方式なので、人物内部の白（歯・白い服・帽子）は消えない。
 * 生成プロンプトが「背景は白一色」のため、既存登録済みイラストにもそのまま適用できる。
 * 仕上げに人物の周囲へステッカー風の白フチを付ける。淡い水彩の顔（ほぼ白）が
 * クリーム色の紙に直接載ると溶けて見辛いため、白フチで人物と紙を分離する。
 */

/* 水彩のにじみを拾えるようやや緩め。R,G,B すべてこの値以上を「ほぼ白」とみなす */
var CUTOUT_WHITE_MIN = 235;
/* 白フチの太さ（画像短辺に対する比率） */
var CUTOUT_OUTLINE_RATIO = 0.035;

/**
 * img: ImageData 互換 {data: Uint8ClampedArray(RGBA), width, height}。破壊的に書き換えて返す
 * opts.outline: false で白フチを付けない（擬人化キャラは黒い輪郭線があるため不要）。未指定は付ける
 */
function cutoutWhiteBackground(img, opts) {
  var w = img.width, h = img.height, d = img.data;
  var visited = new Uint8Array(w * h);
  var stack = [];
  function push(x, y) {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    var i = y * w + x;
    if (visited[i]) return;
    var o = i * 4;
    if (d[o] < CUTOUT_WHITE_MIN || d[o + 1] < CUTOUT_WHITE_MIN || d[o + 2] < CUTOUT_WHITE_MIN) return;
    visited[i] = 1;
    stack.push(i);
  }
  for (var x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (var y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) {
    var i = stack.pop();
    d[i * 4 + 3] = 0;
    var cx = i % w, cy = (i - cx) / w;
    push(cx + 1, cy); push(cx - 1, cy); push(cx, cy + 1); push(cx, cy - 1);
  }
  if (!opts || opts.outline !== false) addStickerOutline_(img);
  return img;
}

/** 人物（不透明部分）の外側を白で縁取る。透明化された背景側だけを塗るので人物は変えない */
function addStickerOutline_(img) {
  var w = img.width, h = img.height, d = img.data;
  var r = Math.max(1, Math.round(Math.min(w, h) * CUTOUT_OUTLINE_RATIO));
  // 透明画素に隣接する不透明画素を初期フロンティアにして、r 周ぶん外側へ白を広げる
  var frontier = [];
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      var i = y * w + x;
      if (d[i * 4 + 3] === 0) continue;
      if ((x > 0 && d[(i - 1) * 4 + 3] === 0) || (x < w - 1 && d[(i + 1) * 4 + 3] === 0) ||
          (y > 0 && d[(i - w) * 4 + 3] === 0) || (y < h - 1 && d[(i + w) * 4 + 3] === 0)) {
        frontier.push(i);
      }
    }
  }
  for (var step = 0; step < r && frontier.length; step++) {
    var next = [];
    for (var k = 0; k < frontier.length; k++) {
      var f = frontier[k], fx = f % w, fy = (f - fx) / w;
      var nb = [];
      if (fx > 0) nb.push(f - 1);
      if (fx < w - 1) nb.push(f + 1);
      if (fy > 0) nb.push(f - w);
      if (fy < h - 1) nb.push(f + w);
      for (var m = 0; m < nb.length; m++) {
        var n = nb[m], o = n * 4;
        if (d[o + 3] !== 0) continue;
        d[o] = 255; d[o + 1] = 255; d[o + 2] = 255; d[o + 3] = 255;
        next.push(n);
      }
    }
    frontier = next;
  }
}

/* トリム判定のアルファ下限。切り抜きのにじみ（ごく薄い画素）を拾うと余白が残る */
var TRIM_ALPHA_MIN = 8;

/**
 * 不透明部分を囲む最小の矩形を返す（完全に透明なら null）。
 *
 * 切り抜き後も「透明になった余白」は画像の一部として残るため、
 * CSS の object-fit: contain は絵ではなく余白込みの画像枠を基準に縮小する。
 * AI が大きなキャンバスに小さく描くと、そのぶんPOP上でも小さく表示されてしまう。
 * この矩形で切り出してから使うことで、絵そのものを基準に収められる。
 */
function opaqueBounds(img) {
  var w = img.width, h = img.height, d = img.data;
  var minX = w, minY = h, maxX = -1, maxY = -1;
  for (var y = 0; y < h; y++) {
    for (var x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] < TRIM_ALPHA_MIN) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

if (typeof module !== 'undefined') {
  module.exports = { cutoutWhiteBackground, opaqueBounds };
}
