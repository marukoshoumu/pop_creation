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
  ctx.state.sceneFileId = 'SCN-FILE';
  ctx.state.roughSeed = 4242;
  ctx.state.fields = { 商品名: '幸水梨', 吹き出し: ['あまい!'] };
  ctx.state.catches = [{ キャッチ: 'シャリッ!', 切り口: '食感' }];
  const c = ctx.contentFor_(0);
  assert.strictEqual(c.type, 'character', '種別キーは type（popType ではない）');
  assert.strictEqual(c.variant, 'c1');
  assert.strictEqual(c.characterFileId, 'CHR-FILE');
  assert.strictEqual(c.sceneFileId, 'SCN-FILE', '情景の fileId が content に入っていない');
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

test('クライアント: withPortrait_ が似顔絵・キャラ・情景を別のフィールドに注入する', () => {
  const ctx = loadClientScope();
  ctx.portraitCache_['P'] = 'data:image/png;base64,PPP';
  ctx.portraitCache_['C'] = 'data:image/png;base64,CCC';
  ctx.portraitCache_['S'] = 'data:image/png;base64,SSS';
  const out = ctx.withPortrait_({ type: 'character', producerFileId: 'P', characterFileId: 'C',
    sceneFileId: 'S', fields: {} });
  assert.strictEqual(out.fields.生産者イラスト, 'data:image/png;base64,PPP');
  assert.strictEqual(out.fields.キャライラスト, 'data:image/png;base64,CCC');
  assert.strictEqual(out.fields.背景イラスト, 'data:image/png;base64,SSS');
  // キャッシュに無いものは注入しない（元の content をそのまま返す）
  const miss = { type: 'character', characterFileId: 'NOPE', fields: {} };
  assert.strictEqual(ctx.withPortrait_(miss), miss);
});

test('クライアント: pendingImages_ が未取得の似顔絵とキャラを種類つきで拾う', () => {
  const ctx = loadClientScope();
  const plain = (list) => [...list].map((x) => ({ id: x.id, kind: x.kind }));
  ctx.portraitCache_['HAVE'] = 'data:image/png;base64,X';
  assert.deepStrictEqual(
    plain(ctx.pendingImages_({ producerFileId: 'HAVE', characterFileId: 'NEED' })),
    [{ id: 'NEED', kind: 'character' }]);
  assert.deepStrictEqual(
    plain(ctx.pendingImages_({ producerFileId: 'N1', characterFileId: 'N2', sceneFileId: 'N3' })),
    [{ id: 'N1', kind: 'portrait' }, { id: 'N2', kind: 'character' }, { id: 'N3', kind: 'scene' }]);
  assert.deepStrictEqual(plain(ctx.pendingImages_({})), []);
  assert.deepStrictEqual(plain(ctx.pendingImages_(null)), []);
});

test('クライアント: fetchImage_ はキャラだけ白フチなしで切り抜く（§5.5）', async () => {
  const ctx = loadClientScope();
  // 実際の fetchImage_ を通す。runServer と cutoutUri_ はグローバル参照なので差し替えが効く
  const seen = [];
  ctx.runServer = function (name, fileId) {
    seen.push({ api: name, fileId: fileId });
    return Promise.resolve({ mimeType: 'image/png', base64: 'AAA' });
  };
  ctx.cutoutUri_ = function (uri, opts) {
    seen.push({ cutout: uri, opts: opts === undefined ? 'default' : opts });
    return Promise.resolve(uri + '#cut');
  };

  const forChara = await ctx.fetchImage_('C1', 'character');
  const forFace = await ctx.fetchImage_('P1', 'portrait');

  assert.strictEqual(forChara, 'data:image/png;base64,AAA#cut');
  assert.strictEqual(forFace, 'data:image/png;base64,AAA#cut');
  // どちらも同じ取得API（キャラ専用APIは作らない。設計書 §3.3）
  assert.deepStrictEqual(seen.filter((x) => x.api).map((x) => x.api),
    ['api_getPortrait', 'api_getPortrait']);
  // VM コンテキスト由来のオブジェクトは prototype が別なのでプロパティで見る
  const opts = seen.filter((x) => 'opts' in x).map((x) => x.opts);
  assert.strictEqual(opts[0].outline, false, 'キャラに白フチが付いている');
  assert.strictEqual(opts[1], 'default', '似顔絵の白フチが消えている（回帰）');
  // 2度目はキャッシュから返り、サーバーを叩かない
  seen.length = 0;
  assert.strictEqual(await ctx.fetchImage_('C1', 'character'), 'data:image/png;base64,AAA#cut');
  assert.deepStrictEqual(seen, [], 'キャッシュが効いていない');
});

test('クライアント: fetchImage_ は取得失敗でも例外を投げず null を返す（POPは作れる）', async () => {
  const ctx = loadClientScope();
  ctx.runServer = function () { return Promise.reject(new Error('通信に失敗しました')); };
  assert.strictEqual(await ctx.fetchImage_('X', 'character'), null);
  assert.strictEqual(await ctx.fetchImage_('', 'character'), null);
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

test('クライアント: 情景は切り抜かない（風景の空や地面が消える）', () => {
  const ctx = loadClientScope();
  // fetchImage_ の kind 分岐で scene だけ cutout を通さないこと。
  // 通すと端に連結した「ほぼ白」の空や地面が透明化されて風景が崩れる
  const src = ctx.fetchImage_.toString();
  assert.ok(/kind === 'scene'/.test(src), '情景を切り抜きから外す分岐がない');
});

test('クライアント: state の初期値に characterFileId と roughSeed がある', () => {
  const ctx = loadClientScope();
  assert.strictEqual(ctx.state.characterFileId, '');
  assert.strictEqual(ctx.state.sceneFileId, '', '情景の初期値がない');
  assert.strictEqual(typeof ctx.state.roughSeed, 'number');
});

test('クライアント: requestCatches が roughSeed を毎回引き直す（POPごとに違う線にする）', () => {
  const ctx = loadClientScope();
  ctx.collectConfirm_ = function () { return { 商品名: '梨', 吹き出し: [] }; };
  ctx.showLoading = function () {};
  ctx.runServer = function () { return { then: function () { return { catch: function () {} }; } }; };
  const seeds = new Set();
  for (let i = 0; i < 20; i++) { ctx.requestCatches(); seeds.add(ctx.state.roughSeed); }
  assert.ok(seeds.size > 15, 'seed が固定されている（全POPの輪郭が同一になる）: ' + seeds.size);
  seeds.forEach((v) => {
    assert.ok(Number.isInteger(v) && v >= 1, 'seed が正の整数でない: ' + v);
  });
});

test('クライアント: collectConfirm_ が強調語を落とさない（画面に出ない派生データ）', () => {
  const ctx = loadClientScope();
  ctx.state.popType = 'character';
  ctx.state.fields = { 商品名: '梨', 吹き出し: [], 強調語: ['たっぷり', '新鮮'] };
  // 確認画面の入力値を返すスタブ
  const vals = { 商品名: '幸水梨', 吹き出し: 'みずみずしさたっぷり!\n採れたて新鮮!',
    生産者: '佐藤さん', 生産者のひとこと: '甘いよ', 価格: '480' };
  ctx.document.querySelector = (sel) => {
    const m = sel.match(/data-field="(.+?)"/);
    return m ? { value: vals[m[1]] || '' } : null;
  };
  const out = ctx.collectConfirm_();
  assert.deepStrictEqual([...out.強調語], ['たっぷり', '新鮮'], '強調語が落ちている');
  assert.strictEqual(out.商品名, '幸水梨');
  assert.deepStrictEqual([...out.吹き出し], ['みずみずしさたっぷり!', '採れたて新鮮!']);
});

test('クライアント: 強調語が無い抽出結果でも collectConfirm_ は落ちない', () => {
  const ctx = loadClientScope();
  ctx.state.popType = 'character';
  ctx.state.fields = { 商品名: '梨', 吹き出し: [] };
  ctx.document.querySelector = (sel) =>
    /data-field="商品名"/.test(sel) ? { value: '梨' } : { value: '' };
  assert.deepStrictEqual([...ctx.collectConfirm_().強調語], []);
});
