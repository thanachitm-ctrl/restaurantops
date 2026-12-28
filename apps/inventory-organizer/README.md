# Inventory Organizer

Mobile-first inventory counts, waste logs, and vendor ordering for restaurant and café teams.

Each shop keeps its own inventory. Managers can set pars, place orders, and receive deliveries. Shift leads can count, log waste, and check in pending deliveries without seeing costs or the Order tab.

## Local development

```bash
npm install
npm run dev
```

The app stores data in PGlite under `.pglite/` when `DATABASE_URL` is unset. Published hosts use Postgres.

Sample shops:

- U Dessert Story
- Taylor Street Coffee

Use the header switcher to change shops and to test Manager or Shift Lead mode.
