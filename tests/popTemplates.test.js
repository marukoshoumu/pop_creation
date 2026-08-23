const { test } = require('node:test');
const assert = require('node:assert');
const t = require('../shared/popTemplates.js');

const productContent = {
  type: 'product', variant: 'v1', catchAngle: '驚き', fontTheme: 'fude',
  catch: '世界初！水に溶くだけで本わさびに！',
  fields: {
    商品名: 'わさびパウダー', 補足: '山葵粉末', 価格: 756, 容量: '10g',
    生産者: 'ふれあい広場', アピールポイント: [],
  },
};

test('renderPop(product): 価格・商品名・容量が入力値のまま出力される【生命線】', () => {
  const html = t.renderPop(productContent);
  assert.ok(html.includes('756'), '価格がそのまま出ていない');
  assert.ok(html.includes('わさびパウダー'));
  assert.ok(html.includes('10g'));
  assert.ok(html.includes('ふれあい広場'));
});

test('renderPop(product): variant と fontTheme がルートクラスに反映', () => {
  const h1 = t.renderPop(productContent);
  assert.ok(h1.includes('shelf v1'), 'variant クラスがない');
  assert.ok(h1.includes('theme-fude'), 'フォントテーマクラスがない');
  assert.ok(t.renderPop({ ...productContent, variant: 'v2' }).includes('shelf v2'));
  assert.ok(t.renderPop({ ...productContent, fontTheme: 'pop' }).includes('theme-pop'));
});

test('renderPop(product): fontTheme 未指定/不正は theme-fude にフォールバック', () => {
  assert.ok(t.renderPop({ ...productContent, fontTheme: undefined }).includes('theme-fude'));
  assert.ok(t.renderPop({ ...productContent, fontTheme: 'xxx' }).includes('theme-fude'));
});

test('renderPop(product): 価格が空なら price 要素ごと出さない（円・税込も出ない）', () => {
  [null, undefined, '', '  '].forEach((p) => {
    const html = t.renderPop({ ...productContent, fields: { ...productContent.fields, 価格: p } });
    assert.ok(!html.includes('class="price'), '空価格で price 要素が出ている: ' + JSON.stringify(p));
    assert.ok(!html.includes('（税込）'), '空価格で（税込）が出ている');
    assert.ok(!html.includes('null') && !html.includes('undefined'));
  });
});

test('renderPop(product): 数字のみの価格は円（税込）付き（旧数値データも互換）', () => {
  const h1 = t.renderPop({ ...productContent, fields: { ...productContent.fields, 価格: '1,000' } });
  assert.ok(h1.includes('1,000') && h1.includes('（税込）'));
  const h2 = t.renderPop(productContent);  // 価格: 756 (number)
  assert.ok(h2.includes('756') && h2.includes('（税込）'));
});

test('renderPop(product): 自由テキスト価格はそのまま印字・円（税込）を付けない', () => {
  const html = t.renderPop({ ...productContent, fields: { ...productContent.fields, 価格: 'S 300円 / L 500円' } });
  assert.ok(html.includes('S 300円 / L 500円'), '自由テキストがそのまま出ていない');
  assert.ok(html.includes('price free'), 'free クラスがない');
  assert.ok(!html.includes('（税込）'), '自由テキストに（税込）が付いている');
});

test('renderPop(product): 長い自由テキスト価格は long クラスで縮小', () => {
  const html = t.renderPop({ ...productContent, fields: { ...productContent.fields, 価格: '小袋300円・大袋500円・箱1,000円' } });
  assert.ok(html.includes('price free long'));
});

test('escapeHtml: XSS 文字列を無害化', () => {
  const html = t.renderPop({
    ...productContent,
    fields: { ...productContent.fields, 商品名: '<script>alert(1)</script>' },
  });
  assert.ok(!html.includes('<script>alert'));
  assert.ok(html.includes('&lt;script&gt;'));
});

const explainContent = {
  type: 'explain', variant: 'e1', catchAngle: '問いかけ', fontTheme: 'fude',
  catch: '全粒粉ってどうして身体にいいの？',
  fields: {
    フック: 'パンにも、お菓子にも。', 主題: '小麦 全粒粉', 説明文: '外皮も胚芽もまるごと。',
    箇条書き: ['食物繊維たっぷり', '鉄分は3倍'],
    比較データ: [{ ラベル: 'ビタミンE', 対象値: 4, 比較値: 1, 単位: '倍', 補足: '抗酸化' }],
  },
};

test('renderPop(explain): e1 は棒グラフになり倍率が正確、ルートクラスに variant/theme', () => {
  const html = t.renderPop(explainContent);
  assert.ok(html.includes('a4 e1'), 'variant クラスがない');
  assert.ok(html.includes('theme-fude'), 'テーマクラスがない');
  assert.ok(html.includes('4倍'), '倍率表示がない');
  assert.ok(html.includes('class="charts"'), '棒グラフが出ていない');
  assert.ok(html.includes('height:100%'), '対象バーが 100% で出ていない');
});

test('renderPop(explain): e2 数字インパクト型は数字カードを出す', () => {
  const html = t.renderPop({ ...explainContent, variant: 'e2' });
  assert.ok(html.includes('a4 e2'));
  assert.ok(html.includes('class="numbers"'), '数字カードが出ていない');
  assert.ok(html.includes('4倍'));
});

test('renderPop(explain): e2 比較データ無しは箇条書きを囲みボックスに', () => {
  const html = t.renderPop({ ...explainContent, variant: 'e2', fields: { ...explainContent.fields, 比較データ: [] } });
  assert.ok(!html.includes('class="numbers"'), '比較データ無しで数字カードが出ている');
  assert.ok(html.includes('class="pointlist"'), '囲みボックスが出ていない');
});

test('renderPop(explain): e3 やさしい解説型はチェックリストを出す', () => {
  const html = t.renderPop({ ...explainContent, variant: 'e3' });
  assert.ok(html.includes('a4 e3'));
  assert.ok(html.includes('class="list"'), 'チェックリストが出ていない');
  assert.ok(html.includes('食物繊維たっぷり'));
});

test('renderPop(explain): 比較値 0 の項目は0除算を防ぎ Infinity/NaN を出さない', () => {
  const html = t.renderPop({
    ...explainContent,
    fields: { ...explainContent.fields, 比較データ: [{ ラベル: '糖質', 対象値: 5, 比較値: 0, 単位: 'g', 補足: '' }] },
  });
  assert.ok(!html.includes('Infinity'));
  assert.ok(!html.includes('NaN'));
  assert.ok(!html.includes('class="charts"'), '比較値0の項目はグラフに出ないはず');
});

test('renderPop(explain): 対象値0・比較値正（0倍）でも Infinity/NaN を出さず比較バーが有効な数値%', () => {
  const html = t.renderPop({
    ...explainContent,
    fields: { ...explainContent.fields, 比較データ: [{ ラベル: 'カフェイン', 対象値: 0, 比較値: 100, 単位: '倍', 補足: '' }] },
  });
  assert.ok(!html.includes('Infinity'));
  assert.ok(!html.includes('NaN'));
  assert.ok(html.includes('class="charts"'), '対象値0でもグラフ自体は出るはず');
  const m = html.match(/bar lo" style="height:([\d.]+)%"/);
  assert.ok(m, '比較バーの height が数値%で出力されていない');
  const h = Number(m[1]);
  assert.ok(Number.isFinite(h) && h > 0 && h <= 96, `比較バー高さが不正: ${m && m[1]}`);
});

test('renderPop(explain): e1 比較データ 0 件ならグラフを出さず箇条書きにフォールバック', () => {
  const html = t.renderPop({ ...explainContent, fields: { ...explainContent.fields, 比較データ: [] } });
  assert.ok(!html.includes('class="charts"'));
  assert.ok(html.includes('class="list"'), '箇条書きフォールバックが出ていない');
});

test('renderPop: 不明な type は throw', () => {
  assert.throws(() => t.renderPop({ type: 'x', variant: 'v1', catch: '', fields: {} }));
});

test('renderPop: fontScale が --fs スタイルに反映される（1は付けない）', () => {
  assert.ok(!t.renderPop(productContent).includes('--fs'), 'scale=既定で --fs が付いている');
  assert.ok(t.renderPop({ ...productContent, fontScale: 1.15 }).includes('style="--fs:1.15"'));
  assert.ok(t.renderPop({ ...explainContent, fontScale: 0.85 }).includes('style="--fs:0.85"'));
});

test('renderPop: キャッチの改行が <br> になる（商品名など他フィールドは改行しない）', () => {
  const html = t.renderPop({ ...productContent, catch: 'あまい！\nメロン超え' });
  assert.ok(html.includes('あまい！<br>メロン超え'), 'キャッチの改行が反映されない');
});

test('renderPop: キャッチの空行は1つの<br>にまとめ、手動改行時は manual クラスで行数制限を緩める', () => {
  const html = t.renderPop({ ...productContent, catch: 'おろしたて香る。\n\n真妻わさび100%' });
  assert.ok(html.includes('おろしたて香る。<br>真妻わさび100%'), '空行が<br>2つになり行数制限で文字が消える');
  assert.ok(html.includes('class="catch manual"'), '手動改行なのに manual クラスがない');
  assert.ok(t.renderPop(productContent).includes('class="catch"'), '改行なしなのに manual が付いた');
});

test('renderPop(product): 生産者のひとことが「」付きで foot に出る（既存の「」は二重にしない）', () => {
  const h1 = t.renderPop({ ...productContent, fields: { ...productContent.fields, 生産者のひとこと: '今年は特に香りがいいよ' } });
  assert.ok(h1.includes('「今年は特に香りがいいよ」'), 'ひとことが出ていない');
  assert.ok(h1.includes('class="ptag"'), '生産者名札が出ていない');
  const h2 = t.renderPop({ ...productContent, fields: { ...productContent.fields, 生産者のひとこと: '「もう括られてる」' } });
  assert.ok(h2.includes('「もう括られてる」') && !h2.includes('「「'), '「」が二重になっている');
});

test('renderPop(product): 長いひとこと（15文字以上）は long クラスで縮小表示', () => {
  const short = t.renderPop({ ...productContent, fields: { ...productContent.fields, 生産者のひとこと: '香りが自慢だよ' } });
  assert.ok(short.includes('class="pquote"'), '短文なのに long が付いた');
  const long = t.renderPop({ ...productContent, fields: { ...productContent.fields, 生産者のひとこと: '今年は雪が多くて、そのぶん甘くなったよ' } });
  assert.ok(long.includes('class="pquote long"'), '15文字以上なのに long が付かない');
});

test('renderPop(product): ひとこと無しなら pquote を出さない（名札は生産者名があれば出す）', () => {
  const html = t.renderPop(productContent);
  assert.ok(!html.includes('class="pquote"'));
  assert.ok(html.includes('class="ptag"'));
});

/* ===== 生産者の似顔絵 ===== */
const DATA_URI = 'data:image/png;base64,AAAA';

test('renderPop(product): 生産者イラストが名札の隣に丸枠で出る（無ければ出ない）', () => {
  const html = t.renderPop({ ...productContent, fields: { ...productContent.fields, 生産者イラスト: DATA_URI } });
  assert.ok(html.includes('class="pface"'), '似顔絵が出ていない');
  assert.ok(html.includes('src="' + DATA_URI + '"'));
  assert.ok(!t.renderPop(productContent).includes('pface'), 'イラスト無しなのに pface が出た');
});

test('renderPop: 生産者イラストはデータURI画像のみ許可（外部URL等は弾く）', () => {
  ['https://evil.example/x.png', 'javascript:alert(1)', 'data:text/html,<script>'].forEach((bad) => {
    const html = t.renderPop({ ...productContent, fields: { ...productContent.fields, 生産者イラスト: bad } });
    assert.ok(!html.includes('pface'), bad + ' が許可されてしまった');
  });
});

test('renderPop(explain): ひとこと＋イラストは吹き出しの横、イラストのみなら名札付き', () => {
  const both = t.renderPop({
    ...explainContent,
    fields: { ...explainContent.fields, 生産者: '佐藤さん', 生産者のひとこと: '香りが違うんだ', 生産者イラスト: DATA_URI },
  });
  assert.ok(both.includes('class="quote-row"'), '吹き出し横の行がない');
  assert.ok(both.includes('pface big'), '大きめ似顔絵がない');
  assert.ok(both.includes('class="quote"'), '吹き出しが消えた');
  const faceOnly = t.renderPop({
    ...explainContent,
    fields: { ...explainContent.fields, 生産者: '佐藤さん', 生産者イラスト: DATA_URI },
  });
  assert.ok(faceOnly.includes('quote-row noq'), 'イラストのみの行がない');
  assert.ok(faceOnly.includes('class="pname"') && faceOnly.includes('佐藤さん'), '名札がない');
});

/* ===== 微調整B-lite: 色あい・パーツ表示/位置 ===== */

test('renderPop: accent が accent-*/has-ac クラスになる（未指定・不正は付けない）', () => {
  assert.ok(t.renderPop({ ...productContent, accent: 'red' }).includes('accent-red has-ac'));
  assert.ok(t.renderPop({ ...explainContent, accent: 'green' }).includes('accent-green has-ac'));
  assert.ok(!t.renderPop(productContent).includes('has-ac'), '未指定なのに accent が付いた');
  assert.ok(!t.renderPop({ ...productContent, accent: 'xxx' }).includes('has-ac'), '不正値なのに accent が付いた');
});

test('renderPop(product): adjust.badge=false で切り口バッジを出さない', () => {
  assert.ok(t.renderPop(productContent).includes('class="zip"'), '既定でバッジが出ていない');
  assert.ok(t.renderPop({ ...productContent, adjust: { badge: true } }).includes('class="zip"'));
  assert.ok(!t.renderPop({ ...productContent, adjust: { badge: false } }).includes('class="zip"'),
    'badge=false なのにバッジが出ている');
});

test('renderPop(explain): adjust.stamp でスタンプの位置/非表示を切替', () => {
  const lively = { ...explainContent, decoTheme: 'lively' };
  const def = t.renderPop(lively);
  assert.ok(def.includes('class="stamp"'), '既定で右上スタンプが出ていない');
  assert.ok(!def.includes('stamp-tl') && !def.includes('stamp-off'));
  const tl = t.renderPop({ ...lively, adjust: { stamp: 'tl' } });
  assert.ok(tl.includes('class="stamp tl"'), '左上クラスが付いていない');
  assert.ok(tl.includes('stamp-tl'), 'ルートの stamp-tl がない');
  const off = t.renderPop({ ...lively, adjust: { stamp: 'off' } });
  assert.ok(!off.includes('class="stamp'), 'off なのにスタンプが出ている');
  assert.ok(off.includes('stamp-off'), 'ルートの stamp-off がない');
});

test('renderPop: adjust.psize/ppos が似顔絵の大きさ・位置クラスになる（既定は付けない）', () => {
  const withFace = { ...productContent, fields: { ...productContent.fields, 生産者イラスト: DATA_URI } };
  assert.ok(t.renderPop({ ...withFace, adjust: { psize: 'l', ppos: 'r' } }).includes('psize-l'));
  assert.ok(t.renderPop({ ...withFace, adjust: { psize: 'l', ppos: 'r' } }).includes('ppos-r'));
  assert.ok(t.renderPop({ ...explainContent, adjust: { psize: 's' } }).includes('psize-s'));
  const def = t.renderPop({ ...withFace, adjust: { psize: 'm', ppos: 'l' } });
  assert.ok(!def.includes('psize-') && !def.includes('ppos-'), '既定値なのにクラスが付いた');
});

test('renderPop: adjust.frame が frame-* クラスになる（不正・未指定は付けない）', () => {
  ['hand', 'dash', 'double', 'none'].forEach((f) => {
    assert.ok(t.renderPop({ ...productContent, adjust: { frame: f } }).includes('frame-' + f));
    assert.ok(t.renderPop({ ...explainContent, adjust: { frame: f } }).includes('frame-' + f));
  });
  assert.ok(!t.renderPop(productContent).includes('frame-'));
  assert.ok(!t.renderPop({ ...productContent, adjust: { frame: 'xxx' } }).includes('frame-'));
});

test('renderPop(product): adjust.sdeco で棚札の飾り（マステ/スタンプ）が出る', () => {
  assert.ok(!t.renderPop(productContent).includes('class="stamp'), '既定なのに飾りが出た');
  const tape = t.renderPop({ ...productContent, adjust: { sdeco: 'tape' } });
  assert.ok(tape.includes('tape l') && tape.includes('tape r'), 'マステが出ていない');
  const osusume = t.renderPop({ ...productContent, adjust: { sdeco: 'osusume' } });
  assert.ok(osusume.includes('class="stamp sh"') && osusume.includes('おす<br>すめ'),
    '「おす/すめ」の固定折返しになっていない');
  assert.ok(osusume.includes('sdeco-stamp'), 'キャッチ逃げ用のルートクラスがない');
  const shun = t.renderPop({ ...productContent, adjust: { sdeco: 'shun' } });
  assert.ok(shun.includes('stamp sh sk') && shun.includes('旬'));
});

test('renderPop(explain): 季節テーマのスタンプは sk クラス（インラインstyleを使わない）', () => {
  const html = t.renderPop({ ...explainContent, decoTheme: 'season' });
  assert.ok(html.includes('class="stamp sk"'), '季節スタンプの sk クラスがない');
  assert.ok(!html.includes('stamp" style='), 'スタンプにインラインstyleが残っている');
});

test('renderPop(explain): ひとことがあれば吹き出し（quote）が出て、e2 の定型文を置き換える', () => {
  const withQ = { ...explainContent.fields, 生産者: '佐藤さん', 生産者のひとこと: 'まるごと挽くから香りが違うんだ' };
  const e2 = t.renderPop({ ...explainContent, variant: 'e2', fields: withQ });
  assert.ok(e2.includes('class="quote"'), '吹き出しが出ていない');
  assert.ok(e2.includes('佐藤さんより'), '発言者名が出ていない');
  assert.ok(!e2.includes('いかがですか？'), 'ひとこと有り時も定型文が残っている');
  const e2noQ = t.renderPop({ ...explainContent, variant: 'e2' });
  assert.ok(e2noQ.includes('いかがですか？'), 'ひとこと無し時のフォールバック定型文が消えている');
  const e1 = t.renderPop({ ...explainContent, fields: withQ });
  assert.ok(e1.includes('class="quote"'), 'e1 に吹き出しが出ていない');
});

/* ===== bubblePath_（手描き風輪郭・純関数） ===== */

test('bubblePath_: 同じ seed と shape なら常に同じ path（再印刷の再現性）', () => {
  const a = t.bubblePath_('cloud', 48213);
  const b = t.bubblePath_('cloud', 48213);
  assert.strictEqual(a, b);
});

test('bubblePath_: seed が違えば path も違う', () => {
  assert.notStrictEqual(t.bubblePath_('cloud', 1), t.bubblePath_('cloud', 2));
});

test('bubblePath_: shape 3種はそれぞれ違う path を返す', () => {
  const cloud = t.bubblePath_('cloud', 7);
  const rough = t.bubblePath_('rough', 7);
  const round = t.bubblePath_('round', 7);
  assert.notStrictEqual(cloud, rough);
  assert.notStrictEqual(rough, round);
  assert.notStrictEqual(cloud, round);
});

test('bubblePath_: 閉じたパスで NaN を含まない', () => {
  ['cloud', 'rough', 'round'].forEach((shape) => {
    const d = t.bubblePath_(shape, 12345);
    assert.ok(d.startsWith('M'), shape + ': M で始まっていない');
    assert.ok(d.endsWith('Z'), shape + ': Z で閉じていない');
    assert.ok(!/NaN|Infinity|undefined/.test(d), shape + ': 不正な数値が入っている: ' + d);
  });
});

test('bubblePath_: 不正な shape / seed でも例外を投げず path を返す', () => {
  assert.ok(t.bubblePath_('xxx', 0).startsWith('M'));
  assert.ok(t.bubblePath_(undefined, undefined).startsWith('M'));
  assert.ok(t.bubblePath_('cloud', -5).startsWith('M'));
  assert.ok(t.bubblePath_('cloud', 'abc').startsWith('M'));
});

test('bubblePath_: 座標が viewBox から大きく外れない', () => {
  ['cloud', 'rough', 'round'].forEach((shape) => {
    const nums = t.bubblePath_(shape, 4242).match(/-?\d+(\.\d+)?/g).map(Number);
    nums.forEach((n) => {
      assert.ok(n >= -20 && n <= 120, shape + ': 座標が範囲外 ' + n);
    });
  });
});

test('bubbleSvg_: preserveAspectRatio=none の svg で path を包む', () => {
  const svg = t.bubbleSvg_('cloud', 99);
  assert.ok(svg.includes('viewBox="0 0 100 60"'));
  assert.ok(svg.includes('preserveAspectRatio="none"'));
  assert.ok(svg.includes('<path d="M'));
  assert.ok(svg.includes('class="bsvg bsvg-cloud"'));
});

test('bubblePath_: vh を渡すとその高さの viewBox に収まる', () => {
  [24, 60, 120, 300].forEach((vh) => {
    ['cloud', 'rough', 'round'].forEach((shape) => {
      const d = t.bubblePath_(shape, 4242, vh);
      // 'M','Q','Z' を除いた数値列は x,y の交互。y だけを取り出して範囲を見る
      const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
      const ys = nums.filter((_, i) => i % 2 === 1);
      ys.forEach((y) => {
        assert.ok(y >= -vh * 0.2 && y <= vh * 1.2,
          shape + '/vh=' + vh + ': y 座標 ' + y + ' が viewBox から大きく外れる');
      });
    });
  });
});

test('bubblePath_: vh 既定は従来どおり（既存の見た目を変えない）', () => {
  assert.strictEqual(t.bubblePath_('cloud', 7), t.bubblePath_('cloud', 7, 60));
  assert.strictEqual(t.bubblePath_('cloud', 7), t.bubblePath_('cloud', 7, 0));
  assert.strictEqual(t.bubblePath_('cloud', 7), t.bubblePath_('cloud', 7, 'abc'));
});

test('bubblePath_: 輪郭の内側に BUBBLE_FIT の楕円が収まる（文字の収まり判定の前提）', () => {
  // bubbleFontSize_ は「箱の半分 × BUBBLE_FIT」の楕円に文字が入るかで判定している。
  // 実際のパスがその楕円より内側へ食い込むと、判定を通った文字が輪郭からはみ出す。
  const FIT = { cloud: 0.84, rough: 0.7, round: 0.81 };
  const W = 100;
  Object.keys(FIT).forEach((shape) => {
    [60, 120, 200].forEach((vh) => {
      let min = Infinity;
      for (let seed = 1; seed < 400; seed += 7) {
        const d = t.bubblePath_(shape, seed, vh);
        const cx = W / 2, cy = vh / 2;
        const rad = (x, y) => Math.hypot((x - cx) / (W / 2), (y - cy) / (vh / 2));
        let cur = null;
        (d.match(/[MQZ][^MQZ]*/g) || []).forEach((tk) => {
          const nums = (tk.slice(1).match(/-?\d+(\.\d+)?/g) || []).map(Number);
          if (tk[0] === 'M') { cur = [nums[0], nums[1]]; min = Math.min(min, rad(cur[0], cur[1])); }
          else if (tk[0] === 'Q') {
            const [qx, qy, x, y] = nums;
            for (let u = 0; u <= 1.0001; u += 0.05) {
              const px = (1 - u) * (1 - u) * cur[0] + 2 * (1 - u) * u * qx + u * u * x;
              const py = (1 - u) * (1 - u) * cur[1] + 2 * (1 - u) * u * qy + u * u * y;
              min = Math.min(min, rad(px, py));
            }
            cur = [x, y];
          }
        });
      }
      assert.ok(min >= FIT[shape], shape + '/vh=' + vh + ': 輪郭が ' + min.toFixed(3) +
        ' まで食い込む（BUBBLE_FIT ' + FIT[shape] + ' より内側）');
    });
  });
});

test('bubbleFontSize_: 箱が大きいほど文字も大きくなる', () => {
  const small = t.bubbleFontSize_('採れたて新鮮!', { width: 20, height: 14 }, 'cloud');
  const big = t.bubbleFontSize_('採れたて新鮮!', { width: 40, height: 40 }, 'cloud');
  assert.ok(big > small, '箱を大きくしても文字が大きくならない');
});

test('bubbleFontSize_: 収まらない箱でも最小サイズを返して落ちない', () => {
  [{ width: 0, height: 0 }, { width: 5, height: 2 }, { width: NaN, height: 10 }].forEach((box) => {
    const f = t.bubbleFontSize_('とても長い吹き出しの文言です', box, 'rough');
    assert.ok(f > 0 && isFinite(f), JSON.stringify(box) + ': ' + f);
  });
});

test('bubbleSvg_: vh が viewBox に反映される', () => {
  assert.ok(t.bubbleSvg_('cloud', 9, 200).includes('viewBox="0 0 100 200"'));
  assert.ok(t.bubbleSvg_('cloud', 9).includes('viewBox="0 0 100 60"'), '既定は 100 60');
});

test('bubbleSvg_: 箱の幅を渡すと線幅を紙面基準に揃える（幅が広いほど viewBox 上は細く）', () => {
  const sw = (w) => Number((t.bubbleSvg_('cloud', 9, 60, w).match(/stroke-width:([\d.]+)/) || [])[1]);
  const narrow = sw(22.5), wide = sw(48.1);
  assert.ok(narrow > wide, '幅の広い箱ほど viewBox 単位の線幅は細くなるはず');
  // 紙面上の太さ(cqw) = stroke-width × 箱幅 / 100。3案で揃っていること
  // （stroke-width は小数1桁に丸めて出すので、その丸め幅ぶんの差は許容する）
  assert.ok(Math.abs(narrow * 22.5 / 100 - wide * 48.1 / 100) < 0.02,
    '紙面上の線の太さが揃っていない: ' + (narrow * 22.5 / 100) + ' vs ' + (wide * 48.1 / 100));
});

test('bubbleSvg_: 箱の幅を渡さなければ線幅は CSS に任せる', () => {
  assert.ok(!t.bubbleSvg_('cloud', 9, 60).includes('stroke-width'));
  assert.ok(!t.bubbleSvg_('cloud', 9, 60, 0).includes('stroke-width'));
});

test('bubbleSvg_: shape 別クラスを出す（rough だけ余白を広げるために CSS が必要）', () => {
  assert.ok(t.bubbleSvg_('rough', 1).includes('bsvg-rough'));
  assert.ok(t.bubbleSvg_('round', 1).includes('bsvg-round'));
  // 不正な shape は round 扱い（未知のクラス名を出さない）
  assert.ok(t.bubbleSvg_('zzz', 1).includes('bsvg-round'));
  assert.ok(!t.bubbleSvg_('zzz', 1).includes('bsvg-zzz'));
});

/* ===== キャラクター型 ===== */
const charaContent = {
  type: 'character', variant: 'c1', catchAngle: '食感', fontTheme: 'pop',
  catch: 'シャリッ! ジュワ〜ッ!', roughSeed: 48213,
  characterFileId: 'X',
  fields: {
    商品名: '幸水梨',
    吹き出し: ['みずみずしさたっぷり!', '採れたて新鮮!', 'シャリッと食感!', '旬のおいしさ!'],
    生産者: '佐藤さん', 生産者のひとこと: '今年は雨が少なくて甘くなったよ', 価格: '480',
    キャライラスト: 'data:image/png;base64,AAA',
  },
};
const chara = (over, fieldsOver) => t.renderPop({
  ...charaContent, ...over,
  fields: { ...charaContent.fields, ...(fieldsOver || {}) },
});

test('renderPop(character): 商品名・吹き出し・価格が入力値のまま出力される【生命線】', () => {
  const html = chara();
  assert.ok(html.includes('幸水梨'));
  assert.ok(html.includes('みずみずしさたっぷり!'));
  assert.ok(html.includes('採れたて新鮮!'));
  assert.ok(html.includes('旬のおいしさ!'));
  assert.ok(html.includes('480'));
  assert.ok(html.includes('シャリッ! ジュワ〜ッ!'), '副見出し(catch)が出ていない');
});

test('renderPop(character): ルートクラスに chara / variant / theme が乗る', () => {
  const html = chara();
  assert.ok(html.includes('pop chara c1'));
  assert.ok(html.includes('theme-pop'));
  assert.ok(chara({ variant: 'c3' }).includes('pop chara c3'));
});

test('renderPop(character): 不正な variant は c1 にフォールバック', () => {
  assert.ok(chara({ variant: 'zzz' }).includes('pop chara c1'));
  assert.ok(chara({ variant: undefined }).includes('pop chara c1'));
  assert.ok(chara({ variant: 'e1' }).includes('pop chara c1'), '他種別の variant も弾く');
});

test('renderPop(character): 吹き出しを左右カラムへ交互に振り分ける', () => {
  const counts = (n) => {
    const list = Array.from({ length: n }, (_, i) => 'あまい' + i);
    const html = chara({}, { 吹き出し: list });
    const lineOf = (marker) => html.split('\n').find((l) => l.includes(marker)) || '';
    const bubbles = (line) => (line.match(/class="b h\d(?: long)?"/g) || []).length;
    return [bubbles(lineOf('chara-side l')), bubbles(lineOf('chara-side r'))];
  };
  assert.deepStrictEqual(counts(4), [2, 2]);
  assert.deepStrictEqual(counts(5), [3, 2]);
  assert.deepStrictEqual(counts(6), [3, 3]);
  assert.deepStrictEqual(counts(7), [4, 3]);
  assert.deepStrictEqual(counts(8), [4, 4]);
});

/* ===== 3案のレイアウト（2026-08-23）=====
 * 「案3つの違いが分からない」という実機フィードバックを受け、variant で
 * 吹き出しの輪郭の形だけでなくグリッド構造そのものを変えるようにした。
 */

test('charaLayout_: 3案で寸法が別物になる（同じ構造を返さない）', () => {
  const a = t.charaLayout_('c1', 4, true);
  const b = t.charaLayout_('c2', 4, true);
  const c = t.charaLayout_('c3', 4, true);
  assert.notDeepStrictEqual(a, b);
  assert.notDeepStrictEqual(a, c);
  assert.notDeepStrictEqual(b, c);
  assert.ok(a.side > 0 && c.side > 0, 'c1 / c3 は吹き出し列の幅を持つ');
  assert.strictEqual(b.side, 0, 'c2 は上部の帯なので列幅を持たない');
  // c2 は紙幅を2分割した帯なので、列に置く c1 / c3 より吹き出しが広く低い
  assert.ok(b.width > a.width && b.width > c.width, 'c2 の帯の吹き出しが列より広くない');
  assert.ok(b.height < a.height && b.height < c.height, 'c2 の帯の吹き出しが低くない');
});

test('charaLayout_: 件数が増えても吹き出しの高さが列を溢れない', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    for (let n = 1; n <= 8; n++) {
      const box = t.charaLayout_(v, n, true);
      assert.ok(box.height > 0, v + '/' + n + ': 高さが 0 以下');
      const rows = v === 'c3' ? n : Math.ceil(n / 2);
      // 列の実高（c1/c2 は 96cqw・c3 は 114cqw）を超えないこと
      const avail = v === 'c3' ? 109 : 94;
      assert.ok(box.height * rows + (rows - 1) * 2 <= avail + 0.01,
        v + '/' + n + ': 合計 ' + (box.height * rows) + ' が列 ' + avail + ' を超える');
    }
  });
});

test('charaLayout_: 吹き出しは幅の2倍より縦長にならない（細長い短冊にしない）', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    for (let n = 1; n <= 8; n++) {
      const box = t.charaLayout_(v, n, true);
      assert.ok(box.height <= box.width * 2 + 0.01, v + '/' + n + ': 縦横比が上限超え');
    }
  });
});

test('charaLayout_: c1 は2件以下で列を細くしキャラに幅を回す', () => {
  assert.ok(t.charaLayout_('c1', 2, true).side < t.charaLayout_('c1', 3, true).side);
});

test('charaLayout_: c2 はキャラが無いとき帯ではなく本体の高さを使う', () => {
  // 帯の上限のままだと 8件でひとつ 7cqw まで潰れ、文字が輪郭を突き抜ける
  assert.ok(t.charaLayout_('c2', 8, false).height > t.charaLayout_('c2', 8, true).height);
});

test('charaLayout_: 不正な variant / 件数でも落ちず c1 相当を返す', () => {
  ['zzz', undefined, null].forEach((v) => {
    const box = t.charaLayout_(v, 4, true);
    assert.ok(box.width > 0 && box.height > 0);
  });
  [0, -3, NaN, 'abc', undefined].forEach((n) => {
    const box = t.charaLayout_('c1', n, true);
    assert.ok(box.width > 0 && box.height > 0, '件数 ' + n + ' で寸法が壊れた');
  });
});

test('renderPop(character): c3 は吹き出しを右1列に積む（左は空）', () => {
  const html = chara({ variant: 'c3' });
  const lineOf = (marker) => html.split('\n').find((l) => l.includes(marker)) || '';
  const bubbles = (line) => (line.match(/class="b h\d(?: long)?"/g) || []).length;
  assert.strictEqual(bubbles(lineOf('chara-side l')), 0, 'c3 で左カラムに吹き出しが残っている');
  assert.strictEqual(bubbles(lineOf('chara-side r')), 4, 'c3 の右カラムに全件が入っていない');
});

test('renderPop(character): --side は c1/c3 だけに出す（c2 は帯なので列幅を持たない）', () => {
  assert.ok(/--side:[\d.]+cqw/.test(chara({ variant: 'c1' })));
  assert.ok(/--side:[\d.]+cqw/.test(chara({ variant: 'c3' })));
  assert.ok(!/--side:/.test(chara({ variant: 'c2' })));
});

test('renderPop(character): 3案で吹き出しの viewBox が変わる（箱の縦横比に追従）', () => {
  const vb = (v) => (chara({ variant: v }).match(/viewBox="0 0 100 ([\d.]+)"/) || [])[1];
  const [a, b, c] = ['c1', 'c2', 'c3'].map(vb);
  assert.ok(a && b && c, 'viewBox が出ていない');
  assert.notStrictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.notStrictEqual(b, c);
});

test('renderPop(character): 0〜3件でも落ちず紙面が成立する（下限なし）', () => {
  [0, 1, 2, 3].forEach((n) => {
    const list = Array.from({ length: n }, (_, i) => 'あまい' + i);
    const html = chara({}, { 吹き出し: list });
    assert.ok(html.includes('pop chara'), n + '件で描画できていない');
    assert.ok(html.includes('幸水梨'), n + '件で商品名が消えた');
    assert.ok(!/undefined|NaN|null/.test(html), n + '件で不正値が出ている');
  });
});

test('renderPop(character): 吹き出しが未定義・非配列でも落ちない', () => {
  [undefined, null, 'あまい', 42].forEach((bad) => {
    const html = chara({}, { 吹き出し: bad });
    assert.ok(html.includes('pop chara'), JSON.stringify(bad) + ' で落ちた');
    assert.ok(!/undefined|NaN/.test(html));
  });
});

test('renderPop(character): 吹き出しの空要素は描かない', () => {
  const html = chara({}, { 吹き出し: ['あまい!', '', '   ', '新鮮!'] });
  assert.strictEqual((html.match(/class="b h\d(?: long)?"/g) || []).length, 2);
});

test('renderPop(character): 13字以上の吹き出しに long クラスを付ける', () => {
  const html = chara({}, { 吹き出し: ['みずみずしい', 'あ'.repeat(13)] });
  assert.ok(/class="b h\d long"/.test(html), 'long クラスがない');
  assert.ok(/class="b h\d"/.test(html), '短い方に long が付いている');
});

test('renderPop(character): キャラ画像はデータURIのみ許可・無ければ nofig', () => {
  assert.ok(chara().includes('class="chara-fig"'));
  const no = chara({}, { キャライラスト: '' });
  assert.ok(no.includes('nofig'), 'キャラ無しで nofig クラスがない');
  assert.ok(!no.includes('class="chara-fig"'));
  const bad = chara({}, { キャライラスト: 'https://evil.example/x.png' });
  assert.ok(bad.includes('nofig'), 'データURI以外を通している');
  assert.ok(!bad.includes('evil.example'));
  const js = chara({}, { キャライラスト: 'javascript:alert(1)' });
  assert.ok(!js.includes('javascript:'));
});

test('renderPop(character): 価格が空なら price 要素ごと出さない', () => {
  [null, undefined, '', '  '].forEach((p) => {
    const html = chara({}, { 価格: p });
    assert.ok(!html.includes('class="price'), '空価格で price が出ている: ' + JSON.stringify(p));
    assert.ok(!html.includes('（税込）'));
  });
});

test('renderPop(character): 生産者のひとことは「」付き吹き出しで出し、空なら出さない', () => {
  const html = chara();
  assert.ok(html.includes('今年は雨が少なくて甘くなったよ'));
  assert.ok(html.includes('佐藤さん'));
  assert.ok(html.includes('chara-quote'));
  assert.ok(!chara({}, { 生産者のひとこと: '' }).includes('chara-quote'));
});

test('renderPop(character): ひとことの既存「」は二重にしない', () => {
  const html = chara({}, { 生産者のひとこと: '「甘くなったよ」' });
  assert.ok(html.includes('「甘くなったよ」'));
  assert.ok(!html.includes('「「'));
});

test('renderPop(character): 下段の中身が全部無ければ下段ごと出さない', () => {
  // ひとこと・価格・切り口のいずれも無いときだけ消える（切り口の印は下段の締めになる）
  const html = t.renderPop({ ...charaContent, catchAngle: '',
    fields: { ...charaContent.fields, 生産者のひとこと: '', 価格: '' } });
  assert.ok(!html.includes('chara-foot'), '空の下段が出ている');
  // 価格だけでも下段は出る
  assert.ok(t.renderPop({ ...charaContent, catchAngle: '',
    fields: { ...charaContent.fields, 生産者のひとこと: '' } }).includes('chara-foot'));
});

test('renderPop(character): HTMLエスケープ', () => {
  const html = chara({}, {
    商品名: '<script>x</script>', 吹き出し: ['<b>あ</b>'],
    生産者: '<i>佐</i>', 生産者のひとこと: '<img>',
  });
  assert.ok(!html.includes('<script>'));
  assert.ok(!html.includes('<b>あ'));
  assert.ok(!html.includes('<i>佐'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('&lt;b&gt;'));
});

test('renderPop(character): variant ごとに吹き出しの輪郭 shape が変わる', () => {
  assert.ok(chara().includes('bsvg-cloud'), 'c1 は雲形');
  assert.ok(chara({ variant: 'c2' }).includes('bsvg-rough'), 'c2 はギザギザ');
  assert.ok(chara({ variant: 'c3' }).includes('bsvg-round'), 'c3 は角丸');
});

test('renderPop(character): 吹き出しごとに違う輪郭になる（全部同じ形にならない）', () => {
  const html = chara();
  const paths = [...html.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(paths.length >= 4, 'path が足りない: ' + paths.length);
  assert.strictEqual(new Set(paths).size, paths.length, '同じ path が使い回されている');
});

test('renderPop(character): 同じ roughSeed なら同じ HTML（再印刷の再現性）', () => {
  assert.strictEqual(chara(), chara());
  assert.notStrictEqual(chara(), chara({ roughSeed: 999 }));
});

test('renderPop(character): roughSeed 未指定でも安定した HTML を返す', () => {
  assert.strictEqual(chara({ roughSeed: undefined }), chara({ roughSeed: undefined }));
  assert.ok(!/NaN/.test(chara({ roughSeed: undefined })));
});

test('renderPop(character): fontScale がルート要素の --fs に乗る', () => {
  // 見出しのインライン style は常に var(--fs,1) を参照するので、ルート要素の行だけを見る
  const rootLine = (c) => t.renderPop({ ...charaContent, ...c }).split('\n')[0];
  assert.ok(rootLine({ fontScale: 1.2 }).includes('--fs:1.2'));
  assert.ok(!rootLine({ fontScale: 1 }).includes('--fs'), '倍率1で --fs を出している');
});

test('renderPop(character): 袋文字は同じ文字を3枚重ねる', () => {
  const html = chara();
  assert.strictEqual((html.match(/幸水梨/g) || []).length, 3, '3枚重ねになっていない');
  assert.ok(html.includes('class="o1"') && html.includes('class="o2"') && html.includes('class="o3"'));
});

test('renderPop(character): catch が空でも副見出し要素を出さない', () => {
  const html = chara({ catch: '' });
  assert.ok(!html.includes('class="sub"'));
  assert.ok(html.includes('幸水梨'), '商品名は出る');
});

test('renderPop: 未知の種別は従来どおり throw する', () => {
  assert.throws(() => t.renderPop({ type: 'zzz', fields: {} }), /不明な POP 種別/);
});

test('renderPop(character): 袋文字は字数に応じて縮む（nowrap の横はみ出し防止）', () => {
  // 4文字以下は上限 34cqw、5文字以上は 22cqw。短い商品名で紙面が余るのを避ける
  assert.ok(chara({}, { 商品名: 'なし' }).includes('font-size:calc(34cqw'), '短い名前が大きくならない');
  assert.ok(chara({}, { 商品名: '幸水梨' }).includes('font-size:calc(29.3cqw'), '3文字は 88/3 で頭打ち');
  assert.ok(chara({}, { 商品名: 'とうもろこし' }).includes('font-size:calc(14.6cqw'), '6文字は 88/6');
  // どの字数でも 字数×サイズ が 88cqw を超えない
  [1, 2, 3, 4, 5, 6, 8, 12, 20].forEach((n) => {
    const m = chara({}, { 商品名: 'あ'.repeat(n) }).match(/font-size:calc\(([\d.]+)cqw/);
    assert.ok(m, n + '文字でサイズが出ていない');
    assert.ok(Number(m[1]) * n <= 88.1, n + '文字で 88cqw を超える: ' + m[1]);
  });
});

test('renderPop(character): キャラ無しは見出しを中央まで広げる', () => {
  const withFig = chara({}, { 商品名: '梨' }).match(/font-size:calc\(([\d.]+)cqw/)[1];
  const noFig = chara({}, { 商品名: '梨', キャライラスト: '' }).match(/font-size:calc\(([\d.]+)cqw/)[1];
  assert.ok(Number(noFig) > Number(withFig), 'キャラ無しで見出しが大きくなっていない');
  // キャラ無しでもはみ出さない
  const m = chara({}, { 商品名: 'とうもろこし', キャライラスト: '' }).match(/font-size:calc\(([\d.]+)cqw/)[1];
  assert.ok(Number(m) * 6 <= 88.1, 'キャラ無し6文字で 88cqw を超える: ' + m);
});

test('renderPop(character): 吹き出し0件は nobubbles クラスで中央を全幅にする', () => {
  const none = chara({}, { 吹き出し: [] });
  assert.ok(none.includes('nobubbles'), '0件で nobubbles が付いていない');
  const some = chara({}, { 吹き出し: ['あまい!'] });
  assert.ok(!some.includes('nobubbles'), '1件以上で nobubbles が付いている');
  // 空文字だけの配列も0件扱い
  assert.ok(chara({}, { 吹き出し: ['', '  '] }).includes('nobubbles'));
});

test('renderPop(character): キャラ無しの見出しはキャラ有りより必ず大きい', () => {
  // キャラが無い＝見出しが主役。短い名前でも上限が下回らないこと
  ['梨', 'なし', '幸水梨', 'とうもろこし', 'ホワイトアスパラ'].forEach((name) => {
    const withFig = Number(chara({}, { 商品名: name }).match(/font-size:calc\(([\d.]+)cqw/)[1]);
    const noFig = Number(chara({}, { 商品名: name, キャライラスト: '' }).match(/font-size:calc\(([\d.]+)cqw/)[1]);
    assert.ok(noFig >= withFig, name + ': キャラ無しの方が小さい (' + noFig + ' < ' + withFig + ')');
    assert.ok(noFig * name.length <= 88.1, name + ': 88cqw を超える');
  });
});

test('renderPop(character): 切り口の印を出し、下段が空になるのを防ぐ', () => {
  const html = chara({}, { 価格: '', 生産者のひとこと: '' });
  assert.ok(html.includes('chara-foot'), '切り口があるのに下段が消えている');
  assert.ok(html.includes('cbadge'), '切り口の印が出ていない');
  assert.ok(html.includes('食感'));
  // 商品型と同じく adjust.badge で消せる
  const off = t.renderPop({ ...charaContent, adjust: { badge: false },
    fields: { ...charaContent.fields, 価格: '', 生産者のひとこと: '' } });
  assert.ok(!off.includes('cbadge'), 'badge:false で消えていない');
  assert.ok(!off.includes('chara-foot'), '中身が無いのに下段が出ている');
  // 切り口が無いときも出さない
  const none = t.renderPop({ ...charaContent, catchAngle: '',
    fields: { ...charaContent.fields, 価格: '', 生産者のひとこと: '' } });
  assert.ok(!none.includes('chara-foot'));
});
