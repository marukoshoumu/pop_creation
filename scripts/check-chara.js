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

      pop.querySelectorAll('.chara-side .b, .chara-quote').forEach((b, i) => {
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

      /* 飾りが紙面の外で切れていないか（外側の余白に逃がしている都合で端に近い） */
      pop.querySelectorAll('.chara .dc').forEach((d, i) => {
        const dr = d.getBoundingClientRect();
        if (dr.width < 1) return;
        if (dr.left < pr.left - 0.5 || dr.right > pr.right + 0.5) {
          issues.push('飾り#' + i + ' が紙面外で切れる');
        }
      });

      /* 吹き出し列の充填率: 列の高さのうち吹き出し＋間隔が占める割合 */
      let fill = null;
      const side = [...pop.querySelectorAll('.chara-side')]
        .filter((e) => e.children.length && getComputedStyle(e).display !== 'none')[0];
      if (side) {
        const sr = side.getBoundingClientRect();
        const kids = [...side.children].map((k) => k.getBoundingClientRect());
        const top = Math.min(...kids.map((k) => k.top)), bot = Math.max(...kids.map((k) => k.bottom));
        fill = sr.height > 0 ? (bot - top) / sr.height : null;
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
  await browser.close();

  const byLabel = new Map(cases.map((c) => [c.label, c]));
  const broken = cases.filter((c) => c.issues.length);

  console.log('=== 破綻検査 ===');
  if (!broken.length) console.log('OK: ' + cases.length + ' ケースすべて破綻なし');
  broken.forEach((c) => console.log('NG ' + c.label + ': ' + c.issues.join(' / ')));

  console.log('\n=== キャラ占有率・充填率（件数別）===');
  console.log('ケース'.padEnd(14) + 'キャラ幅%  キャラ面積%  吹出列の充填%  紙面の被覆%');
  for (const n of [1, 2, 4, 6, 8]) {
    for (const v of ['c1', 'c2', 'c3']) {
      const c = byLabel.get(v + ' / ' + n + '件');
      if (!c) continue;
      console.log((v + ' / ' + n + '件').padEnd(14) +
        String(c.figPct).padStart(7) + String(c.figAreaPct).padStart(12) +
        String(c.fillPct === null ? '-' : c.fillPct).padStart(14) + String(c.inkPct).padStart(13));
    }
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
