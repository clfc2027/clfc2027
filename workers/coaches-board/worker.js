import { passcodeState, constantTimeEqual } from "../../shared/auth.js";
import { CSS } from "./styles.js";
import { JS } from "./client.js";

var POSITIONS = [
  { id: "FULL_BACK", label: "Full Back", short: "FB", x: 50, y: 7, line: "back" },
  { id: "BACK_POCKET_L", label: "Back Pocket", short: "BP", x: 26, y: 15, line: "back" },
  { id: "BACK_POCKET_R", label: "Back Pocket", short: "BP", x: 74, y: 15, line: "back" },
  { id: "BACK_FLANK_L", label: "Back Flank", short: "BF", x: 16, y: 26, line: "back" },
  { id: "CENTRE_HALF_BACK", label: "Centre Half Back", short: "CHB", x: 50, y: 24, line: "back" },
  { id: "BACK_FLANK_R", label: "Back Flank", short: "BF", x: 84, y: 26, line: "back" },
  { id: "WING_L", label: "Wing", short: "W", x: 10, y: 44, line: "mid" },
  { id: "RUCK", label: "Ruck", short: "RK", x: 41, y: 39, line: "mid" },
  { id: "RUCK_ROVER", label: "Ruck Rover", short: "RR", x: 59, y: 39, line: "mid" },
  { id: "CENTRE", label: "Centre", short: "C", x: 41, y: 51, line: "mid" },
  { id: "ROVER", label: "Rover", short: "ROV", x: 59, y: 51, line: "mid" },
  { id: "WING_R", label: "Wing", short: "W", x: 90, y: 44, line: "mid" },
  { id: "FORWARD_FLANK_L", label: "Forward Flank", short: "FF-L", x: 16, y: 69, line: "forward" },
  { id: "CENTRE_HALF_FORWARD", label: "Centre Half Forward", short: "CHF", x: 50, y: 71, line: "forward" },
  { id: "FORWARD_FLANK_R", label: "Forward Flank", short: "FF-R", x: 84, y: 69, line: "forward" },
  { id: "FORWARD_POCKET_L", label: "Forward Pocket", short: "FP", x: 26, y: 84, line: "forward" },
  { id: "FULL_FORWARD", label: "Full Forward", short: "FF", x: 50, y: 92, line: "forward" },
  { id: "FORWARD_POCKET_R", label: "Forward Pocket", short: "FP", x: 74, y: 84, line: "forward" }
];
var INTERCHANGE_COUNT = 4;
var HUB_URL = "https://cockburnlakes.com/";
// The four boards. They live in this Worker's own tables, so they exist before any PlayHQ sync.
var BOARD_GRADES = [
  { id: "league", grade_name: "B Grade", sort_order: 1 },
  { id: "reserves", grade_name: "B Reserves", sort_order: 2 },
  { id: "colts", grade_name: "Colts", sort_order: 3 },
  { id: "thirds", grade_name: "Thirds", sort_order: 4 }
];
// 2026 compare: each board reads last year's team from PlayHQ on request. Nothing is copied from the main database.
var COMPARE_YEAR = 2026;
var COMPARE_TEAMS = {
  league: { name: "Cockburn Lakes (B)", playhq_team_id: "046b90e4-54e4-4bf7-af9f-955b8ae7981e" },
  reserves: { name: "Cockburn Lakes (BR)", playhq_team_id: "5bf15ff7-0818-4082-9177-d88d822a99fc" },
  colts: { name: "Cockburn Lakes (DBC)", playhq_team_id: "a95954ed-ff52-4e15-82a3-80a9417d2a32" },
  thirds: { name: "Cockburn Lakes (E2S)", playhq_team_id: "696edf4b-d7e4-44bc-ae14-129cb746fc25" }
};
var PIN_MAX_FAILS = 5;
var PIN_LOCK_MINUTES = 15;
var boardReady = false;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*"
    }
  });
}
function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" }
  });
}
function requireAdmin(request, env) {
  const supplied = request.headers.get("x-admin-passcode") || request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  const state = passcodeState(supplied, env); // shared/auth.js
  if (state === "not-set") {
    // Fail closed: a missing secret must never mean open access.
    const err = new Error("Admin passcode is not set up on the server");
    err.status = 500;
    throw err;
  }
  if (state !== "ok") {
    const err = new Error("Unauthorised");
    err.status = 401;
    throw err;
  }
}


async function searchPlayers(db, search) {
  if (search.length < 2) return { players: [] };
  const like = `%${search.toLowerCase()}%`;
  const { results } = await db.prepare(
    `SELECT id AS member_id, first_name, last_name, playhq_player_id
       FROM member_directory
       WHERE role = 'player'
         AND (LOWER(first_name || ' ' || last_name) LIKE ?1 OR LOWER(last_name) LIKE ?1)
       ORDER BY last_name, first_name
       LIMIT 8`
  ).bind(like).all();
  const players = [];
  for (const p of results) {
    let jumper = null;
    if (p.playhq_player_id) {
      const row = await db.prepare(
        `SELECT player_number FROM team_sheet_players
           WHERE playhq_player_id = ?1 AND player_number IS NOT NULL AND player_number != ''
           ORDER BY fetched_at DESC LIMIT 1`
      ).bind(p.playhq_player_id).first();
      jumper = row?.player_number ?? null;
    }
    players.push({
      member_id: p.member_id,
      name: `${p.first_name} ${p.last_name}`,
      last_name: p.last_name,
      playhq_player_id: p.playhq_player_id,
      jumper
    });
  }
  return { players };
}


function httpError(message, status) {
  return Object.assign(new Error(message), { status });
}

function hexOf(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Creates the board tables on first use and seeds the four grades.
async function ensureBoard(db) {
  if (boardReady) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS board_grades (
       id TEXT PRIMARY KEY,
       grade_name TEXT NOT NULL,
       sort_order INTEGER NOT NULL
     )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS board_selections (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       grade_id TEXT NOT NULL REFERENCES board_grades(id),
       round_name TEXT NOT NULL,
       opponent_name TEXT,
       match_date TEXT,
       venue_name TEXT,
       status TEXT DEFAULT 'saved',
       updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
       UNIQUE(grade_id, round_name)
     )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS board_selection_players (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       selection_id INTEGER NOT NULL REFERENCES board_selections(id) ON DELETE CASCADE,
       slot TEXT NOT NULL,
       slot_type TEXT NOT NULL DEFAULT 'field',
       slot_order INTEGER DEFAULT 0,
       member_id INTEGER,
       playhq_player_id TEXT,
       player_name TEXT NOT NULL,
       player_number TEXT,
       UNIQUE(selection_id, slot)
     )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS board_pin_state (
       id INTEGER PRIMARY KEY CHECK (id = 1),
       failed_attempts INTEGER NOT NULL DEFAULT 0,
       locked_until TEXT
     )`
  ).run();
  await db.prepare(`INSERT OR IGNORE INTO board_pin_state (id, failed_attempts) VALUES (1, 0)`).run();
  for (const g of BOARD_GRADES) {
    await db.prepare(
      `INSERT OR IGNORE INTO board_grades (id, grade_name, sort_order) VALUES (?1, ?2, ?3)`
    ).bind(g.id, g.grade_name, g.sort_order).run();
  }
  // Game time was added after the first release; add it to existing databases once.
  try {
    await db.prepare(`ALTER TABLE board_selections ADD COLUMN match_time TEXT`).run();
  } catch (e) {
    if (!/duplicate column/i.test(e.message)) throw e;
  }
  boardReady = true;
}

async function assertGrade(db, gradeId) {
  await ensureBoard(db);
  const row = await db.prepare(`SELECT id, grade_name FROM board_grades WHERE id = ?1`).bind(gradeId || "").first();
  if (!row) throw httpError("Unknown grade", 404);
  return row;
}

// Board access. Each board PIN is the member's own PIN in member_directory.
// Gavin Caporn (member 55) is the admin master override: every board, every grade.
// Coaches see only the grades listed here, keyed by member id.
var ADMIN_MEMBER_ID = 55;
var COACH_GRADES = {
  87: ["thirds"],    // Jeremy Dowsett
  59: ["reserves"],  // Heath Thorpe
  129: ["reserves"], // Ryan Austin
  185: ["colts"],    // Ernie Brackin
  198: ["league"]    // Tully Misich
};

// Checks a board PIN. Returns { admin, grades }: grades is null for admin, otherwise the grade ids the PIN may open.
// Fails closed: a PIN that matches no admin or listed coach is refused.
async function verifyBoardPin(env, db, pin) {
  await ensureBoard(db);
  const row = await db.prepare(`SELECT failed_attempts, locked_until FROM board_pin_state WHERE id = 1`).first();
  if (row.locked_until && new Date(row.locked_until) > new Date()) {
    throw httpError("Too many wrong PINs. Try again in a few minutes.", 429);
  }
  const given = typeof pin === "string" ? pin : "";
  const members = given
    ? ((await env.DB.prepare(`SELECT id, role FROM member_directory WHERE pin = ?1`).bind(given).all()).results || [])
    : [];
  let access = null;
  if (members.some((m) => m.id === ADMIN_MEMBER_ID)) {
    access = { admin: true, grades: null };
  } else {
    const coach = members.find((m) => m.role === "coach" && COACH_GRADES[m.id]);
    if (coach) access = { admin: false, grades: COACH_GRADES[coach.id] };
  }
  if (access) {
    await db.prepare(`UPDATE board_pin_state SET failed_attempts = 0, locked_until = NULL WHERE id = 1`).run();
    return access;
  }
  const fails = row.failed_attempts + 1;
  if (fails >= PIN_MAX_FAILS) {
    const until = new Date(Date.now() + PIN_LOCK_MINUTES * 60000).toISOString();
    await db.prepare(`UPDATE board_pin_state SET failed_attempts = 0, locked_until = ?1 WHERE id = 1`).bind(until).run();
  } else {
    await db.prepare(`UPDATE board_pin_state SET failed_attempts = ?1 WHERE id = 1`).bind(fails).run();
  }
  throw httpError("Wrong PIN", 401);
}

// Every coach-facing read and write checks the grade exists, the PIN, and that the PIN may open this grade.
async function requireCoach(request, env, gradeId) {
  if (!gradeId) throw httpError("grade_id is required", 400);
  await assertGrade(env.FLEXI, gradeId);
  const access = await verifyBoardPin(env, env.FLEXI, request.headers.get("x-coach-pin") || "");
  if (access.grades && !access.grades.includes(String(gradeId))) {
    throw httpError("This PIN cannot open that grade", 403);
  }
}

async function getGrades(db) {
  await ensureBoard(db);
  const { results } = await db.prepare(
    `SELECT id AS grade_id, grade_name FROM board_grades ORDER BY sort_order`
  ).all();
  return { grades: results };
}

// Club team names on PlayHQ, used to find each grade's team in the latest season.
var BOARD_TEAM_NAMES = {
  league: "Cockburn Lakes (B)",
  reserves: "Cockburn Lakes (BR)",
  colts: "Cockburn Lakes (DBC)",
  thirds: "Cockburn Lakes (E2S)"
};
// PlayHQ round names become the board's round numbers: "Round 8" -> "8", "Finals Round 1" -> "Finals 1".
function boardRoundName(raw) {
  return String(raw || "").trim().replace(/^Round\s+/i, "");
}
// The season's fixtures for this grade, as written by the admin's PlayHQ sync (teams, seasons and fixtures tables).
async function getSeasonRounds(db, gradeId) {
  const teamName = BOARD_TEAM_NAMES[gradeId];
  if (!teamName) return [];
  try {
    const { results } = await db.prepare(
      `SELECT f.round_name, f.opponent_name, f.game_date, f.game_time, f.venue_name
         FROM fixtures f
         JOIN teams t ON t.id = f.team_id
         JOIN seasons s ON s.id = t.season_id
        WHERE t.team_name = ?1 AND s.season_year = (SELECT MAX(season_year) FROM seasons)
        ORDER BY f.game_date ASC`
    ).bind(teamName).all();
    return results.map((r) => ({
      round_name: boardRoundName(r.round_name),
      opponent_name: r.opponent_name || null,
      match_date: r.game_date || null,
      match_time: r.game_time || null,
      venue_name: String(r.venue_name || "").trim() || null
    }));
  } catch (e) {
    if (/no such (table|column)/i.test(e.message)) return [];
    throw e;
  }
}
// Season fixtures when the admin sync has them; otherwise the rounds already saved on this board.
async function getRounds(db, flexi, gradeId) {
  const season = await getSeasonRounds(db, gradeId);
  if (season.length) return { rounds: season, source: "season" };
  return getSavedRounds(flexi, gradeId);
}

// Round names already used on this grade's board, so a coach can reuse a round's opponent and ground.
async function getSavedRounds(db, gradeId) {
  const { results } = await db.prepare(
    `SELECT round_name, opponent_name, match_date, match_time, venue_name
       FROM board_selections WHERE grade_id = ?1
       ORDER BY updated_at DESC LIMIT 40`
  ).bind(gradeId).all();
  return { rounds: results };
}

async function loadSelection(db, gradeId, round) {
  const selection = await db.prepare(
    `SELECT id, grade_id, round_name, opponent_name, match_date, match_time, venue_name, status
       FROM board_selections WHERE grade_id = ?1 AND round_name = ?2`
  ).bind(gradeId, round).first();
  if (!selection) return { selection: null, positions: {}, interchange: [] };
  const { results: players } = await db.prepare(
    `SELECT slot, slot_type, slot_order, member_id, playhq_player_id, player_name, player_number
       FROM board_selection_players WHERE selection_id = ?1`
  ).bind(selection.id).all();
  const positions = {};
  const interchange = [];
  for (const p of players) {
    const card = {
      member_id: p.member_id,
      playhq_player_id: p.playhq_player_id,
      name: p.player_name,
      jumper: p.player_number
    };
    if (p.slot_type === "interchange") interchange[p.slot_order] = card;
    else positions[p.slot] = card;
  }
  return { selection, positions, interchange: interchange.filter(Boolean) };
}

async function saveSelection(db, payload) {
  const { grade_id, round_name, opponent_name, match_date, match_time, venue_name, status, positions, interchange } = payload;
  if (!grade_id || !round_name) throw httpError("grade_id and round_name are required", 400);
  await assertGrade(db, grade_id);
  const allIds = [
    ...Object.values(positions || {}).map((p) => p?.member_id).filter(Boolean),
    ...(interchange || []).map((p) => p?.member_id).filter(Boolean)
  ];
  const dupes = allIds.filter((id, i) => allIds.indexOf(id) !== i);
  if (dupes.length) throw httpError("A player has been selected more than once", 409);

  const existing = await db.prepare(
    `SELECT id FROM board_selections WHERE grade_id = ?1 AND round_name = ?2`
  ).bind(grade_id, round_name).first();
  let selectionId;
  if (existing) {
    selectionId = existing.id;
    await db.prepare(
      `UPDATE board_selections SET opponent_name = ?1, match_date = ?2, venue_name = ?3, status = ?4, match_time = ?5, updated_at = CURRENT_TIMESTAMP WHERE id = ?6`
    ).bind(opponent_name || null, match_date || null, venue_name || null, status || "saved", match_time || null, selectionId).run();
    await db.prepare(`DELETE FROM board_selection_players WHERE selection_id = ?1`).bind(selectionId).run();
  } else {
    const result = await db.prepare(
      `INSERT INTO board_selections (grade_id, round_name, opponent_name, match_date, venue_name, status, match_time)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
    ).bind(grade_id, round_name, opponent_name || null, match_date || null, venue_name || null, status || "saved", match_time || null).run();
    selectionId = result.meta.last_row_id;
  }
  const inserts = [];
  for (const [slot, card] of Object.entries(positions || {})) {
    if (!card) continue;
    inserts.push(
      db.prepare(
        `INSERT INTO board_selection_players (selection_id, slot, slot_type, slot_order, member_id, playhq_player_id, player_name, player_number)
           VALUES (?1, ?2, 'field', 0, ?3, ?4, ?5, ?6)`
      ).bind(selectionId, slot, card.member_id || null, card.playhq_player_id || null, card.name, card.jumper || null)
    );
  }
  (interchange || []).forEach((card, i) => {
    if (!card) return;
    inserts.push(
      db.prepare(
        `INSERT INTO board_selection_players (selection_id, slot, slot_type, slot_order, member_id, playhq_player_id, player_name, player_number)
           VALUES (?1, ?2, 'interchange', ?3, ?4, ?5, ?6, ?7)`
      ).bind(selectionId, `INTERCHANGE_${i}`, i, card.member_id || null, card.playhq_player_id || null, card.name, card.jumper || null)
    );
  });
  if (inserts.length) await db.batch(inserts);
  return { ok: true, selection_id: selectionId };
}

async function deleteSelection(db, gradeId, round) {
  const existing = await db.prepare(
    `SELECT id FROM board_selections WHERE grade_id = ?1 AND round_name = ?2`
  ).bind(gradeId, round).first();
  if (!existing) return { ok: true, deleted: false };
  await db.prepare(`DELETE FROM board_selection_players WHERE selection_id = ?1`).bind(existing.id).run();
  await db.prepare(`DELETE FROM board_selections WHERE id = ?1`).bind(existing.id).run();
  return { ok: true, deleted: true };
}

// Public read for the grade pages: the saved team names only, never PINs or member IDs.
// The most recently saved round for a grade. Public, names and jumpers only.
async function getLatestPublished(db, gradeId) {
  const grade = await assertGrade(db, gradeId);
  const latest = await db.prepare(
    `SELECT round_name FROM board_selections WHERE grade_id = ?1 ORDER BY updated_at DESC, id DESC LIMIT 1`
  ).bind(gradeId).first();
  if (!latest) return { grade_id: gradeId, grade_name: grade.grade_name, round_name: null, selection: null, positions: {}, interchange: [] };
  return getPublished(db, gradeId, latest.round_name);
}
// ---------- Game day duties, public read (names only; written by the admin Worker) ----------
var DUTY_SEASON_PUBLIC = 2027;
var DUTY_PUBLIC_GRADES = [
  { key: "colts", label: "Colts" },
  { key: "reserves", label: "Reserves" },
  { key: "league", label: "League" },
  { key: "thirds", label: "Thirds" }
];
var DUTY_PUBLIC_TASKS = [
  { key: "WATER_1H", label: "Water 1st Half" },
  { key: "WATER_2H", label: "Water 2nd Half" },
  { key: "JUMPERS", label: "Jumpers" },
  { key: "SCOREBOARD", label: "Scoreboard" },
  { key: "CHANGEROOM", label: "Changeroom Sweep" }
];
// Newest round with duties saved for the season. Returns null once a newer team sheet has been
// saved on the board: each new round starts with an empty duty list until the admin allocates it.
async function latestDutyRound(flexi) {
  let latest = null;
  try {
    latest = await flexi.prepare(
      `SELECT round_name FROM game_day_allocations WHERE season_year = ?1
        ORDER BY CAST(round_name AS INTEGER) DESC, round_name DESC LIMIT 1`
    ).bind(DUTY_SEASON_PUBLIC).first();
  } catch (e) {
    if (/no such table/i.test(e.message)) return null;
    throw e;
  }
  if (!latest) return null;
  const teamRound = await flexi.prepare(
    `SELECT round_name FROM board_selections ORDER BY CAST(round_name AS INTEGER) DESC, round_name DESC LIMIT 1`
  ).first();
  if (teamRound && Number(teamRound.round_name) > Number(latest.round_name)) return null;
  return latest;
}
// Latest round with duties saved for the season, with every grade's names for each duty.
// Returns an empty result if the duty tables have never been created or a newer team sheet exists.
async function getLatestDuties(flexi) {
  const empty = { season: DUTY_SEASON_PUBLIC, round: null, venue: null, grades: [] };
  try {
    const latest = await latestDutyRound(flexi);
    if (!latest) return empty;
    const round = latest.round_name;
    const type = await flexi.prepare(
      `SELECT venue_type FROM game_day_round_type WHERE season_year = ?1 AND round_name = ?2`
    ).bind(DUTY_SEASON_PUBLIC, round).first();
    const { results } = await flexi.prepare(
      `SELECT grade, task_key, slot, player_name FROM game_day_allocations
        WHERE season_year = ?1 AND round_name = ?2 ORDER BY grade, task_key, slot`
    ).bind(DUTY_SEASON_PUBLIC, round).all();
    const grades = DUTY_PUBLIC_GRADES.map((g) => ({
      key: g.key,
      label: g.label,
      tasks: DUTY_PUBLIC_TASKS.map((t) => ({
        key: t.key,
        label: t.label,
        names: results
          .filter((r) => r.grade === g.key && r.task_key === t.key)
          .map((r) => r.player_name)
      })).filter((t) => t.names.length > 0)
    }));
    return { season: DUTY_SEASON_PUBLIC, round, venue: type ? type.venue_type : null, grades };
  } catch (e) {
    if (/no such table/i.test(e.message)) return empty;
    throw e;
  }
}

// ---------- Spin & Win (hidden wheel on the hub; signed-in members only) ----------
// The wheel holds every name in member_directory that has not yet been spun out. Only names and ids
// leave this code: no PINs, roles or other fields. spin_eliminated (FLEXI) is the shared board, so a
// name spun out here is gone for everyone.
async function ensureSpinTable(flexi) {
  await flexi.prepare(
    `CREATE TABLE IF NOT EXISTS spin_eliminated (member_id INTEGER PRIMARY KEY, eliminated_at TEXT NOT NULL)`
  ).run();
}

async function spinRemaining(env) {
  await ensureSpinTable(env.FLEXI);
  // The wheel holds everyone who checked in at training this week (Monday to Sunday, Perth time) and has not been spun out yet.
  const perthNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const daysSinceMonday = (perthNow.getUTCDay() + 6) % 7;
  const weekStart = new Date(perthNow.getTime() - daysSinceMonday * 86400000).toISOString().slice(0, 10);
  const { results: attended } = await env.FLEXI.prepare(`SELECT DISTINCT member_id FROM training_checkins WHERE session_date >= ?1`).bind(weekStart).all();
  const onList = new Set(attended.map((r) => r.member_id));
  const { results: members } = await env.DB.prepare(
    `SELECT id, first_name, last_name FROM member_directory ORDER BY last_name, first_name, id`
  ).all();
  const { results: out } = await env.FLEXI.prepare(`SELECT member_id FROM spin_eliminated`).all();
  const gone = new Set(out.map((r) => r.member_id));
  return members
    .filter((m) => onList.has(m.id) && !gone.has(m.id))
    .map((m) => ({ id: m.id, name: ((m.first_name || "") + " " + (m.last_name || "")).trim() }));
}

function spinRandomIndex(n) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % n;
}

// Picks a random remaining name and records it as spun out. The insert is conditional, so two
// spins at the same moment cannot both claim the same name; a clash simply picks again.
async function spinWheel(env) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const remaining = await spinRemaining(env);
    if (remaining.length === 1) throw httpError("The last name on the wheel is rewarded. The wheel is frozen until it is reset.", 409);
    if (!remaining.length) throw httpError("Everyone has had their spin.", 409);
    const pick = remaining[spinRandomIndex(remaining.length)];
    const res = await env.FLEXI.prepare(
      `INSERT OR IGNORE INTO spin_eliminated (member_id, eliminated_at) VALUES (?1, ?2)`
    ).bind(pick.id, new Date().toISOString()).run();
    if (res.meta && res.meta.changes === 1) {
      return { winner: pick, remaining: remaining.length - 1 };
    }
  }
  throw httpError("The wheel is busy. Try again.", 409);
}

// ---------- Change PIN (public; a member proves their current PIN, then picks a new one) ----------
// The new PIN is written to the member's own row (member_directory.id), so their name, duties and
// history stay attached to them. Wrong current PINs share the duty-check per-IP limit.
// The log records who changed their PIN and when. It never stores either PIN value.
async function changePinByMember(request, env) {
  let body = {};
  try { body = await request.json(); } catch (e) { body = {}; }
  const currentPin = typeof body.currentPin === "string" ? body.currentPin.trim() : "";
  const newPin = typeof body.newPin === "string" ? body.newPin.trim() : "";
  if (!/^\d{4}$/.test(currentPin) || !/^\d{4}$/.test(newPin)) throw httpError("PINs must be 4 digits.", 400);
  if (currentPin === newPin) throw httpError("Choose a PIN different from your current one.", 400);

  const flexi = env.FLEXI;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  await flexi.prepare(
    `CREATE TABLE IF NOT EXISTS duty_pin_attempts (ip TEXT PRIMARY KEY, fails INTEGER NOT NULL, window_start TEXT NOT NULL)`
  ).run();
  const att = await flexi.prepare(`SELECT fails, window_start FROM duty_pin_attempts WHERE ip = ?1`).bind(ip).first();
  const now = Date.now();
  const inWindow = !!att && now - Date.parse(att.window_start) < DUTY_CHECK_WINDOW_MS;
  if (inWindow && att.fails >= DUTY_CHECK_MAX_FAILS) {
    throw httpError("Too many attempts. Try again in 15 minutes.", 429);
  }

  const member = await env.DB.prepare(
    `SELECT id, first_name, last_name FROM member_directory WHERE pin = ?1`
  ).bind(currentPin).first();
  if (!member) {
    const fails = inWindow ? att.fails + 1 : 1;
    const start = inWindow ? att.window_start : new Date(now).toISOString();
    await flexi.prepare(
      `INSERT INTO duty_pin_attempts (ip, fails, window_start) VALUES (?1, ?2, ?3)
         ON CONFLICT (ip) DO UPDATE SET fails = ?2, window_start = ?3`
    ).bind(ip, fails, start).run();
    throw httpError("Current PIN not recognised.", 401);
  }
  await flexi.prepare(`DELETE FROM duty_pin_attempts WHERE ip = ?1`).bind(ip).run();

  // A PIN must identify one person, so the new one cannot belong to anyone else.
  const taken = await env.DB.prepare(
    `SELECT id FROM member_directory WHERE pin = ?1 AND id <> ?2`
  ).bind(newPin, member.id).first();
  if (taken) throw httpError("That PIN is already in use. Choose another.", 409);

  await env.DB.prepare(`UPDATE member_directory SET pin = ?1 WHERE id = ?2`).bind(newPin, member.id).run();

  const name = (member.first_name + " " + member.last_name).trim();
  await flexi.prepare(
    `CREATE TABLE IF NOT EXISTS pin_change_log (id INTEGER PRIMARY KEY AUTOINCREMENT, member_id INTEGER NOT NULL, member_name TEXT NOT NULL, changed_at TEXT NOT NULL, ip TEXT NOT NULL)`
  ).run();
  await flexi.prepare(
    `INSERT INTO pin_change_log (member_id, member_name, changed_at, ip) VALUES (?1, ?2, ?3, ?4)`
  ).bind(member.id, name, new Date(now).toISOString(), ip).run();
  return { ok: true, name: name };
}

// ---------- Game day duty checker (public; a member enters their PIN) ----------
var DUTY_CHECK_MAX_FAILS = 10;
var DUTY_CHECK_WINDOW_MS = 15 * 60 * 1000;

// Member PIN -> their duties in the newest round with duties saved. Wrong PINs are counted per IP
// and blocked for 15 minutes after 10 misses, so the PIN space cannot be walked to list names.
async function checkDutiesByPin(request, env) {
  let body = {};
  try { body = await request.json(); } catch (e) { body = {}; }
  const pin = typeof body.pin === "string" ? body.pin.trim() : "";
  if (!/^\d{4}$/.test(pin)) throw httpError("Enter your 4-digit PIN.", 400);

  const flexi = env.FLEXI;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  await flexi.prepare(
    `CREATE TABLE IF NOT EXISTS duty_pin_attempts (ip TEXT PRIMARY KEY, fails INTEGER NOT NULL, window_start TEXT NOT NULL)`
  ).run();
  const att = await flexi.prepare(`SELECT fails, window_start FROM duty_pin_attempts WHERE ip = ?1`).bind(ip).first();
  const now = Date.now();
  const inWindow = !!att && now - Date.parse(att.window_start) < DUTY_CHECK_WINDOW_MS;
  if (inWindow && att.fails >= DUTY_CHECK_MAX_FAILS) {
    throw httpError("Too many attempts. Try again in 15 minutes.", 429);
  }

  const member = await env.DB.prepare(
    `SELECT id, first_name, last_name FROM member_directory WHERE pin = ?1`
  ).bind(pin).first();
  if (!member) {
    const fails = inWindow ? att.fails + 1 : 1;
    const start = inWindow ? att.window_start : new Date(now).toISOString();
    await flexi.prepare(
      `INSERT INTO duty_pin_attempts (ip, fails, window_start) VALUES (?1, ?2, ?3)
         ON CONFLICT (ip) DO UPDATE SET fails = ?2, window_start = ?3`
    ).bind(ip, fails, start).run();
    throw httpError("PIN not recognised.", 401);
  }
  await flexi.prepare(`DELETE FROM duty_pin_attempts WHERE ip = ?1`).bind(ip).run();

  const name = (member.first_name + " " + member.last_name).trim();
  const gradeLabel = {};
  DUTY_PUBLIC_GRADES.forEach((g) => { gradeLabel[g.key] = g.label; });
  const taskLabel = {};
  DUTY_PUBLIC_TASKS.forEach((t) => { taskLabel[t.key] = t.label; });

  // Named grades: the newest team sheet on the board is "this week", whether or not duties are out.
  let named = [];
  let teamRound = null;
  try {
    const teamRow = await flexi.prepare(
      `SELECT round_name FROM board_selections ORDER BY CAST(round_name AS INTEGER) DESC, round_name DESC LIMIT 1`
    ).first();
    teamRound = teamRow ? teamRow.round_name : null;
    if (teamRound) {
      const { results: boardRows } = await flexi.prepare(
        `SELECT DISTINCT s.grade_id FROM board_selection_players p
           JOIN board_selections s ON s.id = p.selection_id
          WHERE s.round_name = ?1 AND p.member_id = ?2`
      ).bind(teamRound, member.id).all();
      const ids = boardRows.map((r) => r.grade_id);
      named = DUTY_PUBLIC_GRADES.filter((g) => ids.includes(g.key)).map((g) => g.label);
    }
  } catch (e) {
    if (!/no such table/i.test(e.message)) throw e;
  }

  // Duties are shown once they are allocated for the newest round with duties.
  const latest = await latestDutyRound(flexi);
  const dutiesOut = !!latest;
  let duties = [];
  if (dutiesOut) {
    const { results } = await flexi.prepare(
      `SELECT grade, task_key FROM game_day_allocations
        WHERE season_year = ?1 AND round_name = ?2 AND member_id = ?3
        ORDER BY grade, task_key, slot`
    ).bind(DUTY_SEASON_PUBLIC, latest.round_name, member.id).all();
    duties = results.map((r) => ({
      grade: gradeLabel[r.grade] || r.grade,
      duty: taskLabel[r.task_key] || r.task_key
    }));
  }
  return { ok: true, name, round: teamRound, named, dutiesOut, duties };
}

// Display rule: the surname only. If two or more players on the same board share a surname,
// every one of them shows the first name with the surname.
function surnameOf(full) {
  const p = String(full || "").trim().split(/\s+/);
  return p[p.length - 1] || "";
}
function firstNameOf(full) {
  const p = String(full || "").trim().split(/\s+/);
  return p.length > 1 ? p.slice(0, -1).join(" ") : "";
}
function displayNames(names) {
  const counts = {};
  for (const n of names) {
    const key = surnameOf(n).toLowerCase();
    counts[key] = (counts[key] || 0) + 1;
  }
  return names.map((n) => {
    const s = surnameOf(n);
    const f = firstNameOf(n);
    return counts[s.toLowerCase()] > 1 && f ? f + " " + s : s;
  });
}
async function getPublished(db, gradeId, round) {
  if (!gradeId || !round) throw httpError("grade_id and round are required", 400);
  const grade = await assertGrade(db, gradeId);
  const data = await loadSelection(db, gradeId, round);
  const cards = [...Object.values(data.positions), ...data.interchange].filter(Boolean);
  const shown = displayNames(cards.map((c) => c.name));
  const label = new Map(cards.map((c, i) => [c, shown[i]]));
  const strip = (card) => (card ? { name: label.get(card) || card.name, jumper: card.jumper || null } : null);
  const positions = {};
  for (const [slot, card] of Object.entries(data.positions)) positions[slot] = strip(card);
  return {
    grade_id: gradeId,
    grade_name: grade.grade_name,
    round_name: round,
    selection: data.selection
      ? {
          round_name: round,
          opponent_name: data.selection.opponent_name,
          match_date: data.selection.match_date,
          venue_name: data.selection.venue_name,
          status: data.selection.status
        }
      : null,
    positions,
    interchange: data.interchange.map(strip)
  };
}

// ---------- 2026 compare (PlayHQ on request, stored in clfc2026-flexi) ----------
var PLAYHQ_BASE = "https://api.playhq.com";
var compareReady = false;
async function ensureCompareTables(db) {
  if (compareReady) return;
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS compare_fixtures (
       playhq_game_id TEXT PRIMARY KEY,
       team_key TEXT NOT NULL,
       round_name TEXT,
       opponent_name TEXT,
       game_date TEXT,
       venue_name TEXT,
       status TEXT,
       fetched_at TEXT DEFAULT CURRENT_TIMESTAMP
     )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS compare_results (
       game_id TEXT PRIMARY KEY,
       outcome TEXT,
       our_name TEXT, our_goals INTEGER, our_behinds INTEGER, our_score INTEGER,
       opp_name TEXT, opp_goals INTEGER, opp_behinds INTEGER, opp_score INTEGER,
       opp_players TEXT,
       synced_at TEXT DEFAULT CURRENT_TIMESTAMP
     )`
  ).run();
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS compare_sheets (
       game_id TEXT PRIMARY KEY,
       player_count INTEGER NOT NULL,
       players TEXT NOT NULL,
       synced_at TEXT DEFAULT CURRENT_TIMESTAMP
     )`
  ).run();
  compareReady = true;
}
function compareTeamFor(gradeId) {
  const team = COMPARE_TEAMS[gradeId];
  if (!team) throw httpError("No 2026 team is set up for this board", 404);
  return team;
}
function needApiKey(apiKey) {
  if (!apiKey) throw httpError("PLAYHQ_API_KEY secret is not set on the coaches-board worker", 503);
}
async function playhq(endpoint, apiKey, version = "v1") {
  const res = await fetch(`${PLAYHQ_BASE}/${version}${endpoint}`, {
    headers: { "x-api-key": apiKey, "x-phq-tenant": "afl", "Accept": "application/json" }
  });
  if (!res.ok) throw httpError(`PlayHQ ${res.status}: ${res.statusText}`, 502);
  return res.json();
}
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// Reads the 2026 fixture feed from PlayHQ and stores the games. Each request writes what it fetched.
async function fetchCompareFixtures(db, apiKey, gradeId) {
  needApiKey(apiKey);
  await ensureCompareTables(db);
  const team = compareTeamFor(gradeId);
  const data = await playhq(`/teams/${team.playhq_team_id}/fixture`, apiKey);
  const fixtures = (data.data || []).filter((f) => f.round?.name);
  const stmts = fixtures.map((f) => {
    const opponent = f.competitors?.find((c) => c.id !== team.playhq_team_id);
    return db.prepare(
      `INSERT INTO compare_fixtures (playhq_game_id, team_key, round_name, opponent_name, game_date, venue_name, status, fetched_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, CURRENT_TIMESTAMP)
       ON CONFLICT(playhq_game_id) DO UPDATE SET team_key = excluded.team_key, round_name = excluded.round_name,
         opponent_name = excluded.opponent_name, game_date = excluded.game_date, venue_name = excluded.venue_name,
         status = excluded.status, fetched_at = CURRENT_TIMESTAMP`
    ).bind(f.id, gradeId, f.round.name, opponent?.name || null, f.schedule?.date || null, f.venue?.name || null, f.status || null);
  });
  if (stmts.length) await db.batch(stmts);
  return { team, fixtures, opponentOf: (f) => f.competitors?.find((c) => c.id !== team.playhq_team_id) };
}
async function getCompareRounds(db, apiKey, gradeId) {
  await fetchCompareFixtures(db, apiKey, gradeId);
  const { results } = await db.prepare(
    `SELECT f.playhq_game_id AS game_id, f.round_name, f.opponent_name, f.game_date, f.venue_name, f.status,
            COALESCE((SELECT cs.player_count FROM compare_sheets cs WHERE cs.game_id = f.playhq_game_id), 0) AS players,
            r.outcome, r.our_score, r.opp_score,
            CASE WHEN r.game_id IS NULL THEN 0 ELSE 1 END AS has_result
       FROM compare_fixtures f
       LEFT JOIN compare_results r ON r.game_id = f.playhq_game_id
      WHERE f.team_key = ?1
      ORDER BY f.game_date ASC`
  ).bind(gradeId).all();
  return { year: COMPARE_YEAR, team_name: compareTeamFor(gradeId).name, rounds: results };
}
// Only reads what was stored by a request. Never reads or writes the official team sheet tables.
async function getCompareSheet(db, gameId) {
  await ensureCompareTables(db);
  const game = await db.prepare(
    `SELECT playhq_game_id AS game_id, round_name, opponent_name, game_date, venue_name, status, team_key
       FROM compare_fixtures WHERE playhq_game_id = ?1`
  ).bind(gameId || "").first();
  if (!game) throw httpError("Game not found. Open the round list first.", 404);
  const own = await db.prepare(`SELECT players FROM compare_sheets WHERE game_id = ?1`).bind(gameId).first();
  const players = own ? JSON.parse(own.players || "[]") : [];
  players.sort((a, b) => (a.emergency === b.emergency ? 0 : a.emergency ? 1 : -1) || (parseInt(a.jumper) || 999) - (parseInt(b.jumper) || 999));
  const r = await db.prepare(`SELECT * FROM compare_results WHERE game_id = ?1`).bind(gameId).first();
  let result = null;
  let opposition = null;
  if (r) {
    result = {
      outcome: r.outcome,
      our: { name: r.our_name, goals: r.our_goals, behinds: r.our_behinds, score: r.our_score },
      opp: { name: r.opp_name, goals: r.opp_goals, behinds: r.opp_behinds, score: r.opp_score }
    };
    try { opposition = JSON.parse(r.opp_players || "[]"); } catch (e) { opposition = []; }
  }
  return { game: { ...game, season_year: COMPARE_YEAR, team_name: compareTeamFor(game.team_key).name }, players, result, opposition };
}
// Pulls one 2026 game's summary and fixture result from PlayHQ and stores it in clfc2026-flexi.
async function syncCompareGame(db, apiKey, gameId, gradeId) {
  needApiKey(apiKey);
  await ensureCompareTables(db);
  const team = compareTeamFor(gradeId);
  const fixtureFeed = await playhq(`/teams/${team.playhq_team_id}/fixture`, apiKey);
  const fx = (fixtureFeed.data || []).find((g) => g.id === gameId);
  if (!fx || !fx.round?.name) throw httpError("Game not found in the 2026 fixtures for this grade", 404);
  const summary = await playhq(`/games/${gameId}/summary`, apiKey, "v2");

  const appearances = summary.data?.appearances || [];
  const ours = appearances.filter((a) => a.teamId === team.playhq_team_id);
  const theirs = appearances.filter((a) => a.teamId !== team.playhq_team_id && (a.roleType || "Player") === "Player");
  const sumTeams = summary.data?.teams || [];
  const comps = fx.competitors || [];
  const sub = (c, type) => c?.scoreSubTotal?.find((s) => s.type === type)?.value ?? null;
  const usC = comps.find((c) => c.id === team.playhq_team_id);
  const themC = comps.find((c) => c.id !== team.playhq_team_id);
  const usT = sumTeams.find((t) => t.id === team.playhq_team_id);
  const themT = sumTeams.find((t) => t.id !== team.playhq_team_id);
  const oppPlayers = theirs
    .map((a) => ({
      playhq_player_id: a.id || null,
      name: `${(a.firstName || "").trim()} ${(a.lastName || "").trim()}`.trim(),
      jumper: a.playerNumber || null,
      captain: a.captainRole || null,
      fill_in: !!a.isFillIn,
      emergency: !!a.isEmergency
    }))
    .sort((a, b) => (parseInt(a.jumper) || 999) - (parseInt(b.jumper) || 999));
  const sheet = ours.map((a) => ({
    playhq_player_id: a.id || null,
    name: `${(a.firstName || "").trim()} ${(a.lastName || "").trim()}`.trim(),
    jumper: a.playerNumber || null,
    captain: a.captainRole || null,
    emergency: !!a.isEmergency,
    fill_in: !!a.isFillIn,
    role_type: a.roleType || "Player"
  }));
  const playerCount = sheet.filter((p) => p.role_type === "Player").length;

  const resultStmt = db.prepare(
    `INSERT INTO compare_results
       (game_id, outcome, our_name, our_goals, our_behinds, our_score, opp_name, opp_goals, opp_behinds, opp_score, opp_players, synced_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, CURRENT_TIMESTAMP)
     ON CONFLICT(game_id) DO UPDATE SET
       outcome = excluded.outcome, our_name = excluded.our_name, our_goals = excluded.our_goals, our_behinds = excluded.our_behinds,
       our_score = excluded.our_score, opp_name = excluded.opp_name, opp_goals = excluded.opp_goals, opp_behinds = excluded.opp_behinds,
       opp_score = excluded.opp_score, opp_players = excluded.opp_players, synced_at = CURRENT_TIMESTAMP`
  ).bind(
    gameId, usC?.outcome || usT?.outcome || null,
    usC?.name || usT?.name || null, sub(usC, "TOTAL_GOALS"), sub(usC, "TOTAL_BEHINDS"), usC?.scoreTotal ?? null,
    themC?.name || themT?.name || null, sub(themC, "TOTAL_GOALS"), sub(themC, "TOTAL_BEHINDS"), themC?.scoreTotal ?? null,
    JSON.stringify(oppPlayers)
  );
  const sheetStmt = db.prepare(
    `INSERT INTO compare_sheets (game_id, player_count, players, synced_at) VALUES (?1, ?2, ?3, CURRENT_TIMESTAMP)
     ON CONFLICT(game_id) DO UPDATE SET player_count = excluded.player_count, players = excluded.players, synced_at = CURRENT_TIMESTAMP`
  ).bind(gameId, playerCount, JSON.stringify(sheet));
  await db.batch([resultStmt, sheetStmt]);
  return { game_id: gameId, round_name: fx.round.name, status: ours.length ? "UPDATED" : "NO_TEAM_SHEET", players: playerCount, has_result: 1 };
}

function renderApp(hubUrl) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>CLFC Coaches Board</title>
<style>
${CSS}
</style>
</head>
<body>
  <div id="app"></div>
  <script>
    window.__POSITIONS__ = ${JSON.stringify(POSITIONS)};
    window.__INTERCHANGE_COUNT__ = ${INTERCHANGE_COUNT};
    window.__HUB_URL__ = ${JSON.stringify(hubUrl)};
    window.__COMPARE_YEAR__ = ${COMPARE_YEAR};
  </script>
  <script>${JS}</script>
</body>
</html>`;
}

var worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Served at /coaches on the club domain and at the workers.dev root; both map to the same routes.
    const pathname = url.pathname.replace(/^\/coaches(?=\/|$)/, "") || "/";
    const method = request.method;
    if (method === "OPTIONS") {
      return new Response(null, {
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type,x-admin-passcode,x-coach-pin,Authorization"
        }
      });
    }
    try {
      // Public
      if (pathname === "/" || pathname === "/board") return html(renderApp(env.HUB_URL || HUB_URL));
      if (pathname === "/api/grades") return json(await getGrades(env.FLEXI));
      if (pathname === "/api/coach/verify" && method === "POST") {
        const { pin } = await request.json();
        const access = await verifyBoardPin(env, env.FLEXI, pin);
        return json({ ok: true, grades: access.grades });
      }
      if (pathname === "/api/published/latest" && method === "GET") {
        return json(await getLatestPublished(env.FLEXI, url.searchParams.get("grade_id")));
      }
      if (pathname === "/api/published" && method === "GET") {
        return json(await getPublished(env.FLEXI, url.searchParams.get("grade_id"), url.searchParams.get("round")));
      }
      if (pathname === "/api/duties/latest" && method === "GET") {
        return json(await getLatestDuties(env.FLEXI));
      }
      if (pathname === "/api/duties/check" && method === "POST") {
        return json(await checkDutiesByPin(request, env));
      }
      if (pathname === "/api/spin/board" && method === "GET") {
        const remaining = await spinRemaining(env);
        return json({ members: remaining });
      }
      if (pathname === "/api/spin" && method === "POST") {
        return json(await spinWheel(env));
      }
      if (pathname === "/api/pin/change" && method === "POST") {
        return json(await changePinByMember(request, env));
      }
      // Coaches only (PIN in x-coach-pin)
      if (pathname === "/api/players" && method === "GET") {
        await requireCoach(request, env, url.searchParams.get("grade_id"));
        const search = (url.searchParams.get("search") || "").trim();
        return json(await searchPlayers(env.DB, search));
      }
      if (pathname === "/api/rounds" && method === "GET") {
        const gradeId = url.searchParams.get("grade_id");
        await requireCoach(request, env, gradeId);
        return json(await getRounds(env.DB, env.FLEXI, gradeId));
      }
      if (pathname === "/api/team" && method === "GET") {
        const gradeId = url.searchParams.get("grade_id");
        const round = url.searchParams.get("round");
        await requireCoach(request, env, gradeId);
        if (!round) return json({ error: "round is required" }, 400);
        return json(await loadSelection(env.FLEXI, gradeId, round));
      }
      if (pathname === "/api/team" && (method === "POST" || method === "PUT")) {
        const payload = await request.json();
        await requireCoach(request, env, payload.grade_id);
        return json(await saveSelection(env.FLEXI, payload));
      }
      if (pathname === "/api/team" && method === "DELETE") {
        const gradeId = url.searchParams.get("grade_id");
        const round = url.searchParams.get("round");
        await requireCoach(request, env, gradeId);
        if (!round) return json({ error: "round is required" }, 400);
        return json(await deleteSelection(env.FLEXI, gradeId, round));
      }

      if (pathname === "/api/compare/rounds" && method === "GET") {
        const gradeId = url.searchParams.get("grade_id");
        await requireCoach(request, env, gradeId);
        return json(await getCompareRounds(env.FLEXI, env.PLAYHQ_API_KEY, gradeId));
      }
      if (pathname === "/api/compare/sheet" && method === "GET") {
        const gradeId = url.searchParams.get("grade_id");
        await requireCoach(request, env, gradeId);
        return json(await getCompareSheet(env.FLEXI, url.searchParams.get("game_id")));
      }
      if (pathname === "/api/compare/sync-game" && method === "POST") {
        const payload = await request.json();
        await requireCoach(request, env, payload.grade_id);
        return json(await syncCompareGame(env.FLEXI, env.PLAYHQ_API_KEY, payload.game_id, payload.grade_id));
      }
      return json({ error: "Not found" }, 404);
    } catch (err) {
      return json({ error: err.message || "Server error" }, err.status || 500);
    }
  }
};
export {
  worker_default as default
};
