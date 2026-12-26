// ==UserScript==
// @name         H&H Full Frame – 5 Style Maker for ChatGPT
// @namespace    harbourandhorizonsgb
// @version      4.1
// @description  The Full Frame Studio's twin of the Art Studio's 5 Style Maker: a panel on ChatGPT where you type the place and choose your photo; it makes the five full-frame styles (Impressionist, Watercolour, Line Art, Oil Painting, Sumi-e Ink Wash) one after another and saves each to Downloads as a JPEG for the H&H Full Frame Studio. Then it asks for the Interesting fact and saves the reply as <Location>_facts.txt. 3.0: the Studio's ChatGPT queue – Cubism and Japanese Woodblock for every live place still missing them, place after place.
// @match        https://chatgpt.com/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      *
// @updateURL    https://raw.githubusercontent.com/harbourandhorizonsgb/hh-art-studio-updates/main/HH_Full_Frame_four_styles.user.js
// @downloadURL  https://raw.githubusercontent.com/harbourandhorizonsgb/hh-art-studio-updates/main/HH_Full_Frame_four_styles.user.js
// ==/UserScript==
/* Made from the Art Studio's own script (hh-chatgpt 1.3, James, 23 Nov 2026: "work like the art studio … where the image is
   uploaded with place and county"). Its own panel (#hhff-panel, bottom right like the Art Studio's; 2.1, James: no county field, panel on the right; 2.2: no Get place from the app, no artist names or seal stamp in the prompts – ChatGPT refused Sumi over "similarity to third-party content"). Until 2.9 there were no facts.
   2.9 (James, 13 Dec 2026: "it needs to find the fact as well"): after the styles (or on its own), "Interesting fact" sends
   the Studio's own facts prompt (1. Create's Copy ChatGPT prompt: 10 headlines of 8 words or fewer • YEAR | link,
   Story lines, PICK and RUNNER-UP, before 2026, never invented) and saves ChatGPT's reply to Downloads as
   <Location>_facts.txt – the Studio reads it while it is collecting and puts the facts in the Interesting fact dropdown
   (PICK chosen, still waiting for James's ✓).
   3.0 (James, 13 Dec 2026: "do all live listings automatically and sort the etsy drafts out myself"): THE QUEUE. The Studio's
   Add Cubism & Japanese Woodblock card → "Make the missing artwork in ChatGPT" opens chatgpt.com/#hhq=<port>.<key>; the
   script keeps that address and key (runs at document-start so the link is read before ChatGPT tidies the address), asks
   the Studio for the next place (GET /api/ffq/next – name, missing styles), takes its original photograph from the
   Studio, makes only those styles in a NEW chat and sends each JPEG straight back (POST /api/ffq/art – Downloads only if
   the Studio cannot be reached), then opens a new chat for the next place, until none are left (POST finished). A place
   ChatGPT will not do is passed over (POST skip); two places running with nothing made = ChatGPT's picture limit, so it
   stops and says so. Stop pauses the queue. */

(function () {
  'use strict';
  // 2.6 (James, 29 Nov 2026): the panel shows the version, so it is plain which copy ChatGPT is running.
  const HHFF_VERSION = (typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) || '4.1';

  // ---------------------------------------------------------------------------
  // STYLE PROMPTS – edit these freely. "key" is used in the filename.
  // ---------------------------------------------------------------------------
  function common(place) {
    const where = place ? place + ', England' : 'the place';
    return [
      'Using the photograph of ' + where + ' I uploaded at the start of this chat, create ONE new image.',
      'Format: portrait, in ISO A-series proportions (1 : 1.414, like A4) – if you can only make 1024x1536, use that and keep the important detail away from the very top and bottom edges, as it will be trimmed slightly to ISO A-size.',
      'Intelligently recompose the landscape photo into portrait – no stretching, squashing or matting – while keeping the location instantly recognisable: same architecture, landmarks, perspective, lighting, proportions and character.',
      'FULL FRAME: the artwork must fill the whole canvas edge to edge – NO border, margin, white space, frame, text, title, caption, signature, watermark or logo anywhere on the image.',
      'Do not ask me any questions and do not describe the image – just generate it.'
    ].join(' ');
  }

  // "key" goes in the file name – the Full Frame Studio reads the style from it (keep these words)
  // The seven styles (James, 21 Dec 2026: "full frame can make the original 5 plus Japanese woodblock and cubism" → "So 7
  // styles"), in the Studio's collecting order. Line Drawing and the Full Frame Sumi Ink Wash are no longer made: the line
  // style is the original Line Art, the ink style the original Sumi-e Ink Wash (with James's authentic sumi-e wording).
  const STYLES = [
    {
      key: 'Impressionist',
      plain: 'Style: an impressionist-style painting with visible brushstrokes and soft light.',
      name: 'Impressionist',
      prompt: 'Style: an original Impressionist-style painting – short broken brushstrokes, dabs of pure colour side by side, shimmering light on the water and sky, soft edges, the feel of painting outdoors in natural light. It must still clearly be this place.'
    },
    {
      key: 'Watercolour',
      plain: 'Style: a soft watercolour painting on textured paper.',
      name: 'Watercolour',
      prompt: 'Style: a loose, transparent watercolour on textured paper – soft wet-in-wet washes, colours bleeding gently into each other, light paper glowing through the paint, a faint pencil underdrawing. NOT thick paint. The painting runs right to the edges of the picture (no white margin round it).'
    },
    {
      key: 'Line_Art',
      plain: 'Style: a simple black pen line drawing on white paper.',
      name: 'Line Art',
      prompt: 'Style: a clean black ink line drawing on white paper – lines only, NO colour, NO shading, NO grey fills – with the drawing itself spreading right to the edges of the picture (no empty band or margin round it). Elegant varied line weight, accurate detail on buildings and landmarks.'
    },
    {
      key: 'Oil_Painting',
      plain: 'Style: a traditional oil painting with visible brush texture.',
      name: 'Oil Painting',
      prompt: 'Style: a rich traditional oil painting on canvas – thick impasto paint and palette-knife texture you can see, deep saturated colour, strong light and shadow, warm and classic.'
    },
    {
      key: 'Sumi_e_Ink_Wash',
      plain: 'Style: a Japanese sumi-e ink painting in black and grey brush ink on off-white paper – simple brushstrokes, lots of bare paper, only a few tiny muted colour touches, not a watercolour – filling the whole picture.',
      name: 'Sumi-e Ink Wash',
      // James's wording, 29 Nov 2026 (2.7: the authentic sumi-e version – ink first, bare paper, NOT watercolour)
      prompt: 'Style: Authentic Japanese sumi-e ink painting, with only small touches of muted colour. – Painted with a brush in black sumi ink diluted to many shades of grey, on warm off-white rice paper. Ink must make up at least 90% of the picture. – Suggest, don\'t describe: simplify the buildings and landmarks into a few confident brushstrokes and soft ink washes. No fine pen outlines, no brick-by-brick or window-by-window detail, no people. – Leave large areas of bare paper – at least a third of the picture, especially the sky and water. Mist and empty space are part of the painting. – Vary the ink: dark, decisive strokes for the nearest shapes, pale soft washes fading into mist in the distance, some dry-brush texture and ink softly bleeding into the paper. – Colour: only a few small, pale accents of muted slate blue, sage green, soft ochre or pale terracotta. Never colour a whole building, the sky or the water. If in doubt, leave colour out. – It must NOT look like a watercolour painting: no full-colour washes, no blue painted sky, no sandstone- or yellow-coloured buildings, no realistic shading, no pen-and-wash illustration. – Keep the view recognisable from my photo (same landmarks and layout), but interpret it freely in the sumi-e way. – Fill the whole picture edge to edge: no border, margin, frame, text, title, signature, seal or watermark.'
    }
  ];
  // Cubism and Japanese Woodblock: off for the moment (James, 21 Dec 2026: "For the moment remove Japanese woodblock and
  // cubism"). Kept here, but not on the panel, so they come back by moving them into STYLES; the Studio's queue (only
  // shown when they are switched on) still finds them.
  const EXTRA_STYLES = [
    {
      key: 'Cubism',
      plain: 'Style: a cubist-style painting made of simple geometric shapes and bold colour.',
      name: 'Cubism',
      prompt: 'Style: an original Cubist-style painting – the scene broken into bold geometric planes and facets, seen from several angles at once, strong outlines, a rich but limited palette. It must still clearly be this place.'
    },
    {
      key: 'Japanese_Woodblock',
      plain: 'Style: a flat-colour woodblock-print style artwork with clean outlines.',
      name: 'Japanese Woodblock',
      prompt: 'Style: an original Japanese woodblock-print style artwork – flat areas of colour, crisp black key lines, subtle colour gradients in the sky and water, visible paper texture. No Japanese writing or seals.'
    }
  ];
  const ALL_STYLES = STYLES.concat(EXTRA_STYLES);

  const PER_IMAGE_TIMEOUT_MS = 6 * 60 * 1000; // 6 minutes per style
  const JPEG_QUALITY = 0.95;

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // 3.0: the queue link from the Studio (#hhq=<port>.<key>) – read straight away, before ChatGPT changes the address
  (function readQueueLink() {
    const m = /[#&]hhq=(\d{2,5})\.([0-9a-f]{32})/.exec(location.hash || '');
    if (!m) return;
    try {
      localStorage.setItem('hhff_q_port', m[1]); localStorage.setItem('hhff_q_key', m[2]);
      localStorage.setItem('hhff_queue', '1'); localStorage.setItem('hhff_q_made', '0');
      localStorage.setItem('hhff_q_failed', '0'); localStorage.setItem('hhff_q_fails', '0');
      history.replaceState(null, '', location.pathname + location.search);
    } catch (e) { /* the panel says so */ }
  })();
  let stopRequested = false;
  let running = false;

  function store(key, val) {
    try {
      if (val === undefined) return localStorage.getItem('hhff_' + key);
      localStorage.setItem('hhff_' + key, val);
    } catch (e) { return null; }
  }

  function composer() {
    return document.querySelector('#prompt-textarea') ||
      document.querySelector('div[contenteditable="true"][role="textbox"]') ||
      document.querySelector('form textarea');
  }

  function sendButton() {
    return document.querySelector('button[data-testid="send-button"]') ||
      document.querySelector('#composer-submit-button') ||
      document.querySelector('button[aria-label="Send prompt"]') ||
      document.querySelector('form button[type="submit"]') ||
      [...document.querySelectorAll('button')].find((b) =>
        !b.closest('#hhff-panel') && !b.closest('#hh-panel') && /^send/i.test(b.getAttribute('aria-label') || ''));
  }

  function composerText() {
    const el = composer();
    if (!el) return '';
    return (el.tagName === 'TEXTAREA' ? el.value : el.textContent || '').trim();
  }

  // Attach a photo chosen in the panel to ChatGPT's message box.
  async function attachPhoto(file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    // 1) ChatGPT's own (hidden) file input
    const inputs = [...document.querySelectorAll('input[type="file"]')]
      .filter((i) => !i.closest('#hhff-panel') && !i.closest('#hh-panel') && (!i.accept || /image|\*/.test(i.accept)));
    if (inputs.length) {
      const inp = inputs[0];
      inp.files = dt.files;
      inp.dispatchEvent(new Event('change', { bubbles: true }));
      return 'upload';
    }
    // 2) Paste it into the message box
    const el = composer();
    if (!el) throw new Error('Could not find the ChatGPT message box – are you logged in?');
    el.focus();
    el.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
    await sleep(500);
    // 3) Drop it onto the message box
    const drop = (type) => el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }));
    drop('dragenter'); drop('dragover'); drop('drop');
    return 'paste';
  }

  function isBusy() {
    return !!document.querySelector('button[data-testid="stop-button"], button[aria-label="Stop streaming"], button[aria-label="Stop generating"]');
  }

  function generatedImages() {
    return [...document.querySelectorAll('main img')].filter((img) => {
      if (img.closest('#hhff-panel') || img.closest('#hh-panel')) return false;
      if (img.closest('[data-message-author-role="user"]')) return false; // your uploaded photo
      const alt = (img.alt || '').toLowerCase();
      const src = img.src || '';
      return alt.includes('generated image') ||
        /estuary|oaiusercontent|files\.openai/.test(src);
    });
  }

  async function typePrompt(text) {
    const el = composer();
    if (!el) throw new Error('Could not find the ChatGPT message box.');
    el.focus();
    if (el.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(el, text);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      document.execCommand('selectAll', false, null);
      document.execCommand('insertText', false, text);
    }
    await sleep(600);
  }

  async function clickSend() {
    for (let i = 0; i < 30; i++) {
      const btn = sendButton();
      if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') { btn.click(); return; }
      await sleep(500); // e.g. photo still uploading
    }
    // Fallback: press Enter in the message box
    const el = composer();
    if (!el) throw new Error('Could not find the ChatGPT message box – are you logged in?');
    el.focus();
    const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    el.dispatchEvent(new KeyboardEvent('keydown', opts));
    el.dispatchEvent(new KeyboardEvent('keyup', opts));
    await sleep(2000);
    if (isBusy() || composerText() === '') return;
    throw new Error('Could not send the message (no Send button found and Enter did nothing).');
  }

  // ChatGPT's replies (to spot a refusal such as "…may violate our guardrails…").
  function assistantReplies() {
    return [...document.querySelectorAll('[data-message-author-role="assistant"]')].filter((el) => !el.closest('#hhff-panel') && !el.closest('#hh-panel'));
  }
  const REFUSAL = /(we['’]re so sorry|i['’]m sorry|violate|guardrail|content polic|can['’]t (help|create|generate|make)|unable to (create|generate|make)|not able to (create|generate|make))/i;

  // 2.9: the facts prompt – word for word the Studio's (studio.html gptPrompt), without the county (no county field here).
  function factsPrompt(place) {
    return 'Find 10 "I never knew that!" facts about ' + place + ', England, for the footer of an art poster.\n\n' +
      'Look across these kinds of fact (one per kind where you can): Then and now, Near miss, Numbers, Name origin, Worldwide club, On screen & in books, Visitors, Nature, Wartime, Odd laws & customs, Engineering secret, Myth busted.\n\n' +
      'Work in two steps for each fact:\n1. Find the full story from a reliable source (Wikipedia, Historic England, local history societies, museums, trusts).\n' +
      '2. Write it yourself as a punchy newspaper-style headline – these are historical facts, not news, so do not look for real headlines.\n\n' +
      'Each headline must:\n- be 8 words or fewer, one whole sentence that makes sense on its own to a stranger (say who or what it is about);\n' +
      '- be punchy and active, with a strong verb, leading with the surprising part;\n- be true to the fact – no exaggeration, no puns or riddles that hide what happened;\n' +
      '- be about an event from before the year 2026, about ' + place + ' itself;\n- avoid the obvious (when it was built or opened, who designed it, "first / oldest / largest").\n\n' +
      'Reply in exactly this layout, plain text, with no tables or extra commentary:\n\nCategory: Headline • YEAR | https://source-link\nStory: one sentence explaining the fact\n\n(blank line between facts)\n\n' +
      'After the 10 facts, add:\nPICK: the headline you think is best for the poster\nRUNNER-UP: the second best\n\n' +
      'Example:\nNear miss: Telford plots iron replacement for Pulteney Bridge • 1802 | https://en.wikipedia.org/wiki/Pulteney_Bridge\n' +
      'Story: In about 1802 Thomas Telford proposed replacing the damaged bridge with a single cast-iron span.\n\n' +
      'If you cannot find a genuine, verifiable fact for a kind, skip it – never invent one. British English. Do not make an image.';
  }

  // 2.9: wait for ChatGPT's text reply to finish (it stops changing and the Stop button has gone).
  async function waitForReplyText(beforeReplies) {
    const start = Date.now();
    let last = '', stableSince = 0;
    await sleep(3000);
    while (Date.now() - start < 6 * 60 * 1000) {
      if (stopRequested) throw new Error('Stopped by you.');
      const replies = assistantReplies();
      const txt = replies.length > beforeReplies ? (replies[replies.length - 1].innerText || '').trim() : '';
      if (txt && !isBusy()) {
        if (txt !== last) { last = txt; stableSince = Date.now(); }
        else if (Date.now() - stableSince > (/RUNNER-UP:/i.test(txt) ? 2500 : 8000)) return txt;
      } else if (txt) { last = txt; stableSince = Date.now(); }
      await sleep(1000);
    }
    if (last) return last;
    throw new Error('ChatGPT did not reply in 6 minutes.');
  }

  async function waitForNewImage(beforeEls, beforeSrcs, beforeReplies) {
    const start = Date.now();
    let lastSrc = '';
    let stableSince = 0;
    let refusedSince = 0;
    // give ChatGPT a moment to start
    await sleep(3000);
    while (Date.now() - start < PER_IMAGE_TIMEOUT_MS) {
      if (stopRequested) throw new Error('Stopped by you.');
      const fresh = generatedImages().filter((img) =>
        !beforeEls.has(img) && !beforeSrcs.has(img.src) && img.complete && img.naturalWidth >= 512);
      const latest = fresh[fresh.length - 1];
      if (latest && !isBusy()) {
        if (latest.src !== lastSrc) { lastSrc = latest.src; stableSince = Date.now(); }
        else if (Date.now() - stableSince > 4000) return latest; // finished & stable
      } else if (!latest && !isBusy()) {
        const replies = assistantReplies();
        const txt = replies.length > beforeReplies ? (replies[replies.length - 1].innerText || '') : '';
        if (txt && REFUSAL.test(txt)) {
          if (!refusedSince) refusedSince = Date.now();
          else if (Date.now() - refusedSince > 4000) {
            const e = new Error('ChatGPT refused: "' + txt.trim().slice(0, 120) + '"');
            e.refused = true;
            throw e;
          }
        } else refusedSince = 0;
      }
      await sleep(1500);
    }
    throw new Error('Timed out waiting for the image (ChatGPT may have hit a limit or refused).');
  }

  function gmFetchBlob(url) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') return reject(new Error('no GM_xmlhttpRequest'));
      GM_xmlhttpRequest({
        method: 'GET', url, responseType: 'blob', anonymous: false,
        onload: (r) => (r.status >= 200 && r.status < 300 ? resolve(r.response) : reject(new Error('HTTP ' + r.status))),
        onerror: () => reject(new Error('Network error'))
      });
    });
  }

  async function getImageBlob(img) {
    try {
      const r = await fetch(img.src, { credentials: 'include' });
      if (r.ok) return await r.blob();
    } catch (e) { /* fall through */ }
    return await gmFetchBlob(img.src);
  }

  async function toJpeg(blob) {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(bmp, 0, 0);
    return await new Promise((res) => c.toBlob(res, 'image/jpeg', JPEG_QUALITY));
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function cleanLocation(s) {
    return s.trim()
      .replace(/[^A-Za-z0-9 ]+/g, ' ')
      .split(/\s+/).filter(Boolean)
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join('');
  }

  // ---------------------------------------------------------------------------
  // 3.0 The Studio's queue
  // ---------------------------------------------------------------------------
  function studio(method, path, body, binary) {
    return new Promise((resolve, reject) => {
      const port = store('q_port'), key = store('q_key');
      if (!port || !key) { reject(new Error('no link from the Studio – press "Make the missing artwork in ChatGPT" there')); return; }
      GM_xmlhttpRequest({
        method, url: 'http://127.0.0.1:' + port + '/api/ffq/' + path, data: body || null,
        headers: Object.assign({ 'X-HH-Queue': key }, body ? { 'Content-Type': 'image/jpeg' } : {}),
        responseType: binary ? 'blob' : 'text', timeout: 120000,
        onload: (r) => {
          if (r.status === 403) { reject(new Error('the Studio did not know this link – it was restarted; press "Make the missing artwork in ChatGPT" there again')); return; }
          if (r.status < 200 || r.status >= 300) {
            let m = 'the Studio said ' + r.status;
            try { m = JSON.parse(r.responseText).error || m; } catch (e) { /* not JSON */ }
            reject(new Error(m)); return;
          }
          if (binary) { resolve(r.response); return; }
          try { resolve(JSON.parse(r.responseText || '{}')); } catch (e) { resolve({}); }
        },
        onerror: () => reject(new Error('the Full Frame Studio is not answering – is it open?')),
        ontimeout: () => reject(new Error('the Full Frame Studio took too long to answer'))
      });
    });
  }
  const qNum = (k) => parseInt(store(k) || '0', 10) || 0;
  function queueOff(msg) { store('queue', '0'); if (msg) log(msg); }

  async function queueStep() {
    if (running || store('queue') !== '1') return;
    if (!composer()) return; // the page is not ready yet – pageCheck tries again
    running = true; setRunning(true);
    let place;
    try {
      place = await studio('GET', 'next');
    } catch (e) { running = false; setRunning(false); queueOff('✗ Queue: ' + e.message); return; }
    if (place.done) {
      running = false; setRunning(false);
      const made = qNum('q_made'), failed = qNum('q_failed');
      queueOff(`✓ Queue finished – artwork made for ${made} place${made === 1 ? '' : 's'}${failed ? ', ' + failed + ' passed over' : ''}. Back in the Studio, press Make the drafts.`);
      studio('POST', 'finished?made=' + made + '&failed=' + failed).catch(() => {});
      return;
    }
    log(`Queue: ${place.name} (${place.left} place${place.left === 1 ? '' : 's'} to do) – getting the photograph…`);
    let photo;
    try {
      const blob = await studio('GET', 'photo?folder=' + encodeURIComponent(place.folder), null, true);
      photo = new File([blob], cleanLocation(place.name) + '_photograph.jpg', { type: blob.type || 'image/jpeg' });
    } catch (e) {
      running = false; setRunning(false);
      studio('POST', 'skip?folder=' + encodeURIComponent(place.folder) + '&why=' + encodeURIComponent('photograph: ' + e.message)).catch(() => {});
      log('✗ ' + place.name + ': ' + e.message); setTimeout(queueStep, 3000); return;
    }
    running = false;
    ui.loc.value = place.name;
    const res = await run({ name: place.name, folder: place.folder, styles: place.styles || [], photo });
    if (stopRequested) { queueOff('Queue paused – press "Make the missing artwork in ChatGPT" in the Studio to carry on.'); return; }
    if (res.ok && res.ok === res.want) {
      store('q_made', String(qNum('q_made') + 1)); store('q_fails', '0');
    } else {
      store('q_failed', String(qNum('q_failed') + 1));
      studio('POST', 'skip?folder=' + encodeURIComponent(place.folder) + '&why=' + encodeURIComponent((res.missing || []).join(' and ') + ' not made by ChatGPT')).catch(() => {});
      if (!res.ok) {
        store('q_fails', String(qNum('q_fails') + 1));
        if (qNum('q_fails') >= 2) {
          queueOff('✗ Queue stopped: ChatGPT made nothing for two places running – it has probably reached its picture limit for now. Try again later with "Make the missing artwork in ChatGPT" in the Studio.');
          studio('POST', 'finished?made=' + qNum('q_made') + '&failed=' + qNum('q_failed')).catch(() => {});
          return;
        }
      }
    }
    log('Queue: next place in a new chat…');
    await sleep(3000);
    if (store('queue') === '1') location.href = 'https://chatgpt.com/';
  }

  // ---------------------------------------------------------------------------
  // Main run (q = a place from the Studio's queue: only its missing styles, no fact, pictures sent to the Studio)
  // ---------------------------------------------------------------------------
  async function run(q) {
    if (q && q.type) q = null; // a click on Make styles
    if (running) return {};
    const loc = cleanLocation(ui.loc.value || '');
    if (!loc) { log('Enter a location name first.'); return {}; }
    const chosen = q ? ALL_STYLES.filter((s) => q.styles.includes(s.name)) : STYLES.filter((s) => ui.checks[s.key].checked);
    const wantFacts = q ? false : ui.facts.checked;
    if (!chosen.length && !wantFacts) { log('Tick at least one style or the Interesting fact.'); return {}; }
    if (q) ui.photo = q.photo;

    if (!q) {
      store('loc', ui.loc.value);
      STYLES.forEach((s) => store('style_' + s.key, ui.checks[s.key].checked ? '1' : '0'));
      store('facts', wantFacts ? '1' : '0');
    }

    if (!composer()) { log('✗ Can\'t find the ChatGPT message box. Make sure you are logged in and on a normal chat page.'); return {}; }
    if (!q && chosen.length && !ui.photo && !confirm('No photo chosen in this panel.\n\nHave you already attached your photo to the chat some other way?')) return {};

    running = true; stopRequested = false; setRunning(true);
    let ok = 0;
    if (ui.photo && chosen.length) {
      try {
        log('Attaching photo…');
        await attachPhoto(ui.photo);
        await sleep(5000); // let it upload
      } catch (e) {
        log('✗ ' + e.message);
        running = false; setRunning(false);
        return { ok: 0, want: chosen.length, missing: chosen.map((c) => c.name) };
      }
    }
    let redo = [];
    // 3.1 (James, 14 Dec 2026: "it did not make a line drawing"): a style that did not come out – refused, timed out,
    // or ChatGPT answered in words only – gets a second go in plainer words once the others are done, instead of
    // only being listed under "Still to make".
    const passes = [chosen];
    for (let pass = 0; pass < passes.length; pass++) {
    const list = passes[pass];
    if (pass === 1) log(`Second go for ${list.map((x) => x.name).join(', ')}…`);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (stopRequested) break;
      // a refusal is tried once more in plainer words, then the next style carries on (James, 23 Nov 2026)
      for (let attempt = pass === 1 ? 2 : 1; attempt <= 2; attempt++) {
        try {
          log(`(${i + 1}/${list.length}) ${s.name}: ${attempt === 1 ? 'sending prompt…' : 'trying again in plainer words…'}`);
          const beforeEls = new Set(generatedImages());
          const beforeSrcs = new Set([...beforeEls].map((im) => im.src));
          const beforeReplies = assistantReplies().length;
          await typePrompt(common(ui.loc.value.trim()) + ' ' + (attempt === 1 ? s.prompt : s.plain));
          await clickSend();
          log(`(${i + 1}/${list.length}) ${s.name}: generating…`);
          const img = await waitForNewImage(beforeEls, beforeSrcs, beforeReplies);
          const raw = await getImageBlob(img);
          const jpg = await toJpeg(raw);
          const name = `${loc}_${s.key}.jpg`;
          let sent = false;
          if (q) {
            try { await studio('POST', 'art?folder=' + encodeURIComponent(q.folder) + '&style=' + encodeURIComponent(s.name), jpg); sent = true; }
            catch (e) { log('! Could not send it to the Studio (' + e.message + ') – saved to Downloads instead.'); }
          }
          if (!sent) downloadBlob(jpg, name);
          ok++;
          log(sent ? `✓ ${s.name} sent to the Full Frame Studio` : `✓ Saved ${name}`);
          await sleep(2500);
          break;
        } catch (e) {
          log(`✗ ${s.name}: ${e.message}`);
          if (stopRequested) break;
          if (e.refused && attempt === 1) { await sleep(2000); continue; }
          redo.push(s.name);
          if (pass === 0 && !e.refused && ok === 0 && i === 0) { log('Stopping – the first style failed, so the rest would too.'); i = list.length; }
          break;
        }
      }
    }
    if (pass === 0 && redo.length && ok > 0 && !stopRequested) {
      passes.push(chosen.filter((x) => redo.includes(x.name)));
      redo = [];
    }
    }
    ui.photo = null; ui.photoName.textContent = 'No photo chosen';
    let factsOk = false;
    if (wantFacts && !stopRequested) {
      try {
        log('Interesting fact: asking ChatGPT for 10 facts…');
        const before = assistantReplies().length;
        await typePrompt(factsPrompt((ui.loc.value || '').split(',')[0].trim() || loc));
        await clickSend();
        log('Interesting fact: ChatGPT is looking them up (this can take a minute or two)…');
        const txt = await waitForReplyText(before);
        const lines = txt.split(/\n/).filter((l) => /•\s*\d{3,4}/.test(l)).length;
        if (!lines) throw new Error('the reply had no facts in the "Headline • YEAR" layout – press Make styles again with only the fact ticked');
        downloadBlob(new Blob([txt.replace(/\n/g, '\r\n') + '\r\n'], { type: 'text/plain' }), `${loc}_facts.txt`);
        factsOk = true;
        log(`✓ Saved ${loc}_facts.txt (${lines} fact${lines === 1 ? '' : 's'}) – the Studio puts them in the Interesting fact dropdown; tick ✓ the one you want.`);
        if (lines < 3) log('Only ' + lines + ' fact' + (lines === 1 ? '' : 's') + ' – the Studio needs at least 3 to pick the file up. Copy ChatGPT\'s reply and use Paste ChatGPT facts on 1. Create, or press Make styles again with only the fact ticked.');
      } catch (e) { log('✗ Interesting fact: ' + e.message); }
    }
    if (q) {
      running = false; setRunning(false);
      log(`${q.name}: ${ok} of ${chosen.length} made${redo.length ? ' – not made: ' + redo.join(', ') : ''}.`);
      return { ok, want: chosen.length, missing: redo };
    }
    if (chosen.length) log(`Done – ${ok} of ${chosen.length} saved to Downloads – the Full Frame Studio collects them${wantFacts ? (factsOk ? ', with the facts' : '') : ''}.`);
    if (redo.length) log(`Still to make: ${redo.join(', ')}. Tick only ${redo.length > 1 ? 'those' : 'that one'} and press Make styles again – a new chat (with the photo chosen again) often helps.`);
    running = false; setRunning(false);
    return { ok, want: chosen.length, missing: redo };
  }

  // ---------------------------------------------------------------------------
  // Panel UI
  // ---------------------------------------------------------------------------
  const ui = { checks: {} };

  function log(msg) {
    const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    ui.log.textContent = `[${t}] ${msg}\n` + ui.log.textContent;
  }

  function setRunning(on) {
    ui.start.disabled = on;
    ui.stop.disabled = !on;
    ui.start.textContent = on ? 'Working…' : 'Make styles';
  }

  function buildPanel() {
    if (document.getElementById('hhff-panel')) return;
    const p = document.createElement('div');
    p.id = 'hhff-panel';
    p.innerHTML = `
      <style>
        #hhff-panel{position:fixed;right:16px;bottom:90px;z-index:99999;width:270px;
          background:#13243a;color:#f3efe6;border-radius:12px;box-shadow:0 8px 28px rgba(0,0,0,.35);
          font:13px/1.4 system-ui,Segoe UI,sans-serif}
        #hhff-panel header{display:flex;justify-content:space-between;align-items:center;
          padding:10px 12px;cursor:pointer;font-weight:600;border-bottom:1px solid rgba(255,255,255,.12)}
        #hhff-panel .hh-body{padding:10px 12px}
        #hhff-panel.hh-min .hh-body{display:none}
        #hhff-panel input[type=text]{width:100%;box-sizing:border-box;padding:6px 8px;border-radius:6px;
          border:1px solid #3c5675;background:#0c1828;color:#fff;margin:4px 0 8px}
        #hhff-panel label.hh-chk{display:flex;gap:8px;align-items:center;margin:3px 0;cursor:pointer}
        #hhff-panel input[type=checkbox]{appearance:auto !important;-webkit-appearance:checkbox !important;
          display:inline-block !important;opacity:1 !important;position:static !important;
          width:15px !important;height:15px !important;margin:0 !important;accent-color:#d9a441;flex:none}
        #hhff-panel .hh-btns{display:flex;gap:6px;margin-top:10px}
        #hhff-panel button{flex:1;padding:7px;border:0;border-radius:6px;font-weight:600;cursor:pointer}
        #hhff-panel .hh-go{background:#d9a441;color:#13243a}
        #hhff-panel .hh-photo-row{margin:0 0 8px}
        #hhff-panel .hh-pick{width:100%;background:#2c4766;color:#fff;padding:7px;border:0;border-radius:6px;font-weight:600;cursor:pointer}
        #hhff-panel .hh-photo-name{font-size:11px;color:#b8c9dc;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        #hhff-panel .hh-stop{background:#5b6b80;color:#fff}
        #hhff-panel .hh-sep{border-top:1px solid rgba(255,255,255,.12);margin:6px 0 4px}
        #hhff-panel button:disabled{opacity:.5;cursor:default}
        #hhff-panel pre{white-space:pre-wrap;max-height:130px;overflow:auto;background:#0c1828;
          border-radius:6px;padding:6px;margin:10px 0 0;font:11px/1.35 Consolas,monospace;color:#cfe0f2}
      </style>
      <header><span>🖼 H&amp;H Full Frame · ${HHFF_VERSION}</span><span class="hh-tog">–</span></header>
      <div class="hh-body">
        <div class="hh-check" style="font-weight:700;margin:-2px 0 6px">Checking the ChatGPT page…</div>
        <div>Location name</div>
        <input type="text" class="hh-loc" placeholder="e.g. Polperro Harbour">
        <div class="hh-photo-row">
          <button class="hh-pick" type="button">📷 Choose photo</button>
          <input type="file" class="hh-file" accept="image/*" style="display:none">
          <div class="hh-photo-name">No photo chosen</div>
        </div>
        <div class="hh-styles"></div>
        <div class="hh-btns">
          <button class="hh-go">Make styles</button>
          <button class="hh-stop" disabled>Stop</button>
        </div>
        <pre class="hh-log">1. Start a new chat
2. Type the location
3. Choose photo, then press Make styles</pre>
      </div>`;
    document.body.appendChild(p);

    ui.loc = p.querySelector('.hh-loc');
    ui.loc.value = store('loc') || '';
    const box = p.querySelector('.hh-styles');
    STYLES.forEach((s) => {
      const l = document.createElement('label');
      l.className = 'hh-chk';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = store('style_' + s.key) !== '0';
      l.appendChild(cb);
      l.appendChild(document.createTextNode(s.name));
      box.appendChild(l);
      ui.checks[s.key] = cb;
    });
    { // 2.9: the Interesting fact
      const sep = document.createElement('div'); sep.className = 'hh-sep'; box.appendChild(sep);
      const l = document.createElement('label'); l.className = 'hh-chk';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = store('facts') !== '0';
      l.appendChild(cb); l.appendChild(document.createTextNode('Interesting fact (10 facts + pick)'));
      box.appendChild(l); ui.facts = cb;
    }
    ui.start = p.querySelector('.hh-go');
    ui.stop = p.querySelector('.hh-stop');
    ui.log = p.querySelector('.hh-log');
    ui.photo = null;
    ui.photoName = p.querySelector('.hh-photo-name');
    const fileInput = p.querySelector('.hh-file');
    p.querySelector('.hh-pick').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      ui.photo = fileInput.files[0] || null;
      ui.photoName.textContent = ui.photo ? '✓ ' + ui.photo.name : 'No photo chosen';
      fileInput.value = '';
    });
    ui.start.addEventListener('click', run);
    ui.stop.addEventListener('click', () => { stopRequested = true; if (store('queue') === '1') store('queue', '0'); log('Stopping after current step…'); });

    const header = p.querySelector('header');
    const tog = p.querySelector('.hh-tog');
    if (store('min') === '1') { p.classList.add('hh-min'); tog.textContent = '+'; }
    header.addEventListener('click', () => {
      const min = p.classList.toggle('hh-min');
      tog.textContent = min ? '+' : '–';
      store('min', min ? '1' : '0');
    });
  }

  // 2.8 (James, 1 Dec 2026: "reliable and slick"): the panel checks every few seconds that it can see the parts of
  // ChatGPT it needs – the message box and the photo upload – and says so plainly, instead of failing quietly when
  // ChatGPT changes its page. (The send button only appears once there is text, so it is checked when a style is sent.)
  function pageCheck() {
    const el = document.querySelector('#hhff-panel .hh-check');
    if (!el) return;
    const box = composer();
    const upload = [...document.querySelectorAll('input[type="file"]')].some((i) => !i.closest('#hhff-panel') && !i.closest('#hh-panel'));
    let txt, col;
    if (!box) {
      txt = '✗ Can\'t see ChatGPT\'s message box. Sign in and open a new chat (or press F5). If it stays red, ChatGPT has changed its page – save the pictures yourself and use Choose pictures… in the Full Frame Studio, and tell Claude.';
      col = '#ffb4a8';
    } else if (!upload) {
      txt = '! ChatGPT page found, but not its photo upload – attach your photo to the chat yourself (paperclip), then press Make styles.';
      col = '#ffd27a';
    } else {
      txt = '✓ ChatGPT page found – ready';
      col = '#9be3b4';
    }
    if (el.textContent !== txt) { el.textContent = txt; el.style.color = col; }
    if (ui.start && !running) ui.start.disabled = !box;
    if (box && !running && store('queue') === '1' && !queueStep.waiting) { // 3.0: carry on with the Studio's queue
      queueStep.waiting = true;
      log('Queue from the Full Frame Studio – starting in a few seconds (Stop pauses it)…');
      setTimeout(() => { queueStep.waiting = false; queueStep(); }, 4000);
    }
  }

  // ChatGPT is a single-page app; keep the panel present. (3.0 runs at document-start for the queue link, so wait for the page.)
  function boot() {
    buildPanel();
    pageCheck();
    setInterval(() => { buildPanel(); pageCheck(); }, 3000);
  }
  if (document.body && document.readyState !== 'loading') boot();
  else document.addEventListener('DOMContentLoaded', boot);
})();