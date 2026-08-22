/**
 * クライアント（src/appJs.html）の配線検証。
 * appJs は GAS の HtmlService で1枚のページに展開されるため、ここでは <script> の中身を
 * 取り出し、DOM とサーバー呼び出しをスタブした VM で実行する。
 * 目的は「種別を追加したときに二値分岐を取り残していないか」を機械的に押さえること
 * （設計書 §3.2）。DOM の見た目は対象外で、それは Playwright / 実機で見る。
 */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

/** 触られる要素をすべて返す最小の DOM スタブ */
function fakeDom() {
  const made = {};
  const mk = (id) => (made[id] = made[id] || {
    id, innerHTML: '', textContent: '', value: '', hidden: false, disabled: false, src: '',
    style: {}, files: [], classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    addEventListener() {}, setAttribute() {}, getAttribute: () => '', querySelectorAll: () => [],
    appendChild() {}, focus() {}, scrollIntoView() {},
  });
  return {
    made,
    doc: {
      getElementById: mk,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => mk('_created'),
      addEventListener() {},
      body: mk('_body'),
    },
  };
}

function loadClientScope() {
  const html = fs.readFileSync(path.join(ROOT, 'src', 'appJs.html'), 'utf8');
  const js = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const templates = fs.readFileSync(path.join(ROOT, 'shared', 'popTemplates.js'), 'utf8');
  const cutout = fs.readFileSync(path.join(ROOT, 'shared', 'imageCutout.js'), 'utf8');
  const { doc, made } = fakeDom();
  const calls = [];
  const ctx = {
    console, JSON, Math, Date, String, Number, Array, Object, Promise, isFinite, parseInt,
    setTimeout, encodeURIComponent, decodeURIComponent, Boolean,
    document: doc,
    window: { print() { calls.push('print'); }, scrollTo() {}, alert() {} },
    Image: function () { return { set src(v) {} }; },
    FileReader: function () { return { readAsDataURL() {} }; },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    // GAS のサーバー呼び出し。呼ばれた名前だけ記録し、常に保留の Promise を返す
    google: { script: { run: { withSuccessHandler: () => ({ withFailureHandler: () => ({}) }) } } },
    module: undefined,
    __calls: calls,
  };
  vm.createContext(ctx);
  vm.runInContext(templates + '\n' + cutout + '\n' + js, ctx);
  ctx.__made = made;
  return ctx;
}

test('クライアント: appJs が単体で読み込める（構文・トップレベル参照）', () => {
  assert.doesNotThrow(loadClientScope);
});

test('クライアント: RENDERABLE_TYPES に3種別すべてが入っている', () => {
  const ctx = loadClientScope();
  ['product', 'explain', 'character'].forEach((t) => {
    assert.ok(ctx.RENDERABLE_TYPES[t], t + ' が履歴サムネ・再印刷のホワイトリストに無い');
  });
});

test('クライアント: variantsFor_ が3種別で別々の variant 配列を返す', () => {
  const ctx = loadClientScope();
  assert.deepStrictEqual([...ctx.variantsFor_('product')], ['v1', 'v2', 'v3']);
  assert.deepStrictEqual([...ctx.variantsFor_('explain')], ['e1', 'e2', 'e3']);
  assert.deepStrictEqual([...ctx.variantsFor_('character')], ['c1', 'c2', 'c3']);
  // 未知の種別は従来どおり説明型にフォールバック
  assert.deepStrictEqual([...ctx.variantsFor_('zzz')], ['e1', 'e2', 'e3']);
});

test('クライアント: contentFor_ が character の content を正しい形で作る', () => {
  const ctx = loadClientScope();
  ctx.state.popType = 'character';
  ctx.state.characterFileId = 'CHR-FILE';
  ctx.state.roughSeed = 4242;
  ctx.state.fields = { 商品名: '幸水梨', 吹き出し: ['あまい!'] };
  ctx.state.catches = [{ キャッチ: 'シャリッ!', 切り口: '食感' }];
  const c = ctx.contentFor_(0);
  assert.strictEqual(c.type, 'character', '種別キーは type（popType ではない）');
  assert.strictEqual(c.variant, 'c1');
  assert.strictEqual(c.characterFileId, 'CHR-FILE');
  assert.strictEqual(c.roughSeed, 4242);
  assert.strictEqual(c.catch, 'シャリッ!');
  assert.ok(c.fields, '商品名などは fields 配下（restoreContent_ が fields を必須にしている）');
  assert.strictEqual(c.fields.商品名, '幸水梨');
  assert.strictEqual(c.商品名, undefined, 'トップレベルに商品名を置いてはいけない');
});

test('クライアント: contentFor_ は3案で c1/c2/c3 を割り当てる', () => {
  const ctx = loadClientScope();
  ctx.state.popType = 'character';
  ctx.state.fields = { 商品名: '梨', 吹き出し: [] };
  ctx.state.catches = [{ キャッチ: 'a' }, { キャッチ: 'b' }, { キャッチ: 'c' }];
  assert.deepStrictEqual([0, 1, 2].map((i) => ctx.contentFor_(i).variant), ['c1', 'c2', 'c3']);
});

test('クライアント: withPortrait_ が似顔絵とキャラを別のフィールドに注入する', () => {
  const ctx = loadClientScope();
  ctx.portraitCache_['P'] = 'data:image/png;base64,PPP';
  ctx.portraitCache_['C'] = 'data:image/png;base64,CCC';
  const out = ctx.withPortrait_({ type: 'character', producerFileId: 'P', characterFileId: 'C', fields: {} });
  assert.strictEqual(out.fields.生産者イラスト, 'data:image/png;base64,PPP');
  assert.strictEqual(out.fields.キャライラスト, 'data:image/png;base64,CCC');
  // キャッシュに無いものは注入しない（元の content をそのまま返す）
  const miss = { type: 'character', characterFileId: 'NOPE', fields: {} };
  assert.strictEqual(ctx.withPortrait_(miss), miss);
});

test('クライアント: pendingImageIds_ が未取得の似顔絵とキャラを両方拾う', () => {
  const ctx = loadClientScope();
  ctx.portraitCache_['HAVE'] = 'data:image/png;base64,X';
  assert.deepStrictEqual(
    [...ctx.pendingImageIds_({ producerFileId: 'HAVE', characterFileId: 'NEED' })], ['NEED']);
  assert.deepStrictEqual(
    [...ctx.pendingImageIds_({ producerFileId: 'NEED1', characterFileId: 'NEED2' })], ['NEED1', 'NEED2']);
  assert.deepStrictEqual([...ctx.pendingImageIds_({})], []);
  assert.deepStrictEqual([...ctx.pendingImageIds_(null)], []);
});

test('クライアント: popRecord_ が種別ごとに正しい 種別/サイズ/商品名 を返す', () => {
  const ctx = loadClientScope();
  const rec = (type, fields) => {
    ctx.state.content = { type, fields };
    return ctx.popRecord_();
  };
  const p = rec('product', { 商品名: 'わさびパウダー' });
  assert.strictEqual(p.種別, '商品型');
  assert.strictEqual(p.サイズ, '棚札');
  assert.strictEqual(p.商品名, 'わさびパウダー');

  const e = rec('explain', { 主題: '旬のやさい' });
  assert.strictEqual(e.種別, '説明型');
  assert.strictEqual(e.サイズ, 'A4縦');
  assert.strictEqual(e.商品名, '旬のやさい');

  const c = rec('character', { 商品名: '幸水梨' });
  assert.strictEqual(c.種別, 'キャラクター型');
  assert.strictEqual(c.サイズ, 'A4縦');
  assert.strictEqual(c.商品名, '幸水梨', 'character で f.主題 を見ると undefined になる');
});

test('クライアント: state の初期値に characterFileId と roughSeed がある', () => {
  const ctx = loadClientScope();
  assert.strictEqual(ctx.state.characterFileId, '');
  assert.strictEqual(typeof ctx.state.roughSeed, 'number');
});
