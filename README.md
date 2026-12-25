# Hookblast

A party brawler in your browser. Four gummies, one grappling hook each, and a pool nobody wants to end up in.

## [▶ Play Now](https://hookblast.krxteam.com/)

[![Hookblast Party title screen: gummies swinging and splashing in a water park](public/share.jpg)](https://hookblast.krxteam.com/)

## What is this?

Swing, blast, and yeet your friends into the water. Rounds are short, floors break, and first to four points wins the match.

Hit **Play** and every round brings another game, another map, and often a surprise: hammers for everyone, low gravity, raining crates.

Play alone against bots, or with up to four people on one screen. You need a computer with a keyboard and mouse, or a controller.

## The games

- **Last One Dry**: knock everyone in, stay out
- **Layer Cake**: shoot the floor out from under them
- **Bonk & Freeze**: bonk to freeze, bonk again to launch
- **Boomerang**: slash, throw, send it back
- **Sky Volley**: two on two, one beach ball
- **Hook Football**: hook it, hit it, score
- **Bomb Tag**: got the bomb? Hit someone!
- **zCatch**: one clean hit catches, hold everyone at once
- **Paint Fight**: most paint wins

## Controls

| Action | Keyboard / mouse | Controller |
| --- | --- | --- |
| Move | A / D | Left stick |
| Jump (ground or air) | Space or W | A or LB |
| Aim | Mouse | Right stick |
| Use your weapon | Left click | RT |
| Hook | Right click | LT |

You can change them in Settings. For **Couch party**, one person takes the keyboard and everyone else a controller.

**Hookblast Classic**, the arena shooter this grew out of, is still here at `/classic.html`.

## Run it locally

Needs **Node.js 20+**.

```bash
npm install
npm run dev
```

Open the URL Vite prints. That is all Party needs. For online multiplayer in Classic:

```bash
npm run dev:online
```

That starts the match server and the game client together.

## Want to help?

Yes please. You don’t need to be a netcode wizard.

- Play and file bugs / weird moments
- Map ideas, arena sketches, “this corner feels unfair” notes
- Art, UI polish, SFX, music
- Code, docs, or “I tried to run it and…” feedback

Open a GitHub issue and say hi. Beginners welcome — curiosity counts.

## Credits

Code is [MIT](LICENSE). Bundled assets keep their own licenses:

- Platform art: [Kenney](https://www.kenney.nl) New Platformer Pack (CC0)
- Gameplay audio adaptations: DDNet / Teeworlds samples ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)) — see [`public/audio/LICENSE-DDNET.txt`](public/audio/LICENSE-DDNET.txt)

---

## For tinkerers

Working on the code, with or without AI: start at [`AGENTS.md`](AGENTS.md). The docs start at [`docs/README.md`](docs/README.md).

Stack: TypeScript, Vite, PixiJS, and Colyseus for Classic. Party lives in [`src/party`](src/party). The simulation of Classic lives in [`@hookblast/game-core`](packages/game-core/README.md); movement in [`@hookblast/physics`](packages/physics/README.md). Design notes: [`docs/DESIGN.md`](docs/DESIGN.md).

```bash
npm test
npm run build
npm run preview
```

**Offline static host (Cloudflare Workers):** `npm run deploy` serves `dist/`. Party runs in full, Classic without online multiplayer.

**Online (VPS, Node 20+):** `npm install && npm run build && npm start` — serves the client, Colyseus, `/api/health`, and `/api/metrics` on `PORT` (default `8787`). Reverse-proxy the whole origin so WebSockets work. Optional: `docker build -t hookblast .` then `-p 8787:8787`.

If the client is hosted separately from the match server, set `VITE_MATCH_ORIGIN` (e.g. `https://games.example.com`).
