"use client";

import { useState } from "react";
import { APP_URL } from "@/lib/site";

type Stage = "plan" | "done";
type NewFile = { name: string; mb: number; added: string; swatch: string };

const TOTAL = 15;
const MAIN = { e: "you@gmail.com", used: 13.2 };
const OTHER = { e: "you.archive@gmail.com", used: 4.1 };
const RECEIVER_MAX = 90;
const HEADROOM = 5;
const LIMITS = [70, 75, 80, 85];

// New files in the main account since auto-balancing was switched on, biggest first, as the planner reads them.
const FILES: NewFile[] = [
  { name: "Diwali 2026.mp4", mb: 1638, added: "Today", swatch: "#D9A273" },
  { name: "Phone backup Nov.zip", mb: 900, added: "Yesterday", swatch: "#B7B0A0" },
  { name: "Wedding raw 2.mov", mb: 700, added: "Yesterday", swatch: "#7AA6C2" },
  { name: "Dance recital.mov", mb: 450, added: "2 days ago", swatch: "#9BBF85" },
  { name: "IMG_5531.HEIC", mb: 3, added: "Today", swatch: "#C9A0B8" },
];

const pct = (gb: number) => Math.round((gb / TOTAL) * 100);
const gbOf = (f: NewFile) => f.mb / 1024;
const size = (gb: number) => (gb >= 1 ? `${gb.toFixed(1).replace(/\.0$/, "")} GB` : `${Math.max(1, Math.round(gb * 1024))} MB`);

/** The same rule the real planner uses: over the limit, move the biggest new files until it's 5 points under. */
function plan(limit: number) {
  if (pct(MAIN.used) <= limit) return { moving: [] as NewFile[], gb: 0 };
  const need = MAIN.used - ((limit - HEADROOM) / 100) * TOTAL;
  let room = (RECEIVER_MAX / 100) * TOTAL - OTHER.used;
  const moving: NewFile[] = [];
  let gb = 0;
  for (const f of FILES) {
    if (gb >= need) break;
    if (gbOf(f) > room) continue;
    moving.push(f);
    gb += gbOf(f);
    room -= gbOf(f);
  }
  return { moving, gb };
}

function Bar({ label, before, after, limit }: { label: string; before: number; after: number; limit?: number }) {
  const lo = Math.min(before, after);
  const hi = Math.max(before, after);
  return (
    <div className="bd-acct">
      <div className="bd-row">
        <span className="bd-name">{label}</span>
        <span className="bd-pct">
          {pct(before)}%{after !== before && <> &rarr; <b>{pct(after)}%</b></>}
        </span>
      </div>
      <div className="bd-bar" aria-hidden="true">
        <span className="bd-fill" style={{ width: `${(lo / TOTAL) * 100}%` }} />
        {hi > lo && (
          <span
            className={after < before ? "bd-out" : "bd-in"}
            style={{ left: `${(lo / TOTAL) * 100}%`, width: `${((hi - lo) / TOTAL) * 100}%` }}
          />
        )}
        {limit !== undefined && <span className="bd-limit" style={{ left: `${limit}%` }} />}
      </div>
    </div>
  );
}

/** The home page's try-it card for auto-balancing: pick a limit, see what would move, then "move" it. */
export function BalanceDemo() {
  const [limit, setLimit] = useState(80);
  const [stage, setStage] = useState<Stage>("plan");
  const { moving, gb } = plan(limit);
  const done = stage === "done";
  const mainAfter = MAIN.used - gb;
  const otherAfter = OTHER.used + gb;
  const n = moving.length;

  return (
    <div className="gdemo bdemo" aria-label="Try it: auto-balance your main Google account">
      <div className="demo-h">
        <span>Auto-balance</span>
        <span className="demo-hint">Try it, pick a limit</span>
      </div>

      <div className="gchips" role="group" aria-label={`Keep ${MAIN.e} under`}>
        <span className="bd-chips-label">Keep main under</span>
        {LIMITS.map((l) => (
          <button
            key={l}
            type="button"
            className="gchip"
            aria-pressed={limit === l}
            onClick={() => {
              setLimit(l);
              setStage("plan");
            }}
          >
            {l}%
          </button>
        ))}
      </div>

      <div className="bd-accts">
        <Bar label={MAIN.e} before={done ? mainAfter : MAIN.used} after={mainAfter} limit={limit} />
        <Bar label={OTHER.e} before={done ? otherAfter : OTHER.used} after={otherAfter} />
      </div>

      {done ? (
        <div className="gdone">
          <b>
            Moved {n} {n === 1 ? "file" : "files"} ({size(gb)}) to {OTHER.e}.
          </b>{" "}
          {MAIN.e} is at {pct(mainAfter)}%. The files are still in the same folders in your main Drive; they just count against
          the archive&rsquo;s storage now.
          <div className="gactions">
            <a className="btn btn-main" href={APP_URL}>
              Turn on auto-balancing
            </a>
            <button type="button" className="btn btn-quiet" onClick={() => setStage("plan")}>
              Try again
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="gcount bd-msg">
            {n ? (
              <>
                <b>{pct(MAIN.used)}%</b> is over your {limit}% limit. Moving the {n === 1 ? "biggest new file" : `${n} biggest new files`}{" "}
                brings it to {pct(mainAfter)}%.
              </>
            ) : (
              <>
                <b>{pct(MAIN.used)}%</b> is under your {limit}% limit, so nothing moves.
              </>
            )}
          </p>
          <ul className="glist bd-files">
            {FILES.map((f) => {
              const on = moving.includes(f);
              return (
                <li key={f.name} className={on ? "is-on" : ""}>
                  <span className="dd-sw bd-sw" style={{ background: f.swatch }} aria-hidden="true" />
                  <span className="gmain">
                    <span className="nm">{f.name}</span>
                    <span className="gsub">
                      {size(gbOf(f))} · added {f.added.toLowerCase()}
                    </span>
                  </span>
                  <span className="bd-to">{on ? "→ archive@" : "stays"}</span>
                </li>
              );
            })}
          </ul>
          <div className="demo-foot">
            <span>Only files added since you turned it on.</span>
            <button type="button" className="btn btn-main" disabled={!n} onClick={() => setStage("done")}>
              {n ? `Move ${n} ${n === 1 ? "file" : "files"}` : "Nothing to move"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
