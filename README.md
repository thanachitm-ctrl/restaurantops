# restaurantops

Café operations apps for restaurant and café teams.

## Apps

| App | Path | Purpose |
| --- | --- | --- |
| Recipe Organizer | [`apps/recipe-organizer`](apps/recipe-organizer) | Station recipes, categories, batch scaling, and base-recipe links |
| Inventory Organizer | [`apps/inventory-organizer`](apps/inventory-organizer) | Inventory counts, waste logs, and vendor orders |

Each app is a standalone Next.js project. Run it from its own directory.

## Recipe Organizer

```bash
cd apps/recipe-organizer
npm install
env -u DATABASE_URL npm run dev
```

The dev server listens on port 43187. Local data is stored in `apps/recipe-organizer/.pglite/`.

## Inventory Organizer

```bash
cd apps/inventory-organizer
npm install
npm run dev
```

Local data is stored in `apps/inventory-organizer/.pglite/` when `DATABASE_URL` is unset.
