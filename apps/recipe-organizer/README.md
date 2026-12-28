# Recipe Organizer

A mobile-first recipe library for restaurant and café teams. Each shop keeps its own stations, categories, recipes, photos, and recently opened history.

Browse `Station → Category → Recipe`. Finished recipes can link to base / prep cards in the same shop, such as Coconut Crepe Cake opening Pandan Crepe.

## Local development

```bash
npm install
env -u DATABASE_URL npm run dev
```

Open the local URL printed by the dev server. Local data is stored in `.pglite/`.

Use the Manager / Shift Staff switch in the header to try edit mode and view-only mode. Managers can add categories inside a station and link ingredient rows to existing recipes.
