const { test } = require('node:test');
const assert = require('node:assert');
const v = require('../src/validation.js');

test('parseGeminiJson: ```json フェンスを除去してパース', () => {
  const raw = '```json\n{"商品名":"わさびパウダー"}\n```';
  assert.deepStrictEqual(v.parseGeminiJson(raw), { 商品名: 'わさびパウダー' });
});

test('parseGeminiJson: フェンス無しもパース', () => {
  assert.deepStrictEqual(v.parseGeminiJson('{"a":1}'), { a: 1 });
});

test('parseGeminiJson: 不正 JSON は throw', () => {
  assert.throws(() => v.parseGeminiJson('これはJSONではない'));
});

test('validateProductFields: 完全な応答', () => {
  const r = v.validateProductFields({
    商品名: 'わさびパウダー', 補足: '山葵粉末', 価格: 756, 容量: '10g',
    生産者: 'ふれあい広場', アピールポイント: ['真妻わさび100%'],
  });
  assert.strictEqual(r.fields.価格, '756');
  assert.deepStrictEqual(r.missing, []);
});

test('validateProductFields: 欠け・型違いは空値化して missing に列挙（価格は任意）', () => {
  const r = v.validateProductFields({ 商品名: 'きゅうり' });
  assert.strictEqual(r.fields.価格, '');
  assert.strictEqual(r.fields.容量, '');
  assert.deepStrictEqual(r.fields.アピールポイント, []);
  assert.ok(!r.missing.includes('価格'), '価格は任意なので missing に入れない');
  assert.ok(r.missing.includes('容量'));
  assert.ok(!r.missing.includes('商品名'));
});

test('validateProductFields: 価格は自由テキストをそのまま保持（複数価格・指定なし対応）', () => {
  const r = v.validateProductFields({ 商品名: 'x', 価格: ' S 300円 / L 500円 ' });
  assert.strictEqual(r.fields.価格, 'S 300円 / L 500円');
  const r2 = v.validateProductFields({ 商品名: 'x', 価格: '756' });
  assert.strictEqual(r2.fields.価格, '756');
});

test('validateExplainFields: 比較データの数値検証', () => {
  const r = v.validateExplainFields({
    フック: 'パンにも', 主題: '全粒粉のいいところ', 説明文: '…',
    箇条書き: ['食物繊維たっぷり'],
    比較データ: [
      { ラベル: 'ビタミンE', 対象値: 4, 比較値: 1, 単位: '倍', 補足: '' },
      { ラベル: '壊れ', 対象値: 'abc', 比較値: 1 },
    ],
  });
  assert.strictEqual(r.fields.比較データ.length, 1);
  assert.strictEqual(r.fields.比較データ[0].ラベル, 'ビタミンE');
});

test('validateExplainFields: 比較値 0 は0除算になるため比較データから除外される', () => {
  const r = v.validateExplainFields({
    フック: '', 主題: '糖質オフのいいところ', 説明文: '…',
    箇条書き: [],
    比較データ: [
      { ラベル: '糖質', 対象値: 5, 比較値: 0, 単位: 'g', 補足: '' },
      { ラベル: 'ビタミンE', 対象値: 4, 比較値: 1, 単位: '倍', 補足: '' },
    ],
  });
  assert.strictEqual(r.fields.比較データ.length, 1);
  assert.strictEqual(r.fields.比較データ[0].ラベル, 'ビタミンE');
});

/* ===== キャラクター型 ===== */

test('validateCharacterFields: 完全な応答', () => {
  const r = v.validateCharacterFields({
    商品名: '幸水梨',
    吹き出し: ['みずみずしさたっぷり!', '採れたて新鮮!', 'シャリッと食感!'],
    生産者: '佐藤さん', 生産者のひとこと: '今年は雨が少なくて甘くなったよ', 価格: 480,
  });
  assert.strictEqual(r.fields.商品名, '幸水梨');
  assert.strictEqual(r.fields.吹き出し.length, 3);
  assert.strictEqual(r.fields.価格, '480');
  assert.deepStrictEqual(r.missing, []);
});

test('validateCharacterFields: 空要素は除去する', () => {
  const r = v.validateCharacterFields({
    商品名: '梨', 吹き出し: ['あまい!', '', '   ', null, 123, 'ジューシー!'],
  });
  assert.deepStrictEqual(r.fields.吹き出し, ['あまい!', 'ジューシー!']);
});

test('validateCharacterFields: 19字以上は切らずに除外する（文の途中で切らない）', () => {
  const long19 = 'あ'.repeat(19);
  const ok18 = 'い'.repeat(18);
  const r = v.validateCharacterFields({ 商品名: '梨', 吹き出し: [ok18, long19] });
  assert.deepStrictEqual(r.fields.吹き出し, [ok18], '18字は残し19字は落とす');
});

test('validateCharacterFields: 上限8件', () => {
  const many = Array.from({ length: 12 }, (_, i) => 'あまい' + i);
  const r = v.validateCharacterFields({ 商品名: '梨', 吹き出し: many });
  assert.strictEqual(r.fields.吹き出し.length, 8);
  assert.deepStrictEqual(r.fields.吹き出し[0], 'あまい0', '先頭から採る');
});

test('validateCharacterFields: 3件でもエラーにしない（下限なし）', () => {
  const r = v.validateCharacterFields({ 商品名: '梨', 吹き出し: ['あまい!', '新鮮!', '旬!'] });
  assert.strictEqual(r.fields.吹き出し.length, 3);
  assert.deepStrictEqual(r.missing, []);
});

test('validateCharacterFields: 欠け・型違いは空値化して missing に列挙', () => {
  const r = v.validateCharacterFields({});
  assert.strictEqual(r.fields.商品名, '');
  assert.deepStrictEqual(r.fields.吹き出し, []);
  assert.strictEqual(r.fields.価格, '');
  assert.strictEqual(r.fields.生産者, '');
  assert.strictEqual(r.fields.生産者のひとこと, '');
  assert.deepStrictEqual(r.missing, ['商品名', '吹き出し']);
});

test('validateCharacterFields: null / 非オブジェクトでも落ちない', () => {
  [null, undefined, 'x', 42].forEach((bad) => {
    const r = v.validateCharacterFields(bad);
    assert.deepStrictEqual(r.fields.吹き出し, []);
    assert.deepStrictEqual(r.missing, ['商品名', '吹き出し']);
  });
});

test('validateCharacterFields: 吹き出しが配列でなくても落ちない', () => {
  const r = v.validateCharacterFields({ 商品名: '梨', 吹き出し: 'あまい!' });
  assert.deepStrictEqual(r.fields.吹き出し, []);
  assert.deepStrictEqual(r.missing, ['吹き出し']);
});

test('validateCharacterFields: 価格は自由テキストをそのまま保持（既存の任意価格仕様と同じ）', () => {
  assert.strictEqual(v.validateCharacterFields({ 価格: 'S 300円 / L 500円' }).fields.価格, 'S 300円 / L 500円');
  assert.strictEqual(v.validateCharacterFields({ 価格: null }).fields.価格, '');
});

test('validateCharacterFields: 強調語は吹き出しに実在する語だけ残す', () => {
  const r = v.validateCharacterFields({
    商品名: '梨', 吹き出し: ['みずみずしさたっぷり!', '採れたて新鮮!'],
    強調語: ['たっぷり', '新鮮', 'ジューシー', 'あ', ''],
  });
  assert.deepStrictEqual(r.fields.強調語, ['たっぷり', '新鮮'],
    '吹き出しに無い語（ジューシー）・1文字・空を残している');
});

test('validateCharacterFields: 強調語は上限5件・欠けても空配列', () => {
  const b = ['あいうえおかきくけこ'];
  const many = ['あい', 'いう', 'うえ', 'えお', 'おか', 'かき', 'きく'];
  assert.strictEqual(v.validateCharacterFields({ 吹き出し: b, 強調語: many }).fields.強調語.length, 5);
  assert.deepStrictEqual(v.validateCharacterFields({ 商品名: '梨', 吹き出し: b }).fields.強調語, []);
  assert.deepStrictEqual(v.validateCharacterFields({ 強調語: 'たっぷり' }).fields.強調語, []);
});

test('validateCharacterFields: 除外された吹き出しの語は強調語にも残らない', () => {
  // 19字以上の吹き出しは除外される。その語だけを含む強調語も落ちる
  const r = v.validateCharacterFields({
    商品名: '梨', 吹き出し: ['あまい!', 'ん'.repeat(18) + 'ジューシー'],
    強調語: ['あまい', 'ジューシー'],
  });
  assert.deepStrictEqual(r.fields.強調語, ['あまい']);
});
