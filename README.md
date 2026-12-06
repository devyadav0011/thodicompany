# Thodi Company

Thodi Company is a browser app for low-pressure, one-to-one text chat and casual games. Try the [live site](https://thodi-company.feistyboard32.chatgpt.site/).

- Code-free random matching for adults 18+, with leave, block and report controls.
- 21 two-player games that can run alongside chat, plus solo mini games.
- Six chat palettes, light/dark mode and shared message emoji reactions.

## Run locally

Use Node.js 24 or later. No external packages are required.

```sh
npm test
npm run dev
```

Open http://localhost:5173. The local preview uses an in-memory database and enables private-room testing. This is development-only: do not expose the preview server publicly. To test random matchmaking, use two separate browser profiles or an incognito window and a regular window.

## Source layout

- `web/`: HTML, styles, chat, game directory and browser interactions.
- `worker/`: request handling, matchmaking, and server-side multiplayer games.
- `drizzle/`: database schema migrations.
- `test/`: gameplay, authentication, reporting and API tests.

`npm run build` produces the Worker in `dist/server/index.js`. Production needs a D1 database bound as `DB` and the SQL migrations in order. Keep optional production settings such as `THODI_PILOT_CODE`, `METRICS_KEY`, and `GOOGLE_SITE_VERIFICATION` in the hosting environment, never in Git. The GitHub copy does not include deployment credentials or any chat records.
