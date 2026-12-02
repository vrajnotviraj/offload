"use client";

import { useState } from "react";
import { APP_URL } from "@/lib/site";

type Stage = "pick" | "confirm" | "done";
type Copy = { id: string; name: string; account: string; folder: string };
type DupeSet = { key: string; name: string; mb: number; swatch: string; copies: Copy[] };

const MAIN = "you@gmail.com";
const ARCHIVE = "you.archive@gmail.com";

// Sample sets, biggest saving first, as the real tab shows them. The first copy is the one Offload suggests keeping.
const SETS: DupeSet[] = [
  {
    key: "goa",
    name: "Goa trip 2023.mp4",
    mb: 1843,
    swatch: "#7AA6C2",
    copies: [
      { id: "goa-b", name: "Goa trip 2023.mp4", account: ARCHIVE, folder: "Backups" },
      { id: "goa-a", name: "Goa trip 2023.mp4", account: MAIN, folder: "Photos 2023" },
    ],
  },
  {
    key: "wed",
    name: "Wedding highlights.mov",
    mb: 920,
    swatch: "#D9A273",
    copies: [
      { id: "wed-c", name: "wedding-final.mov", account: ARCHIVE, folder: "Backups" },
      { id: "wed-a", name: "Wedding highlights.mov", account: MAIN, folder: "Wedding" },
      { id: "wed-b", name: "Wedding highlights (1).mov", account: MAIN, folder: "Wedding" },
    ],
  },
  {
    key: "img",
    name: "IMG_2041.JPG",
    mb: 6.2,
    swatch: "#9BBF85",
    copies: [
      { id: "img-a", name: "IMG_2041.JPG", account: MAIN, folder: "Photos 2023" },
      { id: "img-b", name: "Copy of IMG_2041.JPG", account: MAIN, folder: "My Drive" },
    ],
  },
];

const size = (mb: number) => (mb >= 1024 ? `${(mb / 1024).toFixed(1).replace(/\.0$/, "")} GB` : `${Math.round(mb * 10) / 10} MB`);

/** The home page's try-it card for Duplicates: pick the copy to keep in each set, untick sets, then "trash" the rest. */
export function DupesDemo() {
  const [keep, setKeep] = useState<Record<string, string>>(() => Object.fromEntries(SETS.map((s) => [s.key, s.copies[0].id])));
  const [off, setOff] = useState<string[]>([]);
  const [stage, setStage] = useState<Stage>("pick");

  const chosen = SETS.filter((s) => !off.includes(s.key));
  const copies = chosen.reduce((n, s) => n + s.copies.length - 1, 0);
  const mb = chosen.reduce((n, s) => n + s.mb * (s.copies.length - 1), 0);
  const fromMain = chosen.reduce(
    (n, s) => n + s.copies.filter((c) => c.id !== keep[s.key] && c.account === MAIN).length * s.mb,
    0
  );

  const reset = () => setStage("pick");

  return (
    <div className="gdemo ddemo" aria-label="Try it: choose which copy of each file to keep">
      <div className="demo-h">
        <span>Duplicates in 2 accounts</span>
        <span className="demo-hint">Try it, tap Keep</span>
      </div>

      {stage === "done" ? (
        <div className="gdone">
          <b>
            Moved {copies} extra {copies === 1 ? "copy" : "copies"} ({size(mb)}) to Trash.
          </b>{" "}
          One copy of each file is kept. Empty Drive&rsquo;s Trash to get the space back now, or restore anything within 30 days.
          <div className="gactions">
            <a className="btn btn-main" href={APP_URL}>
              Find duplicates in your Drive
            </a>
            <button type="button" className="btn btn-quiet" onClick={reset}>
              Try again
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="gcount">
            <b>{size(mb)}</b> to free
            {fromMain ? (Math.abs(fromMain - mb) < 0.05 ? `, all of it in ${MAIN}` : `, ${size(fromMain)} of it in ${MAIN}`) : ""}
          </p>
          <ul className="dd-sets">
            {SETS.map((s) => {
              const on = !off.includes(s.key);
              return (
                <li key={s.key} className={on ? "" : "is-off"}>
                  <div className="dd-head">
                    <input
                      type="checkbox"
                      className="ck"
                      aria-label={`Clean up ${s.name}`}
                      checked={on}
                      onChange={() => {
                        reset();
                        setOff((o) => (o.includes(s.key) ? o.filter((k) => k !== s.key) : [...o, s.key]));
                      }}
                    />
                    <span className="dd-sw" style={{ background: s.swatch }} aria-hidden="true" />
                    <span className="gmain">
                      <span className="nm">{s.name}</span>
                      <span className="gsub">
                        {s.copies.length} copies of {size(s.mb)}
                        {new Set(s.copies.map((c) => c.account)).size > 1 ? " · across accounts" : ""}
                      </span>
                    </span>
                  </div>
                  <ul className="dd-copies">
                    {s.copies.map((c) => {
                      const kept = keep[s.key] === c.id;
                      return (
                        <li key={c.id} className={kept ? "is-keep" : ""}>
                          <label>
                            <input
                              type="radio"
                              name={`dd-${s.key}`}
                              checked={kept}
                              aria-label={`Keep the copy in ${c.account}, ${c.folder}`}
                              onChange={() => {
                                reset();
                                setKeep((k) => ({ ...k, [s.key]: c.id }));
                              }}
                            />
                            <span className="dd-verb">{kept ? "Keep" : on ? "Trash" : "Leave"}</span>
                          </label>
                          <span className="dd-acct">{c.account === MAIN ? "you@" : "archive@"}</span>
                          <span className="dd-where">{c.folder}</span>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
          <div className="demo-foot">
            {stage === "confirm" ? (
              <>
                <b>
                  Move {copies} {copies === 1 ? "copy" : "copies"} to Trash?
                </b>
                <span className="gactions">
                  <button type="button" className="btn btn-quiet" onClick={reset}>
                    Cancel
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => setStage("done")}>
                    Yes, move to Trash
                  </button>
                </span>
              </>
            ) : (
              <>
                <span>Compared by content, not name.</span>
                <button type="button" className="btn btn-main" disabled={!copies} onClick={() => setStage("confirm")}>
                  Trash {copies || ""} extra {copies === 1 ? "copy" : "copies"}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}
