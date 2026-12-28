export type Role = "manager" | "shift_lead";

export type Shop = {
  id: string;
  name: string;
};

export type StorageArea = {
  id: string;
  shopId: string;
  name: string;
  sortOrder: number;
  itemCount: number;
  countedToday: number;
  lowStockCount: number;
};

export type Vendor = {
  id: string;
  shopId: string;
  name: string;
  orderDays: string[];
  cadence: string;
  dueToday: boolean;
};

export type Item = {
  id: string;
  shopId: string;
  storageAreaId: string;
  storageAreaName: string;
  vendorId: string | null;
  vendorName: string | null;
  name: string;
  shelfOrder: number;
  countUnit: string;
  orderUnit: string | null;
  packSize: number;
  onHand: number;
  previousCount: number | null;
  parLevel: number;
  reorderThreshold: number;
  reorderQuantity: number;
  unitCost?: number;
  expirationDate: string | null;
  lastCountedAt: string | null;
  expiringSoon: boolean;
  expired: boolean;
  lowStock: boolean;
  countedToday: boolean;
};

export type WasteEntry = {
  id: string;
  itemId: string | null;
  itemName: string;
  countUnit: string;
  quantity: number;
  reason: string;
  note: string | null;
  loggedAt: string;
};

export type OrderLine = {
  id: string;
  itemId: string;
  itemName: string;
  countUnit: string;
  orderUnit: string | null;
  packSize: number;
  orderQty: number;
  expectedCountQty: number;
  unitCost?: number;
  lineCost?: number;
  receivedOrderQty: number | null;
  receivedCountQty: number | null;
  receivedExpiration: string | null;
};

export type PurchaseOrder = {
  id: string;
  shopId: string;
  vendorId: string;
  vendorName: string;
  status: "pending" | "received";
  placedAt: string | null;
  receivedAt: string | null;
  lines: OrderLine[];
  totalCost?: number;
};

export type ReorderSuggestion = {
  item: Item;
  neededCountQty: number;
  suggestedOrderQty: number;
  orderUnitLabel: string;
  estimatedCost?: number;
};

export type SessionInfo = {
  role: Role;
  shopId: string;
  viewerName: string;
  simulated: boolean;
};

export const WASTE_REASONS = ["spoilage", "expired", "spill", "mistake", "other"] as const;
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const DEFAULT_AREAS = ["Walk-in", "Dry Storage", "Bar", "Freezer"] as const;
