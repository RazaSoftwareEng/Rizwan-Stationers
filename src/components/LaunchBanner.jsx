import { useEffect, useState } from "react";
import { timeLeft, isPreLaunch, openLaunchPopup } from "../launch.js";

const pad = (n) => String(n).padStart(2, "0");

// live countdown, re-rendering every second until launch
export function useCountdown() {
  const [t, setT] = useState(timeLeft);
  useEffect(() => {
    if (!t) return;
    const id = setInterval(() => setT(timeLeft()), 1000);
    return () => clearInterval(id);
  }, [t === null]); // eslint-disable-line react-hooks/exhaustive-deps
  return t;
}

export function Countdown({ t, className = "launch__count" }) {
  const units = [
    ["days", t.days],
    ["hrs", t.hours],
    ["min", t.minutes],
    ["sec", t.seconds],
  ];
  return (
    <div className={className} role="timer" aria-label={`${t.days} days, ${t.hours} hours and ${t.minutes} minutes to launch`}>
      {units.map(([label, value]) => (
        <span key={label} className="launch__unit" aria-hidden="true">
          <b>{label === "days" ? value : pad(value)}</b>
          <small>{label}</small>
        </span>
      ))}
    </div>
  );
}

// "Coming soon" strip at the top of every page; hides itself after launch
export default function LaunchBanner() {
  const t = useCountdown();
  if (!t) return null;
  return (
    <section className="launch" aria-label="Launch announcement">
      <div className="container launch__inner">
        <p className="launch__text">
          <span className="launch__badge">Coming soon</span>
          <span>
            {isPreLaunch() ? "You're viewing a preview — " : "Our online store "}
            <strong>{isPreLaunch() ? "ordering opens on 1 January 2027" : "launches on 1 January 2027"}</strong>
          </span>
          <button type="button" className="launch__more" onClick={() => openLaunchPopup()} title="See launch details">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            {isPreLaunch() ? "Guest view" : "Admin view"}
          </button>
        </p>
        <Countdown t={t} />
      </div>
    </section>
  );
}
