"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The home page's sample Telegram chat. It plays itself when scrolled into view: you send a command, the bot shows
 * "typing…", then answers; the Move button gets tapped and the move finishes. Then it starts over while it's on screen.
 * The server renders the whole chat, so with no JavaScript or with reduced motion it simply shows as it is.
 */

type Msg = { me?: boolean; body: React.ReactNode; buttons?: boolean };

const MSGS: Msg[] = [
  { me: true, body: "/storage" },
  {
    body: (
      <>
        <b>1. you@gmail.com</b> (main)
        <br />
        <span className="tg-bar" style={{ "--p": "95%" } as React.CSSProperties} />
        14.2 GB of 15 GB (95%)
        <br />
        <b>2. you.backup@gmail.com</b>
        <br />
        <span className="tg-bar tg-bar-ok" style={{ "--p": "7%" } as React.CSSProperties} />
        1.1 GB of 15 GB (7%)
      </>
    ),
  },
  { me: true, body: "/big videos" },
  {
    body: (
      <>
        <b>Biggest videos in you@gmail.com</b>
        <br />
        1. Goa trip.mp4 · 3.1 GB
        <br />
        2. Wedding highlights.mov · 2.4 GB
        <br />
        3. Birthday.mp4 · 860 MB
      </>
    ),
  },
  { me: true, body: "/move 1 2" },
  { body: <>Move 2 items (5.5 GB) to you.backup@gmail.com?</>, buttons: true },
  { body: <>✅ Moved 2 files. 5.5 GB freed in you@gmail.com.</> },
];

/** What happens, in order: [ms to wait, action]. "show" reveals the next message; "type" shows typing… first. */
const SCRIPT: [number, "show" | "type" | "tap"][] = [
  [500, "show"], [500, "type"], [900, "show"],
  [1200, "show"], [500, "type"], [900, "show"],
  [1300, "show"], [500, "type"], [800, "show"],
  [1100, "tap"], [600, "type"], [1100, "show"],
];

export function TelegramDemo() {
  const root = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(MSGS.length);
  const [typing, setTyping] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!("IntersectionObserver" in window) || !root.current) return;
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting), { threshold: 0.35 });
    io.observe(root.current);
    return () => io.disconnect();
  }, []);

  // Lights up the point beside the chat that matches what the chat is showing (see .tg-block[data-step]).
  useEffect(() => {
    const section = root.current?.closest("section");
    if (!section) return;
    if (!playing) return void delete section.dataset.step;
    section.dataset.step = shown === 0 ? "" : shown <= 4 ? "1" : shown <= 6 ? "2" : "3";
  }, [shown, playing]);

  useEffect(() => {
    if (!playing) return;
    let cancelled = false;
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((r) => timers.push(window.setTimeout(r, ms)));
    (async () => {
      while (!cancelled) {
        setShown(0);
        setTapped(false);
        setTyping(false);
        let n = 0;
        for (const [ms, action] of SCRIPT) {
          await wait(ms);
          if (cancelled) return;
          if (action === "type") setTyping(true);
          else if (action === "tap") setTapped(true);
          else {
            setTyping(false);
            setShown(++n);
          }
        }
        await wait(4500);
      }
    })();
    return () => {
      cancelled = true;
      timers.forEach(clearTimeout);
    };
  }, [playing]);

  return (
    <div className="tg-chat" ref={root} aria-hidden="true">
      <div className="tg-top">
        <span className="tg-avatar">O</span>
        <span>
          <b>Offload</b>
          <small className={typing ? "tg-typing" : undefined}>
            {typing ? (
              <>
                typing<i />
                <i />
                <i />
              </>
            ) : (
              "bot"
            )}
          </small>
        </span>
      </div>
      <div className="tg-msgs">
        {MSGS.map((m, i) => (
          <p key={i} className={`${m.me ? "tg-me" : "tg-bot"}${i < shown ? " tg-in" : " tg-wait"}`}>
            {m.body}
            {m.buttons && (
              <span className="tg-btns">
                <span className={tapped ? "tg-tap" : undefined}>✅ Move them</span>
                <span>Cancel</span>
              </span>
            )}
          </p>
        ))}
      </div>
    </div>
  );
}
