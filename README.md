# Boundless Black 2 Save Editor

A save editor for Pokémon Boundless Black 2 (patch 1.0.9), in a web page. The save is read and written in the browser and never uploaded.

- Party and the 40 boxes, with the game's icons: move, swap, release; box names, wallpapers, swap or delete a box, sort every box
- Every field of a Pokémon: species, form, level, nature, ability, gender, item, moves and PP, IVs and EVs, shiny, Pokérus, PID, origin, ribbons
- Create, evolve, make an egg, hatch; edit many at once (shiny, heal, IVs, EVs, level); fill a living dex
- Import and export `.pk5` files and Showdown sets
- Bag, trainer card, badges, Pokédex, Day Care
- Every write keeps the save's checksums and the hack's seal, so the game opens it

For the Bank and transfers to official games, use [PKForge](https://github.com/sofianeelhor/PKForge).

## Use

```bash
npm install
npm run dev
```

`npm run build` writes a static site to `dist/`; each push to `main` publishes it on GitHub Pages. Chrome and Edge save over the opened file; other browsers download the edited save.

## Tests

The tests run on a blank save made in the tests. Real saves are not in the repo: list them in `BB2_SAVES` to run the tests that need them.

```bash
BB2_SAVES=/path/to/a.sav:/path/to/b.sav npm test
```

## Data

`src/data` holds the game's tables, read from the patched ROM by PKForge. `tools/romdata.py` reads the location names, the move types and the Pokémon icons (`icons.png`, `icons.json`) again; it refuses any ROM other than Black 2 (USA) with Boundless Black 2 1.0.9.

```bash
python3 -I -B tools/romdata.py path/to/bb2.nds
```

## Credits

The Pokémon icons are the game's and the hack's, taken from the ROM by `tools/romdata.py`.

The NDS12 font is by Caveras, under CC BY-NC-SA 3.0 (`public/fonts`, with its licence and readme).

GPL-3.0.
