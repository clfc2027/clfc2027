// players-fund Worker: the Players Fund ledger and thermometer.
//
// R2 binding CLFC_ASSETS -> clfc-assets (players-fund-page.jpg, the page design)
// D1 binding FLEXI -> clfc2026-flexi (players_fund_entries; shared with the other CLFC Workers, new table only)
// Secret ADMIN_PASSCODE (dashboard, never in the repo)
//
// Public:  GET /, GET /background.jpg (design image from clfc-assets), GET /admin (page), GET /api/fund (entries, running totals, total; no ids)
// Admin:   POST /api/admin/fund (list, with ids), POST /api/admin/fund/add,
//          POST /api/admin/fund/:id/delete
//
// Rules: each entry is money in, in whole cents. The thermometer is 10% for every $100 in the fund,
// capped at 100% ($1,000). Running totals run in date order, then entry order.
// Members reach this only through the club gate (workers/club-gate), which serves it at /fund.

import { passcodeState } from "../../shared/auth.js";
import { FUND_HTML, ADMIN_HTML } from "./pages.js";

export const GOAL_CENTS = 100000; // $1,000 = 100% on the thermometer
export const MAX_AMOUNT_CENTS = 1000000; // $10,000 per entry, a sanity limit
const MAX_NAME_CHARS = 60;
const PERTH_OFFSET_MS = 8 * 60 * 60 * 1000;

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

// ---------- helpers ----------

export function perthDate(date = new Date()) {
  return new Date(date.getTime() + PERTH_OFFSET_MS).toISOString().slice(0, 10);
}

// Accepts "113", "$113", "113.5", "1,250.00". Returns whole cents, or null when invalid.
export function parseAmountCents(raw) {
  const s = String(raw ?? "").replace(/[$,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  if (cents <= 0 || cents > MAX_AMOUNT_CENTS) return null;
  return cents;
}

export function isValidDate(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function cleanName(raw) {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Fill height for the thermometer: 10% per $100, never below 0 or above 100.
export function thermometerPercent(totalCents) {
  return Math.min(100, Math.max(0, (totalCents / GOAL_CENTS) * 100));
}

// Adds a running total to rows already in date order.
export function withRunningTotals(rows) {
  let running = 0;
  return rows.map((r) => {
    running += r.amount_cents;
    return { ...r, running_cents: running };
  });
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...SECURITY_HEADERS },
  });
}

function fail(message, status = 400) {
  return json({ ok: false, error: message }, status);
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch (e) {
    return {};
  }
}

// ---------- schema (created on first use, as the other CLFC Workers do) ----------

// Remembered per binding object, so a fresh database always gets its table.
const schemaReady = new WeakSet();

async function ensureSchema(flexi) {
  if (schemaReady.has(flexi)) return;
  await flexi
    .prepare(
      `CREATE TABLE IF NOT EXISTS players_fund_entries (
         id INTEGER PRIMARY KEY AUTOINCREMENT,
         entry_date TEXT NOT NULL,
         contributor TEXT NOT NULL,
         amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
         created_at TEXT NOT NULL
       )`
    )
    .run();
  schemaReady.add(flexi);
}

// ---------- reads ----------

async function loadFund(flexi) {
  await ensureSchema(flexi);
  const { results } = await flexi
    .prepare(
      `SELECT id, entry_date, contributor, amount_cents
         FROM players_fund_entries
         ORDER BY entry_date ASC, id ASC`
    )
    .all();
  const rows = withRunningTotals(results);
  const total_cents = rows.length ? rows[rows.length - 1].running_cents : 0;
  return {
    total_cents,
    goal_cents: GOAL_CENTS,
    percent: thermometerPercent(total_cents),
    entries: rows.map((r) => ({
      id: r.id,
      date: r.entry_date,
      contributor: r.contributor,
      amount_cents: r.amount_cents,
      running_cents: r.running_cents,
    })),
  };
}

// The public view leaves out row ids, which only the admin needs.
function publicView(fund) {
  return {
    ok: true,
    total_cents: fund.total_cents,
    goal_cents: fund.goal_cents,
    percent: fund.percent,
    entries: fund.entries.map(({ id, ...rest }) => rest),
  };
}

// ---------- admin ----------

function checkAdmin(env, body) {
  const state = passcodeState(body.adminPin, env);
  if (state === "not-set") {
    const err = new Error("Admin passcode is not set up on the server.");
    err.status = 500;
    throw err;
  }
  if (state === "wrong") {
    const err = new Error("Incorrect admin passcode.");
    err.status = 401;
    throw err;
  }
}

async function addEntry(env, body) {
  const date = typeof body.entry_date === "string" ? body.entry_date.trim() : "";
  if (!isValidDate(date)) return fail("Pick a valid date.");

  const name = cleanName(body.contributor);
  if (name.length < 2) return fail("Enter the player or contributor's name.");
  if (name.length > MAX_NAME_CHARS) return fail(`Keep the name under ${MAX_NAME_CHARS} characters.`);

  const cents = parseAmountCents(body.amount);
  if (cents === null) return fail(`Enter an amount between $0.01 and $${MAX_AMOUNT_CENTS / 100}.`);

  await ensureSchema(env.FLEXI);
  await env.FLEXI.prepare(
    `INSERT INTO players_fund_entries (entry_date, contributor, amount_cents, created_at)
     VALUES (?1, ?2, ?3, ?4)`
  )
    .bind(date, name, cents, new Date().toISOString())
    .run();
  return json({ ok: true, message: `Added $${(cents / 100).toFixed(2)} from ${name}.` });
}

async function deleteEntry(env, id) {
  await ensureSchema(env.FLEXI);
  const res = await env.FLEXI.prepare(`DELETE FROM players_fund_entries WHERE id = ?1`).bind(id).run();
  const changes = res && res.meta ? res.meta.changes : 0;
  if (!changes) {
    const err = new Error("No matching entry to delete.");
    err.status = 409;
    throw err;
  }
  return json({ ok: true });
}

// ---------- routing ----------

const ADMIN_DELETE = /^\/api\/admin\/fund\/(\d+)\/delete$/;

// Serves an object from R2 (the page design image in the clfc-assets bucket).
async function serveR2(bucket, key, cacheControl) {
  if (!bucket) return new Response("Not found", { status: 404 });
  const obj = await bucket.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  const type = (obj.httpMetadata && obj.httpMetadata.contentType) || "image/jpeg";
  return new Response(obj.body, { headers: { "Content-Type": type, "Cache-Control": cacheControl } });
}

function page(request, html) {
  return new Response(request.method === "HEAD" ? null : html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Served at /fund on the club domain and at the workers.dev root; both map to the same routes.
    const pathname = url.pathname.replace(/^\/fund(?=\/|$)/, "") || "/";
    const method = request.method;

    try {
      if ((method === "GET" || method === "HEAD") && pathname === "/") {
        return page(request, FUND_HTML);
      }
      if ((method === "GET" || method === "HEAD") && pathname === "/background.jpg") {
        return serveR2(env.CLFC_ASSETS, "players-fund-page.jpg", "public, max-age=3600");
      }
      if ((method === "GET" || method === "HEAD") && pathname === "/admin") {
        return page(request, ADMIN_HTML);
      }

      if (pathname === "/api/fund" && method === "GET") {
        return json(publicView(await loadFund(env.FLEXI)));
      }

      if (pathname === "/api/admin/fund" && method === "POST") {
        const body = await readJson(request);
        checkAdmin(env, body);
        return json({ ok: true, ...(await loadFund(env.FLEXI)) });
      }
      if (pathname === "/api/admin/fund/add" && method === "POST") {
        const body = await readJson(request);
        checkAdmin(env, body);
        return await addEntry(env, body);
      }
      const del = pathname.match(ADMIN_DELETE);
      if (del && method === "POST") {
        const body = await readJson(request);
        checkAdmin(env, body);
        return await deleteEntry(env, Number(del[1]));
      }

      return json({ ok: false, error: "Not found" }, 404);
    } catch (err) {
      return json({ ok: false, error: err.message || "Server error" }, err.status || 500);
    }
  },
};
