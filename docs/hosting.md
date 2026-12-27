# Hosting

Needs Node 22.12 or newer, and 22.19 for `npm run deploy`.

**Static, on Cloudflare Workers:** `npm run deploy` builds and serves `dist/`. Party runs in full, Classic without online multiplayer.

**On [itch.io](https://krixx1337.itch.io/hookblast-party):** `npm run deploy:itch` builds Party alone into `dist-itch/` and uploads what changed. It is live at once if the page is public.

- **Once per computer:** `scoop install butler`, then `butler login`.
- **Once, after the first upload:** on the Edit game page, tick "This file will be played in the browser" for the new file, and remove the zip that was uploaded by hand.

**With online play for Classic, on a server:** `npm install && npm run build && npm start` serves the client, Colyseus, `/api/health` and `/api/metrics` on `PORT` (default `8787`). Reverse-proxy the whole origin so WebSockets work. Or with Docker:

```bash
docker build -t hookblast .
docker run -p 8787:8787 hookblast
```

If the client is hosted apart from the match server, set `VITE_MATCH_ORIGIN`, for example `https://games.example.com`.

**Online Classic on your own machine:** `npm run dev:online` starts the match server and the client together.
