# Box Junction

A sliding-vehicle traffic puzzle that runs entirely in the browser. Clear a way for the gold cabrio, and drive it out through the exit. There are 2,577,412 levels, and filters to find the ones that suit you.

## How to play

- **Slide a vehicle** by dragging it, and let go once the cells where you want it light up. Cars and trucks only move along their own length, and cones never move. A slide of any distance counts as 1 move.
- **Turn the board** by dragging the barriers, or the road outside them, around the middle of the board.
- **Tilt the view** by scrolling up. Scrolling down returns to overhead. Dragging up and down does the same with Shift held, or with 2 fingers.
- **Find a level** by setting how difficult it should be, and how many trucks, cars, and cones it should have. Random opens one of the levels that match.
- **Share a game** with Copy link, or come back to it later. The address holds the whole board and every move so far, so a link never stops working, and it carries on from the same place. To share a level without your moves, use Reset first.
- **Take some levels with you** with Print. It fills as many pages as you like with small maps of levels that match the filters, each with its ID, so that you can open it in the game later.
- **Make your own level** with Edit level, which starts from the level that you are playing. Tap an empty cell for a cone, or drag across 2 cells for a car, or 3 for a truck. Drag anything to move it, or tap it and then its cross to remove it. The strip under the board says how hard the level is, or that there is no way to solve it. Once there is a way, Copy link shares it.
- **See how it is done** with Show solution, which plays a solution with the fewest possible moves. Closing it puts your own game back.

On a keyboard, move the focus to the board. Space goes through the vehicles, Shift and Space goes back through them, and the arrow keys slide the chosen one. Escape lets go of it, after which the up and down arrow keys tilt the view, and the left and right ones turn the board.

In the level editor, Space starts at the cabrio, and the arrow keys go from cell to cell. Space picks up what is there, or starts to draw on an empty cell, and Space again puts it down. Delete removes it, and Escape works as it does in the game.

## Development

You need [Node.js](https://nodejs.org/) 24 or later.

```sh
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Serves the game locally, and reloads it as files change |
| `npm run build` | Writes the finished site to `dist/` |
| `npm run check` | Checks types, code style, and that the tests match [what the game promises](docs/behaviour.md), and runs the fast tests |
| `npm run test:browser` | Tests the site in `dist/` in Chromium, Firefox, and WebKit, which `npx playwright install` downloads |

The code is in 4 layers, and each one only depends on those above it:

| Directory | Role |
|---|---|
| `src/engine/` | The rules of the game, the solver, the difficulty of a level, and the numbering behind level IDs |
| `src/catalogue/`, `src/game/` | The files that hold the levels, how they are searched, and the state of a level that is being played or edited |
| `src/levels/`, `src/render/` | The worker that finds and solves levels, and the 3D models, camera, and scenery |
| `src/ui/`, `src/main.ts` | The page |

`mockups/` holds the prototype that the design was approved from.

### Tests

[docs/behaviour.md](docs/behaviour.md) lists everything that the game promises to its players, as numbered claims. The tests cover exactly that. Each one begins with the numbers of the claims that it checks, and `npm run claims` fails if a claim has no test, or if a test has no claim. To change what the game does, start with the document, and then the tests.

The tests in `tests/` run the game's own code directly, and those in `tests/browser/` play the finished site.

### Publishing

The workflow in `.github/workflows/pages.yml` tests every push to `main`, and then publishes it to GitHub Pages. To turn that on for a new repo, set Settings → Pages → Source to GitHub Actions. All paths within the site are relative, so the repo can have any name.

## The catalogue

The levels in `public/data/` are packed from Michael Fogleman's database. A level needs only about 2 bytes, because its file implies most of what there is to know about it, and the game works out the rest:

- Levels that share a number of cones and a number of moves share a file, so the game only fetches the one that it needs. An index of about 17 kB holds the count for every combination of cones, moves, difficulty, trucks, and cars, which is enough to search with.
- A level is stored as a number: the place of its *lowest* arrangement, with every vehicle as far left or up as it can get, among all boards with the same parts. Exploring everything that can be reached from there finds the start, which is the arrangement that needs the most moves.

`src/catalogue/format.ts` describes the files byte by byte.

The packed files are kept in the repo, so building the site never needs the database. To pack them again:

```sh
curl -O https://www.michaelfogleman.com/static/rush/rush.txt.gz
npm run pack -- rush.txt.gz
npm run verify -- rush.txt.gz
```

Packing explores every level's cluster and works out its difficulty, which takes about 2 hours on half the cores of a laptop. An interrupted run carries on from where it stopped. Verifying works out every level's start again from the packed files, compares it with the database, checks its difficulty, and takes about as long.

## The difficulty

A level can need many moves that are easy to see, or a few that are hard to find. So its difficulty does not come from the fewest moves that it needs, but from how many moves a simulated player makes on average before the cabrio is out. They wander at random, but with the habits of real people:

- They lean towards moves that bring the way out closer, and see those more clearly as they get near it.
- They much prefer to slide a vehicle as far as it goes, even where it has to stop partway.
- They would rather move a vehicle that is in the way, or that is in the way of one that is.

The habits come from 1,924 games that 42 people played for [research into how people plan](https://journals.plos.org/ploscompbiol/article?id=10.1371/journal.pcbi.1014945). Its authors published the games, without anything that says who the people are. The average then follows from a set of equations, which `src/engine/difficulty.ts` explains. The 10 difficulties are steps of that average, and each step is about 1.5 times the last.

To see how well it works, the habits were fitted to 4 fifths of the puzzles at a time, and used to predict how much people wandered in the rest. For puzzles that need the same number of moves, the rank correlation is 0.51. The games themselves are too few for a perfect score: half of them only predict the other half with 0.66. Over puzzles of every length, it is 0.92, against 0.89 for the number of moves. Those puzzles need between 6 and 15 moves, and have no cones, so the difficulty is less certain for levels that are unlike them.

To fit the habits again, copy what this prints into `HABITS`, and then pack the levels again, because the catalogue holds their difficulties:

```sh
git clone https://github.com/WeiJiMaLab/ROSETTE.git
npm run fit -- ROSETTE
```

## The vehicles

The 9 vehicles are modelled in [OpenSCAD](https://openscad.org/), in `models/`. Each one has a file of its own, which builds on `car.scad` or `truck.scad`, and on the helpers in `common.scad`. A vehicle is made of up to 9 parts, such as its paint, glass, and tyres, so that the game can give each part its own material.

The game loads packed copies from `public/models/`, which are kept in the repo. Packing removes detail that is too fine to see, along with every surface that the camera can never reach, such as the undersides. That takes the set from 22 MB to less than 1 MB. `src/render/format.ts` describes the files byte by byte.

After changing a vehicle, export every part of every vehicle, and then pack them again. This needs a recent development build of OpenSCAD, because the 2021.01 release is very slow on these files.

```sh
mkdir parts
for vehicle in cabrio saloon estate pickup coupe tanker semi mixer tipper; do
  for part in paint light dark glass black metal lamp tail amber; do
    openscad --backend=manifold -D "part=\"$part\"" -o "parts/$vehicle-$part.stl" "models/$vehicle.scad"
  done
done
npm run models -- parts
```

Only the trucks have amber lights, so OpenSCAD reports that there is nothing to export for that part of each car. The packer does without them.

## The barriers and the road

Shaders paint the concrete of the barriers and the asphalt of the road. The game does not run them. It loads pictures of the result, which are kept in the repo beside `src/render/scenery.ts`. Each picture has a smaller copy for small screens.

- **The concrete** comes from `tools/scenery/barriers/surface.ts`, which works out its grain, relief, and wear. Each of the 19 barriers gets its own amount of each of 13 types of wear, such as rust, chips, and tyre marks, from the ranges in `wear.ts`.
- **The asphalt** comes from `tools/scenery/asphalt/surface.ts`, which begins with a list of what the road is like, and with how much there is of each of 12 types of wear. It has 3 pictures: a small tile of stones that repeats, the colour of the road around the board, and how shiny and how smooth each part of it is.

After changing a shader, its settings, or the shape or place of a barrier, paint the pictures again. This needs the Chromium that `npx playwright install` downloads.

```sh
npm run scenery
```

## Credits

- The levels, and the research behind them, are by [Michael Fogleman](https://www.michaelfogleman.com/rush/). The rule that picks each level's start follows the [code that goes with the research](https://github.com/fogleman/rush), which has an MIT licence.
- The habits behind the difficulty were measured from the games in [ROSETTE](https://github.com/WeiJiMaLab/ROSETTE), by Jeroen Olieslagers and Wei Ji Ma, which has an MIT licence. The idea of a simulated player comes from [What Determines Difficulty of Transport Puzzles?](https://www.fi.muni.cz/~xpelanek/publications/flairs-transport.pdf) by Petr Jarušek and Radek Pelánek.
- Every model and all of the artwork in this game is original.
- Most of the vehicles' colours come from Chris Kempson's [Tomorrow Night](https://github.com/chriskempson/tomorrow-theme), or are shades of its colours.
- The typefaces are [Barlow](https://github.com/jpt/barlow) and Barlow Condensed, by Jeremy Tribby, and [IBM Plex Mono](https://github.com/IBM/plex), by Mike Abbink and Bold Monday. All of them are under the SIL Open Font License.
- [three.js](https://threejs.org/) does the drawing.
- The flakes in the cabrio's gold, and the wear on the barriers, are scattered by [PCG3D](https://github.com/markjarzynski/PCG3D), by Mark Jarzynski and Marc Olano.
- [`public/licences.txt`](public/licences.txt) has the licences of all of this work, and of what three.js includes from others.

## Licence

The game's own code, models, and artwork are under the [3-Clause BSD licence](LICENSE). It does not cover the work of others in the credits above, which stays under its own terms. The database of levels is one of those works. Michael Fogleman's article makes it available for download, and invites people to do something interesting with it, but does not name a licence for it.
