/** Gemini API 呼び出し（サーバー側のみ）。呼び出しは 1 作成につき最大 2 回 */

function geminiEndpoint_() {
  var c = getConfig_();
  return 'https://generativelanguage.googleapis.com/v1beta/models/' + c.model +
    ':generateContent?key=' + c.apiKey;
}

/** 呼び出し + 応答の形状検証 + JSON パースまでを担う。パース済みオブジェクトを返す */
function callGemini_(payload) {
  var options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  };
  var lastErr;
  for (var attempt = 0; attempt < 2; attempt++) {  // 自動リトライ 1 回
    try {
      var res = UrlFetchApp.fetch(geminiEndpoint_(), options);
      var code = res.getResponseCode();
      var body = res.getContentText();
      if (code === 429) {
        var quotaErr = new Error('AIの利用枠が一時的に上限です。時間をおいて再試行するか、テキスト入力をご利用ください。');
        quotaErr.noRetry = true;  // 429 はリトライしない
        throw quotaErr;
      }
      if (code !== 200) {
        Logger.log('Gemini error ' + code + ': ' + body);
        throw new Error('AI処理に失敗しました（コード ' + code + '）。もう一度お試しください。');
      }
      var json = JSON.parse(body);
      var candidate = json.candidates && json.candidates[0];
      var text = candidate && candidate.content && candidate.content.parts && candidate.content.parts[0] &&
        candidate.content.parts[0].text;
      if (!text) {
        throw new Error('AIからの応答を読み取れませんでした。もう一度お試しください。');
      }
      try {
        return parseGeminiJson(text);
      } catch (parseErr) {
        Logger.log('Gemini JSON parse error: ' + parseErr + ' / text=' + text);
        throw new Error('AIの応答を解釈できませんでした。もう一度お試しください。');
      }
    } catch (e) {
      lastErr = e;
      if (e.noRetry) throw e;
    }
  }
  throw lastErr;
}

function extractContent(input, popType) {
  // spec: AIと保存は独立して壊れうるべき。Spreadsheet障害で抽出まで巻き添えにしない
  var extra = '';
  try {
    extra = getSettings()['プロンプト追加指示'] || '';
  } catch (e) {
    Logger.log('設定取得スキップ（プロンプト追加指示なしで続行）: ' + e.message);
  }
  var prompt = buildExtractPrompt(popType, extra);
  var schema = popType === 'product' ? EXTRACT_SCHEMA_PRODUCT
    : popType === 'character' ? EXTRACT_SCHEMA_CHARACTER : EXTRACT_SCHEMA_EXPLAIN;
  var reqOpts = { prompt: prompt, schema: schema };
  if (input.audio) {
    reqOpts.audio = input.audio;
  } else {
    reqOpts.prompt = prompt + '\n\nインタビュー内容:\n' + input.text;
  }
  var obj = callGemini_(buildGeminiRequest(reqOpts));
  if (popType === 'product') return validateProductFields(obj);
  if (popType === 'character') return validateCharacterFields(obj);
  return validateExplainFields(obj);
}

function generateCatches(fields, popType, avoid) {
  var obj = callGemini_(buildGeminiRequest({
    prompt: buildCatchesPrompt(fields, popType, avoid),
    schema: CATCHES_SCHEMA,
  }));
  var list = (obj['案'] || []).filter(function (a) { return a && a['キャッチ']; }).slice(0, 3);
  if (list.length === 0) throw new Error('キャッチ案を作れませんでした。もう一度お試しください。');
  return list;
}

/* ===== 顔写真→似顔絵イラスト（生産者マスタ登録時のみ呼ばれる） ===== */

/**
 * 顔写真から似顔絵イラストを1枚生成する。写真はAPIに送るだけで保存しない。
 * 戻り値: { mimeType, base64 }（PNG想定）
 */
function generatePortrait(photo, touch) {
  var c = getConfig_();
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + c.imageModel +
    ':generateContent?key=' + c.apiKey;
  var payload = {
    contents: [{
      parts: [
        { inlineData: { mimeType: photo.mimeType, data: photo.base64 } },
        { text: buildPortraitPrompt(touch) },
      ],
    }],
  };
  var options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  };
  var lastErr;
  for (var attempt = 0; attempt < 2; attempt++) {  // 自動リトライ 1 回
    try {
      var res = UrlFetchApp.fetch(url, options);
      var code = res.getResponseCode();
      if (code === 429) {
        var quotaErr = new Error('AIの利用枠が一時的に上限です。時間をおいてお試しください。');
        quotaErr.noRetry = true;
        throw quotaErr;
      }
      if (code !== 200) {
        Logger.log('Gemini image error ' + code + ': ' + res.getContentText());
        throw new Error('イラスト生成に失敗しました（コード ' + code + '）。もう一度お試しください。');
      }
      var json = JSON.parse(res.getContentText());
      var parts = (((json.candidates || [])[0] || {}).content || {}).parts || [];
      for (var i = 0; i < parts.length; i++) {
        var d = parts[i].inlineData;
        if (d && d.data && String(d.mimeType || '').indexOf('image/') === 0) {
          return { mimeType: d.mimeType, base64: d.data };
        }
      }
      throw new Error('AIがイラストを返しませんでした。別の写真でお試しください。');
    } catch (e) {
      lastErr = e;
      if (e.noRetry) throw e;
    }
  }
  throw lastErr;
}

/* ===== 商品名→擬人化キャラのイラスト（キャラマスタ登録時のみ呼ばれる） ===== */

/**
 * 商品名から擬人化キャラを1体生成する。写真は使わずテキストのみを入力にする。
 * 戻り値: { mimeType, base64 }（PNG想定）
 */
function generateCharacter(name, touch, mood) {
  return generateImage_(buildCharacterPrompt(name, touch, mood),
    'AIがイラストを返しませんでした。商品名や雰囲気を変えてお試しください。');
}

/**
 * キャラの背後に敷く情景を生成する（参考写真#2「夏の川辺」相当）。
 * キャラ生成と同じモデル・同じリトライ方針を使うので generateImage_ を共有する。
 */
function generateScene(name, touch, season) {
  return generateImage_(buildScenePrompt(name, touch, season),
    'AIが情景を返しませんでした。商品名や季節を変えてお試しください。');
}

/** 画像生成の共通処理（プロンプトだけが違う）。429 は即時中断、それ以外は1回リトライ */
function generateImage_(prompt, emptyMessage) {
  var c = getConfig_();
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + c.imageModel +
    ':generateContent?key=' + c.apiKey;
  var payload = {
    contents: [{ parts: [{ text: prompt }] }],
  };
  var options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true,
  };
  var lastErr;
  for (var attempt = 0; attempt < 2; attempt++) {  // 自動リトライ 1 回
    try {
      var res = UrlFetchApp.fetch(url, options);
      var code = res.getResponseCode();
      if (code === 429) {
        var quotaErr = new Error('AIの利用枠が一時的に上限です。時間をおいてお試しください。');
        quotaErr.noRetry = true;
        throw quotaErr;
      }
      if (code !== 200) {
        Logger.log('Gemini image error ' + code + ': ' + res.getContentText());
        throw new Error('イラスト生成に失敗しました（コード ' + code + '）。もう一度お試しください。');
      }
      var json = JSON.parse(res.getContentText());
      var parts = (((json.candidates || [])[0] || {}).content || {}).parts || [];
      for (var i = 0; i < parts.length; i++) {
        var d = parts[i].inlineData;
        if (d && d.data && String(d.mimeType || '').indexOf('image/') === 0) {
          return { mimeType: d.mimeType, base64: d.data };
        }
      }
      throw new Error(emptyMessage);
    } catch (e) {
      lastErr = e;
      if (e.noRetry) throw e;
    }
  }
  throw lastErr;
}

/** GAS エディタから手動実行するスモークテスト */
function smokeGemini() {
  var r = extractContent({
    text: '生産者の佐藤さん。真妻という一番いい品種のわさびだけを粉にした。水で溶くだけでおろしたてみたいな香り。10gで756円。',
  }, 'product');
  Logger.log(JSON.stringify(r, null, 2));
  Logger.log(JSON.stringify(generateCatches(r.fields, 'product'), null, 2));
}

/** 似顔絵生成のスモークテスト: Drive に写真を置き、そのファイルIDを入れて手動実行 */
function smokePortrait() {
  var photoFileId = 'ここに写真のDriveファイルIDを入れて実行';
  var blob = DriveApp.getFileById(photoFileId).getBlob();
  var r = generatePortrait(
    { mimeType: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) }, 'suisai');
  Logger.log('portrait: ' + r.mimeType + ' / 約' + Math.round(r.base64.length * 3 / 4 / 1024) + 'KB');
}

/**
 * キャラ生成のスモークテスト（GASエディタから手動実行）。設計書 §6.1。
 * 確認するのは2点: ①出力画像の実サイズ（§6 の解像度判定の根拠）②キャラ個性が出るか。
 * 画像は Drive に保存してログのURLから開く。確認後は消してよい。
 */
function smokeCharacter() {
  ['梨', 'とうもろこし'].forEach(function (name) {
    [['marker', ''], ['marker', name === 'とうもろこし' ? '燕尾服を着た紳士' : '元気な女の子']]
      .forEach(function (pair) {
        var r = generateCharacter(name, pair[0], pair[1]);
        var blob = Utilities.newBlob(Utilities.base64Decode(r.base64), r.mimeType,
          'smoke-' + name + (pair[1] ? '-mood' : '') + '.png');
        var file = DriveApp.getFolderById(getConfig_().driveFolderId).createFile(blob);
        Logger.log(name + ' / 雰囲気=' + (pair[1] || 'なし') + ': ' + r.mimeType +
          ' / 約' + Math.round(r.base64.length * 3 / 4 / 1024) + 'KB / ' + file.getUrl());
      });
  });
  Logger.log('※ Drive で画像を開き、幅×高さのピクセル数を確認して設計書 §6 の表を更新すること');
}
