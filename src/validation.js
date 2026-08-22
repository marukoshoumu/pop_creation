/**
 * Gemini 応答の検証（純粋関数・Node テスト可能）
 * 方針: 欠け・型違いはエラーにせず空値で通し missing に列挙（画面3で人が埋める）
 */

function parseGeminiJson(text) {
  let t = String(text);
  const m = t.match(/```json\s*([\s\S]*?)\s*```/);
  if (m) t = m[1];
  return JSON.parse(t.trim());
}

function asString_(v) {
  return typeof v === 'string' ? v.trim() : '';
}

function asNumber_(v) {
  if (typeof v === 'number' && isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && isFinite(Number(v))) return Number(v);
  return null;
}

/** 価格: 数値でも文字列でも「印字する文字列」として受ける（複数価格・指定なし対応） */
function asPriceString_(v) {
  if (typeof v === 'number' && isFinite(v)) return String(v);
  if (typeof v === 'string') return v.trim();
  return '';
}

function asStringArray_(v) {
  if (!Array.isArray(v)) return [];
  return v.map(asString_).filter(function (s) { return s !== ''; });
}

function validateProductFields(obj) {
  const o = obj || {};
  const fields = {
    商品名: asString_(o['商品名']),
    補足: asString_(o['補足']),
    価格: asPriceString_(o['価格']),
    容量: asString_(o['容量']),
    生産者: asString_(o['生産者']),
    アピールポイント: asStringArray_(o['アピールポイント']),
    生産者のひとこと: asString_(o['生産者のひとこと']),
  };
  const missing = [];
  if (!fields.商品名) missing.push('商品名');
  if (!fields.容量) missing.push('容量');
  if (!fields.生産者) missing.push('生産者');
  return { fields: fields, missing: missing };
}

function validateExplainFields(obj) {
  const o = obj || {};
  const 比較データ = (Array.isArray(o['比較データ']) ? o['比較データ'] : [])
    .map(function (d) {
      d = d || {};
      return {
        ラベル: asString_(d['ラベル']),
        対象値: asNumber_(d['対象値']),
        比較値: asNumber_(d['比較値']),
        単位: asString_(d['単位']),
        補足: asString_(d['補足']),
      };
    })
    .filter(function (d) {
      // asNumber_ は数値化不能なら null を返す。isFinite(null) は true になる（0 と等価扱い）ため
      // まず null チェックしてから isFinite・0除算防止（比較値 > 0）を確認する
      return d.ラベル && d.対象値 !== null && d.比較値 !== null &&
        isFinite(d.対象値) && isFinite(d.比較値) && d.比較値 > 0;
    });
  const fields = {
    フック: asString_(o['フック']),
    主題: asString_(o['主題']),
    説明文: asString_(o['説明文']),
    箇条書き: asStringArray_(o['箇条書き']),
    比較データ: 比較データ,
    生産者: asString_(o['生産者']),
    生産者のひとこと: asString_(o['生産者のひとこと']),
  };
  const missing = [];
  if (!fields.主題) missing.push('主題');
  if (!fields.説明文 && fields.箇条書き.length === 0) missing.push('説明文または箇条書き');
  return { fields: fields, missing: missing };
}

/* 吹き出しの上限。3カラムの左右カラムに4件ずつ収まる上限（設計書 §4.1） */
var BUBBLE_MAX = 8;
/* これ以上は縮小しても収まらないので採用しない。文字数で切ると助詞の途中で切れるため切らない */
var BUBBLE_MAX_LEN = 18;
/* 強調語の上限。多すぎると全部が目立って何も目立たなくなる（POPの配色は3色以下が定石） */
var EMPHASIS_MAX = 5;

function validateCharacterFields(obj) {
  const o = (obj && typeof obj === 'object') ? obj : {};
  const 吹き出し = asStringArray_(o['吹き出し'])
    .filter(function (s) { return s.length <= BUBBLE_MAX_LEN; })
    .slice(0, BUBBLE_MAX);
  // 強調語は吹き出しに実際に現れる語だけを残す（無い語をマーカー指定しても意味がないため）
  const 強調語 = asStringArray_(o['強調語'])
    .filter(function (w) { return w.length >= 2 && w.length <= 8; })
    .filter(function (w) { return 吹き出し.some(function (b) { return b.indexOf(w) >= 0; }); })
    .slice(0, EMPHASIS_MAX);
  const fields = {
    商品名: asString_(o['商品名']),
    吹き出し: 吹き出し,
    強調語: 強調語,
    生産者: asString_(o['生産者']),
    生産者のひとこと: asString_(o['生産者のひとこと']),
    価格: asPriceString_(o['価格']),
  };
  const missing = [];
  if (!fields.商品名) missing.push('商品名');
  if (fields.吹き出し.length === 0) missing.push('吹き出し');
  return { fields: fields, missing: missing };
}

// Node テスト用エクスポート（GAS では module が未定義なので無視される）
if (typeof module !== 'undefined') {
  module.exports = {
    parseGeminiJson, validateProductFields, validateExplainFields, validateCharacterFields,
  };
}
