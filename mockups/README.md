# Mockups

The design that was approved on 26 December 2026, after 6 rounds of review. These pages are a throwaway prototype: they show how the game should look and behave, while the real code in `src/` is written separately and test-first.

To open them, run `python3 -m http.server --directory mockups` from the project root.

## What was approved

- **Layout:** the board, with the search panel beside it, or below it on a phone. Each filter is a range slider under a histogram. The Default, Clear filters, and Random buttons share 1 row, and there are no level previews.
- **Camera:** straight down. Dragging up from anywhere that is not a vehicle tilts the view, and dragging down returns it to overhead.
- **Board:** jersey barriers with a gap at the exit, a dashed yellow line on each side of the cabrio's lane, a faint white cross at every cell corner, and asphalt out to the edges of the view.
- **Vehicles:** 1 smooth, everyday style. The cars are a saloon, an estate, a pickup, and a coupé. The trucks are a tanker, a semi truck, a cement mixer, and a tipper.
- **Colours:** 15 pastels in a fixed order, each with a light and a dark shade. The cabrio is always polished yellow gold.
- **Dragging:** vehicles stay on the road, and only the cursor changes. A vehicle chosen from the keyboard gets a white outline.
- **Finish:** the cabrio drives out until its front half is through the gap. The game has since gone further than this prototype: all of the cabrio drives out, and a message then covers the board.
- **Solution playback:** a scrubber with transport controls.

All models were made for this project.

## Full-page layouts

`full-page/` holds 12 ideas for a layout in which the road fills the page, and the name, the controls, and everything else are drawn on top of it. Unlike the prototype, each one runs the real game from `src/`, with its controls moved into a different arrangement.

The choice, on 27 December 2026, was a mixture of 2. Large screens get Corners, without its words about dragging the road. Small screens get Dock, with the number of moves and the best possible at the top right, as they are in Corners.

To open them, run `npm run dev`, and go to `/mockups/full-page/`. To build them into a site of their own, run `npx vite build mockups/full-page --outDir <folder>`.

## Vehicle colours

`colours/` shows the board with its vehicles in the colours of 48 popular schemes for editors and terminals, on 3 levels. The accents in `schemes.ts` are the published ones, and `palette.ts` puts them in order and makes up the rest of the 15. None has been chosen yet.

To open them, run `npm run dev`, and go to `/mockups/colours/`. To build them into a site of their own, run `npx vite build mockups/colours --outDir <folder>`.
