"use client";

import { useEffect, useMemo, useState } from "react";
import { compressPhoto } from "@/lib/photo";
import { formatQuantity, formatUnit, formatYield, scaleAmount } from "@/lib/scale";
import type {
  Category,
  HomePayload,
  Ingredient,
  Recipe,
  RecipeInput,
  RecipeSummary,
  Role,
  SessionPayload,
  Shop,
  Station,
  StationBrowsePayload,
  StationCategoryInput,
  Step,
} from "@/lib/types";

const ALLERGENS = ["Milk", "Egg", "Wheat", "Soy", "Peanuts", "Tree nuts", "Fish", "Shellfish", "Sesame"];
const SCALES = [
  { label: "Half", factor: 0.5 },
  { label: "Standard", factor: 1 },
  { label: "Double", factor: 2 },
] as const;

type View = "home" | "station" | "recipes" | "recipe" | "search" | "manage";
type CategoryFilter = "all" | "uncategorized" | number;
type RecipeCrumb = { id: number; name: string; scale: number; needed: string };

const emptyIngredient = (): Ingredient => ({ amount: null, unit: "", name: "", note: "", baseRecipeId: null });

const emptyDraft = (): RecipeInput => ({
  name: "",
  stationIds: [],
  stationCategories: [],
  yieldAmount: 1,
  yieldUnit: "",
  yieldLabel: "",
  prepMinutes: 10,
  ingredients: [emptyIngredient()],
  steps: [{ instruction: "", photoId: null }],
  allergens: [],
  substitutions: "",
  storage: "",
  mistakes: "",
  notes: "",
  photoId: null,
  baseRecipeIds: [],
});

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "content-type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function formatIngredientQty(ingredient: Ingredient, factor: number): string {
  if (ingredient.amount == null) return ingredient.unit || "—";
  const scaled = scaleAmount(ingredient.amount, factor);
  return `${formatQuantity(scaled)} ${formatUnit(ingredient.unit, scaled)}`.trim();
}

export function RecipeApp() {
  const [session, setSession] = useState<SessionPayload | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [shopId, setShopId] = useState<number | null>(null);
  const [home, setHome] = useState<HomePayload | null>(null);
  const [stations, setStations] = useState<Station[]>([]);
  const [browse, setBrowse] = useState<StationBrowsePayload | null>(null);
  const [recipes, setRecipes] = useState<RecipeSummary[]>([]);
  const [shopRecipes, setShopRecipes] = useState<RecipeSummary[]>([]);
  const [categoriesByStation, setCategoriesByStation] = useState<Record<number, Category[]>>({});
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [view, setView] = useState<View>("home");
  const [backView, setBackView] = useState<View>("home");
  const [stationId, setStationId] = useState<number | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const [query, setQuery] = useState("");
  const [filterStation, setFilterStation] = useState<number | null>(null);
  const [scale, setScale] = useState(1);
  const [recipeStack, setRecipeStack] = useState<RecipeCrumb[]>([]);
  const [error, setError] = useState("");
  const [shopSheet, setShopSheet] = useState(false);
  const [newShopName, setNewShopName] = useState("");
  const [draft, setDraft] = useState<RecipeInput | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [stationName, setStationName] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const manager = session?.role !== "staff";

  const activeShop = shops.find((shop) => shop.id === shopId) ?? null;
  const activeStation = stations.find((station) => station.id === stationId) ?? browse?.station ?? null;
  const activeCategory =
    typeof categoryFilter === "number"
      ? browse?.categories.find((category) => category.id === categoryFilter) ?? null
      : null;
  const parentCrumb = recipeStack[recipeStack.length - 1] ?? null;

  async function loadSession() {
    const next = await api<SessionPayload>("/api/session");
    setSession(next);
  }

  async function loadShops(preferred?: number | null) {
    const data = await api<{ shops: Shop[] }>("/api/shops");
    setShops(data.shops);
    const stored = preferred ?? Number(localStorage.getItem("recipe_shop") || "");
    const nextId = data.shops.some((shop) => shop.id === stored) ? stored : data.shops[0]?.id ?? null;
    setShopId(nextId);
    return nextId;
  }

  async function refreshShop(id: number) {
    const [homeData, stationData] = await Promise.all([
      api<HomePayload>(`/api/shops/${id}/home`),
      api<{ stations: Station[] }>(`/api/shops/${id}/stations`),
    ]);
    setHome(homeData);
    setStations(stationData.stations);
  }

  async function loadStationBrowse(id: number, nextStationId: number) {
    const data = await api<StationBrowsePayload>(`/api/shops/${id}/stations/${nextStationId}`);
    setBrowse(data);
    return data;
  }

  async function loadEditorMeta(id: number, stationList: Station[]) {
    const [recipeData, ...categoryLists] = await Promise.all([
      api<{ recipes: RecipeSummary[] }>(`/api/shops/${id}/recipes`),
      ...stationList.map((station) =>
        api<{ categories: Category[] }>(`/api/shops/${id}/stations/${station.id}/categories`),
      ),
    ]);
    setShopRecipes(recipeData.recipes);
    const next: Record<number, Category[]> = {};
    stationList.forEach((station, index) => {
      next[station.id] = categoryLists[index]?.categories ?? [];
    });
    setCategoriesByStation(next);
  }

  useEffect(() => {
    (async () => {
      try {
        await loadSession();
        const id = await loadShops();
        if (id) await refreshShop(id);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load the recipe library.");
      }
    })();
  }, []);

  useEffect(() => {
    if (!shopId) return;
    localStorage.setItem("recipe_shop", String(shopId));
    refreshShop(shopId).catch((err) => setError(err instanceof Error ? err.message : "Could not load this shop."));
  }, [shopId]);

  useEffect(() => {
    if (!shopId || view !== "station" || !stationId) return;
    loadStationBrowse(shopId, stationId).catch((err) =>
      setError(err instanceof Error ? err.message : "Could not load this station."),
    );
  }, [shopId, view, stationId]);

  useEffect(() => {
    if (!shopId || (view !== "search" && view !== "recipes")) return;
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    const station = view === "recipes" ? stationId : filterStation;
    if (station) params.set("station", String(station));
    if (view === "recipes" && categoryFilter !== "all") params.set("category", String(categoryFilter));
    api<{ recipes: RecipeSummary[] }>(`/api/shops/${shopId}/recipes?${params}`)
      .then((data) => setRecipes(data.recipes))
      .catch((err) => setError(err instanceof Error ? err.message : "Search failed."));
  }, [shopId, view, query, stationId, filterStation, categoryFilter]);

  async function setRole(role: Role) {
    const next = await api<SessionPayload>("/api/session", { method: "POST", body: JSON.stringify({ role }) });
    setSession(next);
    if (role === "staff" && (view === "manage" || draft)) {
      setDraft(null);
      setView("home");
    }
  }

  async function openRecipe(id: number, options?: { fromRecipe?: boolean; needed?: string }) {
    setError("");
    const data = await api<{ recipe: Recipe }>(`/api/recipes/${id}`);
    if (options?.fromRecipe && recipe) {
      setRecipeStack((stack) => [
        ...stack,
        { id: recipe.id, name: recipe.name, scale, needed: options.needed ?? "" },
      ]);
    } else if (!options?.fromRecipe) {
      setRecipeStack([]);
      setBackView(view === "recipe" ? backView : view);
    }
    setRecipe(data.recipe);
    setScale(1);
    setView("recipe");
    if (shopId) await refreshShop(shopId);
  }

  async function openBaseRecipe(baseId: number) {
    const line = recipe?.ingredients.find((item) => item.baseRecipeId === baseId);
    const needed = line ? formatIngredientQty(line, scale) : "";
    await openRecipe(baseId, { fromRecipe: true, needed });
  }

  async function goBackFromRecipe() {
    const previous = recipeStack[recipeStack.length - 1];
    if (previous) {
      setError("");
      const data = await api<{ recipe: Recipe }>(`/api/recipes/${previous.id}`);
      setRecipeStack((stack) => stack.slice(0, -1));
      setRecipe(data.recipe);
      setScale(previous.scale);
      setView("recipe");
      return;
    }
    setView(backView === "recipe" ? "home" : backView);
  }

  async function saveRecipe() {
    if (!shopId || !draft) return;
    setError("");
    try {
      const path = editingId ? `/api/recipes/${editingId}` : `/api/shops/${shopId}/recipes`;
      const data = await api<{ recipe: Recipe }>(path, {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(draft),
      });
      setDraft(null);
      setEditingId(null);
      await refreshShop(shopId);
      if (stationId) await loadStationBrowse(shopId, stationId);
      await openRecipe(data.recipe.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the recipe.");
    }
  }

  async function removeRecipe() {
    if (!recipe || !shopId) return;
    if (!confirm(`Delete ${recipe.name}?`)) return;
    await api(`/api/recipes/${recipe.id}`, { method: "DELETE" });
    setRecipe(null);
    setRecipeStack([]);
    setView("home");
    await refreshShop(shopId);
  }

  async function uploadPhoto(file: File): Promise<number> {
    const compressed = await compressPhoto(file);
    const form = new FormData();
    form.set("file", compressed);
    const data = await api<{ id: number }>("/api/photos", { method: "POST", body: form });
    return data.id;
  }

  async function startEdit(current?: Recipe) {
    if (!shopId) return;
    try {
      await loadEditorMeta(shopId, stations);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load recipe links.");
      return;
    }
    if (current) {
      setEditingId(current.id);
      setDraft({
        name: current.name,
        stationIds: current.stations.map((station) => station.id),
        stationCategories: current.stations.map((station) => ({
          stationId: station.id,
          categoryId: station.categoryId,
        })),
        yieldAmount: current.yieldAmount,
        yieldUnit: current.yieldUnit,
        yieldLabel: current.yieldLabel,
        prepMinutes: current.prepMinutes,
        ingredients: current.ingredients.length
          ? current.ingredients.map((item) => ({ ...emptyIngredient(), ...item, baseRecipeId: item.baseRecipeId ?? null }))
          : emptyDraft().ingredients,
        steps: current.steps.length ? current.steps : emptyDraft().steps,
        allergens: current.allergens,
        substitutions: current.substitutions,
        storage: current.storage,
        mistakes: current.mistakes,
        notes: current.notes,
        photoId: current.photoId,
        baseRecipeIds: current.baseRecipeIds,
      });
    } else {
      setEditingId(null);
      const next = emptyDraft();
      if (stationId) {
        next.stationIds = [stationId];
        next.stationCategories = [
          {
            stationId,
            categoryId: typeof categoryFilter === "number" ? categoryFilter : null,
          },
        ];
      }
      setDraft(next);
    }
  }

  const searchPlaceholder = useMemo(() => "Search recipes or ingredients", []);
  const recipeListTitle =
    view === "search"
      ? query || "All recipes"
      : categoryFilter === "all"
        ? `${activeStation?.name ?? "Station"} · All recipes`
        : categoryFilter === "uncategorized"
          ? `${activeStation?.name ?? "Station"} · Uncategorized`
          : activeCategory?.name ?? "Recipes";

  return (
    <div className="app">
      <header className={`topbar ${view === "recipe" ? "compact-top" : ""}`}>
        <div className="brand-row">
          <div>
            <p className="brand-kicker">Shift book</p>
            <h1 className="brand-title">Recipe Organizer</h1>
          </div>
        </div>
        <div className="toolbar">
          <button className="shop-btn" onClick={() => setShopSheet(true)}>
            <small>Shop</small>
            <strong>{activeShop?.name ?? "Choose a shop"}</strong>
          </button>
        </div>
        <div className="role-switch" role="group" aria-label="Role mode">
          <button className={`role-btn ${session?.role === "manager" ? "active" : ""}`} onClick={() => setRole("manager")}>
            Manager
          </button>
          <button className={`role-btn ${session?.role === "staff" ? "active" : ""}`} onClick={() => setRole("staff")}>
            Shift Staff
          </button>
        </div>
        {session?.role === "staff" && <div className="banner">View-only mode. Recipes stay easy to read on the line.</div>}
        <input
          className="search"
          value={query}
          placeholder={searchPlaceholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setView("search");
          }}
          onFocus={() => setView("search")}
        />
      </header>

      {error && <div className="error">{error}</div>}

      {view === "home" && home && (
        <>
          {home.recent.length > 0 && (
            <>
              <p className="section-label">Recently opened</p>
              <div className="recent-row">
                {home.recent.map((item) => (
                  <button key={item.id} className="recent-card" onClick={() => openRecipe(item.id)}>
                    <strong>{item.name}</strong>
                    <span className="muted">{item.stations.map((station) => station.name).join(" · ")}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <p className="section-label">Stations</p>
          <div className="station-grid">
            {home.stations.map((station) => (
              <button
                key={station.id}
                className="station-card"
                onClick={() => {
                  setStationId(station.id);
                  setCategoryFilter("all");
                  setQuery("");
                  setView("station");
                }}
              >
                <strong>{station.name}</strong>
                <span>{station.recipeCount} {station.recipeCount === 1 ? "recipe" : "recipes"}</span>
              </button>
            ))}
          </div>
          {manager && (
            <div className="actions">
              <button className="primary" onClick={() => startEdit()}>
                Add recipe
              </button>
              <button className="ghost" onClick={() => setView("manage")}>
                Manage stations
              </button>
            </div>
          )}
        </>
      )}

      {view === "station" && (
        <>
          <div className="station-head">
            <button className="back" onClick={() => { setView("home"); setQuery(""); }}>
              Back
            </button>
            <div>
              <p className="brand-kicker">Station</p>
              <h2 className="brand-title">{activeStation?.name}</h2>
            </div>
          </div>
          <p className="section-label">Categories</p>
          <div className="station-grid">
            <button
              className="station-card"
              onClick={() => {
                setCategoryFilter("all");
                setView("recipes");
              }}
            >
              <strong>All Recipes</strong>
              <span>{activeStation?.recipeCount ?? 0} {(activeStation?.recipeCount ?? 0) === 1 ? "recipe" : "recipes"}</span>
            </button>
            {(browse?.categories ?? []).map((category) => (
              <button
                key={category.id}
                className="station-card"
                onClick={() => {
                  setCategoryFilter(category.id);
                  setView("recipes");
                }}
              >
                <strong>{category.name}</strong>
                <span>{category.recipeCount} {category.recipeCount === 1 ? "recipe" : "recipes"}</span>
              </button>
            ))}
            {(browse?.uncategorizedCount ?? 0) > 0 && (
              <button
                className="station-card"
                onClick={() => {
                  setCategoryFilter("uncategorized");
                  setView("recipes");
                }}
              >
                <strong>Uncategorized</strong>
                <span>
                  {browse?.uncategorizedCount} {browse?.uncategorizedCount === 1 ? "recipe" : "recipes"}
                </span>
              </button>
            )}
          </div>
          {!browse && <div className="empty card">Loading categories…</div>}
          {browse && browse.categories.length === 0 && (browse.uncategorizedCount ?? 0) === 0 && (
            <div className="empty card">No categories yet. All Recipes still lists every card on this station.</div>
          )}
          {manager && shopId && stationId && (
            <section className="panel" style={{ marginTop: 16 }}>
              <h2>Manage categories</h2>
              <div className="stack" style={{ marginTop: 12 }}>
                {(browse?.categories ?? []).map((category) => (
                  <div className="category-manage" key={category.id}>
                    <div>
                      <strong>{category.name}</strong>
                      <p className="muted">{category.recipeCount} {category.recipeCount === 1 ? "recipe" : "recipes"}</p>
                    </div>
                    <div className="actions">
                      <button
                        className="ghost"
                        onClick={async () => {
                          const name = prompt("Rename category", category.name);
                          if (!name) return;
                          try {
                            await api(`/api/shops/${shopId}/stations/${stationId}/categories/${category.id}`, {
                              method: "PATCH",
                              body: JSON.stringify({ name }),
                            });
                            await loadStationBrowse(shopId, stationId);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Could not rename the category.");
                          }
                        }}
                      >
                        Rename
                      </button>
                      <button
                        className="danger"
                        onClick={async () => {
                          if (!confirm(`Delete ${category.name}? Recipes stay on this station as uncategorized.`)) return;
                          try {
                            await api(`/api/shops/${shopId}/stations/${stationId}/categories/${category.id}`, {
                              method: "DELETE",
                            });
                            await loadStationBrowse(shopId, stationId);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Could not delete the category.");
                          }
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="field" style={{ marginTop: 16 }}>
                <span>New category</span>
                <input
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  placeholder="Milk Tea, Crepe Cakes…"
                />
              </div>
              <button
                className="primary"
                onClick={async () => {
                  if (!categoryName.trim()) return;
                  try {
                    await api(`/api/shops/${shopId}/stations/${stationId}/categories`, {
                      method: "POST",
                      body: JSON.stringify({ name: categoryName }),
                    });
                    setCategoryName("");
                    await loadStationBrowse(shopId, stationId);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not add the category.");
                  }
                }}
              >
                Add category
              </button>
            </section>
          )}
          {manager && (
            <div className="actions">
              <button className="primary" onClick={() => startEdit()}>Add recipe</button>
            </div>
          )}
        </>
      )}

      {(view === "recipes" || view === "search") && (
        <>
          <div className="station-head">
            <button
              className="back"
              onClick={() => {
                if (view === "recipes") setView("station");
                else {
                  setView("home");
                  setQuery("");
                }
              }}
            >
              Back
            </button>
            <div>
              <p className="brand-kicker">{view === "search" ? "Search" : "Category"}</p>
              <h2 className="brand-title">{recipeListTitle}</h2>
            </div>
          </div>
          {view === "search" && (
            <div className="pill-row" style={{ overflowX: "auto", padding: "12px 0" }}>
              <button
                className={`pill ${filterStation == null ? "active" : ""}`}
                onClick={() => setFilterStation(null)}
              >
                All
              </button>
              {stations.map((station) => (
                <button
                  key={station.id}
                  className={`pill ${filterStation === station.id ? "active" : ""}`}
                  onClick={() => setFilterStation(station.id)}
                >
                  {station.name}
                </button>
              ))}
            </div>
          )}
          <div className="recipe-list">
            {recipes.map((item) => (
              <button key={item.id} className="recipe-card" onClick={() => openRecipe(item.id)}>
                <strong>{item.name}</strong>
                <div className="badges">
                  {item.stations.map((station) => (
                    <span key={station.id} className="badge">{station.name}</span>
                  ))}
                  {item.stations
                    .filter((station) => station.categoryName)
                    .map((station) => (
                      <span key={`${station.id}-cat`} className="badge category-badge">{station.categoryName}</span>
                    ))}
                </div>
                <span className="muted">
                  {item.prepMinutes != null ? `${item.prepMinutes} min` : "Prep time not set"}
                  {item.allergens.length ? ` · ${item.allergens.join(", ")}` : ""}
                </span>
              </button>
            ))}
            {recipes.length === 0 && <div className="empty card">No recipes match this station, category, or search.</div>}
          </div>
          {manager && view === "recipes" && (
            <div className="actions">
              <button className="primary" onClick={() => startEdit()}>Add recipe</button>
            </div>
          )}
        </>
      )}

      {view === "recipe" && recipe && (
        <>
          <button className="back" onClick={() => goBackFromRecipe()}>
            {parentCrumb
              ? `← Back to ${parentCrumb.name}`
              : backView === "search"
                ? "← Back to search"
                : backView === "recipes"
                  ? "← Back to recipes"
                  : "← Back"}
          </button>
          {parentCrumb && (
            <div className="banner">
              Opened from {parentCrumb.name}
              {parentCrumb.needed ? ` · this batch needs ${parentCrumb.needed}` : ""}.
            </div>
          )}
          <article className="card hero">
            {recipe.photoId && <img src={`/api/photos/${recipe.photoId}`} alt="" />}
            <div className="hero-body">
              <div className="badges">
                {recipe.stations.map((station) => (
                  <span key={station.id} className="badge">{station.name}</span>
                ))}
                {recipe.stations
                  .filter((station) => station.categoryName)
                  .map((station) => (
                    <span key={`${station.id}-cat`} className="badge category-badge">{station.categoryName}</span>
                  ))}
              </div>
              <h1>{recipe.name}</h1>
              <p className="muted">
                {recipe.prepMinutes != null ? `${recipe.prepMinutes} min prep` : "Prep time not set"}
                {" · "}
                {formatYield(recipe.yieldAmount, recipe.yieldUnit, recipe.yieldLabel, scale)}
              </p>
              {recipe.allergens.length > 0 && (
                <div className="allergen-row">
                  {recipe.allergens.map((allergen) => (
                    <span key={allergen} className="allergen">{allergen}</span>
                  ))}
                </div>
              )}
            </div>
          </article>

          <div className="scale-row">
            {SCALES.map((item) => (
              <button
                key={item.label}
                className={`scale-btn ${scale === item.factor ? "active" : ""}`}
                onClick={() => setScale(item.factor)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {recipe.baseRecipes.length > 0 && (
            <section className="panel" style={{ marginBottom: 12 }}>
              <h2>Base / Prep Recipes</h2>
              <p className="muted">Make these first, then come back to this card.</p>
              <div className="stack" style={{ marginTop: 12 }}>
                {recipe.baseRecipes.map((link) => {
                  const line = recipe.ingredients.find((item) => item.baseRecipeId === link.id);
                  const needed = line ? formatIngredientQty(line, scale) : "";
                  return (
                    <button
                      key={link.id}
                      className="base-link"
                      onClick={() => openBaseRecipe(link.id)}
                    >
                      <strong>{link.name} →</strong>
                      <span className="muted">
                        {needed ? `${needed} · ` : ""}
                        {link.stations.map((station) => station.name).join(" · ") || "Same shop"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="panel">
            <h2>Ingredients</h2>
            {recipe.ingredients.map((ingredient, index) => (
              <div className="ingredient" key={`${ingredient.name}-${index}`}>
                <div className="qty">{formatIngredientQty(ingredient, scale)}</div>
                <div>
                  {ingredient.baseRecipeId ? (
                    <button
                      className="ingredient-link"
                      onClick={() =>
                        openBaseRecipe(ingredient.baseRecipeId!)
                      }
                    >
                      {ingredient.name} →
                    </button>
                  ) : (
                    <strong>{ingredient.name}</strong>
                  )}
                  {ingredient.note && <div className="muted">{ingredient.note}</div>}
                </div>
              </div>
            ))}
          </section>

          <section className="panel" style={{ marginTop: 12 }}>
            <h2>Steps</h2>
            {recipe.steps.map((step, index) => (
              <div className="step" key={`${step.instruction}-${index}`}>
                <div className="step-num">{index + 1}</div>
                <div>
                  <div>{step.instruction}</div>
                  {step.photoId && <img src={`/api/photos/${step.photoId}`} alt="" style={{ marginTop: 8, borderRadius: 14 }} />}
                </div>
              </div>
            ))}
          </section>

          {recipe.usedIn.length > 0 && (
            <section className="panel" style={{ marginTop: 12 }}>
              <h2>Used in</h2>
              <div className="stack" style={{ marginTop: 12 }}>
                {recipe.usedIn.map((link) => (
                  <button key={link.id} className="base-link" onClick={() => openRecipe(link.id)}>
                    <strong>{link.name} →</strong>
                    <span className="muted">{link.stations.map((station) => station.name).join(" · ")}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {recipe.substitutions && <div className="callout"><h3>Substitutions</h3>{recipe.substitutions}</div>}
          {recipe.storage && <div className="callout"><h3>Storage</h3>{recipe.storage}</div>}
          {recipe.mistakes && <div className="callout alert"><h3>Watch outs</h3>{recipe.mistakes}</div>}
          {recipe.notes && <div className="callout"><h3>Notes</h3>{recipe.notes}</div>}

          {manager && (
            <div className="actions">
              <button className="primary" onClick={() => startEdit(recipe)}>Edit recipe</button>
              <button className="danger" onClick={removeRecipe}>Delete</button>
            </div>
          )}
        </>
      )}

      {view === "manage" && manager && shopId && (
        <>
          <button className="back" onClick={() => setView("home")}>Back</button>
          <h2 className="brand-title">Stations</h2>
          <div className="stack" style={{ marginTop: 12 }}>
            {stations.map((station) => (
              <div className="panel" key={station.id}>
                <strong>{station.name}</strong>
                <p className="muted">{station.recipeCount} {station.recipeCount === 1 ? "recipe" : "recipes"}</p>
                <div className="actions">
                  <button
                    className="ghost"
                    onClick={async () => {
                      const name = prompt("Rename station", station.name);
                      if (!name) return;
                      await api(`/api/shops/${shopId}/stations/${station.id}`, {
                        method: "PATCH",
                        body: JSON.stringify({ name }),
                      });
                      await refreshShop(shopId);
                    }}
                  >
                    Rename
                  </button>
                  <button
                    className="ghost"
                    onClick={() => {
                      setStationId(station.id);
                      setView("station");
                    }}
                  >
                    Categories
                  </button>
                  <button
                    className="danger"
                    onClick={async () => {
                      try {
                        await api(`/api/shops/${shopId}/stations/${station.id}`, { method: "DELETE" });
                        await refreshShop(shopId);
                      } catch (err) {
                        setError(err instanceof Error ? err.message : "Could not delete station.");
                      }
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="field" style={{ marginTop: 16 }}>
            <span>New station</span>
            <input value={stationName} onChange={(event) => setStationName(event.target.value)} placeholder="Expo, Dish, Bakery…" />
          </div>
          <button
            className="primary"
            onClick={async () => {
              if (!stationName.trim()) return;
              await api(`/api/shops/${shopId}/stations`, { method: "POST", body: JSON.stringify({ name: stationName }) });
              setStationName("");
              await refreshShop(shopId);
            }}
          >
            Add station
          </button>
        </>
      )}

      <nav className="bottom-nav">
        <button className={view === "home" || view === "station" || view === "recipes" ? "active" : ""} onClick={() => { setView("home"); setQuery(""); setRecipeStack([]); }}>Stations</button>
        <button className={view === "search" ? "active" : ""} onClick={() => setView("search")}>Search</button>
        <button
          className={view === "manage" ? "active" : ""}
          onClick={() => (manager ? setView("manage") : setView("home"))}
        >
          {manager ? "Manage" : "Line"}
        </button>
      </nav>

      {shopSheet && (
        <div className="sheet" onClick={() => setShopSheet(false)}>
          <div className="sheet-card" onClick={(event) => event.stopPropagation()}>
            <h2 className="brand-title">Shops</h2>
            <div className="stack" style={{ marginTop: 12 }}>
              {shops.map((shop) => (
                <button
                  key={shop.id}
                  className="recipe-card"
                  onClick={() => {
                    setShopId(shop.id);
                    setView("home");
                    setRecipe(null);
                    setRecipeStack([]);
                    setShopSheet(false);
                  }}
                >
                  <strong>{shop.name}</strong>
                </button>
              ))}
            </div>
            {manager && (
              <>
                <div className="field" style={{ marginTop: 16 }}>
                  <span>New shop</span>
                  <input value={newShopName} onChange={(event) => setNewShopName(event.target.value)} placeholder="Company or café name" />
                </div>
                <button
                  className="primary"
                  onClick={async () => {
                    try {
                      const data = await api<{ shop: Shop }>("/api/shops", {
                        method: "POST",
                        body: JSON.stringify({ name: newShopName }),
                      });
                      setNewShopName("");
                      await loadShops(data.shop.id);
                      setShopSheet(false);
                      setView("home");
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not add the shop.");
                    }
                  }}
                >
                  Add shop
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {draft && manager && (
        <div className="sheet">
          <div className="sheet-card">
            <h2 className="brand-title">{editingId ? "Edit recipe" : "New recipe"}</h2>
            <RecipeEditor
              draft={draft}
              stations={stations}
              categoriesByStation={categoriesByStation}
              shopRecipes={shopRecipes.filter((item) => item.id !== editingId)}
              onChange={setDraft}
              onUpload={uploadPhoto}
            />
            <div className="actions">
              <button className="primary" onClick={saveRecipe}>Save recipe</button>
              <button className="ghost" onClick={() => { setDraft(null); setEditingId(null); }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RecipeEditor({
  draft,
  stations,
  categoriesByStation,
  shopRecipes,
  onChange,
  onUpload,
}: {
  draft: RecipeInput;
  stations: Station[];
  categoriesByStation: Record<number, Category[]>;
  shopRecipes: RecipeSummary[];
  onChange: (draft: RecipeInput) => void;
  onUpload: (file: File) => Promise<number>;
}) {
  function patch(partial: Partial<RecipeInput>) {
    onChange({ ...draft, ...partial });
  }

  function patchIngredient(index: number, partial: Partial<Ingredient>) {
    const ingredients = draft.ingredients.map((item, i) => (i === index ? { ...item, ...partial } : item));
    const linked = ingredients.map((item) => item.baseRecipeId).filter((id): id is number => id != null);
    patch({
      ingredients,
      baseRecipeIds: [...new Set([...draft.baseRecipeIds, ...linked])],
    });
  }

  function patchStep(index: number, partial: Partial<Step>) {
    patch({
      steps: draft.steps.map((item, i) => (i === index ? { ...item, ...partial } : item)),
    });
  }

  function toggleStation(stationId: number, on: boolean) {
    const stationIds = on ? draft.stationIds.filter((id) => id !== stationId) : [...draft.stationIds, stationId];
    const stationCategories: StationCategoryInput[] = stationIds.map((id) => {
      const existing = draft.stationCategories.find((item) => item.stationId === id);
      return existing ?? { stationId: id, categoryId: null };
    });
    patch({ stationIds, stationCategories });
  }

  function setStationCategory(stationId: number, categoryId: number | null) {
    const others = draft.stationCategories.filter((item) => item.stationId !== stationId);
    patch({ stationCategories: [...others, { stationId, categoryId }] });
  }

  const extraBaseIds = draft.baseRecipeIds.filter(
    (id) => !draft.ingredients.some((ingredient) => ingredient.baseRecipeId === id),
  );

  return (
    <div style={{ marginTop: 12 }}>
      <label className="field">
        <span>Name</span>
        <input value={draft.name} onChange={(event) => patch({ name: event.target.value })} />
      </label>
      <div className="field">
        <span>Stations</span>
        <div className="check-row">
          {stations.map((station) => {
            const on = draft.stationIds.includes(station.id);
            return (
              <button
                key={station.id}
                type="button"
                className={`check ${on ? "on" : ""}`}
                onClick={() => toggleStation(station.id, on)}
              >
                {station.name}
              </button>
            );
          })}
        </div>
      </div>
      {draft.stationIds.map((stationId) => {
        const station = stations.find((item) => item.id === stationId);
        const categories = categoriesByStation[stationId] ?? [];
        const selected = draft.stationCategories.find((item) => item.stationId === stationId)?.categoryId ?? "";
        return (
          <label className="field" key={stationId}>
            <span>{station?.name ?? "Station"} category</span>
            <select
              value={selected}
              onChange={(event) =>
                setStationCategory(stationId, event.target.value === "" ? null : Number(event.target.value))
              }
            >
              <option value="">Uncategorized</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <div className="inline" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
        <label className="field">
          <span>Yield</span>
          <input
            value={draft.yieldAmount ?? ""}
            onChange={(event) => patch({ yieldAmount: event.target.value === "" ? null : Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Unit</span>
          <input value={draft.yieldUnit} onChange={(event) => patch({ yieldUnit: event.target.value })} />
        </label>
        <label className="field">
          <span>Label</span>
          <input value={draft.yieldLabel} onChange={(event) => patch({ yieldLabel: event.target.value })} />
        </label>
      </div>
      <label className="field">
        <span>Prep minutes</span>
        <input
          value={draft.prepMinutes ?? ""}
          onChange={(event) => patch({ prepMinutes: event.target.value === "" ? null : Number(event.target.value) })}
        />
      </label>
      <div className="field">
        <span>Photo</span>
        {draft.photoId && <img className="photo-preview" src={`/api/photos/${draft.photoId}`} alt="" />}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            patch({ photoId: await onUpload(file) });
          }}
        />
      </div>
      <div className="field">
        <span>Allergens</span>
        <div className="check-row">
          {ALLERGENS.map((allergen) => {
            const on = draft.allergens.includes(allergen);
            return (
              <button
                key={allergen}
                type="button"
                className={`check ${on ? "on" : ""}`}
                onClick={() =>
                  patch({
                    allergens: on ? draft.allergens.filter((item) => item !== allergen) : [...draft.allergens, allergen],
                  })
                }
              >
                {allergen}
              </button>
            );
          })}
        </div>
      </div>
      <p className="section-label">Base / Prep Recipes</p>
      <p className="muted">Link a prep card that staff should open before making this recipe.</p>
      <div className="stack" style={{ margin: "8px 0 12px" }}>
        {extraBaseIds.map((id) => {
          const linked = shopRecipes.find((item) => item.id === id);
          return (
            <div className="category-manage" key={id}>
              <strong>{linked?.name ?? `Recipe ${id}`}</strong>
              <button
                className="ghost"
                type="button"
                onClick={() => patch({ baseRecipeIds: draft.baseRecipeIds.filter((item) => item !== id) })}
              >
                Remove
              </button>
            </div>
          );
        })}
      </div>
      <label className="field">
        <span>Add a base recipe</span>
        <select
          value=""
          onChange={(event) => {
            const id = Number(event.target.value);
            if (!id) return;
            patch({ baseRecipeIds: [...new Set([...draft.baseRecipeIds, id])] });
          }}
        >
          <option value="">Choose a recipe from this shop</option>
          {shopRecipes
            .filter((item) => !draft.baseRecipeIds.includes(item.id))
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
        </select>
      </label>
      <p className="section-label">Ingredients</p>
      {draft.ingredients.map((ingredient, index) => (
        <div key={index}>
          <div className="inline">
            <input
              placeholder="Amt"
              value={ingredient.amount ?? ""}
              onChange={(event) => patchIngredient(index, { amount: event.target.value === "" ? null : Number(event.target.value) })}
            />
            <input placeholder="Unit" value={ingredient.unit} onChange={(event) => patchIngredient(index, { unit: event.target.value })} />
            <input placeholder="Ingredient" value={ingredient.name} onChange={(event) => patchIngredient(index, { name: event.target.value })} />
            <button className="icon-btn" type="button" onClick={() => patch({ ingredients: draft.ingredients.filter((_, i) => i !== index) })}>
              ×
            </button>
          </div>
          <input
            className="search"
            style={{ marginBottom: 8, minHeight: 44, boxShadow: "none" }}
            placeholder="Note, optional"
            value={ingredient.note}
            onChange={(event) => patchIngredient(index, { note: event.target.value })}
          />
          <label className="field">
            <span>Link to a base recipe</span>
            <select
              value={ingredient.baseRecipeId ?? ""}
              onChange={(event) => {
                const id = event.target.value === "" ? null : Number(event.target.value);
                const linked = shopRecipes.find((item) => item.id === id);
                patchIngredient(index, {
                  baseRecipeId: id,
                  name: ingredient.name || linked?.name || ingredient.name,
                });
              }}
            >
              <option value="">No linked recipe</option>
              {shopRecipes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ))}
      <button className="ghost" type="button" onClick={() => patch({ ingredients: [...draft.ingredients, emptyIngredient()] })}>
        Add ingredient
      </button>
      <p className="section-label">Steps</p>
      {draft.steps.map((step, index) => (
        <div className="step-edit" key={index}>
          <textarea value={step.instruction} onChange={(event) => patchStep(index, { instruction: event.target.value })} />
          <div className="stack">
            <label className="ghost" style={{ display: "grid", placeItems: "center" }}>
              Photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  patchStep(index, { photoId: await onUpload(file) });
                }}
              />
            </label>
            <button className="icon-btn" type="button" onClick={() => patch({ steps: draft.steps.filter((_, i) => i !== index) })}>
              ×
            </button>
          </div>
        </div>
      ))}
      <button className="ghost" type="button" onClick={() => patch({ steps: [...draft.steps, { instruction: "", photoId: null }] })}>
        Add step
      </button>
      <label className="field">
        <span>Substitutions</span>
        <textarea value={draft.substitutions} onChange={(event) => patch({ substitutions: event.target.value })} />
      </label>
      <label className="field">
        <span>Storage</span>
        <textarea value={draft.storage} onChange={(event) => patch({ storage: event.target.value })} />
      </label>
      <label className="field">
        <span>Common mistakes</span>
        <textarea value={draft.mistakes} onChange={(event) => patch({ mistakes: event.target.value })} />
      </label>
      <label className="field">
        <span>Notes</span>
        <textarea value={draft.notes} onChange={(event) => patch({ notes: event.target.value })} />
      </label>
    </div>
  );
}
