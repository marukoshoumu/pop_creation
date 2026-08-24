const { test } = require('node:test');
const assert = require('node:assert');
const p = require('../src/promptBuilder.js');

test('buildExtractPrompt(product): 必須項目の指示を含む', () => {
  const s = p.buildExtractPrompt('product', '');
  ['商品名', '価格', '容量', '生産者', 'アピールポイント'].forEach((k) =>
    assert.ok(s.includes(k), k + ' が含まれない'));
  assert.ok(s.includes('わからない項目は'), '不明時の指示がない');
});

test('buildExtractPrompt(explain): 説明型項目の指示を含む', () => {
  const s = p.buildExtractPrompt('explain', '');
  ['フック', '主題', '説明文', '箇条書き', '比較データ'].forEach((k) =>
    assert.ok(s.includes(k)));
});

test('buildExtractPrompt: 追加指示が末尾に付く', () => {
  const s = p.buildExtractPrompt('product', '方言はそのまま残す');
  assert.ok(s.includes('方言はそのまま残す'));
});

test('buildCatchesPrompt: 3案・切り口・価格商品名を含めない指示', () => {
  const s = p.buildCatchesPrompt({ 商品名: 'わさびパウダー', 価格: 756 }, 'product');
  assert.ok(s.includes('3'));
  assert.ok(s.includes('切り口'));
  assert.ok(s.includes('キャッチ本文に含めない'), '価格・商品名を含めない指示がない');
  assert.ok(s.includes('わさびパウダー'), '確定内容が渡っていない');
});

test('buildCatchesPrompt: 鍵フレーズ抽出ルール（創作禁止・切り出し・28文字目安）', () => {
  const s = p.buildCatchesPrompt({ 商品名: 'トマト' }, 'product');
  assert.ok(s.includes('抜き出'), '抜き出し指示がない');
  assert.ok(s.includes('言い換え') && s.includes('禁止'), '言い換え禁止がない');
  assert.ok(!s.includes('問いかけ型'), '旧文体型が残っている');
  assert.ok(!s.includes('本音・つぶやき型'), '旧文体型が残っている');
  assert.ok(s.includes('28'), '28文字目安がない');
  assert.ok(s.includes('アピールポイント') || s.includes('箇条書き') || s.includes('ひとこと'),
    '元ネタフィールドの指示がない');
  assert.ok(s.includes('美味しい') && s.includes('禁止'), '汎用ほめ言葉の新規追加禁止がない');
  assert.ok(s.includes('誇大') || s.includes('日本一'), '誇大表現禁止がない');
  assert.ok(s.includes('4文字以内'), '切り口ラベル長の指示がない');
  assert.ok(!s.includes('オノマトペ'), 'オノマトペ上限（廃止）が残っている');
});

test('buildCatchesPrompt: avoid 指定で回避リストが付く / 無指定なら付かない', () => {
  const avoid = ['朝どりの香り、そのまま', 'シャキッと甘い'];
  const s = p.buildCatchesPrompt({ 商品名: 'トマト' }, 'product', avoid);
  assert.ok(s.includes('似た') && (s.includes('避け') || s.includes('避けて')), '回避指示がない');
  avoid.forEach((a) => assert.ok(s.includes(a), a + ' が回避リストにない'));
  const s2 = p.buildCatchesPrompt({ 商品名: 'トマト' }, 'product');
  assert.ok(!s2.includes('前回の案'), '無指定なのに回避リスト節が付いた');
  const s3 = p.buildCatchesPrompt({ 商品名: 'トマト' }, 'product', []);
  assert.ok(!s3.includes('前回の案'), '空配列なのに回避リスト節が付いた');
});

test('buildExtractPrompt: 話し言葉・非カタログ文体の指示を含む', () => {
  assert.ok(p.buildExtractPrompt('product', '').includes('体言止め'),
    '商品型アピールポイントの文体指示がない');
  const e = p.buildExtractPrompt('explain', '');
  assert.ok(e.includes('話し言葉') && e.includes('カタログ'), '説明型の文体指示がない');
});

test('buildPortraitPrompt: 文字を描かない制約とタッチ切替（不正は水彩）', () => {
  const s = p.buildPortraitPrompt('suisai');
  assert.ok(s.includes('文字') && s.includes('描かない'), '文字禁止の指示がない');
  assert.ok(s.includes('水彩'), '水彩タッチがない');
  assert.ok(s.includes('クローズアップ') && s.includes('白一色'), '構図指定がない');
  assert.ok(s.includes('全身') && s.includes('描かない'), '全身を描かない指示がない');
  assert.ok(p.buildPortraitPrompt('enpitsu').includes('色鉛筆'));
  assert.ok(p.buildPortraitPrompt('senga').includes('線画'));
  assert.ok(p.buildPortraitPrompt('xxx').includes('水彩'), '不正タッチが水彩にフォールバックしない');
});

test('buildGeminiRequest: テキストのみ', () => {
  const r = p.buildGeminiRequest({ prompt: 'テスト', schema: p.CATCHES_SCHEMA });
  assert.strictEqual(r.contents[0].parts.length, 1);
  assert.strictEqual(r.contents[0].parts[0].text, 'テスト');
  assert.strictEqual(r.generationConfig.responseMimeType, 'application/json');
  assert.ok(r.generationConfig.responseSchema);
});

test('buildGeminiRequest: 音声は inlineData が先頭', () => {
  const r = p.buildGeminiRequest({
    prompt: '文字起こしして抽出',
    schema: p.EXTRACT_SCHEMA_PRODUCT,
    audio: { mimeType: 'audio/mp4', base64: 'AAAA' },
  });
  assert.strictEqual(r.contents[0].parts.length, 2);
  assert.strictEqual(r.contents[0].parts[0].inlineData.mimeType, 'audio/mp4');
  assert.strictEqual(r.contents[0].parts[1].text, '文字起こしして抽出');
});

test('EXTRACT_SCHEMA_PRODUCT: 価格は STRING（複数価格・指定なし対応）', () => {
  assert.strictEqual(p.EXTRACT_SCHEMA_PRODUCT.properties.価格.type, 'STRING');
});

test('buildExtractPrompt(product): 価格の抽出ルール（単一は数字のみ・複数はそのまま・無ければ空）', () => {
  const s = p.buildExtractPrompt('product', '');
  assert.ok(s.includes('単一価格'), '単一価格の指示がない');
  assert.ok(s.includes('言われたとおり'), '複数価格の指示がない');
});

/* ===== キャラクター型 ===== */

test('EXTRACT_SCHEMA_CHARACTER: 吹き出しが必須・アピールポイントは持たない', () => {
  const s = p.EXTRACT_SCHEMA_CHARACTER;
  assert.deepStrictEqual(s.required, ['商品名', '吹き出し']);
  assert.strictEqual(s.properties.吹き出し.type, 'ARRAY');
  assert.strictEqual(s.properties.吹き出し.items.type, 'STRING');
  assert.ok(!('アピールポイント' in s.properties), 'アピールポイントは商品型のフィールド');
  assert.ok(!('比較データ' in s.properties), '比較データは説明型のフィールド');
  assert.ok(s.properties.価格.nullable, '価格は任意');
  assert.strictEqual(s.properties.価格.type, 'STRING', '価格は文字列（複数価格対応）');
});

test('buildExtractPrompt: character は専用プロンプトに委譲する', () => {
  const c = p.buildExtractPrompt('character', '');
  assert.strictEqual(c, p.buildCharacterExtractPrompt(''));
  assert.ok(c.includes('吹き出し'));
  assert.ok(!c.includes('比較データ'), '説明型の指示が混ざっている');
  assert.ok(!c.includes('アピールポイント'), '商品型の指示が混ざっている');
});

test('buildExtractPrompt: 既存2種別の文言は変わらない（回帰防止）', () => {
  assert.ok(p.buildExtractPrompt('product', '').includes('アピールポイント'));
  assert.ok(p.buildExtractPrompt('explain', '').includes('比較データ'));
  // 未知の種別は従来どおり説明型にフォールバック
  assert.strictEqual(p.buildExtractPrompt('zzz', ''), p.buildExtractPrompt('explain', ''));
});

test('buildCharacterExtractPrompt: 原文そのまま・字数・件数の指示が入る', () => {
  const s = p.buildCharacterExtractPrompt('');
  assert.ok(/言い換え/.test(s), '言い換え禁止の指示がない');
  assert.ok(s.includes('8〜14'), '字数の指示がない');
  assert.ok(s.includes('6〜8'), '件数の指示がない');
  assert.ok(/創作で埋めない/.test(s), '足りないときに創作しない歯止めがない');
  assert.ok(/創作で埋めない|創作/.test(s), '不足時に創作しない指示がない');
});

test('buildCharacterExtractPrompt: 追加指示を末尾に足す / 空なら足さない', () => {
  assert.ok(p.buildCharacterExtractPrompt('方言はそのまま').includes('方言はそのまま'));
  assert.ok(!p.buildCharacterExtractPrompt('').includes('追加指示'));
});

test('buildCatchesPrompt: 種別ラベルが3値になる', () => {
  const f = { 商品名: '梨', 吹き出し: ['あまい!'] };
  assert.ok(p.buildCatchesPrompt(f, 'product').includes('商品型（棚札）'));
  assert.ok(p.buildCatchesPrompt(f, 'explain').includes('説明型（A4）'));
  const c = p.buildCatchesPrompt(f, 'character');
  assert.ok(c.includes('キャラクター型（A4）'), 'character が説明型と誤表示される');
  assert.ok(!c.includes('説明型（A4）'));
});

test('buildCatchesPrompt: character は擬音語を許すが創作は禁じる指示が入る', () => {
  const c = p.buildCatchesPrompt({ 商品名: '梨' }, 'character');
  assert.ok(/擬音語|オノマトペ/.test(c), 'キャラクター型専用のトーン指示がない');
  assert.ok(/創作/.test(c), '無い擬音語を創作しない指示がない');
  // 既存2種別にはこの指示を混ぜない
  assert.ok(!/擬音語/.test(p.buildCatchesPrompt({}, 'explain')));
});

test('buildCharacterPrompt: 商品名・画風・文字禁止・輪郭線が入る', () => {
  const s = p.buildCharacterPrompt('とうもろこし', 'marker', '');
  assert.ok(s.includes('とうもろこし'));
  assert.ok(s.includes('マーカー'), '画風の指定がない');
  assert.ok(s.includes('黒い輪郭線'), '紙に溶けないための輪郭指定がない');
  assert.ok(/文字・数字・ロゴ/.test(s), '文字を描かせない指示がない');
  // 「白背景」ではなく「純白」まで書かせる。クリーム色や影が入ると
  // クライアントのフラッドフィル切り抜きが空振りし、キャラが余白ごと縮んで出る
  assert.ok(s.includes('純白'), '切り抜き前提の純白背景指定がない');
  assert.ok(/影・グラデーション/.test(s), '背景に影やグラデーションを描かせない指示がない');
});

test('buildCatchesPrompt: キャラ型では強調句の前に空白を入れさせる', () => {
  // 描画側は空白を境に「小さい前置き＋極大の一句」の2段に組む。区切りが無いと
  // 全体が一つの大きな袋文字になり階層が作れない（語の途中で機械的に割るのは危険）
  const s = p.buildCatchesPrompt({ 商品名: '梨' }, 'character');
  assert.ok(/半角空白/.test(s), '空白で区切らせる指示がない');
  assert.ok(/末尾に置き/.test(s), '強調句を末尾に置く指示がない');
  assert.ok(/言葉そのものは変えないで/.test(s), '語を変えさせない歯止めがない');
  // 商品型・説明型には出さない（2段組みはキャラ型だけの構造）
  assert.ok(!/半角空白/.test(p.buildCatchesPrompt({}, 'product')));
  assert.ok(!/半角空白/.test(p.buildCatchesPrompt({}, 'explain')));
});

test('buildCharacterPrompt: 商品と融合した姿を最優先で指示する', () => {
  // 「擬人化」だけでは人型のキャラが出て商品に見えない
  // （2026-08-23 の実機で「なし」が緑髪の女の子になり、梨に見えなかった）
  const s = p.buildCharacterPrompt('とうもろこし', 'marker', '');
  assert.ok(/商品そのものが体または頭/.test(s), '商品と融合させる指示がない');
  assert.ok(/人間に商品を持たせるのではなく/.test(s), '人型になるのを禁じていない');
  assert.ok(s.includes('とうもろこし'), '商品名が入っていない');
  assert.ok(/濃い色/.test(s), '塗りを濃くする指示がない（淡いと紙に溶ける）');
  // 参考写真の紙面の締まりは黒いタキシードのような暗部が作っている（明暗の幅 142 vs 185〜194）
  assert.ok(/暗い部分/.test(s), '絵の中に暗部を作らせる指示がない');
});

test('buildScenePrompt: 上半分を空けさせ、文字とキャラを描かせない', () => {
  const s = p.buildScenePrompt('とうもろこし', 'suisai', '夏');
  assert.ok(s.includes('とうもろこし'));
  assert.ok(s.includes('夏'), '季節が入っていない');
  assert.ok(/上半分/.test(s), '上半分を空ける指示がない（文字が読めなくなる）');
  assert.ok(/中央/.test(s), '中央を空ける指示がない（キャラを重ねる）');
  assert.ok(/文字・数字・ロゴ・吹き出し・人物・キャラクター/.test(s),
    '文字やキャラを描かせない指示がない');
  assert.ok(s.includes('水彩'), '画風が反映されていない');
  // 淡い水彩で返ると明暗の幅が参考写真の半分になる（実測 105 vs 185〜194）
  assert.ok(/暗い部分/.test(s), '暗部を作らせる指示がない');
});

test('buildScenePrompt: 季節が空なら季節の行を出さない', () => {
  assert.ok(!p.buildScenePrompt('梨', 'marker', '').includes('季節'));
});

test('buildScenePrompt: 不正な画風は marker にフォールバック', () => {
  assert.strictEqual(p.buildScenePrompt('梨', 'xxx', ''), p.buildScenePrompt('梨', 'marker', ''));
});

test('buildCharacterPrompt: 不正な画風は marker にフォールバック', () => {
  assert.strictEqual(p.buildCharacterPrompt('梨', 'xxx', ''), p.buildCharacterPrompt('梨', 'marker', ''));
  assert.strictEqual(p.buildCharacterPrompt('梨', undefined, ''), p.buildCharacterPrompt('梨', 'marker', ''));
});

test('buildCharacterPrompt: 画風3種はそれぞれ違う指示になる', () => {
  const m = p.buildCharacterPrompt('梨', 'marker', '');
  const e = p.buildCharacterPrompt('梨', 'enpitsu', '');
  const s = p.buildCharacterPrompt('梨', 'suisai', '');
  assert.notStrictEqual(m, e);
  assert.notStrictEqual(e, s);
  assert.ok(e.includes('色鉛筆'));
  assert.ok(s.includes('水彩'));
});

test('buildCharacterPrompt: 雰囲気は空なら行そのものを出さない', () => {
  assert.ok(!p.buildCharacterPrompt('梨', 'marker', '').includes('雰囲気'));
  const s = p.buildCharacterPrompt('梨', 'marker', '燕尾服を着た紳士');
  assert.ok(s.includes('燕尾服を着た紳士'));
  assert.ok(s.includes('雰囲気'));
});

test('buildCharacterPrompt: 商品名が空でも落ちない', () => {
  assert.ok(p.buildCharacterPrompt(undefined, 'marker', '').includes('擬人化'));
});

test('EXTRACT_SCHEMA_CHARACTER: 強調語を持つ', () => {
  const e = p.EXTRACT_SCHEMA_CHARACTER.properties.強調語;
  assert.strictEqual(e.type, 'ARRAY');
  assert.strictEqual(e.items.type, 'STRING');
  assert.ok(/2〜6/.test(e.description), '文字数の指示がない');
  // 必須にはしない（無くてもPOPは作れる）
  assert.ok(!p.EXTRACT_SCHEMA_CHARACTER.required.includes('強調語'));
});

test('buildCharacterExtractPrompt: 強調語とコトPOPの指示が入る', () => {
  const s = p.buildCharacterExtractPrompt('');
  assert.ok(s.includes('強調語'), '強調語の指示がない');
  assert.ok(/言い換えない/.test(s), '強調語を言い換えない指示がない');
  assert.ok(/体験/.test(s), '体験価値（コトPOP）の指示がない');
  assert.ok(/語られていないことは書かない/.test(s), '創作を禁じる歯止めがない');
});
