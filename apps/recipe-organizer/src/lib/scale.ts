const FRACTIONS: Array<[number, number]> = [
  [1, 8],
  [1, 6],
  [1, 4],
  [1, 3],
  [3, 8],
  [1, 2],
  [5, 8],
  [2, 3],
  [3, 4],
  [5, 6],
  [7, 8],
];

export function scaleAmount(amount: number | null, factor: number): number | null {
  if (amount == null || !Number.isFinite(amount)) return null;
  return amount * factor;
}

export function formatQuantity(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "";
  if (value === 0) return "0";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const whole = Math.floor(abs + 1e-9);
  const frac = abs - whole;

  if (frac < 0.02) return `${sign}${whole}`;

  let best: [number, number] | null = null;
  let bestDiff = 0.03;
  for (const pair of FRACTIONS) {
    const diff = Math.abs(frac - pair[0] / pair[1]);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = pair;
    }
  }

  if (best) {
    if (whole === 0) return `${sign}${best[0]}/${best[1]}`;
    return `${sign}${whole} ${best[0]}/${best[1]}`;
  }

  const rounded = Math.round(abs * 100) / 100;
  return `${sign}${rounded}`;
}

const PLURAL_UNITS: Record<string, string> = {
  cup: "cups",
  slice: "slices",
  scoop: "scoops",
  pinch: "pinches",
  portion: "portions",
  drink: "drinks",
  loaf: "loaves",
  bunch: "bunches",
  batch: "batches",
  crepe: "crepes",
  cake: "cakes",
  sandwich: "sandwiches",
};

const SINGULAR_UNITS: Record<string, string> = Object.fromEntries(
  Object.entries(PLURAL_UNITS).map(([singular, plural]) => [plural, singular]),
);

export function formatUnit(unit: string, amount: number | null): string {
  const trimmed = unit.trim();
  if (!trimmed || amount == null) return trimmed;
  const key = trimmed.toLowerCase();
  if (Math.abs(amount) <= 1) return SINGULAR_UNITS[key] ?? trimmed;
  return PLURAL_UNITS[key] ?? trimmed;
}

export function formatYield(amount: number | null, unit: string, label: string, factor: number): string {
  const scaled = scaleAmount(amount, factor);
  const qty = formatQuantity(scaled);
  const parts = [qty, formatUnit(unit, scaled), label.trim()].filter(Boolean);
  return parts.join(" ") || "Standard batch";
}
