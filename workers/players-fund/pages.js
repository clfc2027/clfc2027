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
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 12px;
    font-family: "Arial Narrow", "Segoe UI", Roboto, system-ui, sans-serif;
    color: #ffffff; background: #050d24;
  }
  .topbar { max-width: 960px; margin: 0 auto 10px; display: flex; justify-content: flex-start; }
  .btn {
    display: inline-block; text-decoration: none; font-weight: 700; padding: 9px 14px; border-radius: 6px;
    font-size: .95rem; color: #e6ecf5; border: 2px solid #3fa0ff; background: rgba(5, 13, 36, .85);
  }
  .btn:hover { background: rgba(31, 107, 255, .35); }
  .btn:focus-visible { outline: 3px solid #fca311; outline-offset: 3px; }

  /* The design image is the page. Everything else sits on top of it, positioned in the image's own proportions
     (1224 x 1286), so the layout scales with the screen. Sizes use container units (cqw = 1% of the page width). */
  .stage {
    position: relative; width: 100%; max-width: 960px; margin: 0 auto;
    aspect-ratio: 1224 / 1286; container-type: inline-size; overflow: hidden;
    background: #050d24 center / 100% 100% no-repeat;
  }

  /* Thermometer: the tube interior runs from 0% (y 955) to 100% (y 332) of the image. */
  .therm { position: absolute; left: 19.4%; width: 7.8%; top: 25.8%; height: 48.5%; overflow: hidden; border-radius: 999px; }
  .fill {
    position: absolute; left: 0; right: 0; bottom: 0; height: 0%;
    background: linear-gradient(0deg, #e01e37 0%, #ff4d5e 65%, #ff8a94 100%);
    transition: height 1.2s ease-out;
  }
  .tick { position: absolute; left: 2%; width: 13%; text-align: right; font-weight: 800; font-size: 2.6cqw; line-height: 1; transform: translateY(-50%); text-shadow: 0 0 6px #000; }

  /* Ledger: columns follow the image's divider lines (x 533, 870, 1008 within 405 to 1200). */
  .ledger { position: absolute; left: 33.1%; width: 65%; top: 23.3%; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  thead th {
    height: 5.3cqw; padding: 0 1cqw; text-align: left; font-weight: 800; text-transform: uppercase;
    font-size: 2.1cqw; letter-spacing: .03em; color: #ffffff; text-shadow: 0 0 6px #000;
  }
  .body { max-height: 48.2cqw; overflow-y: auto; }
  tbody tr { height: 3.43cqw; }
  tbody td {
    padding: 0 1cqw; font-size: 2.3cqw; color: #ffffff; text-shadow: 0 0 6px #000;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; border: 0;
  }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .col-date { width: 16.1%; } .col-name { width: 42.4%; } .col-amt { width: 17.4%; } .col-run { width: 24.1%; }
  .empty { text-align: center; }

  /* Current total: the $ sign is in the image; the amount sits to its right. */
  .total {
    position: absolute; left: 49.5%; top: 84%; transform: translateY(-50%);
    font-weight: 900; font-size: 4.6cqw; line-height: 1; font-variant-numeric: tabular-nums;
    text-shadow: 0 0 8px #000;
  }

  .footer { max-width: 960px; margin: 10px auto 0; text-align: center; font-size: .9rem; }
  .footer a { color: #3fa0ff; }
</style>
</head>
<body>
  <div class="topbar">
    <a class="btn" href="/">&larr; Return to hub</a>
  </div>

  <main class="stage" id="stage">
    <div class="therm"><div class="fill" id="fill"></div></div>
    <div id="scale"></div>

    <div class="ledger">
      <table>
        <colgroup><col class="col-date"><col class="col-name"><col class="col-amt"><col class="col-run"></colgroup>
        <thead>
          <tr><th>Date</th><th>Player / Contributor</th><th class="num">Amount</th><th class="num">Running total</th></tr>
        </thead>
      </table>
      <div class="body">
        <table>
          <colgroup><col class="col-date"><col class="col-name"><col class="col-amt"><col class="col-run"></colgroup>
          <tbody id="rows"><tr><td class="empty" colspan="4">Loading&hellip;</td></tr></tbody>
        </table>
      </div>
    </div>

    <div class="total" id="total">$0.00</div>
  </main>

  <p class="footer"><a href="/fund/admin">Admin</a></p>

<script>
(function () {
  var BASE = location.pathname.indexOf("/fund") === 0 ? "/fund" : "";
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var stage = document.getElementById("stage");

  // The page design is the image stored in the clfc-assets bucket, served by this Worker.
  stage.style.backgroundImage = 'url("' + BASE + '/background.jpg")';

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

  // Scale labels 0% to 100% in steps of 10%, lined up with the printed scale in the image.
  function buildScale() {
    var scale = document.getElementById("scale");
    for (var i = 0; i <= 10; i++) {
      var pct = i * 10;
      var t = el("div", "tick", pct + "%");
      t.style.top = (74.3 - pct * 0.485) + "%";
      scale.appendChild(t);
    }
  }

  function render(data) {
    document.getElementById("fill").style.height = data.percent + "%";
    document.getElementById("total").textContent = money(data.total_cents).replace("$", "");
    stage.setAttribute("aria-label", "Players Fund, " + money(data.total_cents) + " raised");

    var rows = document.getElementById("rows");
    rows.textContent = "";
    if (!data.entries.length) {
      var tr0 = el("tr");
      var td0 = el("td", "empty", "No contributions yet.");
      td0.colSpan = 4;
      tr0.appendChild(td0);
      rows.appendChild(tr0);
      return;
    }
    data.entries.forEach(function (e) {
      var tr = el("tr");
      tr.appendChild(el("td", null, niceDate(e.date)));
      tr.appendChild(el("td", null, e.contributor));
      tr.appendChild(el("td", "num", money(e.amount_cents).replace("$", "")));
      tr.appendChild(el("td", "num", money(e.running_cents).replace("$", "")));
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
<\/script>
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
