"use client";

import { useState } from "react";
import type { Account } from "@/lib/drive/api";
import { APPDATA_SCOPE } from "@/lib/drive/api";
import { allowScope, hasScope } from "@/lib/drive/browserAuth";
import { count } from "@/lib/drive/engine";
import { HEADROOM, normalise, planBalance, saveSettings, type BalancePlan, type BalanceSettings } from "@/lib/drive/balance";

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The Settings window's auto-balance section: what to keep the main account under, what may move, and how. */
export function BalanceSettingsForm({
  accounts,
  settings,
  onSaved,
}: {
  accounts: Account[];
  /** null: not loaded, because Offload hasn't been allowed its private notes yet. */
  settings: BalanceSettings | null;
  onSaved: (s: BalanceSettings) => void;
}) {
  const main = accounts[0];
  const [allowed, setAllowed] = useState(() => hasScope(main.e, APPDATA_SCOPE));
  const [form, setForm] = useState<BalanceSettings>(() => settings || normalise({}));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState<BalancePlan | null>(null);
  const [checking, setChecking] = useState(false);

  const set = <K extends keyof BalanceSettings>(k: K, v: BalanceSettings[K]) => {
    setSaved(false);
    setPreview(null);
    setForm((f) => ({ ...f, [k]: v }));
  };

  if (accounts.length < 2) {
    return <p className="oa-empty">Add a second account first: auto-balancing moves files from {main.e} to your other accounts.</p>;
  }

  if (!allowed) {
    return (
      <div className="bl-allow">
        <p>
          Offload keeps your auto-balance settings in a small private note in <b>{main.e}</b>&rsquo;s Drive, so the web app,
          your AI app and the Telegram bot all use the same ones. The note is hidden from Drive, uses no storage, and holds only
          these settings.
        </p>
        {error && <p className="oa-note bad">{error}</p>}
        <button
          className="btn btn-main"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError("");
            allowScope(main.e, APPDATA_SCOPE)
              .then(() => setAllowed(true))
              .catch((e) => setError(errText(e)))
              .finally(() => setBusy(false));
          }}
        >
          {busy ? "Waiting for Google…" : "Allow Offload's private notes"}
        </button>
      </div>
    );
  }

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const s = await saveSettings(main, form);
      setForm(s);
      setSaved(true);
      onSaved(s);
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setChecking(true);
    setError("");
    try {
      // Check with the settings as they are on screen, as if switched on from now if they aren't saved yet.
      setPreview(await planBalance(accounts, normalise({ ...form, on: true }, form)));
    } catch (e) {
      setError(errText(e));
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="bl">
      <label className="bl-switch">
        <input type="checkbox" className="ck" checked={form.on} onChange={(e) => set("on", e.target.checked)} />
        <span>
          <b>Auto-balance {main.e}</b>
          <span>When it fills up, hand files over to your other accounts, the one with the most room first.</span>
        </span>
      </label>

      <fieldset className="bl-grid" disabled={!form.on}>
        <label>
          <span>Keep {main.e} under</span>
          <select value={form.keepBelow} onChange={(e) => set("keepBelow", Number(e.target.value))}>
            {[50, 60, 70, 75, 80, 85, 90, 95].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Don&rsquo;t fill other accounts past</span>
          <select value={form.receiverMax} onChange={(e) => set("receiverMax", Number(e.target.value))}>
            {[70, 75, 80, 85, 90, 95].map((n) => (
              <option key={n} value={n}>
                {n}%
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Which files</span>
          <select value={form.kinds} onChange={(e) => set("kinds", e.target.value as BalanceSettings["kinds"])}>
            <option value="all">All files</option>
            <option value="media">Photos and videos only</option>
          </select>
        </label>
        <label>
          <span>Skip files smaller than</span>
          <select value={form.minMb} onChange={(e) => set("minMb", Number(e.target.value))}>
            <option value={0}>Move any size</option>
            <option value={1}>1 MB</option>
            <option value={10}>10 MB</option>
            <option value={100}>100 MB</option>
          </select>
        </label>

        <div className="bl-radios" role="radiogroup" aria-label="What moves">
          <span>What moves</span>
          <label>
            <input type="radio" name="bl-what" checked={form.what === "new"} onChange={() => set("what", "new")} />
            <span>
              <b>New files only</b>, biggest first
              <em>{form.on && form.since ? `Added since ${day(form.since)}` : "Added after you turn this on"}. Older files stay put.</em>
            </span>
          </label>
          <label>
            <input type="radio" name="bl-what" checked={form.what === "any"} onChange={() => set("what", "any")} />
            <span>
              <b>Any file</b>, the ones you haven&rsquo;t touched longest first
              <em>Old files go first, so what you work on stays.</em>
            </span>
          </label>
        </div>

        <div className="bl-radios" role="radiogroup" aria-label="When it's time">
          <span>When it&rsquo;s time</span>
          <label>
            <input type="radio" name="bl-mode" checked={form.mode === "ask"} onChange={() => set("mode", "ask")} />
            <span>
              <b>Ask me first</b>
              <em>Offload shows what it would move and waits for your yes.</em>
            </span>
          </label>
          <label>
            <input type="radio" name="bl-mode" checked={form.mode === "auto"} onChange={() => set("mode", "auto")} />
            <span>
              <b>Move automatically</b>
              <em>Offload moves them and tells you what it did.</em>
            </span>
          </label>
        </div>
      </fieldset>

      <ul className="bl-facts">
        <li>
          Moved files stay in the same folders in {main.e}, and it keeps edit access. Only ownership changes, so they count
          against the other account&rsquo;s storage. Nothing is copied or deleted.
        </li>
        <li>
          Once {main.e} passes {form.keepBelow}%, Offload moves files until it&rsquo;s back under {form.keepBelow - HEADROOM}%, so it
          doesn&rsquo;t run again the next day for a few megabytes.
        </li>
        <li>
          Offload checks whenever you open it here, once a day from the Telegram bot, and from your AI app if you set up its daily
          check.
        </li>
      </ul>

      {error && <p className="oa-note bad">{error}</p>}
      {preview && <p className="oa-note">{preview.message}</p>}

      <div className="oa-actions">
        <button className="btn btn-main" onClick={save} disabled={busy}>
          {busy ? "Saving…" : saved ? "Saved" : "Save"}
        </button>
        <button className="btn btn-quiet" onClick={check} disabled={checking}>
          {checking ? "Checking…" : "Check now"}
        </button>
      </div>
      {settings?.last && (
        <p className="oa-fine">
          Last balance: {count(settings.last.files, "file")} moved to {settings.last.to.join(", ")} on {day(settings.last.at)}.
        </p>
      )}
    </div>
  );
}

/** The list of files a balance would move, for "Review". */
export function BalanceReview({ plan }: { plan: BalancePlan }) {
  const shown = plan.moves.slice(0, 40);
  return (
    <>
      <p>{plan.message}</p>
      <ul className="oa-list bl-review">
        {shown.map((m) => (
          <li key={m.id}>
            <span className="oa-name" title={m.name}>
              {m.name}
            </span>
            <span className="oa-tag" title={m.to}>
              to {m.to}
            </span>
            <span className="oa-size">{m.size}</span>
          </li>
        ))}
      </ul>
      {plan.moves.length > shown.length && <p className="oa-fine">And {count(plan.moves.length - shown.length, "more file")}.</p>}
    </>
  );
}
