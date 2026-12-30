import { Link } from "react-router-dom";
import { isPreLaunch } from "../launch.js";
import { useSeo } from "../seo.js";
import { useCountdown, Countdown } from "./LaunchBanner.jsx";
import PageHeader from "./PageHeader.jsx";

// Wraps pages that place orders (checkout): before launch the guest view shows a notice instead.
export default function PreLaunchGate({ children }) {
  const t = useCountdown();
  if (!t || !isPreLaunch()) return children;
  return <PreLaunchNotice t={t} />;
}

function PreLaunchNotice({ t }) {
  useSeo({ title: "Ordering opens 1 January 2027", description: "Online ordering opens on 1 January 2027.", noindex: true });
  return (
    <>
      <PageHeader eyebrow="Preview mode" title="Ordering opens on 1 January 2027" lead="You're viewing a preview of our online store. Browse the full range now — checkout opens on launch day." />
      <section className="section section--tight">
        <div className="container prelaunch">
          <Countdown t={t} className="launch__count prelaunch__count" />
          <div className="prelaunch__actions">
            <Link to="/shop" className="btn btn--gold btn--lg">
              Keep browsing
            </Link>
            <Link to="/" className="btn btn--outline btn--lg">
              Back to home
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
