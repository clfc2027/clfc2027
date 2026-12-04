// Page templates for the players-fund Worker.
// Edit the HTML here: this file is the only copy (no static assets, so nothing extra to upload).
// Layout follows the Players Fund design: thermometer on the left, ledger table on the right,
// current total along the bottom.

export const FUND_HTML = `<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Players Fund | Cockburn Lakes FC</title>
<style>
  :root {
    --navy-deep: #050d24;
    --navy: #0b1f4d;
    --blue: #1f6bff;
    --blue-glow: #3fa0ff;
    --red: #e01e37;
    --silver: #e6ecf5;
    --line: rgba(63, 160, 255, .75);
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body {
    font-family: "Arial Narrow", "Segoe UI", Roboto, system-ui, sans-serif;
    color: var(--silver);
    background:
      repeating-linear-gradient(135deg, rgba(31, 107, 255, .10) 0 14px, transparent 14px 34px),
      linear-gradient(160deg, var(--navy) 0%, var(--navy-deep) 60%, #0a1638 100%);
    padding: 12px;
  }
  .topbar { display: flex; gap: 8px; flex-wrap: wrap; justify-content: space-between; align-items: center; max-width: 960px; margin: 0 auto; }
  .btn {
    display: inline-block; text-decoration: none; font-weight: 700; padding: 9px 14px; border-radius: 6px;
    font-size: .95rem; color: var(--silver); border: 2px solid var(--blue-glow); background: rgba(5, 13, 36, .6);
  }
  .btn:hover { background: rgba(31, 107, 255, .35); }
  .btn:focus-visible { outline: 3px solid #fca311; outline-offset: 3px; }

  .header { max-width: 960px; margin: 14px auto 6px; text-align: center; }
  .club { margin: 0; letter-spacing: .5em; font-size: clamp(.9rem, 2.4vw, 1.2rem); font-weight: 700; color: var(--silver); text-transform: uppercase; }
  .title {
    margin: 2px 0 0; font-weight: 900; font-style: italic; text-transform: uppercase; line-height: .95;
    font-size: clamp(2.6rem, 9vw, 5.6rem); letter-spacing: .02em;
    background: linear-gradient(180deg, #ffffff 0%, #c9d6ea 45%, #8fa3c4 52%, #ffffff 100%);
    -webkit-background-clip: text; background-clip: text; color: transparent;
    filter: drop-shadow(0 0 12px rgba(63, 160, 255, .7));
  }
  .rule { height: 4px; max-width: 900px; margin: 10px auto 0; border-radius: 4px; background: linear-gradient(90deg, transparent, var(--blue-glow), var(--red), var(--blue-glow), transparent); }

  .board { max-width: 960px; margin: 16px auto 0; display: grid; grid-template-columns: minmax(150px, 230px) 1fr; gap: 18px; align-items: stretch; }

  /* Thermometer */
  .thermo { position: relative; min-height: 420px; }
  .scale { position: absolute; inset: 0; pointer-events: none; }
  .tick { position: absolute; right: 60%; transform: translateY(50%); font-weight: 800; font-size: clamp(.8rem, 2vw, 1.05rem); white-space: nowrap; }
  .tick::after { content: ""; position: absolute; left: 100%; top: 50%; width: 22px; height: 3px; background: var(--silver); transform: translateY(-50%); }
  .tube {
    position: absolute; left: 56%; width: 26%; top: 4%; bottom: 15%; border-radius: 999px;
    background: #f4f7fb; border: 4px solid #ffffff; box-shadow: 0 0 0 3px var(--blue), 0 0 18px rgba(63, 160, 255, .6) inset;
    overflow: hidden;
  }
  .fill {
    position: absolute; left: 0; right: 0; bottom: 0; height: 0%;
    background: linear-gradient(0deg, var(--red) 0%, #ff4d5e 60%, #ff8a94 100%);
    transition: height 1.2s ease-out;
  }
  .bulb {
    position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); width: 46%; aspect-ratio: 1;
    border-radius: 50%; background: #f4f7fb; border: 4px solid #ffffff; box-shadow: 0 0 0 3px var(--blue), 0 0 18px rgba(63, 160, 255, .6);
  }
  .bulb::after {
    content: ""; position: absolute; inset: 14%; border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #ff8a94, var(--red) 70%);
  }

  /* Ledger */
  .ledger-wrap { display: flex; flex-direction: column; min-width: 0; }
  .ledger {
    border: 2px solid var(--line); border-radius: 10px; overflow: hidden; background: rgba(5, 13, 36, .55);
    box-shadow: 0 0 22px rgba(63, 160, 255, .35), inset 0 0 0 1px rgba(255, 255, 255, .05);
  }
  .ledger-scroll { max-height: 440px; overflow-y: auto; }
  table { width: 100%; border-collapse: collapse; font-size: clamp(.85rem, 2vw, 1rem); }
  thead th {
    position: sticky; top: 0; background: var(--navy); color: #fff; font-weight: 800; text-transform: uppercase;
    letter-spacing: .04em; padding: 10px 8px; text-align: left; border-bottom: 2px solid var(--blue-glow);
  }
  tbody td { padding: 9px 8px; border-bottom: 1px solid rgba(63, 160, 255, .35); vertical-align: middle; }
  tbody tr:nth-child(even) td { background: rgba(31, 107, 255, .08); }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .empty { text-align: center; padding: 26px 8px; opacity: .8; }

  .total {
    position: relative; margin-top: 14px; height: 78px; align-self: flex-end; width: 100%;
    clip-path: polygon(4% 0, 100% 0, 96% 100%, 0 100%);
    background: linear-gradient(180deg, var(--blue-glow), var(--blue) 40%, #0b3aa8);
    padding: 6px 28px 0 44px; display: flex; flex-direction: column; justify-content: center;
    box-shadow: 0 0 18px rgba(63, 160, 255, .55);
  }
  .total::before {
    content: ""; position: absolute; left: 18px; top: 10px; bottom: 10px; width: 8px; background: var(--red); transform: skewX(-12deg);
  }
  .total-label { margin: 0; font-weight: 900; text-transform: uppercase; letter-spacing: .08em; font-size: clamp(.9rem, 2.2vw, 1.2rem); }
  .total-amount { margin: 0; font-weight: 900; font-size: clamp(1.6rem, 5vw, 2.4rem); font-variant-numeric: tabular-nums; }

  .footer { max-width: 960px; margin: 16px auto 0; text-align: center; font-size: .9rem; }
  .footer a { color: var(--blue-glow); }

  @media (max-width: 680px) {
    .board { grid-template-columns: 1fr; }
    .thermo { min-height: 320px; max-width: 260px; margin: 0 auto; width: 100%; }
  }
</style>
</head>
<body>
  <div class="topbar">
    <a class="btn" href="/">&larr; Return to hub</a>
  </div>

  <header class="header">
    <p class="club">Cockburn Lakes</p>
    <h1 class="title">Players Fund</h1>
    <div class="rule"></div>
  </header>

  <main class="board">
    <div class="thermo" aria-label="Fund thermometer" role="img" id="thermo">
      <div class="scale" id="scale"></div>
      <div class="tube"><div class="fill" id="fill"></div></div>
      <div class="bulb"></div>
    </div>

    <div class="ledger-wrap">
      <div class="ledger">
        <div class="ledger-scroll">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Player / Contributor</th>
                <th class="num">Amount</th>
                <th class="num">Running total</th>
              </tr>
            </thead>
            <tbody id="rows"><tr><td class="empty" colspan="4">Loading…</td></tr></tbody>
          </table>
        </div>
      </div>
      <div class="total">
        <p class="total-label">Current total</p>
        <p class="total-amount" id="total">$0.00</p>
      </div>
    </div>
  </main>

  <p class="footer"><a href="/fund/admin">Admin</a></p>

<script>
(function () {
  var BASE = location.pathname.indexOf("/fund") === 0 ? "/fund" : "";
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function money(cents) {
    return "$" + (cents / 100).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function niceDate(ymd) {
    var p = ymd.split("-");
    return Number(p[2]) + " " + MONTHS[Number(p[1]) - 1] + " " + p[0];
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // Scale labels 0% to 100% in steps of 10%, lined up with the tube.
  function buildScale() {
    var scale = document.getElementById("scale");
    for (var i = 0; i <= 10; i++) {
      var pct = i * 10;
      var t = el("div", "tick", pct + "%");
      t.style.bottom = "calc(15% + " + (pct * 0.81) + "%)";
      scale.appendChild(t);
    }
  }

  function render(data) {
    document.getElementById("fill").style.height = data.percent + "%";
    document.getElementById("total").textContent = money(data.total_cents);
    document.getElementById("thermo").setAttribute("aria-label", "Fund at " + Math.round(data.percent) + " percent");

    var rows = document.getElementById("rows");
    rows.textContent = "";
    if (!data.entries.length) {
      var empty = el("tr");
      var td = el("td", "empty", "No contributions yet.");
      td.colSpan = 4;
      empty.appendChild(td);
      rows.appendChild(empty);
      return;
    }
    data.entries.forEach(function (e) {
      var tr = el("tr");
      tr.appendChild(el("td", null, niceDate(e.date)));
      tr.appendChild(el("td", null, e.contributor));
      tr.appendChild(el("td", "num", money(e.amount_cents)));
      tr.appendChild(el("td", "num", money(e.running_cents)));
      rows.appendChild(tr);
    });
  }

  function load() {
    fetch(BASE + "/api/fund", { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d.ok) throw new Error(d.error || "Fund unavailable");
        render(d);
      })
      .catch(function () {
        var rows = document.getElementById("rows");
        rows.textContent = "";
        var tr = el("tr");
        var td = el("td", "empty", "The fund could not be loaded. Try again shortly.");
        td.colSpan = 4;
        tr.appendChild(td);
        rows.appendChild(tr);
      });
  }

  buildScale();
  load();
  // Keep the page current while it is open on a screen at the club.
  setInterval(load, 60000);
})();
</script>
</body>
</html>`;

export const ADMIN_HTML = `<!DOCTYPE html>
<html lang="en-AU">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Players Fund admin | Cockburn Lakes FC</title>
<style>
  :root { --navy: #14213d; --line: #d5dbe6; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: #f5f7fb; color: #1d1d1f; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 14px; }
  .topbar { display: flex; gap: 8px; flex-wrap: wrap; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  .btn { display: inline-block; background: var(--navy); color: #fff; text-decoration: none; font-weight: 600; padding: 9px 14px; border-radius: 6px; font-size: .95rem; border: 0; cursor: pointer; }
  .btn.light { background: #eef0f4; color: var(--navy); }
  .btn.danger { background: #b42318; }
  h1 { font-size: 1.4rem; margin: 0 0 12px; color: var(--navy); }
  .panel { background: #fff; border: 1px solid var(--line); border-radius: 10px; padding: 14px; margin-bottom: 14px; }
  label { display: block; font-size: .85rem; font-weight: 600; margin: 8px 0 4px; }
  input { width: 100%; font: inherit; padding: 9px 10px; border: 1px solid #b8c1d1; border-radius: 6px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .row-actions { margin-top: 12px; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .msg { font-size: .9rem; min-height: 1.2em; }
  .msg.ok { color: #1a7f37; }
  .msg.err { color: #b42318; }
  table { width: 100%; border-collapse: collapse; font-size: .9rem; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--line); }
  th.num, td.num { text-align: right; white-space: nowrap; }
  .total { font-weight: 700; font-size: 1.05rem; margin-top: 8px; }
  @media (max-width: 560px) { .grid { grid-template-columns: 1fr; } }
</style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <a class="btn light" href="/fund">&larr; Back to Players Fund</a>
      <a class="btn light" href="/">&larr; Return to hub</a>
    </div>

    <h1>Players Fund admin</h1>

    <div class="panel">
      <label for="pin">Admin passcode</label>
      <input id="pin" type="password" autocomplete="off" />
    </div>

    <form class="panel" id="addForm" autocomplete="off">
      <div class="grid">
        <div>
          <label for="date">Date</label>
          <input id="date" type="date" required />
        </div>
        <div>
          <label for="amount">Amount ($)</label>
          <input id="amount" type="text" inputmode="decimal" placeholder="e.g. 113" required />
        </div>
      </div>
      <label for="contributor">Player / contributor</label>
      <input id="contributor" type="text" maxlength="60" required />
      <div class="row-actions">
        <button class="btn" type="submit">Add to fund</button>
        <span class="msg" id="addMsg" aria-live="polite"></span>
      </div>
    </form>

    <div class="panel">
      <div class="total" id="total">Total: $0.00</div>
      <div style="overflow-x:auto; margin-top:10px;">
        <table>
          <thead><tr><th>Date</th><th>Player / Contributor</th><th class="num">Amount</th><th></th></tr></thead>
          <tbody id="rows"><tr><td colspan="4">Enter the passcode to load entries.</td></tr></tbody>
        </table>
      </div>
      <div class="msg" id="listMsg" aria-live="polite"></div>
    </div>
  </div>

<script>
(function () {
  var BASE = location.pathname.indexOf("/fund") === 0 ? "/fund" : "";
  var pinEl = document.getElementById("pin");
  var rows = document.getElementById("rows");

  function money(cents) {
    return "$" + (cents / 100).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function say(id, text, ok) {
    var m = document.getElementById(id);
    m.textContent = text;
    m.className = "msg " + (ok ? "ok" : "err");
  }

  function post(path, body) {
    body.adminPin = pinEl.value;
    return fetch(BASE + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store"
    }).then(function (r) {
      return r.json().then(function (d) { return { status: r.status, data: d }; });
    });
  }

  function render(data) {
    document.getElementById("total").textContent = "Total: " + money(data.total_cents);
    rows.textContent = "";
    if (!data.entries.length) {
      var tr0 = el("tr");
      var td0 = el("td", null, "No entries yet.");
      td0.colSpan = 4;
      tr0.appendChild(td0);
      rows.appendChild(tr0);
      return;
    }
    data.entries.forEach(function (e) {
      var tr = el("tr");
      tr.appendChild(el("td", null, e.date));
      tr.appendChild(el("td", null, e.contributor));
      tr.appendChild(el("td", "num", money(e.amount_cents)));
      var td = el("td");
      var btn = el("button", "btn danger", "Delete");
      btn.type = "button";
      btn.addEventListener("click", function () { remove(e); });
      td.appendChild(btn);
      tr.appendChild(td);
      rows.appendChild(tr);
    });
  }

  function refresh() {
    if (!pinEl.value) { say("listMsg", "Enter the admin passcode.", false); return; }
    post("/api/admin/fund", {}).then(function (res) {
      if (res.data.ok) { render(res.data); say("listMsg", "", true); }
      else say("listMsg", res.data.error || "Could not load entries.", false);
    }).catch(function () { say("listMsg", "Could not reach the server.", false); });
  }

  function remove(entry) {
    if (!confirm("Delete " + money(entry.amount_cents) + " from " + entry.contributor + " on " + entry.date + "?")) return;
    post("/api/admin/fund/" + entry.id + "/delete", {}).then(function (res) {
      if (res.data.ok) { say("listMsg", "Entry deleted.", true); refresh(); }
      else say("listMsg", res.data.error || "Could not delete.", false);
    });
  }

  document.getElementById("addForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (!pinEl.value) { say("addMsg", "Enter the admin passcode first.", false); return; }
    post("/api/admin/fund/add", {
      entry_date: document.getElementById("date").value,
      amount: document.getElementById("amount").value,
      contributor: document.getElementById("contributor").value
    }).then(function (res) {
      if (res.data.ok) {
        say("addMsg", res.data.message, true);
        document.getElementById("amount").value = "";
        document.getElementById("contributor").value = "";
        refresh();
      } else {
        say("addMsg", res.data.error || "Could not add the entry.", false);
      }
    }).catch(function () { say("addMsg", "Could not reach the server.", false); });
  });

  // Default the date to today in Perth.
  var today = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Perth", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  document.getElementById("date").value = today;

  pinEl.addEventListener("change", refresh);
})();
</script>
</body>
</html>`;
