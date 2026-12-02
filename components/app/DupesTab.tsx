"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Account } from "@/lib/drive/api";
import { count, human, listing } from "@/lib/drive/engine";
import { findDuplicates, nameFolders, type DupeGroup, type DupeRemoval, type DupeScan } from "@/lib/drive/dupes";

type View = "all" | "across" | "within";
const PAGE = 25;

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const date = (iso: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

/**
 * Duplicates: files stored more than once, in one account or across the linked accounts, found by their content.
 * Scans every account as soon as the tab opens, biggest files first, and shows each set as soon as two copies are
 * found, while the scan carries on (also while another tab is open: the app keeps this tab mounted). The person picks
 * which copy to keep in each set (Offload suggests one) and sends the rest to the Trash, even before the scan ends.
 */
export function DupesTab({
  accounts,
  roomOrder,
  onRemove,
  gone,
  onScan,
}: {
  accounts: Account[];
  /** Account emails, most free space first: copies there are suggested for keeping. */
  roomOrder: string[];
  onRemove: (groups: DupeRemoval[], copies: number, bytes: number) => void;
  /** Copies already sent to the Trash from here: left out of the list. */
  gone: Set<string>;
  /** The scan's progress, for the activity panel. */
  onScan?: (phase: "start" | "progress" | "end", scan: DupeScan | null, error?: string) => void;
}) {
  const [scan, setScan] = useState<DupeScan | null>(null);
  const [running, setRunning] = useState(true);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState("");
  const [run, setRun] = useState(0);
  const [view, setView] = useState<View>("all");
  const [page, setPage] = useState(0);
  const [keepPick, setKeepPick] = useState<Record<string, string>>({});
  const [off, setOff] = useState<Set<string>>(new Set());
  const [, named] = useState(0);
  const stop = useRef<() => void>(() => {});
  const listTop = useRef<HTMLDivElement>(null);
  const order = useRef(roomOrder);
  order.current = roomOrder;
  const report = useRef(onScan);
  report.current = onScan;

  useEffect(() => {
    // `live` belongs to this run only, so a scan that was stopped can't pick up again when the next one starts.
    let live = true;
    let halted = false;
    let ended = false;
    let last: DupeScan | null = null;
    const end = (err = "") => {
      if (ended) return;
      ended = true;
      report.current?.("end", last, err);
    };
    stop.current = () => (halted = true);
    setScan(null);
    setRunning(true);
    setStopped(false);
    setError("");
    report.current?.("start", null);
    findDuplicates(accounts, {
      roomOrder: order.current,
      unsure: true,
      alive: () => live && !halted,
      onProgress: (s) => {
        if (!live) return;
        last = s;
        setScan(s);
        report.current?.("progress", s);
      },
    })
      .then((s) => {
        last = s;
        if (live) setScan(s);
        end();
      })
      .catch((e) => {
        if (live) setError(errText(e));
        end(errText(e));
      })
      .finally(() => live && setRunning(false));
    return () => {
      live = false;
      end();
    };
  }, [accounts, run]);

  // The scan's sets without the copies already sent to the Trash; a set left with one copy is done.
  const all = useMemo(() => {
    const out: DupeGroup[] = [];
    for (const g of scan?.groups || []) {
      const files = g.files.filter((f) => !gone.has(f.id));
      if (files.length < 2) continue;
      if (files.length === g.files.length) {
        out.push(g);
        continue;
      }
      const frees = g.size_bytes * (files.length - 1);
      out.push({
        ...g,
        files,
        copies: files.length,
        frees: human(frees),
        frees_bytes: frees,
        across_accounts: new Set(files.map((f) => f.account)).size > 1,
        keep: files.some((f) => f.id === g.keep) ? g.keep : files[0].id,
      });
    }
    return out.sort((a, b) => b.frees_bytes - a.frees_bytes || a.name.localeCompare(b.name));
  }, [scan, gone]);
  const total = useMemo(() => {
    const per = new Map<string, number>();
    let copies = 0;
    let bytes = 0;
    for (const g of all) {
      copies += g.copies - 1;
      bytes += g.frees_bytes;
      for (const f of g.files) if (f.id !== g.keep) per.set(f.account, (per.get(f.account) || 0) + f.size_bytes);
    }
    return { copies, bytes, per: [...per] };
  }, [all]);
  const groups = useMemo(
    () => (view === "across" ? all.filter((g) => g.across_accounts) : view === "within" ? all.filter((g) => !g.across_accounts) : all),
    [all, view]
  );
  const pages = Math.max(1, Math.ceil(groups.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const visible = groups.slice(cur * PAGE, (cur + 1) * PAGE);
  const goTo = (p: number) => {
    setPage(Math.max(0, Math.min(pages - 1, p)));
    listTop.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  };

  // Look up which folder each visible copy is in, so the person can tell the copies apart.
  useEffect(() => {
    const files = visible.flatMap((g) => g.files).filter((f) => f.folder === undefined);
    if (!files.length) return;
    let live = true;
    nameFolders(accounts, files).then(() => live && named((n) => n + 1));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible.map((g) => g.key).join(), accounts]);

  const keepOf = (g: DupeGroup) => keepPick[g.key] || g.keep;
  const chosen = groups.filter((g) => !off.has(g.key));
  const chosenCopies = chosen.reduce((n, g) => n + g.copies - 1, 0);
  const chosenBytes = chosen.reduce((n, g) => n + g.frees_bytes, 0);
  const across = all.filter((g) => g.across_accounts).length;
  const within = all.length - across;

  const toggle = (k: string) =>
    setOff((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const remove = () => {
    const plan: DupeRemoval[] = chosen.map((g) => {
      const keepId = keepOf(g);
      const kept = g.files.find((f) => f.id === keepId)!;
      return {
        keep: { id: kept.id, account: kept.account },
        remove: g.files.filter((f) => f.id !== keepId).map((f) => ({ id: f.id, account: f.account })),
      };
    });
    onRemove(plan, chosenCopies, chosenBytes);
  };

  return (
    <div className="dp">
      <p className="oa-hint">
        Finds files stored more than once{accounts.length > 1 ? ", in one account or across your accounts," : ""} by what&rsquo;s
        inside them, whatever they&rsquo;re called. Pick the copy to keep in each set; the rest go to the Trash.
      </p>

      <div className="dp-sum" aria-live="polite">
        <div>
          <b>{scan ? human(total.bytes) : "…"}</b>
          <span>
            {all.length
              ? `in ${count(total.copies, "extra copy", "extra copies")} of ${count(all.length, "file")}${running ? " so far" : ""}`
              : running
                ? "to free, looking…"
                : "to free"}
          </span>
        </div>
        {total.per.length > 0 && accounts.length > 1 && (
          <p className="oa-fine">Removing them frees {listing(total.per.map(([e, b]) => `${human(b)} in ${e}`))}.</p>
        )}
        <p className={running ? "oa-loading dp-status" : "oa-fine dp-status"}>
          {running
            ? `Checked ${(scan?.checked || 0).toLocaleString("en-US")} files${scan && scan.complete_down_to_bytes ? `, every file over ${scan.complete_down_to} so far` : ""}, biggest first…`
            : error
              ? ""
              : stopped
                ? `Stopped after ${count(scan?.checked || 0, "file")}: every file over ${scan?.complete_down_to} is checked.`
                : `Checked every file in ${accounts.length > 1 ? `all ${accounts.length} accounts` : accounts[0].e} (${count(scan?.checked || 0, "file")}).`}
          {running ? (
            <button
              className="oa-link"
              onClick={() => {
                stop.current();
                setStopped(true);
              }}
            >
              Stop
            </button>
          ) : (
            <button className="oa-link" onClick={() => setRun((n) => n + 1)}>
              Check again
            </button>
          )}
        </p>
      </div>

      {error && <p className="oa-note bad">{error}</p>}

      {all.length > 0 && accounts.length > 1 && (
        <div className="oa-filters">
          <div className="oa-seg" role="group" aria-label="Show">
            {(
              [
                ["all", `All ${all.length}`],
                ["across", `Across accounts ${across}`],
                ["within", `In one account ${within}`],
              ] as [View, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                aria-pressed={view === k}
                onClick={() => {
                  setView(k);
                  setPage(0);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {scan && !running && !error && groups.length === 0 && (
        <p className="oa-empty">{all.length ? "None of these here." : "No duplicates. Every file is stored once."}</p>
      )}

      <div ref={listTop} className="dp-anchor" />
      {groups.length > PAGE && (
        <Pager
          page={cur}
          pages={pages}
          total={groups.length}
          onPage={goTo}
          pageOff={visible.every((g) => off.has(g.key))}
          onTogglePage={(on) =>
            setOff((s) => {
              const n = new Set(s);
              for (const g of visible) on ? n.delete(g.key) : n.add(g.key);
              return n;
            })
          }
        />
      )}
      <ul className="dp-groups">
        {visible.map((g) => {
          const keepId = keepOf(g);
          const on = !off.has(g.key);
          const thumb = g.files.find((f) => f.thumb)?.thumb;
          return (
            <li key={g.key} className={on ? "" : "is-off"}>
              <div className="dp-head">
                <input type="checkbox" className="ck" aria-label={`Clean up ${g.name}`} checked={on} onChange={() => toggle(g.key)} />
                <span className="dp-thumb">{thumb ? <img src={thumb} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <FileIcon />}</span>
                <span className="dp-title">
                  <b title={g.name}>{g.name}</b>
                  <span>
                    {g.copies} copies of {g.size}
                    {g.across_accounts ? " · across accounts" : ""}
                    {g.sure ? "" : " · still checking for more copies"}
                  </span>
                </span>
                <span className="dp-frees">frees {g.frees}</span>
              </div>
              <ul className="dp-copies">
                {g.files.map((f) => {
                  const keep = f.id === keepId;
                  return (
                    <li key={f.id} className={keep ? "is-keep" : ""}>
                      <label className="dp-pick">
                        <input
                          type="radio"
                          name={`keep-${g.key}`}
                          aria-label={`Keep the copy of ${f.name}${accounts.length > 1 ? ` in ${f.account}` : ""}${f.folder ? `, in ${f.folder}` : ""}`}
                          checked={keep}
                          onChange={() => setKeepPick((p) => ({ ...p, [g.key]: f.id }))}
                        />
                        <span>{keep ? "Keep" : on ? "Trash" : "Leave"}</span>
                      </label>
                      <a className="oa-name" href={f.link} target="_blank" rel="noreferrer" title={f.name}>
                        {f.name}
                      </a>
                      {f.folder ? <span className="dp-where">in {f.folder}</span> : null}
                      {f.shared && <span className="oa-tag">Shared</span>}
                      {accounts.length > 1 && (
                        <span className="oa-tag" title={f.account}>
                          {f.account}
                        </span>
                      )}
                      <span className="oa-date">{date(f.created)}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
      {groups.length > PAGE && <Pager page={cur} pages={pages} total={groups.length} onPage={goTo} />}

      {chosen.length > 0 && (
        <div className="oa-bar" role="region" aria-label="Clean up">
          <p>
            <b>{count(chosenCopies, "extra copy", "extra copies")}</b> in {count(chosen.length, "set")}, {human(chosenBytes)}
            {off.size > 0 ? (
              <button className="oa-link" onClick={() => setOff(new Set())}>
                Tick all
              </button>
            ) : (
              <button className="oa-link" onClick={() => setOff(new Set(groups.map((g) => g.key)))}>
                Untick all
              </button>
            )}
          </p>
          <button className="btn btn-main" onClick={remove}>
            Move extra copies to Trash
          </button>
        </div>
      )}
    </div>
  );
}

/** Page numbers to show: the first, the last, and two either side of the current one, with gaps as null. */
function pageList(page: number, pages: number): (number | null)[] {
  const keep = new Set([0, pages - 1, page - 2, page - 1, page, page + 1, page + 2].filter((p) => p >= 0 && p < pages));
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i && p - sorted[i - 1] > 1) out.push(p - sorted[i - 1] === 2 ? p - 1 : null);
    out.push(p);
  });
  return out;
}

function Pager({
  page,
  pages,
  total,
  onPage,
  pageOff,
  onTogglePage,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  /** Whether every set on this page is unticked; with onTogglePage, shows Tick / Untick this page. */
  pageOff?: boolean;
  onTogglePage?: (on: boolean) => void;
}) {
  const from = page * PAGE + 1;
  const to = Math.min(total, (page + 1) * PAGE);
  return (
    <nav className="dp-pager" aria-label="Pages of duplicate sets">
      <span className="dp-range">
        Sets {from.toLocaleString("en-US")}–{to.toLocaleString("en-US")} of {total.toLocaleString("en-US")}
        {onTogglePage && (
          <button className="oa-link" onClick={() => onTogglePage(!!pageOff)}>
            {pageOff ? "Tick this page" : "Untick this page"}
          </button>
        )}
      </span>
      <span className="dp-pages">
        <button className="dp-pg" onClick={() => onPage(page - 1)} disabled={page === 0} aria-label="Previous page">
          ‹
        </button>
        {pageList(page, pages).map((p, i) =>
          p === null ? (
            <span key={`gap${i}`} className="dp-gap" aria-hidden="true">
              …
            </span>
          ) : (
            <button key={p} className="dp-pg" aria-current={p === page ? "page" : undefined} aria-label={`Page ${p + 1}`} onClick={() => onPage(p)}>
              {p + 1}
            </button>
          )
        )}
        <button className="dp-pg" onClick={() => onPage(page + 1)} disabled={page >= pages - 1} aria-label="Next page">
          ›
        </button>
      </span>
    </nav>
  );
}

function FileIcon() {
  return (
    <svg className="oa-ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
    </svg>
  );
}
