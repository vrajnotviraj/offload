import { drive, DriveError, type Account } from "./api";
import { count, FOLDER_MIME, human, listing } from "./engine";

/**
 * Duplicate files, within one account and across every linked account. Shared by the web app (in the browser) and
 * the AI connector (on the server).
 *
 * Two files are duplicates when Drive reports the same content checksum (md5Checksum) and the same size, whatever
 * their names. Google's own files (Docs, Sheets, Slides…) have no checksum, so they're left out. Only files an account
 * owns are looked at: they're the ones using its storage, and the only ones it can put in the Trash.
 *
 * Each account is listed biggest first, so the duplicates that free the most space turn up first, and a scan that
 * stops early (a time limit, or the person pressing Stop) is still complete for every file above a known size.
 *
 * Removing copies only ever moves them to the Trash, and only after checking, right then, that the copy being kept
 * still exists with the same content, and that each copy being removed hasn't changed since the scan.
 */

const LIST_FIELDS =
  "nextPageToken,files(id,name,mimeType,size,quotaBytesUsed,md5Checksum,createdTime,modifiedTime,parents,shared,webViewLink,thumbnailLink)";

type Raw = {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  quotaBytesUsed?: string;
  md5Checksum?: string;
  createdTime?: string;
  modifiedTime?: string;
  parents?: string[];
  shared?: boolean;
  webViewLink?: string;
  thumbnailLink?: string;
};

export type DupeFile = {
  id: string;
  name: string;
  /** The account that owns it (whose storage it uses). */
  account: string;
  type: string;
  size_bytes: number;
  created: string;
  modified: string;
  link: string;
  /** Shared with other people: removing it takes it away from them too, so it's kept where possible. */
  shared: boolean;
  parent: string | null;
  /** The folder it's in, once looked up. */
  folder?: string;
  thumb?: string;
};

export type DupeGroup = {
  /** md5:size, stable between scans. */
  key: string;
  name: string;
  size: string;
  size_bytes: number;
  copies: number;
  /** Space removing every copy but one frees. */
  frees: string;
  frees_bytes: number;
  /** Copies in more than one account. */
  across_accounts: boolean;
  /** Suggested copy to keep: shared copies first, then the account with the most room, then the oldest. */
  keep: string;
  files: DupeFile[];
  /** False while the scan is still running and another copy could turn up further down an account's list. */
  sure: boolean;
};

export type DupeScan = {
  message: string;
  /** Every owned file above min_size was checked in every account. */
  done: boolean;
  /** Files checked so far, in all accounts. */
  checked: number;
  /** Files of at least this size are fully checked (all of them once done). */
  complete_down_to: string;
  complete_down_to_bytes: number;
  groups: DupeGroup[];
  sets: number;
  extra_copies: number;
  frees: string;
  frees_bytes: number;
  /** What removing the suggested extra copies frees in each account. */
  by_account: { account: string; extra_copies: number; frees: string; frees_bytes: number }[];
};

export type DupeOpts = {
  /** Ignore files smaller than this. 0 = everything with content. */
  minBytes?: number;
  /** Stop after this long and report what's certain so far. */
  budgetMs?: number;
  /** Account emails, most room first: copies in earlier ones are kept rather than later ones. */
  roomOrder?: string[];
  /** Called after every page with the groups that are certain so far. */
  onProgress?: (s: DupeScan) => void;
  /** Return false to stop (the web app's Stop button). */
  alive?: () => boolean;
  /**
   * Also report sets found so far that aren't certain yet (marked sure: false): two copies are already known, but a
   * third could still turn up. The web app shows them straight away; the connector only reports certain sets.
   */
  unsure?: boolean;
};

/**
 * Each account is listed as three streams at once (photos, videos, everything else), each biggest first, which is about
 * three times quicker than one list. If Google won't take the "everything else" search, that stream lists everything.
 */
const STREAMS: { key: string; q: string }[] = [
  { key: "img", q: " and mimeType contains 'image/'" },
  { key: "vid", q: " and mimeType contains 'video/'" },
  { key: "etc", q: " and not mimeType contains 'image/' and not mimeType contains 'video/'" },
];

const keyOf = (f: Raw) => `${f.md5Checksum}:${f.size}`;

/** Finds duplicate files in `accounts`, biggest first. */
export async function findDuplicates(accounts: Account[], o: DupeOpts = {}): Promise<DupeScan> {
  const minBytes = Math.max(1, o.minBytes || 0);
  const start = Date.now();
  const inTime = () => (!o.budgetMs || Date.now() - start < o.budgetMs) && (!o.alive || o.alive());
  const byKey = new Map<string, DupeFile[]>();
  const seenIds = new Set<string>();
  // How far down each list (account × stream) has got, by size, and whether it's finished.
  const lists = accounts.flatMap((a) => STREAMS.map((st) => ({ acct: a, st, id: `${a.e}|${st.key}` })));
  const low = new Map<string, number>(lists.map((l) => [l.id, Infinity]));
  const finished = new Set<string>();
  let checked = 0;

  const frontier = () => {
    let f = 0;
    for (const l of lists) if (!finished.has(l.id)) f = Math.max(f, low.get(l.id)!);
    return f;
  };
  const report = (done: boolean) =>
    summarise(byKey, done ? 0 : frontier(), done, checked, minBytes, o.roomOrder || accounts.map((a) => a.e), !!o.unsure);
  let lastReport = 0;

  const scan = async (l: (typeof lists)[number]) => {
    const { acct } = l;
    let pageToken: string | undefined;
    let extra = l.st.q;
    for (;;) {
      if (!inTime()) return;
      let res: { files?: Raw[]; nextPageToken?: string };
      try {
        res = await drive(acct, "GET", "files", {
          q: `'me' in owners and trashed = false and mimeType != '${FOLDER_MIME}'${extra}`,
          orderBy: "quotaBytesUsed desc",
          pageSize: 1000,
          pageToken,
          fields: LIST_FIELDS,
        });
      } catch (e) {
        // Google didn't take the "everything else" search: list everything in this stream instead (seen files are skipped).
        if (l.st.key === "etc" && extra && !pageToken && e instanceof DriveError && e.status === 400) {
          extra = "";
          continue;
        }
        throw e;
      }
      let small = false;
      for (const f of res.files || []) {
        const used = Number(f.quotaBytesUsed || f.size || 0);
        if (used < minBytes) {
          small = true; // biggest first: everything after this is smaller too
          break;
        }
        low.set(l.id, used);
        if (seenIds.has(f.id)) continue;
        seenIds.add(f.id);
        checked++;
        if (!f.md5Checksum || !f.size || Number(f.size) < minBytes) continue;
        const file: DupeFile = {
          id: f.id,
          name: f.name,
          account: acct.e,
          type: f.mimeType,
          size_bytes: Number(f.size),
          created: f.createdTime || "",
          modified: f.modifiedTime || "",
          link: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
          shared: !!f.shared,
          parent: f.parents?.[0] || null,
          ...(f.thumbnailLink ? { thumb: f.thumbnailLink } : {}),
        };
        const k = keyOf(f);
        const list = byKey.get(k);
        if (list) list.push(file);
        else byKey.set(k, [file]);
      }
      pageToken = small ? undefined : res.nextPageToken;
      if (!pageToken) {
        finished.add(l.id);
        low.set(l.id, 0);
      }
      // Several streams finish pages at nearly the same time: report at most about four times a second.
      if (o.onProgress && Date.now() - lastReport > 250) {
        lastReport = Date.now();
        o.onProgress(report(false));
      }
      if (!pageToken) return;
    }
  };

  await Promise.all(lists.map(scan));
  return report(finished.size === lists.length);
}

/** Groups with more than one copy, biggest saving first. Only groups bigger than `frontier` are certain. */
function summarise(
  byKey: Map<string, DupeFile[]>,
  frontier: number,
  done: boolean,
  checked: number,
  minBytes: number,
  roomOrder: string[],
  unsure = false
): DupeScan {
  const rank = (e: string) => {
    const i = roomOrder.indexOf(e);
    return i < 0 ? roomOrder.length : i;
  };
  const groups: DupeGroup[] = [];
  for (const [key, files] of byKey) {
    if (files.length < 2) continue;
    const size = files[0].size_bytes;
    const sure = done || size > frontier; // below the frontier, another copy may still turn up further down a list
    if (!sure && !unsure) continue;
    const sorted = [...files].sort(
      (a, b) => Number(b.shared) - Number(a.shared) || rank(a.account) - rank(b.account) || a.created.localeCompare(b.created)
    );
    const frees = size * (files.length - 1);
    groups.push({
      key,
      name: sorted[0].name,
      size: human(size),
      size_bytes: size,
      copies: files.length,
      frees: human(frees),
      frees_bytes: frees,
      across_accounts: new Set(files.map((f) => f.account)).size > 1,
      keep: sorted[0].id,
      files: sorted,
      sure,
    });
  }
  groups.sort((a, b) => b.frees_bytes - a.frees_bytes || a.name.localeCompare(b.name));

  const per = new Map<string, { n: number; bytes: number }>();
  for (const g of groups)
    for (const f of g.files) {
      if (f.id === g.keep) continue;
      const p = per.get(f.account) || { n: 0, bytes: 0 };
      p.n++;
      p.bytes += f.size_bytes;
      per.set(f.account, p);
    }
  const extra = groups.reduce((n, g) => n + g.copies - 1, 0);
  const bytes = groups.reduce((n, g) => n + g.frees_bytes, 0);
  const started = done || Number.isFinite(frontier);
  const downTo = done ? (minBytes > 1 ? minBytes : 0) : started ? frontier : 0;
  const scope = done
    ? minBytes > 1
      ? `every file of ${human(minBytes)} or more`
      : "every file"
    : started
      ? `every file bigger than ${human(downTo)}`
      : "the biggest files";

  let message: string;
  if (!groups.length) message = done ? `No duplicates: checked ${scope} (${count(checked, "file")}).` : `No duplicates among ${scope} so far (${count(checked, "file")} checked).`;
  else {
    const across = groups.filter((g) => g.across_accounts).length;
    message =
      `${count(groups.length, "file is", "files are")} stored more than once (${count(extra, "extra copy", "extra copies")}, ${human(bytes)})` +
      (across ? `, ${across === groups.length ? "all" : across} of them across accounts` : "") +
      `. Removing the extra copies would free ${human(bytes)}` +
      (per.size > 1 ? `: ${listing([...per].map(([e, p]) => `${human(p.bytes)} in ${e}`))}` : per.size ? ` in ${[...per.keys()][0]}` : "") +
      `. ` +
      (done ? `Checked ${scope} (${count(checked, "file")}).` : `Checked ${scope} so far (${count(checked, "file")}); smaller files weren't checked yet.`);
  }
  return {
    message,
    done,
    checked,
    complete_down_to: started ? human(downTo) : "not yet",
    complete_down_to_bytes: downTo,
    groups,
    sets: groups.length,
    extra_copies: extra,
    frees: human(bytes),
    frees_bytes: bytes,
    by_account: [...per].map(([account, p]) => ({ account, extra_copies: p.n, frees: human(p.bytes), frees_bytes: p.bytes })),
  };
}

/** Fills in `folder` (the name of the folder each file is in), looking each folder up once. Stops at `budgetMs`. */
export async function nameFolders(accounts: Account[], files: DupeFile[], budgetMs = 15_000) {
  const start = Date.now();
  const names = new Map<string, Promise<string>>();
  const byEmail = new Map(accounts.map((a) => [a.e, a]));
  const look = (acct: Account, id: string) => {
    const k = `${acct.e}/${id}`;
    if (!names.has(k))
      names.set(
        k,
        drive<{ name: string; parents?: string[] }>(acct, "GET", `files/${id}`, { fields: "name,parents" })
          .then((f) => (f.parents?.length ? f.name : "My Drive"))
          .catch(() => "")
      );
    return names.get(k)!;
  };
  const todo = files.filter((f) => f.folder === undefined);
  const worker = async () => {
    for (let f = todo.shift(); f && Date.now() - start < budgetMs; f = todo.shift()) {
      const acct = byEmail.get(f.account);
      f.folder = f.parent && acct ? await look(acct, f.parent) : "";
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

/* ===================================================================== *
 * Removing extra copies
 * ===================================================================== */

export type DupeRemoval = {
  /** The copy to keep. */
  keep: { id: string; account: string };
  /** Copies to move to the Trash: same content as `keep`. */
  remove: { id: string; account: string }[];
};

export type RemoveResult = {
  message: string;
  done: boolean;
  trashed: number;
  bytes: number;
  skipped: number;
  failed: number;
  errors: { id: string; name: string; detail: string }[];
  /** Accounts that had copies moved to the Trash, for "open Drive's Trash". */
  accounts: string[];
  /** Groups not reached before the time ran out. */
  remaining: DupeRemoval[];
};

/** Drive calls in flight per account while removing, and sets worked on at once. */
const PER_ACCOUNT = 8;
const GROUPS_AT_ONCE = 16;

/**
 * Moves the extra copies to the Trash, group by group. Before touching a group it checks that the copy being kept is
 * still there, not in the Trash, with the same content; each copy is checked to still match before it's trashed.
 */
export async function removeDuplicates(
  accounts: Account[],
  groups: DupeRemoval[],
  o: { budgetMs?: number; prev?: RemoveResult; onProgress?: (r: RemoveResult) => void } = {}
): Promise<RemoveResult> {
  const out: RemoveResult = o.prev
    ? { ...o.prev, errors: [...o.prev.errors], accounts: [...o.prev.accounts], remaining: [...o.prev.remaining] }
    : { message: "", done: false, trashed: 0, bytes: 0, skipped: 0, failed: 0, errors: [], accounts: [], remaining: groups.map((g) => ({ keep: g.keep, remove: [...g.remove] })) };
  const start = Date.now();
  const byEmail = new Map(accounts.map((a) => [a.e, a]));
  const acctOf = (e: string) => {
    const a = byEmail.get(e.trim().toLowerCase());
    if (!a) throw new Error(`${e} isn't linked.`);
    return a;
  };
  const fail = (id: string, name: string, detail: string) => {
    out.failed++;
    if (out.errors.length < 25) out.errors.push({ id, name, detail });
  };
  const skip = (id: string, name: string, detail: string) => {
    out.skipped++;
    if (out.errors.length < 25) out.errors.push({ id, name, detail });
  };
  type Meta = { id: string; name: string; md5Checksum?: string; size?: string; trashed?: boolean; ownedByMe?: boolean };
  const meta = (a: Account, id: string) => drive<Meta>(a, "GET", `files/${id}`, { fields: "id,name,md5Checksum,size,trashed,ownedByMe" });

  // At most PER_ACCOUNT calls in flight per account (Google limits each account's write rate; the caller backs off
  // when it says so), and up to GROUPS_AT_ONCE sets being worked on, so several accounts are busy at the same time.
  const slots = new Map<string, { busy: number; queue: (() => void)[] }>();
  const limited = async <T,>(a: Account, fn: () => Promise<T>): Promise<T> => {
    let s = slots.get(a.e);
    if (!s) slots.set(a.e, (s = { busy: 0, queue: [] }));
    const slot = s;
    if (slot.busy >= PER_ACCOUNT) await new Promise<void>((r) => slot.queue.push(r));
    slot.busy++;
    try {
      return await fn();
    } finally {
      slot.busy--;
      slot.queue.shift()?.();
    }
  };
  const look = (a: Account, id: string) => limited(a, () => meta(a, id));

  const one = async (g: DupeRemoval) => {
    const copies = g.remove.filter((r) => r.id !== g.keep.id);
    // Check the kept copy and every copy to remove at the same time; nothing is trashed until all the checks are in.
    const keptP = (async () => look(acctOf(g.keep.account), g.keep.id))();
    const copyP = copies.map((r) =>
      (async () => {
        const acct = acctOf(r.account);
        return { acct, f: await look(acct, r.id) };
      })()
    );
    const [keptR, ...copyR] = await Promise.allSettled([keptP, ...copyP]);
    if (keptR.status === "rejected") {
      const e = keptR.reason;
      const gone = e instanceof DriveError && e.status === 404;
      for (const r of copies) skip(r.id, r.id, gone ? "The copy being kept isn't there any more, so this one was left alone." : `Couldn't check the copy being kept: ${errText(e)}`);
      return;
    }
    const kept = keptR.value as Meta;
    if (kept.trashed || !kept.md5Checksum) {
      for (const r of copies) skip(r.id, kept.name, "The copy being kept is in the Trash now, so this one was left alone.");
      return;
    }
    await Promise.all(
      copies.map(async (r, i) => {
        const res = copyR[i] as PromiseSettledResult<{ acct: Account; f: Meta }>;
        if (res.status === "rejected") {
          const e = res.reason;
          if (e instanceof DriveError && e.status === 404) skip(r.id, r.id, "Already gone.");
          else fail(r.id, r.id, errText(e));
          return;
        }
        const { acct, f } = res.value;
        if (f.trashed) return skip(r.id, f.name, "Already in the Trash.");
        if (f.md5Checksum !== kept.md5Checksum || f.size !== kept.size)
          return skip(r.id, f.name, "It has changed since the check, so it isn't a copy any more. Left alone.");
        if (!f.ownedByMe) return skip(r.id, f.name, `${acct.e} doesn't own it any more. Left alone.`);
        try {
          await limited(acct, () => drive(acct, "PATCH", `files/${r.id}`, { fields: "id" }, { trashed: true }));
          out.trashed++;
          out.bytes += Number(f.size || 0);
          if (!out.accounts.includes(acct.e)) out.accounts.push(acct.e);
        } catch (e) {
          fail(r.id, f.name, errText(e));
        }
      })
    );
  };

  // Progress is reported at most every 250 ms, so a fast run doesn't spend its time redrawing.
  let lastReport = 0;
  const report = () => {
    if (!o.onProgress || Date.now() - lastReport < 250) return;
    lastReport = Date.now();
    out.message = removeMessage(out);
    o.onProgress({ ...out });
  };
  const worker = async () => {
    while (out.remaining.length && (!o.budgetMs || Date.now() - start < o.budgetMs)) {
      const g = out.remaining.shift()!;
      await one(g);
      report();
    }
  };
  await Promise.all(Array.from({ length: GROUPS_AT_ONCE }, worker));
  out.done = !out.remaining.length;
  out.message = removeMessage(out);
  return out;
}

function removeMessage(r: RemoveResult): string {
  if (!r.done && r.remaining.length) return `Moving extra copies to the Trash: ${count(r.trashed, "file")} so far (${human(r.bytes)}). Carrying on…`;
  const parts = [
    r.trashed ? `Moved ${count(r.trashed, "extra copy", "extra copies")} (${human(r.bytes)}) to the Trash in ${listing(r.accounts)}.` : "Nothing was moved to the Trash.",
  ];
  if (r.skipped) parts.push(`${count(r.skipped, "copy was", "copies were")} left alone: see the details.`);
  if (r.failed) parts.push(`${count(r.failed, "copy", "copies")} couldn't be moved: see the details.`);
  if (r.trashed)
    parts.push("One copy of each file is kept. Drive keeps the Trash for 30 days, so anything can be restored; the space frees up once the Trash is emptied.");
  return parts.join(" ");
}

/** Drive's Trash for `email`, where the person can restore copies or empty it to free the space now. */
export const driveTrashUrl = (email: string) => `https://drive.google.com/drive/trash?authuser=${encodeURIComponent(email)}`;

function errText(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
