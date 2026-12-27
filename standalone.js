// OpenCode Infinite - standalone on-phone client (runs inside the Android WebView from bundled assets).
// v2.7:
//  - camera attach: app-private CaptureProvider target (content:// write grant) + result probe
//    (provider uri, file path, data.getData, ClipData, extras, Bitmap, newest MediaStore row)
//    and pending-camera state saved across activity recreation.
//  - native HTTP/SSE bridge (OciNative.httpStart -> window.__ociNativeHttpHead/Chunk/End) so
//    Zen / Anthropic / DeepSeek / Custom requests are not blocked by WebView CORS; optional Zen key.
//  - themes: dark (true black, default) and light, toggle in the topbar + Engine card.
//  - canvas video recording raised to 10-30 minutes (600-1800 s), streamed to disk while recording.
//  - free Video Studio: built-in procedural canvas templates (no API key, no quota).
// v2.6: fixes on top of v2.5 (v2.3 old bridge look + old catalog, camera/gallery/file attachments):
//  - camera results: Java probes EXTRA_OUTPUT for real bytes, falls back to data.getData()/thumbnail,
//    and grants the output uri through ClipData so OEM cameras can actually write.
//  - generated images: fetched as bytes (402 FREE_LIMIT + Retry-After parsed, countdown, auto/manual
//    retry), shown from a blob, stored on the phone (attachDir / IndexedDB) so they survive re-render
//    and restart, and Download only saves real image bytes (never the 402 JSON URL).
//  - canvas recordings: persisted as real files (OciNative.recordStart/Chunk/End -> attachDir, or
//    IndexedDB in a browser) and referenced from msg.meta.recordings so they stay visible and
//    downloadable after re-render/restart.
//  - optional bridge server: image fetches go through the bridge's WARP exit, which rotates IP on
//    the Pollinations free limit; Engine has manual "Rotate IP now", bridge pair/URL, and an
//    automatic scheduled rotation interval.
//  - Pollinations keyless free tier = 1 image / 45 s per network IP; an optional API key can be saved.
// v2.5: v2.3 old bridge look + old catalog, with ATTACHMENTS: camera photo + camera video,
// gallery photos/videos, and any document (PDF, Word, Excel, PowerPoint, text, code, RTF, epub,
// audio, any file) up to 500 MB per file. Native Android picker/camera (OciNative.pickFiles/openCamera)
// streams picked files into the app cache and serves them to the WebView through shouldInterceptRequest
// at https://oci-attach.local/a/<id>; documents are read on the phone (PDF/DOCX/XLSX/PPTX/ODT/EPUB/
// RTF/OLE text extraction) and their text goes into the prompt; images go as vision blocks when the
// endpoint accepts them (plain-text retry otherwise); videos show inline with sound and are noted for
// the model. Routing is phone-side: every model (all 17 ChatGPT entries first) falls back to the
// keyless ChatGPT free pool (Pollinations openai-fast) -> LLM7 backup; opencode/Astra -> OpenCode Zen
// gateway -> free pool; DeepSeek -> DeepSeek key -> Zen -> free pool; Claude -> Anthropic key -> free
// pool; custom endpoint -> free pool if the configured endpoint fails.
(function () {
  'use strict';

  var STORE_KEY = 'oci_standalone_v1';
  var FREE_ENDPOINT = 'https://text.pollinations.ai/openai';
  var LLM7_ENDPOINT = 'https://api.llm7.io/v1/chat/completions';
  var LLM7_MODELS = ['gpt-oss:20b', 'mistral-Nemo-Instruct-2407', 'gemma4:31b'];
  var LLM7_VISION_MODELS = ['gemma4:31b', 'minimax-m3'];
  var LLM7_CHAR_LIMIT = 40000;
  var IMAGE_ENDPOINT = 'https://image.pollinations.ai/prompt/';
  var IMAGE_GEN_ENDPOINT = 'https://gen.pollinations.ai/image/';
  var IMAGE_LIMIT_SECONDS = 45; // Pollinations keyless free tier: 1 image / 45 s per network IP (HTTP 402 FREE_LIMIT)
  var IMAGE_MAX_AUTO_RETRIES = 3;
  var ANTHROPIC_ENDPOINT = 'https://api.anthropic.com/v1/messages';
  var ZEN_ENDPOINT = 'https://opencode.ai/zen/v1/chat/completions';
  var DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/chat/completions';
  var FREE_CHAR_LIMIT = 14500;
  var ZEN_CHAR_LIMIT = 60000;
  var APP_VERSION = '2.7';
  var VIDEO_MIN_SECONDS = 600;      // 10 minutes
  var VIDEO_MAX_SECONDS = 1800;     // 30 minutes
  var VIDEO_DEFAULT_SECONDS = 600;  // 10 minutes
  var VIDEO_BITRATE = 1200000;      // ~270 MB for a 30 min clip, under the 500 MB native cap
  function videoSecsClamp(v) { return clamp(Number(v) || VIDEO_DEFAULT_SECONDS, VIDEO_MIN_SECONDS, VIDEO_MAX_SECONDS); }
  function fmtDur(secs) {
    secs = Math.max(0, Math.round(Number(secs) || 0));
    var m = Math.floor(secs / 60), r = secs % 60;
    if (m && !r) return m + ' min';
    if (m) return m + ' min ' + r + 's';
    return r + ' s';
  }
  var ATTACH_HOST = 'oci-attach.local';
  var ATTACH_URL_BASE = 'https://' + ATTACH_HOST + '/a/';
  var MAX_ATTACH_BYTES = 500 * 1024 * 1024;   // 500 MB per file, hard cap (native enforces the same)
  var MAX_ATTACH_FILES = 5;
  var ATTACH_TEXT_LIMIT = 12000;              // extracted text kept per file
  var ATTACH_CTX_LIMIT = 26000;               // attachment context injected per message
  var ATTACH_ZIP_FETCH_LIMIT = 48 * 1024 * 1024;
  var ATTACH_PDF_FETCH_LIMIT = 10 * 1024 * 1024;
  var ATTACH_TEXT_FETCH_LIMIT = 2 * 1024 * 1024;
  var ATTACH_VISION_MAX_EDGE = 1408;
  var ATTACH_VISION_JPEG_Q = 0.84;
  var ATTACH_THUMB_MAX_EDGE = 280;
  var ATTACH_IMAGE_FETCH_LIMIT = 40 * 1024 * 1024; // larger images still attach/play, just not sent as vision
  var ATTACH_OLE_FETCH_LIMIT = 24 * 1024 * 1024;   // legacy .doc/.xls/.ppt prefix scan
  var ATTACH_EPUB_ENTRY_LIMIT = 16;                // epub sections read before stopping
  var ATTACH_VISION_WEIGHT = 600;                 // fitMessagesForFree budget per image block (real base64 is not counted as prompt chars)

  var SYSTEM_PROMPT = [
    "You are OpenCode Infinite running standalone inside the user's Android app. You live on the phone: there is no laptop, no shell, no filesystem tool - you answer directly in chat, and the app renders and saves anything you emit as artifacts.",
    "",
    "Artifacts the app turns into real files (inline card with Open / Download, saved into the phone's Downloads folder):",
    "1. IMAGE - emit a fenced block tagged image:",
    "```image",
    "prompt: <vivid, detailed visual prompt>",
    "```",
    "The app generates that image for free and shows it inline, downloadable. One block per image.",
    "2. WEBSITE / WEB APP / GAME - emit ONE fenced block tagged html with title=index.html containing a complete, working single-file HTML page (all CSS and JS inline, no external files needed):",
    "```html title=index.html",
    "<!doctype html> ... the full page ...",
    "```",
    "The app shows a live preview right in the chat, plus Open full-screen and Download .html buttons. Never use placeholders - always output the complete file.",
    "3. VIDEO / ANIMATION - emit ONE ```html title=index.html block whose body is a single full-screen <canvas> animated with requestAnimationFrame (looping, rich visuals, drawn every frame). The app automatically records the canvas into a real video file (MP4/WebM) shown inline and downloadable.",
    "4. OTHER FILES - any fenced code block with title=filename.ext becomes a file card with Copy and Download.",
    "",
    "Rules:",
    "- User asks for an image/picture/photo/drawing/poster/logo -> always include a ```image block with a rich prompt.",
    "- User asks for a website/page/game/web app -> always include the complete ```html block.",
    "- User asks for a video/animation -> always include the canvas ```html block (the app records it).",
    "- Normal questions: just answer concisely in markdown. Keep artifacts inside fenced blocks exactly as shown."
  ].join('\n');

  var IMAGE_HINT = "The user's request is an image request. You MUST include a ```image block with a rich visual prompt (plus at most one short caption line). The app generates the real picture from that prompt.";
  var VIDEO_HINT = "The user's request is a video/animation request. You MUST include ONE ```html title=index.html block whose body is a full-screen <canvas> animation drawn every frame with requestAnimationFrame, looping cleanly, visually striking and continuous for minutes (the app records it into a real video file for 10-30 minutes automatically). Keep it fully self-contained: no external images, fonts, libraries, audio or network calls.";

  // Full bridge catalog (31 models) + Custom API, with on-phone routing per kind:
  //  free     - Pollinations free pool alias(es), then LLM7 backup
  //  zen      - OpenCode Zen gateway (keyless), then free pool, then LLM7 backup
  //  deepseek - DeepSeek API key from Engine (if saved) -> Zen -> free pool + LLM7 backup
  //  claude   - Anthropic key from Engine (if saved) -> free pool + LLM7 backup
  //  custom   - OpenAI-compatible endpoint from Engine
  // ctx = live limit.context from the bridge catalog (/api/oc/api/model), shown in the picker row.
  var MODELS = {
    // opencode free (Zen gateway)
    'deepseek-v4.1-flash-free': { provider: 'opencode', id: 'deepseek-v4.1-flash-free', label: 'DeepSeek V4.1 Flash 1214 Free', ctx: 200000, free: true, kind: 'zen', zen: ['deepseek-v4.1-flash-free', 'deepseek-v4.1-flash'] },
    'muse-ember-1.1-free': { provider: 'opencode', id: 'muse-ember-1.1-free', label: 'Muse Ember 1.1 Free', ctx: 1048576, free: true, kind: 'zen', zen: ['muse-ember-1.1-free'] },
    'flint-v1.1-free': { provider: 'opencode', id: 'flint-v1.1-free', label: 'Flint 1.1 Free', ctx: 262144, free: true, kind: 'zen', zen: ['flint-v1.1-free'] },
    'hy4-flash-free': { provider: 'opencode', id: 'hy4-flash-free', label: 'Hy4.1 flash Free', ctx: 1048576, free: true, kind: 'zen', zen: ['hy4-flash-free'] },
    'iceman-free': { provider: 'opencode', id: 'iceman-free', label: 'Iceman Free', ctx: 262144, free: true, kind: 'zen', zen: ['iceman-free'] },
    'nemotron-3.5-super-vl-free': { provider: 'opencode', id: 'nemotron-3.5-super-vl-free', label: 'Nemotron 3.5 Super VL Free', ctx: 1048576, free: true, kind: 'zen', zen: ['nemotron-3.5-super-vl-free'] },
    'mimo-v2.6-flash-free': { provider: 'opencode', id: 'mimo-v2.6-flash-free', label: 'MiMo-V2.6-Flash Free', ctx: 200000, free: true, kind: 'zen', zen: ['mimo-v2.6-flash-free'] },
    'nemotron-3.5-lightning-free': { provider: 'opencode', id: 'nemotron-3.5-lightning-free', label: 'Nemotron 3.5 Lightning Free', ctx: 262144, free: true, kind: 'zen', zen: ['nemotron-3.5-lightning-free'] },
    'big-pickle': { provider: 'opencode', id: 'big-pickle', label: 'Big Pickle', ctx: 200000, free: true, kind: 'zen', zen: ['big-pickle'] },
    // deepseek (Engine key -> direct, else Zen / free pool)
    'deepseek-flash': { provider: 'deepseek', id: 'deepseek-flash', label: 'DeepSeek V4.1 Flash 1214', ctx: 1048576, free: false, kind: 'deepseek', ds: ['deepseek-chat'], zen: ['deepseek-v4.1-flash-free'] },
    'deepseek-v4-pro': { provider: 'deepseek', id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', ctx: 1048576, free: false, kind: 'deepseek', ds: ['deepseek-reasoner', 'deepseek-chat'], zen: ['deepseek-v4-pro'] },
    // chatgpt free pool
    'gpt-free': { provider: 'chatgpt', id: 'gpt-free', label: 'ChatGPT Free (unlimited)', ctx: 12000, free: true, kind: 'free', pool: ['openai-fast'] },
    'gpt-openai': { provider: 'chatgpt', id: 'gpt-openai', label: 'ChatGPT OpenAI (free)', ctx: 12000, free: true, kind: 'free', pool: ['openai', 'openai-fast'] },
    'gpt-oss': { provider: 'chatgpt', id: 'gpt-oss', label: 'ChatGPT OSS (free)', ctx: 12000, free: true, kind: 'free', pool: ['gpt-oss', 'openai-fast'] },
    'gpt-oss-20b': { provider: 'chatgpt', id: 'gpt-oss-20b', label: 'ChatGPT OSS 20B (free)', ctx: 12000, free: true, kind: 'free', pool: ['gpt-oss-20b', 'openai-fast'] },
    'gpt-reasoning': { provider: 'chatgpt', id: 'gpt-reasoning', label: 'ChatGPT Reasoning (free)', ctx: 12000, free: true, kind: 'free', pool: ['ovh-reasoning', 'openai-fast'] },
    // chatgpt Astra (Zen attempt, then free pool)
    'gpt-6.3-astra': { provider: 'chatgpt', id: 'gpt-6.3-astra', label: 'ChatGPT 6.3 Astra', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6-astra'], pool: ['openai', 'openai-fast'] },
    'gpt-6.2-astra': { provider: 'chatgpt', id: 'gpt-6.2-astra', label: 'ChatGPT 6.2 Astra', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6.2-astra', 'gpt-6.3-astra', 'gpt-6-astra'], pool: ['openai', 'openai-fast'] },
    'gpt-6.1-terra': { provider: 'chatgpt', id: 'gpt-6.1-terra', label: 'ChatGPT 6.1 Terra', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6.1-terra', 'gpt-5.6-terra', 'gpt-6.1-sol'], pool: ['openai', 'openai-fast'] },
    'gpt-6.1-sol': { provider: 'chatgpt', id: 'gpt-6.1-sol', label: 'ChatGPT 6.1 Sol', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6.1-sol', 'gpt-6.2-sol', 'gpt-6-sol'], pool: ['openai', 'openai-fast'] },
    'gpt-6-astra': { provider: 'chatgpt', id: 'gpt-6-astra', label: 'ChatGPT 6 Astra', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6-astra', 'gpt-6.2-astra', 'gpt-6.3-astra'], pool: ['openai', 'openai-fast'] },
    'gpt-6-sol': { provider: 'chatgpt', id: 'gpt-6-sol', label: 'ChatGPT 6 Sol', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6-sol', 'gpt-6.1-sol', 'gpt-6.2-sol'], pool: ['openai', 'openai-fast'] },
    'gpt-6.2-sol': { provider: 'chatgpt', id: 'gpt-6.2-sol', label: 'ChatGPT 6.2 Sol', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6.2-sol', 'gpt-6.1-sol', 'gpt-6-sol'], pool: ['openai', 'openai-fast'] },
    'gpt-6-luna': { provider: 'chatgpt', id: 'gpt-6-luna', label: 'ChatGPT 6 Luna', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-6-luna', 'gpt-5.6-luna'], pool: ['openai', 'openai-fast'] },
    'gpt-reserve': { provider: 'chatgpt', id: 'gpt-reserve', label: 'ChatGPT Reserve', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-reserve', 'gpt-6.3-astra', 'gpt-6.1-sol'], pool: ['openai', 'openai-fast'] },
    'gpt-5.6-sol': { provider: 'chatgpt', id: 'gpt-5.6-sol', label: 'ChatGPT 5.6 Sol', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-5.6-sol', 'gpt-6-sol'], pool: ['openai', 'openai-fast'] },
    'gpt-5.6-terra': { provider: 'chatgpt', id: 'gpt-5.6-terra', label: 'ChatGPT 5.6 Terra', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-5.6-terra', 'gpt-6.1-terra'], pool: ['openai', 'openai-fast'] },
    'gpt-5.6-luna': { provider: 'chatgpt', id: 'gpt-5.6-luna', label: 'ChatGPT 5.6 Luna', ctx: 1000000, free: false, kind: 'zen', zen: ['gpt-5.6-luna', 'gpt-6-luna'], pool: ['openai', 'openai-fast'] },
    // claude (Anthropic key -> direct, else free pool)
    'claude-opus': { provider: 'claude', id: 'claude-opus', label: 'Claude Opus 5.6', ctx: 200000, free: false, kind: 'claude', model: 'claude-opus-5-6', candidates: ['claude-opus-5-6', 'claude-opus-5-5', 'claude-opus-5', 'claude-opus-4-6', 'claude-opus-4-5'] },
    'claude-sonnet': { provider: 'claude', id: 'claude-sonnet', label: 'Claude Sonnet 5.5', ctx: 200000, free: false, kind: 'claude', model: 'claude-sonnet-5-5', candidates: ['claude-sonnet-5-5', 'claude-sonnet-5', 'claude-sonnet-4-6', 'claude-sonnet-4-5'] },
    'claude-haiku': { provider: 'claude', id: 'claude-haiku', label: 'Claude Haiku 5.5', ctx: 200000, free: false, kind: 'claude', model: 'claude-haiku-5-5', candidates: ['claude-haiku-5-5', 'claude-haiku-4-5'] },
    // custom endpoint from Engine
    'custom': { provider: 'custom', id: 'custom', label: 'Custom API', ctx: 0, free: false, kind: 'custom', sub: 'OpenAI-compatible endpoint from Engine' }
  };

  // ------------------------------------------------------------------ utils
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clamp(n, lo, hi) { n = Number(n); if (!isFinite(n)) n = lo; return Math.max(lo, Math.min(hi, n)); }
  function truncate(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var idSeq = 0;
  function uid(prefix) { idSeq++; return (prefix || 'id') + Date.now().toString(36) + idSeq.toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function hashStr(s) {
    s = String(s == null ? '' : s);
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function shortHash(s) { return ('00000000' + hashStr(s).toString(16)).slice(-8); }
  function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }
  function fmtTokens(value) {
    var n = Number(value) || 0;
    if (n < 1000) return String(n);
    if (n < 1e6) return (n / 1000).toFixed(n < 10000 ? 1 : 0) + 'k';
    return (n / 1e6).toFixed(1) + 'm';
  }
  function relTime(ts) {
    if (!ts) return '';
    var d = Date.now() - ts;
    if (d < 60000) return 'just now';
    if (d < 3600000) return Math.floor(d / 60000) + 'm ago';
    if (d < 86400000) return Math.floor(d / 3600000) + 'h ago';
    var dt = new Date(ts);
    return dt.getDate() + '/' + (dt.getMonth() + 1);
  }
  function safeName(name) {
    var s = String(name == null ? '' : name).trim();
    if (!s) return 'download.bin';
    s = s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').trim();
    if (s.length > 120) {
      var dot = s.lastIndexOf('.');
      var ext = dot > 0 && s.length - dot <= 12 ? s.slice(dot) : '';
      s = s.slice(0, 120 - ext.length) + ext;
    }
    return s || 'download.bin';
  }
  function guessMime(name) {
    var p = String(name || '').toLowerCase();
    if (/\.html?$/.test(p)) return 'text/html';
    if (/\.css$/.test(p)) return 'text/css';
    if (/\.m?js$/.test(p)) return 'application/javascript';
    if (/\.json$/.test(p)) return 'application/json';
    if (/\.svg$/.test(p)) return 'image/svg+xml';
    if (/\.png$/.test(p)) return 'image/png';
    if (/\.(jpe?g)$/.test(p)) return 'image/jpeg';
    if (/\.webp$/.test(p)) return 'image/webp';
    if (/\.gif$/.test(p)) return 'image/gif';
    if (/\.bmp$/.test(p)) return 'image/bmp';
    if (/\.(heic|heif)$/.test(p)) return 'image/heic';
    if (/\.avif$/.test(p)) return 'image/avif';
    if (/\.mp4$/.test(p)) return 'video/mp4';
    if (/\.m4v$/.test(p)) return 'video/mp4';
    if (/\.mov$/.test(p)) return 'video/quicktime';
    if (/\.mkv$/.test(p)) return 'video/x-matroska';
    if (/\.webm$/.test(p)) return 'video/webm';
    if (/\.avi$/.test(p)) return 'video/x-msvideo';
    if (/\.3gp$/.test(p)) return 'video/3gpp';
    if (/\.mp3$/.test(p)) return 'audio/mpeg';
    if (/\.wav$/.test(p)) return 'audio/wav';
    if (/\.m4a$/.test(p)) return 'audio/mp4';
    if (/\.aac$/.test(p)) return 'audio/aac';
    if (/\.(ogg|oga)$/.test(p)) return 'audio/ogg';
    if (/\.opus$/.test(p)) return 'audio/ogg';
    if (/\.flac$/.test(p)) return 'audio/flac';
    if (/\.pdf$/.test(p)) return 'application/pdf';
    if (/\.docx?$/.test(p)) return p.endsWith('.docx') ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/msword';
    if (/\.docm$/.test(p)) return 'application/vnd.ms-word.document.macroEnabled.12';
    if (/\.xlsx?$/.test(p)) return p.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/vnd.ms-excel';
    if (/\.xlsm$/.test(p)) return 'application/vnd.ms-excel.sheet.macroEnabled.12';
    if (/\.pptx?$/.test(p)) return p.endsWith('.pptx') ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : 'application/vnd.ms-powerpoint';
    if (/\.pptm$/.test(p)) return 'application/vnd.ms-powerpoint.presentation.macroEnabled.12';
    if (/\.odt$/.test(p)) return 'application/vnd.oasis.opendocument.text';
    if (/\.ods$/.test(p)) return 'application/vnd.oasis.opendocument.spreadsheet';
    if (/\.odp$/.test(p)) return 'application/vnd.oasis.opendocument.presentation';
    if (/\.rtf$/.test(p)) return 'application/rtf';
    if (/\.epub$/.test(p)) return 'application/epub+zip';
    if (/\.csv$/.test(p)) return 'text/csv';
    if (/\.tsv$/.test(p)) return 'text/tab-separated-values';
    if (/\.md$/.test(p)) return 'text/markdown';
    if (/\.(txt|py|sh|bash|xml|c|cc|cpp|h|hpp|java|cs|go|rs|rb|php|sql|log|ini|cfg|conf|ya?ml|toml)$/.test(p)) return 'text/plain';
    if (/\.zip$/.test(p)) return 'application/zip';
    return 'application/octet-stream';
  }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function button(label, onClick, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    b.textContent = label;
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  function native() { return (typeof window !== 'undefined' && window.OciNative) ? window.OciNative : null; }

  // ------------------------------------------------------------------ storage
  function defaultState() {
    return {
      v: 1,
      chats: [],
      activeChatId: null,
      model: 'gpt-free',
      settings: {
        anthropicKey: '', deepseekKey: '', customBase: '', customKey: '', customModel: '', freeModel: 'openai-fast', videoSeconds: VIDEO_DEFAULT_SECONDS,
        pollinationsKey: '', bridgeBase: '', bridgeCode: '', zenKey: '', theme: 'dark'
      }
    };
  }
  // Keeps everything in msg.meta but validates the native file refs (generated images + canvas
  // recordings) so a corrupted entry can never point the app at a bogus attachDir id.
  function sanitizeMeta(meta) {
    if (!meta || typeof meta !== 'object') return undefined;
    var out = {};
    for (var k in meta) { if (Object.prototype.hasOwnProperty.call(meta, k)) out[k] = meta[k]; }
    ['images', 'recordings'].forEach(function (group) {
      var g = out[group];
      if (!g || typeof g !== 'object') { delete out[group]; return; }
      var clean = {};
      Object.keys(g).forEach(function (key) {
        var r = g[key];
        if (!r || typeof r !== 'object') return;
        var rawId = String(r.id || '').trim();
        if (!/^[a-z0-9]{2,64}$/.test(rawId)) return;
        var id = rawId;
        var fallbackName = group === 'images' ? 'image.jpg' : 'video.webm';
        clean[key] = {
          id: id,
          name: safeName(r.name || fallbackName),
          mime: String(r.mime || (group === 'images' ? 'image/jpeg' : 'video/webm')).slice(0, 80),
          ext: String(r.ext || '').replace(/[^a-z0-9]/g, '').slice(0, 8),
          size: Math.max(0, Number(r.size) || 0),
          native: r.native !== false
        };
      });
      if (Object.keys(clean).length) out[group] = clean; else delete out[group];
    });
    return out;
  }
  function normalizeState(raw) {
    var d = defaultState();
    if (!raw || typeof raw !== 'object') return d;
    var s = d;
    if (Array.isArray(raw.chats)) s.chats = raw.chats;
    if (typeof raw.activeChatId === 'string') s.activeChatId = raw.activeChatId;
    var rawModel = raw.model === 'chatgpt-free' ? 'gpt-free' : raw.model;
    if (rawModel && MODELS[rawModel]) s.model = rawModel;
    if (raw.settings && typeof raw.settings === 'object') {
      ['anthropicKey', 'deepseekKey', 'customBase', 'customKey', 'customModel', 'freeModel', 'pollinationsKey', 'bridgeBase', 'bridgeCode', 'zenKey'].forEach(function (k) {
        if (typeof raw.settings[k] === 'string') s.settings[k] = raw.settings[k];
      });
      s.settings.bridgeBase = String(s.settings.bridgeBase || '').trim();
      s.settings.bridgeCode = String(s.settings.bridgeCode || '').trim();
      s.settings.theme = raw.settings.theme === 'light' ? 'light' : 'dark';
      if (raw.settings.videoSeconds != null) s.settings.videoSeconds = clamp(raw.settings.videoSeconds, VIDEO_MIN_SECONDS, VIDEO_MAX_SECONDS);
    }
    s.chats = s.chats.map(function (c) {
      if (!c || typeof c !== 'object') return null;
      var chat = {
        id: typeof c.id === 'string' ? c.id : uid('c'),
        title: typeof c.title === 'string' ? c.title : 'New chat',
        created: Number(c.created) || Date.now(),
        updated: Number(c.updated) || Number(c.created) || Date.now(),
        messages: []
      };
      if (Array.isArray(c.messages)) {
        chat.messages = c.messages.filter(function (m) { return m && typeof m === 'object'; }).map(function (m) {
          var msg = {
            id: typeof m.id === 'string' ? m.id : uid('m'),
            role: m.role === 'user' ? 'user' : 'assistant',
            text: typeof m.text === 'string' ? m.text : '',
            at: Number(m.at) || Date.now()
          };
          if (m.error) msg.error = String(m.error);
          if (m.routeNote) msg.routeNote = String(m.routeNote);
          if (m.meta && typeof m.meta === 'object') msg.meta = sanitizeMeta(m.meta);
          if (m.role === 'user' && Array.isArray(m.attachments)) {
            var savedAtts = m.attachments.map(normalizeAttachment).filter(Boolean).slice(0, MAX_ATTACH_FILES);
            if (savedAtts.length) msg.attachments = savedAtts;
          }
          if (m.pending) { msg.pending = false; if (!msg.error) msg.error = 'Interrupted before the reply finished.'; }
          return msg;
        });
      }
      return chat;
    }).filter(Boolean);
    if (!s.chats.some(function (c) { return c.id === s.activeChatId; })) s.activeChatId = null;
    return s;
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) return normalizeState(JSON.parse(raw));
    } catch (e) {}
    return defaultState();
  }
  var quotaWarned = false;
  function shedThumbs() {
    var shed = false;
    try {
      for (var i = 0; i < state.chats.length; i++) {
        var msgs = state.chats[i].messages || [];
        for (var j = 0; j < msgs.length; j++) {
          var atts = msgs[j].attachments || [];
          for (var k = 0; k < atts.length; k++) {
            if (atts[k] && atts[k].thumb) { delete atts[k].thumb; shed = true; }
          }
        }
      }
    } catch (e) {}
    return shed;
  }
  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      // Phone storage quota hit: shed attachment preview thumbnails first (text stays), retry once.
      if (shedThumbs()) {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); return true; } catch (e2) {}
      }
      if (!quotaWarned) { quotaWarned = true; toast('Phone storage is full - delete old chats'); }
      return false;
    }
  }
  function saveStateQuiet() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {} }

  // ------------------------------------------------------------------ fences + markdown
  function parseFenceInfo(s) {
    var info = { title: '' };
    var rest = String(s || '').trim();
    if (!rest) return info;
    var m = /(?:title|file|filename|name)\s*=\s*(?:"([^"]+)"|'([^']+)'|(\S+))/i.exec(rest);
    if (m) { info.title = (m[1] || m[2] || m[3] || '').trim(); return info; }
    var toks = rest.split(/\s+/);
    for (var i = 0; i < toks.length; i++) {
      if (/^[\w.\-]+\.(html?|xhtml|svg|js|mjs|css|py|json|md|txt|sh|ts|tsx|jsx|csv|xml|ya?ml|mp4|webm|png|jpe?g|webp|gif|mp3|wav|pdf)$/i.test(toks[i])) { info.title = toks[i]; break; }
    }
    return info;
  }

  function parseFences(text) {
    var lines = String(text == null ? '' : text).split('\n');
    var out = [];
    var prose = [];
    function flushProse() {
      if (prose.length) {
        var t = prose.join('\n');
        if (t.trim()) out.push({ kind: 'prose', text: t });
        prose = [];
      }
    }
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      var m = /^\s{0,3}(```+|~~~+)\s*([A-Za-z0-9_+.\-]*)\s*(.*)$/.exec(line);
      if (!m) { prose.push(line); i++; continue; }
      var fence = m[1].slice(0, 3);
      var lang = (m[2] || '').toLowerCase();
      var info = parseFenceInfo(m[3] || '');
      var body = [];
      var closed = false;
      i++;
      while (i < lines.length) {
        var l2 = lines[i];
        var closeRe = fence === '```' ? /^\s{0,3}```+\s*$/ : /^\s{0,3}~~~+\s*$/;
        if (closeRe.test(l2)) { closed = true; i++; break; }
        body.push(l2);
        i++;
      }
      flushProse();
      out.push({ kind: 'code', lang: lang, title: info.title, code: body.join('\n'), closed: closed, isFence: true });
    }
    flushProse();
    return out;
  }

  function mdToHtml(src) {
    var s = esc(src);
    var codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (_, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
    s = s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return '<code>' + codes[Number(i)] + '</code>'; });
    var parts = s.split(/\n{2,}/);
    var html = [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].trim()) html.push('<p>' + parts[i].replace(/\n/g, '<br>') + '</p>');
    }
    return html.join('');
  }

  // ------------------------------------------------------------------ artifacts
  function defaultName(lang, idx) {
    var map = { js: 'script.js', javascript: 'script.js', mjs: 'script.mjs', ts: 'script.ts', tsx: 'app.tsx', jsx: 'app.jsx', py: 'main.py', python: 'main.py', css: 'style.css', json: 'data.json', md: 'notes.md', markdown: 'notes.md', sh: 'script.sh', bash: 'script.sh', html: 'index.html', htm: 'index.html', svg: 'image.svg', xml: 'data.xml', yaml: 'data.yaml', yml: 'data.yaml', csv: 'data.csv', sql: 'query.sql', txt: 'file.txt', text: 'file.txt' };
    return map[lang] || ('file-' + (idx + 1) + '.txt');
  }

  function parseImageSpec(code) {
    var lines = String(code == null ? '' : code).split('\n');
    var prompt = '';
    var extra = [];
    var width = 1024, height = 1024;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) continue;
      var pm = /^prompt\s*:\s*(.*)$/i.exec(line);
      if (pm && !prompt) { prompt = pm[1].trim(); continue; }
      var sz = /^(?:size|dimensions?)\s*:\s*(\d{2,4})\s*[x×]\s*(\d{2,4})$/i.exec(line);
      if (sz) { width = clamp(sz[1], 256, 1536); height = clamp(sz[2], 256, 1536); continue; }
      extra.push(line);
    }
    if (extra.length) prompt = (prompt ? prompt + ' ' : '') + extra.join(' ');
    prompt = prompt.replace(/^prompt\s*:\s*/i, '').trim();
    if (!prompt) prompt = 'abstract digital art';
    return { prompt: prompt, width: width, height: height };
  }

  function artifactFromBlock(b, idx) {
    var lang = String(b.lang || '').toLowerCase();
    var title = String(b.title || '').trim();
    var code = String(b.code || '');
    if (lang === 'image' || lang === 'img') {
      var spec = parseImageSpec(code);
      return { type: 'image', prompt: spec.prompt, width: spec.width, height: spec.height };
    }
    if (lang === 'svg' || /^\s*(<\?xml[^>]*>\s*)?<svg\b/i.test(code)) {
      return { type: 'svg', title: title || 'image.svg', svg: code };
    }
    if (lang === 'html' || lang === 'htm' || lang === 'xhtml' || (title && /\.html?$/i.test(title)) ||
        (!lang && /<!doctype html|<html\b|<body\b|<canvas\b|<div\b/i.test(code) && /<[a-z][\s\S]*>/i.test(code))) {
      var name = title || 'index.html';
      if (!/\.html?$/i.test(name)) name += '.html';
      return { type: 'site', title: name, html: code, lang: 'html' };
    }
    return { type: 'file', title: title || defaultName(lang, idx), lang: lang || 'text', code: code };
  }

  function buildImageUrl(prompt, width, height, seed) {
    return IMAGE_ENDPOINT + encodeURIComponent(prompt) + '?width=' + width + '&height=' + height + '&nologo=true&model=flux&seed=' + seed;
  }

  function stripArtifactsForHistory(text) {
    var t = String(text || '');
    if (!t) return '';
    var segs = parseFences(t);
    var out = [];
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (s.kind === 'prose') { out.push(s.text); continue; }
      if (!s.closed) { out.push(truncate(s.code, 400)); continue; }
      var art = artifactFromBlock(s, 0);
      if (art.type === 'site') out.push('[website artifact "' + art.title + '" - full HTML page already delivered to the user]');
      else if (art.type === 'image' || art.type === 'svg') out.push('[image artifact generated: ' + truncate(art.prompt || art.title || 'image', 100) + ']');
      else out.push('[file artifact "' + art.title + '" delivered - ' + fmtBytes(String(s.code || '').length) + ']');
    }
    var res = out.join('\n').trim();
    if (res.length > 6000) res = res.slice(0, 6000) + '\n[trimmed]';
    return res;
  }

  function hasImageArtifact(text) {
    var t = String(text || '');
    if (/!\[[^\]]*\]\([^)]*(image:|image\.pollinations\.ai)/i.test(t)) return true;
    var segs = parseFences(t);
    for (var i = 0; i < segs.length; i++) {
      if (segs[i].kind === 'code' && segs[i].closed && /^(image|img)$/i.test(segs[i].lang || '')) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ intent
  function detectImageIntent(text) {
    var t = String(text || '').trim();
    if (/^\/image\b/i.test(t)) return true;
    if (/\b(website|web site|webpage|web page|landing page|html|web ?app|game)\b/i.test(t)) return false;
    if (!/\b(image|picture|photo|illustration|artwork|wallpaper|poster|logo|drawing|painting|portrait|avatar|icon|sketch)\b/i.test(t)) return false;
    return /\b(generate|create|make|draw|paint|design|render|show|give|i want|i need|can you|could you|please)\b/i.test(t);
  }

  function detectVideoIntent(text) {
    var t = String(text || '').trim();
    if (/^\/video\b/i.test(t)) return true;
    if (!/\b(video|animation|animated|movie|clip|motion)\b/i.test(t)) return false;
    return /\b(make|create|generate|record|render|build|produce|show|give|animate|i want|i need|can you|could you|please)\b/i.test(t);
  }

  function extractImagePrompt(text) {
    var t = String(text || '').replace(/^\/image\s*/i, '').trim();
    t = t.replace(/^(please\s+)?(can you\s+|could you\s+)?(generate|create|make|draw|paint|design|render|show me|give me)\s+(me\s+)?(an?\s+|the\s+)?(image|picture|photo|illustration|artwork|wallpaper|poster|logo|drawing|painting|portrait|avatar|icon)\s*(of|showing|with|for|depicting)?\s*/i, '').trim();
    return t || String(text || '').trim();
  }

  // ------------------------------------------------------------------ system prompt
  function buildSystemPrompt(hints) {
    var s = SYSTEM_PROMPT;
    if (hints && hints.wantVideo) s += '\n\n' + VIDEO_HINT;
    if (hints && hints.wantImage) s += '\n\n' + IMAGE_HINT;
    return s;
  }

  // ------------------------------------------------------------------ message building
  function historyTextForModel(m) {
    if (m.role === 'user') {
      var base = String(m.text || '');
      var actx = buildAttachmentContext(m);
      if (!actx) return base;
      return base ? (base + '\n\n' + actx) : actx;
    }
    return stripArtifactsForHistory(String(m.text || ''));
  }

  function collectHistory(chat, assistantMsg) {
    var out = [];
    var msgs = chat.messages || [];
    for (var i = 0; i < msgs.length; i++) {
      var m = msgs[i];
      if (m === assistantMsg || m.id === assistantMsg.id) break;
      if (m.role === 'user' || m.role === 'assistant') {
        var item = { role: m.role, text: historyTextForModel(m) };
        if (m.role === 'user' && Array.isArray(m.attachments) && m.attachments.length) {
          var imgs = [];
          for (var a = 0; a < m.attachments.length; a++) {
            var att = m.attachments[a];
            if (!att || att.kind !== 'image') continue;
            var v = visionCache.get(att.id);
            if (v && v.url) imgs.push({ url: v.url, mime: v.mime || 'image/jpeg' });
          }
          if (imgs.length) item.images = imgs;
        }
        out.push(item);
      }
    }
    return out;
  }

  function buildOpenAiMessages(history, system) {
    var out = [{ role: 'system', content: system }];
    for (var i = 0; i < history.length; i++) {
      var text = String(history[i].text || '').trim();
      var imgs = Array.isArray(history[i].images) ? history[i].images : [];
      if (!text && !imgs.length) continue;
      var role = history[i].role === 'assistant' ? 'assistant' : 'user';
      if (imgs.length && role === 'user') {
        var parts = [{ type: 'text', text: text || 'Look at the attached image.' }];
        for (var k = 0; k < imgs.length; k++) parts.push({ type: 'image_url', image_url: { url: imgs[k].url } });
        out.push({ role: 'user', content: parts });
      } else {
        out.push({ role: role, content: text });
      }
    }
    return out;
  }

  function stripImagesFromHistory(history) {
    var out = [];
    for (var i = 0; i < history.length; i++) {
      var h = history[i] || {};
      out.push({ role: h.role, text: String(h.text || '') });
    }
    return out;
  }

  function historyHasImages(history) {
    if (!Array.isArray(history)) return false;
    for (var i = 0; i < history.length; i++) {
      var imgs = history[i] && history[i].images;
      if (Array.isArray(imgs)) {
        for (var k = 0; k < imgs.length; k++) if (imgs[k] && /^data:image\//i.test(String(imgs[k].url || ''))) return true;
      }
    }
    return false;
  }

  function cloneFitContent(c) {
    if (Array.isArray(c)) {
      var parts = [];
      for (var i = 0; i < c.length; i++) {
        var p = c[i];
        if (!p || typeof p !== 'object') continue;
        if (p.type === 'text') parts.push({ type: 'text', text: String(p.text == null ? '' : p.text) });
        else if (p.type === 'image_url') {
          var u = p.image_url && typeof p.image_url === 'object' ? p.image_url.url : '';
          parts.push({ type: 'image_url', image_url: { url: String(u || '') } });
        }
      }
      return parts;
    }
    return String(c == null ? '' : c);
  }

  function fitCost(msgs) {
    var t = 0;
    for (var i = 0; i < msgs.length; i++) {
      var c = msgs[i].content;
      if (typeof c === 'string') t += JSON.stringify({ role: msgs[i].role, content: c }).length + 1;
      else if (Array.isArray(c)) {
        t += 24;
        for (var k = 0; k < c.length; k++) {
          var p = c[k];
          if (p.type === 'text') t += String(p.text || '').length + 28;
          else if (p.type === 'image_url') t += ATTACH_VISION_WEIGHT;
        }
      }
    }
    return t;
  }

  function trimHeadTail(s, avail) {
    s = String(s || '');
    if (s.length <= avail) return s;
    if (avail <= 24) return s.slice(0, Math.max(1, avail));
    var head = Math.ceil(avail * 0.72);
    var tail = Math.max(0, avail - head - 6);
    return s.slice(0, head) + '\n…\n' + (tail > 0 ? s.slice(-tail) : '');
  }

  function fitMessagesForFree(messages, limit) {
    limit = limit || FREE_CHAR_LIMIT;
    var msgs = (messages || []).map(function (m) { return { role: m.role, content: cloneFitContent(m.content) }; });
    if (fitCost(msgs) <= limit) return msgs;
    var sys = [], non = [];
    for (var i = 0; i < msgs.length; i++) { if (msgs[i].role === 'system') sys.push(msgs[i]); else non.push(msgs[i]); }
    while (non.length > 1 && fitCost(sys.concat(non)) > limit) non.shift();
    var result = sys.concat(non);
    if (fitCost(result) <= limit) return result;
    if (sys.length && typeof sys[0].content === 'string') {
      var over = fitCost(result) - limit;
      var cur = sys[0].content;
      var availSys = Math.max(700, cur.length - over - 80);
      sys[0].content = trimHeadTail(cur, availSys) + '\n[system prompt trimmed]';
    }
    result = sys.concat(non);
    if (fitCost(result) <= limit) return result;
    var last = non[non.length - 1];
    if (!last) return result;
    if (typeof last.content === 'string') {
      var over2 = fitCost(result) - limit;
      var avail2 = Math.max(260, last.content.length - over2 - 30);
      last.content = trimHeadTail(last.content, avail2);
    } else if (Array.isArray(last.content)) {
      for (var t = 0; t < last.content.length && fitCost(result) > limit; t++) {
        var part = last.content[t];
        if (part.type !== 'text') continue;
        var over3 = fitCost(result) - limit;
        var avail3 = Math.max(200, String(part.text || '').length - over3 - 30);
        part.text = trimHeadTail(part.text, avail3);
      }
    }
    return result;
  }

  function dataUrlParts(url) {
    var m = /^data:(image\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([\s\S]+)$/i.exec(String(url || ''));
    if (!m) return null;
    var media = m[1].toLowerCase();
    if (media === 'image/jpg') media = 'image/jpeg';
    if (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].indexOf(media) < 0) return null;
    return { media_type: media, data: m[2].replace(/\s+/g, '') };
  }

  function toAnthropicMessages(history) {
    var out = [];
    for (var i = 0; i < history.length; i++) {
      var h = history[i] || {};
      var text = String(h.text || '').trim();
      var blocks = [];
      var imgs = Array.isArray(h.images) ? h.images : [];
      for (var k = 0; k < imgs.length; k++) {
        var dp = dataUrlParts(imgs[k] && imgs[k].url);
        if (dp) blocks.push({ type: 'image', source: { type: 'base64', media_type: dp.media_type, data: dp.data } });
      }
      if (!text && !blocks.length) continue;
      var role = h.role === 'assistant' ? 'assistant' : 'user';
      var content;
      if (blocks.length && role === 'user') {
        content = [{ type: 'text', text: text || 'Look at the attached image.' }].concat(blocks);
      } else {
        content = text || '(attachment)';
      }
      if (out.length && out[out.length - 1].role === role) {
        var prev = out[out.length - 1];
        if (typeof prev.content === 'string' && typeof content === 'string') {
          prev.content += '\n\n' + content;
        } else {
          if (typeof prev.content === 'string') prev.content = [{ type: 'text', text: prev.content }];
          if (typeof content === 'string') content = [{ type: 'text', text: content }];
          prev.content = prev.content.concat([{ type: 'text', text: '\n\n' }], content);
        }
      } else {
        out.push({ role: role, content: content });
      }
    }
    while (out.length && out[0].role !== 'user') out.shift();
    if (!out.length) out.push({ role: 'user', content: '(continue)' });
    return out;
  }

  // ------------------------------------------------------------------ streaming
  function throwIfAborted(signal) {
    if (signal && signal.aborted) { var e = new Error('Aborted'); e.name = 'AbortError'; throw e; }
  }

  // Strip model reasoning / meta preambles so only the reply is shown and stored.
  // Handles reasoning_content-style blocks (filtered in openAiDeltaText), <think>/<thinking>/
  // <reasoning>/<analysis> tags (streaming state machine below), Anthropic thinking deltas,
  // and a leading "The user is asking… / Let me think…" reasoning paragraph.
  function looksLikeMetaPrelude(p) {
    p = String(p || '').trim();
    if (!p) return false;
    if (/^(?:thinking(?:\s+process)?|reasoning|analysis|thought process|internal(?: monologue)?|scratchpad|plan)\s*[:\-\u2013\u2014]/i.test(p.slice(0, 48))) return true;
    return /^(?:the user (?:is|asked|wants|wrote|says|has|sent|attached|likely|probably)|user (?:is|asked|wants|has)|we need to (?:answer|respond|provide|address)|i need to (?:answer|respond|address|figure|provide)|let me (?:think|analy[sz]e|see|work|answer)|let's think|i should (?:answer|respond|provide|not)|i(?:'m| am) (?:asked|supposed|being asked)|hmm+,?\s+(?:the user|so|let|i need)|okay,?\s+(?:the user|so|let|i need)|the question (?:is|asks)|first,?\s+(?:i need to|let me))/i.test(p);
  }

  function stripReasoningTags(text) {
    var t = String(text == null ? '' : text);
    t = t.replace(/<(think|thinking|reasoning|analysis|thought|reflection|reason)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
    t = t.replace(/<\/(?:think|thinking|reasoning|analysis|thought|reflection|reason)\s*>/gi, '');
    return t;
  }

  function sanitizeReplyText(text) {
    var t = stripReasoningTags(text);
    for (var n = 0; n < 3; n++) {
      var m = /^([\s\S]*?)(\n[ \t]*\n|$)/.exec(t);
      if (!m) break;
      var first = m[1].trim();
      if (!first) { t = t.slice(m[0].length).replace(/^\s+/, ''); continue; }
      if (looksLikeMetaPrelude(first)) { t = t.slice(m[0].length).replace(/^\s+/, ''); continue; }
      break;
    }
    return t.replace(/^\s+|\s+$/g, '');
  }

  function createThinkFilter(onDelta) {
    var buf = '';
    var inTag = null;
    var prelude = '';
    var preludeDone = false;
    var openRe = /<(think|thinking|reasoning|analysis|thought|reflection|reason)\b[^>]*>/i;

    function send(text) {
      if (!text) return;
      if (preludeDone) { onDelta(text); return; }
      prelude += text;
      var bm = /\n[ \t]*\n/.exec(prelude);
      if (bm) {
        var first = prelude.slice(0, bm.index);
        if (looksLikeMetaPrelude(first)) prelude = prelude.slice(bm.index + bm[0].length);
        preludeDone = true;
        var out = prelude;
        prelude = '';
        if (out) onDelta(out);
        return;
      }
      if (prelude.length >= 720) {
        if (looksLikeMetaPrelude(prelude)) {
          var nl = prelude.indexOf('\n');
          if (nl > 0 && nl < 600) prelude = prelude.slice(nl + 1).replace(/^\s+/, '');
        }
        preludeDone = true;
        var out2 = prelude;
        prelude = '';
        if (out2) onDelta(out2);
      }
    }

    function partialOpenAt(s) {
      var idx = s.lastIndexOf('<');
      if (idx < 0) return s.length;
      var tail = s.slice(idx);
      if (tail.length > 48 || tail.indexOf('>') >= 0) return s.length;
      return /^<\/?[a-zA-Z]*$/.test(tail) ? idx : s.length;
    }

    function drain(final) {
      while (true) {
        if (inTag) {
          var closeRe = new RegExp('</' + inTag + '\\s*>', 'i');
          var cm = closeRe.exec(buf);
          if (cm) { buf = buf.slice(cm.index + cm[0].length); inTag = null; continue; }
          if (final) { buf = ''; inTag = null; return; }
          var keep = ('</' + inTag + '>').length + 4;
          if (buf.length > keep) buf = buf.slice(-keep);
          return;
        }
        var om = openRe.exec(buf);
        if (om) {
          var before = buf.slice(0, om.index);
          var selfClosed = /\/\s*>$/.test(om[0]);
          buf = buf.slice(om.index + om[0].length);
          if (before) send(before);
          if (!selfClosed) inTag = om[1].toLowerCase();
          continue;
        }
        if (final) {
          if (buf) { send(buf); buf = ''; }
          return;
        }
        var cut = partialOpenAt(buf);
        if (cut > 0) {
          var head = buf.slice(0, cut);
          buf = buf.slice(cut);
          if (head) send(head);
        }
        return;
      }
    }

    return {
      push: function (chunk) {
        if (!chunk) return;
        buf += String(chunk);
        drain(false);
      },
      flush: function () {
        drain(true);
        if (!preludeDone) {
          var left = prelude;
          prelude = '';
          preludeDone = true;
          if (left && !looksLikeMetaPrelude(left)) onDelta(left);
        }
      }
    };
  }

  function openAiDeltaText(j) {
    if (!j || typeof j !== 'object') return '';
    if (j.error) {
      var em = typeof j.error === 'string' ? j.error : (j.error.message || JSON.stringify(j.error));
      throw new Error('upstream: ' + em);
    }
    var ch = j.choices && j.choices[0];
    if (!ch) return '';
    var d = ch.delta || ch.message || {};
    var c = d.content;
    if (Array.isArray(c)) {
      var out = '';
      for (var i = 0; i < c.length; i++) {
        var x = c[i];
        if (typeof x === 'string') { out += x; continue; }
        if (!x || typeof x !== 'object') continue;
        var typ = String(x.type || '').toLowerCase();
        if (/reason|think|analysis|redacted|tool|function|refus/.test(typ)) continue;
        if (x.reasoning || x.thinking) continue;
        var piece = typeof x.text === 'string' ? x.text : (typeof x.content === 'string' ? x.content : '');
        out += piece;
      }
      return out;
    }
    return typeof c === 'string' ? c : '';
  }

  async function consumeOpenAiStream(res, onDelta, signal) {
    var filt = createThinkFilter(onDelta);
    var emit = function (t) { if (t) filt.push(t); };
    var ctype = String(res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '').toLowerCase();
    if (ctype.indexOf('application/json') >= 0 && ctype.indexOf('event-stream') < 0) {
      var j = await res.json();
      var t = openAiDeltaText(j);
      if (t) emit(t);
      filt.flush();
      return;
    }
    if (!res.body || !res.body.getReader) {
      var text = await res.text();
      var parsed = null;
      try { parsed = JSON.parse(text); } catch (e) {}
      if (parsed) { var tt = openAiDeltaText(parsed); if (tt) emit(tt); filt.flush(); return; }
      var lines0 = text.split('\n');
      for (var a = 0; a < lines0.length; a++) {
        var l = lines0[a].trim();
        if (l.indexOf('data:') !== 0) continue;
        var p0 = l.slice(5).trim();
        if (!p0 || p0 === '[DONE]') continue;
        try { var jj = JSON.parse(p0); var d0 = openAiDeltaText(jj); if (d0) emit(d0); } catch (e) {}
      }
      filt.flush();
      return;
    }
    var reader = res.body.getReader();
    var dec = new TextDecoder();
    var buf = '';
    var handleLine = function (line) {
      var t = line.trim();
      if (!t || t.indexOf('data:') !== 0) return;
      var payload = t.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      var obj;
      try { obj = JSON.parse(payload); } catch (e) { return; }
      var d = openAiDeltaText(obj);
      if (d) emit(d);
    };
    while (true) {
      throwIfAborted(signal);
      var step = await reader.read();
      if (step.done) break;
      buf += dec.decode(step.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        var ln = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        handleLine(ln);
      }
    }
    if (buf.trim()) handleLine(buf);
    filt.flush();
  }

  async function consumeAnthropicStream(res, onDelta, signal) {
    var filt = createThinkFilter(onDelta);
    var emit = function (t) { if (t) filt.push(t); };
    var ctype = String(res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '').toLowerCase();
    if (ctype.indexOf('application/json') >= 0 && ctype.indexOf('event-stream') < 0) {
      var j = await res.json();
      if (j && j.error) throw new Error((j.error && j.error.message) || 'Anthropic error');
      var blocks = Array.isArray(j && j.content) ? j.content : [];
      var txt = blocks.filter(function (b) { return b && b.type === 'text'; }).map(function (b) { return b.text || ''; }).join('');
      if (txt) emit(txt);
      filt.flush();
      return;
    }
    var reader = res.body.getReader();
    var dec = new TextDecoder();
    var buf = '';
    var handleLine = function (line) {
      var t = line.trim();
      if (t.indexOf('data:') !== 0) return;
      var payload = t.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      var obj;
      try { obj = JSON.parse(payload); } catch (e) { return; }
      if (obj.type === 'content_block_delta') {
        var d = obj.delta || {};
        var dt = String(d.type || '').toLowerCase();
        if (dt.indexOf('thinking') < 0 && typeof d.text === 'string' && d.text) emit(d.text);
      } else if (obj.type === 'error') {
        throw new Error((obj.error && obj.error.message) || 'Anthropic stream error');
      }
    };
    while (true) {
      throwIfAborted(signal);
      var step = await reader.read();
      if (step.done) break;
      buf += dec.decode(step.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        var ln = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        handleLine(ln);
      }
    }
    if (buf.trim()) handleLine(buf);
    filt.flush();
  }

  // ---- v2.7 native HTTP bridge (OciNative.httpStart) ----
  // WebView fetch() is subject to CORS: opencode.ai/zen answers OPTIONS with 404, so on-device
  // Zen/Anthropic/DeepSeek/Custom requests died with "Failed to fetch". The Android side runs the
  // request on java.net.HttpURLConnection (no CORS) and pushes status + UTF-8 chunks back through
  // window.__ociNativeHttpHead/Chunk/End. This shim turns that into a fetch()-shaped Response so
  // consumeOpenAiStream / consumeAnthropicStream / readErrorBody work unchanged.
  var nativeHttpSeq = 0;
  var nativeHttpPending = {};
  function nativeHttpAvailable() {
    var n = native();
    return !!(n && typeof n.httpStart === 'function');
  }
  function nativeHttpMakeResponse(e) {
    var status = e.status;
    var resp = {
      ok: status >= 200 && status < 300,
      status: status,
      statusText: '',
      headers: {
        get: function (k) {
          k = String(k || '').toLowerCase();
          if (k === 'content-type') return e.ctype || '';
          return '';
        }
      },
      body: {
        getReader: function () {
          return {
            read: function () {
              if (e.queue.length) return Promise.resolve({ done: false, value: e.enc.encode(e.queue.shift()) });
              if (e.ended) {
                if (e.endErr && !e.readErrSent) { e.readErrSent = true; return Promise.reject(e.endErr); }
                return Promise.resolve({ done: true, value: undefined });
              }
              return new Promise(function (resolve, reject) { e.waiters.push({ resolve: resolve, reject: reject }); });
            },
            cancel: function () { return Promise.resolve(); }
          };
        }
      },
      text: function () {
        if (e.ended) {
          if (e.endErr) return Promise.reject(e.endErr);
          return Promise.resolve(e.parts.join(''));
        }
        return new Promise(function (resolve, reject) { e.textWaiters.push({ resolve: resolve, reject: reject }); });
      },
      json: function () { return resp.text().then(function (t) { return JSON.parse(t); }); }
    };
    return resp;
  }
  function nativeHttpWire() {
    if (typeof window === 'undefined' || window.__ociNativeHttpWired) return;
    window.__ociNativeHttpWired = true;
    window.__ociNativeHttpHead = function (id, status, ctype) {
      var e = nativeHttpPending[id];
      if (!e || e.settled) return;
      e.settled = true;
      e.status = Number(status) || 0;
      e.ctype = String(ctype || '');
      if (e.timer) { clearTimeout(e.timer); e.timer = 0; }
      if (e.onAbort && e.signal) { try { e.signal.removeEventListener('abort', e.onAbort); } catch (x) {} }
      e.resolveHead(nativeHttpMakeResponse(e));
    };
    window.__ociNativeHttpChunk = function (id, chunk) {
      var e = nativeHttpPending[id];
      if (!e) return;
      if (typeof chunk !== 'string') chunk = String(chunk == null ? '' : chunk);
      if (!chunk) return;
      e.parts.push(chunk);
      if (e.waiters.length) {
        var w = e.waiters.shift();
        w.resolve({ done: false, value: e.enc.encode(chunk) });
      } else {
        e.queue.push(chunk);
      }
    };
    window.__ociNativeHttpEnd = function (id, err) {
      var e = nativeHttpPending[id];
      if (!e) return;
      delete nativeHttpPending[id];
      if (e.timer) { clearTimeout(e.timer); e.timer = 0; }
      if (e.onAbort && e.signal) { try { e.signal.removeEventListener('abort', e.onAbort); } catch (x) {} }
      var msg = String(err || '');
      var endErr = null;
      if (e.aborted) { endErr = new Error('Aborted'); endErr.name = 'AbortError'; }
      else if (msg) endErr = new Error(msg);
      if (!e.settled) {
        e.settled = true;
        e.rejectHead(endErr || new Error(msg || 'connection failed'));
        return;
      }
      e.ended = true;
      e.endErr = endErr;
      while (e.waiters.length) {
        var w = e.waiters.shift();
        if (endErr) w.reject(endErr); else w.resolve({ done: true, value: undefined });
      }
      var tws = e.textWaiters; e.textWaiters = [];
      for (var i = 0; i < tws.length; i++) {
        if (endErr) tws[i].reject(endErr); else tws[i].resolve(e.parts.join(''));
      }
    };
  }
  function nativeHttpFetch(url, init, signal, timeoutMs) {
    nativeHttpWire();
    init = init || {};
    return new Promise(function (resolve, reject) {
      var n = native();
      if (!n || typeof n.httpStart !== 'function') { reject(new Error('native HTTP unavailable')); return; }
      var id = 'h' + (++nativeHttpSeq).toString(36) + Date.now().toString(36).slice(-3);
      var headers = {};
      try {
        if (init.headers) {
          if (Array.isArray(init.headers)) {
            init.headers.forEach(function (p) { if (p && p.length >= 2 && p[1] != null) headers[String(p[0])] = String(p[1]); });
          } else if (typeof init.headers.forEach === 'function' && typeof init.headers.entries === 'function') {
            init.headers.forEach(function (v, k) { if (v != null) headers[String(k)] = String(v); });
          } else {
            Object.keys(init.headers).forEach(function (k) { if (init.headers[k] != null) headers[k] = String(init.headers[k]); });
          }
        }
      } catch (e) { headers = {}; }
      var body = null;
      if (init.body != null) body = (typeof init.body === 'string') ? init.body : String(init.body);
      var wait = Math.max(1000, Number(timeoutMs) || 60000);
      var e = {
        enc: new TextEncoder(), parts: [], queue: [], waiters: [], textWaiters: [],
        status: 0, ctype: '', settled: false, ended: false, endErr: null, readErrSent: false,
        aborted: false, signal: signal || null, onAbort: null, timer: 0,
        resolveHead: resolve, rejectHead: reject
      };
      if (signal && signal.aborted) {
        var ae0 = new Error('Aborted'); ae0.name = 'AbortError';
        reject(ae0);
        return;
      }
      e.timer = setTimeout(function () {
        if (e.settled) return;
        e.settled = true;
        e.aborted = true;
        delete nativeHttpPending[id];
        try { n.httpAbort(id); } catch (x) {}
        reject(new Error('timed out after ' + Math.round(wait / 1000) + 's (no response on this network)'));
      }, wait + 8000);
      if (signal) {
        e.onAbort = function () {
          if (e.aborted) return;
          e.aborted = true;
          try { n.httpAbort(id); } catch (x) {}
        };
        try { signal.addEventListener('abort', e.onAbort); } catch (x) {}
      }
      nativeHttpPending[id] = e;
      var started = '';
      try {
        started = n.httpStart(id, String(url), JSON.stringify(headers), body, wait);
      } catch (err) {
        delete nativeHttpPending[id];
        clearTimeout(e.timer);
        reject(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      if (started !== 'ok') {
        delete nativeHttpPending[id];
        clearTimeout(e.timer);
        reject(new Error('native HTTP: ' + (started || 'start failed')));
      }
    });
  }
  // Prefer the native bridge on the phone (no CORS at all); browser PWA + Node tests use fetch.
  async function apiFetch(url, init, signal, timeoutMs) {
    if (nativeHttpAvailable()) {
      try {
        return await nativeHttpFetch(url, init, signal, timeoutMs);
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        // A start-level failure (bad url, blocked cleartext) still gets one plain fetch attempt.
        var msg = String((e && e.message) || e);
        if (!/^native HTTP:|^timed out/.test(msg)) throw e;
        return await fetchTimed(url, init, signal, timeoutMs);
      }
    }
    return await fetchTimed(url, init, signal, timeoutMs);
  }

  // fetch with a hard timeout that still honours the caller's abort signal.
  // A timed-out request rejects with a plain Error (retryable); a user stop rejects with AbortError.
  async function fetchTimed(url, init, signal, timeoutMs) {
    var ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timedOut = false;
    var timer = 0;
    var onAbort = null;
    if (ctl) {
      init = Object.assign({}, init, { signal: ctl.signal });
      if (signal) {
        if (signal.aborted) { var e0 = new Error('Aborted'); e0.name = 'AbortError'; throw e0; }
        onAbort = function () { try { ctl.abort(); } catch (e) {} };
        try { signal.addEventListener('abort', onAbort); } catch (e) {}
      }
      timer = setTimeout(function () { timedOut = true; try { ctl.abort(); } catch (e) {} }, timeoutMs || 60000);
    }
    try {
      return await fetch(url, init);
    } catch (e) {
      if (timedOut) throw new Error('timed out after ' + Math.round((timeoutMs || 60000) / 1000) + 's (no response on this network)');
      throw e;
    } finally {
      clearTimeout(timer);
      if (onAbort) { try { signal.removeEventListener('abort', onAbort); } catch (e) {} }
    }
  }

  async function readErrorBody(res) {
    var text = '';
    try { text = await res.text(); } catch (e) {}
    var j = null;
    try { j = JSON.parse(text); } catch (e) {}
    var err = j && (j.error && typeof j.error === 'object' ? j.error : (j.error ? { message: String(j.error) } : null));
    var code = (err && err.code) || (j && j.code) || '';
    var message = (err && err.message) || (j && j.message) || text.slice(0, 300) || ('HTTP ' + res.status);
    if (typeof message !== 'string') { try { message = JSON.stringify(message); } catch (e) { message = String(message); } }
    return { code: String(code || ''), message: message };
  }

  function waitHint(message) {
    var s = String(message || '');
    var m = /retry(?:\s+after|\s+in)?\s*(\d+)\s*(?:s\b|secs?\b|seconds?\b)/i.exec(s) || /(\d+)\s*(?:s\b|secs?\b|seconds?\b)/i.exec(s);
    if (!m) return 0;
    var n = Number(m[1]);
    return isFinite(n) && n > 0 ? n : 0;
  }

  // Backup free engine: LLM7.io (keyless OpenAI-compatible, free hourly token allowance per IP).
  // Tried when the Pollinations free pool is rate-limited / unreachable on the current network.
  async function callLlm7(opts) {
    var msgs = fitMessagesForFree(buildOpenAiMessages(opts.messages, opts.system), LLM7_CHAR_LIMIT);
    var wantsVision = historyHasImages(opts.messages);
    var vModels = (opts.visionModels && opts.visionModels.length ? opts.visionModels : LLM7_VISION_MODELS).filter(Boolean);
    var order = wantsVision && vModels.length ? vModels : LLM7_MODELS;
    var lastErr = null;
    for (var i = 0; i < order.length; i++) {
      throwIfAborted(opts.signal);
      var model = order[i];
      var got = false;
      var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
      var res;
      try {
        res = await apiFetch(LLM7_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ model: model, messages: msgs, stream: true }),
          cache: 'no-store'
        }, opts.signal, opts.timeoutMs || 110000);
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new Error('LLM7 network error: ' + (e && e.message ? e.message : e));
      }
      if (res.ok) {
        try {
          await consumeOpenAiStream(res, emit, opts.signal);
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          if (got) throw e;
          lastErr = new Error('LLM7 stream: ' + shortErr(e));
          continue;
        }
        if (!got) { lastErr = new Error('LLM7 ' + model + ': empty reply'); continue; }
        return model;
      }
      var info = await readErrorBody(res);
      lastErr = new Error('LLM7 ' + res.status + ': ' + info.message);
      if (res.status === 400 || res.status === 404 || info.code === 'model_unavailable') continue;
      throw lastErr;
    }
    throw (lastErr || new Error('LLM7: no usable model'));
  }

  async function callFree(opts) {
    var msgs = fitMessagesForFree(buildOpenAiMessages(opts.messages, opts.system), FREE_CHAR_LIMIT);
    var hasImgs = historyHasImages(opts.messages);
    // pool: alias candidates from the model catalog (e.g. ['openai','openai-fast']); default freeModel.
    var poolModels = (Array.isArray(opts.models) && opts.models.length ? opts.models : [opts.model || state.settings.freeModel || 'openai-fast']).filter(Boolean);
    if (!poolModels.length) poolModels = ['openai-fast'];
    var modelIdx = 0;
    var freeModel = poolModels[0];
    var waits = 0;
    var backupTries = 0;
    var limitWait = 0;
    var lastErr = 'no attempt';
    // While the free pool is inside its per-network 45 s window (recorded after a 402), go straight
    // to the backup engine so back-to-back messages still answer instantly.
    if (Date.now() < freeCooldownUntil) {
      if (opts.setStatus) opts.setStatus('Free pool cooling - using backup engine…');
      var preGot = false;
      try {
        var preModel = await callLlm7({
          system: opts.system, messages: opts.messages, signal: opts.signal, timeoutMs: opts.timeoutMs,
          visionModels: hasImgs ? LLM7_VISION_MODELS : null,
          onDelta: function (t) { if (t) { preGot = true; if (opts.onDelta) opts.onDelta(t); } }
        });
        return { provider: 'llm7', model: preModel };
      } catch (e0) {
        if (e0 && e0.name === 'AbortError') throw e0;
        if (preGot) throw e0;
        lastErr = 'backup: ' + shortErr(e0);
      }
    }
    for (var attempt = 0; attempt < 9; attempt++) {
      throwIfAborted(opts.signal);
      freeModel = poolModels[Math.min(modelIdx, poolModels.length - 1)];
      var payload = JSON.stringify({ model: freeModel, messages: msgs, stream: true });
      var got = false;
      var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
      var res = null;
      var netErr = null;
      try {
        res = await apiFetch(FREE_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: payload,
          cache: 'no-store'
        }, opts.signal, opts.timeoutMs || 110000);
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        netErr = 'network error: ' + (e && e.message ? e.message : e);
      }
      if (!netErr && res && res.ok) {
        try {
          await consumeOpenAiStream(res, emit, opts.signal);
          if (got) { freeCooldownUntil = 0; return { provider: 'pollinations', model: freeModel }; }
          lastErr = 'free pool returned an empty reply';
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          if (got) throw e;
          lastErr = 'free pool stream: ' + shortErr(e);
        }
      } else if (netErr) {
        lastErr = 'free pool ' + netErr;
      } else {
        var info = await readErrorBody(res);
        lastErr = 'free pool ' + res.status + ': ' + info.message;
        // Unknown alias/model on Pollinations -> try the next pool candidate (openai-fast) first.
        if ((res.status === 400 || res.status === 404) && modelIdx < poolModels.length - 1) {
          modelIdx++;
          continue;
        }
        var isLimit = res.status === 402 || res.status === 429 || info.code === 'FREE_LIMIT' || /free limit|rate limit|too many requests/i.test(info.message);
        if (isLimit) {
          var hint = waitHint(info.message);
          if (hint) {
            limitWait = limitWait ? Math.min(limitWait, hint) : hint;
            freeCooldownUntil = Math.max(freeCooldownUntil, Date.now() + hint * 1000);
          }
          lastErr = 'free pool ' + res.status + ': ' + info.message;
        } else if (res.status >= 500 && attempt < 3) {
          if (opts.setStatus) opts.setStatus('Free pool warmed up - retrying…');
          await sleep(1200 * (attempt + 1));
          continue;
        }
      }
      // Vision attempt: the free pool often rejects image parts. Give the backup engine's
      // vision models one pass (no cooldown sleeps); streamReply then retries text-only.
      if (hasImgs) {
        if (opts.setStatus) opts.setStatus('Image attached - trying the vision route…');
        try {
          var vm = await callLlm7({
            system: opts.system, messages: opts.messages, onDelta: opts.onDelta, setStatus: opts.setStatus,
            signal: opts.signal, timeoutMs: opts.timeoutMs, visionModels: LLM7_VISION_MODELS
          });
          return { provider: 'llm7', model: vm };
        } catch (ev2) {
          if (ev2 && ev2.name === 'AbortError') throw ev2;
          throw new Error(lastErr + ' | vision backup: ' + shortErr(ev2));
        }
      }
      // Primary failed before any token streamed -> try the backup engine before waiting.
      if (backupTries < 3) {
        backupTries++;
        if (opts.setStatus) opts.setStatus('Free pool busy - trying backup engine…');
        var bGot = false;
        var bEmit = function (t) { if (t) { bGot = true; if (opts.onDelta) opts.onDelta(t); } };
        try {
          var bm = await callLlm7({ system: opts.system, messages: opts.messages, onDelta: bEmit, setStatus: opts.setStatus, signal: opts.signal, timeoutMs: opts.timeoutMs });
          return { provider: 'llm7', model: bm };
        } catch (e2) {
          if (e2 && e2.name === 'AbortError') throw e2;
          if (bGot) throw e2;
          lastErr += ' | backup: ' + shortErr(e2);
          var bh = waitHint(e2 && e2.message);
          if (bh) limitWait = limitWait ? Math.min(limitWait, bh) : bh;
        }
      }
      if (limitWait && waits < 2) {
        waits++;
        var waitSec = Math.min(75, Math.max(limitWait, 5)) + 1;
        if (opts.setStatus) opts.setStatus('Free pool cooling down - retrying in ' + waitSec + 's…');
        await sleep(waitSec * 1000);
        limitWait = 0;
        continue;
      }
      if (netErr && attempt < 2) {
        if (opts.setStatus) opts.setStatus('Network hiccup - retrying…');
        await sleep(900 * (attempt + 1));
        continue;
      }
      throw new Error(lastErr);
    }
    throw new Error(lastErr);
  }

  async function callClaude(opts) {
    var messages = toAnthropicMessages(opts.messages);
    var cands = (opts.candidates && opts.candidates.length ? opts.candidates : [opts.model]).filter(Boolean);
    var lastErr = null;
    for (var i = 0; i < cands.length; i++) {
      throwIfAborted(opts.signal);
      var model = cands[i];
      var body = JSON.stringify({ model: model, max_tokens: 8192, system: opts.system, messages: messages, stream: true });
      var res;
      try {
        res = await apiFetch(ANTHROPIC_ENDPOINT, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-api-key': opts.key,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true'
          },
          body: body,
          cache: 'no-store'
        }, opts.signal, opts.timeoutMs || 120000);
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new Error('Anthropic unreachable: ' + (e && e.message ? e.message : e));
      }
      if (res.ok) {
        await consumeAnthropicStream(res, opts.onDelta, opts.signal);
        return { model: model };
      }
      var text = '';
      try { text = await res.text(); } catch (e) {}
      var j = null;
      try { j = JSON.parse(text); } catch (e) {}
      var errType = (j && j.error && j.error.type) || '';
      var msg = (j && j.error && j.error.message) || text.slice(0, 300) || ('HTTP ' + res.status);
      lastErr = new Error('Anthropic ' + res.status + ' (' + errType + '): ' + msg);
      if (res.status === 404 || errType === 'not_found_error') continue;
      if (res.status === 429 || res.status === 529 || res.status >= 500) {
        if (i < cands.length - 1) continue;
        throw lastErr;
      }
      throw lastErr;
    }
    throw (lastErr || new Error('Claude: no usable model'));
  }

  // OpenCode Zen gateway. Free models answer with the keyless "public" bearer; with a Zen API key
  // saved in Engine the key goes first (unlocks paid ids like ChatGPT 6.3 Astra) and the public
  // bearer is still tried if the key is rejected for that model. On the phone the request runs
  // through OciNative.httpStart (no CORS); a failed attempt throws and streamReply drops to the
  // free pool + LLM7 backup, so the chat always answers.
  async function callZen(opts) {
    var msgs = fitMessagesForFree(buildOpenAiMessages(opts.messages, opts.system), ZEN_CHAR_LIMIT);
    var cands = (opts.candidates && opts.candidates.length ? opts.candidates : [opts.model]).filter(Boolean);
    var zenKey = String((state.settings && state.settings.zenKey) || '').trim();
    var auths = zenKey ? [zenKey, 'public'] : ['public'];
    var lastErr = null;
    for (var i = 0; i < cands.length; i++) {
      var model = cands[i];
      for (var a = 0; a < auths.length; a++) {
        throwIfAborted(opts.signal);
        var got = false;
        var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
        var res;
        try {
          res = await apiFetch(ZEN_ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + auths[a] },
            body: JSON.stringify({ model: model, messages: msgs, stream: true }),
            cache: 'no-store'
          }, opts.signal, opts.timeoutMs || 60000);
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          throw new Error('Zen unreachable: ' + (e && e.message ? e.message : e));
        }
        if (res.ok) {
          try {
            await consumeOpenAiStream(res, emit, opts.signal);
          } catch (e) {
            if (e && e.name === 'AbortError') throw e;
            if (got) throw e;
            lastErr = new Error('Zen stream: ' + shortErr(e));
            break;
          }
          if (!got) { lastErr = new Error('Zen ' + model + ': empty reply'); break; }
          return { model: model };
        }
        var info = await readErrorBody(res);
        lastErr = new Error('Zen ' + res.status + ': ' + info.message);
        // Model id not served here: move on to the next candidate model.
        if (res.status === 400 || res.status === 404 || info.code === 'model_unavailable') break;
        // A saved key that is rejected/limited for this model still gets the keyless public bearer.
        if (a < auths.length - 1 && (res.status === 401 || res.status === 403 || res.status === 429)) continue;
        throw lastErr;
      }
    }
    throw (lastErr || new Error('Zen: no usable model'));
  }

  // DeepSeek direct (OpenAI-compatible). Only called when the user saved a DeepSeek key in Engine;
  // a rejected key/network error throws and streamReply drops to Zen then the free pool.
  async function callDeepSeek(opts) {
    var msgs = buildOpenAiMessages(opts.messages, opts.system);
    var cands = (opts.candidates && opts.candidates.length ? opts.candidates : [opts.model || 'deepseek-chat']).filter(Boolean);
    var lastErr = null;
    for (var i = 0; i < cands.length; i++) {
      throwIfAborted(opts.signal);
      var model = cands[i];
      var got = false;
      var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
      var res;
      try {
        res = await apiFetch(DEEPSEEK_ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + opts.key },
          body: JSON.stringify({ model: model, messages: msgs, stream: true }),
          cache: 'no-store'
        }, opts.signal, opts.timeoutMs || 120000);
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new Error('DeepSeek unreachable: ' + (e && e.message ? e.message : e));
      }
      if (res.ok) {
        try {
          await consumeOpenAiStream(res, emit, opts.signal);
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          if (got) throw e;
          lastErr = new Error('DeepSeek stream: ' + shortErr(e));
          continue;
        }
        if (!got) { lastErr = new Error('DeepSeek ' + model + ': empty reply'); continue; }
        return { model: model };
      }
      var info = await readErrorBody(res);
      lastErr = new Error('DeepSeek ' + res.status + ': ' + info.message);
      if (res.status === 400 || res.status === 404 || info.code === 'model_not_found') continue;
      throw lastErr;
    }
    throw (lastErr || new Error('DeepSeek: no usable model'));
  }

  async function callCustom(opts) {
    var base = String(opts.base || '').replace(/\/+$/, '');
    var url = /\/chat\/completions$/i.test(base) ? base : base + '/chat/completions';
    var headers = { 'content-type': 'application/json' };
    if (opts.key) headers['authorization'] = 'Bearer ' + opts.key;
    var body = JSON.stringify({ model: opts.model, stream: true, messages: buildOpenAiMessages(opts.messages, opts.system) });
    var res = await apiFetch(url, { method: 'POST', headers: headers, body: body, cache: 'no-store' }, opts.signal, opts.timeoutMs || 120000);
    if (!res.ok) {
      var t = '';
      try { t = await res.text(); } catch (e) {}
      var j = null;
      try { j = JSON.parse(t); } catch (e) {}
      var m = (j && j.error && (j.error.message || j.error)) || t.slice(0, 240) || ('HTTP ' + res.status);
      throw new Error('Custom API HTTP ' + res.status + ': ' + (typeof m === 'string' ? m : JSON.stringify(m)));
    }
    await consumeOpenAiStream(res, opts.onDelta, opts.signal);
  }

  function shortErr(e) { return String(e && e.message ? e.message : e).replace(/\s+/g, ' ').slice(0, 120); }

  // Every model route keeps the keyless ChatGPT free pool as its last unlimited fallback.
  // ChatGPT entries use their own alias list first; all other routes also end on openai-fast.
  function freeCandidatesFor(cfg) {
    var out = [];
    if (cfg && Array.isArray(cfg.pool) && cfg.pool.length) out = cfg.pool.slice();
    else out = [state.settings.freeModel || 'openai-fast'];
    if (out.indexOf('openai-fast') < 0) out.push('openai-fast');
    return out.filter(function (m, idx, arr) { return m && arr.indexOf(m) === idx; });
  }

  async function streamReply(chat, assistant, opts) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('No internet on this network - turn on Wi-Fi or mobile data, then tap Retry.');
    }
    var cfg = MODELS[state.model] || MODELS['gpt-free'];
    var baseHistory = collectHistory(chat, assistant);
    var history = baseHistory;
    var sys = buildSystemPrompt({ wantImage: opts.wantImage, wantVideo: opts.wantVideo });
    var onDelta = function (t) { if (!t) return; assistant.text += t; schedulePendingRender(assistant); };
    var setStatus = function (s) { assistant.status = s; schedulePendingRender(assistant); };
    assistant.routeNote = '';
    var signal = state.abort ? state.abort.signal : undefined;

    // Free pool (Pollinations keyless -> LLM7 backup): the universal on-phone answer path.
    async function freeAnswer(reason) {
      var poolModels = freeCandidatesFor(cfg);
      assistant.routeNote = 'free pool - ' + poolModels[0] + (reason ? ' (' + reason + ')' : '');
      var fr = await callFree({ models: poolModels, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
      if (fr && fr.provider === 'llm7') assistant.routeNote = 'backup engine - ' + fr.model + ' (' + (reason || 'free pool was busy') + ')';
      else if (fr && fr.model) assistant.routeNote = 'free pool - ' + fr.model + (reason ? ' (' + reason + ')' : '');
    }
    async function resetPartial() { assistant.text = ''; schedulePendingRender(assistant); }

    async function runOnce() {
    if (cfg.kind === 'claude') {
      var key = String(state.settings.anthropicKey || '').trim();
      if (key) {
        try {
          var r = await callClaude({ key: key, model: cfg.model, candidates: cfg.candidates, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          assistant.routeNote = 'Anthropic direct - ' + r.model;
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          setStatus('Claude API failed - answering via the free pool…');
          await freeAnswer('Claude API failed: ' + shortErr(e));
          return;
        }
      }
      await freeAnswer('no Anthropic key - add one in Engine for direct Claude');
      return;
    }
    if (cfg.kind === 'custom') {
      var base = String(state.settings.customBase || '').trim();
      var model = String(state.settings.customModel || '').trim();
      if (!base || !model) {
        await freeAnswer('Custom API not configured - add a Base URL and model in Engine for a custom endpoint');
        return;
      }
      try {
        await callCustom({ base: base, key: state.settings.customKey || '', model: model, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
        assistant.routeNote = 'custom endpoint - ' + model;
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        await resetPartial();
        setStatus('Custom API failed - answering via the free pool…');
        await freeAnswer('Custom API failed: ' + shortErr(e));
        return;
      }
    }
    if (cfg.kind === 'zen') {
      var zc = cfg.zen && cfg.zen.length ? cfg.zen : [cfg.id];
      try {
        setStatus('Trying Zen - ' + zc[0] + '…');
        var zr = await callZen({ candidates: zc, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
        assistant.routeNote = 'Zen - ' + zr.model;
        return;
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        await resetPartial();
        setStatus('Zen did not answer - switching to the free pool…');
        await freeAnswer('Zen failed: ' + shortErr(e));
        return;
      }
    }
    if (cfg.kind === 'deepseek') {
      var dkey = String(state.settings.deepseekKey || '').trim();
      var dsCands = cfg.ds && cfg.ds.length ? cfg.ds : ['deepseek-chat'];
      var dReason = '';
      if (dkey) {
        try {
          setStatus('Asking DeepSeek…');
          var dr = await callDeepSeek({ key: dkey, candidates: dsCands, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          assistant.routeNote = 'DeepSeek direct - ' + dr.model;
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          dReason = 'DeepSeek API failed: ' + shortErr(e);
          setStatus('DeepSeek API failed - trying Zen…');
        }
      } else {
        dReason = 'no DeepSeek key';
      }
      if (cfg.zen && cfg.zen.length) {
        try {
          var dz = await callZen({ candidates: cfg.zen, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          assistant.routeNote = 'Zen - ' + dz.model + ' (' + dReason + ')';
          return;
        } catch (e2) {
          if (e2 && e2.name === 'AbortError') throw e2;
          await resetPartial();
          dReason += '; Zen failed: ' + shortErr(e2);
          setStatus('Falling back to the free pool…');
        }
      }
      await freeAnswer(dReason);
      return;
    }
    // gpt-free, gpt-openai, gpt-oss, gpt-oss-20b, gpt-reasoning (and any unknown kind)
    await freeAnswer('');
    }

    // Vision safety net: if a route fails (or returns nothing) on a message carrying image input,
    // retry once with the images stripped - the document text context stays in the message.
    var visionIn = historyHasImages(baseHistory);
    try {
      await runOnce();
      if (visionIn && !String(assistant.text || '').trim()) throw new Error('empty reply for the attached image');
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      if (!visionIn) throw e;
      var partial = String(assistant.text || '').trim();
      var msg = shortErr(e);
      var visionRefusal = /image|vision|multimodal|content|unsupported|invalid|400|415|422/i.test(msg);
      if (partial && !visionRefusal) throw e;
      assistant.text = '';
      assistant.routeNote = '';
      schedulePendingRender(assistant);
      setStatus('Image was not accepted on that route - retrying with the document text only…');
      history = stripImagesFromHistory(baseHistory);
      try {
        await runOnce();
      } catch (e2) {
        if (e2 && e2.name === 'AbortError') throw e2;
        throw new Error('Image input failed (' + msg + '); text-only retry failed: ' + shortErr(e2));
      }
      var tn = String(assistant.routeNote || '');
      assistant.routeNote = (tn ? tn + ' \u00b7 ' : '') + 'image not sent - this route took the document text only';
      if (!String(assistant.text || '').trim()) throw new Error('model returned an empty reply');
    }
  }

  // ------------------------------------------------------------------ saving
  async function saveBlob(name, mime, blob) {
    var safe = safeName(name || 'download.bin');
    try {
      var n = native();
      if (n && n.saveStart) {
        var token = n.saveStart(safe, mime || blob.type || 'application/octet-stream');
        if (!token) { toast('Could not start the save - allow storage permission and retry'); return false; }
        var buf = new Uint8Array(await blob.arrayBuffer());
        var CHUNK = 192 * 1024;
        for (var off = 0; off < buf.length; off += CHUNK) {
          var sub = buf.subarray(off, Math.min(buf.length, off + CHUNK));
          var bin = '';
          for (var i = 0; i < sub.length; i += 0x8000) {
            bin += String.fromCharCode.apply(null, sub.subarray(i, Math.min(sub.length, i + 0x8000)));
          }
          var ok = n.saveChunk(token, btoa(bin));
          if (!ok) { n.saveEnd(token); toast('Save failed while writing'); return false; }
        }
        var where = n.saveEnd(token);
        if (!where) { toast('Save failed'); return false; }
        toast('Saved to ' + where);
        return true;
      }
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = safe; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 15000);
      toast('Downloaded ' + safe);
      return true;
    } catch (e) {
      toast('Save failed: ' + shortErr(e));
      return false;
    }
  }

  function downloadRemote(url, name, mime) {
    var n = native();
    if (n && n.downloadUrl) {
      n.downloadUrl(url, safeName(name), mime || 'application/octet-stream');
      toast('Downloading ' + safeName(name) + ' - check Downloads');
      return;
    }
    var a = document.createElement('a');
    a.href = url; a.download = safeName(name); a.target = '_blank'; a.rel = 'noreferrer';
    document.body.appendChild(a); a.click(); a.remove();
  }

  // ---- v2.6 persisted blob store: JS output (canvas videos, generated images) ----
  // APK: OciNative.recordStart/recordChunk/recordEnd stream the bytes into app-private
  // attachDir as <id>.part -> <id>.bin (served at ATTACH_URL_BASE + id, saved to Downloads with
  // OciNative.saveAttachment). Browser PWA: IndexedDB fallback (oci_blobs).
  function idbOpen() {
    return new Promise(function (resolve, reject) {
      try {
        if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
        var req = indexedDB.open('oci_blobs', 1);
        req.onupgradeneeded = function () { try { if (!req.result.objectStoreNames.contains('blobs')) req.result.createObjectStore('blobs'); } catch (e) {} };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error('idb open failed')); };
      } catch (e) { reject(e); }
    });
  }
  function idbPut(key, blob) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve, reject) {
        try {
          var tx = db.transaction('blobs', 'readwrite');
          tx.objectStore('blobs').put(blob, key);
          tx.oncomplete = function () { try { db.close(); } catch (e) {} resolve(true); };
          tx.onerror = function () { try { db.close(); } catch (e) {} reject(tx.error || new Error('idb put failed')); };
        } catch (e) { try { db.close(); } catch (e2) {} reject(e); }
      });
    });
  }
  function idbGet(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('blobs', 'readonly');
          var rq = tx.objectStore('blobs').get(key);
          rq.onsuccess = function () { try { db.close(); } catch (e) {} resolve(rq.result || null); };
          rq.onerror = function () { try { db.close(); } catch (e) {} resolve(null); };
        } catch (e) { try { db.close(); } catch (e2) {} resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function idbDel(key) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('blobs', 'readwrite');
          tx.objectStore('blobs').delete(key);
          tx.oncomplete = function () { try { db.close(); } catch (e) {} resolve(true); };
          tx.onerror = function () { try { db.close(); } catch (e) {} resolve(false); };
        } catch (e) { try { db.close(); } catch (e2) {} resolve(false); }
      });
    }).catch(function () { return false; });
  }
  async function nativeStoreBlob(name, mime, kind, blob) {
    var n = native();
    if (!n || typeof n.recordStart !== 'function') return null;
    try {
      var id = n.recordStart(safeName(name), mime || blob.type || 'application/octet-stream', kind || 'file');
      if (!id) return null;
      var buf = new Uint8Array(await blob.arrayBuffer());
      var CHUNK = 192 * 1024;
      for (var off = 0; off < buf.length; off += CHUNK) {
        var sub = buf.subarray(off, Math.min(buf.length, off + CHUNK));
        var bin = '';
        for (var i = 0; i < sub.length; i += 0x8000) {
          bin += String.fromCharCode.apply(null, sub.subarray(i, Math.min(sub.length, i + 0x8000)));
        }
        if (!n.recordChunk(id, btoa(bin))) { try { n.recordEnd(id); } catch (e) {} return null; }
      }
      var raw = n.recordEnd(id);
      if (!raw) return null;
      var ref = JSON.parse(raw);
      return (ref && ref.id) ? ref : null;
    } catch (e) { return null; }
  }

  // ---- v2.6 optional bridge client (image proxy + WARP IP rotation) ----
  function bridgeBase() {
    var b = String((state.settings && state.settings.bridgeBase) || '').trim().replace(/\/+$/, '');
    if (!b) return '';
    if (!/^https?:\/\//i.test(b)) b = 'https://' + b;
    return b;
  }
  function bridgeConfigured() {
    return !!(bridgeBase() && String((state.settings && state.settings.bridgeCode) || '').trim());
  }
  async function bridgeFetch(path, opts) {
    opts = opts || {};
    var base = bridgeBase();
    if (!base) throw new Error('bridge not configured');
    var headers = Object.assign({}, opts.headers || {}, { 'x-pair': String(state.settings.bridgeCode || '').trim() });
    return await fetchTimed(base + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body,
      cache: 'no-store'
    }, null, opts.timeout || 30000);
  }

  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { toast('Copied'); }, function () { copyFallback(t); });
      return;
    }
    copyFallback(t);
  }
  function copyFallback(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = document.execCommand('copy');
      ta.remove();
      toast(ok ? 'Copied' : 'Copy failed');
    } catch (e) { toast('Copy failed'); }
  }

  // ------------------------------------------------------------------ runtime state (not persisted)
  var state = defaultState();
  var dom = {};
  var messagesEl = null;
  var rafPending = null;
  var busy = false;
  var abortCtl = null;
  var recordings = new Map();     // msgId:key -> { url, mime, ext, name, nativeId? }
  var imageSeeds = new Map();     // msgId:key -> seed override (regenerate)
  var imageBlobs = new Map();     // image URL -> { blob, objUrl, name, mime } (runtime cache, LRU-ish)
  var imageJobs = new Map();      // image URL -> in-flight Promise (dedupes concurrent renders)
  var IMAGE_CACHE_MAX = 40;
  var overlayDownload = null;
  var deleteConfirmAt = 0;
  var clearConfirmAt = 0;
  var freeCooldownUntil = 0;     // epoch ms until which the free pool is known rate-limited (recorded after a 402)
  var pendingAttachments = [];   // staged in the composer tray (not yet sent); entries carry state/text/meta/thumb
  var attachBatch = null;        // { total, current:{name,loaded,total,index,count}, errors:[] } while native copies picks
  var visionCache = new Map();   // att.id -> { url: data:image/jpeg;base64,..., mime } (runtime only, never persisted)
  var bridgePollTimer = 0;       // Engine card: /api/state poll while a bridge is configured
  var VISION_CACHE_MAX = 10;     // keep memory bounded: only recent images can still be re-sent
  function rememberVision(id, v) {
    if (!id || !v || !v.url) return;
    visionCache.set(id, v);
    while (visionCache.size > VISION_CACHE_MAX) {
      var first = visionCache.keys().next();
      if (first.done) break;
      visionCache.delete(first.value);
    }
  }

  function activeChat() {
    for (var i = 0; i < state.chats.length; i++) if (state.chats[i].id === state.activeChatId) return state.chats[i];
    return null;
  }
  function chatById(id) {
    for (var i = 0; i < state.chats.length; i++) if (state.chats[i].id === id) return state.chats[i];
    return null;
  }
  function messageById(chat, id) {
    if (!chat) return null;
    for (var i = 0; i < chat.messages.length; i++) if (chat.messages[i].id === id) return chat.messages[i];
    return null;
  }
  function modelLabel(id) { var m = MODELS[id] || MODELS['gpt-free']; return m.label; }
  function providerRank(p) { return p === 'opencode' ? 0 : p === 'chatgpt' ? 1 : 2; }
  function providersWithModels() {
    var seen = {};
    Object.keys(MODELS).forEach(function (id) { seen[MODELS[id].provider || 'other'] = true; });
    return Object.keys(seen).sort(function (a, b) {
      var ra = providerRank(a), rb = providerRank(b);
      if (ra !== rb) return ra - rb;
      return a.localeCompare(b);
    });
  }
  function modelsForProvider(provider) {
    return Object.keys(MODELS).filter(function (id) { return (MODELS[id].provider || 'other') === provider; }).sort(function (a, b) {
      var fa = MODELS[a].free ? 0 : 1, fb = MODELS[b].free ? 0 : 1;
      if (fa !== fb) return fa - fb;
      return String(MODELS[a].label).localeCompare(String(MODELS[b].label));
    });
  }
  function modelSub(m) {
    if (!m) return '';
    if (m.sub) return m.sub;
    return (m.id || '') + (m.ctx ? ' \u00b7 ' + fmtTokens(m.ctx) + ' ctx' : '');
  }

  // ------------------------------------------------------------------ toast + net
  var toastTimer = 0;
  function toast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = String(msg || '');
    dom.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { dom.toast.classList.remove('show'); }, 2600);
  }

  function renderNet() {
    if (!dom.netPill) return;
    var online = (typeof navigator === 'undefined' || navigator.onLine !== false);
    dom.netPill.classList.toggle('off', !online);
    dom.netPill.classList.toggle('busy', busy);
    dom.netText.textContent = busy ? 'working' : (online ? 'online' : 'offline');
  }

  // ------------------------------------------------------------------ views + tabs
  function showView(name) {
    ['chats', 'chat', 'engine'].forEach(function (v) {
      var node = dom['view' + v.charAt(0).toUpperCase() + v.slice(1)];
      if (node) node.classList.toggle('hidden', v !== name);
    });
    var tabs = dom.tabbar ? dom.tabbar.querySelectorAll('.tab') : [];
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i].getAttribute('data-tab');
      tabs[i].classList.toggle('active', (name === 'engine' && t === 'engine') || (name !== 'engine' && t === 'chats'));
    }
  }

  function switchTab(tab) {
    if (tab === 'engine') {
      showView('engine');
      renderEngine();
      return;
    }
    showView('chats');
    renderChatList();
    saveStateQuiet();
  }

  function openChat(id) {
    state.activeChatId = id;
    saveStateQuiet();
    showView('chat');
    renderChat();
  }

  function newChat() {
    var chat = { id: uid('c'), title: 'New chat', created: Date.now(), updated: Date.now(), messages: [] };
    state.chats.unshift(chat);
    state.activeChatId = chat.id;
    saveStateQuiet();
    showView('chat');
    renderChat();
    try { dom.prompt.focus(); } catch (e) {}
  }

  function deleteChat(id) {
    state.chats = state.chats.filter(function (c) { return c.id !== id; });
    if (state.activeChatId === id) state.activeChatId = null;
    saveState();
    if (state.activeChatId) { showView('chat'); renderChat(); }
    else { showView('chats'); renderChatList(); }
    toast('Chat deleted');
  }

  function renderChatList() {
    if (!dom.chatList) return;
    var q = String(dom.chatSearch.value || '').trim().toLowerCase();
    dom.chatList.innerHTML = '';
    var chats = state.chats.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); });
    if (q) {
      chats = chats.filter(function (c) {
        if (String(c.title || '').toLowerCase().indexOf(q) >= 0) return true;
        for (var i = 0; i < c.messages.length; i++) if (String(c.messages[i].text || '').toLowerCase().indexOf(q) >= 0) return true;
        return false;
      });
    }
    if (!chats.length) {
      var e = el('div', 'chat-empty');
      e.innerHTML = q ? 'No chats match that search.' : '<b>No chats yet</b><br>Tap <b>+ New</b> and ask for anything - a picture, a website, a video, or just a question.';
      dom.chatList.appendChild(e);
      return;
    }
    for (var i = 0; i < chats.length; i++) {
      (function (c) {
        var item = el('div', 'chat-item');
        var main = el('div', 'ci-main');
        var t = el('div', 'ci-title'); t.textContent = c.title || 'New chat';
        var s = el('div', 'ci-sub'); s.textContent = relTime(c.updated || c.created) + ' · ' + c.messages.length + ' message' + (c.messages.length === 1 ? '' : 's');
        main.appendChild(t); main.appendChild(s);
        var del = button('✕', function (ev) { ev.stopPropagation(); deleteChat(c.id); }, 'icon-btn');
        del.setAttribute('aria-label', 'Delete chat');
        item.appendChild(main); item.appendChild(del);
        item.addEventListener('click', function () { openChat(c.id); });
        dom.chatList.appendChild(item);
      })(chats[i]);
    }
  }

  // ------------------------------------------------------------------ chat view
  function renderModelChip() {
    if (dom.modelChipText) dom.modelChipText.textContent = modelLabel(state.model);
  }

  function updateComposer() {
    if (!dom.sendBtn) return;
    dom.sendBtn.textContent = busy ? '\u25A0' : '\u2191';
    dom.sendBtn.classList.toggle('stop', busy);
    dom.sendBtn.setAttribute('aria-label', busy ? 'Stop' : 'Send');
    if (dom.agentChipText) dom.agentChipText.textContent = 'build';
  }

  function renderChat() {
    var chat = activeChat();
    if (!chat) { showView('chats'); renderChatList(); return; }
    dom.chatTitle.textContent = chat.title || 'New chat';
    dom.chatSub.textContent = 'build \u00b7 ' + modelLabel(state.model);
    renderModelChip();
    updateComposer();
    renderMessages(chat);
  }

  function renderMessages(chat) {
    messagesEl.innerHTML = '';
    if (!chat.messages.length) {
      messagesEl.appendChild(emptyChatEl());
      return;
    }
    for (var i = 0; i < chat.messages.length; i++) messagesEl.appendChild(messageEl(chat.messages[i], chat));
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function emptyChatEl() {
    var box = el('div', 'chat-empty');
    var badge = el('div', 'ce-badge'); badge.textContent = '>_';
    var title = el('div', 'ce-title'); title.textContent = 'What are we building?';
    var p = document.createElement('p');
    p.innerHTML = 'Everything runs on this phone &mdash; no laptop needed.<br>Chat, pictures, websites, videos: all created here and saved to your Downloads.';
    box.appendChild(badge); box.appendChild(title); box.appendChild(p);
    var ex = el('div', 'ce-ex');
    var ideas = [
      'Draw a neon fox in the rain',
      'Make a dice game website',
      'Make a 5 second looping video of a rotating glowing cube',
      'Give me a 3 day plan to learn guitar'
    ];
    ideas.forEach(function (txt) {
      ex.appendChild(button(txt, function () { dom.prompt.value = txt; sendMessage(txt); }, 'ce-ex-btn'));
    });
    box.appendChild(ex);
    return box;
  }

  // ------------------------------------------------------------------ attachments (v2.4+)
  // Picked/camera files live in app-private storage (native) or a runtime Blob (browser).
  // Text is extracted on the phone (PDF flate streams + CMaps, OOXML/ODF/EPUB zip via
  // Range reads, RTF, legacy OLE scan, plain text) so documents reach the model as text;
  // images become a downscaled JPEG vision input + a small thumbnail. Videos/audio ride
  // along in the message bubble (no frames/transcript are sent to the model).
  var ATTEST_KINDS = ['image', 'video', 'audio', 'pdf', 'doc', 'sheet', 'slides', 'text', 'archive', 'file'];
  var blobStore = new Map();     // browser ingest: att.id -> File/Blob (runtime only)
  var blobUrls = new Map();      // browser ingest: att.id -> object URL (runtime only)
  var prepareChain = Promise.resolve();
  var attachLocalSeq = 0;

  function attachKindLabel(kind) {
    return kind === 'image' ? 'photo' : kind === 'video' ? 'video' : kind === 'audio' ? 'audio'
      : kind === 'pdf' ? 'PDF' : kind === 'doc' ? 'document' : kind === 'sheet' ? 'spreadsheet'
      : kind === 'slides' ? 'slides' : kind === 'text' ? 'text' : kind === 'archive' ? 'archive' : 'file';
  }
  function attachExt(name) {
    var m = /\.([A-Za-z0-9]{1,6})$/.exec(String(name || ''));
    return m ? m[1].toLowerCase() : '';
  }
  function attachBadgeText(att) {
    if (!att) return 'FILE';
    var ext = attachExt(att.name);
    if (ext) return ext.slice(0, 4).toUpperCase();
    var k = att.kind || 'file';
    return ({ image: 'IMG', video: 'VID', audio: 'AUD', pdf: 'PDF', doc: 'DOC', sheet: 'XLS', slides: 'PPT', text: 'TXT', archive: 'ZIP' })[k] || 'FILE';
  }
  function attachKindFor(mime, name) {
    var m = String(mime || '').toLowerCase();
    var ext = attachExt(name);
    if (/^image\//.test(m) || /^(jpe?g|png|gif|webp|bmp|heic|heif|avif|ico|tiff?)$/.test(ext)) return 'image';
    if (/^video\//.test(m) || /^(mp4|m4v|mov|mkv|webm|avi|3gp|mpe?g)$/.test(ext)) return 'video';
    if (/^audio\//.test(m) || /^(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|mid|midi)$/.test(ext)) return 'audio';
    if (m === 'application/pdf' || ext === 'pdf') return 'pdf';
    if (/word|opendocument\.text|rtf/.test(m) || /^(doc|docx|docm|odt|rtf)$/.test(ext)) return 'doc';
    if (/excel|spreadsheet|opendocument\.spreadsheet/.test(m) || /^(xls|xlsx|xlsm|xlsb|ods|csv|tsv)$/.test(ext)) return 'sheet';
    if (/powerpoint|presentation|opendocument\.presentation/.test(m) || /^(ppt|pptx|pptm|odp)$/.test(ext)) return 'slides';
    if (/^(text\/|application\/(json|xml|javascript|x-yaml|yaml|sql|x-sh))/.test(m) ||
        /^(txt|text|md|markdown|json|jsonl|xml|yaml|yml|log|ini|cfg|conf|toml|html?|xhtml|css|scss|less|js|mjs|cjs|ts|tsx|jsx|py|java|c|h|cpp|hpp|cs|go|rs|rb|php|sh|bat|ps1|sql|srt|vtt|ics|eml|svg|tex)$/.test(ext)) return 'text';
    if (/zip|rar|7z|tar|gzip|bzip|xz|epub/.test(m) || /^(zip|rar|7z|tar|gz|tgz|bz2|xz|epub)$/.test(ext)) return 'archive';
    return 'file';
  }

  // Persisted shape kept in state (no blob URLs, no vision base64 - thumb + extracted text only).
  function normalizeAttachment(a) {
    if (!a || typeof a !== 'object') return null;
    var id = String(a.id || '').replace(/[^a-z0-9]/g, '').slice(0, 64);
    if (!id) return null;
    var name = safeName(a.name || 'file.bin');
    var mime = String(a.mime || guessMime(name) || 'application/octet-stream').slice(0, 120);
    var kind = String(a.kind || attachKindFor(mime, name));
    if (ATTEST_KINDS.indexOf(kind) < 0) kind = 'file';
    var size = Math.max(0, Number(a.size) || 0);
    var nativeFlag = !!a.native;
    var out = {
      id: id, name: name, mime: mime, size: size, kind: kind,
      source: String(a.source || (nativeFlag ? 'docs' : 'browser')).slice(0, 16),
      native: nativeFlag
    };
    if (typeof a.text === 'string' && a.text) out.text = a.text.length > ATTACH_TEXT_LIMIT + 64 ? a.text.slice(0, ATTACH_TEXT_LIMIT + 64) : a.text;
    if (a.truncated) out.truncated = true;
    if (typeof a.meta === 'string' && a.meta) out.meta = a.meta.slice(0, 200);
    if (typeof a.thumb === 'string' && /^data:image\//.test(a.thumb) && a.thumb.length <= 60000) out.thumb = a.thumb;
    if (typeof a.warn === 'string' && a.warn) out.warn = a.warn.slice(0, 120);
    return out;
  }

  function attachUrl(att) {
    if (!att || !att.id) return '';
    if (att.native) return ATTACH_URL_BASE + encodeURIComponent(att.id);
    if (blobUrls.has(att.id)) return blobUrls.get(att.id);
    var b = blobStore.get(att.id);
    if (b && typeof URL !== 'undefined' && URL.createObjectURL) {
      var u = URL.createObjectURL(b);
      blobUrls.set(att.id, u);
      return u;
    }
    return '';
  }
  function attReadUrl(att) {
    if (att && att.native) return ATTACH_URL_BASE + encodeURIComponent(att.id);
    return attachUrl(att);
  }

  // Range read: native -> HTTP Range on https://oci-attach.local/a/<id>; browser -> Blob.slice.
  async function attRange(att, start, end) {
    start = Math.max(0, Math.floor(start || 0));
    var size = Math.max(0, Number(att.size) || 0);
    end = Math.floor(end == null ? size : end);
    if (size) end = Math.min(size, end);
    if (end <= start) return new Uint8Array(0);
    if (!att.native) {
      var b = blobStore.get(att.id);
      if (!b) throw new Error('The picked file is no longer in memory - pick it again');
      var slice = b.slice ? b.slice(start, end) : b;
      return new Uint8Array(await slice.arrayBuffer());
    }
    var res = await fetchTimed(attReadUrl(att), { method: 'GET', headers: { Range: 'bytes=' + start + '-' + (end - 1) }, cache: 'no-store' }, null, 45000);
    if (res.status === 206) {
      var r1 = new Uint8Array(await res.arrayBuffer());
      return r1.length > (end - start) ? r1.subarray(0, end - start) : r1;
    }
    if (res.status === 200) {
      if (size > (end - start) + 4096 && size > 8 * 1024 * 1024) {
        try { if (res.body && res.body.cancel) res.body.cancel(); } catch (e) {}
        throw new Error('The attachment server ignored the Range request');
      }
      var all = new Uint8Array(await res.arrayBuffer());
      return all.subarray(start, Math.min(end, all.length));
    }
    throw new Error('Could not read attachment (HTTP ' + res.status + ')');
  }

  async function attWhole(att, limit) {
    var size = Math.max(0, Number(att.size) || 0);
    if (limit && size > limit) throw new Error('File too large to read on the phone (' + fmtBytes(size) + ')');
    if (!att.native) {
      var b = blobStore.get(att.id);
      if (!b) throw new Error('The picked file is no longer in memory - pick it again');
      return b;
    }
    var res = await fetchTimed(attReadUrl(att), { method: 'GET', cache: 'no-store' }, null, 120000);
    if (!res.ok) throw new Error('Could not read attachment (HTTP ' + res.status + ')');
    return await res.blob();
  }

  // ---- byte / text helpers
  function u16le(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32le(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }
  function bytesToLatin1(u8) {
    var out = [], CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) {
      out.push(String.fromCharCode.apply(null, u8.subarray(i, Math.min(u8.length, i + CH))));
    }
    return out.join('');
  }
  function decodeUtf16(u8, little) {
    var s = '';
    for (var i = 0; i + 1 < u8.length; i += 2) {
      var code = little ? (u8[i] | (u8[i + 1] << 8)) : ((u8[i] << 8) | u8[i + 1]);
      s += String.fromCharCode(code);
    }
    return s;
  }
  function decodeTextBytes(u8) {
    if (!u8 || !u8.length) return '';
    if (u8.length >= 2 && u8[0] === 0xFF && u8[1] === 0xFE) return decodeUtf16(u8.subarray(2, u8.length - ((u8.length - 2) % 2)), true);
    if (u8.length >= 2 && u8[0] === 0xFE && u8[1] === 0xFF) return decodeUtf16(u8.subarray(2, u8.length - ((u8.length - 2) % 2)), false);
    var off = (u8.length >= 3 && u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) ? 3 : 0;
    try { return new TextDecoder('utf-8').decode(u8.subarray(off)); }
    catch (e) {
      var s = '';
      for (var i = off; i < u8.length; i++) s += String.fromCharCode(u8[i]);
      return s;
    }
  }
  function looksBinaryText(s) {
    if (!s) return false;
    var n = Math.min(s.length, 4000), bad = 0;
    for (var i = 0; i < n; i++) {
      var c = s.charCodeAt(i);
      if (c === 0) return true;
      if (c < 9 || (c > 13 && c < 32)) bad++;
    }
    return bad > Math.max(8, n * 0.03);
  }
  function cleanPlainText(s) {
    return String(s == null ? '' : s).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim();
  }
  function cleanExtractedText(s) {
    s = String(s == null ? '' : s).replace(/\r\n?/g, '\n').replace(/\u0000/g, '');
    s = s.replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, ' ');
    s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ');
    return s.trim();
  }
  function capExtractedText(s, limit) {
    limit = limit || ATTACH_TEXT_LIMIT;
    s = String(s == null ? '' : s);
    if (s.length <= limit) return { text: s, truncated: false };
    return { text: s.slice(0, limit).replace(/\s+\S*$/, ''), truncated: true };
  }

  async function inflateBytes(u8, raw) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This phone build cannot unpack compressed files');
    var fmt = raw ? 'deflate-raw' : 'deflate';
    var stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt));
    var ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }

  function decodeXmlEntities(s) {
    return String(s || '')
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return ''; } })
      .replace(/&#(\d+);/g, function (_, d) { try { return String.fromCodePoint(Number(d)); } catch (e) { return ''; } })
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }
  function docxXmlText(xml) {
    var re = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>|<w:cr\b[^>]*\/>|<\/w:p>|<\/w:tc>|<\/w:tr>/g;
    var out = '', m;
    while ((m = re.exec(String(xml || '')))) {
      var tok = m[0];
      if (m[1] != null) out += decodeXmlEntities(m[1]);
      else if (tok.indexOf('<w:tab') === 0) out += '\t';
      else if (tok === '</w:p>') out += '\n';
      else if (tok === '</w:tc>') out += '\t';
      else if (tok === '</w:tr>') out += '\n';
      else out += '\n';
    }
    return out;
  }
  function odfXmlText(xml) {
    var s = String(xml || '');
    s = s.replace(/<text:tab\b[^>]*\/>/g, '\t').replace(/<text:s\b[^>]*\/>/g, ' ');
    s = s.replace(/<\/text:p>/g, '\n').replace(/<\/text:h>/g, '\n');
    s = s.replace(/<\/table:table-cell>/g, '\t').replace(/<\/table:table-row>/g, '\n');
    s = s.replace(/<[^>]*>/g, '');
    return decodeXmlEntities(s);
  }
  function htmlToPlainText(html) {
    var s = String(html || '');
    s = s.replace(/<(script|style|head|nav)\b[\s\S]*?<\/\1>/gi, ' ');
    s = s.replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/tr|\/section|\/article)\b[^>]*>/gi, '\n');
    s = s.replace(/<[^>]+>/g, ' ');
    return decodeXmlEntities(s);
  }

  // ---- RTF tokenizer
  function rtfToText(src) {
    var s = String(src || '');
    var out = [], stack = [], skip = false, ucSkip = 1, pendingSkip = 0, i = 0, n = s.length;
    var ignorable = { fonttbl: 1, colortbl: 1, stylesheet: 1, info: 1, pict: 1, header: 1, footer: 1, listtable: 1, listoverridetable: 1, rsidtbl: 1, generator: 1, xmlnstbl: 1, themedata: 1, datastore: 1, theglossary: 1, object: 1, filetbl: 1, revtbl: 1, pn: 1, fldinst: 1, headerl: 1, headerr: 1, headerf: 1, footerl: 1, footerr: 1, footerf: 1 };
    while (i < n && out.length < ATTACH_TEXT_LIMIT + 2000) {
      var c = s.charAt(i);
      if (c === '{') {
        stack.push(skip);
        i++;
        if (s.charAt(i) === '\\' && s.charAt(i + 1) === '*') { skip = true; i += 2; }
        continue;
      }
      if (c === '}') { if (stack.length) skip = stack.pop(); i++; continue; }
      if (c === '\\') {
        var nx = s.charAt(i + 1);
        if (nx === '\'') {
          var hx = s.substr(i + 2, 2); i += 4;
          if (!skip) { if (pendingSkip > 0) pendingSkip--; else { var code = parseInt(hx, 16); if (isFinite(code)) out.push(String.fromCharCode(code)); } }
          continue;
        }
        if (nx === '\\' || nx === '{' || nx === '}') { if (!skip) { if (pendingSkip > 0) pendingSkip--; else out.push(nx); } i += 2; continue; }
        if (nx === '~') { if (!skip) out.push(' '); i += 2; continue; }
        if (nx === '-' || nx === '_') { if (!skip) out.push(nx === '_' ? '-' : ' '); i += 2; continue; }
        if (nx === '\r' || nx === '\n') { if (!skip) out.push('\n'); i += 2; continue; }
        var m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(s.slice(i, i + 40));
        if (m) {
          i += m[0].length;
          var word = m[1], arg = m[2] != null ? parseInt(m[2], 10) : null;
          if (word === 'uc' && arg != null) { ucSkip = Math.max(0, arg); continue; }
          if (word === 'u' && arg != null) {
            if (!skip) { if (pendingSkip > 0) pendingSkip--; else { out.push(String.fromCharCode(arg < 0 ? arg + 65536 : arg)); pendingSkip = ucSkip; } }
            continue;
          }
          if (ignorable[word]) { skip = true; continue; }
          if (word === 'par' || word === 'line') { if (!skip) out.push('\n'); }
          else if (word === 'tab' || word === 'cell' || word === 'row') { if (!skip) out.push('\t'); }
          else if (word === 'emdash') { if (!skip) out.push('\u2014'); }
          else if (word === 'endash') { if (!skip) out.push('\u2013'); }
          else if (word === 'lquote') { if (!skip) out.push('\u2018'); }
          else if (word === 'rquote') { if (!skip) out.push('\u2019'); }
          else if (word === 'ldblquote') { if (!skip) out.push('\u201c'); }
          else if (word === 'rdblquote') { if (!skip) out.push('\u201d'); }
          continue;
        }
        i += 2; continue;
      }
      if (c === '\r' || c === '\n') { i++; continue; }
      if (!skip) {
        if (pendingSkip > 0) pendingSkip--;
        else out.push(c);
      }
      i++;
    }
    return out.join('');
  }

  // ---- legacy OLE (.doc/.xls/.ppt) crude text scan: UTF-16LE printable runs, then ASCII runs
  function isOleTextCode(code) {
    if (code === 9 || code === 10 || code === 13) return true;
    if (code >= 32 && code < 127) return true;
    if (code >= 0xA0 && code < 0x250) return true;
    if (code >= 0x2000 && code <= 0x206F) return true;
    if (code === 0x20AC || code === 0x2122) return true;
    return false;
  }
  function oleScanText(u8) {
    var out = [], cur = [];
    var n = u8.length;
    for (var i = 0; i + 1 < n; i += 2) {
      var code = u8[i] | (u8[i + 1] << 8);
      var ok = (u8[i + 1] === 0) ? isOleTextCode(u8[i]) : isOleTextCode(code);
      if (ok) cur.push(String.fromCharCode(code));
      else {
        if (cur.length >= 6) out.push(cur.join('').replace(/\s+/g, ' ').trim());
        cur = [];
        if (out.length > 4000) break;
      }
    }
    if (cur.length >= 6) out.push(cur.join('').replace(/\s+/g, ' ').trim());
    return out.filter(function (s, idx, arr) { return s && s !== arr[idx - 1]; }).join('\n');
  }
  function asciiRunsText(u8) {
    var out = [], cur = [];
    var n = Math.min(u8.length, 6 * 1024 * 1024);
    for (var i = 0; i < n; i++) {
      var c = u8[i];
      if (c === 9 || c === 10 || c === 13 || (c >= 32 && c < 127)) cur.push(String.fromCharCode(c));
      else {
        if (cur.length >= 12) { var s = cur.join('').replace(/\s+/g, ' ').trim(); if (s.length >= 12 && /[a-zA-Z]{3}/.test(s)) out.push(s); }
        cur = [];
        if (out.length > 3000) break;
      }
    }
    if (cur.length >= 12) { var s2 = cur.join('').replace(/\s+/g, ' ').trim(); if (s2.length >= 12) out.push(s2); }
    return out.filter(function (s, idx, arr) { return s && s !== arr[idx - 1]; }).join('\n');
  }

  // ---- ZIP (central directory via Range reads, deflate-raw via DecompressionStream)
  async function readZipCentral(att) {
    var size = Number(att.size) || 0;
    if (size < 22) throw new Error('not a valid ZIP container');
    var tailLen = Math.min(size, 22 + 65535);
    var tail = await attRange(att, size - tailLen, size);
    var eocd = -1;
    for (var i = tail.length - 22; i >= 0; i--) {
      if (tail[i] === 0x50 && tail[i + 1] === 0x4b && tail[i + 2] === 0x05 && tail[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('not a valid ZIP container (no directory)');
    var count = u16le(tail, eocd + 10);
    var cdSize = u32le(tail, eocd + 12);
    var cdOff = u32le(tail, eocd + 16);
    if (cdOff === 0xFFFFFFFF || count === 0xFFFF) throw new Error('ZIP64 container is not supported on the phone');
    if (!count || !cdSize || cdOff + cdSize > size) throw new Error('ZIP directory looks damaged');
    if (cdSize > 8 * 1024 * 1024) throw new Error('ZIP directory is too large');
    var cd = await attRange(att, cdOff, cdOff + cdSize);
    var entries = [], p = 0;
    for (var e = 0; e < count && p + 46 <= cd.length; e++) {
      if (!(cd[p] === 0x50 && cd[p + 1] === 0x4b && cd[p + 2] === 0x01 && cd[p + 3] === 0x02)) break;
      var method = u16le(cd, p + 10);
      var compSize = u32le(cd, p + 20);
      var uncompSize = u32le(cd, p + 24);
      var nameLen = u16le(cd, p + 28);
      var extraLen = u16le(cd, p + 30);
      var commLen = u16le(cd, p + 32);
      var localOff = u32le(cd, p + 42);
      if (p + 46 + nameLen > cd.length) break;
      entries.push({ name: decodeTextBytes(cd.subarray(p + 46, p + 46 + nameLen)), method: method, compSize: compSize, uncompSize: uncompSize, localOffset: localOff });
      p += 46 + nameLen + extraLen + commLen;
    }
    if (!entries.length) throw new Error('ZIP directory is empty');
    return entries;
  }
  async function readZipEntry(att, entry, maxBytes) {
    var cap = maxBytes || 24 * 1024 * 1024;
    if (entry.uncompSize > cap) throw new Error('entry too large inside the file');
    if (entry.localOffset + 30 > (Number(att.size) || 0)) throw new Error('bad ZIP entry offset');
    var head = await attRange(att, entry.localOffset, entry.localOffset + 30);
    if (head.length < 30 || !(head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04)) throw new Error('bad ZIP entry header');
    var nameLen = u16le(head, 26), extraLen = u16le(head, 28);
    var dataStart = entry.localOffset + 30 + nameLen + extraLen;
    var raw = await attRange(att, dataStart, dataStart + entry.compSize);
    if (entry.method === 0) return raw;
    if (entry.method === 8) {
      var out;
      try { out = await inflateBytes(raw, true); }
      catch (e) { throw new Error('could not unpack ' + entry.name + ': ' + shortErr(e)); }
      if (out.length > cap) throw new Error('entry expands too large: ' + entry.name);
      return out;
    }
    throw new Error('unsupported ZIP compression in ' + entry.name);
  }
  function zipFind(entries, re) {
    for (var i = 0; i < entries.length; i++) if (re.test(entries[i].name)) return entries[i];
    return null;
  }

  // ---- XLSX (shared strings + sheet rows -> TSV)
  function colIndex(letters) {
    var n = 0;
    for (var i = 0; i < letters.length; i++) n = n * 26 + (letters.charCodeAt(i) - 64);
    return n - 1;
  }
  async function xlsxExtract(att, entries) {
    var shared = [];
    var ssEntry = zipFind(entries, /^xl\/sharedStrings\.xml$/i);
    if (ssEntry) {
      var ssXml = decodeTextBytes(await readZipEntry(att, ssEntry, 16 * 1024 * 1024));
      var siRe = /<si\b[^>]*>([\s\S]*?)<\/si>/g, mm;
      while ((mm = siRe.exec(ssXml))) {
        var t = '', tm, tre = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        while ((tm = tre.exec(mm[1]))) t += decodeXmlEntities(tm[1]);
        shared.push(t);
      }
    }
    var sheets = [];
    var wbEntry = zipFind(entries, /^xl\/workbook\.xml$/i);
    if (wbEntry) {
      var wbXml = decodeTextBytes(await readZipEntry(att, wbEntry, 4 * 1024 * 1024));
      var relMap = {};
      var relsEntry = zipFind(entries, /^xl\/_rels\/workbook\.xml\.rels$/i);
      if (relsEntry) {
        var relsXml = decodeTextBytes(await readZipEntry(att, relsEntry, 2 * 1024 * 1024));
        var rr = /<Relationship\b[^>]*>/g, rm;
        while ((rm = rr.exec(relsXml))) {
          var idm = /\bId="([^"]+)"/.exec(rm[0]), tgt = /\bTarget="([^"]+)"/.exec(rm[0]);
          if (idm && tgt) {
            var tp = tgt[1].replace(/^\/+/, '');
            if (tp.indexOf('xl/') !== 0) tp = 'xl/' + tp.replace(/^\.\.\//, '');
            relMap[idm[1]] = tp.replace(/\/\.\//g, '/');
          }
        }
      }
      var sr = /<sheet\b[^>]*>/g, sm;
      while ((sm = sr.exec(wbXml))) {
        var nm = /\bname="([^"]*)"/.exec(sm[0]);
        var rid = /\br:id="([^"]+)"/.exec(sm[0]);
        sheets.push({ name: nm ? decodeXmlEntities(nm[1]) : ('Sheet ' + (sheets.length + 1)), path: rid && relMap[rid[1]] ? relMap[rid[1]] : '' });
      }
    }
    var sheetEntries = entries.filter(function (en) { return /^xl\/worksheets\/sheet[^/]*\.xml$/i.test(en.name); })
      .sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    if (!sheets.length) sheets = sheetEntries.map(function (en, i) { return { name: 'Sheet ' + (i + 1), path: en.name }; });
    else for (var si = 0; si < sheets.length; si++) if (!sheets[si].path) sheets[si].path = sheetEntries[si] ? sheetEntries[si].name : '';
    var out = [];
    for (var s = 0; s < sheets.length && out.join('\n').length < ATTACH_TEXT_LIMIT; s++) {
      var ent = null;
      for (var e = 0; e < entries.length; e++) if (entries[e].name === sheets[s].path) { ent = entries[e]; break; }
      if (!ent) continue;
      var xml = decodeTextBytes(await readZipEntry(att, ent, 16 * 1024 * 1024));
      var rows = [], rowRe = /<row\b[^>]*>([\s\S]*?)<\/row>/g, rmm;
      while ((rmm = rowRe.exec(xml)) && rows.length < 500) {
        var cells = [], cellRe = /<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g, cm;
        while ((cm = cellRe.exec(rmm[1]))) {
          var attrs = cm[1] || cm[3] || '', body = cm[2] || '';
          var refM = /\br="([A-Z]+)\d+"/.exec(attrs);
          var col = refM ? colIndex(refM[1]) : cells.length;
          if (col > 400) col = 400;
          while (cells.length < col) cells.push('');
          var tm2 = /\bt="([^"]+)"/.exec(attrs);
          var typ = tm2 ? tm2[1] : '';
          var val = '', vm = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
          if (typ === 's' && vm) val = shared[parseInt(vm[1], 10)] || '';
          else if (typ === 'inlineStr') {
            var ir = /<t\b[^>]*>([\s\S]*?)<\/t>/g, im;
            while ((im = ir.exec(body))) val += decodeXmlEntities(im[1]);
          } else if (typ === 'b' && vm) val = vm[1] === '1' ? 'TRUE' : 'FALSE';
          else if (vm) val = decodeXmlEntities(vm[1]);
          cells.push(String(val).replace(/\s+/g, ' ').trim());
        }
        while (cells.length && cells[cells.length - 1] === '') cells.pop();
        if (cells.join('').trim()) rows.push(cells.join('\t'));
        if (rows.join('\n').length > ATTACH_TEXT_LIMIT + 2000) break;
      }
      out.push('=== ' + sheets[s].name + ' ===\n' + rows.join('\n'));
    }
    return out.join('\n\n');
  }

  async function pptxExtract(att, entries) {
    var slides = entries.filter(function (en) { return /^ppt\/slides\/slide\d+\.xml$/i.test(en.name); })
      .sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    var out = [];
    for (var i = 0; i < slides.length && out.join('\n').length < ATTACH_TEXT_LIMIT; i++) {
      var xml = decodeTextBytes(await readZipEntry(att, slides[i], 8 * 1024 * 1024));
      var text = '', m, re = /<a:t\b[^>]*>([\s\S]*?)<\/a:t>|<\/a:p>/g;
      while ((m = re.exec(xml))) {
        if (m[1] != null) text += decodeXmlEntities(m[1]);
        else text += '\n';
      }
      out.push('--- Slide ' + (i + 1) + ' ---\n' + text.trim());
    }
    return out.join('\n\n');
  }

  async function epubExtract(att, entries) {
    var docs = entries.filter(function (en) { return /\.(x?html?|htm)$/i.test(en.name); })
      .sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { numeric: true }); });
    if (!docs.length) throw new Error('no readable chapters inside this EPUB');
    var out = [];
    for (var i = 0; i < docs.length && i < ATTACH_EPUB_ENTRY_LIMIT && out.join('\n').length < ATTACH_TEXT_LIMIT; i++) {
      var html = decodeTextBytes(await readZipEntry(att, docs[i], 8 * 1024 * 1024));
      var txt = cleanExtractedText(htmlToPlainText(html));
      if (txt) out.push(txt);
    }
    return out.join('\n\n');
  }

  // ---- PDF: scan stream objects, inflate FlateDecode streams, build ToUnicode CMap, read text ops
  function hexToUnicode(hex) {
    hex = String(hex || '').replace(/[^0-9A-Fa-f]/g, '');
    if (hex.length === 2) hex = '00' + hex;
    if (hex.length % 4) hex = hex.slice(0, hex.length - (hex.length % 4));
    var s = '';
    for (var i = 0; i + 4 <= hex.length; i += 4) {
      var code = parseInt(hex.substr(i, 4), 16);
      if (isFinite(code) && code > 0) s += String.fromCharCode(code);
    }
    return s;
  }
  function parsePdfCMap(text) {
    var map = {}, m;
    var reChar = /beginbfchar([\s\S]*?)endbfchar/g;
    while ((m = reChar.exec(text))) {
      var re = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g, p;
      while ((p = re.exec(m[1]))) map[parseInt(p[1], 16)] = hexToUnicode(p[2]);
    }
    var reRange = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = reRange.exec(text))) {
      var re2 = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([\s\S]*?)\])/g, p2;
      while ((p2 = re2.exec(m[1]))) {
        var lo = parseInt(p2[1], 16), hi = parseInt(p2[2], 16);
        if (!isFinite(lo) || !isFinite(hi) || hi < lo || hi - lo > 4096) continue;
        if (p2[3]) {
          var baseHex = p2[3], base = parseInt(baseHex, 16);
          var width = Math.max(4, baseHex.length);
          for (var c = lo; c <= hi; c++) {
            var hv = (base + (c - lo)).toString(16);
            while (hv.length < width) hv = '0' + hv;
            map[c] = hexToUnicode(hv);
          }
        } else if (p2[4]) {
          var arr = p2[4].match(/<[0-9A-Fa-f]+>/g) || [];
          for (var k = 0; k < arr.length && lo + k <= hi; k++) map[lo + k] = hexToUnicode(arr[k].slice(1, -1));
        }
      }
    }
    return map;
  }
  function pdfLiteralString(s, i) {
    var depth = 1, out = [], n = s.length;
    i++;
    while (i < n && depth > 0) {
      var c = s.charAt(i);
      if (c === '\\') {
        var nx = s.charAt(i + 1);
        if (nx === 'n') { out.push('\n'); i += 2; }
        else if (nx === 'r') { out.push('\r'); i += 2; }
        else if (nx === 't') { out.push('\t'); i += 2; }
        else if (nx === 'b') { out.push('\b'); i += 2; }
        else if (nx === 'f') { out.push('\f'); i += 2; }
        else if (nx === '\r') { i += (s.charAt(i + 2) === '\n') ? 3 : 2; }
        else if (nx === '\n') { i += 2; }
        else if (nx >= '0' && nx <= '7') {
          var oct = nx, j = i + 2;
          while (oct.length < 3 && j < n && s.charAt(j) >= '0' && s.charAt(j) <= '7') { oct += s.charAt(j); j++; }
          out.push(String.fromCharCode(parseInt(oct, 8) & 0xFF));
          i = j;
        } else { out.push(nx); i += 2; }
      } else if (c === '(') { depth++; out.push(c); i++; }
      else if (c === ')') { depth--; if (depth > 0) out.push(c); i++; }
      else { out.push(c); i++; }
    }
    return { str: out.join(''), next: i };
  }
  function pdfDecodeBytes(bin, cmap, hasMap) {
    if (!bin) return '';
    if (hasMap) {
      var out = '', matched = 0;
      for (var i = 0; i + 1 < bin.length; i += 2) {
        var code = (bin.charCodeAt(i) << 8) | bin.charCodeAt(i + 1);
        if (cmap[code] != null) { out += cmap[code]; matched++; }
        else {
          var lo = bin.charCodeAt(i), hi = bin.charCodeAt(i + 1);
          if (lo >= 32 && lo < 127) out += String.fromCharCode(lo);
          if (hi >= 32 && hi < 127) out += String.fromCharCode(hi);
        }
      }
      if (bin.length % 2) { var last = bin.charCodeAt(bin.length - 1); if (last >= 32 && last < 127) out += String.fromCharCode(last); }
      if (matched > 0) return out;
    }
    var s = '';
    for (var k = 0; k < bin.length; k++) {
      var b = bin.charCodeAt(k);
      if (b === 9 || b === 10 || b === 13 || (b >= 32 && b !== 127)) s += String.fromCharCode(b >= 0x80 && b < 0xA0 ? 32 : b);
    }
    return s;
  }
  function pdfContentText(s, cmap, hasMap) {
    var out = [], i = 0, n = s.length;
    while (i < n) {
      var c = s.charAt(i);
      if (c === '(') {
        var lit = pdfLiteralString(s, i);
        out.push(pdfDecodeBytes(lit.str, cmap, hasMap));
        i = lit.next;
        continue;
      }
      if (c === '<' && s.charAt(i + 1) !== '<') {
        var end = s.indexOf('>', i + 1);
        if (end < 0) break;
        var hex = s.slice(i + 1, end).replace(/[^0-9A-Fa-f]/g, '');
        if (hex.length % 2) hex += '0';
        var bin = '';
        for (var k = 0; k + 2 <= hex.length; k += 2) bin += String.fromCharCode(parseInt(hex.substr(k, 2), 16));
        out.push(pdfDecodeBytes(bin, cmap, hasMap));
        i = end + 1;
        continue;
      }
      if (c === 'T' && (s.charAt(i + 1) === 'd' || s.charAt(i + 1) === 'D')) { out.push('\n'); i += 2; continue; }
      if (c === 'T' && s.charAt(i + 1) === '*') { out.push('\n'); i += 2; continue; }
      if (c === 'E' && s.charAt(i + 1) === 'T') { out.push('\n'); i += 3; continue; }
      i++;
    }
    return out.join('');
  }
  async function pdfExtract(att) {
    var capBytes = Math.min(Number(att.size) || 0, ATTACH_PDF_FETCH_LIMIT);
    var u8 = await attRange(att, 0, capBytes);
    var latin = bytesToLatin1(u8);
    if (latin.slice(0, 1024).indexOf('%PDF') < 0) throw new Error('not a PDF (missing %PDF header)');
    var cmaps = [], contents = [];
    var pos = 0, streamCount = 0, skipped = 0;
    while (streamCount < 500 && skipped < 4000) {
      var si = latin.indexOf('stream', pos);
      if (si < 0) break;
      var after = si + 6;
      if (latin.charAt(after) === '\r') after++;
      if (latin.charAt(after) === '\n') after++;
      var ei = latin.indexOf('endstream', after);
      if (ei < 0) break;
      var objAt = latin.lastIndexOf(' obj', si);
      var dict = latin.slice(objAt >= 0 && si - objAt < 4096 ? objAt : Math.max(0, si - 2048), si);
      pos = ei + 9;
      var dataEnd = ei;
      if (latin.charAt(dataEnd - 1) === '\n') dataEnd--;
      if (latin.charAt(dataEnd - 1) === '\r') dataEnd--;
      if (dataEnd <= after) continue;
      if (/\/Subtype\s*\/Image\b/.test(dict) || /\/DCTDecode\b|\/JPXDecode\b|\/JBIG2Decode\b|\/CCITTFaxDecode\b/.test(dict)) { skipped++; continue; }
      if (/\/Type\s*\/(XRef|ObjStm|Metadata)\b/.test(dict)) { skipped++; continue; }
      var raw = u8.subarray(after, Math.min(dataEnd, u8.length));
      var body = null;
      if (/\/FlateDecode\b/.test(dict)) {
        streamCount++;
        try { body = bytesToLatin1(await inflateBytes(raw, false)); } catch (e) { continue; }
      } else if (/\/Filter\b/.test(dict)) { skipped++; continue; }
      else { body = bytesToLatin1(raw); streamCount++; }
      if (!body) continue;
      if (/beginbfchar|beginbfrange/.test(body)) cmaps.push(parsePdfCMap(body));
      else if (/\bBT\b/.test(body) && /\b(Tj|TJ)\b/.test(body)) contents.push(body);
      if (contents.length >= 400) break;
    }
    var cmap = {}, cmapKeys = 0;
    for (var ci = 0; ci < cmaps.length; ci++) {
      var cm = cmaps[ci];
      for (var k in cm) if (Object.prototype.hasOwnProperty.call(cm, k)) { if (cmap[k] == null) cmapKeys++; cmap[k] = cm[k]; }
    }
    var texts = [];
    for (var cj = 0; cj < contents.length; cj++) {
      var pt = pdfContentText(contents[cj], cmap, cmapKeys > 0);
      if (pt && pt.trim()) texts.push(pt);
    }
    return { text: cleanExtractedText(texts.join('\n')), truncated: (Number(att.size) || 0) > capBytes, pages: contents.length };
  }

  // ---- extractor wrappers: each resolves { text?, truncated?, meta, warn?, thumb?, vision? }
  async function fetchAttPrefixText(att, maxBytes) {
    var size = Number(att.size) || 0;
    var n = Math.min(size, maxBytes || ATTACH_TEXT_FETCH_LIMIT);
    var u8 = await attRange(att, 0, n);
    return { text: decodeTextBytes(u8), cut: size > n };
  }
  async function oleExtract(att, label) {
    var cap = Math.min(Number(att.size) || 0, ATTACH_OLE_FETCH_LIMIT);
    var u8 = await attRange(att, 0, cap);
    var text = cleanExtractedText(oleScanText(u8));
    if (text.length < 40) {
      var a = cleanExtractedText(asciiRunsText(u8));
      if (a.length > text.length) text = a;
    }
    return { text: text, truncated: (Number(att.size) || 0) > cap, meta: label + ' (binary text scan) · ' + text.length + ' chars' };
  }
  async function extractPdfAttachment(att) {
    var r = await pdfExtract(att);
    if (!r.text) return { text: '', meta: 'PDF · ' + (r.pages ? r.pages + ' pages, ' : '') + 'no selectable text (scanned image?)' };
    return { text: r.text, truncated: r.truncated, meta: 'PDF · ' + (r.pages ? r.pages + ' pages · ' : '') + r.text.length + ' chars' };
  }
  async function extractDocAttachment(att) {
    var ext = attachExt(att.name), mime = String(att.mime || '').toLowerCase();
    if (ext === 'docx' || ext === 'docm' || /wordprocessingml/.test(mime)) {
      var entries = await readZipCentral(att);
      var main = zipFind(entries, /^word\/document\.xml$/i);
      if (!main) throw new Error('no document body inside this DOCX');
      var xml = decodeTextBytes(await readZipEntry(att, main, 32 * 1024 * 1024));
      var txt = cleanExtractedText(docxXmlText(xml));
      return { text: txt, truncated: false, meta: 'Word document · ' + txt.length + ' chars' };
    }
    if (ext === 'odt' || /opendocument\.text/.test(mime)) {
      var eo = await readZipCentral(att);
      var c = zipFind(eo, /^content\.xml$/i);
      if (!c) throw new Error('no content.xml inside this ODT');
      var oc = decodeTextBytes(await readZipEntry(att, c, 24 * 1024 * 1024));
      var ot = cleanExtractedText(odfXmlText(oc));
      return { text: ot, truncated: false, meta: 'OpenDocument text · ' + ot.length + ' chars' };
    }
    if (ext === 'rtf' || /\brtf\b/.test(mime)) {
      var pr = await fetchAttPrefixText(att, ATTACH_TEXT_FETCH_LIMIT);
      var rtxt = cleanExtractedText(rtfToText(pr.text));
      return { text: rtxt, truncated: pr.cut, meta: 'RTF document · ' + rtxt.length + ' chars' };
    }
    return await oleExtract(att, 'legacy Word .' + (ext || 'doc'));
  }
  async function extractSheetAttachment(att) {
    var ext = attachExt(att.name), mime = String(att.mime || '').toLowerCase();
    if (ext === 'xlsx' || ext === 'xlsm' || /spreadsheetml/.test(mime)) {
      var entries = await readZipCentral(att);
      var tx = cleanExtractedText(await xlsxExtract(att, entries));
      return { text: tx, truncated: false, meta: 'Excel workbook · ' + tx.length + ' chars' };
    }
    if (ext === 'ods' || /opendocument\.spreadsheet/.test(mime)) {
      var eo = await readZipCentral(att);
      var c = zipFind(eo, /^content\.xml$/i);
      if (!c) throw new Error('no content.xml inside this ODS');
      var oc = decodeTextBytes(await readZipEntry(att, c, 24 * 1024 * 1024));
      var ot = cleanExtractedText(odfXmlText(oc));
      return { text: ot, truncated: false, meta: 'OpenDocument spreadsheet · ' + ot.length + ' chars' };
    }
    if (ext === 'xls' || ext === 'xlsb' || /ms-excel/.test(mime)) return await oleExtract(att, 'legacy Excel .' + (ext || 'xls'));
    var p = await fetchAttPrefixText(att, ATTACH_TEXT_FETCH_LIMIT);
    if (looksBinaryText(p.text.slice(0, 4000))) throw new Error('spreadsheet content is binary and could not be read');
    var txt = cleanPlainText(p.text);
    return { text: txt, truncated: p.cut, meta: (ext ? ext.toUpperCase() : 'table') + ' · ' + txt.length + ' chars' };
  }
  async function extractSlidesAttachment(att) {
    var ext = attachExt(att.name), mime = String(att.mime || '').toLowerCase();
    if (ext === 'pptx' || ext === 'pptm' || /presentationml/.test(mime)) {
      var entries = await readZipCentral(att);
      var tx = cleanExtractedText(await pptxExtract(att, entries));
      return { text: tx, truncated: false, meta: 'PowerPoint deck · ' + tx.length + ' chars' };
    }
    if (ext === 'odp' || /opendocument\.presentation/.test(mime)) {
      var eo = await readZipCentral(att);
      var c = zipFind(eo, /^content\.xml$/i);
      if (!c) throw new Error('no content.xml inside this ODP');
      var oc = decodeTextBytes(await readZipEntry(att, c, 24 * 1024 * 1024));
      var ot = cleanExtractedText(odfXmlText(oc));
      return { text: ot, truncated: false, meta: 'OpenDocument presentation · ' + ot.length + ' chars' };
    }
    return await oleExtract(att, 'legacy PowerPoint .' + (ext || 'ppt'));
  }
  async function extractTextAttachment(att) {
    var p = await fetchAttPrefixText(att, ATTACH_TEXT_FETCH_LIMIT);
    if (looksBinaryText(p.text.slice(0, 4000))) throw new Error('file content is not readable text');
    var t = cleanPlainText(p.text);
    return { text: t, truncated: p.cut, meta: (attachExt(att.name) || 'text').toUpperCase() + ' · ' + t.length + ' chars' };
  }
  async function extractArchiveAttachment(att) {
    var ext = attachExt(att.name);
    if (ext === 'epub') {
      var entries = await readZipCentral(att);
      var tx = cleanExtractedText(await epubExtract(att, entries));
      return { text: tx, truncated: false, meta: 'EPUB book · ' + tx.length + ' chars' };
    }
    return { text: '', meta: 'archive · attached, contents not unpacked' };
  }

  // ---- image: resize on-device to a JPEG vision input + small stored thumb
  function loadImageFromUrl(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; reject(new Error('image load timed out')); } }, 20000);
      img.onload = function () { if (done) return; done = true; clearTimeout(timer); resolve(img); };
      img.onerror = function () { if (done) return; done = true; clearTimeout(timer); reject(new Error('image format not readable here')); };
      img.src = src;
    });
  }
  function drawScaledJpeg(img, maxEdge, q) {
    try {
      var w = img.naturalWidth || img.width || 0, h = img.naturalHeight || img.height || 0;
      if (!w || !h) return '';
      var sc = Math.min(1, maxEdge / Math.max(w, h));
      var cw = Math.max(1, Math.round(w * sc)), ch = Math.max(1, Math.round(h * sc));
      var cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      var ctx = cv.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cw, ch);
      ctx.drawImage(img, 0, 0, cw, ch);
      return cv.toDataURL('image/jpeg', q);
    } catch (e) { return ''; }
  }
  async function extractImageAttachment(att) {
    var size = Number(att.size) || 0;
    if (typeof document === 'undefined' || typeof Image === 'undefined') return { meta: 'photo · ' + fmtBytes(size), thumb: '', vision: null };
    if (size > ATTACH_IMAGE_FETCH_LIMIT) return { meta: 'photo · ' + fmtBytes(size) + ' · too large for AI vision, shown as filed', thumb: '', vision: null };
    var res = { meta: 'photo', thumb: '', vision: null };
    var blob;
    try { blob = await attWhole(att, ATTACH_IMAGE_FETCH_LIMIT); }
    catch (e) { res.warn = shortErr(e); res.meta = 'photo · preview unavailable'; return res; }
    var url = (typeof URL !== 'undefined' && URL.createObjectURL) ? URL.createObjectURL(blob) : '';
    try {
      var img = await loadImageFromUrl(url);
      res.meta = 'photo ' + img.naturalWidth + '\u00d7' + img.naturalHeight;
      var thumbsrc = drawScaledJpeg(img, ATTACH_THUMB_MAX_EDGE, 0.58);
      if (thumbsrc) res.thumb = thumbsrc;
      var vis = drawScaledJpeg(img, ATTACH_VISION_MAX_EDGE, ATTACH_VISION_JPEG_Q);
      if (vis) res.vision = { url: vis, mime: 'image/jpeg' };
    } catch (e) {
      res.warn = 'preview unavailable';
      res.meta = 'photo · ' + fmtBytes(size);
    } finally {
      if (url) { try { URL.revokeObjectURL(url); } catch (e2) {} }
    }
    return res;
  }

  // ---- video / audio: metadata probe only (no frames/transcript sent to the model)
  function probeMedia(url, which) {
    return new Promise(function (resolve) {
      var done = false;
      var elm = document.createElement(which === 'video' ? 'video' : 'audio');
      var timer = setTimeout(function () { finish(null); }, 3500);
      function finish(info) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { elm.removeAttribute('src'); } catch (e) {}
        resolve(info);
      }
      elm.preload = 'metadata';
      elm.onloadedmetadata = function () {
        finish({ duration: isFinite(elm.duration) ? elm.duration : 0, w: elm.videoWidth || 0, h: elm.videoHeight || 0 });
      };
      elm.onerror = function () { finish(null); };
      elm.src = url;
    });
  }
  async function extractMediaAttachment(att, which) {
    var res = { meta: which + (att.mime ? ' · ' + att.mime : '') };
    if (typeof document === 'undefined') return res;
    try {
      var url = attachUrl(att);
      if (!url) return res;
      var info = await probeMedia(url, which);
      if (info) res.meta = which + (info.duration ? ' · ' + fmtClock(info.duration * 1000) : '') + (info.w ? ' · ' + info.w + '\u00d7' + info.h : '');
    } catch (e) {}
    return res;
  }

  async function prepareAttachment(entry) {
    entry.state = 'reading';
    entry.progress = 0.15;
    if (!entry.meta || entry.meta === 'Reading…') entry.meta = 'Reading…';
    renderTray();
    var out = null;
    try {
      if (entry.kind === 'image') out = await extractImageAttachment(entry);
      else if (entry.kind === 'pdf') out = await extractPdfAttachment(entry);
      else if (entry.kind === 'doc') out = await extractDocAttachment(entry);
      else if (entry.kind === 'sheet') out = await extractSheetAttachment(entry);
      else if (entry.kind === 'slides') out = await extractSlidesAttachment(entry);
      else if (entry.kind === 'text') out = await extractTextAttachment(entry);
      else if (entry.kind === 'archive') out = await extractArchiveAttachment(entry);
      else if (entry.kind === 'video' || entry.kind === 'audio') out = await extractMediaAttachment(entry, entry.kind);
      else out = { meta: 'file · attached' };
    } catch (e) {
      out = { meta: attachKindLabel(entry.kind) + ' · text not extracted', warn: shortErr(e) };
    }
    out = out || {};
    if (out.vision && out.vision.url) rememberVision(entry.id, { url: out.vision.url, mime: out.vision.mime || 'image/jpeg' });
    if (out.thumb) entry.thumb = out.thumb;
    if (out.text) {
      var capped = capExtractedText(out.text, ATTACH_TEXT_LIMIT);
      entry.text = capped.text;
      entry.truncated = !!(out.truncated || capped.truncated);
    }
    if (out.warn) entry.warn = String(out.warn).slice(0, 120);
    entry.meta = String(out.meta || attachKindLabel(entry.kind)).slice(0, 180);
    entry.progress = 1;
    entry.state = 'ready';
    renderTray();
    updateAttachUi();
    return entry;
  }
  function enqueuePrepare(entry) {
    prepareChain = prepareChain.then(function () { return prepareAttachment(entry); }, function () { return prepareAttachment(entry); }).catch(function () {});
    return prepareChain;
  }

  // ---- pending tray (composer)
  function makeAttachmentEntry(meta) {
    var name = safeName((meta && meta.name) || 'file.bin');
    var mime = String((meta && meta.mime) || guessMime(name) || 'application/octet-stream');
    var kind = meta && meta.kind && ATTEST_KINDS.indexOf(meta.kind) >= 0 ? meta.kind : attachKindFor(mime, name);
    return {
      id: String(meta && meta.id || ''), name: name, mime: mime, size: Math.max(0, Number(meta && meta.size) || 0),
      kind: kind, source: String(meta && meta.source || 'docs'), native: !!(meta && meta.native),
      state: 'reading', text: '', truncated: false, meta: 'Reading…', thumb: '', progress: 0.1
    };
  }
  function attachEntryMetaLine(entry) {
    if (entry.state !== 'ready') return entry.meta || 'Reading…';
    var bits = [fmtBytes(entry.size || 0)];
    bits.push(entry.meta || attachKindLabel(entry.kind));
    if (entry.warn) bits.push('\u26a0 ' + entry.warn);
    return bits.join(' \u00b7 ');
  }
  function pendingChipEl(e) {
    var cls = e.state !== 'ready' ? 'reading' : (e.warn ? 'error' : 'ready');
    var chip = el('div', 'attach-chip ' + cls);
    if (e.thumb) {
      var im = document.createElement('img'); im.className = 'att-thumb'; im.alt = ''; im.src = e.thumb; chip.appendChild(im);
    } else {
      var bd = el('span', 'att-badge'); bd.textContent = attachBadgeText(e); chip.appendChild(bd);
    }
    var main = el('div', 'att-main');
    var nm = el('div', 'att-name'); nm.textContent = e.name || 'file'; main.appendChild(nm);
    var mt = el('div', 'att-meta'); mt.textContent = attachEntryMetaLine(e); main.appendChild(mt);
    if (e.state !== 'ready') {
      var pr = el('div', 'attach-progress');
      var fill = document.createElement('i'); fill.style.width = Math.round(clamp(e.progress || 0.1, 0.05, 0.95) * 100) + '%';
      pr.appendChild(fill); main.appendChild(pr);
    }
    chip.appendChild(main);
    var rm = el('button', 'attach-remove'); rm.type = 'button'; rm.setAttribute('aria-label', 'Remove attachment'); rm.textContent = '\u00d7';
    rm.addEventListener('click', function () { removePendingAttachment(e); });
    chip.appendChild(rm);
    return chip;
  }
  function copyPlaceholderEl() {
    var b = attachBatch || {};
    var chip = el('div', 'attach-chip reading');
    var bd = el('span', 'att-badge'); bd.textContent = 'COPY'; chip.appendChild(bd);
    var main = el('div', 'att-main');
    var cur = b.current || null;
    var name = cur && cur.name ? cur.name : (b.total > 1 ? ('Copying ' + b.total + ' files into the app…') : 'Copying file into the app…');
    var nm = el('div', 'att-name'); nm.textContent = name; main.appendChild(nm);
    var pct = cur && cur.total > 0 ? Math.min(100, Math.round((cur.loaded / cur.total) * 100)) : 0;
    var line = 'Copying';
    if (cur && cur.count) line += ' file ' + Math.min(cur.count, (cur.index || 0) + 1) + ' of ' + cur.count;
    if (cur && cur.total > 0) line += ' \u00b7 ' + fmtBytes(cur.loaded) + ' of ' + fmtBytes(cur.total) + ' \u00b7 ' + pct + '%';
    var mt = el('div', 'att-meta'); mt.textContent = line; main.appendChild(mt);
    var pr = el('div', 'attach-progress');
    var fill = document.createElement('i'); fill.style.width = Math.max(4, pct) + '%'; pr.appendChild(fill); main.appendChild(pr);
    chip.appendChild(main);
    return chip;
  }
  function renderTray() {
    var tray = dom.attachTray;
    if (!tray) return;
    tray.innerHTML = '';
    var any = false;
    if (attachBatch) { any = true; tray.appendChild(copyPlaceholderEl()); }
    for (var i = 0; i < pendingAttachments.length; i++) {
      any = true;
      tray.appendChild(pendingChipEl(pendingAttachments[i]));
    }
    tray.classList.toggle('hidden', !any);
  }
  function updateAttachUi() {
    var btn = dom.attachBtn;
    if (!btn) return;
    btn.disabled = !!attachBatch;
  }
  function cleanupAttachmentRuntime(att) {
    if (!att || !att.id) return;
    visionCache.delete(att.id);
    if (att.native) {
      var n = native();
      if (n && typeof n.removeAttachments === 'function') { try { n.removeAttachments(String(att.id)); } catch (e) {} }
    } else {
      var u = blobUrls.get(att.id);
      if (u && typeof URL !== 'undefined' && URL.revokeObjectURL) { try { URL.revokeObjectURL(u); } catch (e2) {} }
      blobUrls.delete(att.id);
      blobStore.delete(att.id);
    }
  }
  function removePendingAttachment(e) {
    if (!e) return;
    var i = pendingAttachments.indexOf(e);
    if (i >= 0) pendingAttachments.splice(i, 1);
    cleanupAttachmentRuntime(e);
    renderTray();
    updateAttachUi();
  }

  // ---- native bridge callbacks (MainActivity evaluateJavascript) + picker flows
  function onNativeAttachStart(total) {
    attachBatch = { total: Math.max(1, Number(total) || 1), current: null, errors: [] };
    renderTray();
    updateAttachUi();
  }
  function onNativeAttachProgress(p) {
    if (!attachBatch) attachBatch = { total: 1, current: null, errors: [] };
    if (p && typeof p === 'object') {
      attachBatch.current = {
        name: String(p.name || ''), loaded: Math.max(0, Number(p.loaded) || 0), total: Math.max(0, Number(p.total) || 0),
        index: Math.max(0, Number(p.index) || 0), count: Math.max(0, Number(p.count) || attachBatch.total || 0)
      };
    }
    renderTray();
  }
  function onNativeAttachError(msg) {
    var m = String(msg || 'Attachment failed');
    if (attachBatch) attachBatch.errors.push(m); else toast(m);
    renderTray();
  }
  function onNativeAttachDone(json) {
    var meta = json;
    if (typeof meta === 'string') { try { meta = JSON.parse(meta); } catch (e) { meta = null; } }
    if (!meta || typeof meta !== 'object' || !meta.id) return;
    if (pendingAttachments.length >= MAX_ATTACH_FILES) {
      var n = native();
      if (n && typeof n.removeAttachments === 'function') { try { n.removeAttachments(String(meta.id)); } catch (e) {} }
      toast('Up to ' + MAX_ATTACH_FILES + ' attachments per message');
      return;
    }
    var entry = makeAttachmentEntry({
      id: meta.id, name: meta.name, mime: meta.mime, size: meta.size, kind: meta.kind,
      source: meta.source || (attachBatch && attachBatch.source) || 'docs', native: true
    });
    pendingAttachments.push(entry);
    renderTray();
    updateAttachUi();
    enqueuePrepare(entry);
  }
  function onNativeAttachEnd(count) {
    var errs = attachBatch && attachBatch.errors ? attachBatch.errors : [];
    attachBatch = null;
    renderTray();
    updateAttachUi();
    if (errs.length) toast(errs[0] + (errs.length > 1 ? ' (+' + (errs.length - 1) + ' more)' : ''));
  }
  function wireAttachCallbacks() {
    if (typeof window === 'undefined') return;
    window.__ociAttachStart = onNativeAttachStart;
    window.__ociAttachProgress = onNativeAttachProgress;
    window.__ociAttachError = onNativeAttachError;
    window.__ociAttachDone = onNativeAttachDone;
    window.__ociAttachEnd = onNativeAttachEnd;
  }

  function openAttachSheet() {
    if (busy) { toast('Wait for the reply to finish first'); return; }
    if (attachBatch) { toast('Still copying the last pick…'); return; }
    var full = pendingAttachments.length >= MAX_ATTACH_FILES;
    openSheet('Add attachment', function (body) {
      var note = el('p', 'sheet-note');
      note.textContent = full
        ? 'Up to ' + MAX_ATTACH_FILES + ' attachments per message - remove one from the tray to add another.'
        : 'Camera, gallery or any document, up to 500 MB each (video included, with sound). Photos go to the model as vision; documents are read for text on the phone; videos and audio play in the chat bubble.';
      body.appendChild(note);
      var list = el('div', 'pick-list');
      function row(tag, tagCls, name, sub, fn) {
        var btn = el('button', 'pick' + (full ? ' disabled' : '')); btn.type = 'button';
        if (full) btn.disabled = true;
        var tg = el('span', 'pick-tag ' + tagCls); tg.textContent = tag;
        var main = el('div', 'pick-main');
        var nm = el('div', 'pick-name'); nm.textContent = name;
        var sb = el('div', 'pick-sub'); sb.textContent = sub;
        main.appendChild(nm); main.appendChild(sb);
        btn.appendChild(tg); btn.appendChild(main);
        btn.addEventListener('click', function () { if (full) return; closeSheet(); fn(); });
        list.appendChild(btn);
      }
      row('CAM', 'cam', 'Camera photo', 'Take a photo now and attach it', function () { startAttachPick('camera-photo'); });
      row('VID', 'vid', 'Camera video', 'Record a video now and attach it', function () { startAttachPick('camera-video'); });
      row('GAL', 'gal', 'Photos & videos', 'Pick photos or videos from the gallery', function () { startAttachPick('media'); });
      row('DOC', 'doc', 'Documents & files', 'PDF, Word, Excel, PowerPoint, text, audio, any file', function () { startAttachPick('docs'); });
      body.appendChild(list);
    });
  }

  function startAttachPick(src) {
    if (busy) { toast('Wait for the reply to finish first'); return; }
    if (attachBatch) { toast('Still copying the last pick…'); return; }
    var remaining = MAX_ATTACH_FILES - pendingAttachments.length;
    if (remaining <= 0) { toast('Up to ' + MAX_ATTACH_FILES + ' attachments per message'); return; }
    var n = native();
    if (n && typeof n.pickFiles === 'function' && typeof n.openCamera === 'function') {
      try {
        if (src === 'camera-photo') { n.openCamera('photo'); return; }
        if (src === 'camera-video') { n.openCamera('video'); return; }
        if (src === 'media') { n.pickFiles('media', remaining); return; }
        n.pickFiles('docs', remaining);
        return;
      } catch (e) {
        toast('Could not open the picker: ' + shortErr(e));
        return;
      }
    }
    var inp = src === 'camera-photo' ? dom.fileCameraPhoto : src === 'camera-video' ? dom.fileCameraVideo : src === 'media' ? dom.fileMedia : dom.fileDocs;
    if (!inp) { toast('Attachments are not available here - use the installed app'); return; }
    try { inp.value = ''; } catch (e) {}
    inp.click();
  }

  function onBrowserFilesPicked(input, source) {
    if (!input || !input.files || !input.files.length) return;
    var files = Array.prototype.slice.call(input.files);
    try { input.value = ''; } catch (e) {}
    addBrowserFiles(files, source);
  }
  function addBrowserFiles(files, source) {
    if (!files || !files.length) return;
    var room = MAX_ATTACH_FILES - pendingAttachments.length;
    var tooMany = files.length > room;
    var list = files.slice(0, Math.max(0, room));
    for (var i = 0; i < list.length; i++) {
      var f = list[i];
      var name = safeName(f.name || ('file-' + (i + 1)));
      if (f.size > MAX_ATTACH_BYTES) { toast(name + ' is ' + fmtBytes(f.size) + ' - over the 500 MB limit, not attached'); continue; }
      if (!f.size) { toast(name + ' is empty - not attached'); continue; }
      attachLocalSeq++;
      var id = 'b' + Date.now().toString(36) + attachLocalSeq.toString(36) + Math.floor(Math.random() * 1296).toString(36);
      blobStore.set(id, f);
      var entry = makeAttachmentEntry({ id: id, name: name, mime: f.type || guessMime(name), size: f.size, kind: attachKindFor(f.type, name), source: source, native: false });
      pendingAttachments.push(entry);
      renderTray();
      updateAttachUi();
      enqueuePrepare(entry);
    }
    if (tooMany) toast('Up to ' + MAX_ATTACH_FILES + ' attachments per message - extra files skipped');
  }

  // Vision blobs are not persisted: on send/retry make sure each image has one.
  async function ensureMessageVision(m) {
    var atts = m && Array.isArray(m.attachments) ? m.attachments : [];
    for (var i = 0; i < atts.length; i++) {
      var a = atts[i];
      if (!a || a.kind !== 'image' || visionCache.has(a.id)) continue;
      try {
        var info = await extractImageAttachment(a);
        if (info && info.vision && info.vision.url) rememberVision(a.id, { url: info.vision.url, mime: info.vision.mime || 'image/jpeg' });
      } catch (e) {}
    }
  }
  function hasVisualAttachment(m) {
    var atts = m && Array.isArray(m.attachments) ? m.attachments : [];
    for (var i = 0; i < atts.length; i++) if (atts[i] && (atts[i].kind === 'image' || atts[i].kind === 'video')) return true;
    return false;
  }

  // Attachment context appended to the user's text for the model (capped).
  function buildAttachmentContext(m) {
    var atts = m && Array.isArray(m.attachments) ? m.attachments : [];
    if (!atts.length) return '';
    var parts = [], used = 0;
    for (var i = 0; i < atts.length; i++) {
      var a = atts[i];
      if (!a) continue;
      var kind = a.kind || attachKindFor(a.mime, a.name);
      var head = '[Attached ' + attachKindLabel(kind) + ': "' + String(a.name || 'file') + '" - ' + String(a.mime || 'file') + ', ' + fmtBytes(a.size || 0);
      if (a.meta) head += ' \u2014 ' + a.meta;
      head += ']';
      var body = '';
      if (kind === 'image') {
        body = '(the image is included with this message as vision input when the model route supports it; otherwise rely on this text)';
      } else if (kind === 'video') {
        body = '(video file is attached in the app - it cannot be watched here; rely on the user\u2019s caption and these file details)';
      } else if (kind === 'audio') {
        body = '(audio file is attached in the app - it cannot be listened to here; rely on the user\u2019s caption and these file details)';
      } else if (a.text) {
        var room = ATTACH_CTX_LIMIT - used - head.length - 48;
        if (room < 160) {
          parts.push(head + '\n(attachment text omitted - context budget used)');
          used = ATTACH_CTX_LIMIT;
          break;
        }
        var bodyText = String(a.text);
        var cut = false;
        if (bodyText.length > room) { bodyText = bodyText.slice(0, Math.max(0, room - 24)).replace(/\s+\S*$/, '') + '\n\u2026[truncated]'; cut = true; }
        body = 'Extracted text' + ((a.truncated || cut) ? ' (partial)' : '') + ':\n' + bodyText;
      } else if (a.warn) {
        body = '(no text extracted: ' + a.warn + ')';
      } else {
        body = '(no readable text inside - file attached only)';
      }
      var chunk = head + '\n' + body;
      if (used + chunk.length > ATTACH_CTX_LIMIT) {
        var room2 = ATTACH_CTX_LIMIT - used;
        if (room2 > 120) parts.push(chunk.slice(0, room2));
        parts.push('[more attachments omitted to fit the context limit]');
        used = ATTACH_CTX_LIMIT + 52;
        break;
      }
      parts.push(chunk);
      used += chunk.length + 2;
    }
    var out = parts.join('\n\n');
    if (out.length > ATTACH_CTX_LIMIT + 80) out = out.slice(0, ATTACH_CTX_LIMIT) + '\n\u2026[truncated]';
    return out;
  }

  // ---- message bubble attachment rendering + viewer + download
  function attDocMetaLine(att) {
    var bits = [fmtBytes((att && att.size) || 0)];
    if (att && att.meta) bits.push(att.meta);
    else bits.push(attachKindLabel(att && att.kind));
    return bits.join(' \u00b7 ');
  }
  function attDocRowEl(att, note) {
    var btn = el('button', 'msg-att-doc'); btn.type = 'button';
    var bd = el('span', 'att-badge'); bd.textContent = attachBadgeText(att);
    var main = el('div', 'msg-att-doc-main');
    var nm = el('div', 'msg-att-doc-name'); nm.textContent = (att && att.name) || 'file';
    var mt = el('div', 'msg-att-doc-meta'); mt.textContent = note || attDocMetaLine(att);
    main.appendChild(nm); main.appendChild(mt);
    btn.appendChild(bd); btn.appendChild(main);
    btn.addEventListener('click', function () { openAttachmentViewer(att); });
    return btn;
  }
  // Audio + video must be audible: controls on, never muted, full volume, metadata preloaded.
  function tuneMediaForSound(media) {
    if (!media) return media;
    try { media.controls = true; } catch (e) {}
    try { media.muted = false; media.defaultMuted = false; media.volume = 1; } catch (e) {}
    try { if (media.removeAttribute) media.removeAttribute('muted'); } catch (e) {}
    try { media.preload = 'metadata'; } catch (e) {}
    return media;
  }

  function messageAttachmentEl(att) {
    if (!att) return el('div', 'msg-att');
    var kind = att.kind || attachKindFor(att.mime, att.name);
    var url = attachUrl(att);
    var thumb = att.thumb || '';
    if (kind === 'image') {
      var wrap = el('div', 'msg-att');
      var src = url || thumb;
      if (!src) { wrap.appendChild(attDocRowEl(att, 'photo was in memory only - pick it again')); return wrap; }
      var img = document.createElement('img');
      img.className = 'msg-att-img'; img.alt = att.name || 'photo'; img.loading = 'lazy';
      img.src = src;
      img.addEventListener('error', function () {
        if (img.dataset.fb === 'thumb') return;
        if (thumb && img.src !== thumb) { img.dataset.fb = 'thumb'; img.src = thumb; return; }
        img.dataset.fb = 'dead';
        img.style.display = 'none';
        if (!wrap.querySelector('.msg-att-doc')) wrap.appendChild(attDocRowEl(att, 'preview unavailable - tap to inspect'));
      });
      img.addEventListener('click', function () { openAttachmentViewer(att); });
      wrap.appendChild(img);
      return wrap;
    }
    if (kind === 'video') {
      var vwrap = el('div', 'msg-att');
      if (!url) { vwrap.appendChild(attDocRowEl(att, 'video was in memory only - pick it again')); return vwrap; }
      var v = document.createElement('video');
      v.className = 'msg-att-video'; tuneMediaForSound(v); v.playsInline = true;
      v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
      v.setAttribute('controlsList', 'nodownload');
      if (thumb) v.poster = thumb;
      v.src = url;
      v.addEventListener('error', function () {
        if (vwrap.querySelector('.msg-att-doc')) return;
        vwrap.appendChild(attDocRowEl(att, 'video preview unavailable - tap to open'));
      });
      vwrap.appendChild(v);
      return vwrap;
    }
    if (kind === 'audio') {
      var awrap = el('div', 'msg-att');
      if (!url) { awrap.appendChild(attDocRowEl(att, 'audio was in memory only - pick it again')); return awrap; }
      var au = document.createElement('audio');
      au.className = 'msg-att-audio'; tuneMediaForSound(au); au.src = url;
      au.addEventListener('error', function () {
        if (awrap.querySelector('.msg-att-doc')) return;
        awrap.appendChild(attDocRowEl(att, 'audio preview unavailable - tap to open'));
      });
      awrap.appendChild(au);
      return awrap;
    }
    return attDocRowEl(att);
  }

  function openAttachmentViewer(att) {
    if (!att) return;
    var kind = att.kind || attachKindFor(att.mime, att.name);
    var url = attachUrl(att);
    var box = el('div', 'att-view');
    var info = el('div', 'att-view-info');
    info.textContent = att.name + ' \u00b7 ' + String(att.mime || 'file') + ' \u00b7 ' + fmtBytes(att.size || 0) + (att.meta ? ' \u00b7 ' + att.meta : '');
    box.appendChild(info);
    if (att.warn) { var wn = el('div', 'att-view-info'); wn.textContent = '\u26a0 ' + att.warn; box.appendChild(wn); }
    if (kind === 'image' && (url || att.thumb)) {
      var img = document.createElement('img'); img.className = 'att-view-img'; img.alt = att.name || 'photo';
      img.src = url || att.thumb;
      img.addEventListener('error', function () { if (att.thumb && img.src !== att.thumb) img.src = att.thumb; });
      box.appendChild(img);
    } else if (kind === 'video' && url) {
      var v = document.createElement('video'); v.className = 'att-view-video'; tuneMediaForSound(v); v.playsInline = true;
      v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.src = url;
      if (att.thumb) v.poster = att.thumb;
      box.appendChild(v);
    } else if (kind === 'audio' && url) {
      var au = document.createElement('audio'); au.className = 'msg-att-audio att-view-audio'; tuneMediaForSound(au); au.src = url;
      box.appendChild(au);
    }
    if (att.text) {
      var pre = el('pre', 'att-view-text'); pre.textContent = att.text + (att.truncated ? '\n\n\u2026[more text in the file - tap Download to open it in another app]' : '');
      box.appendChild(pre);
    } else if (kind !== 'image' && kind !== 'video' && kind !== 'audio') {
      var note = el('pre', 'att-view-text');
      note.textContent = att.warn ? ('No readable text could be extracted (' + att.warn + ').\nTap Download to save the original file and open it in another app.') : 'No readable text inside this file.\nTap Download to save the original and open it in another app.';
      box.appendChild(note);
    }
    openOverlay(att.name || 'Attachment', box, function () { downloadAttachment(att); });
  }

  function downloadAttachment(att) {
    if (!att) return;
    var n = native();
    if (att.native && n && typeof n.saveAttachment === 'function') {
      var r = '';
      try { r = String(n.saveAttachment(String(att.id), safeName(att.name || 'attachment.bin'), att.mime || 'application/octet-stream') || ''); } catch (e) { r = ''; }
      if (r) { toast('Saved to ' + r); return; }
      toast('Could not save - check storage permission and free space');
      return;
    }
    if (!att.native) {
      var b = blobStore.get(att.id);
      if (b) { saveBlob(att.name, att.mime, b); return; }
    }
    var u = attachUrl(att);
    if (u) { downloadRemote(u, att.name, att.mime); return; }
    toast('This file is no longer on the phone - pick it again');
  }


  function messageEl(msg, chat) {
    var row = el('div', 'msg ' + (msg.role === 'user' ? 'user' : 'assistant'));
    row.dataset.mid = msg.id;
    var bubble = el('div', 'bubble');
    if (msg.role === 'user') {
      var atts = Array.isArray(msg.attachments) ? msg.attachments : [];
      var utext = String(msg.text || '');
      if (!atts.length) {
        bubble.textContent = utext;
      } else {
        bubble.classList.add('has-media');
        var attList = el('div', 'msg-att-list');
        for (var ai = 0; ai < atts.length; ai++) {
          if (atts[ai]) attList.appendChild(messageAttachmentEl(atts[ai]));
        }
        if (attList.childNodes.length) bubble.appendChild(attList);
        if (utext) {
          var cap = el('div', 'msg-text');
          cap.textContent = utext;
          bubble.appendChild(cap);
        }
      }
      row.appendChild(bubble);
      return row;
    }
    // Old bridge byline: "build · <model>" using the model that wrote this reply (stored on send).
    var who = el('div', 'msg-who');
    var usedModel = (msg.meta && msg.meta.model && MODELS[msg.meta.model]) ? msg.meta.model : state.model;
    who.textContent = 'build \u00b7 ' + modelLabel(usedModel);
    row.appendChild(who);
    bubble.dataset.mid = msg.id;
    if (msg.pending) {
      bubble.innerHTML = '<div class="stream-text"></div><div class="stream-status"></div>';
      var st = bubble.querySelector('.stream-text');
      var ss = bubble.querySelector('.stream-status');
      st.textContent = msg.text || '';
      ss.textContent = msg.status || 'Thinking…';
      row.appendChild(bubble);
      return row;
    }
    if (msg.error && !msg.text) {
      var box = el('div', 'msg-error-box');
      var er = el('div', 'msg-error'); er.textContent = msg.error;
      box.appendChild(er);
      box.appendChild(button('Retry', function () { retryMessage(msg); }));
      bubble.appendChild(box);
      if (msg.routeNote) bubble.appendChild(routeNoteEl(msg.routeNote));
      row.appendChild(bubble);
      return row;
    }
    renderAssistantBody(bubble, msg);
    if (msg.error) {
      var e2 = el('div', 'msg-error'); e2.textContent = msg.error;
      bubble.appendChild(e2);
    }
    if (msg.routeNote) bubble.appendChild(routeNoteEl(msg.routeNote));
    row.appendChild(bubble);
    return row;
  }

  function routeNoteEl(text) {
    var d = el('div', 'route-note');
    d.textContent = text;
    return d;
  }

  function renderAssistantBody(container, msg) {
    var text = String(msg.text || '').trim();
    if (!text) return;
    var segs = parseFences(text);
    var codeIdx = 0, proseIdx = 0;
    for (var i = 0; i < segs.length; i++) {
      var seg = segs[i];
      if (seg.kind === 'prose') {
        appendProse(container, seg.text, msg, 'p' + (proseIdx++));
        continue;
      }
      var idx = codeIdx++;
      if (!seg.closed) {
        var pre = document.createElement('pre'); pre.className = 'art-code'; pre.textContent = seg.code;
        container.appendChild(pre);
        continue;
      }
      var key = 'a' + idx;
      var art = artifactFromBlock(seg, idx);
      container.appendChild(buildArtifact(art, msg, key));
    }
  }

  function appendProse(container, text, msg, keyPrefix) {
    var re = /!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    var last = 0, m, n = 0;
    while ((m = re.exec(text))) {
      if (m.index > last) container.appendChild(proseEl(text.slice(last, m.index)));
      var alt = m[1] || '';
      var url = m[2];
      var k = keyPrefix + 'i' + (n++);
      if (/^image:/i.test(url)) {
        var prompt = '';
        try { prompt = decodeURIComponent(url.replace(/^image:/i, '')); } catch (e) { prompt = url.replace(/^image:/i, ''); }
        container.appendChild(buildArtifact({ type: 'image', prompt: prompt, width: 1024, height: 1024 }, msg, k));
      } else if (/\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url)) {
        var nm = url.split(/[?#]/)[0].split('/').pop() || 'video.mp4';
        container.appendChild(buildArtifact({ type: 'video', url: url, name: nm }, msg, k));
      } else if (/^https?:\/\//i.test(url) && (/\.(png|jpe?g|webp|gif|avif|bmp)(\?|#|$)/i.test(url) || /image\.pollinations\.ai/i.test(url))) {
        container.appendChild(buildArtifact({ type: 'image-url', url: url, prompt: alt || 'image' }, msg, k));
      } else {
        container.appendChild(proseEl(m[0]));
      }
      last = re.lastIndex;
    }
    if (last < text.length) container.appendChild(proseEl(text.slice(last)));
  }

  function proseEl(md) {
    var d = el('div', 'prose');
    d.innerHTML = mdToHtml(md);
    return d;
  }

  // ------------------------------------------------------------------ artifacts UI
  function buildArtifact(art, msg, key) {
    if (art.type === 'image' || art.type === 'svg' || art.type === 'image-url') return makeImageCard(art, msg, key);
    if (art.type === 'site') return makeSiteCard(art, msg, key);
    if (art.type === 'video') return makeVideoCard(art, msg, key);
    return makeFileCard(art, msg, key);
  }

  function imageSeedFor(art, msg, key) {
    var k = msg.id + ':' + key;
    if (imageSeeds.has(k)) return imageSeeds.get(k);
    return 100000 + (hashStr((art.prompt || '') + '|' + (art.width || 1024) + 'x' + (art.height || 1024)) % 899999999);
  }

  function imageUrlFor(art, msg, key) {
    return buildImageUrl(art.prompt || 'image', art.width || 1024, art.height || 1024, imageSeedFor(art, msg, key));
  }

  // ------------------------------------------------------------------ generated images (v2.6)
  // Pollinations keyless free tier: 1 image / 45 s per network IP. HTTP 402 + FREE_LIMIT +
  // Retry-After is handled here: countdown + auto/manual retry. Bytes are cached, shown from a
  // blob, stored on the phone (attachDir via OciNative.record* or IndexedDB), and Download only
  // ever saves real image bytes - never the 402 JSON that DownloadManager used to save as .jpg.
  function isPollinationsUrl(u) { return /(^|\.)pollinations\.ai/i.test(String(u || '')); }
  function parseRetryAfterSeconds(res, obj) {
    var h = '';
    try { h = (res && res.headers && res.headers.get) ? (res.headers.get('retry-after') || '') : ''; } catch (e) {}
    var n = parseInt(String(h).trim(), 10);
    if (isFinite(n) && n > 0) return n;
    var msg = '';
    if (obj && obj.error) msg = typeof obj.error === 'string' ? obj.error : (obj.error.message || '');
    else if (obj && obj.message) msg = obj.message;
    var m = /retry after\s+(\d+)\s*s/i.exec(String(msg));
    if (m) return parseInt(m[1], 10);
    return IMAGE_LIMIT_SECONDS;
  }
  function imageExtForMime(mime) {
    var m = String(mime || '').toLowerCase();
    if (m.indexOf('png') >= 0) return 'png';
    if (m.indexOf('webp') >= 0) return 'webp';
    if (m.indexOf('gif') >= 0) return 'gif';
    if (m.indexOf('svg') >= 0) return 'svg';
    return 'jpg';
  }
  function imageNameFor(req, mime) {
    return safeName('image-' + shortHash((req.prompt || 'image') + '|' + req.url) + '.' + imageExtForMime(mime));
  }
  function applyImageBlobInfo(st, blob) {
    st.mime = String(blob.type || 'image/jpeg').split(';')[0] || 'image/jpeg';
    st.name = imageNameFor(st.req, st.mime);
  }
  function pollinationsRequestForUrl(u) {
    var out = { url: u, remote: false, generated: false, prompt: '', width: 1024, height: 1024, seed: 0, model: 'flux' };
    try {
      var parsed = new URL(u);
      var m = /^\/prompt\/(.+)$/.exec(parsed.pathname || '');
      if (m) {
        try { out.prompt = decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (e) { out.prompt = m[1]; }
      }
      out.width = parseInt(parsed.searchParams.get('width') || '1024', 10) || 1024;
      out.height = parseInt(parsed.searchParams.get('height') || '1024', 10) || 1024;
      out.seed = parseInt(parsed.searchParams.get('seed') || '0', 10) || 0;
      out.model = parsed.searchParams.get('model') || 'flux';
    } catch (e) {}
    out.generated = !!out.prompt;
    return out;
  }
  function imageRequestFor(art, msg, key) {
    if (art.type === 'image-url') {
      if (isPollinationsUrl(art.url)) return pollinationsRequestForUrl(art.url);
      return null; // non-Pollinations remote image keeps the plain <img src> path
    }
    var prompt = String(art.prompt || 'image');
    var w = Number(art.width) || 1024, h = Number(art.height) || 1024;
    var seed = imageSeedFor(art, msg, key);
    var legacy = buildImageUrl(prompt, w, h, seed);
    var pk = String((state.settings && state.settings.pollinationsKey) || '').trim();
    if (pk) {
      return {
        url: IMAGE_GEN_ENDPOINT + encodeURIComponent(prompt) + '?width=' + w + '&height=' + h + '&model=flux&seed=' + seed + '&nologo=true',
        fallbackUrl: legacy,
        headers: { 'Authorization': 'Bearer ' + pk },
        prompt: prompt, width: w, height: h, seed: seed, model: 'flux', generated: true, remote: false
      };
    }
    return { url: legacy, prompt: prompt, width: w, height: h, seed: seed, model: 'flux', generated: true, remote: false };
  }
  async function fetchImageDirect(req) {
    var res;
    try {
      res = await fetchTimed(req.url, { method: 'GET', headers: req.headers || {}, cache: 'no-store' }, null, 180000);
    } catch (e) {
      return { ok: false, network: true, message: shortErr(e), via: 'direct' };
    }
    var ct = '';
    try { ct = (res.headers && res.headers.get) ? String(res.headers.get('content-type') || '') : ''; } catch (e) {}
    if (res.ok && /^image\//i.test(ct)) {
      try { return { ok: true, blob: await res.blob(), via: 'direct' }; }
      catch (e) { return { ok: false, message: shortErr(e), via: 'direct' }; }
    }
    var text = '';
    try { text = await res.text(); } catch (e) {}
    var obj = null;
    try { obj = JSON.parse(text); } catch (e) {}
    var code = (obj && obj.error && typeof obj.error === 'object') ? String(obj.error.code || '') : '';
    if (res.status === 402 || res.status === 429 || code === 'FREE_LIMIT' || (obj && obj.free_limit)) {
      var msg = (obj && obj.error && (obj.error.message || (typeof obj.error === 'string' ? obj.error : ''))) || ('HTTP ' + res.status);
      return { ok: false, limit: true, retryAfter: parseRetryAfterSeconds(res, obj), message: String(msg), via: 'direct' };
    }
    return { ok: false, message: 'HTTP ' + res.status + (ct ? ' (' + ct.split(';')[0] + ')' : ''), status: res.status, via: 'direct' };
  }
  async function fetchImageViaBridge(req) {
    if (!bridgeConfigured() || !req.generated || !req.prompt) return null;
    var q = '/api/img?prompt=' + encodeURIComponent(req.prompt) + '&width=' + (req.width || 1024) +
      '&height=' + (req.height || 1024) + '&seed=' + (req.seed || 0) + '&model=' + encodeURIComponent(req.model || 'flux');
    var res;
    try {
      res = await bridgeFetch(q, { method: 'GET', timeout: 240000 });
    } catch (e) {
      return { attempted: true, ok: false, network: true, message: shortErr(e), via: 'bridge' };
    }
    var ct = '';
    try { ct = (res.headers && res.headers.get) ? String(res.headers.get('content-type') || '') : ''; } catch (e) {}
    if (res.ok && /^image\//i.test(ct)) {
      try {
        var blob = await res.blob();
        return {
          ok: true, blob: blob, via: 'bridge',
          ip: (res.headers && res.headers.get && res.headers.get('x-oci-image-ip')) || '',
          rotations: (res.headers && res.headers.get && res.headers.get('x-oci-rotations')) || '0'
        };
      } catch (e) { return { attempted: true, ok: false, message: shortErr(e), via: 'bridge' }; }
    }
    var obj = null;
    try { obj = JSON.parse(await res.text()); } catch (e) {}
    if (res.status === 429 || (obj && (obj.free_limit || obj.error === 'free_limit'))) {
      return {
        attempted: true, ok: false, limit: true, via: 'bridge',
        retryAfter: (obj && Number(obj.retryAfter)) || IMAGE_LIMIT_SECONDS,
        message: (obj && obj.message) || 'free limit'
      };
    }
    return { attempted: true, ok: false, message: (obj && (obj.message || obj.error)) || ('bridge HTTP ' + res.status), via: 'bridge' };
  }
  // One image attempt set: bridge proxy first (rotates the WARP exit on the free limit), then the
  // phone's own connection. Never throws. Deduped per URL unless opts.fresh.
  async function runImageJob(req, opts) {
    opts = opts || {};
    var jobKey = req.url;
    if (!opts.fresh && imageJobs.has(jobKey)) return imageJobs.get(jobKey);
    var p = (async function () {
      var bridgeRes = null;
      var hasKeyAuth = !!(req.headers && req.headers.Authorization);
      if (req.generated && bridgeConfigured() && !hasKeyAuth) {
        bridgeRes = await fetchImageViaBridge(req);
        if (bridgeRes && bridgeRes.ok) return bridgeRes;
      }
      var direct = await fetchImageDirect(req);
      if (direct.ok) return direct;
      // A saved Pollinations key endpoint that answers non-limit 4xx falls back to the free endpoint.
      if (req.fallbackUrl && !direct.limit) {
        var fb = await fetchImageDirect({ url: req.fallbackUrl, headers: {} });
        if (fb.ok || fb.limit) return fb;
      }
      if (bridgeRes && bridgeRes.limit) return bridgeRes;
      return direct;
    })();
    imageJobs.set(jobKey, p);
    var clear = function () { if (imageJobs.get(jobKey) === p) imageJobs.delete(jobKey); };
    p.then(clear, clear);
    return p;
  }
  async function downloadRemoteImage(url, name, mime) {
    try {
      var res = await fetchTimed(url, { method: 'GET', cache: 'no-store' }, null, 120000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var blob = await res.blob();
      if (!/^image\//i.test(String(blob.type || ''))) throw new Error('not an image');
      var ok = await saveBlob(name, mime || blob.type, blob);
      if (ok) toast('Saved ' + name);
    } catch (e) {
      var n = native();
      if (n && n.downloadUrl) { n.downloadUrl(url, name, mime); toast('Downloading ' + name + ' - check Downloads'); }
      else toast('Download failed: ' + shortErr(e));
    }
  }

  function makeImageCard(art, msg, key) {
    var card = el('div', 'artifact-card art-image-card');
    card.dataset.artKey = key;
    var head = el('div', 'art-head');
    var kind = art.type === 'svg' ? '🖼 Image (SVG)' : '🖼 Image';
    head.innerHTML = '<span class="art-kind">' + kind + '</span><span class="art-name">' + esc(truncate(art.prompt || art.title || art.url || 'image', 110)) + '</span>';
    card.appendChild(head);

    if (art.type === 'svg') {
      var mediaSvg = el('div', 'art-media');
      var imgSvg = document.createElement('img');
      imgSvg.className = 'art-image'; imgSvg.alt = art.title || 'svg image';
      imgSvg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art.svg);
      mediaSvg.appendChild(imgSvg);
      card.appendChild(mediaSvg);
      var svgName = safeName(art.title || 'image.svg');
      var actsSvg = el('div', 'art-actions');
      var dlSvg = function () {
        saveBlob(svgName, 'image/svg+xml', new Blob([art.svg], { type: 'image/svg+xml;charset=utf-8' })).then(function (ok) { if (ok) toast('Saved ' + svgName); });
      };
      actsSvg.appendChild(button('Open', function () {
        var ov = document.createElement('img'); ov.src = imgSvg.src; ov.alt = imgSvg.alt;
        openOverlay(art.title || 'Image', ov, dlSvg);
      }));
      actsSvg.appendChild(button('Download', dlSvg));
      card.appendChild(actsSvg);
      return card;
    }

    var req = imageRequestFor(art, msg, key);
    if (!req) {
      // Non-Pollinations remote image: plain <img>, fetch-then-save, DownloadManager fallback.
      var rurl = art.url;
      var media0 = el('div', 'art-media loading');
      var img0 = document.createElement('img');
      img0.className = 'art-image'; img0.alt = art.prompt || art.title || 'image'; img0.loading = 'lazy'; img0.src = rurl;
      var err0 = el('div', 'art-error hidden'); err0.textContent = 'The image could not load. Check the connection and tap Retry.';
      img0.addEventListener('load', function () { media0.classList.remove('loading'); media0.classList.remove('failed'); err0.classList.add('hidden'); });
      img0.addEventListener('error', function () { media0.classList.remove('loading'); media0.classList.add('failed'); err0.classList.remove('hidden'); });
      media0.appendChild(img0); media0.appendChild(err0);
      card.appendChild(media0);
      var nm0 = safeName((art.prompt || 'image').slice(0, 40).replace(/[^a-zA-Z0-9_-]+/g, '-') + '.jpg');
      var acts0 = el('div', 'art-actions');
      var dl0 = function () { downloadRemoteImage(rurl, nm0, guessMime(nm0) || 'image/jpeg'); };
      acts0.appendChild(button('Open', function () { var ov = document.createElement('img'); ov.src = rurl; ov.alt = img0.alt; openOverlay(art.prompt || art.title || 'Image', ov, dl0); }));
      acts0.appendChild(button('Download', dl0));
      acts0.appendChild(button('Retry', function () {
        media0.classList.add('loading'); media0.classList.remove('failed'); err0.classList.add('hidden');
        img0.src = rurl + (rurl.indexOf('?') >= 0 ? '&' : '?') + 'r=' + Date.now();
      }));
      card.appendChild(acts0);
      return card;
    }

    var media = el('div', 'art-media loading');
    var img = document.createElement('img');
    img.className = 'art-image';
    img.alt = art.prompt || art.title || 'generated image';
    img.decoding = 'async';
    var prog = el('div', 'art-progress'); prog.textContent = 'Generating image…';
    var err = el('div', 'art-error hidden');
    err.textContent = 'The image could not load. Tap Retry.';
    media.appendChild(img); media.appendChild(prog); media.appendChild(err);
    card.appendChild(media);

    var st = {
      req: req, blob: null, objUrl: '', nativeId: '', name: '', mime: 'image/jpeg',
      loading: false, persisting: false, autoTries: 0, timer: 0, until: 0
    };
    var btnRetry = null;
    var actions = el('div', 'art-actions');

    function setProg(text, visible) {
      prog.textContent = text || '';
      prog.classList.toggle('hidden', !visible);
    }
    function clearTimer() { if (st.timer) { clearInterval(st.timer); st.timer = 0; } }
    function detached() { return !card.parentNode; }
    function idbKey() { return 'oci_img_' + msg.id + ':' + key + ':' + shortHash(st.req.url); }
    function persistImageRef() {
      if (!st.blob || st.persisting) return;
      st.persisting = true;
      var blob = st.blob, name = st.name, mime = st.mime;
      var n = native();
      if (n && typeof n.recordStart === 'function') {
        nativeStoreBlob(name, mime, 'image', blob).then(function (ref) {
          st.persisting = false;
          if (!ref || !ref.id) return;
          st.nativeId = ref.id;
          var meta = msg.meta = msg.meta || {};
          meta.images = meta.images || {};
          var prev = meta.images[key];
          meta.images[key] = { id: ref.id, name: ref.name || name, mime: ref.mime || mime, size: Number(ref.size) || blob.size || 0 };
          saveStateQuiet();
          if (prev && prev.id && prev.id !== ref.id && n.removeAttachments) { try { n.removeAttachments(prev.id); } catch (e) {} }
        }, function () { st.persisting = false; });
      } else {
        idbPut(idbKey(), blob).then(function () { st.persisting = false; }, function () { st.persisting = false; });
      }
    }
    function applyBlob(blob) {
      st.blob = blob;
      applyImageBlobInfo(st, blob);
      if (!st.objUrl) st.objUrl = URL.createObjectURL(blob);
      imageBlobs.set(st.req.url, { blob: blob, objUrl: st.objUrl, name: st.name, mime: st.mime });
      while (imageBlobs.size > IMAGE_CACHE_MAX) {
        var first = imageBlobs.keys().next();
        if (first.done) break;
        var old = imageBlobs.get(first.value);
        imageBlobs.delete(first.value);
        if (old && old.objUrl && old.objUrl !== st.objUrl) { try { URL.revokeObjectURL(old.objUrl); } catch (e) {} }
      }
      media.classList.remove('failed');
      media.classList.add('loading');
      err.classList.add('hidden');
      setProg('', false);
      img.src = st.objUrl;
      persistImageRef();
    }
    function showError(text) {
      media.classList.remove('loading'); media.classList.add('failed');
      setProg('', false);
      err.textContent = text || 'The image could not load. Tap Retry.';
      err.classList.remove('hidden');
      if (btnRetry) btnRetry.classList.remove('hidden');
    }
    function showLimit(secs) {
      media.classList.remove('loading'); media.classList.add('failed');
      err.classList.add('hidden');
      var wait = Math.max(1, Math.round(Number(secs) || IMAGE_LIMIT_SECONDS));
      st.until = Date.now() + wait * 1000;
      setProg('Pollinations free limit: 1 image every 45 s per network. Next try in ' + wait + 's…', true);
      if (btnRetry) btnRetry.classList.remove('hidden');
      clearTimer();
      st.timer = setInterval(function () {
        if (detached()) { clearTimer(); return; }
        var left = Math.ceil((st.until - Date.now()) / 1000);
        if (left <= 0) {
          clearTimer();
          setProg('Free limit window open - tap Retry or Regenerate.', true);
          return;
        }
        setProg('Pollinations free limit: 1 image every 45 s per network. Next try in ' + left + 's…', true);
      }, 1000);
    }
    function load(fresh) {
      if (st.loading) return;
      st.loading = true;
      clearTimer();
      media.classList.remove('failed'); media.classList.add('loading');
      err.classList.add('hidden');
      setProg('Generating image…', true);
      runImageJob(st.req, { fresh: !!fresh }).then(function (r) {
        st.loading = false;
        if (detached()) return;
        if (r && r.ok && r.blob) { applyBlob(r.blob); return; }
        if (r && r.limit) {
          showLimit(r.retryAfter);
          if (st.autoTries < IMAGE_MAX_AUTO_RETRIES) {
            st.autoTries += 1;
            var waitMs = Math.max(2, Number(r.retryAfter) || IMAGE_LIMIT_SECONDS) * 1000 + 1500;
            setTimeout(function () { if (!detached() && !st.objUrl) load(true); }, waitMs);
          }
          return;
        }
        showError('Image failed: ' + ((r && r.message) || 'network error') + ' - tap Retry.');
      }, function (e) {
        st.loading = false;
        showError('Image failed: ' + shortErr(e) + ' - tap Retry.');
      });
    }
    function adoptSaved() {
      var meta = msg.meta && msg.meta.images && msg.meta.images[key];
      if (!meta || !meta.id || !/^[a-z0-9]{2,64}$/.test(meta.id)) return false;
      st.nativeId = meta.id;
      st.mime = meta.mime || 'image/jpeg';
      st.name = meta.name || imageNameFor(st.req, st.mime);
      img.src = ATTACH_URL_BASE + meta.id;
      media.classList.remove('failed');
      err.classList.add('hidden');
      setProg('', false);
      return true;
    }
    function start() {
      var cached = imageBlobs.get(st.req.url);
      if (cached) {
        st.blob = cached.blob; st.objUrl = cached.objUrl; st.mime = cached.mime; st.name = cached.name;
        var metaNow = msg.meta && msg.meta.images && msg.meta.images[key];
        if (metaNow && metaNow.id) st.nativeId = metaNow.id;
        img.src = st.objUrl;
        setProg('', false);
        return;
      }
      if (adoptSaved()) return;
      idbGet(idbKey()).then(function (blob) {
        if (detached() || st.objUrl || st.nativeId || st.loading) return;
        if (blob && blob.size) { applyBlob(blob); return; }
        load(false);
      });
    }
    img.addEventListener('load', function () {
      media.classList.remove('loading'); media.classList.remove('failed'); err.classList.add('hidden');
      if (btnRetry) btnRetry.classList.add('hidden');
    });
    img.addEventListener('error', function () {
      if (st.loading) return;
      if (st.objUrl) { showError('The generated image could not be shown. Tap Retry.'); return; }
      if (st.nativeId) {
        // Saved copy is gone (storage cleared): forget it and fetch a fresh one.
        var g = msg.meta && msg.meta.images;
        if (g && g[key] && g[key].id === st.nativeId) { delete g[key]; saveStateQuiet(); }
        st.nativeId = '';
        load(false);
        return;
      }
      media.classList.remove('loading'); media.classList.add('failed');
      setProg('', false); err.classList.remove('hidden');
    });

    st.showLimit = showLimit;
    var dl = function () { downloadImage(art, st, msg, key, st.name || imageNameFor(st.req, st.mime), st.mime); };
    actions.appendChild(button('Open', function () {
      var src = st.objUrl || (st.nativeId ? ATTACH_URL_BASE + st.nativeId : img.src);
      if (!src) { toast('The image is not loaded yet'); return; }
      var ov = document.createElement('img'); ov.src = src; ov.alt = img.alt;
      openOverlay(art.prompt || art.title || 'Image', ov, dl);
    }));
    actions.appendChild(button('Download', dl));
    btnRetry = button('Retry', function () { st.autoTries = 0; load(true); });
    btnRetry.classList.add('hidden');
    actions.appendChild(btnRetry);
    if (art.type === 'image') {
      actions.appendChild(button('Regenerate', function () {
        imageSeeds.set(msg.id + ':' + key, 1 + Math.floor(Math.random() * 999999999));
        st.autoTries = 0;
        st.req = imageRequestFor(art, msg, key);
        st.blob = null; st.objUrl = ''; st.nativeId = ''; st.loading = false; st.persisting = false;
        clearTimer();
        setProg('Generating image…', true);
        media.classList.add('loading'); media.classList.remove('failed'); err.classList.add('hidden');
        if (btnRetry) btnRetry.classList.add('hidden');
        load(true);
      }));
    }
    card.appendChild(actions);
    start();
    return card;
  }

  async function downloadImage(art, st, msg, key, name, mime) {
    try {
      var finalName = st.name || name || 'image.jpg';
      var finalMime = st.mime || mime || 'image/jpeg';
      if (st.blob) {
        var ok = await saveBlob(finalName, finalMime, st.blob);
        if (ok) toast('Saved ' + finalName);
        return;
      }
      var n = native();
      if (st.nativeId && n && typeof n.saveAttachment === 'function' && /^[a-z0-9]{2,64}$/.test(st.nativeId)) {
        var where = '';
        try { where = n.saveAttachment(st.nativeId, finalName, finalMime); } catch (e) {}
        if (where) { toast('Saved ' + finalName + ' to ' + where); return; }
      }
      // No bytes in memory: fetch one fresh copy (single pass, no auto wait).
      var r = await runImageJob(st.req, { fresh: true });
      if (r && r.ok && r.blob) {
        applyImageBlobInfo(st, r.blob);
        var ok2 = await saveBlob(st.name, st.mime, r.blob);
        if (ok2) toast('Saved ' + st.name);
        return;
      }
      if (r && r.limit) {
        if (st.showLimit) st.showLimit(r.retryAfter);
        toast('Pollinations free limit: 1 image every 45 s per network - retry in ' + (r.retryAfter || IMAGE_LIMIT_SECONDS) + 's');
        return;
      }
      if (!isPollinationsUrl(st.req.url) && n && n.downloadUrl) {
        n.downloadUrl(st.req.url, finalName, finalMime);
        toast('Downloading ' + finalName + ' - check Downloads');
        return;
      }
      toast('Download failed: ' + ((r && r.message) || 'no image bytes'));
    } catch (e) {
      toast('Download failed: ' + shortErr(e));
    }
  }

  // v2.6: recordings persist. Native app: the blob is streamed into attachDir via
  // OciNative.recordStart/recordChunk/recordEnd, and msg.meta.recordings[key] keeps
  // { id, name, mime, ext, size, native:true }. Browser PWA: IndexedDB under oci_rec_<id>.
  // findRecording rehydrates from the meta ref, so the video stays visible and downloadable
  // after re-render, chat switch, or app restart.
  function recordingKey(msg, key) { return msg.id + ':' + key; }
  function savedRecordingRef(msg, key) {
    var g = msg && msg.meta && msg.meta.recordings;
    var r = g && g[key];
    if (!r || !r.id || !/^[a-z0-9]{2,64}$/.test(String(r.id))) return null;
    return r;
  }
  function recFromRef(ref, key) {
    var isNative = ref.native !== false;
    return {
      id: ref.id,
      nativeId: isNative ? ref.id : '',
      native: isNative,
      key: key,
      url: isNative ? (ATTACH_URL_BASE + ref.id) : '',
      mime: ref.mime || 'video/webm',
      ext: ref.ext || (String(ref.mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm'),
      name: ref.name || ('video.' + (ref.ext || 'webm')),
      size: Number(ref.size) || 0,
      blob: null
    };
  }
  function findRecording(msg, key) {
    var rk = recordingKey(msg, key);
    var cached = recordings.get(rk);
    if (cached) return cached;
    var ref = savedRecordingRef(msg, key);
    if (!ref) return null;
    var rec = recFromRef(ref, key);
    recordings.set(rk, rec);
    return rec;
  }
  function recordingIdbKey(id) { return 'oci_rec_' + id; }
  function storeRecordingRef(msg, key, ref) {
    msg.meta = msg.meta || {};
    msg.meta.recordings = msg.meta.recordings || {};
    msg.meta.recordings[key] = ref;
    saveStateQuiet();
  }
  // Persist a recorded blob and return the rec used by buildVideoResult.
  async function persistRecording(msg, key, blob, mime, ext, name) {
    var n = native();
    if (n && typeof n.recordStart === 'function') {
      var ref = await nativeStoreBlob(name, mime, 'video', blob);
      if (ref && ref.id) {
        var metaRef = {
          id: ref.id,
          name: ref.name || name,
          mime: ref.mime || mime,
          ext: ext || (String(mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm'),
          size: Number(ref.size) || blob.size || 0,
          native: true
        };
        var prev = savedRecordingRef(msg, key);
        storeRecordingRef(msg, key, metaRef);
        if (prev && prev.id && prev.id !== metaRef.id && n.removeAttachments) { try { n.removeAttachments(prev.id); } catch (e) {} }
        return { rec: recFromRef(metaRef, key), persisted: true };
      }
    }
    // Browser PWA fallback (or native store unavailable): IndexedDB blob + meta ref.
    var id = 'r' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
    id = id.replace(/[^a-z0-9]/g, '').slice(0, 40);
    try {
      await idbPut(recordingIdbKey(id), blob);
      var idbRef = {
        id: id,
        name: name,
        mime: mime,
        ext: ext || (String(mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm'),
        size: blob.size || 0,
        native: false
      };
      storeRecordingRef(msg, key, idbRef);
      var rec2 = recFromRef(idbRef, key);
      rec2.blob = blob;
      rec2.url = URL.createObjectURL(blob);
      return { rec: rec2, persisted: true };
    } catch (e) {
      // Last resort: session-only object URL (still visible until the app closes).
      var tmp = { url: URL.createObjectURL(blob), mime: mime, ext: ext, name: name, native: false, ephemeral: true };
      return { rec: tmp, persisted: false };
    }
  }
  // Fill in a video element whose recording lives only in IndexedDB (browser PWA restart).
  function hydrateRecording(rec, v) {
    if (!rec || rec.url || !rec.id || !/^[a-z0-9]{2,64}$/.test(String(rec.id))) return;
    idbGet(recordingIdbKey(rec.id)).then(function (blob) {
      if (!blob || !blob.size) return;
      rec.blob = blob;
      rec.url = URL.createObjectURL(blob);
      try { if (v) v.src = rec.url; } catch (e) {}
    });
  }
  async function recordingBlob(rec) {
    if (rec.blob && rec.blob.size) return rec.blob;
    if (rec.nativeId) {
      var res = await fetchTimed(rec.url, { method: 'GET', cache: 'no-store' }, null, 120000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var b = await res.blob();
      if (!b.size) throw new Error('empty file');
      rec.blob = b;
      return b;
    }
    if (rec.id) {
      var stored = await idbGet(recordingIdbKey(rec.id));
      if (stored && stored.size) { rec.blob = stored; return stored; }
    }
    if (rec.url) {
      var res2 = await fetchTimed(rec.url, { method: 'GET', cache: 'no-store' }, null, 120000);
      if (!res2.ok) throw new Error('HTTP ' + res2.status);
      return await res2.blob();
    }
    throw new Error('recording not available');
  }
  // Save a persisted recording: native attachDir copy goes straight to Downloads via
  // OciNative.saveAttachment; IDB/object URL goes through saveBlob.
  async function saveRecording(rec) {
    if (rec.nativeId) {
      var n = native();
      if (n && typeof n.saveAttachment === 'function') {
        var where = '';
        try { where = n.saveAttachment(rec.nativeId, rec.name, rec.mime); } catch (e) {}
        if (where) { toast('Saved ' + rec.name + ' to ' + where); return true; }
      }
    }
    try {
      var blob = await recordingBlob(rec);
      var ok = await saveBlob(rec.name, rec.mime, blob);
      if (ok) toast('Saved ' + rec.name);
      return !!ok;
    } catch (e) {
      toast('Download failed: ' + shortErr(e));
      return false;
    }
  }

  function makeSiteCard(art, msg, key) {
    var card = el('div', 'artifact-card art-site-card');
    card.dataset.artKey = key;
    var head = el('div', 'art-head');
    head.innerHTML = '<span class="art-kind">🌐 Website</span><span class="art-name">' + esc(art.title) + '</span><span class="art-meta">' + fmtBytes(String(art.html || '').length) + '</span>';
    card.appendChild(head);
    var wrap = el('div', 'art-frame-wrap');
    var frame = document.createElement('iframe');
    frame.className = 'art-frame';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads allow-presentation');
    frame.setAttribute('title', art.title || 'Website preview');
    frame.srcdoc = art.html;
    wrap.appendChild(frame);
    card.appendChild(wrap);

    var actions = el('div', 'art-actions');
    actions.appendChild(button('Hide preview', function (ev) {
      var collapsed = wrap.classList.toggle('collapsed');
      ev.target.textContent = collapsed ? 'Show preview' : 'Hide preview';
    }));
    actions.appendChild(button('Open', function () {
      var f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads allow-presentation');
      f.srcdoc = art.html;
      openOverlay(art.title, f, function () {
        saveBlob(art.title, 'text/html', new Blob([art.html], { type: 'text/html;charset=utf-8' })).then(function (ok) { if (ok) toast('Saved ' + art.title); });
      });
    }));
    actions.appendChild(button('Download .html', function () {
      saveBlob(art.title, 'text/html', new Blob([art.html], { type: 'text/html;charset=utf-8' })).then(function (ok) { if (ok) toast('Saved ' + art.title + ' to Downloads'); });
    }));
    var secs = videoSecsClamp((msg.meta && msg.meta.videoSeconds) || state.settings.videoSeconds);
    var recBtn = button('Record ' + fmtDur(secs) + ' video', function () {
      startRecording(card, frame, msg, key);
    });
    recBtn.setAttribute('data-rec', '1');
    actions.appendChild(recBtn);
    card.appendChild(actions);

    var out = el('div', 'art-record-out');
    card.appendChild(out);
    var existing = findRecording(msg, key);
    if (existing) out.appendChild(buildVideoResult(existing));
    return card;
  }

  function videoElement(rec) {
    var v = document.createElement('video');
    v.className = 'art-video art-media';
    v.controls = true;
    tuneMediaForSound(v); v.playsInline = true; v.setAttribute('playsinline', '');
    v.preload = 'metadata';
    if (rec.url) v.src = rec.url;
    else hydrateRecording(rec, v);
    return v;
  }

  function buildVideoResult(rec) {
    var box = el('div', 'art-video-result');
    box.appendChild(videoElement(rec));
    var acts = el('div', 'art-actions');
    acts.appendChild(button('Download video', function () { saveRecording(rec); }));
    acts.appendChild(button('Open', function () {
      openOverlay(rec.name, videoElement(rec), function () { saveRecording(rec); });
    }));
    box.appendChild(acts);
    return box;
  }

  function makeVideoCard(art, msg, key) {
    var card = el('div', 'artifact-card art-video-card');
    card.dataset.artKey = key;
    var nm = safeName(art.name || 'video.mp4');
    var head = el('div', 'art-head');
    head.innerHTML = '<span class="art-kind">🎬 Video</span><span class="art-name">' + esc(nm) + '</span>';
    card.appendChild(head);
    var rec = { url: art.url, mime: guessMime(nm), name: nm };
    card.appendChild(videoElement(rec));
    var acts = el('div', 'art-actions');
    acts.appendChild(button('Open', function () { openOverlay(nm, videoElement(rec), function () { downloadRemote(art.url, nm, guessMime(nm)); }); }));
    acts.appendChild(button('Download', function () { downloadRemote(art.url, nm, guessMime(nm)); }));
    card.appendChild(acts);
    return card;
  }

  function makeFileCard(art, msg, key) {
    var card = el('div', 'artifact-card art-file-card');
    card.dataset.artKey = key;
    var head = el('div', 'art-head');
    head.innerHTML = '<span class="art-kind">📄 File</span><span class="art-name">' + esc(art.title) + '</span><span class="art-meta">' + esc(art.lang || '') + ' · ' + fmtBytes(String(art.code || '').length) + '</span>';
    card.appendChild(head);
    var pre = document.createElement('pre');
    pre.className = 'art-code';
    var code = String(art.code || '');
    pre.textContent = code.length > 3000 ? code.slice(0, 3000) + '\n… (' + fmtBytes(code.length) + ' total)' : code;
    card.appendChild(pre);
    var acts = el('div', 'art-actions');
    acts.appendChild(button('Copy', function () { copyText(code); }));
    acts.appendChild(button('Download', function () {
      var name = safeName(art.title);
      saveBlob(name, art.title && /\.html?$/i.test(art.title) ? 'text/html' : guessMime(name), new Blob([code], { type: (guessMime(name) || 'text/plain') + ';charset=utf-8' }))
        .then(function (ok) { if (ok) toast('Saved ' + name); });
    }));
    card.appendChild(acts);
    return card;
  }

  // ------------------------------------------------------------------ v2.7 free video studio presets
  // Built-in procedural canvas animations - the keyless equivalent of a video model: no API,
  // no quota, no account. Each preset becomes a normal website artifact card, so the regular
  // canvas recorder (streamed to the phone, 10-30 min) records and keeps the video.
  function studioDoc(title, bg, script) {
    return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title>' +
      '<style>html,body{margin:0;height:100%;overflow:hidden;background:' + bg + '}canvas{display:block;width:100vw;height:100vh}</style>' +
      '</head><body><canvas id="c"></canvas><script>\n' + script + '\n<\/script></body></html>';
  }
  var VIDEO_PRESET_SCRIPTS = {
    'neon-tunnel': 'var c=document.getElementById("c"),x=c.getContext("2d"),W=0,H=0,t=0;function rs(){W=c.width=innerWidth;H=c.height=innerHeight}addEventListener("resize",rs);rs();(function f(){t+=0.016;x.fillStyle="rgba(2,4,12,0.28)";x.fillRect(0,0,W,H);var cx=W/2,cy=H/2,R=Math.max(W,H)*0.78;for(var i=0;i<26;i++){var z=((i/26+t*0.22)%1);var r=z*z*R;var a=t*0.9+i*0.42;x.strokeStyle="hsla("+((i*14+t*70)%360)+",100%,"+(55+z*25)+"%,"+(0.85*(1-z))+")";x.lineWidth=1+z*7;x.beginPath();for(var k=0;k<=48;k++){var q=k/48*Math.PI*2;var w=1+0.16*Math.sin(q*6+a*3)*z;var px=cx+Math.cos(q)*r*w,py=cy+Math.sin(q)*r*w;if(k) x.lineTo(px,py);else x.moveTo(px,py)}x.closePath();x.stroke()}requestAnimationFrame(f)})();',
    'galaxy': 'var c=document.getElementById("c"),x=c.getContext("2d"),W=0,H=0,t=0,P=[];function rs(){W=c.width=innerWidth;H=c.height=innerHeight}addEventListener("resize",rs);rs();for(var i=0;i<900;i++){var arm=i%3,a=Math.random()*Math.PI*2,d=Math.pow(Math.random(),0.6)*Math.min(W,H)*0.46;P.push({a:a,d:d,s:0.4+Math.random()*1.8,v:0.0022+0.003/d,h:(200+i*0.13+arm*40)%360})}var rot=0;(function f(){t+=0.016;rot+=0.002;x.fillStyle="rgba(3,5,14,0.25)";x.fillRect(0,0,W,H);x.globalCompositeOperation="lighter";var cx=W/2,cy=H/2;for(var i=0;i<P.length;i++){var p=P[i];p.a+=p.v;var ang=p.a+rot*8+p.d*2.2;var rr=p.d*(1+0.12*Math.sin(t*0.8+p.d));x.fillStyle="hsla("+p.h+",95%,"+((60+25*Math.sin(p.a))+0)+"%,"+(0.35+0.5*Math.random())+")";x.beginPath();x.arc(cx+Math.cos(ang)*rr,cy+Math.sin(ang)*rr*0.56,p.s,0,Math.PI*2);x.fill()}x.globalCompositeOperation="source-over";requestAnimationFrame(f)})();',
    'plasma': 'var c=document.getElementById("c"),x=c.getContext("2d"),W=0,H=0,t=0;function rs(){W=c.width=Math.max(160,Math.floor(innerWidth/4));H=c.height=Math.max(120,Math.floor(innerHeight/4))}addEventListener("resize",rs);rs();var img=x.createImageData(W,H);(function f(){t+=0.03;var d=img.data;for(var y=0;y<H;y++){for(var z=0;z<W;z++){var u=z/W*6,v=y/H*6;var p=Math.sin(u+t)+Math.sin(v*1.3-t*0.8)+Math.sin((u+v)*0.9+t*0.6)+Math.sin(Math.sqrt(u*u+v*v)*1.4-t*1.2);var i=(y*W+z)*4;d[i]=128+127*Math.sin(p*0.9);d[i+1]=128+127*Math.sin(p*0.9+2.1);d[i+2]=128+127*Math.sin(p*0.9+4.2);d[i+3]=255}}x.putImageData(img,0,0);requestAnimationFrame(f)})();',
    'fireworks': 'var c=document.getElementById("c"),x=c.getContext("2d"),W=0,H=0,t=0,B=[];function rs(){W=c.width=innerWidth;H=c.height=innerHeight}addEventListener("resize",rs);rs();function boom(){var bx=W*(0.15+Math.random()*0.7),by=H*(0.12+Math.random()*0.4),h=Math.floor(Math.random()*360),n=70+Math.floor(Math.random()*50);for(var i=0;i<n;i++){var a=Math.random()*Math.PI*2,sp=1+Math.random()*6;B.push({x:bx,y:by,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,h:h,l:1})}}(function f(){t+=0.016;x.fillStyle="rgba(1,2,8,0.22)";x.fillRect(0,0,W,H);if(B.length<420&&Math.random()<0.045)boom();x.globalCompositeOperation="lighter";for(var i=B.length-1;i>=0;i--){var b=B[i];b.x+=b.vx;b.y+=b.vy;b.vy+=0.045;b.vx*=0.985;b.vy*=0.985;b.l-=0.008;if(b.l<=0||b.y>H+20){B.splice(i,1);continue}x.fillStyle="hsla("+b.h+",100%,65%,"+b.l+")";x.beginPath();x.arc(b.x,b.y,1.2+1.7*b.l,0,Math.PI*2);x.fill()}x.globalCompositeOperation="source-over";requestAnimationFrame(f)})();'
  };
  var VIDEO_PRESETS = [
    { key: 'neon-tunnel', label: 'Neon tunnel', title: 'neon tunnel', bg: '#02040c' },
    { key: 'galaxy', label: 'Particle galaxy', title: 'particle galaxy', bg: '#03050e' },
    { key: 'plasma', label: 'Plasma waves', title: 'plasma waves', bg: '#000000' },
    { key: 'fireworks', label: 'Fireworks', title: 'fireworks', bg: '#010208' }
  ];
  function videoPresetHtml(key) {
    for (var i = 0; i < VIDEO_PRESETS.length; i++) {
      if (VIDEO_PRESETS[i].key === key && VIDEO_PRESET_SCRIPTS[key]) return studioDoc(VIDEO_PRESETS[i].title, VIDEO_PRESETS[i].bg, VIDEO_PRESET_SCRIPTS[key]);
    }
    return '';
  }
  function launchVideoPreset(key) {
    var html = videoPresetHtml(key);
    if (!html) return;
    var preset = VIDEO_PRESETS.filter(function (p) { return p.key === key; })[0] || { key: key, label: key };
    var chat = activeChat();
    if (!chat) {
      chat = { id: uid('c'), title: 'Video studio - ' + preset.label, created: Date.now(), updated: Date.now(), messages: [] };
      state.chats.unshift(chat);
      state.activeChatId = chat.id;
    }
    var secs = videoSecsClamp(state.settings.videoSeconds);
    var msg = {
      id: uid('m'), role: 'assistant', at: Date.now(),
      text: 'Video studio preset: **' + preset.label + '**\n\n```html title=' + preset.key + '.html\n' + html + '\n```\n\nRecording ' + fmtDur(secs) + ' (streamed to the phone) - keep the app open.',
      meta: { model: 'video-studio', videoSeconds: secs }
    };
    chat.messages.push(msg);
    chat.updated = Date.now();
    saveState();
    showView('chat');
    renderChat();
    setTimeout(function () { autoRecordVideo(chat, msg); }, 700);
  }

  // ------------------------------------------------------------------ canvas video recording
  async function recordCanvas(frame, secs, hooks) {
    hooks = hooks || {};
    var doc = null;
    var win = null;
    try {
      win = frame.contentWindow || null;
      doc = frame.contentDocument || (win && win.document);
    } catch (e) {}
    if (!doc) throw new Error('preview not ready');
    var canvas = doc.querySelector('canvas');
    if (!canvas) throw new Error('this page has no <canvas> to record');
    var MR = (win && win.MediaRecorder) || window.MediaRecorder;
    if (!MR) throw new Error('MediaRecorder is not available in this WebView');
    if (typeof canvas.captureStream !== 'function') throw new Error('canvas.captureStream is not available');
    var stream = canvas.captureStream(30);
    var wanted = ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    var mime = '';
    for (var i = 0; i < wanted.length; i++) {
      try { if (MR.isTypeSupported && MR.isTypeSupported(wanted[i])) { mime = wanted[i]; break; } } catch (e) {}
    }
    var rec;
    try {
      rec = mime ? new MR(stream, { mimeType: mime, videoBitsPerSecond: VIDEO_BITRATE }) : new MR(stream, { videoBitsPerSecond: VIDEO_BITRATE });
    } catch (e) {
      try { rec = mime ? new MR(stream, { mimeType: mime }) : new MR(stream); } catch (e2) { rec = new MR(stream); }
      mime = rec.mimeType || mime || '';
    }
    var type = String(mime || rec.mimeType || 'video/webm').split(';')[0];
    var ext = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
    var baseName = (hooks.baseName || ('video-' + Date.now().toString(36))) + '.' + ext;
    // v2.7: on the phone every timeslice chunk is written straight to attachDir through
    // OciNative.recordStart/recordChunk/recordEnd - memory holds at most one ~2 s chunk even
    // for a 30-minute clip. Without the native slot (browser PWA) chunks stay in memory.
    var n = native();
    var nativeId = '';
    if (n && typeof n.recordStart === 'function') {
      try { var nid = n.recordStart(baseName, type, 'video'); if (nid) nativeId = nid; } catch (e) {}
    }
    var chunks = [];
    var writeChain = Promise.resolve();
    var writeFailed = '';
    var encodeB64 = function (blob) {
      return blob.arrayBuffer().then(function (ab) {
        var buf = new Uint8Array(ab);
        var bin = '';
        for (var o = 0; o < buf.length; o += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(o, Math.min(buf.length, o + 0x8000)));
        return btoa(bin);
      });
    };
    rec.ondataavailable = function (e) {
      var data = e && e.data;
      if (!data || !data.size) return;
      if (!nativeId) { chunks.push(data); return; }
      writeChain = writeChain.then(function () {
        if (writeFailed) return '';
        return encodeB64(data);
      }).then(function (b64) {
        if (!b64 || writeFailed) return;
        var okc = false;
        try { okc = !!n.recordChunk(nativeId, b64); } catch (err) { writeFailed = shortErr(err); return; }
        if (!okc) writeFailed = 'phone storage refused a chunk (500 MB cap or low disk)';
      }).catch(function (err) { if (!writeFailed) writeFailed = shortErr(err); });
    };
    var stopped = new Promise(function (res, rej) {
      rec.onstop = function () { res(); };
      rec.onerror = function () { rej(new Error('recorder error')); };
    });
    try { rec.start(2000); } catch (e) {
      try { rec.start(); } catch (e2) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e3) {}
        if (nativeId) { try { n.recordEnd(nativeId); } catch (e4) {} }
        throw e2;
      }
    }
    var startedAt = Date.now();
    var endAt = startedAt + secs * 1000;
    while (Date.now() < endAt && !writeFailed) {
      await sleep(Math.min(500, Math.max(40, endAt - Date.now())));
      if (hooks.onTick) { try { hooks.onTick(Math.min(secs, (Date.now() - startedAt) / 1000)); } catch (e) {} }
    }
    try { if (rec.state !== 'inactive') rec.stop(); } catch (e) {}
    await stopped;
    try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    await writeChain;
    if (writeFailed) {
      if (nativeId) { try { n.recordEnd(nativeId); } catch (e) {} }
      throw new Error(writeFailed);
    }
    if (nativeId) {
      var raw = '';
      try { raw = n.recordEnd(nativeId); } catch (e) {}
      if (!raw) throw new Error('could not finalize the video file on the phone');
      var ref = null;
      try { ref = JSON.parse(raw); } catch (e) {}
      if (!ref || !ref.id) throw new Error('video store returned no file');
      return { ref: ref, mime: ref.mime || type, ext: ext, name: ref.name || baseName, size: Number(ref.size) || 0 };
    }
    var blob = new Blob(chunks, { type: type });
    if (!blob.size) throw new Error('the recorder produced an empty file');
    return { blob: blob, mime: type, ext: ext, name: baseName, size: blob.size };
  }

  function ensurePreviewVisible(card) {
    var wrap = card.querySelector('.art-frame-wrap');
    if (wrap && wrap.classList.contains('collapsed')) {
      wrap.classList.remove('collapsed');
      var btn = card.querySelector('.art-actions button');
      if (btn) btn.textContent = 'Hide preview';
    }
  }

  async function startRecording(card, frame, msg, key) {
    var btn = card.querySelector('button[data-rec]');
    if (!btn || btn.disabled) return;
    var secs = videoSecsClamp((msg.meta && msg.meta.videoSeconds) || state.settings.videoSeconds);
    btn.disabled = true;
    var oldLabel = btn.textContent;
    btn.textContent = 'Recording...';
    var out = card.querySelector('.art-record-out');
    out.innerHTML = '';
    var prog = el('div', 'art-progress');
    prog.textContent = 'Recording 0:00 / ' + fmtClock(secs * 1000) + ' - keep the app open';
    out.appendChild(prog);
    var baseName = 'video-' + shortHash(msg.id + ':' + key + ':' + Date.now());
    try {
      ensurePreviewVisible(card);
      await sleep(420);
      var result = await recordCanvas(frame, secs, {
        baseName: baseName,
        onTick: function (elapsed) {
          prog.textContent = 'Recording ' + fmtClock(elapsed * 1000) + ' / ' + fmtClock(secs * 1000) +
            ' (' + Math.round(elapsed / Math.max(1, secs) * 100) + '%) - keep the app open';
        }
      });
      var rname = result.name || (baseName + '.' + (result.ext || 'webm'));
      prog.textContent = 'Saving video on the phone...';
      var rec, persisted;
      if (result.ref && result.ref.id) {
        // v2.7 native streaming path: the file is already in attachDir; only meta + cache change.
        var metaRef = {
          id: result.ref.id,
          name: result.ref.name || rname,
          mime: result.ref.mime || result.mime,
          ext: result.ext || (String(result.mime || '').indexOf('mp4') >= 0 ? 'mp4' : 'webm'),
          size: Number(result.ref.size) || 0,
          native: true
        };
        var prevRef = savedRecordingRef(msg, key);
        storeRecordingRef(msg, key, metaRef);
        var nRec = native();
        if (prevRef && prevRef.id && prevRef.id !== metaRef.id && nRec && nRec.removeAttachments) { try { nRec.removeAttachments(prevRef.id); } catch (e) {} }
        rec = recFromRef(metaRef, key);
        persisted = true;
      } else {
        var stored = await persistRecording(msg, key, result.blob, result.mime, result.ext, rname);
        rec = stored.rec;
        persisted = stored.persisted;
      }
      recordings.set(recordingKey(msg, key), rec);
      out.innerHTML = '';
      out.appendChild(buildVideoResult(rec));
      toast('Video ready (' + fmtClock(secs * 1000) + ' ' + (result.ext || 'webm').toUpperCase() + ')' + (persisted ? ' - kept on the phone' : ' - save it before closing the app') + ' - tap Download video to save');
    } catch (e) {
      out.innerHTML = '';
      var err = el('div', 'art-error');
      err.textContent = 'Record failed: ' + shortErr(e);
      out.appendChild(err);
    } finally {
      btn.disabled = false;
      btn.textContent = oldLabel || ('Record ' + fmtDur(secs) + ' video');
    }
  }

  async function autoRecordVideo(chat, msg) {
    if (!msg || (msg.meta && msg.meta.autoRecorded)) return;
    var segs = parseFences(msg.text || '');
    var codeIdx = 0, targetKey = '', found = false;
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (s.kind !== 'code') continue;
      if (s.closed) {
        var art = artifactFromBlock(s, codeIdx);
        if (art.type === 'site' && /<canvas\b/i.test(art.html)) { targetKey = 'a' + codeIdx; found = true; }
      }
      codeIdx++;
    }
    if (!found) return;
    msg.meta = msg.meta || {};
    msg.meta.autoRecorded = true;
    saveStateQuiet();
    var scope = messagesEl ? messagesEl.querySelector('.msg.assistant[data-mid="' + msg.id + '"]') : null;
    if (!scope) return;
    var card = scope.querySelector('.art-site-card[data-art-key="' + targetKey + '"]');
    if (!card) return;
    var frame = card.querySelector('iframe');
    if (!frame) return;
    for (var w = 0; w < 30; w++) {
      try { if (frame.contentDocument && frame.contentDocument.querySelector('canvas')) break; } catch (e) {}
      await sleep(100);
    }
    startRecording(card, frame, msg, targetKey);
  }

  // ------------------------------------------------------------------ overlays + sheets
  function openOverlay(title, node, downloadFn) {
    dom.overlayTitle.textContent = title || '';
    dom.overlayBody.innerHTML = '';
    dom.overlayBody.appendChild(node);
    overlayDownload = downloadFn || null;
    dom.overlayDownload.classList.toggle('hidden', !downloadFn);
    dom.overlay.classList.remove('hidden');
  }
  function closeOverlay() {
    try {
      var media = dom.overlayBody.querySelectorAll('video,audio');
      for (var i = 0; i < media.length; i++) { try { media[i].pause(); } catch (e) {} }
    } catch (e) {}
    dom.overlay.classList.add('hidden');
    dom.overlayBody.innerHTML = '';
    overlayDownload = null;
  }
  function openSheet(title, buildBody) {
    dom.sheetTitle.textContent = title || '';
    dom.sheetBody.innerHTML = '';
    buildBody(dom.sheetBody);
    dom.sheet.classList.remove('hidden');
  }
  function closeSheet() { dom.sheet.classList.add('hidden'); }

  function openModelSheet() {
    openSheet('Model', function (body) {
      var note = el('p', 'sheet-note');
      note.innerHTML = 'Model for this chat. <b>FREE</b> = the opencode free models and the <b>chatgpt</b> free pool (gpt-free, gpt-openai, gpt-oss, gpt-oss-20b, gpt-reasoning) - no account, no key. <b>ChatGPT Astra</b> (12 models) tries OpenCode Zen from the phone and drops to the free pool when Zen refuses. <b>DeepSeek</b> uses your DeepSeek key from Engine when saved, else Zen then the free pool. <b>Claude</b> uses your Anthropic key from Engine when saved, else the free pool. Every model answers on any phone network - the free pool plus the keyless backup engine sits behind all of them.';
      body.appendChild(note);
      providersWithModels().forEach(function (provider) {
        var head = el('div', 'pick-group'); head.textContent = provider;
        body.appendChild(head);
        var list = el('div', 'pick-list');
        modelsForProvider(provider).forEach(function (id) {
          var m = MODELS[id];
          var active = state.model === id;
          var btn = el('button', 'pick' + (active ? ' active' : ''));
          btn.type = 'button';
          btn.setAttribute('data-model', id);
          var main = el('div', 'pick-main');
          var nm = el('div', 'pick-name'); nm.textContent = m.label;
          var sb = el('div', 'pick-sub'); sb.textContent = modelSub(m);
          main.appendChild(nm); main.appendChild(sb);
          btn.appendChild(main);
          if (m.free) { var tag = el('span', 'pick-tag'); tag.textContent = 'FREE'; btn.appendChild(tag); }
          if (active) { var chk = el('span', 'pick-check'); chk.setAttribute('aria-label', 'Current'); chk.textContent = '\u2713'; btn.appendChild(chk); }
          btn.addEventListener('click', function () { chooseModel(id); });
          list.appendChild(btn);
        });
        body.appendChild(list);
      });
    });
  }

  function chooseModel(id) {
    if (!MODELS[id]) return;
    state.model = id;
    saveState();
    closeSheet();
    renderModelChip();
    updateComposer();
    var chat = activeChat();
    if (chat) {
      dom.chatTitle.textContent = chat.title || 'New chat';
      dom.chatSub.textContent = 'build \u00b7 ' + modelLabel(state.model);
    }
    toast('Model: ' + modelLabel(id));
  }

  function openAgentSheet() {
    openSheet('Agent', function (body) {
      var note = el('p', 'sheet-note');
      note.innerHTML = 'Agent for this chat. Standalone runs the <b>build</b> agent - it answers directly on the phone and renders anything you emit (images, websites, videos, files) as artifact cards you can save.';
      body.appendChild(note);
      var list = el('div', 'pick-list');
      var btn = el('button', 'pick active'); btn.type = 'button';
      var main = el('div', 'pick-main');
      var nm = el('div', 'pick-name'); nm.textContent = 'build';
      var sb = el('div', 'pick-sub'); sb.textContent = 'primary \u00b7 on this phone';
      var desc = el('div', 'pick-desc'); desc.textContent = 'Writes the reply, builds websites and records canvas videos right in the chat.';
      main.appendChild(nm); main.appendChild(sb); main.appendChild(desc);
      btn.appendChild(main);
      var chk = el('span', 'pick-check'); chk.setAttribute('aria-label', 'Current'); chk.textContent = '\u2713';
      btn.appendChild(chk);
      btn.addEventListener('click', function () { closeSheet(); toast('Agent: build'); });
      list.appendChild(btn); body.appendChild(list);
    });
  }

  function chatTranscript(chat) {
    var lines = [];
    for (var i = 0; i < chat.messages.length; i++) {
      var m = chat.messages[i];
      if (m.role === 'user') {
        var ut = String(m.text || '');
        var uatts = Array.isArray(m.attachments) ? m.attachments : [];
        if (uatts.length) {
          var names = [];
          for (var ai = 0; ai < uatts.length; ai++) if (uatts[ai] && uatts[ai].name) names.push(uatts[ai].name);
          if (names.length) ut = (ut ? ut + ' ' : '') + '[attachments: ' + names.join(', ') + ']';
        }
        lines.push('You: ' + ut);
      }
      else lines.push('OpenCode (' + modelLabel(m.meta && m.meta.model ? m.meta.model : state.model) + '): ' + String(m.text || ''));
    }
    return lines.join('\n\n');
  }

  function openChatMenu() {
    var chat = activeChat();
    if (!chat) return;
    openSheet('Chat', function (body) {
      var list = el('div', 'menu-list');
      var copy = el('button', 'menu-item'); copy.type = 'button'; copy.textContent = 'Copy chat';
      copy.addEventListener('click', function () { closeSheet(); copyText(chatTranscript(chat)); });
      list.appendChild(copy);
      var del = el('button', 'menu-item danger'); del.type = 'button'; del.textContent = 'Delete chat';
      del.addEventListener('click', function () { closeSheet(); deleteChat(chat.id); });
      list.appendChild(del);
      body.appendChild(list);
    });
  }

  // ------------------------------------------------------------------ engine view
  function appInfo() {
    var n = native();
    try { if (n && n.info) return String(n.info()); } catch (e) {}
    return 'browser';
  }

  // ------------------------------------------------------------------ bridge status + IP rotation UI (v2.6)
  function stopBridgePoll() {
    if (bridgePollTimer) { clearInterval(bridgePollTimer); bridgePollTimer = 0; }
  }
  function bridgeEveryLabel(sec) {
    var n = Number(sec) || 0;
    if (!n) return 'off';
    if (n % 3600 === 0) return (n / 3600) + 'h';
    if (n % 60 === 0) return (n / 60) + 'm';
    return n + 's';
  }
  async function refreshBridgeStatus() {
    var box = document.getElementById('bridgeStatus');
    if (!box) return;
    if (!bridgeConfigured()) {
      box.className = 'card-status';
      box.textContent = 'Not connected - images fetch directly from this phone (free tier: 1 image every 45 s per network). Enter the bridge URL and pair code to route images through its rotating exit.';
      return;
    }
    try {
      var res = await bridgeFetch('/api/state', { timeout: 9000 });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var env = await res.json();
      // /api/state answers { ok, state: {...} } - the flat fields (ip, mode, rotations, autoRotate*) sit under .state.
      var st = (env && env.state) ? env.state : (env || {});
      window.__ociBridgeState = st;
      var bits = [];
      if (st.ip) bits.push('exit IP ' + st.ip + (st.loc ? ' (' + st.loc + ')' : ''));
      bits.push('mode ' + (st.mode || '?'));
      bits.push('rotations ' + (Number(st.rotations) || 0));
      bits.push('auto-rotate ' + (st.autoRotate ? 'on' : 'off') + (Number(st.autoRotateEverySec) > 0 ? ' every ' + bridgeEveryLabel(st.autoRotateEverySec) : ''));
      if (Number(st.imageCount) > 0) bits.push('images ' + st.imageCount);
      if (st.busy) bits.push('busy: ' + st.busy);
      box.className = 'card-status ok';
      box.textContent = 'Bridge connected - ' + bits.join(' · ');
      var auto = document.getElementById('bridgeAuto');
      if (auto) auto.checked = !!st.autoRotate;
      var every = document.getElementById('bridgeEvery');
      if (every) {
        var want = String(Number(st.autoRotateEverySec) || 0);
        var found = false;
        for (var i = 0; i < every.options.length; i++) if (every.options[i].value === want) { found = true; break; }
        if (!found) {
          var opt = document.createElement('option');
          opt.value = want; opt.textContent = 'every ' + bridgeEveryLabel(want);
          every.appendChild(opt);
        }
        every.value = want;
      }
    } catch (e) {
      box.className = 'card-status';
      box.textContent = 'Bridge unreachable: ' + shortErr(e) + ' - images fall back to this phone connection.';
    }
  }
  async function rotateBridgeNow(btn) {
    if (!bridgeConfigured()) { toast('Save the bridge URL and pair code first'); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'Rotating IP…'; }
    try {
      var res = await bridgeFetch('/api/rotate', { method: 'POST', timeout: 180000 });
      var obj = null;
      try { obj = await res.json(); } catch (e) {}
      if (res.ok && obj && obj.ok) {
        toast('IP rotated' + (obj.ip ? ' - new exit ' + obj.ip + (obj.loc ? ' (' + obj.loc + ')' : '') : ''));
      } else {
        toast('Rotate failed: ' + ((obj && (obj.message || obj.error)) || ('HTTP ' + res.status)));
      }
    } catch (e) {
      toast('Rotate failed: ' + shortErr(e));
    }
    if (btn) { btn.disabled = false; btn.textContent = 'Rotate IP now'; }
    await refreshBridgeStatus();
  }
  async function pushBridgeAuto() {
    if (!bridgeConfigured()) return;
    var auto = document.getElementById('bridgeAuto');
    var every = document.getElementById('bridgeEvery');
    var everyVal = every ? Number(every.value) || 0 : 0;
    var body = { value: everyVal > 0 ? true : !!(auto && auto.checked), everySec: everyVal };
    try {
      var res = await bridgeFetch('/api/auto', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        timeout: 15000
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var obj = await res.json();
      toast('Auto-rotate ' + (obj.autoRotate ? 'on' : 'off') + (Number(obj.autoRotateEverySec) > 0 ? ' every ' + bridgeEveryLabel(obj.autoRotateEverySec) : ''));
    } catch (e) {
      toast('Auto-rotate update failed: ' + shortErr(e));
    }
    await refreshBridgeStatus();
  }

  // ------------------------------------------------------------------ v2.7 theme (dark black / light)
  function currentTheme() {
    return (state && state.settings && state.settings.theme === 'light') ? 'light' : 'dark';
  }
  function applyTheme() {
    var theme = currentTheme();
    try {
      if (typeof document === 'undefined' || !document.documentElement) return;
      document.documentElement.setAttribute('data-theme', theme);
      var meta = document.getElementById('themeColor');
      if (meta) meta.setAttribute('content', theme === 'light' ? '#f2f5fb' : '#000000');
      var tb = document.getElementById('themeBtn');
      if (tb) {
        tb.innerHTML = theme === 'light' ? '&#9790;' : '&#9788;';
        tb.setAttribute('aria-label', theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme');
        tb.setAttribute('title', theme === 'light' ? 'Switch to dark (black) theme' : 'Switch to light theme');
      }
    } catch (e) {}
  }
  function toggleTheme() {
    state.settings.theme = currentTheme() === 'light' ? 'dark' : 'light';
    applyTheme();
    saveState();
    toast(state.settings.theme === 'light' ? 'Light theme' : 'Dark theme (black)');
    try { if (dom.engine && !dom.viewEngine.classList.contains('hidden')) renderEngine(); } catch (e) {}
  }
  function setTheme(theme) {
    state.settings.theme = theme === 'light' ? 'light' : 'dark';
    applyTheme();
    saveState();
    try { if (dom.engine) renderEngine(); } catch (e) {}
  }

  function renderEngine() {
    if (!dom.engine) return;
    stopBridgePoll();
    var s = state.settings;
    var online = (typeof navigator === 'undefined' || navigator.onLine !== false);
    var secsOpts = [600, 900, 1200, 1800].map(function (n) { return '<option value="' + n + '"' + (Number(s.videoSeconds) === n ? ' selected' : '') + '>' + fmtDur(n) + (n === VIDEO_DEFAULT_SECONDS ? ' (default)' : '') + '</option>'; }).join('');
    var presetBtns = VIDEO_PRESETS.map(function (p) { return '<button class="btn" type="button" data-vpreset="' + p.key + '">' + esc(p.label) + '</button>'; }).join('');
    var bstate = window.__ociBridgeState || {};
    var bridgeAutoNow = !!bstate.autoRotate;
    var bridgeEveryNow = Number(bstate.autoRotateEverySec) || 0;
    var everyChoices = [0, 60, 300, 900, 1800, 3600];
    if (bridgeEveryNow && everyChoices.indexOf(bridgeEveryNow) < 0) everyChoices.push(bridgeEveryNow);
    everyChoices.sort(function (a, b) { return a - b; });
    var everyOpts = everyChoices.map(function (n) {
      return '<option value="' + n + '"' + (n === bridgeEveryNow ? ' selected' : '') + '>' + (n ? 'every ' + bridgeEveryLabel(n) : 'off') + '</option>';
    }).join('');
    var imgModeLabel = s.pollinationsKey ? 'flux · API key saved' : (bridgeConfigured() ? 'flux · via bridge, IP rotates' : 'flux · keyless (1 / 45 s per network)');
    dom.engine.innerHTML = '' +
      '<div class="card">' +
        '<div class="card-title">Standalone engine</div>' +
        '<div class="card-sub">Runs inside this app on the phone - no laptop, no bridge, no account needed.</div>' +
        '<div class="kv"><span>Network</span><b>' + (online ? 'online' : 'offline') + '</b></div>' +
        '<div class="kv"><span>Chat model</span><b>' + esc(modelLabel(state.model)) + '</b></div>' +
        '<div class="kv"><span>Models</span><b>31 + Custom API</b></div>' +
        '<div class="kv"><span>Voice input</span><b>mic enabled</b></div>' +
        '<div class="kv"><span>Chats on phone</span><b>' + state.chats.length + '</b></div>' +
        '<div class="kv"><span>Routing</span><b>31 models · free pool + Zen</b></div>' +
        '<div class="kv"><span>Text pool</span><b>openai-fast · unlimited</b></div>' +
        '<div class="kv"><span>Images</span><b>' + esc(imgModeLabel) + '</b></div>' +
        '<div class="kv"><span>Video</span><b>recorded here from canvas 10-30 min, kept on the phone</b></div>' +
        '<div class="kv"><span>Theme</span><b>' + (s.theme === 'light' ? 'light' : 'dark (black)') + '</b></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Appearance</div>' +
        '<div class="card-sub">Dark is true black (#000, OLED-friendly). Light is a bright theme with dark text. The sun/moon button in the top bar toggles it from anywhere.</div>' +
        '<div class="row">' +
          '<button id="themeDarkBtn" class="btn' + (s.theme !== 'light' ? ' primary' : '') + '" type="button">Dark (black)</button>' +
          '<button id="themeLightBtn" class="btn' + (s.theme === 'light' ? ' primary' : '') + '" type="button">Light</button>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Claude - Anthropic API key</div>' +
        '<div class="card-sub">With a key saved, Claude Opus 5.6 / Sonnet 5.5 / Haiku 5.5 call Anthropic directly from the phone. With no key (or a rejected key) they answer through the free pool.</div>' +
        '<label class="field-label" for="setAnthropicKey">API key</label>' +
        '<input id="setAnthropicKey" class="field" type="password" placeholder="sk-ant-…" autocomplete="off" spellcheck="false" value="' + esc(s.anthropicKey || '') + '">' +
        '<div class="row"><button id="saveAnthropic" class="btn primary" type="button">Save key</button><button id="clearAnthropic" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.anthropicKey ? ' ok' : '') + '" id="anthropicStatus">' + (s.anthropicKey ? 'Key saved - Claude models call Anthropic directly.' : 'No key - Claude models use the free pool (text).') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">DeepSeek - API key</div>' +
        '<div class="card-sub">With a key saved, DeepSeek V4.1 Flash / V4 Pro call api.deepseek.com from the phone. With no key (or a rejected key) they try OpenCode Zen first, then the free pool.</div>' +
        '<label class="field-label" for="setDeepseekKey">API key</label>' +
        '<input id="setDeepseekKey" class="field" type="password" placeholder="sk-…" autocomplete="off" spellcheck="false" value="' + esc(s.deepseekKey || '') + '">' +
        '<div class="row"><button id="saveDeepseek" class="btn primary" type="button">Save key</button><button id="clearDeepseek" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.deepseekKey ? ' ok' : '') + '" id="deepseekStatus">' + (s.deepseekKey ? 'Key saved - DeepSeek models call DeepSeek directly.' : 'No key - DeepSeek models try Zen, then the free pool.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">OpenCode Zen - API key (optional)</div>' +
        '<div class="card-sub">The non-free models (ChatGPT 6.3 Astra, GPT-6, Sol, DeepSeek V4 Pro...) ask opencode.ai/zen through the app\'s native bridge, so WebView CORS never blocks them. With no key the app sends the keyless public bearer (free Zen models) and falls back to the free pool. With a Zen API key saved, your key is tried first for every Zen model and the public bearer is still kept as the fallback.</div>' +
        '<label class="field-label" for="setZenKey">Zen API key</label>' +
        '<input id="setZenKey" class="field" type="password" placeholder="Zen API key" autocomplete="off" spellcheck="false" value="' + esc(s.zenKey || '') + '">' +
        '<div class="row"><button id="saveZenKey" class="btn primary" type="button">Save key</button><button id="clearZenKey" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.zenKey ? ' ok' : '') + '" id="zenStatus">' + (s.zenKey ? 'Key saved - Zen models use your key first, then the public bearer.' : 'No key - free Zen models use the public bearer; paid models fall back to the free pool.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Custom OpenAI-compatible API</div>' +
        '<div class="card-sub">Any endpoint that speaks POST /chat/completions (OpenAI, Groq, OpenRouter, local servers reachable from the phone).</div>' +
        '<label class="field-label" for="setCustomBase">Base URL</label>' +
        '<input id="setCustomBase" class="field" type="url" placeholder="https://api.openai.com/v1" autocomplete="off" spellcheck="false" value="' + esc(s.customBase || '') + '">' +
        '<label class="field-label" for="setCustomKey">API key (optional)</label>' +
        '<input id="setCustomKey" class="field" type="password" placeholder="sk-…" autocomplete="off" spellcheck="false" value="' + esc(s.customKey || '') + '">' +
        '<label class="field-label" for="setCustomModel">Model</label>' +
        '<input id="setCustomModel" class="field" type="text" placeholder="gpt-5" autocomplete="off" spellcheck="false" value="' + esc(s.customModel || '') + '">' +
        '<div class="row"><button id="saveCustom" class="btn primary" type="button">Save endpoint</button></div>' +
        '<div class="card-status" id="customStatus">' + (s.customBase && s.customModel ? 'Endpoint saved - pick "Custom API" in the model list.' : 'Not configured yet.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Images - Pollinations API key (optional)</div>' +
        '<div class="card-sub">Keyless Pollinations allows 1 image every 45 seconds per network IP (HTTP 402, then it works again). With a bridge connected the app rotates its exit IP instead. With your own Pollinations key saved (enter.pollinations.ai), images call gen.pollinations.ai with your key and skip the free limit.</div>' +
        '<label class="field-label" for="setPollinationsKey">API key</label>' +
        '<input id="setPollinationsKey" class="field" type="password" placeholder="pk_… (optional)" autocomplete="off" spellcheck="false" value="' + esc(s.pollinationsKey || '') + '">' +
        '<div class="row"><button id="savePollKey" class="btn primary" type="button">Save key</button><button id="clearPollKey" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.pollinationsKey ? ' ok' : '') + '">' + (s.pollinationsKey ? 'Key saved - generated images use gen.pollinations.ai.' : 'No key - generated images use the free tier (1 image / 45 s per network).') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Video recording - 10 to 30 minutes</div>' +
        '<div class="card-sub">Website and studio cards record the page\'s &lt;canvas&gt; animation for the chosen length (10, 15, 20 or 30 minutes; MP4 when the WebView supports it, otherwise WebM). On the phone every 2-second chunk streams straight into app storage, so 30 minutes never sits in memory. The result is shown inline, kept on the phone and saved to Downloads.</div>' +
        '<label class="field-label" for="setVideoSecs">Length</label>' +
        '<select id="setVideoSecs" class="field">' + secsOpts + '</select>' +
        '<label class="field-label">Free video studio presets (no model, no API key)</label>' +
        '<div class="row" id="videoPresets">' + presetBtns + '</div>' +
        '<div class="card-status">Free video creation: tap a preset to render and record it right now, or ask any free chat model for a video/animation - it writes the canvas animation and the app records it for the length above. Keyless AI video generators are not reachable (all probed services require a paid key), so these built-in procedural templates are the free video models here.</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Bridge server - image proxy + IP rotation (optional)</div>' +
        '<div class="card-sub">The bridge (OpenCode-Infinite-Mobile server on your laptop or any always-on machine) gives you the full engine and a rotating WARP exit IP. When connected, generated images are fetched through the bridge: the bridge rotates its exit IP automatically whenever Pollinations answers 402 free-limit, so the 45-second limit disappears. Paste the bridge link (the <b>#k=</b> link fills the pair code automatically) and tap Save.</div>' +
        '<label class="field-label" for="setBridgeBase">Bridge URL</label>' +
        '<input id="setBridgeBase" class="field" type="url" placeholder="https://….trycloudflare.com" autocomplete="off" spellcheck="false" value="' + esc(s.bridgeBase || '') + '">' +
        '<label class="field-label" for="setBridgeCode">Pair code</label>' +
        '<input id="setBridgeCode" class="field" type="text" inputmode="numeric" placeholder="6-digit pair code" autocomplete="off" spellcheck="false" value="' + esc(s.bridgeCode || '') + '">' +
        '<div class="row"><button id="saveBridgeBtn" class="btn primary" type="button">Save bridge</button><button id="clearBridgeBtn" class="btn" type="button">Clear</button></div>' +
        '<div class="card-status" id="bridgeStatus">' + (bridgeConfigured() ? 'Checking bridge…' : 'Not connected - images fetch directly from this phone (free tier: 1 image every 45 s per network).') + '</div>' +
        '<label class="field-label" for="bridgeAuto">Auto-rotate on the Pollinations free limit</label>' +
        '<label class="row" style="gap:8px;align-items:center;margin-bottom:8px"><input id="bridgeAuto" type="checkbox"' + (bridgeAutoNow ? ' checked' : '') + '><span>Rotate the bridge exit IP automatically when a free limit answers</span></label>' +
        '<label class="field-label" for="bridgeEvery">Automatic IP change on a timer</label>' +
        '<select id="bridgeEvery" class="field">' + everyOpts + '</select>' +
        '<div class="row"><button id="rotateIpBtn" class="btn primary" type="button">Rotate IP now</button></div>' +
        '<div class="row"><button id="openBridgeBtn" class="btn" type="button">Laptop bridge links…</button></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Data on this phone</div>' +
        '<div class="card-sub">Chats and settings live in this app. Created files go to the phone\'s Downloads folder.</div>' +
        '<div class="row"><button id="clearAllBtn" class="btn danger" type="button">Clear all chats</button></div>' +
      '</div>' +
      '<div class="about">OpenCode Infinite ' + APP_VERSION + ' · standalone · ' + esc(appInfo()) + '</div>';

    var $ = function (id) { return document.getElementById(id); };
    $('saveAnthropic').addEventListener('click', function () {
      state.settings.anthropicKey = String($('setAnthropicKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.anthropicKey ? 'Claude key saved' : 'Claude key removed');
    });
    $('clearAnthropic').addEventListener('click', function () {
      state.settings.anthropicKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('Claude key removed - Claude models now use the free pool');
    });
    $('saveDeepseek').addEventListener('click', function () {
      state.settings.deepseekKey = String($('setDeepseekKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.deepseekKey ? 'DeepSeek key saved' : 'DeepSeek key removed');
    });
    $('clearDeepseek').addEventListener('click', function () {
      state.settings.deepseekKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('DeepSeek key removed - DeepSeek models now try Zen, then the free pool');
    });
    $('saveZenKey').addEventListener('click', function () {
      state.settings.zenKey = String($('setZenKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.zenKey ? 'Zen key saved - tried first for every Zen model' : 'Zen key removed - keyless public bearer only');
    });
    $('clearZenKey').addEventListener('click', function () {
      state.settings.zenKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('Zen key removed - keyless public bearer only');
    });
    $('themeDarkBtn').addEventListener('click', function () { setTheme('dark'); });
    $('themeLightBtn').addEventListener('click', function () { setTheme('light'); });
    var vpWrap = $('videoPresets');
    if (vpWrap) {
      var vpBtns = vpWrap.querySelectorAll('button[data-vpreset]');
      for (var vi = 0; vi < vpBtns.length; vi++) {
        (function (b) { b.addEventListener('click', function () { launchVideoPreset(b.getAttribute('data-vpreset')); }); })(vpBtns[vi]);
      }
    }
    $('saveCustom').addEventListener('click', function () {
      var base = String($('setCustomBase').value || '').trim();
      if (base && !/^https?:\/\//i.test(base)) base = 'https://' + base;
      state.settings.customBase = base;
      state.settings.customKey = String($('setCustomKey').value || '').trim();
      state.settings.customModel = String($('setCustomModel').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.customBase && state.settings.customModel ? 'Custom endpoint saved' : 'Custom endpoint cleared');
    });
    $('setVideoSecs').addEventListener('change', function () {
      state.settings.videoSeconds = videoSecsClamp($('setVideoSecs').value);
      saveState();
      toast('Video length: ' + fmtDur(state.settings.videoSeconds));
    });
    $('savePollKey').addEventListener('click', function () {
      state.settings.pollinationsKey = String($('setPollinationsKey').value || '').trim();
      saveState();
      renderEngine();
      toast(state.settings.pollinationsKey ? 'Pollinations key saved - images use gen.pollinations.ai' : 'Pollinations key removed - back to the free tier');
    });
    $('clearPollKey').addEventListener('click', function () {
      state.settings.pollinationsKey = '';
      saveState();
      renderEngine();
      toast('Pollinations key removed - back to the free tier');
    });
    $('saveBridgeBtn').addEventListener('click', function () {
      var rawBase = String($('setBridgeBase').value || '').trim();
      var rawCode = String($('setBridgeCode').value || '').trim();
      // Pasting the app link (https://host/#k=123456) fills the pair code automatically.
      var km = /[?#&]k=([^&#\s]+)/.exec(rawBase);
      if (km) {
        if (!rawCode) rawCode = decodeURIComponent(km[1]);
        rawBase = rawBase.split(/[?#]/)[0];
      }
      if (rawBase && !/^https?:\/\//i.test(rawBase)) rawBase = 'https://' + rawBase;
      rawBase = rawBase.replace(/\/+$/, '');
      if (rawBase && !/^https?:\/\/[^\s\/?#]+/i.test(rawBase)) rawBase = '';
      rawCode = rawCode.replace(/\s+/g, '');
      state.settings.bridgeBase = rawBase;
      state.settings.bridgeCode = rawCode;
      saveState();
      renderEngine();
      toast(bridgeConfigured() ? 'Bridge saved - images now route through its rotating exit' : 'Enter both the bridge URL and the pair code');
    });
    $('clearBridgeBtn').addEventListener('click', function () {
      state.settings.bridgeBase = '';
      state.settings.bridgeCode = '';
      saveState();
      renderEngine();
      toast('Bridge cleared - standalone only');
    });
    $('rotateIpBtn').addEventListener('click', function (ev) { rotateBridgeNow(ev.target); });
    $('bridgeAuto').addEventListener('change', function () { pushBridgeAuto(); });
    $('bridgeEvery').addEventListener('change', function () { pushBridgeAuto(); });
    $('openBridgeBtn').addEventListener('click', function () {
      var n = native();
      if (n && n.openBridge) { try { n.openBridge(); return; } catch (e) {} }
      toast('Laptop bridge menu is available inside the Android app');
    });
    $('clearAllBtn').addEventListener('click', function (ev) {
      var btn = ev.target;
      var now = Date.now();
      if (now - clearConfirmAt > 3500) {
        clearConfirmAt = now;
        btn.textContent = 'Tap again to clear everything';
        return;
      }
      clearConfirmAt = 0;
      state.chats = [];
      state.activeChatId = null;
      recordings.clear();
      imageSeeds.clear();
      imageJobs.clear();
      imageBlobs.forEach(function (v) { try { if (v && v.objUrl) URL.revokeObjectURL(v.objUrl); } catch (e) {} });
      imageBlobs.clear();
      var nClr = native();
      if (nClr && nClr.clearAttachments) { try { nClr.clearAttachments(); } catch (e) {} }
      saveState();
      renderEngine();
      toast('All chats cleared');
    });
    if (bridgeConfigured()) {
      refreshBridgeStatus();
      bridgePollTimer = setInterval(refreshBridgeStatus, 6000);
    }
  }

  // ------------------------------------------------------------------ composer + send flow
  function autoGrowPrompt() {
    var p = dom.prompt;
    if (!p) return;
    p.style.height = 'auto';
    p.style.height = Math.min(150, Math.max(42, p.scrollHeight)) + 'px';
  }

  function schedulePendingRender(assistant) {
    if (rafPending) return;
    var raf = (typeof window !== 'undefined' && window.requestAnimationFrame) ? window.requestAnimationFrame.bind(window) : function (cb) { return setTimeout(cb, 40); };
    rafPending = raf(function () { rafPending = null; updatePendingBubble(assistant); });
  }

  function nearBottom() {
    if (!messagesEl) return true;
    return messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < 160;
  }

  function updatePendingBubble(assistant) {
    if (!messagesEl) return;
    var stick = nearBottom();
    var b = messagesEl.querySelector('.bubble[data-mid="' + assistant.id + '"]');
    if (b) {
      var st = b.querySelector('.stream-text');
      if (st) st.textContent = assistant.text || '';
      var ss = b.querySelector('.stream-status');
      if (ss) ss.textContent = assistant.status || (assistant.text ? 'Writing…' : 'Thinking…');
    }
    if (stick) messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function baseModel() { return MODELS[state.model] || MODELS['gpt-free']; }

  async function sendMessage(rawText, presetAtts) {
    if (busy) return;
    if (attachBatch || pendingAttachments.some(function (a) { return a.state !== 'ready'; })) {
      toast('Still reading the attachment - one moment, then send');
      return;
    }
    var text = String(rawText != null ? rawText : (dom.prompt ? dom.prompt.value : '')).trim();
    var staged = Array.isArray(presetAtts) ? presetAtts.slice() : pendingAttachments.slice();
    if (!text && !staged.length) return;
    var chat = activeChat();
    if (!chat) {
      chat = { id: uid('c'), title: 'New chat', created: Date.now(), updated: Date.now(), messages: [] };
      state.chats.unshift(chat);
      state.activeChatId = chat.id;
    }
    if (dom.prompt) { dom.prompt.value = ''; autoGrowPrompt(); }
    if (!chat.messages.length || chat.title === 'New chat') {
      var titleSeed = text || (staged[0] && staged[0].name) || 'Attachment';
      chat.title = truncate(titleSeed.replace(/\s+/g, ' '), 52);
    }
    if (!Array.isArray(presetAtts)) {
      pendingAttachments = [];
      renderTray();
      updateAttachUi();
    }
    var storedAtts = staged.map(normalizeAttachment).filter(Boolean);
    var userMsg = { id: uid('m'), role: 'user', text: text, at: Date.now() };
    if (storedAtts.length) userMsg.attachments = storedAtts;
    chat.messages.push(userMsg);
    chat.updated = Date.now();
    var assistant = { id: uid('m'), role: 'assistant', text: '', at: Date.now(), pending: true, status: 'Thinking…', meta: { model: state.model } };
    chat.messages.push(assistant);
    saveStateQuiet();

    busy = true;
    abortCtl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    state.abort = abortCtl;
    updateComposer();
    updateAttachUi();
    showView('chat');
    renderChat();
    renderNet();

    var wantImage = detectImageIntent(text);
    var wantVideo = detectVideoIntent(text);
    assistant.meta.wantImage = wantImage;
    assistant.meta.wantVideo = wantVideo;
    if (wantVideo) {
      // "30 minute video" / "15 min" / "900 seconds" -> clamped to the 10-30 minute range.
      var minMatch = /(\d+)\s*(?:m\b|mins?\b|minutes?\b)/i.exec(text);
      var secMatch = /(\d+)\s*(?:s\b|secs?\b|seconds?\b)/i.exec(text);
      var reqSecs = 0;
      if (minMatch) reqSecs = Number(minMatch[1]) * 60;
      else if (secMatch) reqSecs = Number(secMatch[1]);
      if (reqSecs > 0) assistant.meta.videoSeconds = clamp(reqSecs, VIDEO_MIN_SECONDS, VIDEO_MAX_SECONDS);
    }

    try {
      await ensureMessageVision(userMsg);
      await streamReply(chat, assistant, { wantImage: wantImage, wantVideo: wantVideo });
      if (wantImage && !hasImageArtifact(assistant.text) && !hasVisualAttachment(userMsg)) {
        var prompt = extractImagePrompt(text);
        assistant.text = (assistant.text || '').trim();
        assistant.text = (assistant.text ? assistant.text + '\n\n' : '') + '```image\nprompt: ' + prompt.replace(/\n+/g, ' ') + '\n```';
      }
    } catch (e) {
      if (e && e.name === 'AbortError') {
        if (!assistant.text) assistant.error = 'Stopped before the reply arrived. Tap Retry to ask again.';
      } else {
        assistant.error = shortErr(e) || 'Request failed';
      }
    } finally {
      assistant.pending = false;
      assistant.status = '';
      busy = false;
      abortCtl = null;
      state.abort = null;
      chat.updated = Date.now();
      saveState();
      updateComposer();
      updateAttachUi();
      renderChat();
      renderNet();
      if (wantVideo && !assistant.error) {
        setTimeout(function () { autoRecordVideo(chat, assistant); }, 350);
      }
    }
  }

  function retryMessage(failedMsg) {
    if (busy) return;
    var chat = activeChat();
    if (!chat) return;
    var idx = chat.messages.indexOf(failedMsg);
    if (idx < 0) return;
    var lastUser = null;
    for (var i = idx - 1; i >= 0; i--) {
      if (chat.messages[i].role === 'user') { lastUser = chat.messages[i]; break; }
    }
    chat.messages.splice(idx, 1);
    if (!lastUser) { saveState(); renderChat(); return; }
    var ui = chat.messages.indexOf(lastUser);
    if (ui >= 0) chat.messages.splice(ui, 1);
    var text = lastUser.text;
    var atts = Array.isArray(lastUser.attachments) ? lastUser.attachments.slice() : [];
    saveStateQuiet();
    renderChat();
    sendMessage(text, atts);
  }

  function toggleSend() {
    if (busy) {
      if (abortCtl) { try { abortCtl.abort(); } catch (e) {} }
      return;
    }
    sendMessage();
  }

  // ------------------------------------------------------------------ voice input (mic)
  // APK: OciNative.sttStart runs Android SpeechRecognizer and streams text back into the
  // prompt (window.__ociStt* callbacks from MainActivity). Browser: Web Speech API when
  // present. Phones without a speech service: OciNative voice-note recorder saved to Downloads.
  var voice = { active: false, mode: '', base: '', partial: '', starting: false, startedAt: 0, timer: 0, failsafe: 0, rec: null };
  var VOICE_HINT_DEFAULT = '';

  function nativeSttAvailable() {
    var n = native();
    try { return Boolean(n && typeof n.sttStart === 'function' && typeof n.sttAvailable === 'function' && n.sttAvailable()); }
    catch (e) { return false; }
  }
  function nativeVoiceAvailable() {
    var n = native();
    try { return Boolean(n && typeof n.voiceStart === 'function'); } catch (e) { return false; }
  }
  function webSttCtor() {
    return (typeof window !== 'undefined') ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;
  }
  function voiceSupported() { return nativeSttAvailable() || nativeVoiceAvailable() || Boolean(webSttCtor()); }

  function setMicUi() {
    var btn = dom.micBtn;
    if (!btn) return;
    btn.classList.toggle('listening', Boolean(voice.active));
    btn.classList.toggle('busy', Boolean(voice.starting));
    btn.setAttribute('aria-label', voice.active ? 'Stop voice input' : 'Voice input');
  }

  function setVoiceHint(kind) {
    if (!dom.composerHint) return;
    if (!VOICE_HINT_DEFAULT) VOICE_HINT_DEFAULT = dom.composerHint.textContent || '';
    if (!kind) { dom.composerHint.textContent = VOICE_HINT_DEFAULT; return; }
    if (kind === 'listening') dom.composerHint.textContent = 'Listening - speak now. Tap the mic to stop.';
    else if (kind === 'speaking') dom.composerHint.textContent = 'Hearing you...';
    else if (kind === 'processing') dom.composerHint.textContent = 'Writing it down...';
    else if (kind === 'saving') dom.composerHint.textContent = 'Saving the voice note...';
  }

  function fmtClock(ms) {
    var s = Math.max(0, Math.floor(Number(ms || 0) / 1000));
    var m = Math.floor(s / 60);
    return m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }

  function voiceJoin(base, text) {
    var b = String(base || '').replace(/\s+$/, '');
    var t = String(text || '').trim();
    if (!t) return b;
    return b ? (b + ' ' + t) : t;
  }

  function applyVoicePrompt(text) {
    if (!dom.prompt) return;
    dom.prompt.value = voiceJoin(voice.base, text);
    autoGrowPrompt();
  }

  function voiceResetUi() {
    voice.active = false;
    voice.mode = '';
    voice.starting = false;
    voice.partial = '';
    voice.rec = null;
    if (voice.timer) { clearInterval(voice.timer); voice.timer = 0; }
    if (voice.failsafe) { clearTimeout(voice.failsafe); voice.failsafe = 0; }
    setMicUi();
    setVoiceHint('');
  }

  function finishVoice(text, errMsg) {
    var base = voice.base;
    voiceResetUi();
    if (errMsg) {
      if (dom.prompt) { dom.prompt.value = base; autoGrowPrompt(); }
      toast(errMsg);
      return;
    }
    var t = String(text || '').trim();
    if (dom.prompt) {
      dom.prompt.value = voiceJoin(base, t);
      autoGrowPrompt();
      try { dom.prompt.focus(); } catch (e) {}
    }
    if (t) toast('Voice input added - tap send when ready');
  }

  function armVoiceFailsafe(ms) {
    if (voice.failsafe) clearTimeout(voice.failsafe);
    voice.failsafe = setTimeout(function () {
      voice.failsafe = 0;
      if (voice.active && (voice.mode === 'native-stt' || voice.mode === 'web-stt')) stopVoiceInput();
    }, ms || 60000);
  }

  function startNativeStt() {
    var n = native();
    voice.starting = true;
    voice.base = dom.prompt ? dom.prompt.value : '';
    voice.partial = '';
    setMicUi();
    var status = 'error';
    try { status = String(n.sttStart() || ''); } catch (e) { status = 'error'; }
    voice.starting = false;
    if (status !== 'ok' && status !== 'perm') {
      setMicUi();
      toast('Voice input could not start - try again');
      return;
    }
    voice.active = true;
    voice.mode = 'native-stt';
    setMicUi();
    setVoiceHint('listening');
    armVoiceFailsafe(60000);
  }

  function startWebStt() {
    var SR = webSttCtor();
    if (!SR) { toast('Voice input is not available on this phone'); return; }
    var rec;
    try { rec = new SR(); } catch (e) { toast('Voice input is not available on this phone'); return; }
    rec.lang = (typeof navigator !== 'undefined' && navigator.language) ? navigator.language : 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.continuous = false;
    rec.onresult = function (ev) {
      if (voice.mode !== 'web-stt') return;
      var interim = '', finalText = '';
      var res = (ev && ev.results) || [];
      for (var i = ev.resultIndex || 0; i < res.length; i++) {
        var r = res[i];
        var txt = (r && r[0] && r[0].transcript) ? r[0].transcript : '';
        if (r && r.isFinal) finalText += txt; else interim += txt;
      }
      if (finalText) { finishVoice(finalText, ''); return; }
      if (interim) { voice.partial = interim; applyVoicePrompt(interim); }
    };
    rec.onerror = function (ev) {
      if (voice.mode !== 'web-stt') return;
      var code = (ev && ev.error) ? ev.error : 'error';
      var msg = (code === 'not-allowed' || code === 'service-not-allowed') ? 'Microphone permission denied - allow Microphone for this app'
        : code === 'no-speech' ? 'No speech heard - tap the mic and speak'
        : code === 'audio-capture' ? 'No microphone found'
        : code === 'network' ? 'Speech needs a network connection - check signal and retry'
        : 'Voice input error (' + code + ')';
      finishVoice('', msg);
    };
    rec.onend = function () {
      if (voice.mode !== 'web-stt') return;
      finishVoice(voice.partial || '', '');
    };
    voice.base = dom.prompt ? dom.prompt.value : '';
    voice.partial = '';
    voice.mode = 'web-stt';
    voice.active = true;
    voice.rec = rec;
    setMicUi();
    setVoiceHint('listening');
    armVoiceFailsafe(60000);
    try { rec.start(); } catch (e) { finishVoice('', 'Voice input could not start - try again'); }
  }

  function startNativeVoiceNote() {
    var n = native();
    voice.starting = true;
    voice.base = dom.prompt ? dom.prompt.value : '';
    setMicUi();
    var status = 'error';
    try { status = String(n.voiceStart() || ''); } catch (e) { status = 'error'; }
    voice.starting = false;
    if (status === 'ok') { beginVoiceNote(); return; }
    if (status === 'perm') { voice.active = true; voice.mode = 'native-voice'; setMicUi(); return; }
    setMicUi();
    toast('Microphone could not start - try again');
  }

  function beginVoiceNote() {
    if (voice.mode !== 'native-voice') { try { native().voiceCancel(); } catch (e) {} return; }
    voice.active = true;
    voice.startedAt = Date.now();
    setMicUi();
    if (dom.composerHint) dom.composerHint.textContent = 'Recording voice note 0:00 - tap the mic to stop and save to Downloads.';
    if (voice.timer) clearInterval(voice.timer);
    voice.timer = setInterval(function () {
      if (!voice.active || voice.mode !== 'native-voice') return;
      var ms = Date.now() - voice.startedAt;
      try { var nms = Number(native().voiceElapsed()); if (isFinite(nms) && nms >= 0) ms = nms; } catch (e) {}
      if (dom.composerHint) dom.composerHint.textContent = 'Recording voice note ' + fmtClock(ms) + ' - tap the mic to stop and save to Downloads.';
      if (ms >= 180000) stopVoiceNote();
    }, 500);
  }

  function stopVoiceNote() {
    var n = native();
    if (voice.timer) { clearInterval(voice.timer); voice.timer = 0; }
    voice.active = false;
    voice.mode = '';
    setMicUi();
    setVoiceHint('saving');
    var info = null;
    try { info = JSON.parse(String(n.voiceStop() || '{}')); } catch (e) { info = null; }
    if (!info || !info.ok || !info.size) {
      try { n.voiceFree(); } catch (e) {}
      setVoiceHint('');
      toast('Nothing was recorded - hold the mic a bit longer, then tap Stop');
      return;
    }
    var size = Math.max(0, Number(info.size) || 0);
    var mime = String(info.mime || 'audio/mp4');
    var CHUNK = 96 * 1024;
    var parts = [];
    for (var off = 0; off < size; off += CHUNK) {
      var b64 = '';
      try { b64 = String(n.voiceRead(off, Math.min(CHUNK, size - off)) || ''); } catch (e) { b64 = ''; }
      if (!b64) break;
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      parts.push(bytes);
    }
    try { n.voiceFree(); } catch (e) {}
    var ext = (mime.indexOf('mp4') >= 0 || mime.indexOf('m4a') >= 0) ? 'm4a' : 'webm';
    var name = 'voice-' + Date.now().toString(36) + '.' + ext;
    var blob = new Blob(parts, { type: mime });
    setVoiceHint('');
    if (!blob.size) { toast('Nothing was recorded - hold the mic a bit longer, then tap Stop'); return; }
    saveBlob(name, mime, blob);
  }

  function stopVoiceInput() {
    if (!voice.active) return;
    if (voice.mode === 'native-stt') {
      var keep = voice.partial || '';
      voice.mode = '';
      if (voice.failsafe) { clearTimeout(voice.failsafe); voice.failsafe = 0; }
      try { native().sttCancel(); } catch (e) {}
      finishVoice(keep, '');
      return;
    }
    if (voice.mode === 'web-stt') {
      if (voice.rec) { try { voice.rec.stop(); } catch (e) {} }
      return;
    }
    if (voice.mode === 'native-voice') { stopVoiceNote(); return; }
  }

  function onMicTap() {
    if (busy) { toast('Wait for the reply to finish first'); return; }
    if (voice.starting) return;
    if (voice.active) { stopVoiceInput(); return; }
    if (nativeSttAvailable()) { startNativeStt(); return; }
    if (webSttCtor()) { startWebStt(); return; }
    if (nativeVoiceAvailable()) { startNativeVoiceNote(); return; }
    toast('Voice input is not available on this phone');
  }

  function wireVoiceCallbacks() {
    if (typeof window === 'undefined') return;
    // Native OciNative.stt* callbacks (posted from MainActivity via evaluateJavascript).
    window.__ociSttState = function (state) {
      if (!voice.active || voice.mode !== 'native-stt') return;
      setVoiceHint(state === 'speaking' ? 'speaking' : state === 'processing' ? 'processing' : 'listening');
    };
    window.__ociSttPartial = function (text) {
      if (!voice.active || voice.mode !== 'native-stt') return;
      voice.partial = String(text || '');
      applyVoicePrompt(voice.partial);
    };
    window.__ociSttResult = function (text) {
      if (voice.mode !== 'native-stt') return;
      var finalText = String(text || voice.partial || '');
      finishVoice(finalText, '');
    };
    window.__ociSttError = function (msg) {
      if (voice.mode !== 'native-stt') return;
      finishVoice('', String(msg || 'Voice input failed - try again'));
    };
    window.__ociVoicePerm = function (granted) {
      if (voice.mode !== 'native-voice') return;
      if (!granted) {
        finishVoice('', 'Microphone permission denied - allow Microphone for OpenCode Infinite in Android Settings > Apps');
        return;
      }
      var status = 'error';
      try { status = String(native().voiceStart() || ''); } catch (e) { status = 'error'; }
      if (status === 'ok') beginVoiceNote();
      else finishVoice('', 'Microphone could not start - try again');
    };
  }

  // ------------------------------------------------------------------ boot
  function cacheDom() {
    var ids = ['chatSearch', 'newChatBtn', 'chatList', 'chatBack', 'chatTitle', 'chatSub', 'chatMenuBtn', 'prompt', 'sendBtn', 'modelChip', 'modelChipText', 'agentChip', 'agentChipText', 'attachBtn', 'micBtn', 'composerHint', 'netPill', 'netDot', 'netText', 'brandSub', 'tabbar', 'sheet', 'sheetTitle', 'sheetBody', 'sheetClose', 'overlay', 'overlayTitle', 'overlayBody', 'overlayDownload', 'overlayClose', 'toast', 'engine'];
    for (var i = 0; i < ids.length; i++) dom[ids[i]] = document.getElementById(ids[i]);
    dom.viewChats = document.getElementById('view-chats');
    dom.viewChat = document.getElementById('view-chat');
    dom.viewEngine = document.getElementById('view-engine');
    dom.modelChip = document.getElementById('modelChip');
    dom.modelChipText = document.getElementById('modelChipText');
    dom.agentChip = document.getElementById('agentChip');
    dom.agentChipText = document.getElementById('agentChipText');
    dom.attachBtn = document.getElementById('attachBtn');
    dom.chatMenuBtn = document.getElementById('chatMenuBtn');
    dom.netPill = document.getElementById('netPill');
    dom.netText = document.getElementById('netText');
    dom.chatSearch = document.getElementById('chatSearch');
    dom.newChatBtn = document.getElementById('newChatBtn');
    dom.chatList = document.getElementById('chatList');
    dom.chatBack = document.getElementById('chatBack');
    dom.chatTitle = document.getElementById('chatTitle');
    dom.chatSub = document.getElementById('chatSub');
    dom.prompt = document.getElementById('prompt');
    dom.sendBtn = document.getElementById('sendBtn');
    dom.micBtn = document.getElementById('micBtn');
    dom.composerHint = document.getElementById('composerHint');
    dom.netDot = document.getElementById('netDot');
    dom.brandSub = document.getElementById('brandSub');
    dom.tabbar = document.getElementById('tabbar');
    dom.engine = document.getElementById('engine');
    dom.sheet = document.getElementById('sheet');
    dom.sheetTitle = document.getElementById('sheetTitle');
    dom.sheetBody = document.getElementById('sheetBody');
    dom.sheetClose = document.getElementById('sheetClose');
    dom.overlay = document.getElementById('overlay');
    dom.overlayTitle = document.getElementById('overlayTitle');
    dom.overlayBody = document.getElementById('overlayBody');
    dom.overlayDownload = document.getElementById('overlayDownload');
    dom.overlayClose = document.getElementById('overlayClose');
    dom.toast = document.getElementById('toast');
    messagesEl = document.getElementById('messages');
    dom.attachTray = document.getElementById('attachTray');
    dom.fileCameraPhoto = document.getElementById('fileCameraPhoto');
    dom.fileCameraVideo = document.getElementById('fileCameraVideo');
    dom.fileMedia = document.getElementById('fileMedia');
    dom.fileDocs = document.getElementById('fileDocs');
  }

  function wireUi() {
    dom.newChatBtn.addEventListener('click', newChat);
    dom.chatSearch.addEventListener('input', renderChatList);
    dom.chatBack.addEventListener('click', function () { showView('chats'); renderChatList(); });
    dom.chatMenuBtn.addEventListener('click', openChatMenu);
    dom.sendBtn.addEventListener('click', toggleSend);
    if (dom.micBtn) dom.micBtn.addEventListener('click', onMicTap);
    if (dom.attachBtn) dom.attachBtn.addEventListener('click', openAttachSheet);
    if (dom.fileCameraPhoto) dom.fileCameraPhoto.addEventListener('change', function () { onBrowserFilesPicked(dom.fileCameraPhoto, 'camera'); });
    if (dom.fileCameraVideo) dom.fileCameraVideo.addEventListener('change', function () { onBrowserFilesPicked(dom.fileCameraVideo, 'camera'); });
    if (dom.fileMedia) dom.fileMedia.addEventListener('change', function () { onBrowserFilesPicked(dom.fileMedia, 'media'); });
    if (dom.fileDocs) dom.fileDocs.addEventListener('change', function () { onBrowserFilesPicked(dom.fileDocs, 'docs'); });
    wireAttachCallbacks();
    wireVoiceCallbacks();
    dom.prompt.addEventListener('input', autoGrowPrompt);
    dom.prompt.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        if (!busy) sendMessage();
      }
    });
    dom.modelChip.addEventListener('click', openModelSheet);
    if (dom.agentChip) dom.agentChip.addEventListener('click', openAgentSheet);
    dom.netPill.addEventListener('click', function () { switchTab('engine'); });
    var themeBtn = document.getElementById('themeBtn');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
    var tabs = dom.tabbar.querySelectorAll('.tab');
    for (var i = 0; i < tabs.length; i++) {
      (function (tab) { tab.addEventListener('click', function () { switchTab(tab.getAttribute('data-tab')); }); })(tabs[i]);
    }
    dom.sheetClose.addEventListener('click', closeSheet);
    var backdrop = dom.sheet.querySelector('[data-close-sheet]');
    if (backdrop) backdrop.addEventListener('click', closeSheet);
    dom.overlayClose.addEventListener('click', closeOverlay);
    dom.overlayDownload.addEventListener('click', function () { if (overlayDownload) overlayDownload(); });
    window.addEventListener('online', function () { renderNet(); if (!dom.viewEngine.classList.contains('hidden')) renderEngine(); });
    window.addEventListener('offline', function () { renderNet(); if (!dom.viewEngine.classList.contains('hidden')) renderEngine(); });
    // Unsent picks are runtime-only; drop their app-private files when the page goes away.
    window.addEventListener('pagehide', function () {
      for (var i = 0; i < pendingAttachments.length; i++) cleanupAttachmentRuntime(pendingAttachments[i]);
    });
    renderTray();
    updateAttachUi();
  }

  function boot() {
    if (!document.getElementById('messages')) return;
    cacheDom();
    state = loadState();
    applyTheme();
    wireUi();
    renderNet();
    showView('chats');
    renderChatList();
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }

  // test surface (pure functions + provider entry points for the Node harness)
  if (typeof window !== 'undefined') {
    window.__ociTest = {
      esc: esc, hashStr: hashStr, shortHash: shortHash, fmtBytes: fmtBytes, fmtTokens: fmtTokens, safeName: safeName, guessMime: guessMime,
      parseFences: parseFences, mdToHtml: mdToHtml, artifactFromBlock: artifactFromBlock, parseImageSpec: parseImageSpec,
      buildImageUrl: buildImageUrl, stripArtifactsForHistory: stripArtifactsForHistory, hasImageArtifact: hasImageArtifact,
      detectImageIntent: detectImageIntent, detectVideoIntent: detectVideoIntent, extractImagePrompt: extractImagePrompt,
      buildSystemPrompt: buildSystemPrompt, fitMessagesForFree: fitMessagesForFree, toAnthropicMessages: toAnthropicMessages,
      buildOpenAiMessages: buildOpenAiMessages, consumeOpenAiStream: consumeOpenAiStream, consumeAnthropicStream: consumeAnthropicStream,
      callFree: callFree, callLlm7: callLlm7, callClaude: callClaude, callZen: callZen, callDeepSeek: callDeepSeek, callCustom: callCustom, fetchTimed: fetchTimed,
      streamReply: streamReply, modelLabel: modelLabel, modelSub: modelSub, providersWithModels: providersWithModels, modelsForProvider: modelsForProvider, providerRank: providerRank,
      // v2.7: native HTTP bridge, theme, video length + studio
      nativeHttpFetch: nativeHttpFetch, nativeHttpAvailable: nativeHttpAvailable, apiFetch: apiFetch,
      videoSecsClamp: videoSecsClamp, fmtDur: fmtDur, currentTheme: currentTheme, applyTheme: applyTheme, toggleTheme: toggleTheme, setTheme: setTheme,
      VIDEO_MIN_SECONDS: VIDEO_MIN_SECONDS, VIDEO_MAX_SECONDS: VIDEO_MAX_SECONDS, VIDEO_DEFAULT_SECONDS: VIDEO_DEFAULT_SECONDS, VIDEO_BITRATE: VIDEO_BITRATE,
      VIDEO_PRESETS: VIDEO_PRESETS, videoPresetHtml: videoPresetHtml, launchVideoPreset: launchVideoPreset, recordCanvas: recordCanvas,
      chatTranscript: chatTranscript, APP_VERSION: APP_VERSION,
      ZEN_ENDPOINT: ZEN_ENDPOINT, DEEPSEEK_ENDPOINT: DEEPSEEK_ENDPOINT, ZEN_CHAR_LIMIT: ZEN_CHAR_LIMIT,
      LLM7_ENDPOINT: LLM7_ENDPOINT, LLM7_MODELS: LLM7_MODELS, MODELS: MODELS, SYSTEM_PROMPT: SYSTEM_PROMPT,
      getState: function () { return state; }, setState: function (s) { state = normalizeState(s); },
      setSleep: function (fn) { sleepOverride = fn; },
      resetFreeCooldown: function () { freeCooldownUntil = 0; },
      normalizeState: normalizeState, defaultState: defaultState, saveBlob: saveBlob,
      voiceJoin: voiceJoin, fmtClock: fmtClock, voiceSupported: voiceSupported,
      dom: dom, voice: voice, onMicTap: onMicTap, wireVoiceCallbacks: wireVoiceCallbacks, stopVoiceInput: stopVoiceInput,
      // v2.4+ attachments
      ATTACH_URL_BASE: ATTACH_URL_BASE, ATTACH_HOST: ATTACH_HOST, MAX_ATTACH_BYTES: MAX_ATTACH_BYTES, MAX_ATTACH_FILES: MAX_ATTACH_FILES,
      ATTACH_TEXT_LIMIT: ATTACH_TEXT_LIMIT, ATTACH_CTX_LIMIT: ATTACH_CTX_LIMIT, LLM7_VISION_MODELS: LLM7_VISION_MODELS,
      normalizeAttachment: normalizeAttachment, attachKindFor: attachKindFor, attachKindLabel: attachKindLabel, attachBadgeText: attachBadgeText, attachExt: attachExt,
      buildAttachmentContext: buildAttachmentContext, historyTextForModel: historyTextForModel, collectHistory: collectHistory,
      freeCandidatesFor: freeCandidatesFor, tuneMediaForSound: tuneMediaForSound, messageAttachmentEl: messageAttachmentEl,
      stripImagesFromHistory: stripImagesFromHistory, historyHasImages: historyHasImages, hasVisualAttachment: hasVisualAttachment,
      cleanExtractedText: cleanExtractedText, cleanPlainText: cleanPlainText, capExtractedText: capExtractedText,
      decodeXmlEntities: decodeXmlEntities, docxXmlText: docxXmlText, odfXmlText: odfXmlText, htmlToPlainText: htmlToPlainText,
      rtfToText: rtfToText, oleScanText: oleScanText, asciiRunsText: asciiRunsText,
      hexToUnicode: hexToUnicode, parsePdfCMap: parsePdfCMap, pdfLiteralString: pdfLiteralString, pdfDecodeBytes: pdfDecodeBytes,
      pdfContentText: pdfContentText, pdfExtract: pdfExtract, extractPdfAttachment: extractPdfAttachment,
      extractDocAttachment: extractDocAttachment, extractSheetAttachment: extractSheetAttachment, extractSlidesAttachment: extractSlidesAttachment,
      extractTextAttachment: extractTextAttachment, extractArchiveAttachment: extractArchiveAttachment,
      readZipCentral: readZipCentral, readZipEntry: readZipEntry, xlsxExtract: xlsxExtract, pptxExtract: pptxExtract, epubExtract: epubExtract,
      inflateBytes: inflateBytes, bytesToLatin1: bytesToLatin1, decodeTextBytes: decodeTextBytes, attRange: attRange, attWhole: attWhole,
      attachUrl: attachUrl, makeAttachmentEntry: makeAttachmentEntry, prepareAttachment: prepareAttachment, enqueuePrepare: enqueuePrepare,
      onBrowserFilesPicked: onBrowserFilesPicked, addBrowserFiles: addBrowserFiles, onNativeAttachStart: onNativeAttachStart, onNativeAttachProgress: onNativeAttachProgress, onNativeAttachError: onNativeAttachError,
      onNativeAttachDone: onNativeAttachDone, onNativeAttachEnd: onNativeAttachEnd,
      getPendingAttachments: function () { return pendingAttachments; }, getVisionCache: function () { return visionCache; },
      getAttachBatch: function () { return attachBatch; },
      attachIdle: function () { return prepareChain; },
      // v2.6: images, recordings, bridge
      IMAGE_GEN_ENDPOINT: IMAGE_GEN_ENDPOINT, IMAGE_LIMIT_SECONDS: IMAGE_LIMIT_SECONDS, IMAGE_MAX_AUTO_RETRIES: IMAGE_MAX_AUTO_RETRIES,
      isPollinationsUrl: isPollinationsUrl, parseRetryAfterSeconds: parseRetryAfterSeconds, imageExtForMime: imageExtForMime,
      imageNameFor: imageNameFor, pollinationsRequestForUrl: pollinationsRequestForUrl, imageRequestFor: imageRequestFor,
      fetchImageDirect: fetchImageDirect, fetchImageViaBridge: fetchImageViaBridge, runImageJob: runImageJob,
      imageRequestForUrl: function (u) { return pollinationsRequestForUrl(u); },
      sanitizeMeta: sanitizeMeta, findRecording: findRecording, recFromRef: recFromRef, persistRecording: persistRecording,
      saveRecording: saveRecording, recordingBlob: recordingBlob, savedRecordingRef: savedRecordingRef,
      bridgeBase: bridgeBase, bridgeConfigured: bridgeConfigured, bridgeFetch: bridgeFetch,
      getRecordings: function () { return recordings; }, getImageBlobs: function () { return imageBlobs; }, getImageJobs: function () { return imageJobs; },
      resetV26Test: function () {
        recordings.clear(); imageSeeds.clear(); imageJobs.clear();
        imageBlobs.forEach(function (v) { try { if (v && v.objUrl) URL.revokeObjectURL(v.objUrl); } catch (e) {} });
        imageBlobs.clear();
      },
      resetAttachTest: function () {
        pendingAttachments = []; attachBatch = null; visionCache.clear(); blobStore.clear(); blobUrls.clear(); prepareChain = Promise.resolve();
      }
    };
  }

  // swallows for the harness: sleep() resolves through the override when set
  var sleepOverride = null;
  // eslint-disable-next-line no-func-assign
  sleep = function (ms) { return sleepOverride ? sleepOverride(ms) : new Promise(function (r) { setTimeout(r, ms); }); };
})();
