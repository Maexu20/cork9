# Cork9

An original endless ski and snowboard trick game, built with Next.js and HTML canvas.

Ride down a mountain that is generated anew every run, hit kickers, cliffs and rails, dodge rocks, and chain tricks to build your multiplier. Land one flip with a 900 spin for the legendary **CORK 9**.

## Play locally

Needs Node.js 24 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Controls

| Key | Action |
|---|---|
| Space (hold, then release) | Jump (hold longer for more pop) |
| ← / → | Backflip / frontflip (← on snow brakes) |
| A / D | Spin |
| ↓ or S | Grab (let go before landing) |
| Esc / P | Pause |
| Enter | Start / ride again |

On phones and tablets, touch buttons appear at the bottom of the screen.

## Scoring

- Spins, flips, corks (spin + flip), grabs and rail grinds all score points.
- Land another trick within 3 seconds to raise the multiplier (up to x10). Crashing resets it.
- Land with your gear flat to the slope and your spin stopped at a multiple of 180°, or you bail.
- You have 3 lives. Your high score is saved in the browser.

## Code

- `src/components/cork9/engine.ts`: the game engine (terrain, physics, tricks, drawing)
- `src/components/cork9/cork9-game.tsx`: menu, game-over screen and touch controls
- `src/app/page.tsx`: renders the game

Run `npm run check` for lint, typecheck and a production build.

Started from [ai-website-cloner-template](https://github.com/JCodesMore/ai-website-cloner-template) by JCodesMore (MIT, see `LICENSE`).
