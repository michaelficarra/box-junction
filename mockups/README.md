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

The game itself has moved on from the prototype's layout. The road now fills the page, and the name, the controls, and everything else are drawn on top of it. That came from 12 ideas, and the choice, on 27 December 2026, was a mixture of 2. Large screens get Corners, without its words about dragging the road. Small screens get Dock, with the number of moves and the best possible at the top right, as they are in Corners.

The ideas rearranged the page that the game had at the time, so they only run at commit `30b1e5ec`, in `mockups/full-page/`.

## Vehicle colours

The pastels gave way to one of 48 popular schemes for editors and terminals. The choice, on 27 December 2026, was number 7, Tomorrow Night, with 2 changes: white takes the place of a light purple that was made up to fill the sequence, and the yellow comes last.

These also ran the game as it was at the time, so they only run at commit `30b1e5ec`, in `mockups/colours/`.

## Where a vehicle will land

A glow with a rim light, in the colour of the vehicle, took the place of a white patch. It began with 25 ideas, from glows and road paint to ghosts and holograms. Those came down to 5 marks, each with a solid vehicle and with a wireframe one. The choice, on 27 December 2026, was number 4, with a solid vehicle, and with both the glow and the rim a little more subtle.

These also ran the game as it was at the time. All of the first ideas are in `mockups/drop/` at commit `e41c78f3`, and the last 10 are there at commit `5d58fb08`.

## Turning and tilting

Dragging the road to the right used to turn the board one way above the middle of the screen, and the other way below it, which came as a surprise near the line between them. This and 8 other ways to drag could be tried on the real board, and the choice, on 27 December 2026, was number 9. The point that was grabbed stays between the middle of the board and the pointer, and the board still rests for a moment at each quarter turn. Tilting moved to the scroll wheel, to dragging with Shift held, and to 2 fingers. The game has since gone further than this mock-up: only the barriers and the road outside them can be grabbed to turn the board.

These also ran the game as it was at the time, so they only run at commit `a500846f`, in `mockups/turning/`.

## Barrier concrete

The first page had 11 finishes for the concrete, from fresh to mossy, and it runs at commit `ef3c6927`. What came out of it was a second page, with a range for each of 18 types of wear, from which every barrier got a random amount. That one runs at commit `59ae050d`. Both are in `mockups/concrete/`.

The settings that were chosen, on 27 December 2026, leave out bare gravel, moss, lichen, and stencilled numbers. The ranges for the rest are in `tools/scenery/barriers/wear.ts`, and the shuffle is the page's first.

## Asphalt

The road was grey with specks. This page had 8 finer surfaces for it, from new blacktop to bare chippings, a slider for how much there is of each of 21 types of wear, and sliders for its shade, warmth, and stones. It runs at commit `371c9b25`, in `mockups/asphalt/`.

The settings that were chosen, on 27 December 2026, are for a dark, warm road of aged asphalt, with 12 of the types of wear. The strongest are fine cracks, oil, and damp. They are all in `tools/scenery/asphalt/surface.ts`, and the shuffle is the page's first.

## The cabrio's gold

The gold was a plain yellow metal with soft highlights. This page had 8 golds to start from, with 18 levels for their colour, surface, reflections, and highlights. Each one stood between the cabrio of the time and any of the other cars. It runs at commit `dbccccf7`, in `mockups/gold/`.

The settings that were chosen, on 27 December 2026, are for a deeper gold with sharper reflections, a trace of metal flakes, and a few glints of the sun. The vehicles, the barriers, and the road show up in it too. All of this is in `src/render/gold.ts`.

## Cones

The sides of the cones used to lean 13.7° from upright. This page had a slider for that, with the cone of the time beside the adjustable one, from above and from the furthest tilt at once. It runs at commit `b574f9a5`, in `mockups/cones/`.

The choice, on 27 December 2026, was half of that slope, with the bottom as wide as before and the top wider.

## Favicon

The icon had the cabrio on a blue road sign. This page had 25 designs to replace it, each with its meaning, shown at the size of a browser tab on light and dark. It runs at commit `ec61a7c9`, in `mockups/favicon/`.

The choice, on 27 December 2026, was the 8th, which is the cabrio in its lane. It was first drawn leaving a blue board, and now all of it is on asphalt, in the colour of the game's own.
