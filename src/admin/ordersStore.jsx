import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { loadOrders, updateOrderStatus, removeOrder } from "../cart.jsx";
import { ordersEnabled, listOrders, setOrderStatus, deleteOrder } from "../orders.js";
import { realtime, DATABASE_ID, ORDERS } from "../appwrite.js";
import { AdminIcon } from "./ui.jsx";

// All orders for the admin. With Appwrite configured they come from the "orders" table
// (the admin's own sign-in gives access); without it, from this browser's local orders.
const Ctx = createContext(null);

export function AdminOrdersProvider({ children }) {
  // status: loading | ready | error
  const [state, setState] = useState({ status: ordersEnabled ? "loading" : "ready", orders: ordersEnabled ? [] : loadOrders(), error: "" });

  const load = useCallback(async () => {
    if (!ordersEnabled) return setState({ status: "ready", orders: loadOrders(), error: "" });
    setState((s) => ({ ...s, status: s.orders.length ? "ready" : "loading", error: "" }));
    try {
      setState({ status: "ready", orders: await listOrders(), error: "" });
    } catch (err) {
      setState((s) => ({ ...s, status: "error", error: err.message }));
    }
  }, []);

  useEffect(() => {
    load();
    if (!ordersEnabled) return;
    // new orders show up without a refresh
    let sub = null;
    let live = true;
    realtime
      .subscribe(`tablesdb.${DATABASE_ID}.tables.${ORDERS}.rows`, () => load())
      .then((s) => (live ? (sub = s) : s.unsubscribe()))
      .catch((err) => console.warn("Live order updates unavailable:", err?.message));
    return () => {
      live = false;
      sub?.unsubscribe();
    };
  }, [load]);

  const changeStatus = useCallback(async (number, status) => {
    if (!ordersEnabled) return setState((s) => ({ ...s, orders: updateOrderStatus(number, status) }));
    const updated = await setOrderStatus(number, status);
    setState((s) => ({ ...s, orders: s.orders.map((o) => (o.number === number ? updated : o)) }));
  }, []);

  const remove = useCallback(async (number) => {
    if (!ordersEnabled) return setState((s) => ({ ...s, orders: removeOrder(number) }));
    await deleteOrder(number);
    setState((s) => ({ ...s, orders: s.orders.filter((o) => o.number !== number) }));
  }, []);

  return <Ctx.Provider value={{ ...state, reload: load, changeStatus, remove }}>{children}</Ctx.Provider>;
}

export const useAdminOrders = () => useContext(Ctx);

// shown in Orders / Dashboard while orders load or when they can't be loaded
export function OrdersGate({ children }) {
  const { status, error, reload } = useAdminOrders();
  if (status === "loading") return <div className="adm-note">Loading orders…</div>;
  if (status === "error")
    return (
      <div className="adm-note adm-note--bad">
        <AdminIcon name="alert" />
        <span>Couldn't load orders: {error}</span>
        <button type="button" className="adm-btn adm-btn--ghost" onClick={reload}>
          Retry
        </button>
      </div>
    );
  return children;
}
