export type Role = "manager" | "staff";

export type Shop = {
  id: number;
  name: string;
};

export type Station = {
  id: number;
  shopId: number;
  name: string;
  sortOrder: number;
  recipeCount: number;
};

export type Category = {
  id: number;
  stationId: number;
  name: string;
  sortOrder: number;
  recipeCount: number;
};

export type Ingredient = {
  amount: number | null;
  unit: string;
  name: string;
  note: string;
  baseRecipeId: number | null;
};

export type Step = {
  instruction: string;
  photoId: number | null;
};

export type StationRef = {
  id: number;
  name: string;
  categoryId: number | null;
  categoryName: string | null;
};

export type RecipeLink = {
  id: number;
  name: string;
  stations: { id: number; name: string }[];
};

export type RecipeSummary = {
  id: number;
  shopId: number;
  name: string;
  prepMinutes: number | null;
  allergens: string[];
  photoId: number | null;
  stations: StationRef[];
};

export type Recipe = RecipeSummary & {
  yieldAmount: number | null;
  yieldUnit: string;
  yieldLabel: string;
  ingredients: Ingredient[];
  steps: Step[];
  substitutions: string;
  storage: string;
  mistakes: string;
  notes: string;
  baseRecipeIds: number[];
  baseRecipes: RecipeLink[];
  usedIn: RecipeLink[];
};

export type StationCategoryInput = {
  stationId: number;
  categoryId: number | null;
};

export type RecipeInput = {
  name: string;
  stationIds: number[];
  stationCategories: StationCategoryInput[];
  yieldAmount: number | null;
  yieldUnit: string;
  yieldLabel: string;
  prepMinutes: number | null;
  ingredients: Ingredient[];
  steps: Step[];
  allergens: string[];
  substitutions: string;
  storage: string;
  mistakes: string;
  notes: string;
  photoId: number | null;
  baseRecipeIds: number[];
};

export type HomePayload = {
  shop: Shop;
  stations: Station[];
  recent: RecipeSummary[];
};

export type SessionPayload = {
  role: Role;
  viewerName: string;
  simulated: boolean;
};

export type StationBrowsePayload = {
  station: Station;
  categories: Category[];
  uncategorizedCount: number;
};
