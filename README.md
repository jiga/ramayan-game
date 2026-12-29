[![Ramayan — Rama at the forest gate](docs/ramayan.jpg)](https://ramayan-game.pages.dev/)

<p align="center">
  <a href="https://ramayan-game.pages.dev/"><strong>Play Ramayan</strong></a> ·
  <a href="https://ramayan-game.pages.dev/#epic">Story mode</a> ·
  <a href="https://ramayan-game.pages.dev/characters">Explore the cast</a> ·
  <a href="Ramayan-Astra-Games.txt">Read the original prompt</a>
</p>

**Ramayan** is a third-person browser game based on the seven books of Valmiki’s Ramayana.
Travel with Rama through seven regions, or choose any of the 70 story challenges.
You can play on a computer or phone without an account.

Start with **Begin journey**. Walk up to Vishvamitra at the first gate and speak to him.
Follow the gold marker to the watch fire. Your browser saves progress as you play.

## Three adventures

<p align="center">
  <a href="https://ramayan-game.pages.dev/#bow"><img src="src/art/bow.webp" width="32%" alt="Rama aims his bow in the moonlight"></a>
  <a href="https://ramayan-game.pages.dev/#leap"><img src="src/art/leap.webp" width="32%" alt="Hanuman flies toward a sun gate"></a>
  <a href="https://ramayan-game.pages.dev/#setu"><img src="src/art/setu.webp" width="32%" alt="The stones of Ram Setu lead to Lanka"></a>
</p>

- **[Rama’s Bow](https://ramayan-game.pages.dev/#bow)** · Hold to draw. Aim ahead of each fireball and release.
- **[Hanuman’s Leap](https://ramayan-game.pages.dev/#leap)** · Fly through the sun gates. Dive to skim the waves.
- **[Ram Setu](https://ramayan-game.pages.dev/#setu)** · Turn each stone until **राम** appears in gold.

[Controls and story chapters](docs/playing.md) · [Archery comparison](https://ramayan-game.pages.dev/Rama-study.html) · [Interactive 3D guide](https://ramayan-game.pages.dev/3D-Guide.html)

## Run locally

Use Node.js 22.12 or later, npm and a browser with WebGL 2. The game includes its models, textures and audio.
You do not need an API key.

```sh
git clone https://github.com/jiga/ramayan-game.git
cd ramayan-game
npm ci
npm run dev
```

Open the local address that Vite prints. The default port is 5363.

| Command | Result |
| --- | --- |
| `npm run check` | Check the TypeScript source. |
| `npm run build` | Create the offline game in `dist/index.html`. |
| `npm run build:pages` | Build the game and character gallery for a static host in `dist-pages/`. |
| `npm run preview -- --outDir dist-pages` | Preview the web build locally. |
| `npm run test:physics` | Check bow forces, arrow trajectories and flight routes without a browser. |

For the browser tests, install Google Chrome and build the offline game first.
Run `npm run test:rpg` for the journey or `npm run test:epic` for the 70 story challenges.
[More test commands](docs/playing.md#tests) cover touch input, the bridge, the camera and the credits.

## Inside the game

<a href="https://ramayan-game.pages.dev/#rpg">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/archery.webp">
    <img src="docs/gameplay.webp" width="100%" alt="Gameplay from the forest, Hanuman’s flight, the bridge puzzle and Rama’s bow">
  </picture>
</a>

The clip shows the game cameras with the controls hidden. The simulation runs at 120 steps per second, independent of the display rate.

- [Rama’s bow](src/bow/physics.ts) converts the draw into arrow speed. [The shot](src/bow/projectiles.ts) continues in flight after release.
- [Hanuman’s flight](src/leap/flight.ts) couples airspeed, altitude and turns. [The pose](src/leap/hero/pose.ts) follows that motion.
- [Ram Setu](src/setu/puzzle.ts) checks both valid paths on the last bridge. [The tests](tests/inscription.mjs) include wrong turns.
- [The story](src/epic/books.ts) defines the seven books. [The journey](src/rpg/campaign.ts) connects the people and objectives in each region.

## Credits and license

Concept and direction by **j2p2**. Built with OpenAI Codex, GPT-6.3 Astra, TypeScript, Three.js and Vite.
The [development transcript](Ramayan-Astra-Games.txt) starts with a request for quick prototypes.
[Credits](https://ramayan-game.pages.dev/#credits) lists the artists and tools.

The [MIT license](LICENSE) covers the original game code. [Asset terms and credits](NOTICE.md) cover the art, models, sound, fonts and third-party work.
