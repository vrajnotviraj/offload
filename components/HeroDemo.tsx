"use client";

import { useEffect, useState } from "react";
import { APP_URL } from "@/lib/site";

const LIMIT = 15;

type Used = [number, number, number];

// One scripted run: each step is a task the manager does for you.
const STEPS: { task: string; done: string; used: Used }[] = [
  { task: "Scanning your 3 accounts", done: "3 accounts, 38 GB checked", used: [14.6, 6.2, 1.2] },
  { task: "Finding duplicate files", done: "2.4 GB of duplicates removed", used: [12.2, 6.2, 1.2] },
  { task: "Moving large files across", done: "4.6 GB moved to Account 3", used: [7.6, 6.2, 5.8] },
  { task: "Balancing storage", done: "All accounts under 60%", used: [7.6, 6.0, 6.0] },
];
const ACCOUNTS = ["you@gmail.com", "you.work@gmail.com", "you.extra@gmail.com"];
const STEP_MS = 2200;

function Meter({ email, used }: { email: string; used: number }) {
  const pct = Math.min(100, (used / LIMIT) * 100);
  const full = pct >= 90;
  return (
    <div className="acct">
      <div className="acct-top">
        <span className="meter-email">{email}</span>
        <span className="acct-val">
          <b>{used.toFixed(1)}</b> / {LIMIT} GB
        </span>
      </div>
      <div className="meter-bar" role="meter" aria-label={`${email} storage used`} aria-valuemin={0} aria-valuemax={LIMIT} aria-valuenow={Number(used.toFixed(1))}>
        <i className={full ? "is-full" : ""} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function HeroDemo() {
  // step = number of finished tasks (0..4); the task at index `step` is running.
  const [step, setStep] = useState(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setStep(STEPS.length);
      return;
    }
    const t = setInterval(() => setStep((s) => (s >= STEPS.length + 1 ? 0 : s + 1)), STEP_MS);
    return () => clearInterval(t);
  }, []);

  const shown: Used = step === 0 ? STEPS[0].used : STEPS[Math.min(step, STEPS.length) - 1].used;
  const finished = step >= STEPS.length;

  return (
    <div className="demo" aria-label="Animation: Offload scans, cleans and balances your Google accounts">
      <div className="demo-card accts">
        <div className="demo-h">
          <span>Your Google storage</span>
          <span className="demo-hint">{finished ? "All balanced" : "Working…"}</span>
        </div>
        {ACCOUNTS.map((email, i) => (
          <Meter key={email} email={email} used={shown[i]} />
        ))}
      </div>

      <div className="demo-card tasks">
        <ul className="demo-list">
          {STEPS.map((s, i) => {
            const state = i < step ? "done" : i === step ? "run" : "wait";
            return (
              <li key={s.task} className={"task " + state}>
                <span className="task-ic" aria-hidden="true">
                  
                </span>
                <span className="nm">{state === "done" ? s.done : s.task}</span>
              </li>
            );
          })}
        </ul>
        <div className="demo-foot">
          <span>
            <b>Manage all your Google storage</b> from one place
          </span>
          <a className="btn btn-main" href={APP_URL}>
            Try it free
          </a>
        </div>
      </div>
    </div>
  );
}
