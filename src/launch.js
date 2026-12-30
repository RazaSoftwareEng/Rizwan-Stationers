// Pre-launch "guest view": until the launch, visitors can browse everything but can't order.
// After LAUNCH_AT the shop is fully live on its own — nothing to switch off by hand.
export const LAUNCH_AT = new Date("2027-01-01T00:00:00+05:00"); // 1 January 2027, midnight in Pakistan

// signed-in admins keep full access, so checkout can be tested before launch
function isAdmin() {
  try {
    return !!JSON.parse(localStorage.getItem("rs-admin-user"))?.email;
  } catch {
    return false;
  }
}

export const isPreLaunch = () => Date.now() < LAUNCH_AT.getTime() && !isAdmin();

// opens the launch popup; reason "order" = the visitor just tried to buy something
export function openLaunchPopup(reason = "visit") {
  window.dispatchEvent(new CustomEvent("rs:launch-popup", { detail: { reason } }));
}

export function timeLeft() {
  const ms = LAUNCH_AT.getTime() - Date.now();
  if (ms <= 0) return null;
  const s = Math.floor(ms / 1000);
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 };
}
