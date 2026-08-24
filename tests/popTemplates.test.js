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
  assert.ok(Math.abs(narrow * 22.5 / 100 - wide * 48.1 / 100) < 0.03,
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
  // キャッチは「前置き＋強調句」の2段に分かれて出る（参考写真の見出しの構造）。
  // 文字を落としていないことを両方の断片で確かめる
  assert.ok(html.includes('シャリッ!'), 'キャッチの前置きが出ていない');
  assert.ok(html.includes('ジュワ〜ッ!'), 'キャッチの強調句が出ていない');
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

/* ===== スロット配置（2026-08-24 の作り直し）=====
 * グリッドをやめて絶対配置のスロットにした。参考写真が手描きのコラージュで
 * 「不均一・重なり・回転」で成り立っており、CSS Grid が強制する
 * 「均等・軸整列・非重複」では実機評価が「置いただけ」だったため。
 * グリッドが担っていた保証（紙面外に出ない・重ならない）はここと
 * scripts/check-chara.js で担保する。
 */

test('charaSlots_: 件数ぶんのスロットを返す（上限は仕様の数）', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    for (let n = 0; n <= 8; n++) {
      assert.strictEqual(t.charaSlots_(v, n, false, 1).length, n, v + '/' + n + '件');
    }
  });
});

test('charaSlots_: どのスロットも紙面の内側に収まる（飾りの逃げも含む）', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    [true, false].forEach((foot) => {
      for (let n = 1; n <= 8; n++) {
        t.charaSlots_(v, n, foot, 48213).forEach((sl, i) => {
          const l = sl.cx - sl.w / 2, r = sl.cx + sl.w / 2;
          // 飾りは箱の外 2.2cqw に出るので、端から 4cqw 以上内側にあること
          assert.ok(l >= 4, v + '/' + n + '件 #' + i + ': 左が紙面外 ' + l);
          assert.ok(r <= 96, v + '/' + n + '件 #' + i + ': 右が紙面外 ' + r);
          assert.ok(sl.cy - sl.h / 2 >= 0, v + '/' + n + '件 #' + i + ': 上が紙面外');
          assert.ok(sl.cy + sl.h / 2 <= 141.4, v + '/' + n + '件 #' + i + ': 下が紙面外');
        });
      }
    });
  });
});

test('charaSlots_: スロット同士が重ならない', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    [true, false].forEach((foot) => {
      for (let n = 2; n <= 8; n++) {
        const sl = t.charaSlots_(v, n, foot, 48213);
        for (let i = 0; i < sl.length; i++) {
          for (let j = i + 1; j < sl.length; j++) {
            const a = sl[i], b = sl[j];
            const ox = Math.min(a.cx + a.w / 2, b.cx + b.w / 2) - Math.max(a.cx - a.w / 2, b.cx - b.w / 2);
            const oy = Math.min(a.cy + a.h / 2, b.cy + b.h / 2) - Math.max(a.cy - a.h / 2, b.cy - b.h / 2);
            assert.ok(!(ox > 0 && oy > 0),
              v + '/' + n + '件: #' + i + ' と #' + j + ' が重なる');
          }
        }
      }
    });
  });
});

test('charaSlots_: 同じ seed なら同じ配置（再印刷の再現性）', () => {
  const a = t.charaSlots_('c1', 6, false, 48213);
  const b = t.charaSlots_('c1', 6, false, 48213);
  assert.deepStrictEqual(a, b);
  assert.notDeepStrictEqual(a, t.charaSlots_('c1', 6, false, 999));
});

test('charaSlots_: c3 は c1/c2 と配置が別物になる', () => {
  // c1 と c2 は同じ左右2列（列を変えると文字が小さくなるので揃えてある）。
  // 両者の差は地の絵・輪郭の形・キャラの位置・題字の色で付ける（実機の画素差分 41%）。
  // c3 だけが列構成そのものが違う
  const key = (sl) => sl.map((x) => Math.round(x.cx) + ',' + Math.round(x.cy)).join(' ');
  const a = key(t.charaSlots_('c1', 6, false, 48213));
  const c = key(t.charaSlots_('c3', 6, false, 48213));
  assert.notStrictEqual(a, c);
});

test('renderPop(character): 3案は描画結果が別物になる', () => {
  // 「案3つの違いが分からない」を防ぐ最低条件。地の絵・輪郭・キャラ位置のどれかは必ず違う
  const [a, b, c] = ['c1', 'c2', 'c3'].map((v) => chara({ variant: v }));
  assert.notStrictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.notStrictEqual(b, c);
  // 地の絵は3案すべて違う
  const bg = (h) => (h.match(/<svg class="chara-bg"[\s\S]*?<\/svg>/) || [''])[0];
  assert.notStrictEqual(bg(a), bg(b));
  assert.notStrictEqual(bg(a), bg(c));
  assert.notStrictEqual(bg(b), bg(c));
});

test('charaSlots_: c3 は件数が少ないうちは右1列（案の骨格を保つ）', () => {
  // 先頭2件は上帯の角なので、それを除いた残りが右列に来ていること
  const sl = t.charaSlots_('c3', 5, false, 48213).slice(2);
  sl.forEach((x, i) => assert.ok(x.cx > 50, 'c3 の #' + (i + 2) + ' が右列にない: ' + x.cx));
});

test('charaSlots_: c3 は件数が増えると左に列を足す（1列だと行が潰れて文字が入らない）', () => {
  const sl = t.charaSlots_('c3', 8, false, 48213).slice(2);
  assert.ok(sl.some((x) => x.cx < 50), 'c3 の8件で左列が足されていない');
});

test('charaSlots_: 行の高さが下限を保つ（潰れると長文が輪郭から溢れる）', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    [true, false].forEach((foot) => {
      t.charaSlots_(v, 8, foot, 1).forEach((sl, i) => {
        assert.ok(sl.h >= 10, v + '(foot=' + foot + ') #' + i + ': 行が ' + sl.h + ' まで潰れた');
      });
    });
  });
});

test('charaSlots_: 不正な variant / 件数でも落ちない', () => {
  ['zzz', undefined, null].forEach((v) => {
    assert.strictEqual(t.charaSlots_(v, 4, false, 1).length, 4);
  });
  [0, -3, NaN, 'abc', undefined].forEach((n) => {
    assert.ok(Array.isArray(t.charaSlots_('c1', n, false, 1)));
  });
});

test('splitCatch_: 手動改行があればそれを区切りに使う（ユーザーの意図を上書きしない）', () => {
  assert.deepStrictEqual(t.splitCatch_('みんなだいすき!\nあま〜い'),
    { lead: 'みんなだいすき!', shout: 'あま〜い' });
  // 3行以上は最終行を強調句、手前をまとめて前置きに
  assert.deepStrictEqual(t.splitCatch_('あ\nい\nう'), { lead: 'あ\nい', shout: 'う' });
  // 1行だけなら全部が強調句
  assert.deepStrictEqual(t.splitCatch_('\n甘くて\n'), { lead: '', shout: '甘くて' });
});

test('splitCatch_: 改行が無ければ区切り記号か末尾から割る', () => {
  assert.deepStrictEqual(t.splitCatch_('シャリッ! ジュワ〜ッ!'),
    { lead: 'シャリッ!', shout: 'ジュワ〜ッ!' });
  // 短いキャッチはまるごと強調句（前置きを作らない）
  assert.deepStrictEqual(t.splitCatch_('甘くて'), { lead: '', shout: '甘くて' });
  assert.deepStrictEqual(t.splitCatch_(''), { lead: '', shout: '' });
  assert.deepStrictEqual(t.splitCatch_(null), { lead: '', shout: '' });
});

test('splitCatch_: 区切りが無ければ割らない（語の途中で切らない）', () => {
  // 字数で機械的に切ると「みんなだいすき!」が「みん」＋「なだいすき!」になり意味が壊れる
  assert.deepStrictEqual(t.splitCatch_('みんなだいすき!'), { lead: '', shout: 'みんなだいすき!' });
  assert.deepStrictEqual(t.splitCatch_('あまくてみずみずしい'), { lead: '', shout: 'あまくてみずみずしい' });
});

test('splitCatch_: 文字を落とさない（前置き＋強調句で元の字が揃う）', () => {
  ['シャリッ! ジュワ〜ッ!', 'みんなだいすき! あま〜い', '甘くて',
   'あまくてみずみずしい旬のなし'].forEach((src) => {
    const r = t.splitCatch_(src);
    const joined = (r.lead + r.shout).replace(/\s/g, '');
    assert.strictEqual(joined, src.replace(/\s/g, ''), src + ' で字が落ちた');
  });
});

test('renderPop(character): 文字の大きさが吹き出しの字に効く', () => {
  // 以前は文字側に min() で頭打ちを掛けていたため「大きめ」が完全に無効だった。
  // 字は箱から算出するので、箱（と譲るキャラの幅）のほうを伸縮させる。
  // 帯が行で埋まっているときは箱の高さが伸びず、幅ぶんしか効かないので
  // 「1つも小さくならない・少なくとも1つは大きくなる」を不変条件にする
  const sizes = (fsv) => [...chara({ fontScale: fsv })
    .matchAll(/t-\w+" style="[^"]*font-size:([\d.]+)cqw/g)].map((m) => Number(m[1]));
  const base = sizes(1), big = sizes(1.15), small = sizes(0.85);
  assert.strictEqual(big.length, base.length);
  // 題字には調整を掛けない（掛けると帯を食ってリングが縮み、本文が逆に小さくなる）
  base.forEach((v, i) => assert.ok(big[i] > v, '#' + i + ': 大きめで字が大きくならない'));
  base.forEach((v, i) => assert.ok(small[i] < v, '#' + i + ': 小さめで字が小さくならない'));
  const titleOf = (fsv) => /class="main" style="font-size:([\d.]+)cqw/.exec(chara({ fontScale: fsv }))[1];
  assert.strictEqual(titleOf(1.15), titleOf(1), '題字に文字サイズ調整が掛かっている');
  // 二重適用していないこと（文字側に var(--fs) を残すと輪郭から出る）
  assert.ok(!/t-\w+" style="[^"]*var\(--fs/.test(chara({ fontScale: 1.15 })),
    '吹き出しの文字に --fs が二重に掛かっている');
});

test('renderPop(character): 同じ列の吹き出しは同じ幅（揺らぎで幅を変えない）', () => {
  // 揺らぎを掛けた cx から個別に食い込みを詰めていたため、同じ列でも幅が変わり
  // 文字サイズが 3.6cqw と 4.4cqw に散った
  const boxes = [...chara().matchAll(/t-\w+" style="left:([\d.-]+)cqw;top:[\d.-]+cqw;width:([\d.]+)cqw/g)]
    .map((m) => ({ l: Number(m[1]), w: Number(m[2]) }));
  const byCol = new Map();
  boxes.forEach((b) => {
    const key = b.l < 50 ? 'L' : 'R';
    if (!byCol.has(key)) byCol.set(key, []);
    byCol.get(key).push(b.w);
  });
  byCol.forEach((ws, k) => {
    assert.ok(Math.max(...ws) - Math.min(...ws) < 0.2, k + '列の幅が揺らぎで変わった: ' + ws.join(','));
  });
});

test('renderPop(character): 吹き出しがキャラに深く食い込まない', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    const html = chara({ variant: v });
    const fm = /chara-mid" style="left:([\d.]+)cqw;top:([\d.]+)cqw;width:([\d.]+)cqw;height:([\d.]+)cqw/.exec(html);
    assert.ok(fm, v + ': キャラ枠が出ていない');
    const fx = [+fm[1], +fm[1] + +fm[3]], fy = [+fm[2], +fm[2] + +fm[4]];
    [...html.matchAll(/class="b h\d t-\w+" style="left:([\d.-]+)cqw;top:([\d.-]+)cqw;width:([\d.]+)cqw;height:([\d.]+)cqw/g)]
      .forEach((m, i) => {
        const bx = [+m[1], +m[1] + +m[3]], by = [+m[2], +m[2] + +m[4]];
        const ox = Math.min(bx[1], fx[1]) - Math.max(bx[0], fx[0]);
        const oy = Math.min(by[1], fy[1]) - Math.max(by[0], fy[0]);
        if (ox <= 0 || oy <= 0) return;   // 枠が交差していなければ食い込みではない
        assert.ok(ox <= 7.5, v + ' #' + i + ': キャラに ' + ox.toFixed(1) + 'cqw 食い込む');
      });
  });
});

test('renderPop(character): 吹き出しは絶対配置で位置と寸法が入る', () => {
  const html = chara();
  const boxes = [...html.matchAll(/class="b h\d t-(\w+)" style="left:([\d.-]+)cqw;top:([\d.-]+)cqw;width:([\d.]+)cqw;height:([\d.]+)cqw/g)];
  assert.strictEqual(boxes.length, 4, '吹き出しの数が合わない');
  boxes.forEach((m, i) => {
    assert.ok(['main', 'sub', 'small'].includes(m[1]), '#' + i + ': 階層が不正 ' + m[1]);
    assert.ok(Number(m[2]) >= 0 && Number(m[2]) + Number(m[4]) <= 100.1, '#' + i + ': 横が紙面外');
  });
});

test('renderPop(character): 地の絵を敷く（案ごとに違う絵）', () => {
  const bg = (v) => (chara({ variant: v }).match(/<svg class="chara-bg"[\s\S]*?<\/svg>/) || [''])[0];
  const a = bg('c1'), b = bg('c2'), c = bg('c3');
  assert.ok(a && b && c, '地の絵が出ていない');
  assert.notStrictEqual(a, b);
  assert.notStrictEqual(a, c);
  assert.notStrictEqual(b, c);
  assert.ok(c.includes('bg-trunk'), 'c3 に木の幹が無い');
  assert.ok(b.includes('bg-sky'), 'c2 に空が無い');
  assert.ok(a.includes('bg-leaf'), 'c1 に葉が無い');
});

test('charaGroundSvg_: 同じ seed なら同じ絵（再印刷の再現性）', () => {
  assert.strictEqual(t.charaGroundSvg_('c3', 48213), t.charaGroundSvg_('c3', 48213));
  assert.notStrictEqual(t.charaGroundSvg_('c3', 1), t.charaGroundSvg_('c3', 2));
});

test('charaGroundSvg_: 座標に NaN を含まない', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    [1, 48213, 999999].forEach((seed) => {
      assert.ok(!/NaN/.test(t.charaGroundSvg_(v, seed)), v + '/' + seed);
    });
  });
});

test('renderPop(character): AI情景はデータURIだけ敷く（外部URLを弾く）', () => {
  const ok = chara({}, { 背景イラスト: DATA_URI });
  assert.ok(ok.includes('class="chara-scene"'), 'データURIの情景が敷かれていない');
  ['https://evil.example/x.png', 'javascript:alert(1)', 'data:text/html,<script>'].forEach((bad) => {
    const html = chara({}, { 背景イラスト: bad });
    assert.ok(!html.includes('chara-scene'), bad + ' を敷いてしまった');
  });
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
  assert.strictEqual((html.match(/class="b h\d t-\w+"/g) || []).length, 2);
});

test('renderPop(character): 長い文言は字が小さくなる（long クラスは廃止）', () => {
  // 以前は 13字以上に long クラスを付けて CSS で縮めていたが、
  // 文字サイズをスロットの寸法と字数から算出するようになったので不要になった
  // 文字サイズは箱から算出した素の cqw で出る（--fs は箱側に掛かるので文字側では掛けない）
  const fs = (text) => {
    const m = new RegExp('class="b h\\d t-\\w+" style="[^"]*font-size:([\\d.]+)cqw')
      .exec(chara({}, { 吹き出し: [text] }));
    assert.ok(m, text + ' で文字サイズが出ていない');
    return Number(m[1]);
  };
  // 複数行になる長さの中では、長いほうが小さくなる
  assert.ok(fs('あ'.repeat(16)) < fs('あ'.repeat(12)), '16字が12字より大きい（逆転）');
  /* 7字以下は語割れを避けるため必ず1行にする（「甘くて美／味しい」を防ぐ）。
     1行だと幅で頭打ちになるので、4行に折れる16字とほぼ同じ大きさになることがある。
     厳密な単調性は成り立たないので、逆転しても差が僅かであることだけ確かめる */
  assert.ok(fs('あ'.repeat(16)) <= fs('みずみずしい') + 0.2,
    '16字が6字より明確に大きい（1行固定の副作用が大きすぎる）');
  assert.ok(!/ long"/.test(chara()), 'long クラスが残っている');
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
  // 題字帯に収める。上限は 21cqw（キャラ有り）。袋文字のフチが左右に 4cqw 張り出すので
  // 字数×サイズは 90-4=86cqw に収める
  const size = (name, over) => {
    const html = chara(over || {}, { 商品名: name });
    const m = /class="main" style="font-size:([\d.]+)cqw/.exec(html);
    assert.ok(m, name + ' で題字のサイズが出ていない');
    return Number(m[1]);
  };
  /* 上限 22cqw。28 にすると「なし」が紙面の縦 23%（67mm）を占め、参考写真の
     「梨ちゃん」（約18%）より大きくなり、リングと下段の余裕も無くなる */
  assert.strictEqual(size('なし'), 22, '短い名前が上限まで大きくならない');
  assert.strictEqual(size('幸水梨'), 22, '3文字も上限で頭打ち');
  assert.ok(size('とうもろこし') < 22, '6文字は上限より小さくなる');
  // どの字数でも 字数×サイズ がフチの逃げを引いた幅を超えない
  [1, 2, 3, 4, 5, 6, 8, 12, 20].forEach((n) => {
    assert.ok(size('あ'.repeat(n)) * n <= 86.1, n + '文字で 86cqw を超える');
  });
});

test('renderPop(character): キャラ無しは題字を大きくする（題字が主役になる）', () => {
  const withFig = /class="main" style="font-size:([\d.]+)cqw/.exec(chara({}, { 商品名: '梨' }))[1];
  const titleSize = (over) =>
    Number(/class="main" style="font-size:([\d.]+)cqw/.exec(chara({}, over))[1]);
  const noFig = titleSize({ 商品名: '梨', キャライラスト: '' });
  assert.ok(noFig > Number(withFig), 'キャラ無しで題字が大きくなっていない');
  // キャラ無しでもはみ出さない（フチの逃げ 4cqw を引いた 86cqw に収める）
  assert.ok(titleSize({ 商品名: 'とうもろこし', キャライラスト: '' }) * 6 <= 86.1,
    'キャラ無し6文字で 86cqw を超える');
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
  // 袋文字のサイズは素の cqw で出る（--fs は charaFit_ が JS 側で掛けるため）
  const titleSize = (over) =>
    Number(/class="main" style="font-size:([\d.]+)cqw/.exec(chara({}, over))[1]);
  ['梨', 'なし', '幸水梨', 'とうもろこし', 'ホワイトアスパラ'].forEach((name) => {
    const withFig = titleSize({ 商品名: name });
    const noFig = titleSize({ 商品名: name, キャライラスト: '' });
    assert.ok(noFig >= withFig, name + ': キャラ無しの方が小さい (' + noFig + ' < ' + withFig + ')');
    // 幅は 90-4=86cqw に収める（題字帯は全幅を使えるようになった）
    assert.ok(noFig * name.length <= 86.1, name + ': 86cqw を超える');
  });
});

test('renderPop(character): 価格もひとことも無いときは下段を出さず切り口を角の印にする', () => {
  // バッジだけのために下段を残すと、左下に小さな箱が取り残されて紙面の下 1/4 が空く
  // （価格もひとことも任意なので、実運用ではこの形が珍しくない）
  const html = chara({}, { 価格: '', 生産者のひとこと: '' });
  assert.ok(!html.includes('chara-foot'), '中身が切り口だけなのに下段が出ている');
  assert.ok(html.includes('cstamp'), '角の印が出ていない');
  assert.ok(html.includes('食感'));
  assert.ok(html.includes('pop chara c1') && / nofoot/.test(html), 'ルートに nofoot が付いていない');
  // 価格があるときは従来どおり下段にバッジを置く
  const withPrice = chara({}, { 価格: '480', 生産者のひとこと: '' });
  assert.ok(withPrice.includes('chara-foot') && withPrice.includes('cbadge'));
  assert.ok(!withPrice.includes('cstamp'), '下段があるのに角の印も出ている');
  // 商品型と同じく adjust.badge で消せる
  const off = t.renderPop({ ...charaContent, adjust: { badge: false },
    fields: { ...charaContent.fields, 価格: '', 生産者のひとこと: '' } });
  assert.ok(!off.includes('cbadge') && !off.includes('cstamp'), 'badge:false で消えていない');
  assert.ok(!off.includes('chara-foot'), '中身が無いのに下段が出ている');
});

test('charaSlots_: 下段があるぶんリングは上へ詰まる（下段に被らない）', () => {
  ['c1', 'c2', 'c3'].forEach((v) => {
    const withFoot = t.charaSlots_(v, 6, true, 48213);
    const noFoot = t.charaSlots_(v, 6, false, 48213);
    const bottom = (sl) => Math.max.apply(null, sl.map((x) => x.cy + x.h / 2));
    assert.ok(bottom(withFoot) < bottom(noFoot), v + ': 下段があるのにリングが詰まらない');
    // 下段は最下 26cqw を使うので、そこに食い込まないこと
    assert.ok(bottom(withFoot) <= 141.4 - 26 + 0.1, v + ': リングが下段に食い込む');
  });
});
