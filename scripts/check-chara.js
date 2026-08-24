/**
 * キャラクター型POP のレイアウトを A4実寸で機械検査する。
 *
 *   node scripts/preview-chara.js && node scripts/check-chara.js
 *
 * preview-chara.js が出す 59 ケースを headless Chromium で開き、破綻（はみ出し・
 * 文字の輪郭超過）に加えて「魅力があるか」側の指標も測る。
 * 2026-08-22 の実機フィードバックで、破綻ゼロでも「案3つの違いが分からない」
 * 「キャラが小さい」「下が空く」と評価された。破綻検査だけでは足りない。
 *
 * 測る指標:
 *   - キャラ占有率  … 紙面に対する実描画部分の面積比。トリムや列幅が効かないと落ちる
 *   - 吹き出し列の充填率 … 列の高さのうち吹き出しが占める割合。低いと紙面が空いて見える
 *   - 3案の差分量  … 同じ内容を c1/c2/c3 で描いたときの占有マップの不一致セル率
 *
 * playwright は本番依存ではないので package.json には入れていない。
 * 見つからない場合は PLAYWRIGHT_ROOT に playwright のパスを渡す。
 */
const path = require('path');

function loadPlaywright() {
  const tries = [];
  if (process.env.PLAYWRIGHT_ROOT) tries.push(process.env.PLAYWRIGHT_ROOT);
  tries.push('playwright');
  try {
    const root = require('child_process').execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] });
    tries.push(path.join(root.toString().trim(), 'playwright'));
  } catch (e) { /* npm が無い環境は無視 */ }
  for (const t of tries) {
    try { return require(t); } catch (e) { /* 次を試す */ }
  }
  throw new Error('playwright が見つかりません。npm i -D playwright するか、\n' +
    '  PLAYWRIGHT_ROOT=/path/to/playwright node scripts/check-chara.js\n' +
    'のように場所を渡してください。');
}

/* 占有マップの解像度。A4 の縦横比に合わせる（細かくしても判定は変わらない） */
const GRID_X = 20, GRID_Y = 28;
/* 実ピクセルで色面積率を測るケース。全ケースを撮ると遅いので代表だけ */
const PIXEL_TARGETS = [
  'c1 / 実運用（短文4件・価格空・ひとこと空）',
  'c2 / 実運用（短文4件・価格空・ひとこと空）',
  'c3 / 実運用（短文4件・価格空・ひとこと空）',
  'c1 / 参考写真#3 相当（8件×長文）',
  'c2 / 参考写真#3 相当（8件×長文）',
  'c3 / 参考写真#3 相当（8件×長文）'];

async function main() {
  const { chromium } = loadPlaywright();
  const file = 'file://' + path.join(process.env.PREVIEW_OUT ||
    path.join(require('os').tmpdir(), 'hureai-preview'), 'chara.html');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  await page.goto(file);
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  await page.waitForTimeout(500);

  const cases = await page.evaluate(({ GRID_X, GRID_Y }) => {
    /* 要素が紙面のどのセルを占めるかを塗る。0=空 1=吹き出し 2=キャラ 3=見出し/下段 */
    function paint(map, popRect, rect, kind) {
      const x0 = Math.max(0, Math.floor((rect.left - popRect.left) / popRect.width * GRID_X));
      const x1 = Math.min(GRID_X - 1, Math.ceil((rect.right - popRect.left) / popRect.width * GRID_X) - 1);
      const y0 = Math.max(0, Math.floor((rect.top - popRect.top) / popRect.height * GRID_Y));
      const y1 = Math.min(GRID_Y - 1, Math.ceil((rect.bottom - popRect.top) / popRect.height * GRID_Y) - 1);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) map[y * GRID_X + x] = kind;
    }
    return [...document.querySelectorAll('.case')].map((cs) => {
      const pop = cs.querySelector('.pop.chara');
      const pr = pop.getBoundingClientRect();
      const issues = [];
      if (pop.scrollWidth > pop.clientWidth + 1) issues.push('横はみ出し');
      if (pop.scrollHeight > pop.clientHeight + 1) issues.push('縦はみ出し');

      /* scrollWidth/scrollHeight は絶対配置＋overflow:hidden の要素が紙面外へ出ても
         増えないので、はみ出しを見逃す（価格が下端で切れているのに OK と出た）。
         主要な要素の箱が紙面の内側にあるかを直接見る */
      [['.chara-lead', '上帯'], ['.chara-title', '題字'], ['.chara-foot', '下段'],
       ['.cstamp', '切り口の印'], ['.chara-mid', 'キャラ']].forEach(([sel, name]) => {
        const e = pop.querySelector(sel);
        if (!e) return;
        const r = e.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return;
        if (r.left < pr.left - 1) issues.push(name + 'が紙面の左に出る');
        if (r.right > pr.right + 1) issues.push(name + 'が紙面の右に出る');
        if (r.top < pr.top - 1) issues.push(name + 'が紙面の上に出る');
        if (r.bottom > pr.bottom + 1) issues.push(name + 'が紙面の下に出る');
      });

      /* 吹き出し同士の重なり。グリッドをやめて絶対配置にしたので、
         「重ならない」保証が構造から消えた。ここで機械的に担保する。
         輪郭は箱から少し膨らむので、箱同士が少しでも重なったら NG とする */
      const boxes = [...pop.querySelectorAll('.chara-ring .b')].map((e) => e.getBoundingClientRect());
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b2 = boxes[j];
          const ox = Math.min(a.right, b2.right) - Math.max(a.left, b2.left);
          const oy = Math.min(a.bottom, b2.bottom) - Math.max(a.top, b2.top);
          if (ox > 1 && oy > 1) {
            const share = (ox * oy) / Math.min(a.width * a.height, b2.width * b2.height);
            issues.push('吹き出し#' + i + 'と#' + j + 'が重なる(' + Math.round(100 * share) + '%)');
          }
        }
      }

      /* 下段の実高が宣言（CHARA_FOOT_H = 26cqw）を超えていないか。
         超えるとリングの計算（下段のぶん詰める）とずれて最下段の吹き出しに重なる。
         実測で 26cqw の想定が 34.8cqw に膨らみ、価格が重なっていた */
      const foot = pop.querySelector('.chara-foot');
      if (foot) {
        const cqw = pr.width / 100;
        const fr = foot.getBoundingClientRect();
        if (fr.height / cqw > 26.5) {
          issues.push('下段が ' + (fr.height / cqw).toFixed(1) + 'cqw に膨らむ（宣言は26）');
        }
        foot.querySelectorAll(':scope > *').forEach((e, i) => {
          const r = e.getBoundingClientRect();
          if (r.height < 1) return;
          if (r.bottom > fr.bottom + 1 || r.top < fr.top - 1) {
            issues.push('下段の要素#' + i + '(' + e.className + ')が下段の箱から出る');
          }
          if (r.right > fr.right + 1 || r.left < fr.left - 1) {
            issues.push('下段の要素#' + i + '(' + e.className + ')が下段の幅を超える');
          }
        });
        /* 下段が最下段の吹き出しに重なっていないか */
        boxes.forEach((b2, i) => {
          const ox = Math.min(fr.right, b2.right) - Math.max(fr.left, b2.left);
          const oy = Math.min(fr.bottom, b2.bottom) - Math.max(fr.top, b2.top);
          if (ox > 2 && oy > 2) issues.push('下段が吹き出し#' + i + 'に被る');
        });
      }

      const map = new Array(GRID_X * GRID_Y).fill(0);
      ['.chara-head', '.chara-foot'].forEach((sel) => {
        const e = pop.querySelector(sel);
        if (e) paint(map, pr, e.getBoundingClientRect(), 3);
      });

      /* キャラの実描画寸法。object-fit で contain / cover のどちらかが効く */
      const fig = pop.querySelector('.chara-fig');
      let figArea = 0, figW = 0;
      if (fig && fig.naturalWidth) {
        const fr = fig.getBoundingClientRect();
        const fit = getComputedStyle(fig).objectFit;
        const s = fit === 'cover'
          ? Math.max(fr.width / fig.naturalWidth, fr.height / fig.naturalHeight)
          : Math.min(fr.width / fig.naturalWidth, fr.height / fig.naturalHeight);
        /* cover は箱からはみ出た分が切り取られるので、見えるのは箱の範囲だけ */
        const w = Math.min(fr.width, fig.naturalWidth * s);
        const h = Math.min(fr.height, fig.naturalHeight * s);
        figW = w; figArea = w * h;
        const cx = fr.left + fr.width / 2;
        paint(map, pr, { left: cx - w / 2, right: cx + w / 2, top: fr.top, bottom: fr.top + h }, 2);
      }

      pop.querySelectorAll('.chara-ring .b, .chara-quote').forEach((b, i) => {
        const br = b.getBoundingClientRect();
        const sp = b.querySelector('span:not(.dc)');
        const spr = sp && sp.getBoundingClientRect();
        if (spr && spr.height > br.height + 2) issues.push('#' + i + ' 文字が箱を超える');
        if (br.right > pr.right + 1 || br.left < pr.left - 1) issues.push('#' + i + ' POP外');
        /* 輪郭は角丸ではなく丸い塊なので、箱に収まっていても四隅は輪郭の外に出る。
           判定はブロックの外接矩形ではなく Range で取った**行ごとの矩形**で行う
           （ブロックだと最終行の空きまで含んでしまい、実際は出ていない文字を NG にする）。
           行矩形も行送りぶん上下に余裕があるので、その分だけ内側に詰めて見る */
        const svg = b.querySelector('svg.bsvg');
        const pathEl = svg && svg.querySelector('path');
        if (pathEl && sp && sp.textContent.trim()) {
          const sr = svg.getBoundingClientRect();
          const vb = svg.viewBox.baseVal;
          const toUser = (cx, cy) => {
            const pt = svg.createSVGPoint();
            pt.x = vb.x + (cx - sr.left) / sr.width * vb.width;
            pt.y = vb.y + (cy - sr.top) / sr.height * vb.height;
            return pt;
          };
          const range = document.createRange();
          range.selectNodeContents(sp);
          let out = 0;
          [...range.getClientRects()].forEach((lr) => {
            if (lr.width < 1 || lr.height < 1) return;
            const inset = lr.height * 0.14;   // 行送りぶんの余白を落として字面に寄せる
            const top = lr.top + inset, bot = lr.bottom - inset;
            [[lr.left, top], [lr.right, top], [lr.left, bot], [lr.right, bot]]
              .forEach(([x, y]) => { if (!pathEl.isPointInFill(toUser(x, y))) out++; });
          });
          if (out) issues.push('#' + i + ' 文字が輪郭の外にはみ出す(' + out + '点)');
        }
        if (b.classList.contains('b')) paint(map, pr, br, 1);
      });

      /* 見出しと吹き出しの重なり。題字帯は全幅を使うので上帯の角と衝突しやすい */
      ['.chara-lead', '.chara-title'].forEach((sel) => {
        const h = pop.querySelector(sel);
        if (!h) return;
        const hr = h.getBoundingClientRect();
        boxes.forEach((b2, i) => {
          const ox = Math.min(hr.right, b2.right) - Math.max(hr.left, b2.left);
          const oy = Math.min(hr.bottom, b2.bottom) - Math.max(hr.top, b2.top);
          if (ox > 2 && oy > 2) issues.push(sel + ' が吹き出し#' + i + 'に被る');
        });
      });

      /* 飾りが紙面の外で切れていないか（外側の余白に逃がしている都合で端に近い） */
      pop.querySelectorAll('.chara .dc').forEach((d, i) => {
        const dr = d.getBoundingClientRect();
        if (dr.width < 1) return;
        if (dr.left < pr.left - 0.5 || dr.right > pr.right + 0.5) {
          issues.push('飾り#' + i + ' が紙面外で切れる');
        }
      });

      /* 吹き出し列の充填率: 列の高さのうち吹き出し＋間隔が占める割合 */
      /* 吹き出しが紙面の縦をどれだけ使っているか。低いと上か下が丸ごと空く */
      let fill = null;
      const ring = [...pop.querySelectorAll('.chara-ring .b')].map((e) => e.getBoundingClientRect());
      if (ring.length) {
        const top = Math.min(...ring.map((k) => k.top)), bot = Math.max(...ring.map((k) => k.bottom));
        fill = pr.height > 0 ? (bot - top) / pr.height : null;
      }

      return {
        label: cs.dataset.label,
        issues,
        figPct: +(100 * figW / pr.width).toFixed(1),
        figAreaPct: +(100 * figArea / (pr.width * pr.height)).toFixed(1),
        fillPct: fill === null ? null : +(100 * fill).toFixed(1),
        inkPct: +(100 * map.filter((c) => c !== 0).length / map.length).toFixed(1),
        map: map.join(''),
      };
    });
  }, { GRID_X, GRID_Y });
  /* 実ピクセルでの賑やかさ。要素の箱を数える占有マップと違い、
     「白い吹き出しが大きいだけ」を密度として数えてしまう誤差が無い。
     紙の地の色に対して差のある画素＝インクが乗っている画素とみなす */
  const shots = [];
  for (const label of PIXEL_TARGETS) {
    const el = await page.$('.case[data-label="' + label + '"] .pop.chara');
    if (!el) continue;
    shots.push({ label, png: (await el.screenshot()).toString('base64') });
  }
  const pixel = shots.length ? await page.evaluate(async (list) => {
    const out = [];
    for (const s of list) {
      const img = new Image();
      await new Promise((ok, ng) => { img.onload = ok; img.onerror = ng; img.src = 'data:image/png;base64,' + s.png; });
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
      /* 紙の地は最頻色から推定する。四隅は影や枠に当たることがあり当てにならない */
      const bins = new Map();
      for (let i = 0; i < d.length; i += 4 * 7) {
        const k = (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4);
        bins.set(k, (bins.get(k) || 0) + 1);
      }
      const top = [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
      const base = [top[0] * 16 + 8, top[1] * 16 + 8, top[2] * 16 + 8];
      let ink = 0, chroma = 0, total = 0;
      const hues = new Set();
      for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x += 2) {
        const o = (y * cv.width + x) * 4, r = d[o], g = d[o + 1], b = d[o + 2];
        total++;
        if (Math.abs(r - base[0]) + Math.abs(g - base[1]) + Math.abs(b - base[2]) > 24) ink++;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx - mn > 55 && mx > 60) { chroma++; hues.add(Math.round(Math.atan2(1.732 * (g - b), 2 * r - g - b) * 6 / Math.PI)); }
      }
      out.push({ label: s.label,
        inkPct: +(100 * ink / total).toFixed(1),
        chromaPct: +(100 * chroma / total).toFixed(1),
        hues: hues.size });
    }
    return out;
  }, shots) : [];

  await browser.close();

  const byLabel = new Map(cases.map((c) => [c.label, c]));
  const broken = cases.filter((c) => c.issues.length);

  console.log('=== 破綻検査 ===');
  if (!broken.length) console.log('OK: ' + cases.length + ' ケースすべて破綻なし');
  broken.forEach((c) => console.log('NG ' + c.label + ': ' + c.issues.join(' / ')));

  console.log('\n=== キャラ占有率・充填率（件数別）===');
  console.log('ケース'.padEnd(14) + 'キャラ幅%  キャラ面積%  吹出の縦占有%  紙面の被覆%');
  for (const n of [1, 2, 4, 6, 8]) {
    for (const v of ['c1', 'c2', 'c3']) {
      const c = byLabel.get(v + ' / ' + n + '件');
      if (!c) continue;
      console.log((v + ' / ' + n + '件').padEnd(14) +
        String(c.figPct).padStart(7) + String(c.figAreaPct).padStart(12) +
        String(c.fillPct === null ? '-' : c.fillPct).padStart(14) + String(c.inkPct).padStart(13));
    }
  }

  if (pixel.length) {
    console.log('\n=== 実ピクセルの賑やかさ（紙の地に対するインク・彩度）===');
    console.log('ケース'.padEnd(42) + 'インク%  色のある画素%  色相の種類');
    pixel.forEach((p) => console.log(p.label.padEnd(42) +
      String(p.inkPct).padStart(6) + String(p.chromaPct).padStart(12) + String(p.hues).padStart(11)));
  }

  console.log('\n=== 3案の差分量（占有マップの不一致セル率）===');
  let worst = 100;
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const m = ['c1', 'c2', 'c3'].map((v) => byLabel.get(v + ' / ' + n + '件'));
    if (m.some((x) => !x)) continue;
    const pairs = [[0, 1], [0, 2], [1, 2]].map(([a, b]) => {
      let d = 0;
      for (let i = 0; i < m[a].map.length; i++) if (m[a].map[i] !== m[b].map[i]) d++;
      return +(100 * d / m[a].map.length).toFixed(1);
    });
    worst = Math.min(worst, ...pairs);
    console.log(n + '件: c1↔c2 ' + pairs[0] + '%  c1↔c3 ' + pairs[1] + '%  c2↔c3 ' + pairs[2] + '%');
  }
  console.log('最小の差分量: ' + worst + '%');
  process.exitCode = broken.length ? 1 : 0;
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
