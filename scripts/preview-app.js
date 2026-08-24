/**
 * GAS 無しで動くアプリ1枚 HTML を生成する（画面遷移の動作確認用）。
 *
 *   node scripts/preview-app.js
 *   cd $TMPDIR/hureai-preview && python3 -m http.server 8731   # file:// では動かない
 *
 * index.html の <?!= include('x') ?> を実ファイルで展開し、google.script.run を
 * ローカルスタブに差し替える。サーバー往復は 120ms 遅延でモックする。
 * 入力 → 確認 → 3案 → 印刷 → 履歴 → 再印刷 / 編集 の一巡を実ブラウザで踏める。
 */
const fs = require('fs'), path = require('path');
const OUT = process.env.PREVIEW_OUT || path.join(require('os').tmpdir(), 'hureai-preview');
fs.mkdirSync(OUT, { recursive: true });
const ROOT = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(ROOT, 'src/index.html'), 'utf8');
html = html.replace(/<\?!=\s*include\('([^']+)'\);?\s*\?>/g, (_, name) =>
  fs.readFileSync(path.join(ROOT, 'src', name + '.html'), 'utf8'));
// GAS は charset を HTTP ヘッダで、viewport を main.js の addMetaTag で付ける。
// ローカル配信ではどちらも付かないので、ハーネス側で補う（index.html は変更しない）
html = html.replace('<head>', '<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">');
// google.script.run をローカルスタブに差し替える（サーバー往復をモック）
const CORN_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 320">'
  + '<ellipse cx="100" cy="70" rx="42" ry="60" fill="#f3c034" stroke="#2b2b2b" stroke-width="4"/>'
  + '<circle cx="86" cy="66" r="5" fill="#2b2b2b"/><circle cx="114" cy="66" r="5" fill="#2b2b2b"/>'
  + '<path d="M86 86 q14 12 28 0" stroke="#2b2b2b" stroke-width="4" fill="none"/>'
  + '<path d="M60 130 h80 l14 120 h-108 z" fill="#2b2b2b" stroke="#111" stroke-width="3"/>'
  + '<path d="M100 130 l-16 40 16 26 16-26 z" fill="#fff" stroke="#2b2b2b" stroke-width="3"/>'
  + '<path d="M60 140 l-42 60 14 10 40-50z M140 140 l42 60-14 10-40-50z" fill="#f3c034" stroke="#2b2b2b" stroke-width="4"/>'
  + '<ellipse cx="72" cy="298" rx="26" ry="12" fill="#2b2b2b"/><ellipse cx="128" cy="298" rx="26" ry="12" fill="#2b2b2b"/></svg>';
const CORN_B64 = Buffer.from(CORN_SVG).toString('base64');
/* 情景のダミー: 空・丘・畑の帯だけの縦長。AI が返す情景の代わり */
const SCENE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297">'
  + '<rect width="210" height="297" fill="#bfe4f5"/>'
  + '<circle cx="168" cy="46" r="20" fill="#ffd851"/>'
  + '<ellipse cx="52" cy="40" rx="30" ry="12" fill="#fff"/>'
  + '<ellipse cx="74" cy="33" rx="22" ry="10" fill="#fff"/>'
  + '<path d="M0 178 Q52 158 105 176 Q160 194 210 172 L210 297 L0 297Z" fill="#7cb85e"/>'
  + '<path d="M0 232 Q105 216 210 230 L210 297 L0 297Z" fill="#a87a46"/>'
  + '<g stroke="#4e8c3a" stroke-width="3" fill="none">'
  + '<path d="M16 232 Q14 214 22 204"/><path d="M44 234 Q42 214 50 204"/>'
  + '<path d="M164 234 Q162 214 170 204"/><path d="M192 232 Q190 214 198 204"/></g>'
  + '</svg>';
const SCENE_B64 = Buffer.from(SCENE_SVG).toString('base64');

const stub = `<script>
/* runServer は google.script.run.withSuccessHandler(f).withFailureHandler(g)[name](...args) の形で呼ぶ。
   同じ形のスタブを用意し、サーバー往復を 120ms の遅延つきでモックする。 */
window.__HISTORY = [];
window.__SAVED = 0;
(function () {
  var CORN = 'data:image/svg+xml;base64,' + ${JSON.stringify(CORN_B64)};
  var MASTER = [{ ID: 'CHR-1', 名前: 'とうもろこし', イラストFileID: 'FAKE-CORN', 画風: 'marker', 雰囲気: '燕尾服を着た紳士' }];
  var SCENE = 'data:image/svg+xml;base64,' + ${JSON.stringify(SCENE_B64)};
  var SCENES = [{ ID: 'SCN-1', 名前: '夏の畑', イラストFileID: 'FAKE-SCENE', 画風: 'marker', 季節: '夏' }];
  var API = {
    api_listPops: function () { return window.__HISTORY; },
    api_listProducers: function () { return []; },
    api_listCharacters: function () { return MASTER; },
    api_getPortrait: function (fileId) {
      var uri = fileId === 'FAKE-SCENE' ? SCENE : CORN;
      return { mimeType: 'image/svg+xml', base64: uri.split(',')[1] };
    },
    // 種別ごとに違う項目を返す。1種類だけ返すと商品型・説明型で確認画面が組めず、
    // 実フローの検証が途中で止まる
    api_processInput: function (req) {
      var t = (req && req.popType) || 'product';
      var voice = '今年は日照りが強くて、そのぶん甘くなったよ';
      if (t === 'character') {
        return { fields: {
          商品名: 'とうもろこし',
          吹き出し: ['太陽の恵みをたっぷり浴びて育ちました', 'シャキッと食感!ジューシーな甘さ',
            '一口食べたらやみつきになるよ〜', '旬の味わいをたっぷりお届けします',
            '食卓を笑顔にしちゃうよ〜', '旬のおいしさをぜひご賞味ください',
            'あまい!おいしい!元気いっぱい!', 'ぼくも大すき'],
          強調語: ['たっぷり', '食感', 'やみつき', '笑顔', 'あまい'],
          生産者: '佐藤さん', 生産者のひとこと: voice, 価格: '380',
        }, missing: [] };
      }
      if (t === 'explain') {
        return { fields: {
          フック: 'この甘さ、朝どりだから',
          主題: 'とうもろこし',
          説明文: '朝の暗いうちに採って、その日のうちに並べています。',
          箇条書き: ['朝どり', '皮ごと蒸すと甘い', '生でも食べられる'],
          比較データ: [{ ラベル: '糖度', 対象値: 18, 比較値: 12, 単位: '度', 補足: '一般的な品種と比べて' }],
          生産者: '佐藤さん', 生産者のひとこと: voice,
        }, missing: [] };
      }
      return { fields: {
        商品名: 'とうもろこし', 補足: 'スイートコーン', 価格: '380', 容量: '2本',
        生産者: '佐藤さん', アピールポイント: ['朝どり', '皮ごと蒸すと甘い', '生でも食べられる'],
        生産者のひとこと: voice,
      }, missing: [] };
    },
    api_generateCatches: function () {
      return [{ 切り口: '食感', キャッチ: 'みんなだいすき!' },
              { 切り口: '甘さ', キャッチ: 'あま〜い!' },
              { 切り口: '旬', キャッチ: '旬のおいしさ' }];
    },
    api_generateCharacter: function () { return { mimeType: 'image/svg+xml', base64: CORN.split(',')[1] }; },
    api_saveCharacter: function () { return { ID: 'CHR-1', イラストFileID: 'FAKE-CORN' }; },
    api_listScenes: function () { return SCENES; },
    api_generateScene: function () { return { mimeType: 'image/svg+xml', base64: SCENE.split(',')[1] }; },
    api_saveScene: function () { return { ID: 'SCN-1', イラストFileID: 'FAKE-SCENE' }; },
    api_savePop: function (rec) {
      window.__SAVED++;
      window.__HISTORY.unshift({ ID: 'POP-LOCAL-' + window.__SAVED, 作成日時: '8月22日',
        種別: rec.種別, サイズ: rec.サイズ, 商品名: rec.商品名, 内容JSON: rec.内容JSON, PNGファイルID: '' });
      return { id: 'POP-LOCAL-' + window.__SAVED, thumbnailSaved: true };
    },
  };
  function runner(ok, ng) {
    var r = {
      withSuccessHandler: function (f) { return runner(f, ng); },
      withFailureHandler: function (f) { return runner(ok, f); },
    };
    Object.keys(API).forEach(function (name) {
      r[name] = function () {
        var args = [].slice.call(arguments);
        setTimeout(function () {
          try { ok(API[name].apply(null, args)); }
          catch (e) { (ng || function () {})(e); }
        }, 120);
      };
    });
    return r;
  }
  window.google = { script: { run: runner(function () {}, function () {}) } };
})();
</script>`;
const appJsMarker = fs.readFileSync(path.join(ROOT, 'src', 'appJs.html'), 'utf8');
if (!html.includes(appJsMarker)) throw new Error('appJs の展開結果が見つからない');
html = html.replace(appJsMarker, stub + '\n' + appJsMarker);

fs.writeFileSync(path.join(OUT, 'app.html'), html);
console.log('app.html written', html.length, 'chars');
