import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { shop } from "../data/shop.js";
import { isPreLaunch } from "../launch.js";
import { useCountdown, Countdown } from "./LaunchBanner.jsx";
import Icon from "./Icon.jsx";

// Grand-opening popup, until launch. It opens every time the homepage is opened (or refreshed),
// whenever a visitor tries to order in the preview, and from the top bar's "Guest view" button.
// Closing it leaves the visitor in the guest view: browse everything, order from launch day.
export default function LaunchPopup() {
  const t = useCountdown();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("visit");
  const closeBtn = useRef(null);
  const { pathname } = useLocation();
  const [landing] = useState(pathname);

  useEffect(() => {
    if (!t) return;
    // landed on the homepage: show it after a short pause, so the page is visible behind it first
    const id = landing === "/" ? setTimeout(() => setOpen(true), 600) : null;
    const onOpen = (e) => {
      setReason(e.detail?.reason || "visit");
      setOpen(true);
    };
    window.addEventListener("rs:launch-popup", onOpen);
    return () => {
      clearTimeout(id);
      window.removeEventListener("rs:launch-popup", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => closeBtn.current?.focus());
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    setOpen(false);
    setReason("visit");
  }

  if (!open || !t) return null;
  const ordering = reason === "order";

  return (
    <div className="lpop" role="dialog" aria-modal="true" aria-labelledby="lpop-title">
      <button type="button" className="lpop__scrim" aria-label="Close" onClick={close} tabIndex={-1} />
      <div className="lpop__card">
        <button type="button" className="lpop__x" onClick={close} aria-label="Close" ref={closeBtn}>
          <Icon name="close" />
        </button>
        <img className="lpop__seal" src="/seal.png" alt="" width="84" height="84" />
        <p className="lpop__eyebrow">{ordering ? "Ordering opens soon" : "Grand opening"}</p>
        <h2 id="lpop-title" className="lpop__title">
          {ordering ? (
            <>
              Orders open on <em>1 January 2027</em>
            </>
          ) : (
            <>
              Our online store launches on <em>1 January 2027</em>
            </>
          )}
        </h2>
        <p className="lpop__lead">
          {ordering
            ? "The shop is in preview mode until launch, so items can't be added to the cart yet. Keep browsing — everything you see will be ready to order on launch day."
            : "Rizwan Stationer — Main Urdu Bazar, Lahore, since 1995 — is coming online. Take a look around the full range now; ordering opens the moment we launch."}
        </p>
        <Countdown t={t} className="launch__count lpop__count" />
        {!isPreLaunch() && <p className="lpop__admin">You&apos;re signed in as admin — ordering stays open for you, so you can test checkout.</p>}
        <ul className="lpop__points">
          <li>
            <Icon name="check" /> Browse every product and price
          </li>
          <li>
            <Icon name="check" /> Online ordering from 1 January 2027
          </li>
          <li>
            <Icon name="check" /> Questions? We&apos;re on WhatsApp
          </li>
        </ul>
        <div className="lpop__actions">
          <button type="button" className="btn btn--gold btn--lg" onClick={close}>
            {ordering ? "Keep browsing" : "Browse the preview"}
            <Icon name="arrow" />
          </button>
          <a className="btn btn--outline btn--lg" href={`https://wa.me/${shop.whatsapp}`} target="_blank" rel="noopener noreferrer">
            Chat on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
