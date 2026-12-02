import { APPDATA_SCOPE, callGoogle, drive, DriveError, ScopeNeededError, type Account } from "./api";
import { count, FOLDER_MIME, human, listing, storage, transfer, type TransferState } from "./engine";

/**
 * Auto-balancing: keeps the main account (the first linked one) under a storage limit the person sets, by handing
 * files over to their other accounts, the one with the most room first, without filling any of them past a cap.
 *
 * Files keep their place: they stay in the same folders in the main account's Drive (it keeps edit access), and only
 * ownership changes, so they count against the other account's storage instead. Nothing is copied or deleted.
 *
 * The settings live in a private note in the main account's Drive application data folder (appProperties on a
 * metadata-only file, hidden from Drive, no storage), so the web app, the AI connector and the Telegram bot all share
 * them, with no database. Offload never balances on its own: it checks when the web app is opened, when the AI app's
 * daily scheduled task asks, or when the Telegram bot's daily check runs. With mode "ask", it only proposes.
 */

const DRIVE = "https://www.googleapis.com/drive/v3";
export const SETTINGS_NOTE = "offload-settings";
/** A balance aims this many points under the limit, so it doesn't run again the next day for a few megabytes. */
export const HEADROOM = 5;
/** Moves in the last day may not show in Google's storage figures yet: count them as already gone. */
const RECENT_MS = 24 * 60 * 60 * 1000;

export type BalanceSettings = {
  on: boolean;
  /** Keep the main account under this % of its storage. */
  keepBelow: number;
  /** Never fill a receiving account past this %. */
  receiverMax: number;
  /** "new": only files added after balancing was turned on, biggest first. "any": any file, untouched longest first. */
  what: "new" | "any";
  /** "media": photos and videos only. "all": any file. */
  kinds: "media" | "all";
  /** Skip files smaller than this, in MB. */
  minMb: number;
  /** "ask": propose and wait for a yes. "auto": move straight away. */
  mode: "ask" | "auto";
  /** When balancing was turned on (ISO). "new" files are the ones added after this. */
  since: string;
  /** The last balance that moved something. */
  last?: { at: string; files: number; bytes: number; to: string[] };
};

export const DEFAULT_SETTINGS: BalanceSettings = {
  on: false,
  keepBelow: 80,
  receiverMax: 90,
  what: "new",
  kinds: "all",
  minMb: 1,
  mode: "ask",
  since: "",
};

const clamp = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

/** Settings with every value checked and in range. Turning balancing on starts the "new files" clock. */
export function normalise(next: Partial<BalanceSettings>, prev: BalanceSettings = DEFAULT_SETTINGS, now = new Date()): BalanceSettings {
  const m = { ...prev, ...next };
  const on = !!m.on;
  const s: BalanceSettings = {
    on,
    keepBelow: clamp(m.keepBelow, 30, 95, DEFAULT_SETTINGS.keepBelow),
    receiverMax: clamp(m.receiverMax, 30, 98, DEFAULT_SETTINGS.receiverMax),
    what: m.what === "any" ? "any" : "new",
    kinds: m.kinds === "media" ? "media" : "all",
    minMb: clamp(m.minMb, 0, 10_000, DEFAULT_SETTINGS.minMb),
    mode: m.mode === "auto" ? "auto" : "ask",
    since: on && (!prev.on || !m.since) ? now.toISOString() : m.since || "",
    ...(m.last ? { last: m.last } : {}),
  };
  return s;
}

/** One line for the person: what the settings do. */
export function describeSettings(s: BalanceSettings, main: string): string {
  if (!s.on) return `Auto-balancing is off for ${main}.`;
  const files = `${s.kinds === "media" ? "photos and videos" : "files"}${s.minMb ? ` of ${s.minMb} MB or more` : ""}`;
  const since = s.since ? ` added since ${new Date(s.since).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : "";
  const which = s.what === "new" ? `new ${files}${since}, biggest first` : `${files}, the ones you haven't changed for longest first`;
  return (
    `Auto-balancing is on: when ${main} goes over ${s.keepBelow}%, Offload ${s.mode === "auto" ? "moves" : "offers to move"} ${which}, ` +
    `to your other accounts until it's back under ${s.keepBelow - HEADROOM}%, never filling another account past ${s.receiverMax}%.`
  );
}

/* ===================================================================== *
 * The settings note
 * ===================================================================== */

export class SettingsUnavailableError extends Error {
  constructor(readonly email: string) {
    super(
      `Offload couldn't keep its settings note in ${email}'s Drive. Allow "Offload's private notes in Google Drive" ` +
        "(in the web app, or by reconnecting Offload in your AI app or with /link in Telegram)."
    );
  }
}

const note = <T = any>(acct: Account, method: "GET" | "POST" | "PATCH", path: string, query?: Record<string, string | number>, body?: object) =>
  callGoogle<T>(DRIVE, APPDATA_SCOPE, acct, method, path, query, body).catch((e) => {
    if (e instanceof ScopeNeededError) throw e;
    if (e instanceof DriveError && (e.status === 401 || e.status === 403) && !/rateLimit/i.test(e.reason)) throw new SettingsUnavailableError(acct.e);
    throw e;
  });

function fromProps(p: Record<string, string> | undefined): BalanceSettings {
  if (!p) return { ...DEFAULT_SETTINGS };
  const s = normalise(
    {
      on: p.on === "1",
      keepBelow: Number(p.keepBelow),
      receiverMax: Number(p.receiverMax),
      what: p.what as BalanceSettings["what"],
      kinds: p.kinds as BalanceSettings["kinds"],
      minMb: Number(p.minMb),
      mode: p.mode as BalanceSettings["mode"],
      since: p.since || "",
    },
    { ...DEFAULT_SETTINGS, on: p.on === "1", since: p.since || "" }
  );
  if (p.lastAt) s.last = { at: p.lastAt, files: Number(p.lastFiles || 0), bytes: Number(p.lastBytes || 0), to: (p.lastTo || "").split(" ").filter(Boolean) };
  return s;
}

function toProps(s: BalanceSettings): Record<string, string | null> {
  return {
    on: s.on ? "1" : "0",
    keepBelow: String(s.keepBelow),
    receiverMax: String(s.receiverMax),
    what: s.what,
    kinds: s.kinds,
    minMb: String(s.minMb),
    mode: s.mode,
    since: s.since || null,
    lastAt: s.last?.at ?? null,
    lastFiles: s.last ? String(s.last.files) : null,
    lastBytes: s.last ? String(s.last.bytes) : null,
    // appProperties values are short (124 bytes with the key): keep the first receivers that fit.
    lastTo: s.last ? s.last.to.join(" ").slice(0, 110) || null : null,
  };
}

async function findNote(main: Account): Promise<{ id: string; props?: Record<string, string> } | null> {
  const res = await note<{ files?: { id: string; appProperties?: Record<string, string> }[] }>(main, "GET", "files", {
    spaces: "appDataFolder",
    q: `name = '${SETTINGS_NOTE}' and trashed = false`,
    fields: "files(id,appProperties)",
    pageSize: 1,
  });
  const f = res.files?.[0];
  return f ? { id: f.id, props: f.appProperties } : null;
}

/** The main account's balancing settings (the defaults, switched off, if it has none yet). */
export async function readSettings(main: Account): Promise<BalanceSettings> {
  return fromProps((await findNote(main))?.props);
}

/** Saves `next` over the current settings and returns what was saved. */
export async function saveSettings(main: Account, next: Partial<BalanceSettings>): Promise<BalanceSettings> {
  const found = await findNote(main);
  const s = normalise(next, fromProps(found?.props));
  const props = toProps(s);
  if (found) await note(main, "PATCH", `files/${found.id}`, { fields: "id" }, { appProperties: props });
  else {
    const set = Object.fromEntries(Object.entries(props).filter(([, v]) => v !== null));
    await note(main, "POST", "files", { fields: "id" }, { name: SETTINGS_NOTE, parents: ["appDataFolder"], appProperties: set });
  }
  return s;
}

/* ===================================================================== *
 * Planning
 * ===================================================================== */

export type BalanceMove = { id: string; name: string; bytes: number; size: string; to: string };

export type BalancePlan = {
  message: string;
  /** The main account is over its limit and there's something to move. */
  needed: boolean;
  main: string;
  main_percent: number | null;
  keep_below: number;
  aim_for: number;
  moves: BalanceMove[];
  files: number;
  total: string;
  total_bytes: number;
  /** About where the main account ends up once Google catches up. */
  main_percent_after: number | null;
  by_account: { account: string; files: number; size: string; bytes: number }[];
};

type Listed = { id: string; name: string; mimeType: string; size?: string; quotaBytesUsed?: string; appProperties?: Record<string, string> };

/**
 * Works out what to move so the main account (accounts[0]) gets back under its limit: which files, and which other
 * account takes each one (the one with the most room left, never past receiverMax). Reads only; moves nothing.
 */
export async function planBalance(accounts: Account[], s: BalanceSettings, budgetMs = 20_000): Promise<BalancePlan> {
  const [main, ...others] = accounts;
  const empty = (message: string, pct: number | null): BalancePlan => ({
    message,
    needed: false,
    main: main.e,
    main_percent: pct,
    keep_below: s.keepBelow,
    aim_for: s.keepBelow - HEADROOM,
    moves: [],
    files: 0,
    total: "0 B",
    total_bytes: 0,
    main_percent_after: pct,
    by_account: [],
  });
  if (!others.length) return empty("Auto-balancing needs a second account to move files to.", null);

  const stores = await Promise.all(accounts.map(storage));
  const m = stores[0];
  const limit = m.bytes.total;
  if (limit === null) return empty(`${main.e} has unlimited storage, so there's nothing to balance.`, null);
  // Files moved in the last day may not be in Google's figures yet: count them as gone, so nothing moves twice.
  const recent = s.last && Date.now() - Date.parse(s.last.at) < RECENT_MS ? s.last.bytes : 0;
  const used = Math.max(0, m.bytes.used - recent);
  const pct = Math.round((used / limit) * 100);
  if (pct <= s.keepBelow) {
    return empty(`${main.e} is at ${pct}%, under your ${s.keepBelow}% limit. Nothing needs to move.`, pct);
  }
  const aim = s.keepBelow - HEADROOM;
  const need = used - (aim / 100) * limit;

  const room = new Map<string, number>();
  stores.slice(1).forEach((st) => {
    const r = st.bytes.total === null ? Infinity : (s.receiverMax / 100) * st.bytes.total - st.bytes.used;
    if (r > 0) room.set(st.email, r);
  });
  if (!room.size) {
    return {
      ...empty(
        `${main.e} is at ${pct}%, over your ${s.keepBelow}% limit, but your other accounts are at or past ${s.receiverMax}%, so there's nowhere to move files. ` +
          "Free some space in them (Duplicates and Gmail cleanup help), or link another account.",
        pct
      ),
    };
  }

  // Candidates from the main account: biggest new files, or the files untouched for longest.
  let q = `'me' in owners and trashed = false and mimeType != '${FOLDER_MIME}' and mimeType != 'application/vnd.google-apps.shortcut'`;
  if (s.kinds === "media") q += " and (mimeType contains 'image/' or mimeType contains 'video/')";
  if (s.what === "new" && s.since) q += ` and createdTime > '${s.since}'`;
  const orderBy = s.what === "new" ? "quotaBytesUsed desc" : "modifiedTime";
  const minBytes = s.minMb * 1024 * 1024;
  const moves: BalanceMove[] = [];
  let picked = 0;
  let tooBig = 0;
  let pageToken: string | undefined;
  const start = Date.now();
  do {
    const res: { files?: Listed[]; nextPageToken?: string } = await drive(main, "GET", "files", {
      q,
      orderBy,
      pageSize: 200,
      pageToken,
      fields: "nextPageToken,files(id,name,mimeType,size,quotaBytesUsed,appProperties)",
    });
    let small = false;
    for (const f of res.files || []) {
      const bytes = Number(f.quotaBytesUsed || f.size || 0);
      if (bytes < Math.max(1, minBytes)) {
        if (s.what === "new") {
          small = true; // biggest first: the rest are smaller
          break;
        }
        continue;
      }
      // Moved here on purpose from another account: don't send it straight back.
      if (f.appProperties?.offloadedFrom) continue;
      const to = [...room].filter(([, r]) => r >= bytes).sort((a, b) => b[1] - a[1])[0];
      if (!to) {
        tooBig++;
        continue;
      }
      room.set(to[0], to[1] - bytes);
      moves.push({ id: f.id, name: f.name, bytes, size: human(bytes), to: to[0] });
      picked += bytes;
      if (picked >= need) break;
    }
    pageToken = small || picked >= need ? undefined : res.nextPageToken;
  } while (pageToken && Date.now() - start < budgetMs);

  const per = new Map<string, { files: number; bytes: number }>();
  for (const mv of moves) {
    const p = per.get(mv.to) || { files: 0, bytes: 0 };
    p.files++;
    p.bytes += mv.bytes;
    per.set(mv.to, p);
  }
  const after = Math.round(((used - picked) / limit) * 100);
  const by_account = [...per].map(([account, p]) => ({ account, files: p.files, size: human(p.bytes), bytes: p.bytes }));
  const kind = s.kinds === "media" ? "photos and videos" : "files";
  let message: string;
  if (!moves.length) {
    message =
      `${main.e} is at ${pct}%, over your ${s.keepBelow}% limit, but there are no ${s.what === "new" ? `new ${kind} (added since you turned auto-balancing on)` : kind} ` +
      `${s.minMb ? `of ${s.minMb} MB or more ` : ""}to move` +
      (tooBig ? `, or none small enough to fit in your other accounts without passing ${s.receiverMax}%` : "") +
      `. ${s.what === "new" ? "Older files are what's filling it: move some by hand, or let auto-balancing move any file." : ""}`.trimEnd();
  } else {
    message =
      `${main.e} is at ${pct}%, over your ${s.keepBelow}% limit. Moving ${count(moves.length, s.kinds === "media" ? "photo or video" : "file", s.kinds === "media" ? "photos and videos" : "files")} ` +
      `(${human(picked)}) to ${by_account.length > 1 ? listing(by_account.map((a) => `${a.account} (${a.size})`)) : by_account[0].account} brings it to about ${after}%.` +
      (picked < need ? ` That's all there is to move within your settings, so it stays above ${aim}%.` : "") +
      " The files stay in the same folders in your main Drive; they just count against the other account's storage.";
  }
  return {
    message,
    needed: moves.length > 0,
    main: main.e,
    main_percent: pct,
    keep_below: s.keepBelow,
    aim_for: aim,
    moves,
    files: moves.length,
    total: human(picked),
    total_bytes: picked,
    main_percent_after: after,
    by_account,
  };
}

/* ===================================================================== *
 * Moving
 * ===================================================================== */

export type BalanceState = {
  k: "balance";
  /** Moves still to do, one group per receiving account. */
  groups: { to: string; ids: string[] }[];
  cur: TransferState | null;
  files: number;
  bytes: number;
  failed: number;
  to: string[];
  errors: { id: string; name: string; detail: string }[];
};

export type BalanceRun = {
  message: string;
  done: boolean;
  moved: number;
  freed: string;
  freed_bytes: number;
  failed: number;
  to: string[];
  errors: { id: string; name: string; detail: string }[];
  state?: BalanceState;
};

/** Starts a balance from a plan. */
export function startBalance(plan: Pick<BalancePlan, "moves">): BalanceState {
  const groups = new Map<string, string[]>();
  for (const mv of plan.moves) groups.set(mv.to, [...(groups.get(mv.to) || []), mv.id]);
  return { k: "balance", groups: [...groups].map(([to, ids]) => ({ to, ids })), cur: null, files: 0, bytes: 0, failed: 0, to: [], errors: [] };
}

/**
 * Hands the planned files over from the main account, one receiving account after another, for up to `budgetMs`
 * (no limit in the browser). Returns `state` while unfinished. When it's done, the run is noted in the settings so
 * the next check knows Google's figures may lag.
 */
export async function runBalance(accounts: Account[], state: BalanceState, o: { budgetMs?: number; onProgress?: (r: BalanceRun) => void } = {}): Promise<BalanceRun> {
  const main = accounts[0];
  const start = Date.now();
  const left = () => (o.budgetMs ? o.budgetMs - (Date.now() - start) : 6 * 3600_000);
  const snap = (done: boolean, extra?: { files: number; bytes: number; failed: number }): BalanceRun => {
    const files = state.files + (extra?.files || 0);
    const bytes = state.bytes + (extra?.bytes || 0);
    const failed = state.failed + (extra?.failed || 0);
    const to = state.to;
    return {
      message: done
        ? files
          ? `Moved ${count(files, "file")} (${human(bytes)}) from ${main.e} to ${listing(to)}. They stay in the same folders in ${main.e}, which keeps edit access; ` +
            `they now count against ${to.length > 1 ? "those accounts'" : `${to[0]}'s`} storage. Google can take a few hours to update the figures.` +
            (failed ? ` ${count(failed, "file")} couldn't be moved: see errors.` : "")
          : failed
            ? `Nothing could be moved: see errors.`
            : "Nothing needed moving."
        : `Balancing ${main.e}: ${count(files, "file")} (${human(bytes)}) moved so far. Carrying on…`,
      done,
      moved: files,
      freed: human(bytes),
      freed_bytes: bytes,
      failed,
      to,
      errors: [...state.errors],
    };
  };

  while ((state.cur || state.groups.length) && left() > 2000) {
    let res;
    if (state.cur) {
      res = await transfer(accounts, { state: state.cur, budgetMs: left(), onProgress: (r) => o.onProgress?.(snap(false, { files: r.moved_so_far, bytes: r.freed_bytes_so_far, failed: r.failed })) });
    } else {
      const g = state.groups.shift()!;
      const to = accounts.find((a) => a.e === g.to);
      if (!to) {
        state.failed += g.ids.length;
        state.errors.push({ id: g.to, name: g.to, detail: `${g.to} isn't linked any more, so ${count(g.ids.length, "file")} stayed put.` });
        continue;
      }
      res = await transfer(accounts, { ids: g.ids, from: main, to, keepInPlace: true, budgetMs: left(), onProgress: (r) => o.onProgress?.(snap(false, { files: r.moved_so_far, bytes: r.freed_bytes_so_far, failed: r.failed })) });
    }
    if (res.done) {
      state.cur = null;
      state.files += res.moved_so_far;
      state.failed += res.failed;
      if (res.moved_so_far && !state.to.includes(res.to)) state.to.push(res.to);
      state.errors.push(...res.errors.slice(0, Math.max(0, 25 - state.errors.length)));
      state.bytes += res.freed_bytes_so_far;
    } else {
      state.cur = res.state || null;
    }
  }
  const done = !state.cur && !state.groups.length;
  if (done && state.files) {
    try {
      const s = await readSettings(main);
      await saveSettings(main, { ...s, last: { at: new Date().toISOString(), files: state.files, bytes: state.bytes, to: state.to } });
    } catch {
      /* the note is a nicety: the next check just won't know about this run */
    }
  }
  const out = snap(done);
  if (!done) out.state = state;
  return out;
}
