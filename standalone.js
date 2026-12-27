// OpenCode Infinite - standalone on-phone client (runs inside the Android WebView from bundled assets).
// v2.10:
//  - OpenCode Zen key card rebuilt: link to the browser Console (keys are created only there:
//    Account -> Personal API keys -> Add API key), show/hide toggle, live "Verify key" probe against
//    /zen/v1/chat/completions (401 invalid, 200 verified, 402 raw key accepted but empty balance,
//    429 raw key accepted but free quota for this network used up) with the result + time on the card.
//    Saving a key auto-verifies it; changing/clearing resets the check.
//  - False-copy fixes: free Zen models use the keyless public bearer but are per-IP rate-limited
//    (429 FreeUsageLimitError when used up); paid Zen models need the key AND a positive account
//    balance (a $0 balance answers 402); the browser PWA cannot call opencode.ai (CORS - only the
//    APK's native HTTP bridge bypasses it); counts are computed from MODELS, not hardcoded.
//  - Routing fix: the 92 bundled vendor/Zen models now carry their real Zen surface + gateway base
//    even before the live catalog loads (responses / messages / interactions / chat-completions), so
//    "Zen key only" no longer sends GPT-6.x to /chat/completions or Claude to the wrong surface.
//  - Friendly Zen errors: 401/403 key rejected, 402 balance empty, 429 free quota used up with the
//    Retry-After wait; picker items show "needs Zen key" when no key is saved.
//  - Engine input bug: re-rendering the Engine view (save/clear/theme/catalog/health) keeps unsaved
//    text in other fields and the scroll position instead of wiping them.
// v2.9:
//  - live catalog: GET https://opencode.ai/zen/v1/models (145 models) merged over the bundled 97 chat
//    entries. New chat ids join the picker with real context/cost/surface; image, video, speech,
//    transcription, embedding and decision models feed the new Media screen and the health tests.
//    The last good snapshot is cached on the phone (oci_zen_catalog_v1) so a reboot stays current.
//  - Media screen (Image / Video / Audio): real gateway calls built from each model's catalog `api`
//    block (base_url + path) - GPT Image 2.5 Sunburst, Nano Banana 3, Seedream 5.5, Grok Imagine,
//    MiniMax H3 Image, Muse Image 2 plus a keyless Pollinations Flux entry; Veo 3.1, Seedance 2.5,
//    MiniMax H3, Grok Imagine Video, Muse Video, Gemini Omni; Kokoro / Sonic / Grok TTS / Gemini TTS /
//    Voxtral speech. Binary native HTTP bridge (OciNative.httpStartBin -> window.__ociNativeBin*).
//  - explicit-notice fallback: when the picked model fails on quota/key/transport/timeout the app may
//    try the ordered fallback chain (default GPT -> Claude -> Gemini -> DeepSeek -> Nemotron free ->
//    Pollinations -> local Ollama). The bubble names the real model that answered and why the picked
//    one failed - never silent, never a different label for the same answer.
//  - local unlimited models: Ollama GET /api/tags + POST /api/chat NDJSON streaming, any LAN or
//    on-device endpoint; ids appear in the picker under "Local · Ollama".
//  - encrypted credential vault: provider keys move into Android Keystore AES-GCM (OciNative.vaultPut
//    / vaultGet) instead of localStorage; the browser build keeps localStorage and says so.
//  - usage dashboard, real model health pings, optional PIN app lock, account card (contact email).
// v2.8:
//  - real-model catalog built from the live Zen list (https://opencode.ai/zen/v1/models): 92 chat models
//    from OpenAI, Anthropic, Google, xAI, DeepSeek, Qwen, Z.ai, Moonshot, MiniMax, Mistral, Meta, NVIDIA,
//    Tencent, Xiaomi, Amazon, Recursive and OpenCode + 4 keyless free models + Custom API.
//  - exact routing, no substitution: each pick calls its own provider with the exact model id - OpenAI /
//    Anthropic / Google Gemini / xAI / DeepSeek direct with the Engine key first (DeepSeek Flash uses
//    the provider name deepseek-flash), then OpenCode Zen with the saved Zen key under the same id.
//    Free Zen models use the keyless public bearer; the Pollinations entry names its real served model
//    (Nemotron 3.5 Lightning 30B via openai-fast); LLM7 entries are its real turbo models. If the picked
//    model cannot be reached the chat shows that model's key prompt or upstream error - never another model.
//  - Gemini direct SSE consumer (streamGenerateContent?alt=sse), OpenAI/xAI exact chat completions.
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
// the model. v2.8 routing is phone-side and exact: every catalog entry is a real id from the live
// OpenCode Zen list (2026-12-27) with its own provider. ChatGPT -> api.openai.com (OpenAI key),
// Claude -> api.anthropic.com, Gemini -> generativelanguage.googleapis.com, Grok -> api.x.ai,
// DeepSeek -> api.deepseek.com, all under the exact picked id, then the same id via OpenCode Zen
// when a Zen key is saved; paid Zen models -> Zen key; 9 zero-cost Zen models -> keyless public
// bearer; free text -> Pollinations openai-fast (Nemotron 3.5 Lightning) and 3 LLM7 turbo ids.
// No route silently falls back to a different model: failure throws that model's key prompt or
// provider error.
(function () {
  'use strict';

  var STORE_KEY = 'oci_standalone_v1';
  var FREE_ENDPOINT = 'https://text.pollinations.ai/openai';
  var LLM7_ENDPOINT = 'https://api.llm7.io/v1/chat/completions';
  var LLM7_MODELS = ['gpt-oss:20b', 'gemma4:31b', 'mistral-Nemo-Instruct-2407'];
  var LLM7_VISION_MODELS = ['gemma4:31b'];
  var LLM7_CHAR_LIMIT = 40000;
  var IMAGE_ENDPOINT = 'https://image.pollinations.ai/prompt/';
  var IMAGE_GEN_ENDPOINT = 'https://gen.pollinations.ai/image/';
  var IMAGE_LIMIT_SECONDS = 45; // Pollinations keyless free tier: 1 image / 45 s per network IP (HTTP 402 FREE_LIMIT)
  var IMAGE_MAX_AUTO_RETRIES = 3;
  var ANTHROPIC_ENDPOINT = 'https://api.anthropic.com/v1/messages';
  var OPENAI_ENDPOINT = 'https://api.openai.com/v1/chat/completions';
  var XAI_ENDPOINT = 'https://api.x.ai/v1/chat/completions';
  var GEMINI_ENDPOINT_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
  var ZEN_ENDPOINT = 'https://opencode.ai/zen/v1/chat/completions';
  var ZEN_MODELS_ENDPOINT = 'https://opencode.ai/zen/v1/models';
  var ZEN_BASE = 'https://opencode.ai/zen/v1';
  var CATALOG_KEY = 'oci_zen_catalog_v1';
  var CONTACT_EMAIL = 'konguw345@gmail.com';
  var DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/chat/completions';
  var FREE_CHAR_LIMIT = 14500;
  var ZEN_CHAR_LIMIT = 60000;
  var ZEN_CONSOLE_URL = 'https://opencode.ai/console';
  var APP_VERSION = '2.10';
  // v2.9 secrets that live in the encrypted native vault (Android Keystore AES-GCM) when available.
  var SECRET_KEYS = ['anthropicKey', 'openaiKey', 'geminiKey', 'xaiKey', 'deepseekKey', 'zenKey', 'customKey', 'pollinationsKey'];
  // v2.9 explicit-notice fallback order. 'local' = first discovered Ollama model.
  var DEFAULT_FALLBACK_CHAIN = ['gpt-6.3-astra', 'claude-sonnet-5-6', 'gemini-3.8-flash', 'deepseek-v4.1-flash', 'nemotron-3.5-lightning-free', 'openai-fast', 'local'];
  var USAGE_MAX = 500;
  var MEDIA_MAX = 40;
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

  // v2.8 real-model catalog: every id below is the live model id from the OpenCode Zen list
  // (https://opencode.ai/zen/v1/models, 2026-12-27) with its canonical provider from canonical_id.
  // kind tells streamReply where the exact id is sent:
  //  openai / anthropic / google / xai - vendor API first with the Engine key (exact id), then
  //                                      OpenCode Zen with the Zen key, same id
  //  deepseek                          - api.deepseek.com with the DeepSeek key (api name from
  //                                      `api`, e.g. deepseek-flash), then Zen, same id
  //  zen                               - OpenCode Zen with the saved Zen key (paid ids, exact id)
  //  zen-free                          - OpenCode Zen keyless public bearer (9 zero-cost Zen models)
  //  free                              - Pollinations text free (openai-fast -> Nemotron 3.5 Lightning 30B)
  //  llm7                              - LLM7.io turbo tier (keyless), exact id
  //  custom                            - OpenAI-compatible endpoint from Engine
  // No kind falls back to a different model. free: true = zero-cost route (FREE tag in the picker).
  // ctx = live limit.context from Zen; cost = Zen list price per 1M tokens ($in/$out).
  var MODELS = {
    // openai
    'gpt-5': { provider: 'openai', id: 'gpt-5', label: 'GPT-5', ctx: 400000, cost: '$1.07/$8.5', vision: true, kind: 'openai' },
    'gpt-5-codex': { provider: 'openai', id: 'gpt-5-codex', label: 'GPT-5 Codex', ctx: 400000, cost: '$1.07/$8.5', vision: true, kind: 'openai' },
    'gpt-5.1': { provider: 'openai', id: 'gpt-5.1', label: 'GPT-5.1', ctx: 400000, cost: '$1.07/$8.5', vision: true, kind: 'openai' },
    'gpt-5.1-codex': { provider: 'openai', id: 'gpt-5.1-codex', label: 'GPT-5.1 Codex', ctx: 400000, cost: '$1.07/$8.5', vision: true, kind: 'openai' },
    'gpt-5.1-codex-max': { provider: 'openai', id: 'gpt-5.1-codex-max', label: 'GPT-5.1 Codex Max', ctx: 400000, cost: '$1.25/$10', vision: true, kind: 'openai' },
    'gpt-5.1-codex-mini': { provider: 'openai', id: 'gpt-5.1-codex-mini', label: 'GPT-5.1 Codex Mini', ctx: 400000, cost: '$0.25/$2', vision: true, kind: 'openai' },
    'gpt-5.2': { provider: 'openai', id: 'gpt-5.2', label: 'GPT-5.2', ctx: 400000, cost: '$1.75/$14', vision: true, kind: 'openai' },
    'gpt-5.2-codex': { provider: 'openai', id: 'gpt-5.2-codex', label: 'GPT-5.2 Codex', ctx: 400000, cost: '$1.75/$14', vision: true, kind: 'openai' },
    'gpt-5.3-codex': { provider: 'openai', id: 'gpt-5.3-codex', label: 'GPT-5.3 Codex', ctx: 400000, cost: '$1.75/$14', vision: true, kind: 'openai' },
    'gpt-5.3-codex-spark': { provider: 'openai', id: 'gpt-5.3-codex-spark', label: 'GPT-5.3 Codex Spark', ctx: 128000, cost: '$1.75/$14', vision: false, kind: 'openai' },
    'gpt-5.4': { provider: 'openai', id: 'gpt-5.4', label: 'GPT-5.4', ctx: 1050000, cost: '$2.5/$15', vision: true, kind: 'openai' },
    'gpt-5.4-mini': { provider: 'openai', id: 'gpt-5.4-mini', label: 'GPT-5.4 Mini', ctx: 400000, cost: '$0.75/$4.5', vision: true, kind: 'openai' },
    'gpt-5.4-nano': { provider: 'openai', id: 'gpt-5.4-nano', label: 'GPT-5.4 Nano', ctx: 400000, cost: '$0.2/$1.25', vision: true, kind: 'openai' },
    'gpt-5.4-pro': { provider: 'openai', id: 'gpt-5.4-pro', label: 'GPT-5.4 Pro', ctx: 1050000, cost: '$30/$180', vision: true, kind: 'openai' },
    'gpt-5.5': { provider: 'openai', id: 'gpt-5.5', label: 'GPT-5.5', ctx: 1050000, cost: '$5/$30', vision: true, kind: 'openai' },
    'gpt-5.5-pro': { provider: 'openai', id: 'gpt-5.5-pro', label: 'GPT-5.5 Pro', ctx: 1050000, cost: '$30/$180', vision: true, kind: 'openai' },
    'gpt-5.6-luna': { provider: 'openai', id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna', ctx: 1050000, cost: '$0.2/$1.2', vision: true, kind: 'openai' },
    'gpt-5.6-sol': { provider: 'openai', id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol', ctx: 1050000, cost: '$4/$20', vision: true, kind: 'openai' },
    'gpt-5.6-terra': { provider: 'openai', id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra', ctx: 1050000, cost: '$2/$12', vision: true, kind: 'openai' },
    'gpt-6-astra': { provider: 'openai', id: 'gpt-6-astra', label: 'GPT-6 Astra', ctx: 1050000, cost: '$10/$50', vision: true, kind: 'openai' },
    'gpt-6-luna': { provider: 'openai', id: 'gpt-6-luna', label: 'GPT-6 Luna', ctx: 1050000, cost: '$0.1/$0.5', vision: true, kind: 'openai' },
    'gpt-6-sol': { provider: 'openai', id: 'gpt-6-sol', label: 'GPT-6 Sol', ctx: 1050000, cost: '$2/$10', vision: true, kind: 'openai' },
    'gpt-6.1-sol': { provider: 'openai', id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol', ctx: 1050000, cost: '$2/$10', vision: true, kind: 'openai' },
    'gpt-6.2-astra': { provider: 'openai', id: 'gpt-6.2-astra', label: 'GPT-6.2 Astra', ctx: 1050000, cost: '$8/$40', vision: true, kind: 'openai' },
    'gpt-6.2-sol': { provider: 'openai', id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', ctx: 1050000, cost: '$2/$10', vision: true, kind: 'openai' },
    'gpt-6.3-astra': { provider: 'openai', id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra', ctx: 1050000, cost: '$8/$40', vision: true, kind: 'openai' },
    // anthropic
    'claude-fable-5': { provider: 'anthropic', id: 'claude-fable-5', label: 'Claude Fable 5', ctx: 1000000, cost: '$10/$50', vision: true, kind: 'anthropic' },
    'claude-fable-5-1': { provider: 'anthropic', id: 'claude-fable-5-1', label: 'Claude Fable 5.1', ctx: 1000000, cost: '$10/$50', vision: true, kind: 'anthropic' },
    'claude-fable-5-2': { provider: 'anthropic', id: 'claude-fable-5-2', label: 'Claude Fable 5.2', ctx: 1000000, cost: '$8/$40', vision: true, kind: 'anthropic' },
    'claude-haiku-4-5': { provider: 'anthropic', id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5', ctx: 200000, cost: '$1/$5', vision: true, kind: 'anthropic' },
    'claude-haiku-5-5': { provider: 'anthropic', id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', ctx: 1000000, cost: '$0.1/$0.5', vision: true, kind: 'anthropic' },
    'claude-opus-4-5': { provider: 'anthropic', id: 'claude-opus-4-5', label: 'Claude Opus 4.5', ctx: 200000, cost: '$5/$25', vision: true, kind: 'anthropic' },
    'claude-opus-4-6': { provider: 'anthropic', id: 'claude-opus-4-6', label: 'Claude Opus 4.6', ctx: 1000000, cost: '$5/$25', vision: true, kind: 'anthropic' },
    'claude-opus-4-7': { provider: 'anthropic', id: 'claude-opus-4-7', label: 'Claude Opus 4.7', ctx: 1000000, cost: '$5/$25', vision: true, kind: 'anthropic' },
    'claude-opus-4-8': { provider: 'anthropic', id: 'claude-opus-4-8', label: 'Claude Opus 4.8', ctx: 1000000, cost: '$5/$25', vision: true, kind: 'anthropic' },
    'claude-opus-5': { provider: 'anthropic', id: 'claude-opus-5', label: 'Claude Opus 5', ctx: 1000000, cost: '$5/$25', vision: true, kind: 'anthropic' },
    'claude-opus-5-5': { provider: 'anthropic', id: 'claude-opus-5-5', label: 'Claude Opus 5.5', ctx: 1000000, cost: '$4/$20', vision: true, kind: 'anthropic' },
    'claude-opus-5-6': { provider: 'anthropic', id: 'claude-opus-5-6', label: 'Claude Opus 5.6', ctx: 1000000, cost: '$4/$20', vision: true, kind: 'anthropic' },
    'claude-sonnet-4-6': { provider: 'anthropic', id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', ctx: 1000000, cost: '$3/$15', vision: true, kind: 'anthropic' },
    'claude-sonnet-5': { provider: 'anthropic', id: 'claude-sonnet-5', label: 'Claude Sonnet 5', ctx: 1000000, cost: '$2/$10', vision: true, kind: 'anthropic' },
    'claude-sonnet-5-5': { provider: 'anthropic', id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', ctx: 1000000, cost: '$2/$10', vision: true, kind: 'anthropic' },
    'claude-sonnet-5-6': { provider: 'anthropic', id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6', ctx: 1000000, cost: '$2/$10', vision: true, kind: 'anthropic' },
    // google
    'gemini-3.5-flash': { provider: 'google', id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash', ctx: 1048576, cost: '$1.5/$9', vision: true, kind: 'google' },
    'gemini-3.5-flash-lite': { provider: 'google', id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', ctx: 1048576, cost: '$0.3/$2.5', vision: true, kind: 'google' },
    'gemini-3.6-flash': { provider: 'google', id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', ctx: 1048576, cost: '$0.75/$3.75', vision: true, kind: 'google' },
    'gemini-3.7-flash': { provider: 'google', id: 'gemini-3.7-flash', label: 'Gemini 3.7 Flash', ctx: 1048576, cost: '$0.75/$3.75', vision: true, kind: 'google' },
    'gemini-3.8-flash': { provider: 'google', id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', ctx: 1048576, cost: '$0.75/$3.75', vision: true, kind: 'google' },
    'gemini-4-carbon': { provider: 'google', id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', ctx: 1048576, cost: '$4/$20', vision: true, kind: 'google' },
    'gemini-4-hydrogen': { provider: 'google', id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', ctx: 1048576, cost: '$1.5/$7.5', vision: true, kind: 'google' },
    'gemini-4-neon': { provider: 'google', id: 'gemini-4-neon', label: 'Gemini 4 Neon', ctx: 1048576, cost: '$3/$15', vision: true, kind: 'google' },
    'gemini-helium': { provider: 'google', id: 'gemini-helium', label: 'Gemini Helium', ctx: 1048576, cost: '$1.5/$7.5', vision: true, kind: 'google' },
    // xai
    'grok-4.5': { provider: 'xai', id: 'grok-4.5', label: 'Grok 4.5', ctx: 500000, cost: '$2/$6', vision: true, kind: 'xai' },
    'grok-4.6': { provider: 'xai', id: 'grok-4.6', label: 'Grok 4.6', ctx: 500000, cost: '$2/$6', vision: true, kind: 'xai' },
    'grok-4.7': { provider: 'xai', id: 'grok-4.7', label: 'Grok 4.7', ctx: 500000, cost: '$2/$6', vision: true, kind: 'xai' },
    'grok-build-0.1': { provider: 'xai', id: 'grok-build-0.1', label: 'Grok Build 0.1', ctx: 256000, cost: '$1/$2', vision: true, kind: 'xai' },
    // deepseek
    'deepseek-v4.1-flash-free': { provider: 'deepseek', id: 'deepseek-v4.1-flash-free', label: 'DeepSeek V4.1 Flash 1214 Free', ctx: 200000, vision: true, kind: 'zen-free', free: true },
    'deepseek-v4-pro': { provider: 'deepseek', id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', ctx: 1000000, cost: '$1.74/$3.48', vision: false, kind: 'deepseek', api: 'deepseek-v4-pro' },
    'deepseek-v4.1-flash': { provider: 'deepseek', id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash 1214', ctx: 1000000, cost: '$0.12/$0.48', vision: true, kind: 'deepseek', api: 'deepseek-flash' },
    'deepseek-v4.1-flash-fast': { provider: 'deepseek', id: 'deepseek-v4.1-flash-fast', label: 'DeepSeek V4.1 Flash 1214 Fast', ctx: 1000000, cost: '$0.6/$2.4', vision: true, kind: 'zen' },
    'deepseek-v4.1-flash-ultra-fast': { provider: 'deepseek', id: 'deepseek-v4.1-flash-ultra-fast', label: 'DeepSeek V4.1 Flash 1214 Ultra Fast', ctx: 1000000, cost: '$1.2/$4.8', vision: true, kind: 'zen' },
    // opencode
    'big-pickle': { provider: 'opencode', id: 'big-pickle', label: 'Big Pickle', ctx: 200000, vision: false, kind: 'zen-free', free: true },
    'iceman-free': { provider: 'opencode', id: 'iceman-free', label: 'Iceman Free', ctx: 262144, vision: false, kind: 'zen-free', free: true },
    // qwen
    'qwen3.5-plus': { provider: 'qwen', id: 'qwen3.5-plus', label: 'Qwen3.5 Plus', ctx: 262144, cost: '$0.2/$1.2', vision: true, kind: 'zen' },
    'qwen3.6-plus': { provider: 'qwen', id: 'qwen3.6-plus', label: 'Qwen3.6 Plus', ctx: 262144, cost: '$0.5/$3', vision: true, kind: 'zen' },
    'qwen3.8-flash': { provider: 'qwen', id: 'qwen3.8-flash', label: 'Qwen3.8 Flash', ctx: 1000000, cost: '$0.15/$0.47', vision: true, kind: 'zen' },
    'qwen3.8-max': { provider: 'qwen', id: 'qwen3.8-max', label: 'Qwen3.8 Max', ctx: 262144, cost: '$2/$6', vision: true, kind: 'zen' },
    'qwen3.8-omni-flash': { provider: 'qwen', id: 'qwen3.8-omni-flash', label: 'Qwen3.8 Omni Flash', ctx: 1000000, cost: '$0.113/$0.382', vision: true, kind: 'zen' },
    // zai
    'glm-5.3': { provider: 'zai', id: 'glm-5.3', label: 'GLM-5.3', ctx: 1000000, cost: '$0.56/$1.76', vision: false, kind: 'zen' },
    'glm-5.3-fast': { provider: 'zai', id: 'glm-5.3-fast', label: 'GLM-5.3 Fast', ctx: 1000000, cost: '$2.8/$8.8', vision: false, kind: 'zen' },
    'glm-5.3-flash': { provider: 'zai', id: 'glm-5.3-flash', label: 'GLM-5.3-Flash', ctx: 1000000, cost: '$0.15/$0.5', vision: true, kind: 'zen' },
    // moonshot
    'kimi-k3': { provider: 'moonshot', id: 'kimi-k3', label: 'Kimi K3', ctx: 1048576, cost: '$3/$15', vision: true, kind: 'zen' },
    'kimi-k3.1-pro': { provider: 'moonshot', id: 'kimi-k3.1-pro', label: 'Kimi K3.1 Pro', ctx: 1048576, cost: '$2/$10', vision: true, kind: 'zen' },
    'kimi-k3.1-pro-fast': { provider: 'moonshot', id: 'kimi-k3.1-pro-fast', label: 'Kimi K3.1 Pro Fast', ctx: 1048576, cost: '$4/$20', vision: true, kind: 'zen' },
    // minimax
    'minimax-m3.1-flash': { provider: 'minimax', id: 'minimax-m3.1-flash', label: 'MiniMax M3.1 Flash', ctx: 1000000, cost: '$0.15/$0.6', vision: true, kind: 'zen' },
    'minimax-m2.5': { provider: 'minimax', id: 'minimax-m2.5', label: 'MiniMax-M2.5', ctx: 204800, cost: '$0.3/$1.2', vision: false, kind: 'zen' },
    'minimax-m2.7': { provider: 'minimax', id: 'minimax-m2.7', label: 'MiniMax-M2.7', ctx: 204800, cost: '$0.3/$1.2', vision: false, kind: 'zen' },
    'minimax-m3': { provider: 'minimax', id: 'minimax-m3', label: 'MiniMax-M3', ctx: 512000, cost: '$0.3/$1.2', vision: true, kind: 'zen' },
    // mistral
    'mistral-large-4': { provider: 'mistral', id: 'mistral-large-4', label: 'Mistral Large 4', ctx: 524288, cost: '$0.68/$2.09', vision: true, kind: 'zen' },
    // meta
    'muse-ember-1.1-free': { provider: 'meta', id: 'muse-ember-1.1-free', label: 'Muse Ember 1.1 Free', ctx: 1048576, vision: true, kind: 'zen-free', free: true },
    'muse-ember-1.0': { provider: 'meta', id: 'muse-ember-1.0', label: 'Muse Ember 1.0', ctx: 1048576, cost: '$0.1/$0.5', vision: true, kind: 'zen' },
    'muse-ember-1.1': { provider: 'meta', id: 'muse-ember-1.1', label: 'Muse Ember 1.1', ctx: 1048576, cost: '$0.07/$0.35', vision: true, kind: 'zen' },
    'muse-spark-1.2': { provider: 'meta', id: 'muse-spark-1.2', label: 'Muse Spark 1.2', ctx: 1048576, cost: '$1.25/$4.25', vision: true, kind: 'zen' },
    'muse-spark-1.3': { provider: 'meta', id: 'muse-spark-1.3', label: 'Muse Spark 1.3', ctx: 1048576, cost: '$1.25/$4.25', vision: true, kind: 'zen' },
    'muse-wonder-1.0': { provider: 'meta', id: 'muse-wonder-1.0', label: 'Muse Wonder', ctx: 1048576, cost: '$4/$20', vision: true, kind: 'zen' },
    // nvidia
    'nemotron-3.5-lightning-free': { provider: 'nvidia', id: 'nemotron-3.5-lightning-free', label: 'Nemotron 3.5 Lightning Free', ctx: 262144, vision: false, kind: 'zen-free', free: true },
    'nemotron-3.5-super-vl-free': { provider: 'nvidia', id: 'nemotron-3.5-super-vl-free', label: 'Nemotron 3.5 Super VL Free', ctx: 1048576, vision: false, kind: 'zen-free', free: true },
    'nemotron-3.5-super-vl': { provider: 'nvidia', id: 'nemotron-3.5-super-vl', label: 'Nemotron 3.5 Super VL', ctx: 262144, cost: '$0.15/$0.5', vision: true, kind: 'zen' },
    // tencent
    'hy4-flash-free': { provider: 'tencent', id: 'hy4-flash-free', label: 'Hy4.1 flash Free', ctx: 1048576, vision: true, kind: 'zen-free', free: true },
    'hy4': { provider: 'tencent', id: 'hy4', label: 'Hy4', ctx: 1048576, cost: '$0.834/$2.501', vision: true, kind: 'zen' },
    // xiaomi
    'mimo-v2.6-flash-free': { provider: 'xiaomi', id: 'mimo-v2.6-flash-free', label: 'MiMo-V2.6-Flash Free', ctx: 200000, vision: true, kind: 'zen-free', free: true },
    // amazon
    'amazon-ergo-1.0': { provider: 'amazon', id: 'amazon-ergo-1.0', label: 'Amazon Ergo 1.0', ctx: 1048576, cost: '$1.1/$3.3', vision: false, kind: 'zen' },
    // recursive
    'flint-v1.1-free': { provider: 'recursive', id: 'flint-v1.1-free', label: 'Flint 1.1 Free', ctx: 262144, vision: false, kind: 'zen-free', free: true },
    // pollinations free (live probe 2026-12-27: openai-fast answered as Nemotron 3.5 Lightning 30B)
    'openai-fast': { provider: 'pollinations', id: 'openai-fast', label: 'Nemotron 3.5 Lightning (free)', ctx: 0, vision: false, kind: 'free', served: 'accounts/fireworks/models/nemotron-lightning-3p5-30b-a3b', free: true },
    // llm7 turbo tier - the 3 keyless models from https://api.llm7.io/v1/models (exact ids)
    'gpt-oss:20b': { provider: 'llm7', id: 'gpt-oss:20b', label: 'GPT-OSS 20B (LLM7 free)', ctx: 128000, vision: false, kind: 'llm7', free: true },
    'gemma4:31b': { provider: 'llm7', id: 'gemma4:31b', label: 'Gemma 4 31B (LLM7 free)', ctx: 256000, vision: true, kind: 'llm7', free: true },
    'mistral-Nemo-Instruct-2407': { provider: 'llm7', id: 'mistral-Nemo-Instruct-2407', label: 'Mistral Nemo Instruct (LLM7 free)', ctx: 128000, vision: false, kind: 'llm7', free: true },
    // custom endpoint from Engine
    'custom': { provider: 'custom', id: 'custom', label: 'Custom API', ctx: 0, vision: true, kind: 'custom', sub: 'OpenAI-compatible endpoint from Engine' }
  };

  // v2.7 saved-state aliases -> v2.8 real catalog ids. The removed fake "free ChatGPT" aliases land on
  // the one real keyless text model (Pollinations openai-fast = Nemotron 3.5 Lightning); legacy
  // Claude/DeepSeek shorthands land on the concrete model they were pinned to.
  var MODEL_ALIASES = {
    'chatgpt-free': 'openai-fast', 'gpt-free': 'openai-fast', 'gpt-openai': 'openai-fast',
    'gpt-oss': 'openai-fast', 'gpt-oss-20b': 'openai-fast', 'gpt-reasoning': 'openai-fast',
    'claude-opus': 'claude-opus-5-6', 'claude-sonnet': 'claude-sonnet-5-5', 'claude-haiku': 'claude-haiku-5-5',
    'deepseek-flash': 'deepseek-v4.1-flash',
    // v2.7 ids no longer in the live Zen list -> closest real current id
    'gpt-6.1-terra': 'gpt-5.6-terra', 'gpt-reserve': 'gpt-6.3-astra'
  };

  // Picker grouping (label + order). Every entry in MODELS carries provider: one of these keys.
  var PROVIDER_LABELS = {
    openai: 'ChatGPT \u00b7 OpenAI', anthropic: 'Claude \u00b7 Anthropic', google: 'Gemini \u00b7 Google',
    xai: 'Grok \u00b7 xAI', deepseek: 'DeepSeek', pollinations: 'Nemotron \u00b7 Pollinations (free)',
    llm7: 'LLM7 (free tier)', opencode: 'OpenCode (free)', qwen: 'Qwen \u00b7 Alibaba', zai: 'GLM \u00b7 Z.ai',
    moonshot: 'Kimi \u00b7 Moonshot', minimax: 'MiniMax', mistral: 'Mistral', meta: 'Muse \u00b7 Meta',
    nvidia: 'Nemotron \u00b7 NVIDIA', tencent: 'Hy \u00b7 Tencent', xiaomi: 'MiMo \u00b7 Xiaomi',
    amazon: 'Amazon', recursive: 'Flint \u00b7 Recursive', custom: 'Custom',
    bytedance: 'Seedance \u00b7 ByteDance', hexgrad: 'Kokoro', cartesia: 'Sonic \u00b7 Cartesia', cohere: 'Cohere',
    voyage: 'Voyage', baai: 'BAAI', typesafe: 'Jev \u00b7 TypeSafe', ollama: 'Local \u00b7 Ollama', other: 'Other'
  };
  var PROVIDER_ORDER = ['openai', 'anthropic', 'google', 'xai', 'deepseek', 'pollinations', 'llm7', 'opencode', 'ollama',
    'qwen', 'zai', 'moonshot', 'minimax', 'mistral', 'meta', 'nvidia', 'tencent', 'xiaomi', 'amazon', 'recursive',
    'bytedance', 'hexgrad', 'cartesia', 'cohere', 'voyage', 'baai', 'typesafe', 'other', 'custom'];
  var DEFAULT_MODEL = 'openai-fast';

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
      v: 2,
      chats: [],
      activeChatId: null,
      model: DEFAULT_MODEL,
      usage: [],
      media: [],
      settings: {
        anthropicKey: '', openaiKey: '', geminiKey: '', xaiKey: '', deepseekKey: '', zenKey: '',
        customBase: '', customKey: '', customModel: '',
        pollinationsKey: '', bridgeBase: '', bridgeCode: '', videoSeconds: VIDEO_DEFAULT_SECONDS, theme: 'dark',
        ollamaBase: '', ollamaModels: [],
        fallbackEnabled: true, fallbackChain: DEFAULT_FALLBACK_CHAIN.slice(),
        pinHash: '', pinSalt: '', catalogAt: 0,
        zenKeyCheck: null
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
    var rawModel = MODEL_ALIASES[raw.model] || raw.model;
    if (rawModel && MODELS[rawModel]) s.model = rawModel;
    if (raw.settings && typeof raw.settings === 'object') {
      ['anthropicKey', 'openaiKey', 'geminiKey', 'xaiKey', 'deepseekKey', 'zenKey', 'customBase', 'customKey', 'customModel', 'pollinationsKey', 'bridgeBase', 'bridgeCode', 'ollamaBase', 'pinHash', 'pinSalt'].forEach(function (k) {
        if (typeof raw.settings[k] === 'string') s.settings[k] = raw.settings[k];
      });
      s.settings.bridgeBase = String(s.settings.bridgeBase || '').trim();
      s.settings.bridgeCode = String(s.settings.bridgeCode || '').trim();
      s.settings.ollamaBase = String(s.settings.ollamaBase || '').trim().replace(/\/+$/, '');
      s.settings.theme = raw.settings.theme === 'light' ? 'light' : 'dark';
      if (raw.settings.videoSeconds != null) s.settings.videoSeconds = clamp(raw.settings.videoSeconds, VIDEO_MIN_SECONDS, VIDEO_MAX_SECONDS);
      if (Array.isArray(raw.settings.ollamaModels)) {
        s.settings.ollamaModels = raw.settings.ollamaModels.filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.trim(); }).slice(0, 60);
      }
      if (raw.settings.fallbackEnabled === false) s.settings.fallbackEnabled = false;
      if (Array.isArray(raw.settings.fallbackChain)) {
        var fc = raw.settings.fallbackChain.filter(function (x) { return typeof x === 'string' && x.trim(); }).map(function (x) { return x.trim(); });
        if (fc.length) s.settings.fallbackChain = fc.slice(0, 12);
      }
      if (raw.settings.catalogAt != null) s.settings.catalogAt = Number(raw.settings.catalogAt) || 0;
      if (raw.settings.zenKeyCheck && typeof raw.settings.zenKeyCheck === 'object') {
        var zc = raw.settings.zenKeyCheck;
        if (typeof zc.fp === 'string' && zc.fp) {
          s.settings.zenKeyCheck = {
            fp: zc.fp.slice(0, 32), state: String(zc.state || '').slice(0, 24), ok: !!zc.ok,
            status: Number(zc.status) || 0, at: Number(zc.at) || 0, msg: String(zc.msg || '').slice(0, 300)
          };
        }
      }
    }
    if (Array.isArray(raw.usage)) {
      s.usage = raw.usage.filter(function (u) { return u && typeof u === 'object'; }).slice(-USAGE_MAX).map(function (u) {
        return {
          t: Number(u.t) || 0, model: String(u.model || ''), provider: String(u.provider || ''), ok: u.ok !== false,
          ms: Math.max(0, Number(u.ms) || 0), chars: Math.max(0, Number(u.chars) || 0),
          via: String(u.via || ''), err: String(u.err || '').slice(0, 160), fallback: !!u.fallback
        };
      });
    }
    if (Array.isArray(raw.media)) {
      s.media = raw.media.filter(function (m) { return m && typeof m === 'object' && m.id && m.kind; }).slice(0, MEDIA_MAX).map(function (m) {
        var out = {
          id: String(m.id), kind: String(m.kind), model: String(m.model || ''), label: String(m.label || ''),
          prompt: String(m.prompt || '').slice(0, 600), at: Number(m.at) || Date.now(),
          native: !!m.native, refId: String(m.refId || m.id), mime: String(m.mime || 'application/octet-stream'),
          ext: String(m.ext || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 8), size: Math.max(0, Number(m.size) || 0)
        };
        return out;
      });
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
    var s = null;
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) s = normalizeState(JSON.parse(raw));
    } catch (e) {}
    if (!s) s = defaultState();
    // v2.9: on the APK the provider keys live in the Android Keystore vault (OciNative.vaultGet),
    // not in localStorage - overlay them after the JSON state loads.
    if (vaultAvailable()) {
      state = s;
      vaultLoadSecrets();
      s = state;
    }
    return s;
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
      localStorage.setItem(STORE_KEY, JSON.stringify(vaultAvailable() ? vaultSealState() : state));
      return true;
    } catch (e) {
      // Phone storage quota hit: shed attachment preview thumbnails first (text stays), retry once.
      if (shedThumbs()) {
        try { localStorage.setItem(STORE_KEY, JSON.stringify(vaultAvailable() ? vaultSealState() : state)); return true; } catch (e2) {}
      }
      if (!quotaWarned) { quotaWarned = true; toast('Phone storage is full - delete old chats'); }
      return false;
    }
  }
  function saveStateQuiet() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(vaultAvailable() ? vaultSealState() : state)); } catch (e) {}
  }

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

  // Gemini generateContent body from chat history: roles user/model, image data URLs -> inlineData
  // (camelCase fields per generativelanguage.googleapis.com v1beta), system -> systemInstruction.
  function toGeminiRequest(history, system) {
    var contents = [];
    function push(role, parts) {
      if (!parts.length) return;
      if (contents.length && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts = contents[contents.length - 1].parts.concat(parts);
      } else {
        contents.push({ role: role, parts: parts });
      }
    }
    for (var i = 0; i < history.length; i++) {
      var h = history[i] || {};
      var text = String(h.text || '').trim();
      if (h.role === 'assistant') { if (text) push('model', [{ text: text }]); continue; }
      var imgs = Array.isArray(h.images) ? h.images : [];
      var parts = [{ text: text || 'Look at the attached image.' }];
      for (var k = 0; k < imgs.length; k++) {
        var dp = dataUrlParts(imgs[k] && imgs[k].url);
        if (dp) parts.push({ inlineData: { mimeType: dp.media_type, data: dp.data } });
      }
      if (!text && parts.length === 1 && !imgs.length) continue;
      push('user', parts);
    }
    while (contents.length && contents[0].role !== 'user') contents.shift();
    if (!contents.length) contents.push({ role: 'user', parts: [{ text: '(continue)' }] });
    var body = { contents: contents, generationConfig: { maxOutputTokens: 8192 } };
    if (system) body.systemInstruction = { parts: [{ text: String(system) }] };
    return body;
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

  // Gemini stream: SSE lines of {candidates:[{content:{parts:[{text}|{thought:true,text}]}}]},
  // or a plain JSON array when the endpoint answers without alt=sse. Thought parts are dropped.
  function geminiChunkText(j) {
    if (!j || typeof j !== 'object') return '';
    if (j.error) throw new Error(String(j.error.message || JSON.stringify(j.error)));
    var out = '';
    var cands = Array.isArray(j.candidates) ? j.candidates : [];
    for (var c = 0; c < cands.length; c++) {
      var parts = (cands[c] && cands[c].content && cands[c].content.parts) || [];
      for (var p = 0; p < parts.length; p++) {
        var part = parts[p];
        if (!part || part.thought || typeof part.text !== 'string') continue;
        out += part.text;
      }
    }
    return out;
  }
  async function consumeGeminiStream(res, onDelta, signal) {
    var filt = createThinkFilter(onDelta);
    var emit = function (t) { if (t) filt.push(t); };
    var take = function (obj) {
      var items = Array.isArray(obj) ? obj : [obj];
      for (var i = 0; i < items.length; i++) { var t = geminiChunkText(items[i]); if (t) emit(t); }
    };
    var ctype = String(res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '').toLowerCase();
    if (ctype.indexOf('application/json') >= 0 && ctype.indexOf('event-stream') < 0) {
      take(await res.json());
      filt.flush();
      return;
    }
    if (!res.body || !res.body.getReader) {
      var text = await res.text();
      var parsed = null;
      try { parsed = JSON.parse(text); } catch (e) {}
      if (parsed) { take(parsed); filt.flush(); return; }
      var lines0 = text.split('\n');
      for (var a = 0; a < lines0.length; a++) {
        var l0 = lines0[a].trim();
        if (l0.indexOf('data:') !== 0) continue;
        var pl0 = l0.slice(5).trim();
        if (!pl0 || pl0 === '[DONE]') continue;
        try { take(JSON.parse(pl0)); } catch (e) {}
      }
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
      take(obj);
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
    var retryAfter = 0;
    try {
      var ra = res && res.headers && res.headers.get ? res.headers.get('retry-after') : '';
      if (ra) {
        var rn = Number(ra);
        if (!isFinite(rn)) {
          var rd = Date.parse(String(ra));
          if (!isNaN(rd)) rn = Math.max(0, Math.round((rd - Date.now()) / 1000));
        }
        if (isFinite(rn) && rn > 0) retryAfter = Math.round(rn);
      }
    } catch (e) {}
    return { code: String(code || ''), message: message, retryAfter: retryAfter };
  }

  function waitLabel(secs) {
    var n = Math.max(1, Math.round(Number(secs) || 0));
    if (n < 90) return n + 's';
    return '~' + Math.ceil(n / 60) + ' min';
  }

  function waitHint(message) {
    var s = String(message || '');
    var m = /retry(?:\s+after|\s+in)?\s*(\d+)\s*(?:s\b|secs?\b|seconds?\b)/i.exec(s) || /(\d+)\s*(?:s\b|secs?\b|seconds?\b)/i.exec(s);
    if (!m) return 0;
    var n = Number(m[1]);
    return isFinite(n) && n > 0 ? n : 0;
  }

  // v2.10: turn Zen's raw HTTP status into the real cause + the next step. `keyed` = the attempt
  // sent a saved Zen key (so a 401/402 is about that key/account, not about a keyless request).
  function zenErrMessage(status, info, keyed) {
    info = info || {};
    var code = String(info.code || '');
    var msg = String(info.message || '').replace(/\s+/g, ' ').trim();
    var secs = Number(info.retryAfter) || waitHint(msg) || 0;
    if (status === 401 || status === 403) {
      if (keyed) return 'Zen rejected the key (HTTP ' + status + (msg ? ': ' + msg : '') + ') - replace the Zen key in Engine';
      return 'Zen needs a key for this model (HTTP ' + status + ') - add a Zen API key in Engine';
    }
    if (status === 402) {
      return 'Zen balance is empty for paid models (HTTP 402) - add credit in the OpenCode Console (opencode.ai/console, Billing), or pick a zero-cost/free model';
    }
    if (status === 429) {
      var head = /FreeUsageLimit|Free usage limit/i.test(code + ' ' + msg) ? 'Zen free quota for this network is used up (HTTP 429)' : 'Zen rate limit (HTTP 429)';
      return head + (secs ? ' - retry in ' + waitLabel(secs) : '') + (keyed ? '; paid Zen models need a Zen key with account balance' : '');
    }
    if (status === 400 || status === 404 || status === 422) {
      return 'Zen answered HTTP ' + status + (msg ? ': ' + msg : '') + ' - the model id or surface was refused';
    }
    return 'Zen HTTP ' + status + (msg ? ': ' + msg : '');
  }

  // v2.10: Zen key verification + picker key hints. The probe posts to the same endpoint the chat
  // uses with a zero-cost model and a tiny max_tokens: 401/403 = rejected; 200 = accepted and
  // answered; 429 = accepted but the free quota for this network is used up; 402 = accepted but
  // the account balance is empty. The verdict is stamped with the key fingerprint so editing the
  // key invalidates it. Nothing here ever logs or returns the key itself.
  var ZEN_PROBE_MODEL = 'big-pickle';
  function zenKeySaved() { return !!String((state && state.settings && state.settings.zenKey) || '').trim(); }
  function zenKeyFp(key) { key = String(key || '').trim(); return key ? shortHash(key) : ''; }
  function zenFreeIds() { return Object.keys(MODELS).filter(function (id) { return MODELS[id] && MODELS[id].kind === 'zen-free'; }); }
  function zenCheckFor(key) {
    var zc = state && state.settings && state.settings.zenKeyCheck;
    if (!zc || !key || zc.fp !== zenKeyFp(key)) return null;
    return zc;
  }
  function zenVerifySummary(zc, hasKey, freeCount) {
    var fc = freeCount == null ? zenFreeIds().length : freeCount;
    if (!hasKey) return 'No key saved - the ' + fc + ' zero-cost Zen models still answer keyless on the public bearer (rate-limited per network IP; HTTP 429 when that quota is used up). Paid Zen models show the key prompt.';
    if (!zc) return 'Key saved - not verified yet. Tap "Verify key" for a live probe against opencode.ai.';
    var when = zc.at ? relTime(zc.at) : '';
    if (zc.state === 'ok') return 'Verified ' + when + ' - Zen accepted the key and ' + ZEN_PROBE_MODEL + ' answered (HTTP ' + zc.status + ').';
    if (zc.state === 'accepted_quota') return 'Key accepted ' + when + ' (HTTP 429) - the ' + ZEN_PROBE_MODEL + ' probe is rate-limited for this network right now, so the key itself is valid. Paid Zen models still need a positive account balance.';
    if (zc.state === 'accepted_empty') return 'Key accepted ' + when + ' but the account balance is empty (HTTP 402) - paid Zen models will not answer until credit is added in the OpenCode Console billing page.';
    if (zc.state === 'bad') return 'Key rejected ' + when + ' (HTTP ' + zc.status + '): ' + (zc.msg || 'Invalid credential') + '. Paste a fresh key from opencode.ai/console.';
    return 'Not verified ' + when + ' (HTTP ' + (zc.status || '?') + '): ' + (zc.msg || 'no answer from opencode.ai') + '.';
  }
  function zenCheckToast(zc) {
    if (!zc) return 'Zen key not verified';
    if (zc.state === 'ok') return 'Zen key verified - key accepted';
    if (zc.state === 'accepted_quota') return 'Zen key accepted - free probe is rate-limited here (HTTP 429)';
    if (zc.state === 'accepted_empty') return 'Zen key accepted - balance is empty (HTTP 402)';
    if (zc.state === 'bad') return 'Zen rejected this key (HTTP ' + zc.status + ')';
    return 'Zen verify failed: ' + (zc.msg || ('HTTP ' + zc.status));
  }
  async function verifyZenKey(key) {
    key = String(key || '').trim();
    if (!key) throw new Error('Enter a Zen API key first');
    var res;
    try {
      res = await apiFetch(ZEN_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + key },
        body: JSON.stringify({ model: ZEN_PROBE_MODEL, messages: [{ role: 'user', content: 'Reply with OK.' }], max_tokens: 16, stream: false }),
        cache: 'no-store'
      }, null, 30000);
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      return { fp: zenKeyFp(key), state: 'network', ok: false, status: 0, at: Date.now(), msg: shortErr(e) };
    }
    if (res.ok) {
      try { await res.text(); } catch (e) {}
      return { fp: zenKeyFp(key), state: 'ok', ok: true, status: res.status, at: Date.now(), msg: 'key accepted' };
    }
    var info = await readErrorBody(res);
    var st = res.status;
    if (st === 401 || st === 403) return { fp: zenKeyFp(key), state: 'bad', ok: false, status: st, at: Date.now(), msg: String(info.message || 'Invalid credential').slice(0, 200) };
    if (st === 402) return { fp: zenKeyFp(key), state: 'accepted_empty', ok: true, status: st, at: Date.now(), msg: String(info.message || '').slice(0, 200) };
    if (st === 429) return { fp: zenKeyFp(key), state: 'accepted_quota', ok: true, status: st, at: Date.now(), msg: String(info.message || '').slice(0, 200) };
    return { fp: zenKeyFp(key), state: 'http_' + st, ok: false, status: st, at: Date.now(), msg: String(info.message || '').slice(0, 200) };
  }
  async function runZenVerify() {
    var keyVal = String((state.settings && state.settings.zenKey) || '').trim();
    var st = (typeof document !== 'undefined') ? document.getElementById('zenStatus') : null;
    var btn = (typeof document !== 'undefined') ? document.getElementById('verifyZenKey') : null;
    if (!keyVal) {
      if (st) st.textContent = 'Enter a Zen API key and tap Save key first.';
      toast('Enter a Zen API key first');
      return null;
    }
    if (btn) { btn.disabled = true; btn.textContent = 'Verifying\u2026'; }
    if (st) st.textContent = 'Checking the key live against opencode.ai \u2026';
    try {
      var zc = await verifyZenKey(keyVal);
      if (String((state.settings && state.settings.zenKey) || '').trim() !== keyVal) return zc;
      state.settings.zenKeyCheck = zc;
      saveState();
      if (dom && dom.engine && typeof renderEngine === 'function') renderEngine();
      toast(zenCheckToast(zc));
      return zc;
    } catch (e) {
      if (st) st.textContent = 'Verify failed: ' + shortErr(e);
      toast('Verify failed: ' + shortErr(e));
      if (btn) { btn.disabled = false; btn.textContent = 'Verify key'; }
      return null;
    }
  }
  // Pickers: why a model needs a key right now (drives the KEY tag + the post-pick toast).
  function modelKeyHint(m) {
    if (!m) return '';
    var s = (state && state.settings) || {};
    var zk = !!String(s.zenKey || '').trim();
    var brand = { openai: 'OpenAI', anthropic: 'Anthropic', google: 'Gemini', xai: 'xAI', deepseek: 'DeepSeek' }[m.kind];
    if (brand) {
      var vk = { openai: 'openaiKey', anthropic: 'anthropicKey', google: 'geminiKey', xai: 'xaiKey', deepseek: 'deepseekKey' }[m.kind];
      if (String(s[vk] || '').trim()) return '';
      return zk ? '' : brand + ' or Zen API key needed (Engine)';
    }
    if (m.kind === 'zen') return zk ? '' : 'needs a Zen API key + account balance (Engine)';
    if (m.kind === 'catalog' && !m.free) return zk ? '' : 'needs a Zen API key + account balance (Engine)';
    return '';
  }

  // Shared OpenAI-compatible POST + SSE consumption for the vendor APIs (OpenAI, xAI, DeepSeek)
  // and the keyless free endpoints (LLM7, Pollinations). Only the exact id in `model` is sent;
  // errors carry vendor + status and throw - nothing here picks another model.
  async function postOpenAiCompatible(opts) {
    var body = JSON.stringify({ model: opts.model, messages: opts.messages, stream: true });
    var res;
    try {
      res = await apiFetch(opts.endpoint, {
        method: 'POST',
        headers: opts.headers,
        body: body,
        cache: 'no-store'
      }, opts.signal, opts.timeoutMs || 120000);
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      throw new Error(opts.label + ' unreachable: ' + (e && e.message ? e.message : e));
    }
    if (!res.ok) {
      var info = await readErrorBody(res);
      var err = new Error(opts.label + ' ' + res.status + ': ' + info.message);
      err.status = res.status;
      err.code = info.code || '';
      throw err;
    }
    var got = false;
    var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
    try {
      await consumeOpenAiStream(res, emit, opts.signal);
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      if (got) throw e;
      throw new Error(opts.label + ' stream: ' + shortErr(e));
    }
    if (!got) throw new Error(opts.label + ' ' + opts.model + ': empty reply');
    return { model: opts.model, provider: opts.label };
  }

  // LLM7.io turbo tier - the 3 keyless models from api.llm7.io. Exact id, no retry under another id.
  async function callLlm7(opts) {
    var model = String(opts.model || '').trim();
    if (!model) throw new Error('LLM7: no model selected');
    var msgs = fitMessagesForFree(buildOpenAiMessages(opts.messages, opts.system), LLM7_CHAR_LIMIT);
    return await postOpenAiCompatible({
      endpoint: LLM7_ENDPOINT, headers: { 'content-type': 'application/json' },
      label: 'LLM7', model: model, messages: msgs, onDelta: opts.onDelta, signal: opts.signal,
      timeoutMs: opts.timeoutMs || 110000
    });
  }

  // Pollinations text free: the one live-probed keyless text route (openai-fast, served by
  // Nemotron 3.5 Lightning 30B). Exact alias only; 402/429 records the per-IP free-limit cooldown
  // (1 request / 45 s) and throws so the chat shows the wait instead of switching to another model.
  async function callFree(opts) {
    var model = String(opts.model || 'openai-fast');
    var msgs = fitMessagesForFree(buildOpenAiMessages(opts.messages, opts.system), FREE_CHAR_LIMIT);
    var remain = Math.ceil((freeCooldownUntil - Date.now()) / 1000);
    if (remain > 0) {
      var ce = new Error('rate-limited - retry in ' + remain + 's');
      ce.status = 429; ce.cooldown = remain;
      throw ce;
    }
    try {
      var r = await postOpenAiCompatible({
        endpoint: FREE_ENDPOINT, headers: { 'content-type': 'application/json' },
        label: 'Pollinations free', model: model, messages: msgs, onDelta: opts.onDelta, signal: opts.signal,
        timeoutMs: opts.timeoutMs || 110000
      });
      freeCooldownUntil = 0;
      return r;
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      if (e && (e.status === 402 || e.status === 429 || e.code === 'FREE_LIMIT' || /free limit|rate limit|too many requests/i.test(String(e.message || '')))) {
        var hint = waitHint(e.message) || 45;
        freeCooldownUntil = Math.max(freeCooldownUntil, Date.now() + hint * 1000);
        var le = new Error('rate-limited - retry in ' + hint + 's (' + shortErr(e) + ')');
        le.status = e.status || 429; le.cooldown = hint;
        throw le;
      }
      throw e;
    }
  }

  // OpenAI direct - api.openai.com chat completions, exact catalog id (gpt-5.4, gpt-6.3-astra, ...).
  async function callOpenAi(opts) {
    return await postOpenAiCompatible({
      endpoint: OPENAI_ENDPOINT,
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + opts.key },
      label: 'OpenAI', model: String(opts.model || ''),
      messages: buildOpenAiMessages(opts.messages, opts.system),
      onDelta: opts.onDelta, signal: opts.signal, timeoutMs: opts.timeoutMs || 120000
    });
  }

  // xAI Grok direct - api.x.ai chat completions, exact catalog id (grok-4.7, grok-build-0.1, ...).
  async function callXai(opts) {
    return await postOpenAiCompatible({
      endpoint: XAI_ENDPOINT,
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + opts.key },
      label: 'xAI', model: String(opts.model || ''),
      messages: buildOpenAiMessages(opts.messages, opts.system),
      onDelta: opts.onDelta, signal: opts.signal, timeoutMs: opts.timeoutMs || 120000
    });
  }

  // DeepSeek direct - api.deepseek.com, exact DeepSeek API name (deepseek-flash / deepseek-v4-pro).
  async function callDeepSeek(opts) {
    return await postOpenAiCompatible({
      endpoint: DEEPSEEK_ENDPOINT,
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + opts.key },
      label: 'DeepSeek', model: String(opts.model || ''),
      messages: buildOpenAiMessages(opts.messages, opts.system),
      onDelta: opts.onDelta, signal: opts.signal, timeoutMs: opts.timeoutMs || 120000
    });
  }

  // Anthropic direct - POST /v1/messages, exact Claude id (claude-opus-5-6, ...). Single model:
  // any 400/401/404/429/5xx throws that model's error; no other Claude id is tried.
  async function callClaude(opts) {
    var model = String(opts.model || '').trim();
    if (!model) throw new Error('Anthropic: no model selected');
    var messages = toAnthropicMessages(opts.messages);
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
    if (!res.ok) {
      var info = await readErrorBody(res);
      var err = new Error('Anthropic ' + res.status + ': ' + info.message);
      err.status = res.status;
      throw err;
    }
    var got = false;
    var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
    try {
      await consumeAnthropicStream(res, emit, opts.signal);
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      if (got) throw e;
      throw new Error('Anthropic stream: ' + shortErr(e));
    }
    if (!got) throw new Error('Anthropic ' + model + ': empty reply');
    return { model: model, provider: 'anthropic' };
  }

  // Google Gemini direct - generativelanguage.googleapis.com streamGenerateContent (SSE), exact id.
  // v1beta body: contents (user/model) + inlineData images + systemInstruction; key in x-goog-api-key.
  async function callGemini(opts) {
    var model = String(opts.model || '').trim();
    if (!model) throw new Error('Gemini: no model selected');
    var url = GEMINI_ENDPOINT_BASE + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
    var res;
    try {
      res = await apiFetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': opts.key },
        body: JSON.stringify(toGeminiRequest(opts.messages, opts.system)),
        cache: 'no-store'
      }, opts.signal, opts.timeoutMs || 120000);
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      throw new Error('Gemini unreachable: ' + (e && e.message ? e.message : e));
    }
    if (!res.ok) {
      var info = await readErrorBody(res);
      var err = new Error('Gemini ' + res.status + ': ' + info.message);
      err.status = res.status;
      throw err;
    }
    var got = false;
    var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
    try {
      await consumeGeminiStream(res, emit, opts.signal);
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      if (got) throw e;
      throw new Error('Gemini stream: ' + shortErr(e));
    }
    if (!got) throw new Error('Gemini ' + model + ': empty reply');
    return { model: model, provider: 'google' };
  }

  // OpenCode Zen gateway. Exact id only.
  //  - free Zen models (opts.free=true): keyless "public" bearer; a saved Zen key is tried first,
  //    then the public bearer if the key was rejected or limited.
  //  - paid Zen models: the saved Zen key only (the public bearer cannot serve them).
  // A refused id or rejection throws the Zen status/message for that model - no other id is tried.
  async function callZen(opts) {
    var msgs = fitMessagesForFree(buildOpenAiMessages(opts.messages, opts.system), ZEN_CHAR_LIMIT);
    var model = String(opts.model || '').trim();
    if (!model) throw new Error('Zen: no model selected');
    var zenKey = String((state.settings && state.settings.zenKey) || '').trim();
    var auths = opts.free ? (zenKey ? [zenKey, 'public'] : ['public']) : (zenKey ? [zenKey] : []);
    if (!auths.length) throw new Error('needs a Zen API key - add it in Engine');
    var lastErr = null;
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
        }, opts.signal, opts.timeoutMs || 90000);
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
          throw new Error('Zen stream: ' + shortErr(e));
        }
        if (!got) throw new Error('Zen ' + model + ': empty reply');
        return { model: model, provider: 'zen' };
      }
      var info = await readErrorBody(res);
      var keyedA = auths[a] !== 'public';
      lastErr = new Error(zenErrMessage(res.status, info, keyedA));
      lastErr.status = res.status;
      lastErr.code = info.code || '';
      lastErr.retryAfter = info.retryAfter || 0;
      if (opts.free && a < auths.length - 1 && (res.status === 401 || res.status === 403 || res.status === 429)) continue;
      throw lastErr;
    }
    throw lastErr;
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

  function shortErr(e) { return String(e && e.message ? e.message : e).replace(/\s+/g, ' ').slice(0, 240); }

  // v2.8 exact routing. The picked model's own kind decides the endpoint; the exact id is sent;
  // when a vendor API is not reachable and the operator saved a Zen key, the SAME id is tried via
  // OpenCode Zen. Nothing falls back to a different model: failure throws a provider/model error
  // (or the missing-key prompt) that sendMessage shows on the assistant bubble.
  async function streamReply(chat, assistant, opts) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('No internet on this network - turn on Wi-Fi or mobile data, then tap Retry.');
    }
    var cfg = MODELS[state.model];
    if (!cfg) throw new Error('Unknown model "' + state.model + '" - pick a model from the list.');
    var baseHistory = collectHistory(chat, assistant);
    var history = baseHistory;
    var sys = buildSystemPrompt({ wantImage: opts.wantImage, wantVideo: opts.wantVideo });
    var onDelta = function (t) { if (!t) return; assistant.text += t; schedulePendingRender(assistant); };
    var setStatus = function (st) { assistant.status = st; schedulePendingRender(assistant); };
    assistant.routeNote = '';
    var signal = state.abort ? state.abort.signal : undefined;
    var s = state.settings || {};
    var zenKey = String(s.zenKey || '').trim();

    async function resetPartial() { assistant.text = ''; schedulePendingRender(assistant); }
    function route(provider, model, extra) {
      assistant.routeNote = provider + ' \u00b7 ' + model + (extra ? ' (' + extra + ')' : '');
    }

    async function runOnce() {
      var k = cfg.kind;
      if (k === 'custom') {
        var base = String(s.customBase || '').trim();
        var cmodel = String(s.customModel || '').trim();
        if (!base || !cmodel) throw new Error('Custom API is not configured - add the Base URL and model in Engine.');
        setStatus('Asking Custom API \u00b7 ' + cmodel + '.');
        await callCustom({ base: base, key: s.customKey || '', model: cmodel, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
        route('Custom API', cmodel);
        return;
      }
      if (k === 'free') {
        setStatus('Asking Pollinations free \u00b7 ' + cfg.id + '.');
        try {
          var fr = await callFree({ model: cfg.id, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          route('Pollinations free', (cfg.served ? fr.model + ' \u2192 ' + cfg.served : fr.model));
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          throw new Error(cfg.label + ' (' + cfg.id + ') on Pollinations free: ' + shortErr(e));
        }
      }
      if (k === 'llm7') {
        setStatus('Asking LLM7 free \u00b7 ' + cfg.id + '.');
        try {
          var lr = await callLlm7({ model: cfg.id, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          route('LLM7 free', lr.model);
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          throw new Error(cfg.label + ' (' + cfg.id + ') on LLM7: ' + shortErr(e));
        }
      }
      if (k === 'zen-free') {
        setStatus('Asking OpenCode Zen free \u00b7 ' + cfg.id + '.');
        try {
          var zf = await callZen({ model: cfg.id, free: true, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          route('OpenCode Zen free', zf.model);
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          throw new Error(cfg.label + ' (' + cfg.id + ') on OpenCode Zen free: ' + shortErr(e));
        }
      }
      if (k === 'catalog') {
        var cmeta = metaFor(cfg.id) || {};
        var cbase = String(cmeta.base || '');
        var cpath = String(cmeta.path || '');
        var csurf = String(cmeta.surface || cfg.api || 'chat-completions');
        if (!cbase) {
          var rawCat = ZEN_CATALOG[cfg.id];
          var cap = rawCat ? catalogApiOf(rawCat, csurf) : null;
          if (cap) { cbase = cap.base; cpath = cap.path; }
        }
        if (!cbase) throw new Error(cfg.label + ' (' + cfg.id + ') has no gateway route in the live catalog - refresh the catalog in Engine.');
        setStatus('Asking ' + cfg.label + ' via OpenCode Zen (' + csurf + ').');
        try {
          var cg = await callZenGateway({ api: csurf, base: cbase, path: cpath, model: cfg.id, free: !!cfg.free, altGenerateContent: !!cmeta.hasGenerateContent, system: sys, messages: history, onDelta: onDelta, signal: signal });
          route('OpenCode Zen', cg.model + ' \u00b7 ' + (cg.route || csurf), cfg.free ? 'free' : '');
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          throw new Error(cfg.label + ' (' + cfg.id + ') via OpenCode Zen: ' + shortErr(e));
        }
      }
      if (k === 'ollama') {
        setStatus('Asking local Ollama \u00b7 ' + cfg.id + '.');
        try {
          await callOllama({ base: cfg.ollamaBase || String(s.ollamaBase || ''), model: cfg.id, system: sys, messages: history, onDelta: onDelta, signal: signal });
          route('Ollama local', cfg.id, 'unlimited \u00b7 on your network');
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          throw new Error(cfg.label + ' (' + cfg.id + ') on Ollama: ' + shortErr(e));
        }
      }
      if (k === 'zen') {
        if (!zenKey) throw new Error(cfg.label + ' (' + cfg.id + ') needs an OpenCode Zen API key - add it in Engine.');
        setStatus('Asking OpenCode Zen \u00b7 ' + cfg.id + '.');
        var zmeta = metaFor(cfg.id) || {};
        var zerr1 = null;
        if (zmeta.base && zmeta.surface && zmeta.surface !== 'chat-completions') {
          try {
            var zg = await callZenGateway({ api: zmeta.surface, base: zmeta.base, path: zmeta.path || '', model: cfg.id, free: false, altGenerateContent: !!zmeta.hasGenerateContent, system: sys, messages: history, onDelta: onDelta, signal: signal });
            route('OpenCode Zen', zg.model + ' \u00b7 ' + (zg.route || zmeta.surface));
            return;
          } catch (e) {
            if (e && e.name === 'AbortError') throw e;
            await resetPartial();
            zerr1 = e;
          }
        }
        try {
          var zp = await callZen({ model: cfg.id, free: false, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          route('OpenCode Zen', zp.model, zerr1 ? 'catalog surface ' + zmeta.surface + ' failed: ' + shortErr(zerr1) : '');
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          throw new Error(cfg.label + ' (' + cfg.id + ') via OpenCode Zen: ' + shortErr(e) + (zerr1 ? ' | gateway ' + zmeta.surface + ': ' + shortErr(zerr1) : ''));
        }
      }
      // Direct-first brands: vendor API with the Engine key, then the same id via OpenCode Zen
      // when a Zen key is saved. DeepSeek's vendor API uses its own name (cfg.api).
      var table = {
        openai: { key: 'openaiKey', brand: 'OpenAI', call: callOpenAi },
        anthropic: { key: 'anthropicKey', brand: 'Anthropic', call: callClaude },
        google: { key: 'geminiKey', brand: 'Google Gemini', call: callGemini },
        xai: { key: 'xaiKey', brand: 'xAI', call: callXai },
        deepseek: { key: 'deepseekKey', brand: 'DeepSeek', call: callDeepSeek }
      };
      var d = table[k];
      if (!d) throw new Error('No route for model kind "' + k + '" (' + cfg.id + ')');
      var key = String(s[d.key] || '').trim();
      var directModel = k === 'deepseek' ? (cfg.api || cfg.id) : cfg.id;
      var directErr = null;
      if (key) {
        setStatus('Asking ' + d.brand + ' \u00b7 ' + directModel + '.');
        try {
          var dr = await d.call({ key: key, model: directModel, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal, timeoutMs: 120000 });
          route(d.brand + ' direct', (dr && dr.model) || directModel);
          return;
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          await resetPartial();
          directErr = e;
        }
      }
      if (zenKey) {
        setStatus('Trying ' + cfg.label + ' via OpenCode Zen.');
        var bmeta = metaFor(cfg.id) || {};
        var bzerr = null;
        if (bmeta.base && bmeta.surface && bmeta.surface !== 'chat-completions') {
          try {
            var bg = await callZenGateway({ api: bmeta.surface, base: bmeta.base, path: bmeta.path || '', model: cfg.id, free: false, altGenerateContent: !!bmeta.hasGenerateContent, system: sys, messages: history, onDelta: onDelta, signal: signal });
            route('OpenCode Zen ' + (bg.route || bmeta.surface), bg.model, directErr ? d.brand + ' direct failed: ' + shortErr(directErr) : '');
            return;
          } catch (e3) {
            if (e3 && e3.name === 'AbortError') throw e3;
            await resetPartial();
            bzerr = e3;
          }
        }
        try {
          var zr = await callZen({ model: cfg.id, free: false, system: sys, messages: history, onDelta: onDelta, setStatus: setStatus, signal: signal });
          route('OpenCode Zen', zr.model, directErr ? d.brand + ' direct failed: ' + shortErr(directErr) : (bzerr ? 'gateway failed: ' + shortErr(bzerr) : ''));
          return;
        } catch (e2) {
          if (e2 && e2.name === 'AbortError') throw e2;
          await resetPartial();
          var zmsg = shortErr(e2) + (bzerr ? ' | ' + bmeta.surface + ': ' + shortErr(bzerr) : '');
          if (directErr) throw new Error('Check keys in Engine - ' + cfg.id + ': ' + shortErr(directErr) + ' | Zen: ' + zmsg);
          throw new Error('Check your ' + d.brand + ' or Zen key in Engine - ' + cfg.id + ': ' + zmsg);
        }
      }
      if (directErr) throw new Error('Check your ' + d.brand + ' key in Engine - ' + directModel + ': ' + shortErr(directErr));
      throw new Error(cfg.label + ' (' + directModel + ') needs your ' + d.brand + ' API key (or a Zen key) - add it in Engine.');
    }

    // Vision safety net: if a route fails (or returns nothing) on a message carrying image input,
    // retry once on the SAME model/route with the images stripped - document text stays in the message.
    var visionIn = historyHasImages(baseHistory);
    try {
      await runOnce();
      if (visionIn && !String(assistant.text || '').trim()) throw new Error('empty reply for the attached image');
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      if (!visionIn) throw e;
      var partial = String(assistant.text || '').trim();
      var msg = shortErr(e);
      // Key prompts, config and transport errors are not image rejections - show them as-is.
      var routeIssue = /API key|needs an|needs your|in Engine|not configured|rate-limited|unreachable|No internet|offline/i.test(msg);
      if (routeIssue) throw e;
      var visionRefusal = /image|vision|multimodal|content|unsupported|invalid|400|415|422/i.test(msg);
      if (partial && !visionRefusal) throw e;
      assistant.text = '';
      assistant.routeNote = '';
      schedulePendingRender(assistant);
      setStatus('Image was not accepted on that route - retrying with the document text only.');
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

  // ------------------------------------------------------------------ v2.9 live catalog (GET /zen/v1/models)
  // The catalog is the authority for model ids, surfaces (chat-completions / messages / responses /
  // generate-content / images / videos / speech / transcriptions / embeddings / systemone), base URLs,
  // context, price and input/output modalities. Bundled chat entries keep their v2.8 routing; entries
  // that only exist in the live catalog are added as kind 'catalog' and called through the Zen gateway
  // with the exact id on the surface the catalog names. Media models populate the Media screen.
  var ZEN_CATALOG = {};          // id -> raw catalog entry (last fetched)
  var CATALOG_META = {};         // id -> { kind, surface, base, path, canon, ctx, free, price, inputs, outputs }
  // v2.10 bundled Zen surface map for the 92 chat models compiled from the live /zen/v1/models
  // catalog (2026-12-27): each id's own recommended surface + gateway base, so a saved Zen key
  // routes correctly even before the live catalog has loaded. applyCatalog() overwrites with the
  // fresh catalog values when it lands; metaFor() falls back to these.
  var ZEN_ROUTE_GROUPS = [
    ['chat-completions', 'https://opencode.ai/inference/openai/v1', '', false,
      ['deepseek-v4.1-flash-free','deepseek-v4-pro','deepseek-v4.1-flash','deepseek-v4.1-flash-fast','deepseek-v4.1-flash-ultra-fast','big-pickle','iceman-free','qwen3.8-max','qwen3.8-omni-flash','glm-5.3','glm-5.3-fast','glm-5.3-flash','kimi-k3','kimi-k3.1-pro','kimi-k3.1-pro-fast','minimax-m3.1-flash','minimax-m2.5','minimax-m2.7','minimax-m3','mistral-large-4','nemotron-3.5-lightning-free','nemotron-3.5-super-vl-free','nemotron-3.5-super-vl','hy4-flash-free','hy4','mimo-v2.6-flash-free','amazon-ergo-1.0','flint-v1.1-free']],
    ['interactions', 'https://opencode.ai/inference/google/v1beta', '', true,
      ['gemini-3.5-flash','gemini-3.5-flash-lite','gemini-3.6-flash','gemini-3.7-flash','gemini-3.8-flash','gemini-4-carbon','gemini-4-hydrogen','gemini-4-neon','gemini-helium']],
    ['messages', 'https://opencode.ai/inference/anthropic/v1', '', false,
      ['claude-fable-5','claude-fable-5-1','claude-fable-5-2','claude-haiku-4-5','claude-haiku-5-5','claude-opus-4-5','claude-opus-4-6','claude-opus-4-7','claude-opus-4-8','claude-opus-5','claude-opus-5-5','claude-opus-5-6','claude-sonnet-4-6','claude-sonnet-5','claude-sonnet-5-5','claude-sonnet-5-6','qwen3.5-plus','qwen3.6-plus','qwen3.8-flash']],
    ['responses', 'https://opencode.ai/inference/openai/v1', '', false,
      ['gpt-5','gpt-5-codex','gpt-5.1','gpt-5.1-codex','gpt-5.1-codex-max','gpt-5.1-codex-mini','gpt-5.2','gpt-5.2-codex','gpt-5.3-codex','gpt-5.3-codex-spark','gpt-5.4','gpt-5.4-mini','gpt-5.4-nano','gpt-5.4-pro','gpt-5.5','gpt-5.5-pro','gpt-5.6-luna','gpt-5.6-sol','gpt-5.6-terra','gpt-6-astra','gpt-6-luna','gpt-6-sol','gpt-6.1-sol','gpt-6.2-astra','gpt-6.2-sol','gpt-6.3-astra','grok-4.5','grok-4.6','grok-4.7','grok-build-0.1','muse-ember-1.1-free','muse-ember-1.0','muse-ember-1.1','muse-spark-1.2','muse-spark-1.3','muse-wonder-1.0']]
  ];
  var BUNDLED_META = (function () {
    var out = {};
    for (var i = 0; i < ZEN_ROUTE_GROUPS.length; i++) {
      var g = ZEN_ROUTE_GROUPS[i];
      for (var k = 0; k < g[4].length; k++) {
        out[g[4][k]] = { surface: g[0], base: g[1], path: g[2], hasGenerateContent: !!g[3], bundled: true };
      }
    }
    return out;
  })();
  function metaFor(id) { return CATALOG_META[id] || BUNDLED_META[id] || null; }
  var CATALOG_MEDIA = { image: [], video: [], speech: [], transcription: [], embedding: [], decision: [], realtime: [] };
  var CATALOG_CHAT_ADDED = [];   // ids added to MODELS from the live catalog
  var ZEN_GATEWAY_ORIGIN = 'https://opencode.ai/inference/';
  var POLLINATIONS_IMAGE = { id: '__pollinations_flux__', label: 'Pollinations Flux (free, no key)', kind: 'image', api: 'pollinations', base: 'https://image.pollinations.ai', free: true, outputs: ['image/jpeg'], provider: 'pollinations' };

  function lower(v) { return String(v == null ? '' : v).toLowerCase(); }

  function catalogKindOf(m) {
    var t = lower(m && m.type);
    if (t === 'chat' || t === 'image' || t === 'video' || t === 'speech' || t === 'transcription' ||
        t === 'embedding' || t === 'decision' || t === 'realtime') return t;
    var outs = (m && m.modalities && m.modalities.output) || [];
    for (var i = 0; i < outs.length; i++) {
      var o = lower(outs[i]);
      if (o.indexOf('video/') === 0) return 'video';
      if (o.indexOf('image/') === 0) return 'image';
      if (o.indexOf('audio/') === 0) return 'speech';
      if (o === 'embedding') return 'embedding';
      if (o === 'decision') return 'decision';
    }
    return 'other';
  }

  function catalogApiOf(m, preferred) {
    var api = (m && m.api) || {};
    var order = [preferred || (m && m.recommended_api)].concat(Object.keys(api));
    for (var i = 0; i < order.length; i++) {
      var k = order[i];
      if (k && api[k] && api[k].base_url) {
        return { api: String(k), base: String(api[k].base_url).replace(/\/+$/, ''), path: String(api[k].path || '') };
      }
    }
    if (m && m.recommended_api) {
      // Last resort: rebuild the gateway base from the surface name (same origin the catalog uses).
      return { api: String(m.recommended_api), base: '', path: '' };
    }
    return null;
  }

  var CANON_PROVIDER = [
    ['anthropic/', 'anthropic'], ['openai/', 'openai'], ['google/', 'google'], ['xai/', 'xai'], ['deepseek/', 'deepseek'],
    ['qwen/', 'qwen'], ['alibaba/', 'qwen'], ['zhipu/', 'zai'], ['z-ai/', 'zai'], ['moonshot/', 'moonshot'], ['minimax/', 'minimax'],
    ['mistral/', 'mistral'], ['meta/', 'meta'], ['nvidia/', 'nvidia'], ['tencent/', 'tencent'], ['xiaomi/', 'xiaomi'],
    ['amazon/', 'amazon'], ['bytedance/', 'bytedance'], ['hexgrad/', 'hexgrad'], ['cartesia/', 'cartesia'], ['cohere/', 'cohere'],
    ['voyage/', 'voyage'], ['baai/', 'baai'], ['typesafe/', 'typesafe'], ['recursive/', 'recursive']
  ];
  function catalogProvider(canon, ownedBy) {
    var c = lower(canon);
    for (var i = 0; i < CANON_PROVIDER.length; i++) if (c.indexOf(CANON_PROVIDER[i][0]) === 0) return CANON_PROVIDER[i][1];
    var o = lower(ownedBy);
    if (o === 'opencode') return 'opencode';
    return PROVIDER_LABELS[o] ? o : 'other';
  }

  function catalogIsFree(m) {
    var c = m && m.cost;
    if (!c || typeof c !== 'object') return false;
    var saw = false;
    for (var k in c) {
      if (!Object.prototype.hasOwnProperty.call(c, k) || k === 'multipliers') continue;
      var v = c[k];
      if (!v || typeof v !== 'object') continue;
      var ip = v.input && v.input.price != null ? Number(v.input.price) : null;
      var op = v.output && v.output.price != null ? Number(v.output.price) : null;
      if (ip != null || op != null) {
        saw = true;
        if ((Number(ip) || 0) > 0 || (Number(op) || 0) > 0) return false;
      }
    }
    return saw;
  }

  function catalogPriceText(m) {
    var c = m && m.cost;
    if (!c || typeof c !== 'object') return '';
    var bits = [];
    ['text', 'image', 'video', 'audio'].forEach(function (k) {
      var v = c[k];
      if (!v || typeof v !== 'object') return;
      var ip = v.input && v.input.price != null ? Number(v.input.price) : 0;
      var op = v.output && v.output.price != null ? Number(v.output.price) : 0;
      if (ip || op) bits.push('$' + ip + ' in / $' + op + ' out per M ' + k);
    });
    return bits.slice(0, 2).join(' \u00b7 ');
  }

  function catalogMediaEntry(m, kind) {
    var ap = catalogApiOf(m, m.recommended_api);
    var outs = (m.modalities && m.modalities.output) || [];
    var ins = (m.modalities && m.modalities.input) || [];
    return {
      id: String(m.id), label: String(m.name || m.id), kind: kind, api: ap ? ap.api : String(m.recommended_api || ''),
      base: ap ? ap.base : '', path: ap ? ap.path : '', canon: String(m.canonical_id || ''),
      provider: catalogProvider(m.canonical_id, m.owned_by), free: catalogIsFree(m),
      price: catalogPriceText(m), ctx: (m.limit && m.limit.context) || 0, inputs: ins, outputs: outs
    };
  }

  function mediaRank(e) {
    var f = e.free ? 0 : 1;
    return f + ':' + lower(e.label);
  }

  // Merge the live catalog over the bundled catalog. Returns how many new chat ids were added.
  function applyCatalog(list) {
    if (list && !Array.isArray(list) && Array.isArray(list.data)) list = list.data;
    if (!Array.isArray(list)) return 0;
    // Drop ids added by the previous catalog pass so a refreshed catalog (or a test reset) never
    // leaves stale catalog-only models in MODELS.
    for (var pi = 0; pi < CATALOG_CHAT_ADDED.length; pi++) {
      var oldId = CATALOG_CHAT_ADDED[pi];
      if (MODELS[oldId] && MODELS[oldId].kind === 'catalog') delete MODELS[oldId];
    }
    ZEN_CATALOG = {};
    CATALOG_META = {};
    CATALOG_CHAT_ADDED = [];
    CATALOG_MEDIA = { image: [], video: [], speech: [], transcription: [], embedding: [], decision: [], realtime: [] };
    var added = 0;
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (!m || typeof m !== 'object' || !m.id) continue;
      var id = String(m.id);
      var kind = catalogKindOf(m);
      if (kind === 'other') continue;
      var ap = catalogApiOf(m, m.recommended_api);
      var isFree = catalogIsFree(m);
      var price = catalogPriceText(m);
      ZEN_CATALOG[id] = m;
      CATALOG_META[id] = {
        kind: kind, surface: String(m.recommended_api || (ap && ap.api) || ''), base: ap ? ap.base : '', path: ap ? ap.path : '',
        canon: String(m.canonical_id || ''), ctx: (m.limit && m.limit.context) || 0, free: isFree, price: price,
        inputs: (m.modalities && m.modalities.input) || [], outputs: (m.modalities && m.modalities.output) || [],
        hasGenerateContent: !!(m.api && m.api['generate-content'])
      };
      if (kind === 'chat') {
        var existing = MODELS[id];
        if (existing) {
          existing.live = true;
          if (!existing.ctx && m.limit && m.limit.context) existing.ctx = m.limit.context;
          if (!existing.cost && price) existing.cost = price;
        } else {
          var provider = catalogProvider(m.canonical_id, m.owned_by);
          var bits = ['Zen gateway', CATALOG_META[id].surface || 'chat-completions'];
          if (isFree) bits.push('free'); else if (price) bits.push(price);
          if (m.limit && m.limit.context) bits.push(fmtTokens(m.limit.context) + ' ctx');
          MODELS[id] = {
            id: id, label: String(m.name || id), provider: provider, kind: 'catalog', free: isFree,
            ctx: (m.limit && m.limit.context) || 0, cost: price, api: CATALOG_META[id].surface,
            sub: bits.join(' \u00b7 '), live: true, canon: String(m.canonical_id || '')
          };
          CATALOG_CHAT_ADDED.push(id);
          added++;
        }
      } else if (CATALOG_MEDIA[kind]) {
        CATALOG_MEDIA[kind].push(catalogMediaEntry(m, kind));
      }
    }
    Object.keys(CATALOG_MEDIA).forEach(function (k) { CATALOG_MEDIA[k].sort(function (a, b) { return mediaRank(a) < mediaRank(b) ? -1 : mediaRank(a) > mediaRank(b) ? 1 : 0; }); });
    if (typeof state !== 'undefined' && state && state.settings) state.settings.catalogAt = Date.now();
    return added;
  }

  function loadCatalogCache() {
    try {
      var raw = localStorage.getItem(CATALOG_KEY);
      if (!raw) return 0;
      return applyCatalog(JSON.parse(raw));
    } catch (e) { return 0; }
  }
  function saveCatalogCache(list) {
    try { localStorage.setItem(CATALOG_KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  var catalogInflight = null;
  async function refreshCatalog(opts) {
    opts = opts || {};
    if (catalogInflight) return await catalogInflight;
    catalogInflight = (async function () {
      var res = await apiFetch(ZEN_MODELS_ENDPOINT, { method: 'GET', headers: { 'accept': 'application/json' }, cache: 'no-store' }, opts.signal, 30000);
      if (!res.ok) {
        var info = await readErrorBody(res);
        throw new Error('catalog HTTP ' + res.status + ': ' + info.message);
      }
      var data = await res.json();
      var list = data && Array.isArray(data.data) ? data.data : (Array.isArray(data) ? data : []);
      if (!list.length) throw new Error('catalog returned no models');
      var added = applyCatalog(list);
      saveCatalogCache(list);
      return { count: list.length, added: added };
    })();
    try { return await catalogInflight; } finally { catalogInflight = null; }
  }

  function catalogSummary() {
    var ids = Object.keys(ZEN_CATALOG);
    if (!ids.length) return 'bundled only (' + Object.keys(MODELS).length + ' chat) - refresh in Engine';
    var media = CATALOG_MEDIA.image.length + CATALOG_MEDIA.video.length + CATALOG_MEDIA.speech.length + CATALOG_MEDIA.transcription.length;
    return ids.length + ' live models (' + Object.keys(MODELS).length + ' chat, ' + media + ' media)';
  }

  function mediaModels(kind) {
    var out = (CATALOG_MEDIA[kind] || []).slice();
    if (kind === 'image') out.unshift(POLLINATIONS_IMAGE);
    return out;
  }
  function mediaEntry(kind, id) {
    var list = mediaModels(kind);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // ------------------------------------------------------------------ v2.9 Zen gateway adapter
  // One router for the surfaces the catalog names: chat-completions, messages (Anthropic shape),
  // responses (OpenAI Responses), generate-content / interactions (Google v1beta). Base URL and path
  // come from the catalog entry's `api` block, never from a hardcoded guess per model.
  function toResponsesInput(history) {
    var input = [];
    for (var i = 0; i < history.length; i++) {
      var h = history[i] || {};
      if (h.role === 'assistant') {
        var at = String(h.text || '');
        if (!at.trim()) continue;
        input.push({ role: 'assistant', content: [{ type: 'output_text', text: at }] });
        continue;
      }
      var parts = [];
      var text = String(h.text || '');
      if (text.trim()) parts.push({ type: 'input_text', text: text });
      var imgs = Array.isArray(h.images) ? h.images : [];
      for (var k = 0; k < imgs.length; k++) {
        var u = String((imgs[k] && imgs[k].url) || '');
        if (u) parts.push({ type: 'input_image', image_url: u });
      }
      if (!parts.length) continue;
      input.push({ role: 'user', content: parts });
    }
    if (!input.length) input.push({ role: 'user', content: [{ type: 'input_text', text: '(continue)' }] });
    return input;
  }
  function responsesTextOf(j) {
    if (!j || typeof j !== 'object') return '';
    if (typeof j.output_text === 'string' && j.output_text) return j.output_text;
    var out = '';
    var arr = Array.isArray(j.output) ? j.output : [];
    for (var i = 0; i < arr.length; i++) {
      var item = arr[i] || {};
      if (Array.isArray(item.content)) {
        for (var k = 0; k < item.content.length; k++) {
          var c = item.content[k] || {};
          if (typeof c.text === 'string') out += c.text;
          else if (typeof c.refusal === 'string') out += c.refusal;
        }
      }
    }
    if (!out && j.response && typeof j.response === 'object') return responsesTextOf(j.response);
    return out;
  }
  function responsesDeltaOf(j) {
    if (!j || typeof j !== 'object') return '';
    var t = String(j.type || '');
    if ((t === 'response.output_text.delta' || t === 'response.refusal.delta') && typeof j.delta === 'string') return j.delta;
    if (j.error) throw new Error(String((j.error && j.error.message) || j.error));
    if (t === 'response.failed' || t === 'error') {
      var e = j.error || (j.response && j.response.error) || {};
      throw new Error(String(e.message || 'response failed'));
    }
    return '';
  }
  async function consumeResponsesStream(res, onDelta, signal) {
    var filt = createThinkFilter(onDelta);
    var got = false;
    var emit = function (t) { if (t) { got = true; filt.push(t); } };
    var ctype = lower(res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '');
    if (ctype.indexOf('application/json') >= 0 && ctype.indexOf('event-stream') < 0) {
      var j = await res.json();
      if (j && j.error) throw new Error(String(j.error.message || JSON.stringify(j.error)));
      var t = responsesTextOf(j);
      if (t) emit(t);
      filt.flush();
      return;
    }
    var handle = function (obj) {
      if (!obj || typeof obj !== 'object') return;
      var d = responsesDeltaOf(obj);
      if (d) { emit(d); return; }
      if (!got) {
        var full = (obj.type === 'response.completed' || obj.type === 'response.incomplete' || obj.response) ? responsesTextOf(obj.response || obj) : '';
        if (full) emit(full);
      }
    };
    var text = '';
    if (!res.body || !res.body.getReader) {
      text = await res.text();
      var lines0 = text.split('\n');
      for (var a = 0; a < lines0.length; a++) {
        var l0 = lines0[a].trim();
        if (l0.indexOf('data:') !== 0) continue;
        var pl = l0.slice(5).trim();
        if (!pl || pl === '[DONE]') continue;
        try { handle(JSON.parse(pl)); } catch (e) { if (!/Unexpected|JSON/i.test(String(e && e.message))) throw e; }
      }
      filt.flush();
      return;
    }
    var reader = res.body.getReader();
    var dec = new TextDecoder();
    var buf = '';
    var handleLine = function (line) {
      var t2 = line.trim();
      if (t2.indexOf('data:') !== 0) return;
      var payload = t2.slice(5).trim();
      if (!payload || payload === '[DONE]') return;
      var obj;
      try { obj = JSON.parse(payload); } catch (e) { return; }
      handle(obj);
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

  async function callZenGateway(opts) {
    var api = lower(opts.api || 'chat-completions');
    var base = String(opts.base || '').replace(/\/+$/, '');
    var path = String(opts.path || '');
    var model = String(opts.model || '').trim();
    if (!model) throw new Error('no model selected');
    if (!base) throw new Error('no gateway base for ' + model);
    var s = (state && state.settings) || {};
    var zenKey = String(s.zenKey || '').trim();
    var auths = opts.free ? (zenKey ? [zenKey, 'public'] : ['public']) : (zenKey ? [zenKey] : []);
    if (!auths.length) throw new Error('needs an OpenCode Zen API key - add it in Engine');
    // generate-content is the stable Google v1beta streaming shape; interactions is the catalog's
    // other Google surface, but the same gateway base serves both - stream on generate-content.
    var useApi = api;
    if (api === 'interactions' && opts.altGenerateContent) useApi = 'generate-content';
    var lastErr = null;
    for (var a = 0; a < auths.length; a++) {
      throwIfAborted(opts.signal);
      var got = false;
      var emit = function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } };
      var url = '';
      var headers = { 'content-type': 'application/json', 'authorization': 'Bearer ' + auths[a] };
      var body = null;
      var consume = null;
      if (useApi === 'messages') {
        url = base + (path || '/messages');
        headers['x-api-key'] = auths[a];
        headers['anthropic-version'] = '2023-06-01';
        body = { model: model, max_tokens: 8192, stream: true, messages: toAnthropicMessages(opts.messages) };
        if (opts.system) body.system = String(opts.system);
        consume = consumeAnthropicStream;
      } else if (useApi === 'responses') {
        url = base + (path || '/responses');
        body = { model: model, stream: true, input: toResponsesInput(opts.messages) };
        if (opts.system) body.instructions = String(opts.system);
        consume = consumeResponsesStream;
      } else if (useApi === 'generate-content') {
        url = base + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse';
        body = toGeminiRequest(opts.messages, opts.system);
        consume = consumeGeminiStream;
      } else if (useApi === 'chat-completions' || useApi === 'chat') {
        url = base + (path || '/chat/completions');
        var msgs = fitMessagesForFree(buildOpenAiMessages(opts.messages, opts.system), ZEN_CHAR_LIMIT);
        body = { model: model, messages: msgs, stream: true };
        consume = consumeOpenAiStream;
      } else {
        throw new Error('unsupported surface "' + api + '"');
      }
      var res;
      try {
        res = await apiFetch(url, { method: 'POST', headers: headers, body: JSON.stringify(body), cache: 'no-store' }, opts.signal, opts.timeoutMs || 120000);
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        throw new Error('Zen gateway unreachable: ' + shortErr(e));
      }
      if (res.ok) {
        try {
          await consume(res, emit, opts.signal);
        } catch (e) {
          if (e && e.name === 'AbortError') throw e;
          if (got) throw e;
          throw new Error('Zen gateway stream: ' + shortErr(e));
        }
        if (!got) throw new Error('Zen ' + model + ': empty reply');
        return { model: model, provider: 'zen-gateway', route: useApi };
      }
      var info = await readErrorBody(res);
      var keyedG = auths[a] !== 'public';
      lastErr = new Error(zenErrMessage(res.status, info, keyedG));
      lastErr.status = res.status;
      lastErr.code = info.code || '';
      lastErr.retryAfter = info.retryAfter || 0;
      if (opts.free && a < auths.length - 1 && (res.status === 401 || res.status === 403 || res.status === 429)) continue;
      throw lastErr;
    }
    throw lastErr;
  }

  // ------------------------------------------------------------------ v2.9 local Ollama (unlimited)
  function ollamaBaseFrom(cfg) {
    var b = String((cfg && cfg.ollamaBase) || (state && state.settings && state.settings.ollamaBase) || '').trim();
    if (b && !/^https?:\/\//i.test(b)) b = 'http://' + b;
    return b.replace(/\/+$/, '');
  }
  async function refreshOllama() {
    var base = ollamaBaseFrom();
    if (!base) throw new Error('Add your Ollama URL first (e.g. http://192.168.1.20:11434)');
    var res = await apiFetch(base + '/api/tags', { method: 'GET', headers: { 'accept': 'application/json' } }, null, 15000);
    if (!res.ok) { var info = await readErrorBody(res); throw new Error('Ollama HTTP ' + res.status + ': ' + info.message); }
    var j = await res.json();
    var arr = (j && Array.isArray(j.models)) ? j.models : [];
    var names = arr.map(function (x) { return String((x && (x.name || x.model)) || '').trim(); }).filter(Boolean).slice(0, 60);
    Object.keys(MODELS).forEach(function (id) { if (MODELS[id] && MODELS[id].kind === 'ollama') delete MODELS[id]; });
    names.forEach(function (name) {
      MODELS[name] = { id: name, label: name, provider: 'ollama', kind: 'ollama', free: true, ollamaBase: base, sub: 'local Ollama \u00b7 unlimited \u00b7 ' + base };
    });
    if (state && state.settings) {
      state.settings.ollamaModels = names;
      state.settings.ollamaBase = base;
      saveStateQuiet();
    }
    return names;
  }
  async function consumeOllamaStream(res, onDelta, signal) {
    var filt = createThinkFilter(onDelta);
    var emit = function (t) { if (t) filt.push(t); };
    var ctype = lower(res.headers && res.headers.get ? (res.headers.get('content-type') || '') : '');
    var takeLine = function (line) {
      var t = line.trim();
      if (!t) return;
      var j;
      try { j = JSON.parse(t); } catch (e) { return; }
      if (j && j.error) throw new Error(String(j.error));
      var d = j && j.message && typeof j.message.content === 'string' ? j.message.content : '';
      if (d) emit(d);
    };
    if (ctype.indexOf('application/json') >= 0) {
      var one = await res.json();
      takeLine(JSON.stringify(one));
      filt.flush();
      return;
    }
    if (!res.body || !res.body.getReader) {
      var text = await res.text();
      var ls = text.split('\n');
      for (var i = 0; i < ls.length; i++) takeLine(ls[i]);
      filt.flush();
      return;
    }
    var reader = res.body.getReader();
    var dec = new TextDecoder();
    var buf = '';
    while (true) {
      throwIfAborted(signal);
      var step = await reader.read();
      if (step.done) break;
      buf += dec.decode(step.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        var ln = buf.slice(0, idx).replace(/\r$/, '');
        buf = buf.slice(idx + 1);
        takeLine(ln);
      }
    }
    if (buf.trim()) takeLine(buf);
    filt.flush();
  }
  async function callOllama(opts) {
    var base = ollamaBaseFrom(opts);
    if (!base) throw new Error('Ollama is not configured - add the URL in Engine');
    var msgs = [];
    if (opts.system) msgs.push({ role: 'system', content: String(opts.system) });
    var hist = opts.messages || [];
    for (var i = 0; i < hist.length; i++) {
      var h = hist[i] || {};
      var m = { role: h.role === 'assistant' ? 'assistant' : 'user', content: String(h.text || '') };
      var imgs = Array.isArray(h.images) ? h.images : [];
      if (h.role !== 'assistant' && imgs.length) {
        m.images = imgs.map(function (im) { return String((im && im.url) || '').replace(/^data:[^,]+,/, ''); }).filter(Boolean);
      }
      if (m.role === 'assistant' && !m.content.trim()) continue;
      msgs.push(m);
    }
    if (msgs.length === 0) msgs.push({ role: 'user', content: '(continue)' });
    var res = await apiFetch(base + '/api/chat', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: opts.model, messages: msgs, stream: true }), cache: 'no-store'
    }, opts.signal, opts.timeoutMs || 180000);
    if (!res.ok) { var info = await readErrorBody(res); throw new Error('Ollama ' + res.status + ': ' + info.message); }
    var got = false;
    await consumeOllamaStream(res, function (t) { if (t) { got = true; if (opts.onDelta) opts.onDelta(t); } }, opts.signal);
    if (!got) throw new Error('Ollama ' + opts.model + ': empty reply');
    return { model: opts.model, provider: 'ollama' };
  }

  // ------------------------------------------------------------------ v2.9 usage ledger + visible fallback
  function logUsage(entry) {
    if (!state || !Array.isArray(state.usage)) return;
    state.usage.push({
      t: Date.now(), model: String((entry && entry.model) || ''), provider: String((entry && entry.provider) || ''),
      ok: !entry || entry.ok !== false, ms: Math.max(0, Math.round(Number(entry && entry.ms) || 0)),
      chars: Math.max(0, Math.round(Number(entry && entry.chars) || 0)), via: String((entry && entry.via) || '').slice(0, 80),
      err: String((entry && entry.err) || '').slice(0, 160), fallback: !!(entry && entry.fallback)
    });
    while (state.usage.length > USAGE_MAX) state.usage.shift();
  }
  function usageStats() {
    var list = (state && Array.isArray(state.usage)) ? state.usage : [];
    var st = { total: list.length, ok: 0, fail: 0, fallback: 0, ms: 0, chars: 0, models: {}, recent: list.slice(-12).reverse() };
    for (var i = 0; i < list.length; i++) {
      var u = list[i] || {};
      if (u.ok) st.ok++; else st.fail++;
      if (u.fallback) st.fallback++;
      st.ms += Number(u.ms) || 0;
      st.chars += Number(u.chars) || 0;
      var key = String(u.model || '?');
      if (!st.models[key]) st.models[key] = { ok: 0, fail: 0, ms: 0, chars: 0 };
      if (u.ok) st.models[key].ok++; else st.models[key].fail++;
      st.models[key].ms += Number(u.ms) || 0;
      st.models[key].chars += Number(u.chars) || 0;
    }
    st.avgMs = st.total ? Math.round(st.ms / st.total) : 0;
    return st;
  }
  function isFallbackEligible(e) {
    if (!e) return false;
    var m = String((e && e.message) || e);
    if (/Aborted|abort/i.test(m)) return false;
    return /quota|rate.?limit|429|402|401|403|500|502|503|504|5\d\d|overloaded|unavailable|capacity|exhaust|needs .*key|needs an|needs your|API key|in Engine|not configured|unreachable|failed to fetch|timed? ?out|no internet|offline|network|empty reply|load failed|socket|connection|empty/i.test(m);
  }
  function fallbackCandidates(picked) {
    var s = (state && state.settings) || {};
    var chain = (Array.isArray(s.fallbackChain) && s.fallbackChain.length) ? s.fallbackChain : DEFAULT_FALLBACK_CHAIN;
    var tried = {};
    tried[picked] = true;
    var out = [];
    for (var i = 0; i < chain.length; i++) {
      var c = String(chain[i] || '').trim();
      if (!c || tried[c]) continue;
      if (c === 'local') {
        var locals = Object.keys(MODELS).filter(function (id) { return MODELS[id] && MODELS[id].kind === 'ollama' && !tried[id]; });
        for (var li = 0; li < locals.length; li++) { tried[locals[li]] = true; out.push(locals[li]); }
        continue;
      }
      if (!MODELS[c]) continue;
      tried[c] = true;
      out.push(c);
    }
    return out;
  }
  // Runs the picked model first. Only when it fails on a key/quota/transport/5xx error and fallback
  // is enabled does the ordered chain get tried. The bubble then names the real model that answered
  // and why the picked one failed - the picker itself never changes and nothing is silent.
  async function runWithFallback(chat, assistant, opts) {
    var picked = state.model;
    var pickedCfg = MODELS[picked] || {};
    var pickedLabel = pickedCfg.label || picked;
    var s = (state && state.settings) || {};
    var t0 = Date.now();
    try {
      await streamReply(chat, assistant, opts);
      logUsage({ model: picked, provider: pickedCfg.kind || '', ok: true, ms: Date.now() - t0, chars: String(assistant.text || '').length, via: assistant.routeNote || '' });
      return { model: picked, fallback: false };
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      var firstMsg = shortErr(e);
      logUsage({ model: picked, provider: pickedCfg.kind || '', ok: false, ms: Date.now() - t0, chars: 0, via: assistant.routeNote || '', err: firstMsg });
      if (s.fallbackEnabled === false) throw e;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw e;
      if (!isFallbackEligible(e)) throw e;
      if (opts && opts.noFallback) throw e;
      var cands = fallbackCandidates(picked);
      for (var ci = 0; ci < cands.length; ci++) {
        var cid = cands[ci];
        var ccfg = MODELS[cid] || {};
        var t1 = Date.now();
        assistant.text = '';
        assistant.error = '';
        assistant.routeNote = '';
        assistant.status = 'Fallback: trying ' + (ccfg.label || cid) + '\u2026';
        schedulePendingRender(assistant);
        state.model = cid;
        try {
          await streamReply(chat, assistant, opts || {});
        } catch (e2) {
          state.model = picked;
          if (e2 && e2.name === 'AbortError') throw e2;
          logUsage({ model: cid, provider: ccfg.kind || '', ok: false, ms: Date.now() - t1, chars: 0, via: 'fallback', err: shortErr(e2), fallback: true });
          continue;
        }
        state.model = picked;
        if (!String(assistant.text || '').trim()) {
          logUsage({ model: cid, provider: ccfg.kind || '', ok: false, ms: Date.now() - t1, chars: 0, via: 'fallback', err: 'empty reply', fallback: true });
          continue;
        }
        assistant.meta = assistant.meta || {};
        assistant.meta.model = cid;
        assistant.meta.fallbackFrom = picked;
        var innerNote = String(assistant.routeNote || '');
        assistant.routeNote = 'Fallback: ' + (ccfg.label || cid) + ' (' + cid + ') answered because ' +
          pickedLabel + ' failed: ' + firstMsg + (innerNote ? ' \u00b7 ' + innerNote : '');
        logUsage({ model: cid, provider: ccfg.kind || '', ok: true, ms: Date.now() - t1, chars: String(assistant.text || '').length, via: assistant.routeNote, fallback: true });
        schedulePendingRender(assistant);
        return { model: cid, fallback: true, from: picked };
      }
      state.model = picked;
      assistant.text = '';
      assistant.routeNote = '';
      throw e;
    }
  }

  // ------------------------------------------------------------------ v2.9 encrypted credential vault
  function nativeVault() {
    var n = native();
    try { return (n && typeof n.vaultPut === 'function' && typeof n.vaultGet === 'function') ? n : null; }
    catch (e) { return null; }
  }
  function vaultAvailable() { return !!nativeVault(); }
  function vaultLabel() { return vaultAvailable() ? 'Android Keystore AES-GCM (OciNative.vault)' : 'localStorage (browser build - no Keystore)'; }
  function httpPathLabel() {
    if (nativeBinAvailable()) return 'native bridge + binary bridge (no CORS)';
    if (nativeHttpAvailable()) return 'native bridge (OciNative.httpStart)';
    return 'browser fetch (CORS applies - install the APK)';
  }
  function vaultLoadSecrets() {
    var n = nativeVault();
    if (!n || !state || !state.settings) return 0;
    var loaded = 0;
    for (var i = 0; i < SECRET_KEYS.length; i++) {
      var k = SECRET_KEYS[i];
      try {
        var v = n.vaultGet(k);
        if (v) { state.settings[k] = String(v); loaded++; }
      } catch (e) {}
    }
    return loaded;
  }
  function vaultSealState() {
    // Returns a copy of state safe for localStorage: on the APK the secrets live in the Keystore
    // vault only; the JSON written to localStorage carries empty strings for every secret.
    var n = nativeVault();
    if (!n) return state;
    var copy = JSON.parse(JSON.stringify(state));
    for (var i = 0; i < SECRET_KEYS.length; i++) {
      var k = SECRET_KEYS[i];
      var val = String((state.settings && state.settings[k]) || '');
      try { n.vaultPut(k, val); } catch (e) {}
      if (copy.settings) copy.settings[k] = '';
    }
    return copy;
  }

  // ------------------------------------------------------------------ v2.9 binary HTTP (native bridge)
  // OciNative.httpStart decodes responses as UTF-8 text - fine for JSON/SSE, corrupts image/audio/
  // video bytes. OciNative.httpBinStart streams the raw body back base64-encoded through
  // window.__ociNativeBin(id, status, headersJson, chunkB64, done, err) for media generation.
  var nativeBinSeq = 0;
  var nativeBinPending = {};
  function nativeBinAvailable() {
    var n = native();
    return !!(n && typeof n.httpBinStart === 'function');
  }
  function bytesToB64(bytes) {
    var bin = '';
    var CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(bytes.length, i + CH)));
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    var s = String(b64 || '').replace(/^data:[^,]+,/, '').replace(/\s+/g, '');
    var bin = atob(s);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function bytesToBlob(bytes, mime) { return new Blob([bytes], { type: mime || 'application/octet-stream' }); }
  function nativeBinWire() {
    if (typeof window === 'undefined' || window.__ociNativeBinWired) return;
    window.__ociNativeBinWired = true;
    window.__ociNativeBin = function (id, status, headersJson, b64, done, err) {
      var e = nativeBinPending[id];
      if (!e) return;
      if (status) e.status = Number(status) || e.status || 0;
      if (headersJson && headersJson !== 'null' && !e.headersParsed) {
        try { e.headers = JSON.parse(headersJson) || {}; e.headersParsed = true; } catch (x) {}
      }
      if (b64) { try { e.chunks.push(b64ToBytes(b64)); } catch (x) {} }
      if (!done) return;
      delete nativeBinPending[id];
      if (e.timer) { clearTimeout(e.timer); e.timer = 0; }
      var msg = String(err || '');
      if (msg) { e.reject(new Error(msg)); return; }
      var total = 0;
      for (var i = 0; i < e.chunks.length; i++) total += e.chunks[i].length;
      var all = new Uint8Array(total);
      var off = 0;
      for (var k = 0; k < e.chunks.length; k++) { all.set(e.chunks[k], off); off += e.chunks[k].length; }
      var headerGet = function (name) {
        name = lower(name);
        var keys = Object.keys(e.headers || {});
        for (var h = 0; h < keys.length; h++) if (lower(keys[h]) === name) return String(e.headers[keys[h]]);
        return '';
      };
      var ctype = headerGet('content-type') || 'application/octet-stream';
      e.resolve({
        ok: e.status >= 200 && e.status < 300, status: e.status,
        headers: { get: headerGet },
        blob: new Blob([all], { type: ctype }),
        bytes: all,
        text: function () { return Promise.resolve(new TextDecoder().decode(all)); },
        json: function () { return Promise.resolve(JSON.parse(new TextDecoder().decode(all))); },
        arrayBuffer: function () { return Promise.resolve(all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength)); }
      });
    };
  }
  function nativeBinFetch(url, init, signal, timeoutMs) {
    nativeBinWire();
    init = init || {};
    return new Promise(function (resolve, reject) {
      var n = native();
      if (!n || typeof n.httpBinStart !== 'function') { reject(new Error('native binary HTTP unavailable')); return; }
      var id = 'x' + (++nativeBinSeq).toString(36) + Date.now().toString(36).slice(-3);
      var headers = {};
      try { Object.keys(init.headers || {}).forEach(function (k) { if (init.headers[k] != null) headers[k] = String(init.headers[k]); }); } catch (e) {}
      var bodyB64 = '';
      if (init.bodyBase64) bodyB64 = String(init.bodyBase64);
      else if (init.body != null && typeof init.body === 'string') bodyB64 = bytesToB64(new TextEncoder().encode(init.body));
      var wait = Math.max(5000, Number(timeoutMs) || 180000);
      var e = { status: 0, headers: {}, headersParsed: false, chunks: [], timer: 0, resolve: resolve, reject: reject };
      if (signal && signal.aborted) { var ae0 = new Error('Aborted'); ae0.name = 'AbortError'; reject(ae0); return; }
      e.timer = setTimeout(function () {
        if (!nativeBinPending[id]) return;
        delete nativeBinPending[id];
        try { n.httpAbort(id); } catch (x) {}
        reject(new Error('timed out after ' + Math.round(wait / 1000) + 's (no response on this network)'));
      }, wait + 8000);
      if (signal) {
        try {
          signal.addEventListener('abort', function () {
            var pen = nativeBinPending[id];
            if (!pen) return;
            delete nativeBinPending[id];
            if (pen.timer) clearTimeout(pen.timer);
            try { n.httpAbort(id); } catch (x) {}
            var ae = new Error('Aborted'); ae.name = 'AbortError'; pen.reject(ae);
          });
        } catch (x) {}
      }
      nativeBinPending[id] = e;
      var started = '';
      try { started = n.httpBinStart(id, String(init.method || 'GET'), String(url), JSON.stringify(headers), bodyB64, init.contentType || ''); }
      catch (err) { delete nativeBinPending[id]; clearTimeout(e.timer); reject(err instanceof Error ? err : new Error(String(err))); return; }
      if (started !== 'ok') { delete nativeBinPending[id]; clearTimeout(e.timer); reject(new Error('native HTTP: ' + (started || 'start failed'))); }
    });
  }
  async function apiFetchBinary(url, init, signal, timeoutMs) {
    init = init || {};
    if (nativeBinAvailable()) {
      try {
        return await nativeBinFetch(url, init, signal, timeoutMs);
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        var msg = String((e && e.message) || e);
        if (!/^native HTTP:|^timed out/.test(msg)) throw e;
      }
    }
    var fInit = { method: init.method || 'GET', headers: init.headers || {}, cache: 'no-store' };
    if (init.bodyBase64) fInit.body = b64ToBytes(init.bodyBase64);
    else if (init.body != null) fInit.body = init.body;
    var res = await fetchTimed(url, fInit, signal, timeoutMs || 180000);
    var blob = await res.blob();
    var bytes = new Uint8Array(await blob.arrayBuffer());
    var ct = '';
    try { ct = String((res.headers && res.headers.get && res.headers.get('content-type')) || blob.type || 'application/octet-stream'); } catch (e) {}
    var finalBlob = new Blob([bytes], { type: ct });
    return {
      ok: res.ok, status: res.status, headers: res.headers, blob: finalBlob, bytes: bytes,
      text: function () { return Promise.resolve(new TextDecoder().decode(bytes)); },
      json: function () { return Promise.resolve(JSON.parse(new TextDecoder().decode(bytes))); },
      arrayBuffer: function () { return Promise.resolve(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)); }
    };
  }
  async function readBinError(r) {
    var t = '';
    try { t = await r.text(); } catch (e) {}
    var j = null;
    try { j = JSON.parse(t); } catch (e) {}
    var m = (j && j.error && (j.error.message || j.error)) || (j && j.message) || t.slice(0, 240) || ('HTTP ' + r.status);
    if (typeof m !== 'string') { try { m = JSON.stringify(m); } catch (e) { m = String(m); } }
    return { message: String(m).slice(0, 300), code: String((j && j.error && j.error.code) || (j && j.code) || '') };
  }
  function describeJsonKeys(j) {
    if (!j || typeof j !== 'object') return typeof j;
    var k = Object.keys(j);
    return k.length ? k.slice(0, 8).join(', ') : 'empty object';
  }

  // ------------------------------------------------------------------ v2.9 media generation (real gateway calls)
  function imageExtForMedia(mime) {
    var m = lower(mime);
    if (m.indexOf('png') >= 0) return 'png';
    if (m.indexOf('webp') >= 0) return 'webp';
    if (m.indexOf('svg') >= 0) return 'svg';
    if (m.indexOf('jpeg') >= 0 || m.indexOf('jpg') >= 0) return 'jpg';
    return 'png';
  }
  function extractImageFromResponse(j) {
    if (!j || typeof j !== 'object') return null;
    var data = Array.isArray(j.data) ? j.data : [];
    for (var i = 0; i < data.length; i++) {
      var d = data[i] || {};
      if (d.b64_json) return { b64: String(d.b64_json), mime: 'image/png' };
      if (d.url) return { url: String(d.url) };
    }
    var cands = Array.isArray(j.candidates) ? j.candidates : [];
    for (var c = 0; c < cands.length; c++) {
      var parts = (cands[c] && cands[c].content && cands[c].content.parts) || [];
      for (var p = 0; p < parts.length; p++) {
        var part = parts[p] || {};
        var inline = part.inlineData || part.inline_data || null;
        if (inline && inline.data) return { b64: String(inline.data), mime: String(inline.mimeType || inline.mime_type || 'image/png') };
      }
    }
    if (typeof j.image === 'string' && j.image) return { b64: j.image, mime: 'image/png' };
    if (typeof j.b64_json === 'string' && j.b64_json) return { b64: j.b64_json, mime: 'image/png' };
    if (j.output && Array.isArray(j.output)) {
      for (var o = 0; o < j.output.length; o++) {
        var got = extractImageFromResponse(j.output[o]);
        if (got) return got;
      }
    }
    return null;
  }

  async function generateImageMedia(opts) {
    opts = opts || {};
    var modelId = String(opts.modelId || '');
    var prompt = String(opts.prompt || '').trim();
    if (!prompt) throw new Error('Type a prompt first');
    var w = clamp(Number(opts.width) || 1024, 256, 2048);
    var h = clamp(Number(opts.height) || 1024, 256, 2048);
    if (modelId === POLLINATIONS_IMAGE.id) {
      var seed = opts.seed != null ? opts.seed : (Math.floor(Math.random() * 1e9) + 1);
      var pres = await apiFetchBinary(buildImageUrl(prompt, w, h, seed), { method: 'GET' }, opts.signal, 180000);
      if (!pres.ok) { var pe = await readBinError(pres); throw new Error('Pollinations image HTTP ' + pres.status + ': ' + pe.message); }
      var pct = String(pres.headers.get('content-type') || 'image/jpeg');
      if (!/^image\//i.test(pct)) { var je = await readBinError(pres); throw new Error('Pollinations returned ' + (pct || 'non-image') + ': ' + je.message); }
      var pmime = pct.split(';')[0];
      return { blob: new Blob([pres.bytes], { type: pmime }), mime: pmime, ext: imageExtForMedia(pmime), prompt: prompt, width: w, height: h, model: modelId, route: 'Pollinations Flux (keyless)' };
    }
    var entry = mediaEntry('image', modelId);
    if (!entry) throw new Error('Unknown image model "' + modelId + '" - refresh the catalog in Engine');
    var zenKey = String((state.settings && state.settings.zenKey) || '').trim();
    if (!zenKey) throw new Error(entry.label + ' needs your OpenCode Zen API key - add it in Engine (or use Pollinations Flux, which needs no key)');
    var base = entry.base;
    if (!base) throw new Error(entry.label + ' has no gateway base in the catalog - refresh the catalog');
    var headers = { 'authorization': 'Bearer ' + zenKey, 'content-type': 'application/json' };
    var google = /\/google\/v1beta/i.test(base);
    var url, body;
    if (google) {
      url = base + '/models/' + encodeURIComponent(entry.id) + ':generateContent';
      body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } };
    } else {
      url = base + '/images/generations';
      body = { model: entry.id, prompt: prompt, n: 1, size: w + 'x' + h, response_format: 'b64_json' };
    }
    var res = await apiFetchBinary(url, { method: 'POST', headers: headers, body: JSON.stringify(body), contentType: 'application/json' }, opts.signal, 240000);
    if (!res.ok && !google && entry.canon) {
      var e1 = await readBinError(res);
      if (/model|not found|unknown|unavailable|invalid/i.test(e1.message)) {
        body.model = entry.canon;
        res = await apiFetchBinary(url, { method: 'POST', headers: headers, body: JSON.stringify(body), contentType: 'application/json' }, opts.signal, 240000);
      } else throw new Error(entry.label + ' HTTP ' + res.status + ': ' + e1.message);
    }
    if (!res.ok) { var e2 = await readBinError(res); throw new Error(entry.label + ' HTTP ' + res.status + ': ' + e2.message); }
    var j = await res.json();
    var got = extractImageFromResponse(j);
    if (!got) throw new Error(entry.label + ' returned no image (' + describeJsonKeys(j) + ')');
    if (got.url) {
      var dl = await apiFetchBinary(got.url, { method: 'GET' }, opts.signal, 180000);
      if (!dl.ok) { var de = await readBinError(dl); throw new Error(entry.label + ' image download HTTP ' + dl.status + ': ' + de.message); }
      var dmime = String(dl.headers.get('content-type') || got.mime || 'image/png').split(';')[0];
      return { blob: new Blob([dl.bytes], { type: dmime }), mime: dmime, ext: imageExtForMedia(dmime), prompt: prompt, width: w, height: h, model: entry.id, route: 'OpenCode Zen \u00b7 ' + entry.api };
    }
    var mime = got.mime || 'image/png';
    return { blob: bytesToBlob(b64ToBytes(got.b64), mime), mime: mime, ext: imageExtForMedia(mime), prompt: prompt, width: w, height: h, model: entry.id, route: 'OpenCode Zen \u00b7 ' + entry.api };
  }

  function pcmToWav(pcm, rate, channels) {
    var bytes = pcm instanceof Uint8Array ? pcm : new Uint8Array(pcm);
    var ch = channels || 1;
    var sr = rate || 24000;
    var header = new ArrayBuffer(44);
    var v = new DataView(header);
    var writeStr = function (off, s) { for (var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF'); v.setUint32(4, 36 + bytes.length, true); writeStr(8, 'WAVE'); writeStr(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true);
    v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
    writeStr(36, 'data'); v.setUint32(40, bytes.length, true);
    var out = new Uint8Array(44 + bytes.length);
    out.set(new Uint8Array(header), 0); out.set(bytes, 44);
    return out;
  }

  async function generateSpeechMedia(opts) {
    opts = opts || {};
    var entry = mediaEntry('speech', opts.modelId);
    if (!entry) throw new Error('Pick a speech model - refresh the catalog in Engine');
    var text = String(opts.text || '').trim();
    if (!text) throw new Error('Type the text to speak');
    var zenKey = String((state.settings && state.settings.zenKey) || '').trim();
    if (!zenKey) throw new Error(entry.label + ' needs your OpenCode Zen API key - add it in Engine');
    if (!entry.base) throw new Error(entry.label + ' has no gateway base in the catalog');
    var outs = entry.outputs || [];
    var fmt = 'mp3';
    if (outs.indexOf('audio/mpeg') >= 0) fmt = 'mp3';
    else if (outs.indexOf('audio/wav') >= 0) fmt = 'wav';
    else if (outs.indexOf('audio/pcm') >= 0) fmt = 'pcm';
    var body = { model: entry.id, input: text.slice(0, 4096), voice: String(opts.voice || 'alloy'), response_format: fmt };
    var res = await apiFetchBinary(entry.base + '/audio/speech', {
      method: 'POST', headers: { 'authorization': 'Bearer ' + zenKey, 'content-type': 'application/json' },
      body: JSON.stringify(body), contentType: 'application/json'
    }, opts.signal, 180000);
    if (!res.ok) { var e = await readBinError(res); throw new Error(entry.label + ' HTTP ' + res.status + ': ' + e.message); }
    var bytes = res.bytes;
    var ct = lower(res.headers.get('content-type') || '');
    if (ct.indexOf('json') >= 0) {
      var j = await res.json();
      if (j && j.error) throw new Error(entry.label + ': ' + String(j.error.message || JSON.stringify(j.error)));
      var b = j && (j.audio || j.audio_base64 || j.b64_json || (Array.isArray(j.data) && (j.data[0] && (j.data[0].b64_json || j.data[0].audio))));
      if (!b) throw new Error(entry.label + ' returned JSON, not audio (' + describeJsonKeys(j) + ')');
      bytes = b64ToBytes(typeof b === 'string' ? b : (b.data || ''));
    }
    var mime = 'audio/mpeg', ext = 'mp3';
    if (fmt === 'pcm' && ct.indexOf('wav') < 0) { bytes = pcmToWav(bytes, 24000, 1); mime = 'audio/wav'; ext = 'wav'; }
    else if (fmt === 'wav' || ct.indexOf('wav') >= 0) { mime = 'audio/wav'; ext = 'wav'; }
    return { blob: bytesToBlob(bytes, mime), mime: mime, ext: ext, model: entry.id, route: 'OpenCode Zen \u00b7 speech', prompt: text.slice(0, 300) };
  }

  function buildMultipart(fields, file) {
    var boundary = '----oci' + Math.random().toString(36).slice(2) + Date.now().toString(36);
    var enc = new TextEncoder();
    var parts = [];
    Object.keys(fields || {}).forEach(function (k) {
      parts.push(enc.encode('--' + boundary + '\r\nContent-Disposition: form-data; name="' + k + '"\r\n\r\n' + String(fields[k]) + '\r\n'));
    });
    if (file) {
      parts.push(enc.encode('--' + boundary + '\r\nContent-Disposition: form-data; name="' + (file.field || 'file') + '"; filename="' + String(file.name || 'audio.mp3').replace(/"/g, '') + '"\r\nContent-Type: ' + (file.mime || 'application/octet-stream') + '\r\n\r\n'));
      parts.push(file.bytes instanceof Uint8Array ? file.bytes : new Uint8Array(file.bytes));
      parts.push(enc.encode('\r\n'));
    }
    parts.push(enc.encode('--' + boundary + '--\r\n'));
    var total = 0;
    parts.forEach(function (p) { total += p.length; });
    var out = new Uint8Array(total);
    var off = 0;
    parts.forEach(function (p) { out.set(p, off); off += p.length; });
    return { bytes: out, base64: bytesToB64(out), contentType: 'multipart/form-data; boundary=' + boundary };
  }

  async function transcribeAudioMedia(opts) {
    opts = opts || {};
    var entry = mediaEntry('transcription', opts.modelId);
    if (!entry) throw new Error('Pick a transcription model - refresh the catalog in Engine');
    var zenKey = String((state.settings && state.settings.zenKey) || '').trim();
    if (!zenKey) throw new Error(entry.label + ' needs your OpenCode Zen API key - add it in Engine');
    if (!opts.bytes || !opts.bytes.length) throw new Error('Pick an audio file first');
    var mp = buildMultipart({ model: entry.id, response_format: 'json' }, { field: 'file', name: opts.name || 'audio.mp3', mime: opts.mime || 'audio/mpeg', bytes: opts.bytes });
    var res = await apiFetchBinary(entry.base + '/audio/transcriptions', {
      method: 'POST', headers: { 'authorization': 'Bearer ' + zenKey }, bodyBase64: mp.base64, contentType: mp.contentType
    }, opts.signal, 180000);
    if (!res.ok) { var e = await readBinError(res); throw new Error(entry.label + ' HTTP ' + res.status + ': ' + e.message); }
    var j = await res.json();
    if (j && j.error) throw new Error(entry.label + ': ' + String(j.error.message || JSON.stringify(j.error)));
    var text = String((j && (j.text || j.transcript)) || '').trim();
    if (!text) throw new Error(entry.label + ' returned no transcript (' + describeJsonKeys(j) + ')');
    return { text: text, model: entry.id, route: 'OpenCode Zen \u00b7 transcriptions' };
  }

  function videoB64Of(j) {
    if (!j || typeof j !== 'object') return '';
    var cands = [j.video_base64, j.video_b64, j.b64_json];
    for (var i = 0; i < cands.length; i++) if (typeof cands[i] === 'string' && cands[i].length > 64) return cands[i];
    var arrs = [j.outputs, j.output, j.result, j.data, j.videos];
    for (var a = 0; a < arrs.length; a++) {
      var arr = Array.isArray(arrs[a]) ? arrs[a] : (arrs[a] && typeof arrs[a] === 'object' ? [arrs[a]] : []);
      for (var k = 0; k < arr.length; k++) {
        var it = arr[k] || {};
        if (typeof it.video_base64 === 'string') return it.video_base64;
        var inl = it.inlineData || it.inline_data || (it.content && (it.content.inlineData || it.content.inline_data)) || null;
        if (inl && typeof (inl.data || '') === 'string' && /video/i.test(String(inl.mimeType || inl.mime_type || 'video'))) return inl.data;
        var deep = videoB64Of(it);
        if (deep) return deep;
      }
    }
    return '';
  }
  function videoUrlOf(j) {
    if (!j || typeof j !== 'object') return '';
    var cand = [j.video_url, j.url, j.output_url, j.download_url, j.video && j.video.url,
      j.result && j.result.url, j.result && j.result.video_url, j.output && j.output.url, j.asset && j.asset.url];
    for (var i = 0; i < cand.length; i++) if (typeof cand[i] === 'string' && /^https?:\/\//i.test(cand[i])) return cand[i];
    var arrs = [j.output, j.videos, j.data, j.outputs, j.result];
    for (var a = 0; a < arrs.length; a++) {
      var arr = Array.isArray(arrs[a]) ? arrs[a] : (arrs[a] && typeof arrs[a] === 'object' ? [arrs[a]] : []);
      for (var k = 0; k < arr.length; k++) { var u = videoUrlOf(arr[k]); if (u) return u; }
    }
    return '';
  }
  function videoJobId(j) {
    if (!j || typeof j !== 'object') return '';
    return String(j.id || j.request_id || j.task_id || j.job_id || j.operation_id || j.name || (j.job && j.job.id) || (j.operation && j.operation.name) || '');
  }
  function videoStatusOf(j) {
    var st = lower(j && (j.status || (j.job && j.job.status) || (j.operation && j.operation.status) || (j.result && j.result.status) || j.state));
    if (/complete|succeed|done|finished|ready/.test(st)) return 'done';
    if (/fail|error|cancel|expired|reject/.test(st)) return 'failed';
    return 'pending';
  }
  function videoSubmitSpec(entry, prompt, seconds) {
    var base = entry.base, path = entry.path || '';
    var secs = clamp(Number(seconds) || 8, 4, 30);
    if (/\/xai\//i.test(base)) return { flavor: 'xai', url: base + '/videos/generations', body: { model: entry.id, prompt: prompt, duration: secs } };
    if (/\/minimax/i.test(base)) return { flavor: 'minimax', url: base + (path || '/v2/video_generation'), body: { model: entry.id, prompt: prompt } };
    if (/\/google\//i.test(base)) return { flavor: 'google', url: base + (path || '/interactions'), body: { model: entry.id, input: prompt } };
    return { flavor: 'openai', url: base + (path || '/videos'), body: { model: entry.id, prompt: prompt, seconds: String(secs), size: '1280x720' } };
  }
  function videoPollUrls(entry, flavor, id) {
    var base = entry.base, path = entry.path || '', enc = encodeURIComponent(id);
    if (flavor === 'xai') return [base + '/videos/' + enc];
    if (flavor === 'google') return [base + '/interactions/' + enc];
    if (flavor === 'minimax') return [base + (path || '/v2/video_generation') + '/' + enc, base + '/v2/query/video_generation?task_id=' + enc, base + '/v1/query/video_generation?task_id=' + enc];
    return [base + '/videos/' + enc];
  }
  async function generateVideoMedia(opts) {
    opts = opts || {};
    var entry = mediaEntry('video', opts.modelId);
    if (!entry) throw new Error('Pick a video model - refresh the catalog in Engine');
    var prompt = String(opts.prompt || '').trim();
    if (!prompt) throw new Error('Type a prompt for the video');
    var key = String((state.settings && state.settings.zenKey) || '').trim();
    if (!key) throw new Error(entry.label + ' needs your OpenCode Zen API key - add it in Engine');
    if (!entry.base) throw new Error(entry.label + ' has no gateway base in the catalog');
    var hdr = { authorization: 'Bearer ' + key, 'content-type': 'application/json' };
    var spec = videoSubmitSpec(entry, prompt, opts.seconds);
    var res = await apiFetchBinary(spec.url, { method: 'POST', headers: hdr, body: JSON.stringify(spec.body), contentType: 'application/json' }, opts.signal, 120000);
    if (!res.ok) { var e = await readBinError(res); throw new Error(entry.label + ' submit HTTP ' + res.status + ': ' + e.message); }
    var j = await res.json();
    var id = videoJobId(j);
    var b64 = videoB64Of(j);
    if (b64) return { blob: bytesToBlob(b64ToBytes(b64), 'video/mp4'), mime: 'video/mp4', ext: 'mp4', model: entry.id, route: 'OpenCode Zen \u00b7 ' + entry.api, prompt: prompt, jobId: id };
    var url = videoUrlOf(j);
    if (url) {
      var dl0 = await apiFetchBinary(url, { method: 'GET', headers: { authorization: 'Bearer ' + key } }, opts.signal, 240000);
      if (!dl0.ok) dl0 = await apiFetchBinary(url, { method: 'GET' }, opts.signal, 240000);
      if (!dl0.ok) { var de0 = await readBinError(dl0); throw new Error(entry.label + ' video download HTTP ' + dl0.status + ': ' + de0.message); }
      return { blob: new Blob([dl0.bytes], { type: String(dl0.headers.get('content-type') || 'video/mp4').split(';')[0] }), mime: 'video/mp4', ext: 'mp4', model: entry.id, route: 'OpenCode Zen \u00b7 ' + entry.api, prompt: prompt, jobId: id };
    }
    if (!id) throw new Error(entry.label + ': gateway did not return a job id (' + describeJsonKeys(j) + ')');
    var deadline = Date.now() + Math.min(240000, Math.max(20000, Number(opts.timeoutMs) || 180000));
    var polls = 0;
    while (Date.now() < deadline) {
      await sleep(opts.pollMs != null ? opts.pollMs : 4000);
      if (opts.signal && opts.signal.aborted) { var ae = new Error('Aborted'); ae.name = 'AbortError'; throw ae; }
      polls++;
      if (opts.onStatus) opts.onStatus(entry.label + ': rendering\u2026 (' + (polls * 4) + 's)');
      var urls = videoPollUrls(entry, spec.flavor, id);
      var pj = null;
      for (var u = 0; u < urls.length; u++) {
        var pr = await apiFetchBinary(urls[u], { method: 'GET', headers: { authorization: 'Bearer ' + key } }, opts.signal, 60000);
        if (pr.ok) { pj = await pr.json(); break; }
        if (pr.status === 404) continue;
        var pe = await readBinError(pr);
        throw new Error(entry.label + ' poll HTTP ' + pr.status + ': ' + pe.message);
      }
      if (!pj) continue;
      var st = videoStatusOf(pj);
      if (st === 'failed') throw new Error(entry.label + ' job ' + id + ' failed (' + describeJsonKeys(pj) + ')');
      var b2 = videoB64Of(pj);
      if (b2) return { blob: bytesToBlob(b64ToBytes(b2), 'video/mp4'), mime: 'video/mp4', ext: 'mp4', model: entry.id, route: 'OpenCode Zen \u00b7 ' + entry.api, prompt: prompt, jobId: id };
      var u2 = videoUrlOf(pj);
      if (u2) {
        var dl = await apiFetchBinary(u2, { method: 'GET', headers: { authorization: 'Bearer ' + key } }, opts.signal, 240000);
        if (!dl.ok) dl = await apiFetchBinary(u2, { method: 'GET' }, opts.signal, 240000);
        if (!dl.ok) { var de = await readBinError(dl); throw new Error(entry.label + ' video download HTTP ' + dl.status + ': ' + de.message); }
        return { blob: new Blob([dl.bytes], { type: String(dl.headers.get('content-type') || 'video/mp4').split(';')[0] }), mime: 'video/mp4', ext: 'mp4', model: entry.id, route: 'OpenCode Zen \u00b7 ' + entry.api, prompt: prompt, jobId: id };
      }
      if (st === 'done') {
        var cr = await apiFetchBinary(entry.base + '/videos/' + encodeURIComponent(id) + '/content', { method: 'GET', headers: { authorization: 'Bearer ' + key } }, opts.signal, 240000);
        if (cr.ok && cr.bytes.length > 0) return { blob: new Blob([cr.bytes], { type: String(cr.headers.get('content-type') || 'video/mp4').split(';')[0] }), mime: 'video/mp4', ext: 'mp4', model: entry.id, route: 'OpenCode Zen \u00b7 ' + entry.api, prompt: prompt, jobId: id };
        throw new Error(entry.label + ' finished but returned no downloadable video (' + describeJsonKeys(pj) + ')');
      }
    }
    throw new Error(entry.label + ': video job ' + id + ' did not finish in time - it may still complete at the provider');
  }

  var mediaBlobs = new Map();   // rec.id -> { blob, objUrl, name }
  var mediaBusy = false;
  var transcribeBusy = false;
  var mediaTab = 'image';
  var mediaModelSel = { image: '', video: '', speech: '', transcription: '' };
  var mediaStatusText = '';
  var lastMediaResult = null;

  function mediaRecName(rec) {
    var stamp = new Date(rec.at || Date.now()).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    return rec.kind + '-' + stamp + '-' + String(rec.id || 'x').slice(-4) + '.' + (rec.ext || 'bin');
  }
  function mediaSrcFor(rec) {
    var mem = mediaBlobs.get(rec.id);
    if (mem && mem.objUrl) return mem.objUrl;
    if (rec.native) return ATTACH_URL_BASE + encodeURIComponent(rec.refId || rec.id);
    return '';
  }
  async function hydrateMediaRec(rec) {
    if (mediaBlobs.has(rec.id)) return mediaBlobs.get(rec.id);
    if (rec.native) return { url: ATTACH_URL_BASE + encodeURIComponent(rec.refId || rec.id), remote: true };
    try {
      var blob = await idbGet('media:' + rec.id);
      if (blob) {
        var objUrl = URL.createObjectURL(blob);
        var entry = { blob: blob, objUrl: objUrl, name: mediaRecName(rec) };
        mediaBlobs.set(rec.id, entry);
        return entry;
      }
    } catch (e) {}
    return null;
  }
  function releaseMedia(id) {
    var mem = mediaBlobs.get(id);
    if (mem) {
      try { if (mem.objUrl) URL.revokeObjectURL(mem.objUrl); } catch (e) {}
      mediaBlobs.delete(id);
    }
    try { idbDel('media:' + id); } catch (e) {}
  }
  async function persistMediaResult(kind, res) {
    var id = uid('med');
    var ext = res.ext || 'bin';
    var mime = res.mime || 'application/octet-stream';
    var name = mediaRecName({ id: id, kind: kind, ext: ext, at: Date.now() });
    var rec = {
      id: id, kind: kind, model: String(res.model || ''), label: String(res.model || ''), prompt: String(res.prompt || '').slice(0, 600),
      at: Date.now(), native: false, refId: id, mime: mime, ext: ext, size: res.blob ? res.blob.size : 0
    };
    var ref = await nativeStoreBlob(name, mime, kind + ':' + id, res.blob);
    if (ref && ref.id) { rec.native = true; rec.refId = ref.id; }
    else { try { await idbPut('media:' + id, res.blob); } catch (e) {} }
    var objUrl = URL.createObjectURL(res.blob);
    mediaBlobs.set(id, { blob: res.blob, objUrl: objUrl, name: name });
    state.media.unshift(rec);
    while (state.media.length > MEDIA_MAX) { var old = state.media.pop(); releaseMedia(old.id); }
    saveState();
    return rec;
  }
  async function saveMediaRec(rec) {
    var mem = mediaBlobs.get(rec.id);
    if (!mem) mem = await hydrateMediaRec(rec);
    if (!mem) { toast('The generated file is no longer on this phone'); return; }
    if (rec.native) { downloadRemote(ATTACH_URL_BASE + encodeURIComponent(rec.refId || rec.id), mediaRecName(rec), rec.mime); return; }
    if (mem.blob) await saveBlob(mediaRecName(rec), rec.mime, mem.blob);
  }

  function mediaModelOptions(kind, selected) {
    var list = mediaModels(kind);
    return list.map(function (e) {
      var bits = [e.free ? 'free' : (e.price || 'paid')];
      return '<option value="' + esc(e.id) + '"' + (selected === e.id ? ' selected' : '') + '>' + esc(e.label) + ' \u00b7 ' + esc(bits.join(' · ')) + '</option>';
    }).join('');
  }
  function defaultMediaModel(kind) {
    var list = mediaModels(kind);
    if (!list.length) return '';
    for (var i = 0; i < list.length; i++) if (list[i].id === mediaModelSel[kind]) return list[i].id;
    var free = list.filter(function (e) { return e.free; });
    return (free[0] || list[0]).id;
  }
  function renderMediaHistory() {
    var box = document.getElementById('mediaHistory');
    if (!box) return;
    box.innerHTML = '';
    if (!state.media.length) {
      var e = el('div', 'card-sub'); e.textContent = 'No generated images, videos or audio yet.';
      box.appendChild(e);
      return;
    }
    state.media.slice(0, 12).forEach(function (rec) {
      var card = el('div', 'media-card');
      var head = el('div', 'media-card-head');
      var title = el('div', 'media-card-title'); title.textContent = (rec.kind === 'image' ? 'Image' : rec.kind === 'video' ? 'Video' : 'Audio') + ' \u00b7 ' + (MODELS[rec.model] ? MODELS[rec.model].label : rec.model || rec.id);
      head.appendChild(title);
      var meta = el('div', 'media-card-meta'); meta.textContent = relTime(rec.at) + ' \u00b7 ' + fmtBytes(rec.size || 0);
      head.appendChild(meta);
      card.appendChild(head);
      if (rec.prompt) { var pr = el('div', 'media-prompt'); pr.textContent = rec.prompt; card.appendChild(pr); }
      var src = mediaSrcFor(rec);
      var view = el('div', 'media-view');
      var show = function (url, remote) {
        view.innerHTML = '';
        if (rec.kind === 'image') {
          var img = el('img', 'media-img'); img.src = url; img.alt = rec.prompt || 'generated image'; view.appendChild(img);
        } else if (rec.kind === 'video') {
          var v = el('video', 'media-video'); v.controls = true; v.playsInline = true; v.preload = 'metadata'; v.src = url; view.appendChild(v);
        } else {
          var a = el('audio', 'media-audio'); a.controls = true; a.preload = 'metadata'; a.src = url; view.appendChild(a);
        }
      };
      if (src) show(src, rec.native);
      else {
        var load = button('Load ' + rec.kind, function () {
          hydrateMediaRec(rec).then(function (entry) {
            if (!entry) { toast('File no longer on this phone'); return; }
            show(entry.url || entry.objUrl, entry.remote);
            load.remove();
          }).catch(function () { toast('Could not load the file'); });
        }, 'btn small');
        view.appendChild(load);
      }
      card.appendChild(view);
      var actions = el('div', 'row');
      actions.appendChild(button('Save to Downloads', function () { saveMediaRec(rec); }, 'btn small primary'));
      actions.appendChild(button('Share', function () {
        var n = native();
        if (n && n.shareFile && rec.native) { try { n.shareFile(rec.refId, rec.mime, mediaRecName(rec)); toast('Sharing…'); return; } catch (x) {} }
        if (n && n.shareFile && mediaBlobs.get(rec.id) && mediaBlobs.get(rec.id).blob) {
          var b = mediaBlobs.get(rec.id).blob;
          b.arrayBuffer().then(function (buf) {
            var u8 = new Uint8Array(buf);
            var id = n.recordStart(mediaRecName(rec), rec.mime, rec.kind + ':share');
            if (!id) { toast('Could not share'); return; }
            var bin = '';
            for (var i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, Math.min(u8.length, i + 0x8000)));
            n.recordChunk(id, btoa(bin)); n.recordEnd(id);
            try { n.shareFile(id, rec.mime, mediaRecName(rec)); toast('Sharing…'); } catch (x) {}
          });
          return;
        }
        toast('Sharing uses the Android share sheet inside the app');
      }, 'btn small'));
      actions.appendChild(button('Delete', function () {
        state.media = state.media.filter(function (m) { return m.id !== rec.id; });
        releaseMedia(rec.id);
        saveState();
        renderMediaHistory();
      }, 'btn small danger'));
      card.appendChild(actions);
      box.appendChild(card);
    });
  }

  function renderMedia() {
    var root = document.getElementById('media');
    if (!root) return;
    if (mediaTab !== 'image' && mediaTab !== 'video' && mediaTab !== 'audio') mediaTab = 'image';
    var kind = mediaTab === 'audio' ? 'speech' : mediaTab;
    var modelId = defaultMediaModel(kind);
    var sel = mediaModelSel[kind];
    if (!sel || !mediaEntry(kind, sel)) sel = modelId;
    mediaModelSel[kind] = sel;
    var isImage = mediaTab === 'image', isVideo = mediaTab === 'video', isAudio = mediaTab === 'audio';
    var sizeOpts = [[1024, 1024], [1024, 1536], [1536, 1024], [512, 512]].map(function (p) { return '<option value="' + p[0] + 'x' + p[1] + '">' + p[0] + ' \u00d7 ' + p[1] + '</option>'; }).join('');
    var secOpts = [6, 8, 10, 15].map(function (n) { return '<option value="' + n + '">' + n + ' s</option>'; }).join('');
    var voiceOpts = ['alloy', 'echo', 'fable', 'onyx', 'nova', 'shimmer'].map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('');
    var seg = '<div class="seg">' +
      '<button type="button" class="seg-btn' + (isImage ? ' active' : '') + '" data-mtab="image">Image</button>' +
      '<button type="button" class="seg-btn' + (isVideo ? ' active' : '') + '" data-mtab="video">Video</button>' +
      '<button type="button" class="seg-btn' + (isAudio ? ' active' : '') + '" data-mtab="audio">Audio</button>' +
      '</div>';
    var html = seg +
      '<div class="card">' +
        '<div class="card-title">' + (isImage ? 'Image generation' : isVideo ? 'Video generation' : 'Speech (text to audio)') + '</div>' +
        '<div class="card-sub">' + (isImage
          ? 'Image models from the live OpenCode catalog (GPT Image 2.5 Sunburst, Nano Banana 3, Seedream 5.5, Grok Imagine, MiniMax H3 Image, Muse Image 2) call the Zen gateway with your Zen key (Engine) and need a positive Console balance - a $0 balance answers HTTP 402. Pollinations Flux is keyless (free tier). The list fills in after the catalog loads.'
          : isVideo
            ? 'Video models from the catalog (Veo 3.1, Seedance 2.5, MiniMax H3, Grok Imagine Video, Muse Video, Gemini Omni) submit, poll and download the finished MP4; a Zen key with account balance is required (HTTP 401/402 without). The free canvas studio (Engine) records 10-30 minute videos without a key. The list fills in after the catalog loads.'
            : 'Speech models from the catalog (Kokoro 82M, Sonic 3, Grok Voice TTS, Gemini TTS, Voxtral) return playable audio; a Zen key with account balance is required (HTTP 401/402 without). The list fills in after the catalog loads.') +
        '</div>' +
        '<label class="field-label" for="mediaModel">Model</label>' +
        '<select id="mediaModel" class="field">' + mediaModelOptions(kind, sel) + '</select>' +
        '<label class="field-label" for="mediaPrompt">' + (isAudio ? 'Text to speak' : 'Prompt') + '</label>' +
        '<textarea id="mediaPrompt" class="field media-prompt-input" rows="3" placeholder="' + (isImage ? 'A red fox in fresh snow at golden hour, sharp fur, 50mm photo' : isVideo ? 'A paper boat drifting down a rainy neon street, cinematic slow pan' : 'Hello from OpenCode Infinite. This is a real text to speech model.') + '"></textarea>' +
        (isImage ? '<label class="field-label" for="mediaSize">Size</label><select id="mediaSize" class="field">' + sizeOpts + '</select>' : '') +
        (isVideo ? '<label class="field-label" for="mediaSecs">Length</label><select id="mediaSecs" class="field">' + secOpts + '</select>' : '') +
        (isAudio ? '<label class="field-label" for="mediaVoice">Voice</label><select id="mediaVoice" class="field">' + voiceOpts + '</select>' : '') +
        '<div class="row"><button id="mediaRun" class="btn primary" type="button"' + (mediaBusy ? ' disabled' : '') + '>' + (mediaBusy ? 'Working\u2026' : (isImage ? 'Generate image' : isVideo ? 'Generate video' : 'Generate speech')) + '</button></div>' +
        '<div class="card-status" id="mediaStatus">' + esc(mediaStatusText || (isImage ? 'Pick a model and write a prompt.' : 'Needs your OpenCode Zen key in Engine.')) + '</div>' +
      '</div>' +
      (isAudio ? '<div class="card">' +
        '<div class="card-title">Transcribe audio (speech to text)</div>' +
        '<div class="card-sub">Transcription models from the catalog: Whisper Large v3 / Turbo, GPT Transcribe, Gemini Transcribe 1, Voxtral. Upload a recording and get the text back; a Zen key with account balance is required. The list fills in after the catalog loads.</div>' +
        '<label class="field-label" for="transcribeModel">Model</label>' +
        '<select id="transcribeModel" class="field">' + mediaModelOptions('transcription', mediaModelSel.transcription || '') + '</select>' +
        '<input id="transcribeFile" type="file" accept="audio/*" class="field">' +
        '<div class="row"><button id="transcribeRun" class="btn" type="button"' + (transcribeBusy ? ' disabled' : '') + '>' + (transcribeBusy ? 'Transcribing\u2026' : 'Transcribe file') + '</button></div>' +
        '<div class="card-status" id="transcribeStatus">' + esc(transcribeBusy ? 'Uploading to the transcription model…' : 'Pick an audio file first.') + '</div>' +
        '<div id="transcribeOut" class="media-transcript"></div>' +
      '</div>' : '') +
      '<div class="card"><div class="card-title">Recent media</div><div id="mediaHistory" class="media-history"></div></div>';
    root.innerHTML = html;
    var segBtns = root.querySelectorAll('.seg-btn');
    for (var i = 0; i < segBtns.length; i++) {
      (function (b) { b.addEventListener('click', function () { mediaTab = b.getAttribute('data-mtab'); mediaStatusText = ''; renderMedia(); }); })(segBtns[i]);
    }
    var msel = document.getElementById('mediaModel');
    if (msel) msel.addEventListener('change', function () { mediaModelSel[kind] = msel.value; });
    var run = document.getElementById('mediaRun');
    if (run) run.addEventListener('click', runMediaJob);
    var tsel = document.getElementById('transcribeModel');
    if (tsel) tsel.addEventListener('change', function () { mediaModelSel.transcription = tsel.value; });
    var trun = document.getElementById('transcribeRun');
    if (trun) trun.addEventListener('click', runTranscribeJob);
    renderMediaHistory();
  }

  async function runMediaJob() {
    if (mediaBusy) return;
    var kind = mediaTab === 'audio' ? 'speech' : mediaTab;
    var modelEl = document.getElementById('mediaModel');
    var promptEl = document.getElementById('mediaPrompt');
    var modelId = modelEl ? modelEl.value : '';
    var prompt = promptEl ? String(promptEl.value || '').trim() : '';
    if (!prompt) { mediaStatusText = 'Type a prompt first.'; renderMedia(); return; }
    mediaModelSel[kind] = modelId;
    mediaBusy = true;
    mediaStatusText = 'Starting ' + (kind === 'image' ? 'image' : kind === 'video' ? 'video job' : 'speech synthesis') + '\u2026';
    var st = document.getElementById('mediaStatus');
    var run = document.getElementById('mediaRun');
    if (run) { run.disabled = true; run.textContent = 'Working\u2026'; }
    if (st) st.textContent = mediaStatusText;
    try {
      var res;
      if (kind === 'image') {
        var sz = (document.getElementById('mediaSize') || {}).value || '1024x1024';
        var parts = sz.split('x');
        res = await generateImageMedia({ modelId: modelId, prompt: prompt, width: Number(parts[0]), height: Number(parts[1]) });
      } else if (kind === 'video') {
        var secs = Number((document.getElementById('mediaSecs') || {}).value || 8);
        res = await generateVideoMedia({
          modelId: modelId, prompt: prompt, seconds: secs,
          onStatus: function (t) { mediaStatusText = t; var s2 = document.getElementById('mediaStatus'); if (s2) s2.textContent = t; }
        });
      } else {
        var voice = (document.getElementById('mediaVoice') || {}).value || 'alloy';
        res = await generateSpeechMedia({ modelId: modelId, text: prompt, voice: voice });
      }
      await persistMediaResult(kind, res);
      mediaStatusText = 'Done \u00b7 ' + (res.route || res.model) + ' \u00b7 ' + fmtBytes(res.blob ? res.blob.size : 0);
      lastMediaResult = res;
    } catch (e) {
      mediaStatusText = 'Error: ' + shortErr(e);
    } finally {
      mediaBusy = false;
      if (document.getElementById('media')) renderMedia();
    }
  }
  async function runTranscribeJob() {
    if (transcribeBusy) return;
    var sel = document.getElementById('transcribeModel');
    var fi = document.getElementById('transcribeFile');
    var out = document.getElementById('transcribeOut');
    var st = document.getElementById('transcribeStatus');
    var f = fi && fi.files && fi.files[0];
    if (!sel || !sel.value) { if (st) st.textContent = 'No transcription model in the catalog - refresh the catalog.'; return; }
    if (!f) { if (st) st.textContent = 'Pick an audio file first.'; return; }
    mediaModelSel.transcription = sel.value;
    transcribeBusy = true;
    if (st) st.textContent = 'Uploading ' + f.name + ' (' + fmtBytes(f.size) + ')\u2026';
    try {
      var bytes = new Uint8Array(await f.arrayBuffer());
      var res = await transcribeAudioMedia({ modelId: sel.value, bytes: bytes, name: f.name, mime: f.type || 'audio/mpeg' });
      if (out) out.textContent = res.text;
      if (st) st.textContent = 'Done \u00b7 ' + res.route + ' \u00b7 ' + res.text.length + ' chars';
    } catch (e) {
      if (st) st.textContent = 'Error: ' + shortErr(e);
    } finally {
      transcribeBusy = false;
    }
  }

  // ------------------------------------------------------------------ v2.9 model health probes
  var healthResults = {};
  async function probeModel(id) {
    var prev = state.model;
    var prevAbort = state.abort;
    state.abort = null;
    state.model = id;
    var chat = { id: 'probe', title: 'probe', created: Date.now(), updated: Date.now(), messages: [{ id: 'u1', role: 'user', text: 'Reply with exactly: ok', at: Date.now() }] };
    var assistant = { id: 'a1', role: 'assistant', text: '', at: Date.now(), pending: true, status: 'Testing\u2026', meta: { model: id } };
    var t0 = Date.now();
    try {
      await streamReply(chat, assistant, {});
      if (!String(assistant.text || '').trim()) throw new Error('empty reply');
      return { state: 'ok', msg: 'replied in ' + (Date.now() - t0) + ' ms: "' + String(assistant.text).replace(/\s+/g, ' ').slice(0, 48) + '"', ms: Date.now() - t0 };
    } catch (e) {
      if (e && e.name === 'AbortError') return { state: 'skip', msg: 'aborted', ms: Date.now() - t0 };
      return { state: 'fail', msg: shortErr(e), ms: Date.now() - t0 };
    } finally {
      state.model = prev;
      state.abort = prevAbort;
    }
  }
  function healthScopeIds(scope) {
    var s = state.settings || {};
    var out = [];
    var add = function (id) { if (id && MODELS[id] && out.indexOf(id) < 0) out.push(id); };
    if (scope === 'picked') { add(state.model); return out; }
    if (scope === 'chain') {
      add(state.model);
      (s.fallbackChain || DEFAULT_FALLBACK_CHAIN).forEach(function (c) { if (c === 'local') Object.keys(MODELS).forEach(function (id) { if (MODELS[id].kind === 'ollama') add(id); }); else add(c); });
      return out.slice(0, 8);
    }
    // 'configured': picked + free models + models whose brand key is saved
    add(state.model);
    Object.keys(MODELS).forEach(function (id) {
      var m = MODELS[id];
      if (!m) return;
      if (m.free && (m.kind === 'free' || m.kind === 'llm7' || m.kind === 'zen-free' || (m.kind === 'catalog' && m.free))) add(id);
      else if (m.kind === 'openai' && (s.openaiKey || s.zenKey)) add(id);
      else if (m.kind === 'anthropic' && (s.anthropicKey || s.zenKey)) add(id);
      else if (m.kind === 'google' && (s.geminiKey || s.zenKey)) add(id);
      else if (m.kind === 'xai' && (s.xaiKey || s.zenKey)) add(id);
      else if (m.kind === 'deepseek' && (s.deepseekKey || s.zenKey)) add(id);
      else if (m.kind === 'zen' && s.zenKey) add(id);
      else if (m.kind === 'catalog' && s.zenKey) add(id);
      else if (m.kind === 'ollama') add(id);
    });
    return out.slice(0, 24);
  }
  async function runHealthScope(scope) {
    var ids = healthScopeIds(scope);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      healthResults[id] = { state: 'testing', msg: 'testing\u2026', ms: 0 };
      renderHealthInto();
      healthResults[id] = await probeModel(id);
      renderHealthInto();
    }
  }
  function renderHealthInto() {
    var box = document.getElementById('healthResults');
    if (!box) return;
    var ids = Object.keys(healthResults);
    if (!ids.length) { box.innerHTML = '<div class="card-sub">No tests run yet. "Test picked model" sends one tiny real request to the picked model; "Test free + configured" probes one model at a time (free pings may spend free quota).</div>'; return; }
    box.innerHTML = ids.map(function (id) {
      var r = healthResults[id] || {};
      var m = MODELS[id] || {};
      var cls = r.state === 'ok' ? 'ok' : r.state === 'fail' ? 'fail' : r.state === 'testing' ? 'run' : 'skip';
      return '<div class="health-row ' + cls + '"><span class="health-dot"></span><div class="health-main"><div class="health-name">' + esc(m.label || id) + ' <span class="health-id">' + esc(id) + '</span></div><div class="health-msg">' + esc(r.msg || '') + '</div></div></div>';
    }).join('');
  }

  // ------------------------------------------------------------------ v2.9 PIN lock (device gate)
  function pinHashOf(pin, salt) { return String(hashStr(String(salt || '') + ':' + String(pin || ''))); }
  function setPinLock(pin) {
    pin = String(pin || '').trim();
    if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN must be 4 to 8 digits');
    var salt = uid('s');
    state.settings.pinSalt = salt;
    state.settings.pinHash = pinHashOf(pin, salt);
    saveState();
  }
  function clearPinLock() { state.settings.pinHash = ''; state.settings.pinSalt = ''; saveState(); }
  function checkPin(pin) { return !!state.settings.pinHash && pinHashOf(pin, state.settings.pinSalt) === state.settings.pinHash; }
  function showLockScreen() {
    var ls = document.getElementById('lockScreen');
    if (!ls) return;
    ls.classList.remove('hidden');
    var inp = document.getElementById('lockPin');
    if (inp) { inp.value = ''; try { inp.focus(); } catch (e) {} }
  }
  function unlockWithPin() {
    var inp = document.getElementById('lockPin');
    var msg = document.getElementById('lockMsg');
    if (!inp) return;
    if (checkPin(inp.value)) {
      var ls = document.getElementById('lockScreen');
      if (ls) ls.classList.add('hidden');
      if (msg) msg.textContent = '';
      inp.value = '';
    } else {
      if (msg) msg.textContent = 'Wrong PIN';
      inp.value = '';
      try { inp.focus(); } catch (e) {}
    }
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
  var freeCooldownUntil = 0;     // epoch ms until which Pollinations free is known rate-limited (recorded after a 402)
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
  function modelLabel(id) { var m = MODELS[id] || MODELS[DEFAULT_MODEL]; return m.label; }
  function providerLabel(p) { return PROVIDER_LABELS[p] || p || 'Other'; }
  function providerRank(p) {
    var i = PROVIDER_ORDER.indexOf(p);
    return i < 0 ? PROVIDER_ORDER.length + 1 : i;
  }
  function providersWithModels() {
    var seen = {};
    Object.keys(MODELS).forEach(function (id) { seen[MODELS[id].provider || 'other'] = true; });
    return Object.keys(seen).sort(function (a, b) {
      var ra = providerRank(a), rb = providerRank(b);
      if (ra !== rb) return ra - rb;
      return providerLabel(a).localeCompare(providerLabel(b));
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
    var bits = [m.id || ''];
    if (m.ctx) bits.push(fmtTokens(m.ctx) + ' ctx');
    if (m.free) bits.push('free');
    else if (m.cost) bits.push(m.cost);
    if (m.api && m.api !== m.id) bits.push('API ' + m.api);
    return bits.join(' \u00b7 ');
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
    ['chats', 'chat', 'media', 'engine'].forEach(function (v) {
      var node = dom['view' + v.charAt(0).toUpperCase() + v.slice(1)];
      if (node) node.classList.toggle('hidden', v !== name);
    });
    var tabs = dom.tabbar ? dom.tabbar.querySelectorAll('.tab') : [];
    var activeTab = name === 'media' ? 'media' : (name === 'engine' ? 'engine' : 'chats');
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i].getAttribute('data-tab');
      tabs[i].classList.toggle('active', t === activeTab);
    }
  }

  function switchTab(tab) {
    if (tab === 'engine') {
      showView('engine');
      renderEngine();
      return;
    }
    if (tab === 'media') {
      showView('media');
      renderMedia();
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

  function modelMatchesFilter(m, filter) {
    if (!m) return false;
    if (filter === 'free') return !!m.free;
    if (filter === 'local') return m.kind === 'ollama';
    if (filter === 'zen') return m.kind === 'zen' || m.kind === 'zen-free' || m.kind === 'catalog';
    if (filter === 'keyed') return m.kind === 'openai' || m.kind === 'anthropic' || m.kind === 'google' || m.kind === 'xai' || m.kind === 'deepseek';
    return true;
  }

  function renderPickList(container, pickState) {
    container.innerHTML = '';
    var q = pickState.q, filter = pickState.filter;
    var total = 0;
    providersWithModels().forEach(function (provider) {
      var ids = modelsForProvider(provider).filter(function (id) {
        var m = MODELS[id];
        if (!modelMatchesFilter(m, filter)) return false;
        if (!q) return true;
        return (id + ' ' + (m.label || '') + ' ' + provider + ' ' + (m.kind || '')).toLowerCase().indexOf(q) >= 0;
      });
      if (!ids.length) return;
      total += ids.length;
      var head = el('div', 'pick-group'); head.textContent = providerLabel(provider) + ' \u2014 ' + ids.length;
      container.appendChild(head);
      var list = el('div', 'pick-list');
      ids.forEach(function (id) {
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
        else {
          var kh = modelKeyHint(m);
          if (kh) { var ktag = el('span', 'pick-tag key'); ktag.textContent = 'KEY'; ktag.title = kh; btn.appendChild(ktag); }
        }
        if (active) { var chk = el('span', 'pick-check'); chk.setAttribute('aria-label', 'Current'); chk.textContent = '\u2713'; btn.appendChild(chk); }
        btn.addEventListener('click', function () { chooseModel(id); });
        list.appendChild(btn);
      });
      container.appendChild(list);
    });
    if (!total) {
      var empty = el('div', 'chat-empty'); empty.textContent = 'No models match that search.';
      container.appendChild(empty);
    }
    var mediaHint = el('div', 'pick-media-hint');
    mediaHint.textContent = 'Image, video, speech and transcription models live in the Media tab (Zen catalog models need a Zen key with account balance; Pollinations images are keyless). Embedding, decision and realtime entries are fetched with the catalog but have no screen in this app yet.';
    container.appendChild(mediaHint);
  }

  function openModelSheet() {
    var pickState = { filter: 'all', q: '' };
    openSheet('Model', function (body) {
      var note = el('p', 'sheet-note');
      note.innerHTML = 'These are <b>real models</b> with their real ids - the bundled catalog plus anything new from the live OpenCode Zen catalog on this phone. The picked id is sent to its own provider; a different model answers only through the <b>visible fallback chain</b> in Engine, and the reply bubble then names the real answerer and the failure reason. <b>ChatGPT</b> (OpenAI), <b>Claude</b> (Anthropic), <b>Gemini</b> (Google), <b>Grok</b> (xAI) and <b>DeepSeek</b> call their vendor API with the key saved in Engine; with no vendor key, the same id is tried via OpenCode Zen using your saved Zen key. <b>Qwen, GLM, Kimi, MiniMax, Mistral, Muse, Nemotron, HY, MiMo, Amazon, Flint</b> and the DeepSeek fast variants are OpenCode Zen models: they need your Zen key in Engine <i>and</i> a positive balance on that OpenCode Console account (a $0 balance answers HTTP 402). <b>FREE</b> needs no key - the zero-cost Zen models (keyless public bearer, rate-limited per network IP: HTTP 429 when used up), <b>Nemotron 3.5 Lightning</b> via Pollinations (openai-fast, 1 request / 45 s per IP) and the 3 LLM7 turbo models (free token allowance per IP). <b>KEY</b> marks a model whose key is not saved yet. <b>Local · Ollama</b> streams from your own Ollama server with no quota. Zen routes work only inside the APK - the browser PWA is blocked by opencode.ai CORS.';
      body.appendChild(note);
      var search = el('input', 'field');
      search.type = 'search'; search.placeholder = 'Search models (id, name, provider)'; search.autocomplete = 'off'; search.spellcheck = false;
      body.appendChild(search);
      var bar = el('div', 'pick-filters');
      [['all', 'All'], ['free', 'Free'], ['zen', 'Zen'], ['keyed', 'Vendor key'], ['local', 'Local']].forEach(function (p) {
        var b = el('button', 'pick-filter' + (p[0] === 'all' ? ' active' : '')); b.type = 'button'; b.textContent = p[1]; b.setAttribute('data-pfilter', p[0]);
        b.addEventListener('click', function () {
          pickState.filter = p[0];
          var all = bar.querySelectorAll('.pick-filter');
          for (var i = 0; i < all.length; i++) all[i].classList.toggle('active', all[i].getAttribute('data-pfilter') === p[0]);
          renderPickList(list, pickState);
        });
        bar.appendChild(b);
      });
      body.appendChild(bar);
      var list = el('div', 'pick-results');
      body.appendChild(list);
      search.addEventListener('input', function () { pickState.q = String(search.value || '').trim().toLowerCase(); renderPickList(list, pickState); });
      renderPickList(list, pickState);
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
    var hint = modelKeyHint(MODELS[id]);
    toast('Model: ' + modelLabel(id) + (hint ? ' - ' + hint : ''));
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

  function usageHtml() {
    var st = usageStats();
    if (!st.total) return '<div class="card-sub">No requests recorded yet.</div>';
    var rows = '<div class="kv"><span>Requests</span><b>' + st.total + ' (' + st.ok + ' ok, ' + st.fail + ' failed, ' + st.fallback + ' fallback)</b></div>' +
      '<div class="kv"><span>Average reply time</span><b>' + st.avgMs + ' ms</b></div>' +
      '<div class="kv"><span>Characters received</span><b>' + fmtTokens(Math.round(st.chars / 4)) + ' est. tokens</b></div>';
    var models = Object.keys(st.models).sort(function (a, b) { return (st.models[b].ok + st.models[b].fail) - (st.models[a].ok + st.models[a].fail); }).slice(0, 8);
    var mrows = models.map(function (id) {
      var m = st.models[id];
      return '<div class="kv"><span>' + esc(MODELS[id] ? modelLabel(id) : id) + '</span><b>' + m.ok + ' ok / ' + m.fail + ' fail \u00b7 ' + m.ms + ' ms</b></div>';
    }).join('');
    var recent = st.recent.slice(0, 8).map(function (u) {
      return '<div class="usage-row' + (u.ok ? '' : ' fail') + '"><span>' + (u.ok ? (u.fallback ? 'FB' : 'OK') : 'ERR') + '</span> ' + esc(MODELS[u.model] ? modelLabel(u.model) : u.model) + ' \u00b7 ' + u.ms + ' ms' + (u.err ? ' \u00b7 ' + esc(u.err) : '') + '</div>';
    }).join('');
    return rows + mrows + '<div class="usage-recent">' + recent + '</div>';
  }

  function renderEngine() {
    if (!dom.engine) return;
    stopBridgePoll();
    // v2.10: keep unsaved drafts in the Engine text fields and the scroll position across a
    // re-render (saving one card, Verify key, catalog refresh, health tests, theme toggle). A
    // field counts as a draft only when its live value differs from the rendered value attribute;
    // the PIN field is never kept, and selects/checkboxes keep their own handlers.
    var drafts = {};
    var prevScroll = 0;
    try {
      var prevInputs = dom.engine.querySelectorAll('input[id], textarea[id]');
      for (var di = 0; di < prevInputs.length; di++) {
        var pf = prevInputs[di];
        if (!pf.id || pf.id === 'setPin') continue;
        if (pf.type === 'checkbox' || pf.type === 'radio' || pf.type === 'file') continue;
        if (pf.value !== pf.defaultValue) drafts[pf.id] = pf.value;
      }
      var prevView = document.getElementById('view-engine');
      prevScroll = prevView ? (prevView.scrollTop || 0) : 0;
    } catch (e) {}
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
    var allModelIds = Object.keys(MODELS);
    var zenCount = 0;
    var zenFreeCount = 0;
    var freeCount = 0;
    var zenFreeNames = [];
    allModelIds.forEach(function (id) {
      var km = MODELS[id].kind;
      if (km === 'zen' || km === 'zen-free') zenCount++;
      if (km === 'zen-free') { zenFreeCount++; zenFreeNames.push(id); }
      if (MODELS[id].free) freeCount++;
    });
    var zenCheck = zenCheckFor(s.zenKey);
    var zenGood = s.zenKey && zenCheck && (zenCheck.state === 'ok' || zenCheck.state === 'accepted_quota' || zenCheck.state === 'accepted_empty');
    var keyed = [];
    if (s.openaiKey) keyed.push('OpenAI');
    if (s.anthropicKey) keyed.push('Anthropic');
    if (s.geminiKey) keyed.push('Gemini');
    if (s.xaiKey) keyed.push('xAI');
    if (s.deepseekKey) keyed.push('DeepSeek');
    if (s.zenKey) keyed.push('Zen');
    var keySummary = keyed.length ? keyed.join(', ') : 'none - open the cards below to add keys';
    var curModel = MODELS[state.model] || MODELS[DEFAULT_MODEL];
    dom.engine.innerHTML = '' +
      '<div class="card">' +
        '<div class="card-title">Standalone engine</div>' +
        '<div class="card-sub">Runs inside this app on the phone - no laptop and no bridge server needed. Every pick sends its exact real model id to its own provider or to OpenCode Zen under that same id. A different model answers only through the visible fallback chain below, and the reply bubble names the real answerer and the failure reason. Keys are optional: zero-cost routes need none; paid routes need the matching vendor key or a Zen key (and Zen credit for paid Zen ids).</div>' +
        '<div class="kv"><span>Network</span><b>' + (online ? 'online' : 'offline') + '</b></div>' +
        '<div class="kv"><span>Chat model</span><b>' + esc(modelLabel(state.model)) + '</b></div>' +
        '<div class="kv"><span>Model id</span><b>' + esc(curModel.id) + '</b></div>' +
        '<div class="kv"><span>Models</span><b>' + allModelIds.length + ' chat models \u00b7 ' + zenCount + ' on OpenCode Zen (' + zenFreeCount + ' zero-cost) \u00b7 ' + freeCount + ' zero-cost total \u00b7 ' + esc(catalogSummary()) + '</b></div>' +
        '<div class="kv"><span>Saved keys</span><b>' + esc(keySummary) + '</b></div>' +
        '<div class="kv"><span>Voice input</span><b>mic enabled</b></div>' +
        '<div class="kv"><span>Chats on phone</span><b>' + state.chats.length + '</b></div>' +
        '<div class="kv"><span>Routing</span><b>exact id \u2192 vendor key, else Zen key; visible fallback if enabled</b></div>' +
        '<div class="kv"><span>HTTP path</span><b>' + esc(httpPathLabel()) + '</b></div>' +
        '<div class="kv"><span>Keys vault</span><b>' + esc(vaultLabel()) + '</b></div>' +
        '<div class="kv"><span>Live catalog</span><b>' + esc(catalogSummary()) + '</b></div>' +
        '<div class="kv"><span>Zero-cost chat</span><b>Zen zero-cost models + Pollinations openai-fast (Nemotron 3.5 Lightning) + 3 LLM7 turbo - keyless, each with a per-network-IP free quota (HTTP 429 when used up)</b></div>' +
        '<div class="kv"><span>Images</span><b>' + esc(imgModeLabel) + ' + Zen image models in Media</b></div>' +
        '<div class="kv"><span>Video</span><b>canvas studio 10-30 min + Zen video models in Media</b></div>' +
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
        '<div class="card-title">OpenAI - API key (ChatGPT models)</div>' +
        '<div class="card-sub">With an OpenAI key saved, GPT-5 / GPT-5.x / GPT-6.x (gpt-5.4, gpt-6.3-astra, ...) call api.openai.com with the exact id picked. With no key, the same id is tried through OpenCode Zen when a Zen key is saved (the Zen gateway surface from the catalog: responses); otherwise the chat shows the key prompt. Another model answers only through the visible fallback chain in Engine, and the bubble names it.</div>' +
        '<label class="field-label" for="setOpenaiKey">API key</label>' +
        '<input id="setOpenaiKey" class="field" type="password" placeholder="sk-..." autocomplete="off" spellcheck="false" value="' + esc(s.openaiKey || '') + '">' +
        '<div class="row"><button id="saveOpenaiKey" class="btn primary" type="button">Save key</button><button id="clearOpenaiKey" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.openaiKey ? ' ok' : '') + '" id="openaiStatus">' + (s.openaiKey ? 'Key saved - GPT models call api.openai.com with the exact id.' : 'No key - GPT models use your Zen key under the same id, or show the key prompt.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Anthropic - API key (Claude models)</div>' +
        '<div class="card-sub">With an Anthropic key saved, every Claude model (Opus, Sonnet, Haiku, Fable) calls api.anthropic.com with the exact id. With no key, the same id is tried through OpenCode Zen when a Zen key is saved (the messages surface); otherwise the chat shows the key prompt. Another model answers only through the visible fallback chain in Engine, and the bubble names it.</div>' +
        '<label class="field-label" for="setAnthropicKey">API key</label>' +
        '<input id="setAnthropicKey" class="field" type="password" placeholder="sk-ant-..." autocomplete="off" spellcheck="false" value="' + esc(s.anthropicKey || '') + '">' +
        '<div class="row"><button id="saveAnthropic" class="btn primary" type="button">Save key</button><button id="clearAnthropic" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.anthropicKey ? ' ok' : '') + '" id="anthropicStatus">' + (s.anthropicKey ? 'Key saved - Claude models call api.anthropic.com with the exact id.' : 'No key - Claude models use your Zen key under the same id, or show the key prompt.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Google Gemini - API key</div>' +
        '<div class="card-sub">With a Google AI Studio (Gemini) key saved, every Gemini model calls generativelanguage.googleapis.com (streamGenerateContent, SSE) with the exact id (gemini-3.5-flash, gemini-4-carbon, ...). With no key, the same id is tried through OpenCode Zen when a Zen key is saved; otherwise the chat shows the key prompt.</div>' +
        '<label class="field-label" for="setGeminiKey">API key</label>' +
        '<input id="setGeminiKey" class="field" type="password" placeholder="AIza..." autocomplete="off" spellcheck="false" value="' + esc(s.geminiKey || '') + '">' +
        '<div class="row"><button id="saveGeminiKey" class="btn primary" type="button">Save key</button><button id="clearGeminiKey" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.geminiKey ? ' ok' : '') + '" id="geminiStatus">' + (s.geminiKey ? 'Key saved - Gemini models call generativelanguage.googleapis.com with the exact id.' : 'No key - Gemini models use your Zen key under the same id, or show the key prompt.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">xAI - API key (Grok models)</div>' +
        '<div class="card-sub">With an xAI key saved, Grok 4.5 / 4.6 / 4.7 / Grok Build call api.x.ai with the exact id. With no key, the same id is tried through OpenCode Zen when a Zen key is saved; otherwise the chat shows the key prompt.</div>' +
        '<label class="field-label" for="setXaiKey">API key</label>' +
        '<input id="setXaiKey" class="field" type="password" placeholder="xai-..." autocomplete="off" spellcheck="false" value="' + esc(s.xaiKey || '') + '">' +
        '<div class="row"><button id="saveXaiKey" class="btn primary" type="button">Save key</button><button id="clearXaiKey" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.xaiKey ? ' ok' : '') + '" id="xaiStatus">' + (s.xaiKey ? 'Key saved - Grok models call api.x.ai with the exact id.' : 'No key - Grok models use your Zen key under the same id, or show the key prompt.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">DeepSeek - API key</div>' +
        '<div class="card-sub">With a DeepSeek key saved, DeepSeek V4.1 Flash 1214 (sent as deepseek-flash) and DeepSeek V4 Pro call api.deepseek.com directly. With no key, the same Zen id is tried through OpenCode Zen when a Zen key is saved; otherwise the chat shows the key prompt. The -fast / -ultra-fast / -free DeepSeek ids are Zen-only.</div>' +
        '<label class="field-label" for="setDeepseekKey">API key</label>' +
        '<input id="setDeepseekKey" class="field" type="password" placeholder="sk-..." autocomplete="off" spellcheck="false" value="' + esc(s.deepseekKey || '') + '">' +
        '<div class="row"><button id="saveDeepseek" class="btn primary" type="button">Save key</button><button id="clearDeepseek" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + (s.deepseekKey ? ' ok' : '') + '" id="deepseekStatus">' + (s.deepseekKey ? 'Key saved - DeepSeek models call api.deepseek.com directly.' : 'No key - DeepSeek models use your Zen key under the same id, or show the key prompt.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">OpenCode Zen - API key</div>' +
        '<div class="card-sub">OpenCode Zen serves ' + zenCount + ' bundled chat models behind one key: GPT, Claude, Gemini, Grok, DeepSeek, Qwen, GLM, Kimi, MiniMax, Mistral, Muse, Nemotron, HY, MiMo, Amazon and Flint - plus any new ids the live catalog adds. The ' + zenFreeCount + ' zero-cost Zen models (' + esc(zenFreeNames.join(', ')) + ') answer keyless on the public bearer, but they are rate-limited per network IP: when that quota is used up Zen answers HTTP 429 until it resets. Every other Zen model needs this key saved AND a positive balance on the OpenCode Console account - a $0 balance answers HTTP 402. Create the key in a browser at <a class="link" href="' + ZEN_CONSOLE_URL + '" target="_blank" rel="noreferrer">opencode.ai/console</a> (Account \u2192 Personal API keys \u2192 Add API key); the CLI or app sign-in cannot create one. Inside the APK every request goes through the app\'s native HTTP bridge, so WebView CORS never blocks it; the browser PWA cannot call opencode.ai (CORS), so Zen routes work only in the APK. The key is kept in the ' + esc(vaultLabel()) + ' and sent only to opencode.ai.</div>' +
        '<label class="field-label" for="setZenKey">Zen API key</label>' +
        '<input id="setZenKey" class="field" type="password" placeholder="paste your OpenCode Zen key" autocomplete="off" spellcheck="false" value="' + esc(s.zenKey || '') + '">' +
        '<div class="row"><button id="saveZenKey" class="btn primary" type="button">Save key</button><button id="toggleZenKey" class="btn" type="button">Show</button><button id="verifyZenKey" class="btn" type="button">Verify key</button><button id="clearZenKey" class="btn" type="button">Clear</button></div>' +
        '<div class="card-status' + (zenGood ? ' ok' : '') + '" id="zenStatus">' + esc(zenVerifySummary(zenCheck, !!s.zenKey, zenFreeCount)) + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Custom OpenAI-compatible API</div>' +
        '<div class="card-sub">Any endpoint that speaks POST /chat/completions (OpenAI, Groq, OpenRouter, local servers reachable from the phone).</div>' +
        '<label class="field-label" for="setCustomBase">Base URL</label>' +
        '<input id="setCustomBase" class="field" type="url" placeholder="https://api.openai.com/v1" autocomplete="off" spellcheck="false" value="' + esc(s.customBase || '') + '">' +
        '<label class="field-label" for="setCustomKey">API key (optional)</label>' +
        '<input id="setCustomKey" class="field" type="password" placeholder="sk-..." autocomplete="off" spellcheck="false" value="' + esc(s.customKey || '') + '">' +
        '<label class="field-label" for="setCustomModel">Model</label>' +
        '<input id="setCustomModel" class="field" type="text" placeholder="gpt-5" autocomplete="off" spellcheck="false" value="' + esc(s.customModel || '') + '">' +
        '<div class="row"><button id="saveCustom" class="btn primary" type="button">Save endpoint</button></div>' +
        '<div class="card-status" id="customStatus">' + (s.customBase && s.customModel ? 'Endpoint saved - pick "Custom API" in the model list.' : 'Not configured yet.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Images - Pollinations API key (optional)</div>' +
        '<div class="card-sub">Keyless Pollinations allows 1 image every 45 seconds per network IP (HTTP 402, then it works again). With a bridge connected the app rotates its exit IP instead. With your own Pollinations key saved (enter.pollinations.ai), images call gen.pollinations.ai with your key and skip the free limit.</div>' +
        '<label class="field-label" for="setPollinationsKey">API key</label>' +
        '<input id="setPollinationsKey" class="field" type="password" placeholder="pk_... (optional)" autocomplete="off" spellcheck="false" value="' + esc(s.pollinationsKey || '') + '">' +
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
        '<input id="setBridgeBase" class="field" type="url" placeholder="https://...trycloudflare.com" autocomplete="off" spellcheck="false" value="' + esc(s.bridgeBase || '') + '">' +
        '<label class="field-label" for="setBridgeCode">Pair code</label>' +
        '<input id="setBridgeCode" class="field" type="text" inputmode="numeric" placeholder="6-digit pair code" autocomplete="off" spellcheck="false" value="' + esc(s.bridgeCode || '') + '">' +
        '<div class="row"><button id="saveBridgeBtn" class="btn primary" type="button">Save bridge</button><button id="clearBridgeBtn" class="btn" type="button">Clear</button></div>' +
        '<div class="card-status" id="bridgeStatus">' + (bridgeConfigured() ? 'Checking bridge.' : 'Not connected - images fetch directly from this phone (free tier: 1 image every 45 s per network).') + '</div>' +
        '<label class="field-label" for="bridgeAuto">Auto-rotate on the Pollinations free limit</label>' +
        '<label class="row" style="gap:8px;align-items:center;margin-bottom:8px"><input id="bridgeAuto" type="checkbox"' + (bridgeAutoNow ? ' checked' : '') + '><span>Rotate the bridge exit IP automatically when a free limit answers</span></label>' +
        '<label class="field-label" for="bridgeEvery">Automatic IP change on a timer</label>' +
        '<select id="bridgeEvery" class="field">' + everyOpts + '</select>' +
        '<div class="row"><button id="rotateIpBtn" class="btn primary" type="button">Rotate IP now</button></div>' +
        '<div class="row"><button id="openBridgeBtn" class="btn" type="button">Laptop bridge links</button></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Live catalog - OpenCode Zen models</div>' +
        '<div class="card-sub">Pulls GET opencode.ai/zen/v1/models (the live list: chat, image, video, speech, transcription, embedding, decision and realtime entries) and merges it over the bundled list. The snapshot is cached on the phone. New chat ids route through the Zen gateway on the exact surface the catalog names (chat-completions, messages, responses, interactions/generate-content). Zero-cost ids use the public bearer; paid ids follow the Zen key + balance rules above.</div>' +
        '<div class="card-status' + (Object.keys(ZEN_CATALOG).length ? ' ok' : '') + '" id="catalogStatus">' + esc(catalogSummary()) + (state.settings.catalogAt ? ' \u00b7 cached ' + esc(relTime(state.settings.catalogAt)) : '') + '</div>' +
        '<div class="row"><button id="refreshCatalogBtn" class="btn primary" type="button">Refresh catalog now</button></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Local unlimited - Ollama</div>' +
        '<div class="card-sub">Point at any Ollama server on your Wi-Fi or hotspot (e.g. http://192.168.1.20:11434) or an on-device Ollama build. Tap Save to list its models; they appear in the model picker under "Local \u00b7 Ollama" and stream NDJSON replies with no quota and no cloud key.</div>' +
        '<label class="field-label" for="setOllamaBase">Ollama base URL</label>' +
        '<input id="setOllamaBase" class="field" type="url" placeholder="http://192.168.1.20:11434" autocomplete="off" spellcheck="false" value="' + esc(s.ollamaBase || '') + '">' +
        '<div class="row"><button id="saveOllamaBtn" class="btn primary" type="button">Save and list models</button><button id="clearOllamaBtn" class="btn" type="button">Remove</button></div>' +
        '<div class="card-status' + ((s.ollamaModels || []).length ? ' ok' : '') + '" id="ollamaStatus">' + ((s.ollamaModels || []).length ? (s.ollamaModels.length + ' local models: ' + esc(s.ollamaModels.slice(0, 6).join(', '))) : 'Not connected.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Fallback - visible provider switch</div>' +
        '<div class="card-sub">When the picked model fails on a missing key, quota, rate limit, 5xx or transport error, the app tries the chain below in order and the reply bubble says exactly which model answered and why the picked one failed. The picker never changes and a fallback is never silent. Turn it off to always see the raw error.</div>' +
        '<label class="row" style="gap:8px;align-items:center;margin-bottom:8px"><input id="fallbackEnabled" type="checkbox"' + (s.fallbackEnabled !== false ? ' checked' : '') + '><span>Enable fallback chain</span></label>' +
        '<label class="field-label" for="setFallbackChain">Chain (comma separated ids; "local" = first Ollama model)</label>' +
        '<input id="setFallbackChain" class="field" type="text" autocomplete="off" spellcheck="false" value="' + esc((s.fallbackChain || DEFAULT_FALLBACK_CHAIN).join(', ')) + '">' +
        '<div class="row"><button id="saveFallbackBtn" class="btn primary" type="button">Save fallback</button></div>' +
        '<div class="card-status">Default: GPT-6.3 Astra \u2192 Claude Sonnet 5.6 \u2192 Gemini 3.8 Flash \u2192 DeepSeek V4.1 Flash \u2192 Nemotron 3.5 Lightning free \u2192 Pollinations openai-fast \u2192 local Ollama.</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Model health - real tests</div>' +
        '<div class="card-sub">Each test sends one tiny real request to the model on its own route and records the reply or the exact error. Tests run one at a time; free pings may spend free quota.</div>' +
        '<div class="row"><button id="testPickedBtn" class="btn primary" type="button">Test picked model</button><button id="testChainBtn" class="btn" type="button">Test fallback chain</button><button id="testAllBtn" class="btn" type="button">Test free + configured</button></div>' +
        '<div id="healthResults" class="health-box"></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Usage</div>' +
        '<div class="card-sub">Local ledger of requests this app sent (model, ok/fail, time, chars). Stored on the phone only - nothing is sent anywhere.</div>' +
        '<div id="usageBox">' + usageHtml() + '</div>' +
        '<div class="row"><button id="clearUsageBtn" class="btn" type="button">Clear usage</button></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Account &amp; app lock</div>' +
        '<div class="card-sub">No account server - everything stays on this phone. Contact: <a class="link" href="mailto:' + CONTACT_EMAIL + '">' + CONTACT_EMAIL + '</a>. Keys are stored in the ' + esc(vaultLabel()) + '. Add a 4-8 digit PIN to require it when the app opens.</div>' +
        '<label class="field-label" for="setPin">PIN ' + (s.pinHash ? '(saved - enter a new one to change)' : '(not set)') + '</label>' +
        '<input id="setPin" class="field" type="password" inputmode="numeric" placeholder="4-8 digits" autocomplete="off" value="">' +
        '<div class="row"><button id="savePinBtn" class="btn primary" type="button">Save PIN</button><button id="clearPinBtn" class="btn" type="button">Remove PIN</button></div>' +
        '<div class="card-status' + (s.pinHash ? ' ok' : '') + '" id="pinStatus">' + (s.pinHash ? 'PIN lock is on - it is asked when the app opens.' : 'No PIN set.') + '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-title">Data on this phone</div>' +
        '<div class="card-sub">Chats and settings live in this app. Created files go to the phone\'s Downloads folder.</div>' +
        '<div class="row"><button id="clearAllBtn" class="btn danger" type="button">Clear all chats</button></div>' +
      '</div>' +
      '<div class="about">OpenCode Infinite ' + APP_VERSION + ' \u00b7 standalone \u00b7 ' + esc(appInfo()) + '</div>';

    var $ = function (id) { return document.getElementById(id); };
    $('saveOpenaiKey').addEventListener('click', function () {
      state.settings.openaiKey = String($('setOpenaiKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.openaiKey ? 'OpenAI key saved - GPT models call api.openai.com' : 'OpenAI key removed');
    });
    $('clearOpenaiKey').addEventListener('click', function () {
      state.settings.openaiKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('OpenAI key removed - GPT models now use a Zen key or show the key prompt');
    });
    $('saveAnthropic').addEventListener('click', function () {
      state.settings.anthropicKey = String($('setAnthropicKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.anthropicKey ? 'Anthropic key saved - Claude models call api.anthropic.com' : 'Anthropic key removed');
    });
    $('clearAnthropic').addEventListener('click', function () {
      state.settings.anthropicKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('Anthropic key removed - Claude models now use a Zen key or show the key prompt');
    });
    $('saveGeminiKey').addEventListener('click', function () {
      state.settings.geminiKey = String($('setGeminiKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.geminiKey ? 'Gemini key saved - Gemini models call generativelanguage.googleapis.com' : 'Gemini key removed');
    });
    $('clearGeminiKey').addEventListener('click', function () {
      state.settings.geminiKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('Gemini key removed - Gemini models now use a Zen key or show the key prompt');
    });
    $('saveXaiKey').addEventListener('click', function () {
      state.settings.xaiKey = String($('setXaiKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.xaiKey ? 'xAI key saved - Grok models call api.x.ai' : 'xAI key removed');
    });
    $('clearXaiKey').addEventListener('click', function () {
      state.settings.xaiKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('xAI key removed - Grok models now use a Zen key or show the key prompt');
    });
    $('saveDeepseek').addEventListener('click', function () {
      state.settings.deepseekKey = String($('setDeepseekKey').value || '').trim();
      saveState();
      renderEngine();
      updateComposer();
      toast(state.settings.deepseekKey ? 'DeepSeek key saved - DeepSeek models call api.deepseek.com' : 'DeepSeek key removed');
    });
    $('clearDeepseek').addEventListener('click', function () {
      state.settings.deepseekKey = '';
      saveState();
      renderEngine();
      updateComposer();
      toast('DeepSeek key removed - DeepSeek models now use a Zen key or show the key prompt');
    });
    $('saveZenKey').addEventListener('click', function () {
      var val = String($('setZenKey').value || '').trim();
      var prev = String(state.settings.zenKey || '').trim();
      state.settings.zenKey = val;
      if (!val || zenKeyFp(val) !== zenKeyFp(prev)) state.settings.zenKeyCheck = null;
      saveState();
      renderEngine();
      updateComposer();
      if (val) {
        toast('Zen key saved - verifying\u2026');
        runZenVerify();
      } else {
        toast('Zen key removed - zero-cost Zen models still use the public bearer');
      }
    });
    var zenShowBtn = $('toggleZenKey');
    if (zenShowBtn) zenShowBtn.addEventListener('click', function () {
      var zinp = $('setZenKey');
      if (!zinp) return;
      var show = zinp.type === 'password';
      zinp.type = show ? 'text' : 'password';
      zenShowBtn.textContent = show ? 'Hide' : 'Show';
    });
    var zenVerifyBtn = $('verifyZenKey');
    if (zenVerifyBtn) zenVerifyBtn.addEventListener('click', function () { runZenVerify(); });
    $('clearZenKey').addEventListener('click', function () {
      state.settings.zenKey = '';
      state.settings.zenKeyCheck = null;
      saveState();
      renderEngine();
      updateComposer();
      toast('Zen key removed - zero-cost Zen models still use the public bearer');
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
    // ---- v2.9 cards: catalog, Ollama, fallback, health, usage, PIN
    var catBtn = $('refreshCatalogBtn');
    if (catBtn) catBtn.addEventListener('click', function () {
      var btn = catBtn;
      btn.disabled = true; btn.textContent = 'Refreshing\u2026';
      var st = $('catalogStatus');
      refreshCatalog().then(function (r) {
        renderEngine();
        toast('Catalog refreshed: ' + r.count + ' models, ' + r.added + ' new chat ids');
      }).catch(function (e) {
        btn.disabled = false; btn.textContent = 'Refresh catalog now';
        if (st) st.textContent = 'Refresh failed: ' + shortErr(e);
        toast('Catalog refresh failed: ' + shortErr(e));
      });
    });
    var saveOllama = $('saveOllamaBtn');
    if (saveOllama) saveOllama.addEventListener('click', function () {
      var raw = String($('setOllamaBase').value || '').trim();
      if (raw && !/^https?:\/\//i.test(raw)) raw = 'http://' + raw;
      state.settings.ollamaBase = raw.replace(/\/+$/, '');
      saveState();
      var ost = $('ollamaStatus');
      if (!state.settings.ollamaBase) { if (ost) ost.textContent = 'Enter an Ollama URL first.'; return; }
      if (ost) ost.textContent = 'Contacting ' + state.settings.ollamaBase + ' \u2026';
      refreshOllama().then(function (names) {
        renderEngine();
        toast(names.length ? ('Ollama: ' + names.length + ' local models added to the picker') : 'Ollama is reachable but has no models pulled');
      }).catch(function (e) {
        var st2 = $('ollamaStatus');
        if (st2) st2.textContent = 'Ollama not reachable: ' + shortErr(e);
        toast('Ollama failed: ' + shortErr(e));
      });
    });
    var clearOllama = $('clearOllamaBtn');
    if (clearOllama) clearOllama.addEventListener('click', function () {
      state.settings.ollamaBase = '';
      state.settings.ollamaModels = [];
      Object.keys(MODELS).forEach(function (id) { if (MODELS[id] && MODELS[id].kind === 'ollama') delete MODELS[id]; });
      saveState();
      renderEngine();
      toast('Local Ollama removed');
    });
    var fbChk = $('fallbackEnabled');
    if (fbChk) fbChk.addEventListener('change', function () {
      state.settings.fallbackEnabled = !!fbChk.checked;
      saveState();
      toast(fbChk.checked ? 'Fallback on - switches are announced in the bubble' : 'Fallback off - raw errors only');
    });
    var saveFb = $('saveFallbackBtn');
    if (saveFb) saveFb.addEventListener('click', function () {
      var parts = String($('setFallbackChain').value || '').split(/[,\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      state.settings.fallbackChain = parts;
      saveState();
      renderEngine();
      toast(parts.length ? ('Fallback chain saved (' + parts.length + ' entries)') : 'Fallback chain cleared - default chain applies');
    });
    var tp = $('testPickedBtn');
    if (tp) tp.addEventListener('click', function () { runHealthScope('picked').then(function () { renderEngine(); }); });
    var tc = $('testChainBtn');
    if (tc) tc.addEventListener('click', function () { runHealthScope('chain').then(function () { renderEngine(); }); });
    var ta = $('testAllBtn');
    if (ta) ta.addEventListener('click', function () { runHealthScope('configured').then(function () { renderEngine(); }); });
    var cu = $('clearUsageBtn');
    if (cu) cu.addEventListener('click', function () {
      state.usage = [];
      saveState();
      renderEngine();
      toast('Usage cleared');
    });
    var sp = $('savePinBtn');
    if (sp) sp.addEventListener('click', function () {
      var inp = $('setPin');
      var val = String((inp && inp.value) || '').trim();
      try {
        setPinLock(val);
        renderEngine();
        toast('PIN lock saved');
      } catch (e) {
        var ps = $('pinStatus');
        if (ps) ps.textContent = shortErr(e);
      }
    });
    var cp = $('clearPinBtn');
    if (cp) cp.addEventListener('click', function () {
      clearPinLock();
      renderEngine();
      toast('PIN lock removed');
    });
    if (bridgeConfigured()) {
      refreshBridgeStatus();
      bridgePollTimer = setInterval(refreshBridgeStatus, 6000);
    }
    // v2.10: put back the unsaved drafts and scroll position captured before the re-render.
    try {
      Object.keys(drafts).forEach(function (fid) {
        var elx = document.getElementById(fid);
        if (elx && (elx.tagName === 'INPUT' || elx.tagName === 'TEXTAREA')) elx.value = drafts[fid];
      });
      var nextView = document.getElementById('view-engine');
      if (nextView && prevScroll) nextView.scrollTop = prevScroll;
    } catch (e) {}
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

  function baseModel() { return MODELS[state.model] || MODELS[DEFAULT_MODEL]; }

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
      await runWithFallback(chat, assistant, { wantImage: wantImage, wantVideo: wantVideo });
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
    dom.viewMedia = document.getElementById('view-media');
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
    var lockBtn = document.getElementById('lockUnlockBtn');
    if (lockBtn) lockBtn.addEventListener('click', unlockWithPin);
    var lockPin = document.getElementById('lockPin');
    if (lockPin) lockPin.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); unlockWithPin(); }
    });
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
    // Catalog cache first: saved state may point at a catalog-only chat model that only exists
    // in MODELS after the cached Zen catalog is merged.
    loadCatalogCache();
    state = loadState();
    if (Object.keys(ZEN_CATALOG).length && !state.settings.catalogAt) state.settings.catalogAt = Date.now();
    applyTheme();
    wireUi();
    renderNet();
    showView('chats');
    renderChatList();
    if (state.settings.pinHash) showLockScreen();
    bootBackgroundSync();
  }

  // v2.9: pull the live Zen catalog in the background after first paint; the cached snapshot was
  // already applied in loadCatalogCache(), so the picker and Media screen work before this returns.
  async function bootBackgroundSync() {
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      var r = await refreshCatalog();
      if (r && r.added) { try { renderModelChip(); } catch (e) {} }
    } catch (e) {}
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
      callOpenAi: callOpenAi, callXai: callXai, callGemini: callGemini, postOpenAiCompatible: postOpenAiCompatible, toGeminiRequest: toGeminiRequest, geminiChunkText: geminiChunkText, consumeGeminiStream: consumeGeminiStream,
      streamReply: streamReply, modelLabel: modelLabel, modelSub: modelSub, providersWithModels: providersWithModels, modelsForProvider: modelsForProvider, providerRank: providerRank, providerLabel: providerLabel,
      // v2.8 exact-model routing constants
      OPENAI_ENDPOINT: OPENAI_ENDPOINT, XAI_ENDPOINT: XAI_ENDPOINT, GEMINI_ENDPOINT_BASE: GEMINI_ENDPOINT_BASE, ANTHROPIC_ENDPOINT: ANTHROPIC_ENDPOINT, DEEPSEEK_ENDPOINT: DEEPSEEK_ENDPOINT, FREE_ENDPOINT: FREE_ENDPOINT,
      DEFAULT_MODEL: DEFAULT_MODEL, MODEL_ALIASES: MODEL_ALIASES, PROVIDER_LABELS: PROVIDER_LABELS, PROVIDER_ORDER: PROVIDER_ORDER, FREE_CHAR_LIMIT: FREE_CHAR_LIMIT, LLM7_CHAR_LIMIT: LLM7_CHAR_LIMIT,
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
      tuneMediaForSound: tuneMediaForSound, messageAttachmentEl: messageAttachmentEl,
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
      // v2.9: live catalog, Zen gateway, Ollama, fallback, media generation, usage, vault, PIN
      ZEN_MODELS_ENDPOINT: ZEN_MODELS_ENDPOINT, ZEN_BASE: ZEN_BASE, CATALOG_KEY: CATALOG_KEY, CONTACT_EMAIL: CONTACT_EMAIL, SECRET_KEYS: SECRET_KEYS,
      DEFAULT_FALLBACK_CHAIN: DEFAULT_FALLBACK_CHAIN, USAGE_MAX: USAGE_MAX, MEDIA_MAX: MEDIA_MAX, POLLINATIONS_IMAGE: POLLINATIONS_IMAGE,
      catalogKindOf: catalogKindOf, catalogApiOf: catalogApiOf, catalogProvider: catalogProvider, catalogIsFree: catalogIsFree, catalogPriceText: catalogPriceText,
      catalogMediaEntry: catalogMediaEntry, applyCatalog: applyCatalog, loadCatalogCache: loadCatalogCache, saveCatalogCache: saveCatalogCache,
      refreshCatalog: refreshCatalog, catalogSummary: catalogSummary, mediaModels: mediaModels, mediaEntry: mediaEntry,
      toResponsesInput: toResponsesInput, responsesTextOf: responsesTextOf, responsesDeltaOf: responsesDeltaOf, consumeResponsesStream: consumeResponsesStream,
      callZenGateway: callZenGateway, ollamaBaseFrom: ollamaBaseFrom, refreshOllama: refreshOllama, consumeOllamaStream: consumeOllamaStream, callOllama: callOllama,
      logUsage: logUsage, usageStats: usageStats, isFallbackEligible: isFallbackEligible, fallbackCandidates: fallbackCandidates, runWithFallback: runWithFallback,
      vaultAvailable: vaultAvailable, vaultLoadSecrets: vaultLoadSecrets, vaultSealState: vaultSealState, httpPathLabel: httpPathLabel,
      nativeBinAvailable: nativeBinAvailable, apiFetchBinary: apiFetchBinary, readBinError: readBinError, extractImageFromResponse: extractImageFromResponse,
      generateImageMedia: generateImageMedia, generateSpeechMedia: generateSpeechMedia, transcribeAudioMedia: transcribeAudioMedia,
      buildMultipart: buildMultipart, pcmToWav: pcmToWav, videoB64Of: videoB64Of, videoUrlOf: videoUrlOf, videoJobId: videoJobId,
      videoStatusOf: videoStatusOf, videoSubmitSpec: videoSubmitSpec, videoPollUrls: videoPollUrls, generateVideoMedia: generateVideoMedia,
      probeModel: probeModel, healthScopeIds: healthScopeIds, usageHtml: usageHtml, modelMatchesFilter: modelMatchesFilter,
      pinHashOf: pinHashOf, setPinLock: setPinLock, clearPinLock: clearPinLock, checkPin: checkPin,
      // v2.10: Zen key verify, friendly Zen errors, bundled surface map, picker key hints
      ZEN_CONSOLE_URL: ZEN_CONSOLE_URL, ZEN_PROBE_MODEL: ZEN_PROBE_MODEL, ZEN_ROUTE_GROUPS: ZEN_ROUTE_GROUPS, BUNDLED_META: BUNDLED_META,
      metaFor: metaFor, zenErrMessage: zenErrMessage, waitLabel: waitLabel, readErrorBody: readErrorBody, shortErr: shortErr,
      zenKeyFp: zenKeyFp, zenCheckFor: zenCheckFor, zenVerifySummary: zenVerifySummary, zenCheckToast: zenCheckToast,
      verifyZenKey: verifyZenKey, runZenVerify: runZenVerify, modelKeyHint: modelKeyHint, renderEngine: renderEngine,
      getCatalog: function () { return { raw: ZEN_CATALOG, meta: CATALOG_META, media: CATALOG_MEDIA, added: CATALOG_CHAT_ADDED }; },
      resetCatalogTest: function () { applyCatalog([]); },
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
