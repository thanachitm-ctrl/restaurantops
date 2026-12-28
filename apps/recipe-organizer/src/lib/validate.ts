import { clip, clipMultiline } from "./auth";
import type { Ingredient, RecipeInput, StationCategoryInput, Step } from "./types";

const ALLERGENS = new Set(["Milk", "Egg", "Wheat", "Soy", "Peanuts", "Tree nuts", "Fish", "Shellfish", "Sesame"]);

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

function asId(value: unknown): number | null {
  const n = asNumber(value);
  if (n == null || !Number.isInteger(n) || n <= 0) return null;
  return n;
}

export function parseRecipeInput(body: unknown): RecipeInput | string {
  if (!body || typeof body !== "object") return "Recipe details are missing.";
  const data = body as Record<string, unknown>;
  const name = clip(data.name, 80);
  if (!name) return "Give the recipe a name.";

  const stationIds = Array.isArray(data.stationIds)
    ? [...new Set(data.stationIds.map(asId).filter((id): id is number => id != null))]
    : [];
  if (stationIds.length === 0) return "Assign the recipe to at least one station.";
  if (stationIds.length > 8) return "A recipe can sit on at most 8 stations.";

  const stationCategoriesRaw = Array.isArray(data.stationCategories) ? data.stationCategories : [];
  const stationCategories: StationCategoryInput[] = [];
  for (const item of stationCategoriesRaw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const stationId = asId(row.stationId);
    if (!stationId || !stationIds.includes(stationId)) continue;
    stationCategories.push({ stationId, categoryId: asId(row.categoryId) });
  }

  const ingredientsRaw = Array.isArray(data.ingredients) ? data.ingredients : [];
  if (ingredientsRaw.length > 40) return "Keep ingredients to 40 lines or fewer.";
  const ingredients: Ingredient[] = [];
  for (const item of ingredientsRaw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const ingredientName = clip(row.name, 80);
    if (!ingredientName) continue;
    ingredients.push({
      amount: asNumber(row.amount),
      unit: clip(row.unit, 24),
      name: ingredientName,
      note: clip(row.note, 80),
      baseRecipeId: asId(row.baseRecipeId),
    });
  }
  if (ingredients.length === 0) return "Add at least one ingredient.";

  const stepsRaw = Array.isArray(data.steps) ? data.steps : [];
  if (stepsRaw.length > 30) return "Keep steps to 30 or fewer.";
  const steps: Step[] = [];
  for (const item of stepsRaw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const instruction = clipMultiline(row.instruction, 400);
    if (!instruction) continue;
    steps.push({ instruction, photoId: asId(row.photoId) });
  }
  if (steps.length === 0) return "Add at least one step.";

  const allergens = Array.isArray(data.allergens)
    ? [...new Set(data.allergens.map((item) => clip(item, 24)).filter((item) => ALLERGENS.has(item)))]
    : [];

  const baseRecipeIds = Array.isArray(data.baseRecipeIds)
    ? [...new Set(data.baseRecipeIds.map(asId).filter((id): id is number => id != null))]
    : [];
  if (baseRecipeIds.length > 12) return "Link at most 12 base recipes.";

  const prep = asNumber(data.prepMinutes);
  return {
    name,
    stationIds,
    stationCategories,
    yieldAmount: asNumber(data.yieldAmount),
    yieldUnit: clip(data.yieldUnit, 24),
    yieldLabel: clip(data.yieldLabel, 40),
    prepMinutes: prep == null ? null : Math.max(0, Math.min(24 * 60, Math.round(prep))),
    ingredients,
    steps,
    allergens,
    substitutions: clipMultiline(data.substitutions, 500),
    storage: clipMultiline(data.storage, 500),
    mistakes: clipMultiline(data.mistakes, 500),
    notes: clipMultiline(data.notes, 500),
    photoId: asId(data.photoId),
    baseRecipeIds,
  };
}
