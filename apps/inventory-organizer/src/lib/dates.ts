export const SHOP_TZ = "America/Los_Angeles";

export function weekdayName(date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: SHOP_TZ }).format(date);
}

export function todayISO(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SHOP_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function addDaysISO(days: number, from = new Date()): string {
  const [year, month, day] = todayISO(from).split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day + days);
  return new Date(utc).toISOString().slice(0, 10);
}

export function startOfToday(): Date {
  const iso = todayISO();
  return zonedMidnight(iso);
}

export function startOfWeek(): Date {
  const iso = todayISO();
  const [year, month, day] = iso.split("-").map(Number);
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12));
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: SHOP_TZ }).format(utcNoon);
  const offset = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }[weekday] ?? 0;
  return zonedMidnight(addDaysISO(-offset));
}

function zonedMidnight(isoDate: string): Date {
  const guess = new Date(`${isoDate}T00:00:00`);
  const asLocal = new Date(guess.toLocaleString("en-US", { timeZone: SHOP_TZ }));
  const diff = guess.getTime() - asLocal.getTime();
  return new Date(guess.getTime() + diff);
}

export function daysUntil(expirationDate: string | null, today = todayISO()): number | null {
  if (!expirationDate) return null;
  const a = Date.parse(`${today}T00:00:00Z`);
  const b = Date.parse(`${expirationDate}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function isExpiringSoon(expirationDate: string | null, today = todayISO()): boolean {
  const days = daysUntil(expirationDate, today);
  return days !== null && days <= 3;
}

export function formatWhen(iso: string | null): string {
  if (!iso) return "Never counted";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never counted";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: SHOP_TZ,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function countedToday(iso: string | null, start = startOfToday()): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  return !Number.isNaN(date.getTime()) && date >= start;
}
