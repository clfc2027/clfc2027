// HTML for the training-days Worker. Client scripts avoid backticks and dollar-brace
// sequences so they can sit safely inside these template strings.

var BASE_CSS = `
  :root { --red: #e0301e; --blue: #1f6fd6; --gold: #d4af37; --ink: #111; --paper: #fff; --muted: #666; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; color: var(--ink); background: #f4f4f4; }
  main { max-width: 640px; margin: 0 auto; padding: 24px 16px 48px; }
  h1 { font-size: 1.6rem; margin: 0 0 12px; }
  h2 { font-size: 1.1rem; margin: 24px 0 8px; }
  input, select { font: inherit; padding: 10px 12px; border: 1px solid #bbb; border-radius: 8px; }
  button { font: inherit; padding: 10px 14px; border: 0; border-radius: 8px; background: var(--ink); color: #fff; cursor: pointer; }
  button.alt { background: #ddd; color: var(--ink); }
  button:disabled { opacity: .5; cursor: default; }
  .card { background: var(--paper); border-radius: 12px; padding: 16px; box-shadow: 0 1px 3px rgba(0,0,0,.08); margin-bottom: 12px; }
  .muted { color: var(--muted); font-size: .9rem; }
  .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  table { width: 100%; border-collapse: collapse; background: var(--paper); border-radius: 12px; overflow: hidden; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #eee; font-size: .95rem; }
  tr.click { cursor: pointer; }
  tr.click:hover { background: #f7f7f7; }
  .note { min-height: 1.2em; margin: 8px 0; font-size: .95rem; }
  .ok { color: #137a2b; }
  .warn { color: #a15a00; }
  .bad { color: var(--red); }
  .request-hint { color: var(--muted); text-align: center; margin: 16px 0 0; }
  .request-btn { display: block; box-sizing: border-box; max-width: 640px; margin: 8px auto 0; background: #fff; color: #14213d; border: 2px solid #14213d; border-radius: 8px; padding: 12px; font: inherit; font-weight: 700; text-align: center; text-decoration: none; }
`;

var WHEEL_CSS = `
  .wheel-caption { font-weight: 600; margin: 8px 0; }
  .wheel { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .slot { min-height: 44px; border-radius: 8px; border: 3px solid; padding: 6px; font-size: .85rem; display: flex; align-items: center; justify-content: center; text-align: center; word-break: break-word; }
  .slot.empty { background: #fff; }
  .slot.filled { background: #fff; color: var(--ink); }
  .slot.c0 { border-color: var(--red); }
  .slot.c1 { border-color: #cfcfcf; }
  .slot.c2 { border-color: var(--blue); }
`;

var TIER_CSS = `
  .m { display: flex; justify-content: space-between; padding: 8px 4px; border-bottom: 1px solid #eee; list-style: none; }
  .m .c { color: var(--muted); font-variant-numeric: tabular-nums; }
  .t-red .n { color: var(--red); text-shadow: 0 0 6px rgba(224,48,30,.7); font-weight: 600; }
  .t-blue .n { color: var(--blue); text-shadow: 0 0 6px rgba(31,111,214,.7); font-weight: 600; }
  .t-white .n { color: #111; background: #fff; text-shadow: 0 0 8px rgba(255,255,255,.95), 0 0 2px #999; font-weight: 700; padding: 0 4px; }
  .t-gold .n { color: var(--gold); text-shadow: 0 0 8px rgba(212,175,55,.9); font-weight: 700; }
  ul { padding: 0; margin: 0; }
  .empty { color: var(--muted); padding: 8px 4px; list-style: none; }
`;

export var SCAN_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Training check-in</title>
<style>${BASE_CSS}
  .big { font-size: 1.1rem; }
  .qbtns { display: flex; gap: 10px; margin-top: 12px; }
  .qbtns button { flex: 1; font-size: 1.1rem; padding: 14px; }
  .linkbtn { display: block; width: 100%; margin-top: 12px; background: none; color: var(--blue); padding: 8px; text-decoration: underline; }
  .pinbtn { display: block; width: 100%; margin-top: 16px; padding: 18px; font-size: 1.25rem; font-weight: 800; color: #fff; background: var(--blue); border: 3px solid #fff; border-radius: 14px; cursor: pointer; animation: pinPulse 1.6s ease-in-out infinite; }
  @keyframes pinPulse { 0%,100% { box-shadow: 0 0 8px 2px rgba(31,111,214,.55); transform: scale(1); } 50% { box-shadow: 0 0 26px 10px rgba(31,111,214,.95); transform: scale(1.03); } }
  .pop { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 10; }
  .pop[hidden] { display: none; }
  .pop-box { width: 100%; max-width: 420px; margin: 0; }
  .pop-box h2 { margin-top: 0; }
  .pop input { width: 100%; font-size: 1.05rem; margin-top: 6px; }
  .preview { background: #f4f4f4; border-radius: 8px; padding: 10px; margin: 10px 0; font-size: .95rem; }
  .pop .request-btn { margin: 12px 0 0; width: 100%; cursor: pointer; }
  .pop button.alt { width: 100%; margin-top: 8px; }
  .err { color: var(--red); min-height: 1.2em; margin: 6px 0 0; font-size: .95rem; }
</style></head>
<body><main>
  <h1>Training check-in</h1>

  <div class="card" id="qCard">
    <p class="big" style="margin:0">If you dont have a pin, answer this question<br><br>Did you play last year?</p>
    <div class="qbtns">
      <button type="button" id="yesBtn">Yes</button>
      <button type="button" id="noBtn" class="alt">No</button>
    </div>
  </div>

  <div class="card" id="pinCard" hidden>
    <form id="f">
      <label for="pin" class="muted">Enter your PIN</label>
      <div class="row" style="margin-top:6px">
        <input id="pin" type="password" inputmode="numeric" autocomplete="off" required style="flex:1">
        <button type="submit">Check in</button>
      </div>
    </form>
    <p id="out" class="note big" aria-live="polite"></p>
  </div>

  <button type="button" class="pinbtn" id="havePin">I have my PIN</button>
  <img src="__BASE__/rego.jpg" alt="Training check-in" style="display:block;width:100%;height:auto;margin-top:16px;border-radius:12px">
</main>

<div class="pop" id="popYes" hidden>
  <div class="card pop-box" role="dialog" aria-modal="true" aria-labelledby="yesTitle">
    <h2 id="yesTitle">Request your PIN</h2>
    <label for="yesName" class="muted">Your first and last name</label>
    <input id="yesName" type="text" autocomplete="name" autocapitalize="words" placeholder="e.g. Sam Smith">
    <div class="preview" id="yesPreview"></div>
    <p class="err" id="yesErr" aria-live="polite"></p>
    <button type="button" id="yesSend" class="request-btn" disabled>Send text to request PIN</button>
    <button type="button" class="alt" data-close>Cancel</button>
  </div>
</div>

<div class="pop" id="popNo" hidden>
  <div class="card pop-box" role="dialog" aria-modal="true" aria-labelledby="noTitle">
    <h2 id="noTitle">Request your PIN</h2>
    <label for="fullName" class="muted">Your first and last name</label>
    <input id="fullName" type="text" autocomplete="name" autocapitalize="words" placeholder="e.g. Sam Smith">
    <div class="preview" id="preview"></div>
    <p class="err" id="nameErr" aria-live="polite"></p>
    <button type="button" id="noSend" class="request-btn" disabled>Send text to request PIN</button>
    <button type="button" class="alt" data-close>Cancel</button>
  </div>
</div>

<script>
var QR_TOKEN = '__QR_TOKEN__';
var BASE = '__BASE__';
function $(id) { return document.getElementById(id); }
function showPop(id, on) { $(id).hidden = !on; }
function cleanName(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
function nameOk(s) {
  var n = cleanName(s);
  var parts = n.split(' ');
  return n.length >= 3 && n.length <= 60 && parts.length >= 2 && parts[0].length > 0 && parts[1].length > 0;
}
function noText(n) {
  return "I didn't play last year and I'd like to request a pin. My name is " + (n || '[first and last name]') + '.';
}
function pinText(n) { return '\u26a0\ufe0f\u2796\ufe0f ' + (n || '[first and last name]') + ' is requesting their PIN \u2796\ufe0f\u26a0\ufe0f'; }
function smsHref(text) { return 'sms:+61451612744?body=' + encodeURIComponent(text); }
function logAnswer(answer, name) {
  return fetch(BASE + '/api/pin-request', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ t: QR_TOKEN, answer: answer, name: name || '' })
  }).then(function (r) { return r.json().catch(function () { return {}; }); });
}

function updateYes() {
  var n = cleanName($('yesName').value);
  $('yesPreview').textContent = pinText(nameOk(n) ? n : '');
  $('yesSend').disabled = !nameOk(n);
}
$('yesBtn').addEventListener('click', function () {
  $('yesName').value = '';
  $('yesErr').textContent = '';
  updateYes();
  showPop('popYes', true);
  $('yesName').focus();
});
$('yesName').addEventListener('input', updateYes);
$('yesSend').addEventListener('click', function () {
  var n = cleanName($('yesName').value);
  $('yesErr').textContent = '';
  if (!nameOk(n)) { $('yesErr').textContent = 'Enter your first and last name.'; return; }
  var text = pinText(n);
  var btn = $('yesSend');
  btn.disabled = true;
  logAnswer('yes', n).then(function (d) {
    if (d.status === 'bad_name') {
      $('yesErr').textContent = d.message || 'Enter your first and last name.';
      btn.disabled = false;
      return;
    }
    window.location.href = smsHref(text);
    btn.disabled = false;
  }).catch(function () {
    window.location.href = smsHref(text);
    btn.disabled = false;
  });
});

function updateNo() {
  var n = cleanName($('fullName').value);
  $('preview').textContent = noText(nameOk(n) ? n : '');
  $('noSend').disabled = !nameOk(n);
}
$('noBtn').addEventListener('click', function () {
  $('fullName').value = '';
  $('nameErr').textContent = '';
  updateNo();
  showPop('popNo', true);
  $('fullName').focus();
});
$('fullName').addEventListener('input', updateNo);

$('noSend').addEventListener('click', function () {
  var n = cleanName($('fullName').value);
  $('nameErr').textContent = '';
  if (!nameOk(n)) { $('nameErr').textContent = 'Enter your first and last name.'; return; }
  var text = noText(n);
  var btn = $('noSend');
  btn.disabled = true;
  logAnswer('no', n).then(function (d) {
    if (d.status === 'bad_name') {
      $('nameErr').textContent = d.message || 'Enter your first and last name.';
      btn.disabled = false;
      return;
    }
    window.location.href = smsHref(text);
    btn.disabled = false;
  }).catch(function () {
    window.location.href = smsHref(text);
    btn.disabled = false;
  });
});

document.querySelectorAll('[data-close]').forEach(function (b) {
  b.addEventListener('click', function () { showPop('popYes', false); showPop('popNo', false); });
});

$('havePin').addEventListener('click', function () {
  $('qCard').hidden = true;
  $('havePin').hidden = true;
  $('pinCard').hidden = false;
  $('pin').focus();
});

document.getElementById('f').addEventListener('submit', async function (e) {
  e.preventDefault();
  var pin = document.getElementById('pin').value.trim();
  var out = document.getElementById('out');
  out.className = 'note big';
  out.textContent = 'Checking...';
  try {
    var r = await fetch(BASE + '/api/scan',{ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: pin, t: QR_TOKEN }) });
    var d = await r.json();
    if (d.name) {
      out.innerHTML = '';
      var who = document.createElement('div');
      who.textContent = d.name;
      who.style.fontWeight = '600';
      var msg = document.createElement('div');
      msg.textContent = d.message;
      out.appendChild(who);
      out.appendChild(msg);
    } else {
      out.textContent = d.message || 'Something went wrong.';
    }
    out.className = 'note big ' + ((d.status === 'ok' || d.status === 'duplicate') ? 'ok' : 'warn');
    if (d.status === 'ok' || d.status === 'duplicate') document.getElementById('pin').value = '';
  } catch (err) {
    out.textContent = 'Something went wrong. Try again.';
    out.className = 'note big bad';
  }
});
</script>
</body></html>`;

// Players training Noticeboard (/). The design image is the background. The PIN box, SUBMIT
// button, session label and name list are placed over it using the image's own proportions
// (941 x 1673), so they line up at any phone width. Sizes use container units (cqw).
export var NOTICEBOARD_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Players training Noticeboard</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #0b1a3a; font-family: system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif; }
  .board { position: relative; width: 100%; max-width: 520px; margin: 0 auto; aspect-ratio: 1024 / 1536; background: #0b1a3a url('__BASE__/noticeboard.png') center / 100% 100% no-repeat; container-type: inline-size; overflow: hidden; }
  .abs { position: absolute; }
  .postform { left: 0; top: 0; width: 100%; height: 100%; margin: 0; pointer-events: none; }
  #pin { position: absolute; pointer-events: auto; left: 39.8%; top: 37.1%; width: 26.9%; height: 4.9%; border: 0; border-radius: 0; background: transparent; color: #0b2a6b; font: inherit; font-size: 5cqw; font-weight: 700; padding: 0 3cqw; outline: none; }
  #submit { position: absolute; pointer-events: auto; left: 70.1%; top: 36.5%; width: 26.6%; height: 6.0%; border: 0; border-radius: 0; padding: 0; background: transparent; color: transparent; cursor: pointer; }
  #submit:disabled { cursor: default; }
  #sessionLabel { position: absolute; left: 60%; top: 44.6%; width: 35%; height: 4.8%; display: flex; align-items: center; justify-content: center; color: #fff; font-weight: 700; font-size: 3.3cqw; text-align: center; white-space: nowrap; overflow: hidden; }
  #rows { position: absolute; left: 2.8%; top: 49.7%; width: 94.2%; height: 30%; overflow-y: auto; background: #fff; }
  .r { display: grid; grid-template-columns: 49.8% 50.2%; height: 5.2cqw; }
  .r:nth-child(odd) { background: #ffffff; }
  .r:nth-child(even) { background: #d7e5f7; }
  .c { display: flex; align-items: center; padding: 0 3cqw; color: #0b2a6b; font-size: 4.2cqw; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .c.none { color: #5b6b8c; font-weight: 400; font-style: italic; }
  .msg { max-width: 520px; min-height: 1.3em; margin: 12px auto 0; padding: 0 14px; color: #fff; text-align: center; font-size: 16px; }
  .msg.ok { color: #9ff0b4; }
  .msg.bad { color: #ffb3a8; }
  .hub-link { display: block; max-width: 520px; margin: 16px auto 24px; padding: 12px 14px; text-align: center; border-radius: 8px; background: #fff; color: #0b2a6b; font-weight: 700; font-size: 16px; text-decoration: none; }
</style></head>
<body>
<style>
  .qmenu { position: fixed; top: 10px; right: 10px; z-index: 50; }
  .qmenu summary { list-style: none; cursor: pointer; background: #0b2a6b; color: #fff; padding: 6px 14px; border-radius: 999px; font-weight: 700; font-size: .9rem; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
  .qmenu summary::-webkit-details-marker { display: none; }
  .qmenu nav { position: absolute; right: 0; top: calc(100% + 6px); background: #fff; border: 2px solid #0b2a6b; border-radius: 12px; min-width: 200px; box-shadow: 0 4px 12px rgba(0,0,0,.25); display: flex; flex-direction: column; overflow: hidden; }
  .qmenu nav a { padding: 10px 14px; color: #0b2a6b; text-decoration: none; font-weight: 600; border-bottom: 1px solid #e3e8f2; }
  .qmenu nav a:last-child { border-bottom: 0; }
  .qmenu nav a:hover { background: #eef3ff; }
</style>
<details class="qmenu"><summary>Menu</summary><nav>
  <a href="__BASE__/">Training days</a>
  <a href="__BASE__/attendance">Who's training</a>
  <a href="__BASE__/admin">Admin</a>
  <a href="https://cockburnlakes.com/">Return to hub</a>
</nav></details>

<div class="board">
  <form id="postForm" class="abs postform" autocomplete="off">
    <input id="pin" type="password" inputmode="numeric" autocomplete="off" aria-label="PIN">
    <button id="submit" type="submit" aria-label="Submit">Submit</button>
  </form>
  <div id="sessionLabel"></div>
  <div id="rows"></div>
</div>
<p id="msg" class="msg" aria-live="polite"></p>
<div id="nextSession" style="text-align:center;font-weight:700;color:#0b2a6b;margin:14px 0 0;font-size:1.1rem"></div>
<div style="text-align:center;margin-top:16px"><a href="__BASE__/attendance" style="display:inline-block;padding:10px 16px;background:#0b2a6b;color:#fff;border-radius:10px;font-weight:700;text-decoration:none">Return to Attendance</a></div>
<a class="hub-link" href="https://cockburnlakes.com/">Return to hub</a>
<a class="hub-link" href="__BASE__/admin">Admin</a>
<script>
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function say(msg, cls) { var n = $('msg'); n.textContent = msg || ''; n.className = 'msg ' + (cls || ''); }
function renderBoard(d) {
  $('sessionLabel').textContent = '';
  $('nextSession').textContent = d.nextSessionLabel ? 'Next session: ' + d.nextSessionLabel : '';
  var rows = d.entries || [];
  var html = '';
  if (!rows.length) {
    html = '<div class="r"><div class="c none">Nobody has posted yet.</div><div class="c"></div></div>';
  } else {
    rows.forEach(function (e) {
      html += '<div class="r"><div class="c">' + esc(e.name) + '</div><div class="c"></div></div>';
    });
  }
  $('rows').innerHTML = html;
}
async function loadBoard() {
  try {
    var r = await fetch('__BASE__/api/board',{ cache: 'no-store' });
    renderBoard(await r.json());
  } catch (err) { /* keep the board already on screen */ }
}
$('postForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  var pin = $('pin').value.trim();
  if (!pin) { say('Enter your PIN.', 'bad'); return; }
  var btn = $('submit');
  btn.disabled = true;
  say('Posting...', '');
  try {
    var r = await fetch('__BASE__/api/absence',{ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: pin }) });
    var d = await r.json().catch(function () { return {}; });
    say(d.message || 'Something went wrong.', d.status === 'ok' ? 'ok' : 'bad');
    if (d.status === 'ok') { $('pin').value = ''; await loadBoard(); }
  } catch (err) {
    say('Something went wrong. Try again.', 'bad');
  }
  btn.disabled = false;
});
loadBoard();
setInterval(loadBoard, 60000);
</script>
</body></html>`;

export var WALL_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Training attendance</title>
<style>${BASE_CSS}${TIER_CSS}${WHEEL_CSS}
  /* The poster is the background. Positions are percentages of the poster (1024 x 1536). */
  .poster { position: relative; width: 100%; max-width: 520px; margin: 0 auto; aspect-ratio: 1024 / 1536; background: #fff url('__BASE__/attendance-page.png') center / 100% 100% no-repeat; container-type: inline-size; overflow: hidden; }
  .cell { position: absolute; height: 2.3%; display: flex; align-items: center; overflow: hidden; white-space: nowrap; font-size: 3.1cqw; font-weight: 600; color: #0b2a6b; }
  .cell.nm { width: 28.4%; padding-left: 1.2%; }
  .cell.ss { width: 11%; justify-content: center; font-variant-numeric: tabular-nums; }
  .cell .n { overflow: hidden; text-overflow: ellipsis; }
  .key-ol { margin: 0; }
</style></head>
<body>
<style>
  .qmenu { position: fixed; top: 10px; right: 10px; z-index: 50; }
  .qmenu summary { list-style: none; cursor: pointer; background: #0b2a6b; color: #fff; padding: 6px 14px; border-radius: 999px; font-weight: 700; font-size: .9rem; box-shadow: 0 2px 6px rgba(0,0,0,.25); }
  .qmenu summary::-webkit-details-marker { display: none; }
  .qmenu nav { position: absolute; right: 0; top: calc(100% + 6px); background: #fff; border: 2px solid #0b2a6b; border-radius: 12px; min-width: 200px; box-shadow: 0 4px 12px rgba(0,0,0,.25); display: flex; flex-direction: column; overflow: hidden; }
  .qmenu nav a { padding: 10px 14px; color: #0b2a6b; text-decoration: none; font-weight: 600; border-bottom: 1px solid #e3e8f2; }
  .qmenu nav a:last-child { border-bottom: 0; }
  .qmenu nav a:hover { background: #eef3ff; }
</style>
<details class="qmenu"><summary>Menu</summary><nav>
  <a href="__BASE__/">Training days</a>
  <a href="__BASE__/attendance">Who's training</a>
  <a href="__BASE__/admin">Admin</a>
  <a href="https://cockburnlakes.com/">Return to hub</a>
</nav></details>
<main>
  <div class="poster" id="poster">
    <div id="cells"></div>
    <style>@keyframes nextPulse{0%,100%{box-shadow:0 0 6px 1px rgba(255,215,0,.55)}50%{box-shadow:0 0 22px 8px rgba(255,215,0,.95)}}</style>
    <div style="position:absolute;left:0;right:0;top:92%;transform:translateY(-50%);text-align:center;pointer-events:none">
      <span id="wallNext" style="display:inline-block;padding:2% 4%;background:#ffd700;color:#0b2a6b;border-radius:10px;font-weight:800;font-size:3.6cqw;white-space:nowrap;animation:nextPulse 1.8s ease-in-out infinite"></span>
    </div>
  </div>
  <p style="text-align:center;margin:12px 0"><a href="__BASE__/absence" style="display:inline-block;padding:10px 16px;background:#0b2a6b;color:#fff;border-radius:10px;font-weight:700;text-decoration:none">Absence</a></p>
  <p style="text-align:center;margin:12px 0"><a href="https://cockburnlakes.com/" style="display:inline-block;padding:10px 16px;background:#fff;color:#0b2a6b;border:2px solid #0b2a6b;border-radius:10px;font-weight:700;text-decoration:none">Return to hub</a></p>
  <div class="card" style="text-align:center">
    <p style="margin:0 0 8px;font-weight:700">Trained but your name's not here?</p>
    <form id="missingForm" autocomplete="off" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
      <input id="missingPin" type="password" inputmode="numeric" placeholder="Your PIN" aria-label="Your PIN" style="width:140px;padding:8px;font-size:16px;border:2px solid #0b2a6b;border-radius:8px">
      <button type="submit" style="padding:8px 16px;background:#0b2a6b;color:#fff;border:0;border-radius:8px;font-weight:700;font-size:16px">I trained</button>
    </form>
    <p id="missingMsg" class="muted" style="margin:8px 0 0;min-height:1.3em" aria-live="polite"></p>
  </div>
  <div class="card key">
    <ul>
      <li class="m t-red"><span class="n">5 Sessions Straight</span></li>
      <li class="m t-blue"><span class="n">10 Sessions Straight</span></li>
      <li class="m t-white"><span class="n">15 Sessions Straight</span></li>
      <li class="m t-gold"><span class="n">20 Sessions Straight</span></li>
    </ul>
  </div>
  <h2>The wheel</h2>
  <div class="card" id="wheel"></div>
  <a class="hub-link" href="__BASE__/admin">Admin</a>
</main>
<script>
// Poster row centres (percent of height): row 1 at 30.3%, row 20 at 84.0%. Left column is 1 to 20, right is 21 to 40.
var FIRST_ROW = 30.3;
var ROW_STEP = (84.0 - 30.3) / 19;
var COLS = [
  { nameLeft: 8.3, sessLeft: 37.4 },
  { nameLeft: 57.9, sessLeft: 86.7 }
];
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function placeRow(i, m) {
  var col = i < 20 ? COLS[0] : COLS[1];
  var idx = i % 20;
  var top = (FIRST_ROW + idx * ROW_STEP) - 1.15;
  var tier = m.tier || 'none';
  return '<div class="cell nm t-' + tier + '" style="left:' + col.nameLeft + '%;top:' + top + '%"><span class="n">' + esc(m.name) + '</span></div>' +
    '<div class="cell ss" style="left:' + col.sessLeft + '%;top:' + top + '%">' + m.sessions + '</div>';
}
function renderPoster(members) {
  var top40 = members.slice(0, 40);
  document.getElementById('cells').innerHTML = top40.map(function (m, i) { return placeRow(i, m); }).join('');
}
function renderWheel(wheel) {
  var box = document.getElementById('wheel');
  if (!wheel || !wheel.length) { box.innerHTML = '<p class="muted">The wheel is not open yet.</p>'; return; }
  var cur = wheel[wheel.length - 1];
  var slots = cur.status === 'spun' ? new Array(20).fill(null) : cur.slots;
  var caption;
  if (cur.status === 'spun') {
    caption = 'Last winner: ' + esc(cur.winner || 'Unknown') + '. Next wheel starts filling.';
  } else if (cur.status === 'ready') {
    caption = 'Wheel is full. Admin will announce the spin.';
  } else {
    caption = '6 consecutive training session log ins get your name on the wheel';
  }
  var html = '<p class="wheel-caption">' + caption + '</p><div class="wheel">';
  slots.forEach(function (name, i) {
    html += '<div class="slot ' + (name ? 'filled' : 'empty') + ' c' + (i % 3) + '">' + (name ? esc(name) : '') + '</div>';
  });
  html += '</div>';
  box.innerHTML = html;
}
document.getElementById('missingForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  var pinBox = document.getElementById('missingPin');
  var msg = document.getElementById('missingMsg');
  try {
    var r = await fetch('__BASE__/api/missing-checkin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: pinBox.value }) });
    var d = await r.json();
    msg.textContent = d.message || 'Something went wrong. Try again.';
    if (d.status === 'ok') pinBox.value = '';
  } catch (err) {
    msg.textContent = 'Something went wrong. Try again.';
  }
});
async function load() {
  try {
    var r = await fetch('__BASE__/api/attendance');
    var d = await r.json();
    renderPoster(d.members);
    renderWheel(d.wheel);
    document.getElementById('wallNext').textContent = d.nextSessionLabel ? 'Next session: ' + d.nextSessionLabel : '';
  } catch (err) {
    document.getElementById('cells').innerHTML = '';
  }
}
load();
setInterval(load, 60000);
</script>
</body></html>`;

export var ADMIN_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Training admin</title>
<style>${BASE_CSS}${TIER_CSS}${WHEEL_CSS}
  td.r { text-align: right; font-variant-numeric: tabular-nums; }
  #membersBox > summary { cursor: pointer; list-style-position: inside; margin-bottom: 6px; }
  .qr-preview { display: none; text-align: center; margin-top: 12px; }
  .qr-preview.on { display: block; }
  .qr-preview svg { width: 260px; height: 260px; }
  .qr-date { font-weight: 700; font-size: 1.1rem; margin-top: 8px; }
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js"></script>
</head>
<body><main>
  <h1>Training admin</h1>

  <div id="login" class="card">
    <form id="loginForm" class="row">
      <input id="passcode" type="password" placeholder="Admin passcode" autocomplete="current-password" required style="flex:1">
      <button type="submit">Open</button>
    </form>
    <p id="loginNote" class="note bad"></p>
  </div>

  <div id="app" hidden>
    <p id="note" class="note" aria-live="polite"></p>

    <div class="card">
      <h2 style="margin-top:0">Dates</h2>
      <div class="row" style="margin-bottom:8px">
        <label class="muted" style="width:120px">Season start</label>
        <input id="season_start" type="date">
      </div>
      <div class="row" style="margin-bottom:8px">
        <label class="muted" style="width:120px">Week one</label>
        <input id="week_one" type="date">
        <span class="muted">Rewards start in the week containing this date.</span>
      </div>
      <div class="row" style="margin-bottom:8px">
        <label class="muted" style="width:120px">Next session</label>
        <input id="next_session_date" type="date">
      </div>
      <div class="row">
        <button id="saveDates">Save dates</button>
      </div>
      <p class="muted">Last Thursday count: <span id="lastRun">never</span></p>
      <div class="row">
        <button id="runCount" class="alt">Run Thursday count now</button>
      </div>
      <div class="row">
        <button id="toggleStreaks" class="alt">Streaks</button>
      </div>
    </div>

    <h2>QR codes</h2>
<p class="muted">One code per session date. It only works on its own date (Perth time). Print it with the date underneath.</p>
    <div class="card">
      <div class="row" style="margin-bottom:8px">
        <input id="qrDate" type="date" aria-label="Session date">
        <button id="qrCreate">Create code for this date</button>
      </div>
      <table>
        <thead><tr><th>Session</th><th>Status</th><th></th></tr></thead>
        <tbody id="qrCodes"></tbody>
      </table>
      <div id="qrPreview" class="qr-preview">
        <div id="qrSvg"></div>
        <div id="qrLabel" class="qr-date"></div>
        <div class="row" style="justify-content:center;margin-top:10px"><button id="qrPrint" class="alt">Print</button></div>
      </div>
    </div>

    <h2>Wheel</h2>
    <div class="card" id="wheelAdmin"></div>

    <details id="membersBox">
      <summary><h2 style="display:inline-block;margin:0">Members</h2> <span class="muted" id="memberCount"></span></summary>
      <table style="margin-top:10px">
        <thead><tr><th>Name</th><th class="r">Sessions</th><th class="r">Run</th><th>Colour</th></tr></thead>
        <tbody id="members"></tbody>
      </table>
    </details>

    <h2>Noticeboard</h2>
    <p class="muted">Names posted for the next session. Remove hides a name from the board only. Their absence still counts for credit. Clear board hides everything posted so far.</p>
    <div class="card">
      <div id="boardSession" class="muted"></div>
      <table>
        <thead><tr><th>Name</th><th></th></tr></thead>
        <tbody id="board"></tbody>
      </table>
      <div class="row" style="margin-top:8px"><button id="clearBoard" class="alt">Clear board for next session</button></div>
    </div>

    <h2>Missing names</h2>
    <p class="muted">Members who trained but aren't on the list. Approve adds them to that session's list. Deny closes the request.</p>
    <div class="card">
      <table>
        <thead><tr><th>Name</th><th>Session</th><th>Asked (Perth)</th><th></th></tr></thead>
        <tbody id="missing"></tbody>
      </table>
    </div>

    <h2>Sessions</h2>
    <p class="muted">Tap a session to see check-ins and remove a wrong one.</p>
    <table>
      <thead><tr><th>Date</th><th class="r">Scans</th></tr></thead>
      <tbody id="sessions"></tbody>
    </table>
    <div id="sessionDetail"></div>


  </div>
</main>
<script>
var pass = sessionStorage.getItem('tdpass') || '';
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function say(msg, cls) { var n = $('note'); n.textContent = msg || ''; n.className = 'note ' + (cls || ''); }
async function api(path, method, body) {
  var opts = { method: method || 'GET', headers: { 'x-admin-passcode': pass, 'content-type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  var r = await fetch('__BASE__' + path, opts);
  var d = await r.json().catch(function () { return {}; });
  if (!r.ok) throw new Error(d.error || ('Error ' + r.status));
  return d;
}
function tierLabel(t) { return t ? t : '-'; }

function renderWheelAdmin(wheel) {
  var box = $('wheelAdmin');
  if (!wheel.length) { box.innerHTML = '<p class="muted">No wheel yet.</p>'; return; }
  var html = '';
  wheel.forEach(function (r) {
    var filled = r.slots.filter(function (s) { return s; }).length;
    html += '<div class="row" style="justify-content:space-between;margin-bottom:6px">';
    html += '<span>Wheel ' + r.round + ' &middot; ' + esc(r.status) + ' &middot; ' + filled + ' of 20</span>';
    if (r.status === 'ready') html += '<button data-spin="' + r.round + '">Spin</button>';
    if (r.status === 'spun') html += '<span class="ok">Winner: ' + esc(r.winner || 'Unknown') + '</span>';
    html += '</div>';
    html += '<div class="wheel" style="margin-bottom:12px">';
    r.slots.forEach(function (name, i) {
      html += '<div class="slot ' + (name ? 'filled' : 'empty') + ' c' + (i % 3) + '">' + (name ? esc(name) : '') + '</div>';
    });
    html += '</div>';
  });
  box.innerHTML = html;
}

async function load() {
  var d = await api('/api/admin/state');
  $('login').hidden = true;
  $('app').hidden = false;
  $('season_start').value = d.settings.season_start || '';
  $('week_one').value = d.settings.week_one || '';
  $('next_session_date').value = d.settings.next_session_date || '';
  $('lastRun').textContent = d.settings.last_count_run ? new Date(d.settings.last_count_run).toLocaleString('en-AU', { timeZone: 'Australia/Perth' }) : 'never';
  $('toggleStreaks').textContent = d.settings.streaks_on === '0' ? 'Streaks are OFF. Turn on' : 'Streaks are ON. Turn off';

  renderWheelAdmin(d.attendance.wheel);
  renderBoardAdmin(d.board);
  renderMissingAdmin(d.missing);

  $('memberCount').textContent = '(' + d.attendance.members.length + ')';
  $('members').innerHTML = d.attendance.members.map(function (m) {
    return '<tr><td>' + esc(m.name) + '</td><td class="r">' + m.sessions + '</td><td class="r">' + m.streak + '</td><td>' + esc(tierLabel(m.tier)) + '</td></tr>';
  }).join('') || '<tr><td colspan="4" class="muted">No check-ins yet.</td></tr>';

  $('sessions').innerHTML = d.sessions.map(function (s) {
    return '<tr class="click" data-date="' + esc(s.date) + '"><td>' + esc(s.date) + '</td><td class="r">' + s.scans + '</td></tr>';
  }).join('') || '<tr><td colspan="2" class="muted">No sessions yet.</td></tr>';

  await loadQrCodes();
}

function perthToday() { return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); }
function prettyQrDate(ymd) {
  var p = ymd.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
// The printed QR always points at the check-in page, whichever address the admin is opened from.
var QR_CHECKIN_URL = 'https://training-days.clfc2027.workers.dev/?t=';
function qrUrlFor(token) { return QR_CHECKIN_URL + token; }
var qrCodeList = [];

async function loadQrCodes() {
  var d = await api('/api/admin/qr-codes');
  qrCodeList = d.codes;
  var today = perthToday();
  $('qrCodes').innerHTML = d.codes.map(function (c) {
    var status = c.voided_at ? 'Voided' : (c.session_date === today ? 'Live today' : (c.session_date < today ? 'Past' : 'Waiting for date'));
    var action = c.voided_at ? '' :
      '<button class="alt" data-qr-show="' + esc(c.session_date) + '">Show</button> ' +
      '<button class="alt" data-qr-void="' + esc(c.session_date) + '">Void</button>';
    return '<tr><td>' + esc(prettyQrDate(c.session_date)) + '</td><td>' + status + '</td><td>' + action + '</td></tr>';
  }).join('') || '<tr><td colspan="3" class="muted">No codes yet.</td></tr>';
}

function showQr(code) {
  var qr = qrcode(0, 'M');
  qr.addData(qrUrlFor(code.token));
  qr.make();
  $('qrSvg').innerHTML = qr.createSvgTag(6, 2);
  $('qrLabel').textContent = prettyQrDate(code.session_date);
  $('qrPreview').setAttribute('data-date', code.session_date);
  $('qrPreview').classList.add('on');
}

$('qrCreate').addEventListener('click', async function () {
  var date = $('qrDate').value;
  if (!date) { say('Pick a session date first.', 'bad'); return; }
  try {
    var d = await api('/api/admin/qr-codes', 'POST', { session_date: date });
    say(d.created ? 'Code created for ' + prettyQrDate(date) + '.' : 'A live code already exists for that date.', 'ok');
    showQr(d.code);
    await loadQrCodes();
  } catch (err) { say(err.message, 'bad'); }
});

$('qrPrint').addEventListener('click', function () {
  var w = window.open('', '_blank');
  if (!w) { say('Allow pop-ups to print the code.', 'bad'); return; }
  w.document.write('<!doctype html><html><head><title>Training QR</title><style>body{font-family:sans-serif;text-align:center;padding:40px}svg{width:90mm;height:90mm}.d{font-size:20pt;font-weight:700;margin-top:14px}</style></head><body>' +
    $('qrSvg').innerHTML + '<div class="d">' + esc($('qrLabel').textContent) + '</div></body></html>');
  w.document.close();
  w.focus();
  w.print();
});

async function showSession(date) {
  var d = await api('/api/admin/session?date=' + encodeURIComponent(date));
  var html = '<h2>' + esc(date) + '</h2><table><thead><tr><th>Name</th><th>Scanned (Perth)</th><th></th></tr></thead><tbody>';
  d.checkins.forEach(function (c) {
    var when = new Date(c.scanned_at).toLocaleTimeString('en-AU', { timeZone: 'Australia/Perth', hour: 'numeric', minute: '2-digit' });
    html += '<tr><td>' + esc(c.name) + '</td><td>' + when + '</td><td><button class="alt" data-remove="1" data-date="' + esc(date) + '" data-member="' + c.member_id + '">Remove</button></td></tr>';
  });
  if (!d.checkins.length) html += '<tr><td colspan="3" class="muted">No check-ins.</td></tr>';
  html += '</tbody></table>';
  $('sessionDetail').innerHTML = html;
}

$('loginForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  pass = $('passcode').value;
  try {
    await load();
    sessionStorage.setItem('tdpass', pass);
    $('loginNote').textContent = '';
  } catch (err) {
    pass = '';
    $('loginNote').textContent = err.message;
  }
});

$('saveDates').addEventListener('click', async function () {
  try {
    await api('/api/admin/settings', 'POST', { season_start: $('season_start').value, week_one: $('week_one').value, next_session_date: $('next_session_date').value });
    say('Dates saved.', 'ok');
    await load();
  } catch (err) { say(err.message, 'bad'); }
});

$('toggleStreaks').addEventListener('click', async function () {
  try {
    var turnOn = $('toggleStreaks').textContent.indexOf('OFF') !== -1;
    await api('/api/admin/streaks', 'POST', { on: turnOn });
    say(turnOn ? 'Streaks on.' : 'Streaks off.', 'ok');
    await load();
  } catch (err) { say(err.message, 'bad'); }
});

$('runCount').addEventListener('click', async function () {
  try {
    var d = await api('/api/admin/run-count', 'POST', {});
    say('Count run. ' + d.added + ' new wheel entries.', 'ok');
    await load();
  } catch (err) { say(err.message, 'bad'); }
});

function renderMissingAdmin(list) {
  var html = '';
  (list || []).forEach(function (m) {
    var asked = new Date(m.requested_at).toLocaleString('en-AU', { timeZone: 'Australia/Perth' });
    html += '<tr><td>' + esc(m.name) + '</td><td>' + esc(m.session_date) + '</td><td>' + esc(asked) + '</td>' +
      '<td><button class="alt" data-missing-approve="1" data-id="' + m.id + '">Approve</button> ' +
      '<button class="alt" data-missing-deny="1" data-id="' + m.id + '">Deny</button></td></tr>';
  });
  $('missing').innerHTML = html || '<tr><td colspan="4" class="muted">No requests waiting.</td></tr>';
}

function renderBoardAdmin(b) {
  $('boardSession').textContent = b.sessionLabel ? 'Next session: ' + b.sessionLabel : 'No upcoming session.';
  var html = '';
  (b.entries || []).forEach(function (e) {
    html += '<tr><td>' + esc(e.name) + '</td><td><button class="alt" data-board-remove="1" data-date="' + esc(b.session) + '" data-member="' + e.member_id + '">Remove</button></td></tr>';
  });
  $('board').innerHTML = html || '<tr><td colspan="2" class="muted">Nobody has posted yet.</td></tr>';
}

$('clearBoard').addEventListener('click', async function () {
  if (!confirm('Clear the noticeboard now? Names are hidden, absences still count for credit.')) return;
  try {
    await api('/api/admin/board/clear', 'POST', {});
    say('Noticeboard cleared.', 'ok');
    await load();
  } catch (err) { say(err.message, 'bad'); }
});


document.addEventListener('click', async function (e) {
  var t = e.target;
  try {
    if (t.getAttribute && t.getAttribute('data-spin')) {
      if (!confirm('Spin wheel ' + t.getAttribute('data-spin') + ' now?')) return;
      var s = await api('/api/admin/spin', 'POST', { round: Number(t.getAttribute('data-spin')) });
      say('Winner: ' + s.result.winner, 'ok');
      await load();
      return;
    }
    if (t.getAttribute && t.getAttribute('data-missing-approve')) {
      await api('/api/admin/missing/approve', 'POST', { id: Number(t.getAttribute('data-id')) });
      say('Added to the list.', 'ok');
      await load();
      return;
    }
    if (t.getAttribute && t.getAttribute('data-missing-deny')) {
      await api('/api/admin/missing/deny', 'POST', { id: Number(t.getAttribute('data-id')) });
      say('Request denied.', 'ok');
      await load();
      return;
    }
    if (t.getAttribute && t.getAttribute('data-board-remove')) {
      await api('/api/admin/board/remove', 'POST', { session_date: t.getAttribute('data-date'), member_id: Number(t.getAttribute('data-member')) });
      say('Name removed from the board.', 'ok');
      await load();
      return;
    }
    if (t.getAttribute && t.getAttribute('data-remove')) {
      await api('/api/admin/remove-checkin', 'POST', { date: t.getAttribute('data-date'), member_id: Number(t.getAttribute('data-member')) });
      say('Check-in removed.', 'ok');
      await showSession(t.getAttribute('data-date'));
      await load();
      return;
    }
    if (t.getAttribute && t.getAttribute('data-qr-show')) {
      var shown = qrCodeList.filter(function (c) { return c.session_date === t.getAttribute('data-qr-show'); })[0];
      if (shown) showQr(shown);
      return;
    }
    if (t.getAttribute && t.getAttribute('data-qr-void')) {
      var voidDate = t.getAttribute('data-qr-void');
      if (!confirm('Void the code for ' + prettyQrDate(voidDate) + '? It will stop working straight away.')) return;
      await api('/api/admin/qr-codes/void', 'POST', { session_date: voidDate });
      if ($('qrPreview').getAttribute('data-date') === voidDate) $('qrPreview').classList.remove('on');
      say('Code voided for ' + prettyQrDate(voidDate) + '.', 'ok');
      await loadQrCodes();
      return;
    }
    var row = t.closest ? t.closest('tr.click') : null;
    if (row) await showSession(row.getAttribute('data-date'));
  } catch (err) { say(err.message, 'bad'); }
});

if (pass) { load().catch(function () { sessionStorage.removeItem('tdpass'); pass = ''; }); }
</script>
</body></html>`;
