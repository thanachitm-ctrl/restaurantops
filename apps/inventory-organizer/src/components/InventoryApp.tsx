"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { formatWhen } from "@/lib/dates";
import { money, qtyLabel } from "@/lib/numbers";
import type {
  Item,
  PurchaseOrder,
  ReorderSuggestion,
  Role,
  SessionInfo,
  Shop,
  StorageArea,
  Vendor,
  WasteEntry,
} from "@/lib/types";
import { WASTE_REASONS, WEEKDAYS } from "@/lib/types";

type Tab = "count" | "waste" | "items" | "order";

type Bootstrap = {
  shop: Shop;
  shops: Shop[];
  areas: StorageArea[];
  vendors: Vendor[];
  items: Item[];
  expiring: Item[];
  deliveries: PurchaseOrder[];
  wasteToday: WasteEntry[];
  today: string;
  weekday: string;
  session: SessionInfo;
};

type View =
  | { name: "home" }
  | { name: "area"; areaId: string; focusItemId?: string }
  | { name: "item"; itemId?: string }
  | { name: "delivery"; orderId: string }
  | { name: "settings" };

type OrderBoard = {
  dueVendors: Vendor[];
  groups: { vendor: Vendor; items: ReorderSuggestion[]; estimatedTotal?: number }[];
};

const emptyItemForm = {
  name: "",
  storageAreaId: "",
  countUnit: "each",
  orderUnit: "",
  packSize: "1",
  onHand: "0",
  parLevel: "0",
  reorderThreshold: "0",
  reorderQuantity: "0",
  vendorId: "",
  unitCost: "0",
  expirationDate: "",
};

export function InventoryApp() {
  const [data, setData] = useState<Bootstrap | null>(null);
  const [tab, setTab] = useState<Tab>("count");
  const [view, setView] = useState<View>({ name: "home" });
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const next = await api<Bootstrap>("/api/bootstrap");
    setData(next);
    return next;
  }, []);

  useEffect(() => {
    refresh()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load inventory"))
      .finally(() => setLoading(false));
  }, [refresh]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const role = data?.session.role ?? "manager";
  const isManager = role === "manager";

  async function run(action: () => Promise<void>, success?: string) {
    setError(null);
    try {
      await action();
      await refresh();
      if (success) setToast(success);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    }
  }

  async function switchShop(shopId: string) {
    await run(async () => {
      await api("/api/session", { method: "POST", body: JSON.stringify({ shopId }) });
      setView({ name: "home" });
      setTab("count");
    });
  }

  async function switchRole(nextRole: Role) {
    await run(async () => {
      await api("/api/session", { method: "POST", body: JSON.stringify({ role: nextRole }) });
      if (nextRole === "shift_lead" && tab === "order") setTab("count");
      setView({ name: "home" });
    });
  }

  if (loading) {
    return (
      <div className="app-shell">
        <div className="phone">
          <div className="screen">
            <p className="empty">Loading inventory…</p>
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="app-shell">
        <div className="phone">
          <div className="screen">
            <p className="error">{error ?? "Inventory is unavailable."}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="phone">
        <header className="topbar">
          <div className="brand">
            <h1>Inventory Organizer</h1>
            <span>{data.weekday}</span>
          </div>
          <div className="switch-row">
            <select
              aria-label="Shop"
              value={data.session.shopId}
              onChange={(event) => void switchShop(event.target.value)}
            >
              {data.shops.map((shop) => (
                <option key={shop.id} value={shop.id}>
                  {shop.name}
                </option>
              ))}
            </select>
            <div className="role-toggle" role="group" aria-label="Role">
              <button
                className={role === "manager" ? "active" : ""}
                onClick={() => void switchRole("manager")}
                type="button"
              >
                Manager
              </button>
              <button
                className={role === "shift_lead" ? "active" : ""}
                onClick={() => void switchRole("shift_lead")}
                type="button"
              >
                Shift Lead
              </button>
            </div>
          </div>
        </header>

        <main className="screen">
          {toast ? <div className="toast">{toast}</div> : null}
          {error ? <div className="error">{error}</div> : null}

          {view.name === "settings" ? (
            <SettingsView
              data={data}
              isManager={isManager}
              onBack={() => setView({ name: "home" })}
              onAddShop={(name) =>
                run(async () => {
                  await api("/api/shops", { method: "POST", body: JSON.stringify({ name }) });
                  setView({ name: "home" });
                }, "Shop added")
              }
              onRenameArea={(areaId, name) =>
                run(async () => {
                  await api(`/api/areas/${areaId}`, { method: "PATCH", body: JSON.stringify({ name }) });
                }, "Area updated")
              }
            />
          ) : null}

          {view.name === "area" ? (
            <CountAreaView
              data={data}
              areaId={view.areaId}
              focusItemId={view.focusItemId}
              onBack={() => setView({ name: "home" })}
              onSave={(itemId, count) =>
                run(async () => {
                  await api(`/api/items/${itemId}/count`, {
                    method: "POST",
                    body: JSON.stringify({ count }),
                  });
                }, "Count saved")
              }
            />
          ) : null}

          {view.name === "delivery" ? (
            <DeliveryView
              orderId={view.orderId}
              isManager={isManager}
              onBack={() => setView({ name: "home" })}
              onReceive={(lines) =>
                run(async () => {
                  await api(`/api/deliveries/${view.orderId}/receive`, {
                    method: "POST",
                    body: JSON.stringify({ lines }),
                  });
                  setView({ name: "home" });
                  setTab("count");
                }, "Delivery received")
              }
            />
          ) : null}

          {view.name === "item" && isManager ? (
            <ItemEditor
              data={data}
              itemId={view.itemId}
              onBack={() => {
                setView({ name: "home" });
                setTab("items");
              }}
              onSave={(payload, itemId) =>
                run(async () => {
                  if (itemId) {
                    await api(`/api/items/${itemId}`, { method: "PATCH", body: JSON.stringify(payload) });
                  } else {
                    await api("/api/items", { method: "POST", body: JSON.stringify(payload) });
                  }
                  setView({ name: "home" });
                  setTab("items");
                }, "Item saved")
              }
              onDelete={(itemId) =>
                run(async () => {
                  await api(`/api/items/${itemId}`, { method: "DELETE" });
                  setView({ name: "home" });
                  setTab("items");
                }, "Item deleted")
              }
            />
          ) : null}

          {view.name === "home" && tab === "count" ? (
            <CountHome
              data={data}
              onOpenArea={(areaId) => setView({ name: "area", areaId })}
              onOpenExpiring={(item) => setView({ name: "area", areaId: item.storageAreaId, focusItemId: item.id })}
              onOpenDelivery={(orderId) => setView({ name: "delivery", orderId })}
              onOpenSettings={() => setView({ name: "settings" })}
            />
          ) : null}

          {view.name === "home" && tab === "waste" ? (
            <WasteView
              items={data.items}
              onLog={(payload) =>
                run(async () => {
                  await api("/api/waste", { method: "POST", body: JSON.stringify(payload) });
                }, "Waste logged")
              }
            />
          ) : null}

          {view.name === "home" && tab === "items" ? (
            <ItemsView
              data={data}
              isManager={isManager}
              onAdd={() => setView({ name: "item" })}
              onEdit={(itemId) => setView({ name: "item", itemId })}
              onMove={(itemId, direction) =>
                run(async () => {
                  await api(`/api/items/${itemId}/move`, {
                    method: "POST",
                    body: JSON.stringify({ direction }),
                  });
                })
              }
            />
          ) : null}

          {view.name === "home" && tab === "order" && isManager ? (
            <OrderView
              areas={data.areas}
              vendors={data.vendors}
              onPlace={(vendorId, lines) =>
                run(async () => {
                  await api("/api/orders", { method: "POST", body: JSON.stringify({ vendorId, lines }) });
                }, "Order placed")
              }
              onSaveVendor={(vendor) =>
                run(async () => {
                  await api("/api/vendors", { method: "POST", body: JSON.stringify(vendor) });
                }, "Vendor saved")
              }
            />
          ) : null}
        </main>

        {view.name === "home" ? (
          <nav className="tabs" aria-label="Main">
            <TabButton label="Count" active={tab === "count"} onClick={() => setTab("count")} />
            <TabButton label="Waste" active={tab === "waste"} onClick={() => setTab("waste")} />
            <TabButton label="Items" active={tab === "items"} onClick={() => setTab("items")} />
            {isManager ? <TabButton label="Order" active={tab === "order"} onClick={() => setTab("order")} /> : null}
          </nav>
        ) : null}
      </div>
    </div>
  );
}

function unitLabel(unit: string, qty: number) {
  if (qty === 1) return unit;
  if (["lb", "oz", "each"].includes(unit) || /s$/i.test(unit)) return unit;
  return `${unit}s`;
}

function TabButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button className={`tab ${active ? "active" : ""}`} onClick={onClick} type="button">
      {label}
    </button>
  );
}

function CountHome({
  data,
  onOpenArea,
  onOpenExpiring,
  onOpenDelivery,
  onOpenSettings,
}: {
  data: Bootstrap;
  onOpenArea: (areaId: string) => void;
  onOpenExpiring: (item: Item) => void;
  onOpenDelivery: (orderId: string) => void;
  onOpenSettings: () => void;
}) {
  return (
    <>
      <div className="section-title">
        <h2>{data.shop.name}</h2>
        <button className="back" onClick={onOpenSettings} type="button">
          Shop setup
        </button>
      </div>

      {data.expiring.length > 0 ? (
        <button className="banner expire" onClick={() => onOpenExpiring(data.expiring[0])} type="button">
          <strong>Expiring soon · {data.expiring.length}</strong>
          <p>{data.expiring.map((item) => item.name).join(", ")}</p>
        </button>
      ) : null}

      {data.deliveries.length > 0 ? (
        <button
          className="banner delivery"
          onClick={() => onOpenDelivery(data.deliveries[0].id)}
          type="button"
        >
          <strong>Pending deliveries · {data.deliveries.length}</strong>
          <p>
            {data.deliveries
              .map((delivery) => `${delivery.vendorName} · ${delivery.lines.length} ${delivery.lines.length === 1 ? "item" : "items"}`)
              .join(" · ")}
          </p>
        </button>
      ) : null}

      <div className="area-grid">
        {data.areas.map((area) => (
          <button key={area.id} className="area-card" onClick={() => onOpenArea(area.id)} type="button">
            <div>
              <h2>{area.name}</h2>
              <p>
                {area.countedToday}/{area.itemCount} counted
                {area.lowStockCount > 0 ? ` · ${area.lowStockCount} low` : ""}
              </p>
            </div>
            {area.lowStockCount > 0 ? <span className="pill low">{area.lowStockCount} low</span> : <span className="pill fresh">On track</span>}
          </button>
        ))}
      </div>
    </>
  );
}

function CountAreaView({
  data,
  areaId,
  focusItemId,
  onBack,
  onSave,
}: {
  data: Bootstrap;
  areaId: string;
  focusItemId?: string;
  onBack: () => void;
  onSave: (itemId: string, count: number) => Promise<void>;
}) {
  const area = data.areas.find((row) => row.id === areaId);
  const items = data.items
    .filter((item) => item.storageAreaId === areaId)
    .sort((a, b) => a.shelfOrder - b.shelfOrder);

  useEffect(() => {
    if (!focusItemId) return;
    document.getElementById(`item-${focusItemId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [focusItemId]);

  return (
    <>
      <button className="back" onClick={onBack} type="button">
        ← Count home
      </button>
      <div className="section-title">
        <h2>{area?.name ?? "Storage"}</h2>
        <span className="meta">
          {area?.countedToday ?? 0}/{area?.itemCount ?? 0} counted
        </span>
      </div>
      {items.map((item) => (
        <CountRow key={item.id} item={item} focused={item.id === focusItemId} onSave={onSave} />
      ))}
    </>
  );
}

function CountRow({
  item,
  focused,
  onSave,
}: {
  item: Item;
  focused: boolean;
  onSave: (itemId: string, count: number) => Promise<void>;
}) {
  const [value, setValue] = useState(String(item.onHand));
  useEffect(() => setValue(String(item.onHand)), [item.onHand]);
  const numeric = Number(value);
  const jump =
    item.previousCount !== null && Number.isFinite(numeric) ? Math.abs(numeric - item.previousCount) : 0;

  return (
    <article id={`item-${item.id}`} className={`item-row ${item.countedToday ? "" : "stale"} ${focused ? "focus" : ""}`}>
      <div className="item-head">
        <div>
          <h3>{item.name}</h3>
          <p className="meta">
            Count in {item.countUnit}
            {item.previousCount !== null ? ` · previous ${qtyLabel(item.previousCount)}` : ""}
          </p>
          <p className="meta">{item.countedToday ? `Counted ${formatWhen(item.lastCountedAt)}` : `Last counted ${formatWhen(item.lastCountedAt)}`}</p>
        </div>
        <strong>{qtyLabel(item.onHand)}</strong>
      </div>
      <div className="badges">
        {item.expiringSoon ? <span className="pill expire">{item.expired ? "Expired" : "Expiring soon"}</span> : null}
        {item.lowStock ? <span className="pill low">Low stock</span> : null}
        {!item.countedToday ? <span className="pill stale">Not counted today</span> : <span className="pill fresh">Counted today</span>}
        {jump >= 4 ? <span className="pill low">Big jump</span> : null}
      </div>
      <div className="stepper">
        <button type="button" onClick={() => setValue(String(Math.max(0, (Number(value) || 0) - 1)))}>
          −
        </button>
        <input
          inputMode="decimal"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={`${item.name} count`}
        />
        <button type="button" onClick={() => setValue(String((Number(value) || 0) + 1))}>
          +
        </button>
        <button className="primary" type="button" onClick={() => void onSave(item.id, Number(value))}>
          Save
        </button>
      </div>
    </article>
  );
}

function WasteView({
  items,
  onLog,
}: {
  items: Item[];
  onLog: (payload: { itemId: string; quantity: number; reason: string; note?: string }) => Promise<void>;
}) {
  const [itemId, setItemId] = useState(items[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState<(typeof WASTE_REASONS)[number]>("spoilage");
  const [note, setNote] = useState("");
  const [range, setRange] = useState<"today" | "week">("today");
  const [logs, setLogs] = useState<WasteEntry[]>([]);
  const selected = items.find((item) => item.id === itemId);

  const loadLogs = useCallback(async () => {
    setLogs(await api<WasteEntry[]>(`/api/waste?range=${range}`));
  }, [range]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, items]);

  useEffect(() => {
    if (!items.some((item) => item.id === itemId)) setItemId(items[0]?.id ?? "");
  }, [items, itemId]);

  return (
    <>
      <div className="section-title">
        <h2>Log waste</h2>
      </div>
      <div className="card form-grid">
        <label>
          Item
          <select className="field" value={itemId} onChange={(event) => setItemId(event.target.value)}>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {qtyLabel(item.onHand)} {item.countUnit}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quantity ({selected?.countUnit ?? "count unit"})
          <input className="field" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </label>
        <div className="reason-grid">
          {WASTE_REASONS.map((entry) => (
            <button
              key={entry}
              className={`chip ${reason === entry ? "active" : ""}`}
              onClick={() => setReason(entry)}
              type="button"
            >
              {entry}
            </button>
          ))}
        </div>
        <label>
          Note (optional)
          <input className="note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={140} />
        </label>
        <button
          className="primary"
          type="button"
          onClick={() =>
            void onLog({ itemId, quantity: Number(quantity), reason, note }).then(() => {
              setNote("");
              setQuantity("1");
              void loadLogs();
            })
          }
        >
          Save waste
        </button>
      </div>

      <div className="section-title">
        <h2>Waste log</h2>
        <div className="chip-row">
          <button className={`chip ${range === "today" ? "active" : ""}`} onClick={() => setRange("today")} type="button">
            Today
          </button>
          <button className={`chip ${range === "week" ? "active" : ""}`} onClick={() => setRange("week")} type="button">
            This week
          </button>
        </div>
      </div>
      {logs.length === 0 ? <p className="empty">No waste logged for this range.</p> : null}
      {logs.map((entry) => (
        <article key={entry.id} className="waste-row">
          <strong>
            {entry.itemName} · {qtyLabel(entry.quantity)} {entry.countUnit}
          </strong>
          <p className="meta">
            {entry.reason}
            {entry.note ? ` · ${entry.note}` : ""} · {formatWhen(entry.loggedAt)}
          </p>
        </article>
      ))}
    </>
  );
}

function ItemsView({
  data,
  isManager,
  onAdd,
  onEdit,
  onMove,
}: {
  data: Bootstrap;
  isManager: boolean;
  onAdd: () => void;
  onEdit: (itemId: string) => void;
  onMove: (itemId: string, direction: "up" | "down") => Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [areaId, setAreaId] = useState("");
  const [vendorId, setVendorId] = useState("");
  const filtered = useMemo(() => {
    return data.items.filter((item) => {
      if (areaId && item.storageAreaId !== areaId) return false;
      if (vendorId && item.vendorId !== vendorId) return false;
      if (q && !item.name.toLowerCase().includes(q.toLowerCase())) return false;
      return true;
    });
  }, [data.items, areaId, vendorId, q]);

  return (
    <>
      <div className="section-title">
        <h2>Items</h2>
        {isManager ? (
          <button className="primary" onClick={onAdd} type="button">
            Add item
          </button>
        ) : null}
      </div>
      <input className="search" placeholder="Search items" value={q} onChange={(event) => setQ(event.target.value)} />
      <div className="qty-pair">
        <select className="field" value={areaId} onChange={(event) => setAreaId(event.target.value)}>
          <option value="">All areas</option>
          {data.areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.name}
            </option>
          ))}
        </select>
        <select className="field" value={vendorId} onChange={(event) => setVendorId(event.target.value)}>
          <option value="">All vendors</option>
          {data.vendors.map((vendor) => (
            <option key={vendor.id} value={vendor.id}>
              {vendor.name}
            </option>
          ))}
        </select>
      </div>
      {filtered.map((item) => (
        <article key={item.id} className="item-row">
          <div className="item-head">
            <div>
              <h3>{item.name}</h3>
              <p className="meta">
                {item.storageAreaName} · {qtyLabel(item.onHand)} {item.countUnit} · par {qtyLabel(item.parLevel)}
              </p>
              <p className="meta">
                {item.vendorName ?? "No vendor"}
                {item.orderUnit ? ` · order by ${item.orderUnit} of ${qtyLabel(item.packSize)}` : ""}
                {isManager && item.unitCost !== undefined ? ` · ${money(item.unitCost)} / ${item.countUnit}` : ""}
              </p>
            </div>
          </div>
          <div className="badges">
            {item.expiringSoon ? <span className="pill expire">Expiring soon</span> : null}
            {item.lowStock ? <span className="pill low">Low stock</span> : null}
          </div>
          {isManager ? (
            <div className="move-row">
              <button className="ghost" type="button" onClick={() => void onMove(item.id, "up")}>
                Up
              </button>
              <button className="ghost" type="button" onClick={() => void onMove(item.id, "down")}>
                Down
              </button>
              <button className="primary" type="button" onClick={() => onEdit(item.id)}>
                Edit
              </button>
            </div>
          ) : null}
        </article>
      ))}
    </>
  );
}

function ItemEditor({
  data,
  itemId,
  onBack,
  onSave,
  onDelete,
}: {
  data: Bootstrap;
  itemId?: string;
  onBack: () => void;
  onSave: (payload: Record<string, unknown>, itemId?: string) => Promise<void>;
  onDelete: (itemId: string) => Promise<void>;
}) {
  const existing = data.items.find((item) => item.id === itemId);
  const [form, setForm] = useState(() =>
    existing
      ? {
          name: existing.name,
          storageAreaId: existing.storageAreaId,
          countUnit: existing.countUnit,
          orderUnit: existing.orderUnit ?? "",
          packSize: String(existing.packSize),
          onHand: String(existing.onHand),
          parLevel: String(existing.parLevel),
          reorderThreshold: String(existing.reorderThreshold),
          reorderQuantity: String(existing.reorderQuantity),
          vendorId: existing.vendorId ?? "",
          unitCost: String(existing.unitCost ?? 0),
          expirationDate: existing.expirationDate ?? "",
        }
      : { ...emptyItemForm, storageAreaId: data.areas[0]?.id ?? "" },
  );

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <>
      <button className="back" onClick={onBack} type="button">
        ← Items
      </button>
      <h2>{existing ? "Edit item" : "Add item"}</h2>
      <div className="card form-grid">
        <label>
          Item name
          <input className="field" value={form.name} onChange={(event) => set("name", event.target.value)} />
        </label>
        <label>
          Storage area
          <select className="field" value={form.storageAreaId} onChange={(event) => set("storageAreaId", event.target.value)}>
            {data.areas.map((area) => (
              <option key={area.id} value={area.id}>
                {area.name}
              </option>
            ))}
          </select>
        </label>
        <div className="qty-pair">
          <label>
            Count unit
            <input className="field" value={form.countUnit} onChange={(event) => set("countUnit", event.target.value)} />
          </label>
          <label>
            On-hand
            <input className="field" inputMode="decimal" value={form.onHand} onChange={(event) => set("onHand", event.target.value)} />
          </label>
        </div>
        <div className="qty-pair">
          <label>
            Order unit
            <input className="field" value={form.orderUnit} onChange={(event) => set("orderUnit", event.target.value)} placeholder="case" />
          </label>
          <label>
            Pack size
            <input className="field" inputMode="decimal" value={form.packSize} onChange={(event) => set("packSize", event.target.value)} />
          </label>
        </div>
        <div className="qty-pair">
          <label>
            Par level
            <input className="field" inputMode="decimal" value={form.parLevel} onChange={(event) => set("parLevel", event.target.value)} />
          </label>
          <label>
            Reorder threshold
            <input
              className="field"
              inputMode="decimal"
              value={form.reorderThreshold}
              onChange={(event) => set("reorderThreshold", event.target.value)}
            />
          </label>
        </div>
        <label>
          Reorder quantity
          <input
            className="field"
            inputMode="decimal"
            value={form.reorderQuantity}
            onChange={(event) => set("reorderQuantity", event.target.value)}
          />
        </label>
        <label>
          Vendor
          <select className="field" value={form.vendorId} onChange={(event) => set("vendorId", event.target.value)}>
            <option value="">No vendor</option>
            {data.vendors.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Unit cost
          <input className="field" inputMode="decimal" value={form.unitCost} onChange={(event) => set("unitCost", event.target.value)} />
        </label>
        <label>
          Expiration date
          <input className="field" type="date" value={form.expirationDate} onChange={(event) => set("expirationDate", event.target.value)} />
        </label>
        <button
          className="primary"
          type="button"
          onClick={() =>
            void onSave(
              {
                name: form.name,
                storageAreaId: form.storageAreaId,
                countUnit: form.countUnit,
                orderUnit: form.orderUnit || null,
                packSize: Number(form.packSize),
                onHand: Number(form.onHand),
                parLevel: Number(form.parLevel),
                reorderThreshold: Number(form.reorderThreshold),
                reorderQuantity: Number(form.reorderQuantity),
                vendorId: form.vendorId || null,
                unitCost: Number(form.unitCost),
                expirationDate: form.expirationDate || null,
              },
              existing?.id,
            )
          }
        >
          Save item
        </button>
        {existing ? (
          <button className="danger" type="button" onClick={() => void onDelete(existing.id)}>
            Delete item
          </button>
        ) : null}
      </div>
    </>
  );
}

function OrderView({
  areas,
  vendors,
  onPlace,
  onSaveVendor,
}: {
  areas: StorageArea[];
  vendors: Vendor[];
  onPlace: (vendorId: string, lines: { itemId: string; orderQty: number }[]) => Promise<void>;
  onSaveVendor: (vendor: { id?: string; name: string; orderDays: string[]; cadence: string }) => Promise<void>;
}) {
  const [areaId, setAreaId] = useState("");
  const [board, setBoard] = useState<OrderBoard | null>(null);
  const [pendingVendors, setPendingVendors] = useState<string[]>([]);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [vendorName, setVendorName] = useState("");
  const [vendorDays, setVendorDays] = useState<string[]>(["Monday"]);

  const load = useCallback(async () => {
    const [next, deliveries] = await Promise.all([
      api<OrderBoard>(`/api/orders${areaId ? `?areaId=${areaId}` : ""}`),
      api<PurchaseOrder[]>("/api/deliveries"),
    ]);
    setBoard(next);
    setPendingVendors(deliveries.map((delivery) => delivery.vendorId));
    const nextQty: Record<string, string> = {};
    for (const group of next.groups) {
      for (const row of group.items) nextQty[row.item.id] = String(row.suggestedOrderQty);
    }
    setQty(nextQty);
  }, [areaId]);

  useEffect(() => {
    void load();
  }, [load, vendors]);

  return (
    <>
      <div className="section-title">
        <h2>Order</h2>
      </div>
      {board?.dueVendors.length ? (
        <div className="banner delivery">
          <strong>Due to order today</strong>
          <p>{board.dueVendors.map((vendor) => vendor.name).join(", ")}</p>
        </div>
      ) : (
        <p className="meta">No vendors are scheduled to order today.</p>
      )}
      <select className="field" value={areaId} onChange={(event) => setAreaId(event.target.value)}>
        <option value="">All storage areas</option>
        {areas.map((area) => (
          <option key={area.id} value={area.id}>
            {area.name}
          </option>
        ))}
      </select>
      {board?.groups.map((group) => (
        <section key={group.vendor.id} className="order-card">
          <div className="section-title">
            <h3>{group.vendor.name}</h3>
            {group.vendor.dueToday ? <span className="pill low">Due today</span> : null}
          </div>
          <p className="meta">
            {group.vendor.cadence} · {group.vendor.orderDays.join(", ") || "No order days"}
            {group.estimatedTotal !== undefined ? ` · ${money(group.estimatedTotal)}` : ""}
          </p>
          {group.items.length === 0 ? <p className="empty">No low-stock items for this vendor.</p> : null}
          {group.items.map((row) => (
            <div key={row.item.id} className="line-edit">
              <strong>{row.item.name}</strong>
              <p className="meta">
                On hand {qtyLabel(row.item.onHand)} {row.item.countUnit} · needs {qtyLabel(row.neededCountQty)}{" "}
                {row.item.countUnit}
                {row.item.orderUnit ? ` · ${qtyLabel(row.item.packSize)} ${row.item.countUnit}/${row.item.orderUnit}` : ""}
              </p>
              <div className="qty-pair">
                <input
                  className="field"
                  inputMode="decimal"
                  value={qty[row.item.id] ?? ""}
                  onChange={(event) => setQty((current) => ({ ...current, [row.item.id]: event.target.value }))}
                />
                <div className="meta" style={{ alignSelf: "center" }}>
                  {row.orderUnitLabel}
                  {row.estimatedCost !== undefined ? ` · ${money(row.estimatedCost)}` : ""}
                </div>
              </div>
            </div>
          ))}
          {pendingVendors.includes(group.vendor.id) ? (
            <p className="meta" style={{ marginTop: 12 }}>
              Order placed · waiting in Pending Deliveries
            </p>
          ) : group.items.length > 0 ? (
            <button
              className="primary"
              style={{ width: "100%", marginTop: 12 }}
              type="button"
              onClick={() =>
                void onPlace(
                  group.vendor.id,
                  group.items.map((row) => ({ itemId: row.item.id, orderQty: Number(qty[row.item.id] || 0) })),
                ).then(() => load())
              }
            >
              Mark {group.vendor.name} order placed
            </button>
          ) : null}
        </section>
      ))}

      <section className="card form-grid">
        <h3>Vendors</h3>
        {vendors.map((vendor) => (
          <button
            key={vendor.id}
            className="ghost"
            type="button"
            onClick={() => {
              setVendorName(vendor.name);
              setVendorDays(vendor.orderDays);
            }}
          >
            {vendor.name} · {vendor.orderDays.join(", ")}
          </button>
        ))}
        <label>
          Vendor name
          <input className="field" value={vendorName} onChange={(event) => setVendorName(event.target.value)} />
        </label>
        <div className="chip-row">
          {WEEKDAYS.map((day) => (
            <button
              key={day}
              className={`chip ${vendorDays.includes(day) ? "active" : ""}`}
              type="button"
              onClick={() =>
                setVendorDays((current) =>
                  current.includes(day) ? current.filter((entry) => entry !== day) : [...current, day],
                )
              }
            >
              {day.slice(0, 3)}
            </button>
          ))}
        </div>
        <button
          className="primary"
          type="button"
          onClick={() => {
            const existing = vendors.find((vendor) => vendor.name === vendorName);
            void onSaveVendor({
              id: existing?.id,
              name: vendorName,
              orderDays: vendorDays,
              cadence: "weekly",
            }).then(() => load());
          }}
        >
          Save vendor
        </button>
      </section>
    </>
  );
}

function DeliveryView({
  orderId,
  isManager,
  onBack,
  onReceive,
}: {
  orderId: string;
  isManager: boolean;
  onBack: () => void;
  onReceive: (
    lines: { lineId: string; receivedOrderQty: number; expirationDate?: string | null }[],
  ) => Promise<void>;
}) {
  const [order, setOrder] = useState<PurchaseOrder | null>(null);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [exp, setExp] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<PurchaseOrder>(`/api/deliveries/${orderId}`)
      .then((next) => {
        setOrder(next);
        const nextQty: Record<string, string> = {};
        for (const line of next.lines) nextQty[line.id] = String(line.orderQty);
        setQty(nextQty);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load delivery"));
  }, [orderId]);

  if (!order) {
    return (
      <>
        <button className="back" onClick={onBack} type="button">
          ← Count home
        </button>
        <p className={error ? "error" : "empty"}>{error ?? "Loading delivery…"}</p>
      </>
    );
  }

  return (
    <>
      <button className="back" onClick={onBack} type="button">
        ← Count home
      </button>
      <h2>Receive {order.vendorName}</h2>
      <p className="meta">Confirm what actually arrived. Shorts are fine.</p>
      {isManager && order.totalCost !== undefined ? <p className="meta">Order total {money(order.totalCost)}</p> : null}
      {order.lines.map((line) => {
        const received = Number(qty[line.id] || 0);
        const pack = line.orderUnit ? line.packSize : 1;
        return (
          <article key={line.id} className="card">
            <strong>{line.itemName}</strong>
            <p className="meta">
              Expected {qtyLabel(line.orderQty)} {line.orderUnit ?? line.countUnit} · {qtyLabel(line.expectedCountQty)}{" "}
              {line.countUnit}
              {isManager && line.lineCost !== undefined ? ` · ${money(line.lineCost)}` : ""}
            </p>
            <div className="line-edit">
              <label>
                Received ({line.orderUnit ?? line.countUnit})
                <input
                  className="field"
                  inputMode="decimal"
                  value={qty[line.id] ?? ""}
                  onChange={(event) => setQty((current) => ({ ...current, [line.id]: event.target.value }))}
                />
              </label>
              <p className="meta">
                Adds {qtyLabel(received * pack)} {unitLabel(line.countUnit, received * pack)}
              </p>
              <label>
                New expiration (optional)
                <input
                  className="field"
                  type="date"
                  value={exp[line.id] ?? ""}
                  onChange={(event) => setExp((current) => ({ ...current, [line.id]: event.target.value }))}
                />
              </label>
            </div>
          </article>
        );
      })}
      {order.status === "pending" ? (
        <button
          className="primary"
          type="button"
          onClick={() =>
            void onReceive(
              order.lines.map((line) => ({
                lineId: line.id,
                receivedOrderQty: Number(qty[line.id] || 0),
                expirationDate: exp[line.id] || null,
              })),
            )
          }
        >
          Receive delivery
        </button>
      ) : (
        <p className="empty">This delivery was already received.</p>
      )}
    </>
  );
}

function SettingsView({
  data,
  isManager,
  onBack,
  onAddShop,
  onRenameArea,
}: {
  data: Bootstrap;
  isManager: boolean;
  onBack: () => void;
  onAddShop: (name: string) => Promise<void>;
  onRenameArea: (areaId: string, name: string) => Promise<void>;
}) {
  const [shopName, setShopName] = useState("");
  const [areaNames, setAreaNames] = useState<Record<string, string>>(
    Object.fromEntries(data.areas.map((area) => [area.id, area.name])),
  );

  return (
    <>
      <button className="back" onClick={onBack} type="button">
        ← Count home
      </button>
      <h2>Shop setup</h2>
      <p className="meta">
        {data.session.viewerName}
        {data.session.simulated ? " · local preview" : ""}
      </p>
      {isManager ? (
        <>
          <section className="card form-grid">
            <h3>Storage areas</h3>
            {data.areas.map((area) => (
              <label key={area.id}>
                {area.name}
                <div className="qty-pair">
                  <input
                    className="field"
                    value={areaNames[area.id] ?? area.name}
                    onChange={(event) => setAreaNames((current) => ({ ...current, [area.id]: event.target.value }))}
                  />
                  <button className="ghost" type="button" onClick={() => void onRenameArea(area.id, areaNames[area.id] ?? area.name)}>
                    Save
                  </button>
                </div>
              </label>
            ))}
          </section>
          <section className="card form-grid">
            <h3>Add a shop</h3>
            <input className="field" placeholder="Shop name" value={shopName} onChange={(event) => setShopName(event.target.value)} />
            <button className="primary" type="button" onClick={() => void onAddShop(shopName)}>
              Add shop
            </button>
          </section>
        </>
      ) : (
        <p className="empty">Shift leads can count, log waste, and receive deliveries. Managers handle setup and ordering.</p>
      )}
    </>
  );
}
