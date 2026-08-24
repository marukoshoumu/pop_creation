/**
 * GAS サーバー側の配線検証。
 * GAS は src/*.js を単一のグローバルスコープに連結して実行するため、同じ形で読み込み、
 * 関数・定数の参照が実際に解決するかを見る。Node テストでは覆えない層のタイポや
 * 定義漏れ（api_* の未定義、種別分岐の抜け）をここで拾う。
 * GAS 固有サービスはスタブなので、副作用のある処理は呼ばない。
 */
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
// 依存順に連結（GAS 自体は順不同だが、トップレベル実行のある main.js は最後に置く）
const FILES = ['config.js', 'validation.js', 'promptBuilder.js', 'geminiClient.js',
  'storageService.js', 'popService.js', 'main.js'];

function loadServerScope() {
  const code = FILES.map((f) => `/*--- ${f} ---*/\n` + fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
  const ctx = {
    console, JSON, Math, Date, String, Number, Array, Object, isFinite, parseInt, parseFloat,
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => '' }) },
    Logger: { log() {} },
    Utilities: {}, SpreadsheetApp: {}, DriveApp: {}, LockService: {}, Session: {},
    UrlFetchApp: {}, HtmlService: {},
    module: undefined,   // GAS には module が無い（export ブロックが走らないことの再現）
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return ctx;
}

test('サーバー側: 単一スコープに連結しても構文・参照が壊れない', () => {
  assert.doesNotThrow(loadServerScope);
});

test('サーバー側: キャラクター型に必要なシンボルがすべて定義されている', () => {
  const ctx = loadServerScope();
  [
    'validateCharacterFields', 'EXTRACT_SCHEMA_CHARACTER',
    'buildCharacterExtractPrompt', 'buildCharacterPrompt', 'CHARACTER_TOUCHES',
    'listCharacters', 'saveCharacter', 'generateCharacter',
    'listScenes', 'saveScene', 'generateScene',
    'CHARACTERS_SHEET', 'CHARACTERS_HEADERS',
    'api_listCharacters', 'api_generateCharacter', 'api_saveCharacter',
    'api_listScenes', 'api_generateScene', 'api_saveScene',
  ].forEach((name) => {
    assert.notStrictEqual(typeof ctx[name], 'undefined', name + ' が未定義');
  });
});

test('サーバー側: 画像取得はキャラ専用APIを作らず既存の api_getPortrait を使う', () => {
  const ctx = loadServerScope();
  assert.strictEqual(typeof ctx.api_getPortrait, 'function');
  assert.strictEqual(typeof ctx.getPortraitData, 'function');
  assert.strictEqual(typeof ctx.api_getCharacter, 'undefined',
    'キャラ専用の取得APIは不要（getPortraitData はフォルダ内の任意ファイルを返す汎用実装）');
});

test('サーバー側: 既存2種別のAPIが消えていない（回帰防止）', () => {
  const ctx = loadServerScope();
  ['api_processInput', 'api_generateCatches', 'api_savePop', 'api_listPops', 'api_getPop',
    'api_listProducers', 'api_generatePortrait', 'api_saveProducer'].forEach((name) => {
    assert.strictEqual(typeof ctx[name], 'function', name + ' が消えた');
  });
});

test('サーバー側: api_generateCharacter は商品名が空なら弾く', () => {
  const ctx = loadServerScope();
  [undefined, {}, { 名前: '' }, { 名前: '   ' }].forEach((req) => {
    assert.throws(() => ctx.api_generateCharacter(req), /商品名/, JSON.stringify(req));
  });
});

test('サーバー側: api_generateScene は商品名が空なら弾く', () => {
  const ctx = loadServerScope();
  [undefined, {}, { 名前: '' }, { 名前: '   ' }].forEach((req) => {
    assert.throws(() => ctx.api_generateScene(req), /商品名/, JSON.stringify(req));
  });
});

test('サーバー側: api_saveScene は名前・画像が欠けたら弾く', () => {
  const ctx = loadServerScope();
  assert.throws(() => ctx.api_saveScene({ base64: 'AAA' }), /名前/);
  assert.throws(() => ctx.api_saveScene({ 名前: '夏の畑' }), /情景/);
});

test('サーバー側: api_saveCharacter は名前・画像が欠けたら弾く', () => {
  const ctx = loadServerScope();
  assert.throws(() => ctx.api_saveCharacter({ base64: 'AAA' }), /名前/);
  assert.throws(() => ctx.api_saveCharacter({ 名前: '梨' }), /イラスト/);
});

test('サーバー側: CHARACTERS_HEADERS は ID 列を持つ（行の特定を名前に依存しない）', () => {
  const ctx = loadServerScope();
  assert.strictEqual(ctx.CHARACTERS_HEADERS[0], 'ID');
  // VM コンテキストの配列は prototype が別なので、値を取り出して比較する
  assert.deepStrictEqual([...ctx.CHARACTERS_HEADERS],
    ['ID', '名前', 'イラストFileID', '画風', '雰囲気', '作成日時']);
});
