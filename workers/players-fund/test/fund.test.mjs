// Run from the repo root: node --test workers/players-fund/test
// Uses node:sqlite as a stand-in for D1 so the Worker's real SQL runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, {
  parseAmountCents,
  isValidDate,
  thermometerPercent,
  withRunningTotals,
  GOAL_CENTS,
} from "../worker.js";

function makeD1(db) {
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let params = [];
      const api = {
        bind(...p) { params = p; return api; },
        async first() { return stmt.get(...params) ?? null; },
        async all() { return { results: stmt.all(...params) }; },
        async run() { const i = stmt.run(...params); return { meta: { changes: Number(i.changes) } }; },
      };
      return api;
    },
  };
}

const PASS = "test-passcode";

function newEnv() {
  const db = new DatabaseSync(":memory:");
  return { FLEXI: makeD1(db), ADMIN_PASSCODE: PASS };
}

function post(path, body) {
  return new Request("https://cockburnlakes.com" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("amounts parse to whole cents and reject junk", () => {
  assert.equal(parseAmountCents("113"), 11300);
  assert.equal(parseAmountCents("$1,250.5"), 125050);
  assert.equal(parseAmountCents("0"), null);
  assert.equal(parseAmountCents("-5"), null);
  assert.equal(parseAmountCents("12.345"), null);
  assert.equal(parseAmountCents("abc"), null);
  assert.equal(parseAmountCents("20000"), null); // over the per-entry limit
});

test("dates must be real calendar dates", () => {
  assert.equal(isValidDate("2026-12-03"), true);
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(isValidDate("03/12/2026"), false);
});

test("thermometer is 10% per $100 and capped at 100%", () => {
  assert.equal(thermometerPercent(0), 0);
  assert.equal(thermometerPercent(10000), 10); // $100
  assert.equal(thermometerPercent(11300), 11.3); // $113
  assert.equal(thermometerPercent(GOAL_CENTS), 100); // $1,000
  assert.equal(thermometerPercent(GOAL_CENTS * 2), 100);
});

test("running totals accumulate in order", () => {
  const rows = withRunningTotals([{ amount_cents: 11300 }, { amount_cents: 5000 }]);
  assert.deepEqual(rows.map((r) => r.running_cents), [11300, 16300]);
});

test("admin add then public read shows the entry, running total and percent", async () => {
  const env = newEnv();
  const add = await worker.fetch(post("/fund/api/admin/fund/add", {
    adminPin: PASS, entry_date: "2026-12-03", contributor: "Can collection", amount: "113",
  }), env);
  assert.equal(add.status, 200);

  const pub = await worker.fetch(new Request("https://cockburnlakes.com/fund/api/fund"), env);
  const data = await pub.json();
  assert.equal(data.total_cents, 11300);
  assert.equal(data.percent, 11.3);
  assert.equal(data.entries[0].contributor, "Can collection");
  assert.equal(data.entries[0].id, undefined, "public view must not expose row ids");
});

test("admin routes refuse a wrong passcode", async () => {
  const env = newEnv();
  const r = await worker.fetch(post("/fund/api/admin/fund/add", {
    adminPin: "nope", entry_date: "2026-12-03", contributor: "Someone", amount: "10",
  }), env);
  assert.equal(r.status, 401);
});

test("admin delete removes an entry", async () => {
  const env = newEnv();
  await worker.fetch(post("/fund/api/admin/fund/add", {
    adminPin: PASS, entry_date: "2026-12-03", contributor: "Can collection", amount: "113",
  }), env);
  const list = await (await worker.fetch(post("/fund/api/admin/fund", { adminPin: PASS }), env)).json();
  const id = list.entries[0].id;
  const del = await worker.fetch(post(`/fund/api/admin/fund/${id}/delete`, { adminPin: PASS }), env);
  assert.equal(del.status, 200);
  const after = await (await worker.fetch(new Request("https://cockburnlakes.com/fund/api/fund"), env)).json();
  assert.equal(after.total_cents, 0);
});
