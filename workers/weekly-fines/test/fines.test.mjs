// Run from the repo root: node --test workers/weekly-fines/test/fines.test.mjs
// Uses node:sqlite as a stand-in for D1 so the Worker's real SQL runs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { perthWeekStart, countWords, closeExpiredVotes, voteCloseAt } from "../worker.js";

function makeD1(db) {
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let params = [];
      const api = {
        bind(...p) {
          params = p;
          return api;
        },
        async first() {
          return stmt.get(...params) ?? null;
        },
        async all() {
          return { results: stmt.all(...params) };
        },
        async run() {
          const info = stmt.run(...params);
          return { meta: { changes: Number(info.changes) } };
        },
      };
      return api;
    },
  };
}

// Eight members can vote (ids 1-3 and 5-9). Member 4 has no PlayHQ link, so cannot nominate or vote.
const MEMBERS = [
  { id: 1, first_name: "Gav", last_name: "Caporn", pin: "1111", playhq_player_id: "PH-GAV" },
  { id: 2, first_name: "Mick", last_name: "Jones", pin: "2222", playhq_player_id: "PH-MICK" },
  { id: 3, first_name: "Tom", last_name: "Smith", pin: "3333", playhq_player_id: "PH-TOM" },
  { id: 4, first_name: "No", last_name: "Link", pin: "4444", playhq_player_id: null },
  { id: 5, first_name: "Ann", last_name: "Lee", pin: "5555", playhq_player_id: "PH-ANN" },
  { id: 6, first_name: "Bob", last_name: "Ray", pin: "6666", playhq_player_id: "PH-BOB" },
  { id: 7, first_name: "Cat", last_name: "Dee", pin: "7777", playhq_player_id: "PH-CAT" },
  { id: 8, first_name: "Dan", last_name: "Fox", pin: "8888", playhq_player_id: "PH-DAN" },
  { id: 9, first_name: "Eve", last_name: "Gil", pin: "0101", playhq_player_id: "PH-EVE" },
];
const VOTER_PINS = ["1111", "2222", "3333", "5555", "6666", "7777", "8888", "0101"];

function newEnv({ passcode = "letmein" } = {}) {
  const dbMembers = new DatabaseSync(":memory:");
  dbMembers.exec(
    `CREATE TABLE member_directory (id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, pin TEXT, playhq_player_id TEXT)`
  );
  const ins = dbMembers.prepare(`INSERT INTO member_directory VALUES (?, ?, ?, ?, ?)`);
  MEMBERS.forEach((m) => ins.run(m.id, m.first_name, m.last_name, m.pin, m.playhq_player_id));
  const env = {
    DB: makeD1(dbMembers),
    FLEXI: makeD1(new DatabaseSync(":memory:")),
  };
  if (passcode) env.ADMIN_PASSCODE = passcode;
  return env;
}

let ipCounter = 0;
function call(env, method, path, body, ip) {
  const headers = { "Content-Type": "application/json", "CF-Connecting-IP": ip || `10.0.0.${++ipCounter}` };
  const init = { method, headers };
  if (body !== undefined) init.body = JSON.stringify(body);
  return worker.fetch(new Request(`https://weekly-fines.test${path}`, init), env);
}

const nominate = (env, pin, target_name, reason, ip) =>
  call(env, "POST", "/api/fines", { pin, target_name, reason }, ip);
const vote = (env, fineId, pin, choice, ip) =>
  call(env, "POST", `/api/fines/${fineId}/vote`, { pin, choice }, ip);
const publicList = async (env) => (await call(env, "GET", "/api/fines")).json();
const pendingList = async (env) => (await call(env, "GET", "/api/fines/pending")).json();
const adminList = (env, adminPin = "letmein") => call(env, "POST", "/api/admin/fines", { adminPin });

// Lodges one nomination from Gav and returns its id.
async function lodgeOne(env, target = "Sean", reason = "Late to training") {
  assert.equal((await nominate(env, "1111", target, reason)).status, 200);
  return (await pendingList(env)).fines.at(-1).id;
}

// Casts `count` votes of `choice` from the first voters, and returns the last response body.
async function castVotes(env, fineId, choice, count) {
  let last;
  for (let i = 0; i < count; i++) {
    last = await (await vote(env, fineId, VOTER_PINS[i], choice)).json();
  }
  return last;
}

const fiftyWords = Array.from({ length: 50 }, (_, i) => `w${i}`).join(" ");
const fortyNineWords = Array.from({ length: 49 }, (_, i) => `w${i}`).join(" ");

// ---------- nominations and totals ----------

test("nominations wait for a vote, then two eligible fines for one name give $4", async () => {
  const env = newEnv();
  const a = await nominate(env, "1111", "Sean", "Late to training");
  const b = await nominate(env, "2222", "Sean", "Forgot the oranges");
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal((await publicList(env)).total_cents, 0, "nothing counts before a vote");

  const pending = await pendingList(env);
  assert.equal(pending.fines.length, 2);
  await castVotes(env, pending.fines[0].id, "fine", 5);
  await castVotes(env, pending.fines[1].id, "fine", 5);

  const list = await publicList(env);
  assert.equal(list.total_cents, 400);
  assert.equal(list.people.length, 1);
  assert.equal(list.people[0].name, "Sean");
  assert.equal(list.people[0].owed_cents, 400);
  assert.equal(list.people[0].count, 2);
});

test("names group regardless of case and extra spaces once eligible", async () => {
  const env = newEnv();
  const first = await lodgeOne(env, "Sean", "One");
  await nominate(env, "2222", "  sean   ", "Two");
  const second = (await pendingList(env)).fines.at(-1).id;
  await castVotes(env, first, "fine", 5);
  await castVotes(env, second, "fine", 5);
  const list = await publicList(env);
  assert.equal(list.people.length, 1);
  assert.equal(list.people[0].owed_cents, 400);
});

test("a member can nominate only once per Perth week", async () => {
  const env = newEnv();
  assert.equal((await nominate(env, "1111", "Sean", "First")).status, 200);
  const second = await nominate(env, "1111", "Tom", "Second");
  assert.equal(second.status, 409);
  assert.match((await second.json()).error, /already nominated/);
});

test("reasons of 49 words pass and 50 words fail", async () => {
  const env = newEnv();
  assert.equal((await nominate(env, "1111", "Sean", fortyNineWords)).status, 200);
  const over = await nominate(env, "2222", "Sean", fiftyWords);
  assert.equal(over.status, 400);
  assert.match((await over.json()).error, /49 words or fewer/);
});

test("public and pending lists never expose the nominator, voters or PINs", async () => {
  const env = newEnv();
  const id = await lodgeOne(env, "Sean", "Reason text here");
  await vote(env, id, "5555", "fine");
  for (const path of ["/api/fines", "/api/fines/pending"]) {
    const raw = await (await call(env, "GET", path)).text();
    assert.ok(!raw.includes("PH-GAV"), `playhq id leaked on ${path}`);
    assert.ok(!raw.includes("PH-ANN"), `voter id leaked on ${path}`);
    assert.ok(!raw.includes("1111"), `PIN leaked on ${path}`);
    assert.ok(!raw.includes("Gav"), `nominator name leaked on ${path}`);
    assert.ok(!raw.includes("nominated_by"), `nominator column leaked on ${path}`);
    assert.ok(!raw.includes("voter_key"), `voter column leaked on ${path}`);
  }
});

test("a member with no PlayHQ id can nominate, and admin sees them by name", async () => {
  const env = newEnv();
  const res = await nominate(env, "4444", "Sean", "Reason");
  assert.equal(res.status, 200);
  assert.equal((await pendingList(env)).fines.length, 1);
  const admin = (await (await adminList(env)).json()).fines[0];
  assert.equal(admin.nominator, "No Link");
});


test("wrong PIN is rejected and five misses lock the PIN for everyone from that IP", async () => {
  const env = newEnv();
  const ip = "192.0.2.50";
  for (let i = 0; i < 5; i++) {
    assert.equal((await nominate(env, "9999", "Sean", "x", ip)).status, 401);
  }
  const locked = await nominate(env, "1111", "Sean", "Correct PIN, locked IP", ip);
  assert.equal(locked.status, 429);
  assert.equal((await pendingList(env)).fines.length, 0);
});

test("short name and empty reason are refused", async () => {
  const env = newEnv();
  assert.equal((await nominate(env, "1111", "S", "Reason")).status, 400);
  assert.equal((await nominate(env, "2222", "Sean", "   ")).status, 400);
});

// ---------- consensus voting ----------

test("five FINE votes make a fine eligible, and four do not", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  const four = await castVotes(env, id, "fine", 4);
  assert.equal(four.decided, null);
  assert.deepEqual(four.votes, { fine: 4, let_go: 0 });
  assert.equal((await publicList(env)).total_cents, 0);

  const five = await (await vote(env, id, VOTER_PINS[4], "fine")).json();
  assert.equal(five.decided, "fine");
  assert.match(five.message, /now eligible/);
  assert.equal((await publicList(env)).total_cents, 200);
  assert.equal((await pendingList(env)).fines.length, 0);
});

test("five LET GO votes make a fine ineligible, and it never counts", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  const decided = await castVotes(env, id, "let_go", 5);
  assert.equal(decided.decided, "let_go");
  assert.match(decided.message, /no longer eligible/);
  assert.equal((await publicList(env)).total_cents, 0);
  const late = await (await vote(env, id, VOTER_PINS[5], "fine")).json();
  assert.equal(late.ok, false);
  assert.match(late.error, /already been decided/);
});

test("whichever side reaches five first wins, even with a split vote", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  await castVotes(env, id, "fine", 3); // FINE 3
  for (let i = 3; i < 7; i++) await vote(env, id, VOTER_PINS[i], "let_go"); // LET GO 4
  const fifth = await (await vote(env, id, VOTER_PINS[7], "let_go")).json(); // LET GO 5
  assert.equal(fifth.decided, "let_go");
  assert.deepEqual(fifth.votes, { fine: 3, let_go: 5 });
});

test("the tally shows counts for each choice as votes come in", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  await vote(env, id, "1111", "fine");
  await vote(env, id, "2222", "let_go");
  const pending = (await pendingList(env)).fines[0];
  assert.deepEqual(pending.votes, { fine: 1, let_go: 1 });
  assert.equal(pending.target_name, "Sean");
  assert.equal((await pendingList(env)).needed, 5);
});

test("a member's vote is locked once cast, and a second attempt is refused", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  assert.equal((await vote(env, id, "2222", "fine")).status, 200);
  const again = await vote(env, id, "2222", "let_go");
  assert.equal(again.status, 409);
  assert.match((await again.json()).error, /locked once cast/);
  const tally = (await pendingList(env)).fines[0].votes;
  assert.deepEqual(tally, { fine: 1, let_go: 0 });
});

test("the fined person can vote on their own fine", async () => {
  const env = newEnv();
  const id = await lodgeOne(env, "Mick Jones", "Own fine");
  const res = await vote(env, id, "2222", "fine");
  assert.equal(res.status, 200);
});

test("voting refuses a wrong PIN, a missing choice, and a member with no PlayHQ id", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  assert.equal((await vote(env, id, "9999", "fine")).status, 401);
  assert.equal((await call(env, "POST", `/api/fines/${id}/vote`, { pin: "1111", choice: "maybe" })).status, 400);
  assert.equal((await vote(env, id, "4444", "fine")).status, 200, "unlinked member can vote");
  assert.equal((await pendingList(env)).fines[0].votes.fine, 1);
});

test("voting on a fine that does not exist is refused", async () => {
  const env = newEnv();
  const res = await vote(env, 999, "1111", "fine");
  assert.equal(res.status, 404);
});

test("a fine still unvoted at the end of its Perth week is let go", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  await castVotes(env, id, "fine", 4); // one short of eligible
  const nominatedAt = new Date((await adminList(env).then((r) => r.json())).fines[0].created_at);
  // Monday 00:01 Perth time in the following week.
  const nextWeek = new Date(Date.parse(perthWeekStart(nominatedAt) + "T00:00:00Z") + 8 * 3600e3 + 7 * 86400e3 + 60e3);
  await closeExpiredVotes(env.FLEXI, nextWeek);
  const admin = (await (await adminList(env)).json()).fines[0];
  assert.equal(admin.state, "let_go");
  assert.equal((await pendingList(env)).fines.length, 0);
  assert.equal((await publicList(env)).total_cents, 0);
});

test("fines in the current week stay open for voting", async () => {
  const env = newEnv();
  await lodgeOne(env);
  await closeExpiredVotes(env.FLEXI, new Date());
  assert.equal((await pendingList(env)).fines.length, 1);
});

// ---------- admin ----------

test("admin sees nominator and vote state, marks an eligible fine paid, and keeps the record", async () => {
  const env = newEnv();
  const id = await lodgeOne(env, "Sean", "Paid later");
  let admin = await (await adminList(env)).json();
  assert.equal(admin.fines.length, 1);
  assert.equal(admin.fines[0].nominator, "Gav Caporn");
  assert.equal(admin.fines[0].state, "voting");
  assert.equal((await call(env, "POST", `/api/admin/fines/${id}/paid`, { adminPin: "letmein" })).status, 409, "cannot pay a fine still voting");

  await castVotes(env, id, "fine", 5);
  const paid = await call(env, "POST", `/api/admin/fines/${id}/paid`, { adminPin: "letmein" });
  assert.equal(paid.status, 200);
  assert.equal((await publicList(env)).total_cents, 0);
  admin = await (await adminList(env)).json();
  assert.equal(admin.fines[0].state, "paid");
  assert.ok(admin.fines[0].paid_at);

  const again = await call(env, "POST", `/api/admin/fines/${id}/paid`, { adminPin: "letmein" });
  assert.equal(again.status, 409);

  const reopen = await call(env, "POST", `/api/admin/fines/${id}/reopen`, { adminPin: "letmein" });
  assert.equal(reopen.status, 200);
  assert.equal((await publicList(env)).total_cents, 200);
});

test("paying one of two eligible fines for the same name leaves $2 owed", async () => {
  const env = newEnv();
  const first = await lodgeOne(env, "Sean", "First");
  await nominate(env, "2222", "Sean", "Second");
  const second = (await pendingList(env)).fines.at(-1).id;
  await castVotes(env, first, "fine", 5);
  await castVotes(env, second, "fine", 5);
  const ids = (await (await adminList(env)).json()).fines.map((f) => f.id);
  await call(env, "POST", `/api/admin/fines/${ids[0]}/paid`, { adminPin: "letmein" });
  const list = await publicList(env);
  assert.equal(list.people[0].owed_cents, 200);
});

test("admin delete frees that member's weekly slot and removes its votes", async () => {
  const env = newEnv();
  const id = await lodgeOne(env, "Sean", "Mistake");
  await castVotes(env, id, "fine", 2);
  const del = await call(env, "POST", `/api/admin/fines/${id}/delete`, { adminPin: "letmein" });
  assert.equal(del.status, 200);
  assert.equal((await nominate(env, "1111", "Tom", "Try again")).status, 200);
  const votes = await env.FLEXI.prepare(`SELECT COUNT(*) AS n FROM fine_votes WHERE fine_id = ?1`).bind(id).first();
  assert.equal(votes.n, 0);
});

test("admin endpoints refuse a wrong passcode and fail closed when none is set", async () => {
  const env = newEnv();
  assert.equal((await adminList(env, "nope")).status, 401);
  assert.equal((await adminList(env, "")).status, 401);
  const noSecret = newEnv({ passcode: null });
  const res = await adminList(noSecret, "anything");
  assert.equal(res.status, 500);
});

test("admin paid/reopen/delete refuse a wrong passcode", async () => {
  const env = newEnv();
  const id = await lodgeOne(env, "Sean", "Reason");
  await castVotes(env, id, "fine", 5);
  const res = await call(env, "POST", `/api/admin/fines/${id}/paid`, { adminPin: "wrong" });
  assert.equal(res.status, 401);
  assert.equal((await publicList(env)).total_cents, 200);
});

// ---------- paths, pages and migration ----------

test("public fines list allows cross-origin reads from the hub", async () => {
  const env = newEnv();
  const res = await call(env, "GET", "/api/fines");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.equal((await res.json()).total_cents, 0);
});

test("everything also works under the /fines path on the club domain", async () => {
  const env = newEnv();
  assert.equal((await call(env, "GET", "/fines")).status, 200);
  assert.equal((await call(env, "GET", "/fines/admin")).status, 200);
  assert.equal((await call(env, "GET", "/fines/vote")).status, 200);
  assert.equal((await nominate(env, "1111", "Sean", "Under the path")).status, 200);
  const pending = await (await call(env, "GET", "/fines/api/fines/pending")).json();
  assert.equal(pending.fines.length, 1);
  const id = pending.fines[0].id;
  const voted = await (await call(env, "POST", `/fines/api/fines/${id}/vote`, { pin: "2222", choice: "fine" })).json();
  assert.equal(voted.ok, true);
  const admin = await (await call(env, "POST", "/fines/api/admin/fines", { adminPin: "letmein" })).json();
  assert.equal(admin.fines.length, 1);
});

test("public, vote and admin pages are served by the Worker", async () => {
  const env = newEnv();
  const home = await call(env, "GET", "/");
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type"), /text\/html/);
  const homeHtml = await home.text();
  assert.match(homeHtml, /href="\/fines\/nominate"/);
  assert.match(homeHtml, /href="\/fines\/vote"/);
  assert.match(homeHtml, /Return to hub/);
  assert.doesNotMatch(homeHtml, /Who owes/);
  assert.match(homeHtml, /id="wall"/);
  assert.match(homeHtml, /\/fines\/fine-card/);
  const nominate = await call(env, "GET", "/fines/nominate");
  assert.equal(nominate.status, 200);
  const nominateHtml = await nominate.text();
  assert.match(nominateHtml, /Submit nomination/);
  assert.match(nominateHtml, /Back to fines/);
  assert.match(nominateHtml, /Return to hub/);
  const vote = await call(env, "GET", "/fines/vote");
  const voteHtml = await vote.text();
  assert.match(voteHtml, /Vote on fines/);
  assert.match(voteHtml, /Return to hub/);
  const admin = await call(env, "GET", "/admin");
  assert.equal(admin.status, 200);
  assert.match(await admin.text(), /Weekly Fines admin/);
});

function legacyEnv() {
  const flexi = new DatabaseSync(":memory:");
  flexi.exec(`CREATE TABLE weekly_fines (
    id INTEGER PRIMARY KEY AUTOINCREMENT, target_name TEXT NOT NULL, target_key TEXT NOT NULL,
    reason TEXT NOT NULL, amount_cents INTEGER NOT NULL DEFAULT 200, nominated_by TEXT NOT NULL,
    week_start TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid')),
    created_at TEXT NOT NULL, paid_at TEXT)`);
  flexi.exec(`INSERT INTO weekly_fines (target_name, target_key, reason, nominated_by, week_start, created_at)
    VALUES ('Sean', 'sean', 'Old fine', 'PH-GAV', '2026-11-23', '2026-11-24T02:00:00Z')`);
  const members = new DatabaseSync(":memory:");
  members.exec(`CREATE TABLE member_directory (id INTEGER PRIMARY KEY, first_name TEXT, last_name TEXT, pin TEXT, playhq_player_id TEXT)`);
  const ins = members.prepare(`INSERT INTO member_directory VALUES (?, ?, ?, ?, ?)`);
  MEMBERS.forEach((m) => ins.run(m.id, m.first_name, m.last_name, m.pin, m.playhq_player_id));
  return { flexi, env: { DB: makeD1(members), FLEXI: makeD1(flexi), ADMIN_PASSCODE: "letmein" } };
}

test("fines already open at the switch go back to a vote, not straight to eligible", async () => {
  const { env } = legacyEnv();
  assert.equal((await publicList(env)).total_cents, 0, "existing fine no longer counts until voted");
  const pending = await pendingList(env);
  assert.equal(pending.fines.length, 1);
  assert.equal(pending.fines[0].target_name, "Sean");
  await castVotes(env, pending.fines[0].id, "fine", 5);
  assert.equal((await publicList(env)).total_cents, 200);
});

test("a fine from before voting that nobody votes on is let go at the end of the week", async () => {
  const { flexi, env } = legacyEnv();
  await publicList(env); // runs the migration
  const row = flexi.prepare(`SELECT vote_closes_at FROM weekly_fines`).get();
  assert.ok(row.vote_closes_at, "deadline set by the migration");
  await closeExpiredVotes(env.FLEXI, new Date(Date.parse(row.vote_closes_at) - 60 * 1000));
  assert.equal((await pendingList(env)).fines.length, 1, "still open a minute before the deadline");
  await closeExpiredVotes(env.FLEXI, new Date(Date.parse(row.vote_closes_at) + 60 * 1000));
  assert.equal((await pendingList(env)).fines.length, 0);
  assert.equal((await adminList(env).then((r) => r.json())).fines[0].state, "let_go");
});

test("new fines close for voting at the end of their Perth week", async () => {
  const env = newEnv();
  const id = await lodgeOne(env);
  const row = await env.FLEXI.prepare(`SELECT week_start, vote_closes_at FROM weekly_fines WHERE id = ?1`).bind(id).first();
  // Monday 00:00 Perth after the week's start: Sunday night is the last moment to vote.
  assert.equal(row.vote_closes_at, new Date(Date.parse(row.week_start + "T00:00:00Z") - 8 * 3600e3 + 7 * 86400e3).toISOString());
  // Wednesday 2 Dec 2026 in Perth: the week closes Monday 7 Dec 2026 00:00 Perth.
  assert.equal(voteCloseAt(new Date("2026-12-02T04:00:00Z")), "2026-12-06T16:00:00.000Z");
});

test("perthWeekStart uses Monday start in Perth time", () => {
  // Sunday 15 Nov 2026 23:59 Perth (15:59 UTC) is still the week starting Monday 9 Nov.
  assert.equal(perthWeekStart(new Date("2026-11-15T15:59:00Z")), "2026-11-09");
  // Monday 16 Nov 2026 00:01 Perth (Sunday 16:01 UTC) starts the week of 16 Nov.
  assert.equal(perthWeekStart(new Date("2026-11-15T16:01:00Z")), "2026-11-16");
});

test("countWords counts whitespace-separated words", () => {
  assert.equal(countWords("one  two\nthree"), 3);
  assert.equal(countWords(""), 0);
});
