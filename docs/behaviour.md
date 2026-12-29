# How Box Junction behaves

This describes everything that the game promises to the people who play it. It leaves out how the game looks, except where someone could not play without it, and how the game is built.

Each claim has a number, and the name of every test begins with the numbers of the claims that it checks. `npm run claims` makes sure that every claim has a test, and that every test has a claim. A number always stands for the same claim, so a new claim goes at the end of its section, and the number of one that is removed is not used again.

These words have a particular meaning here:

- The **board** has 6 rows and 6 columns of cells, and an **exit** at the right-hand end of the third row.
- The **vehicles** are the cabrio, cars, and trucks. The **cabrio** is the 1 that has to get out. It takes up 2 cells of the third row. A **car** is any other vehicle that takes up 2 cells, and a **truck** takes up 3.
- A **cone** takes up 1 cell.
- A **level** is a board with its vehicles and cones in their starting places.

## 1. Levels

- **1.1** The game has all 2,577,412 levels of Michael Fogleman's database, with every vehicle and cone in the same place.
- **1.2** Each of those levels starts from the hardest arrangement that its vehicles can reach. However they are moved around, getting the cabrio out never takes more moves than it did from the start.
- **1.3** The game knows the fewest moves that each level can be solved in.
- **1.4** Every level has a difficulty from 1, the easiest, to 10. It goes by how many moves someone is likely to make before the cabrio is out, wrong turns included, and not only by the fewest that it takes.
- **1.5** The page shows the difficulty of the current level. For a level from a link or from the editor, that can take a moment to work out, and the level can be played in the meantime. If it cannot be worked out at all, the page says that it is unknown.

## 2. Moving vehicles

- **2.1** A vehicle slides forwards and backwards along its own length, and never sideways.
- **2.2** A vehicle cannot leave the board, apart from the cabrio through the exit.
- **2.3** A vehicle cannot pass through another vehicle or a cone.
- **2.4** Vehicles can be dragged with a mouse or a finger. Dragging with a finger does not scroll the page.
- **2.5** A drag moves whichever vehicle is in view under the pointer, even when the board is turned, or the view is tilted and one vehicle partly hides another.
- **2.6** A drag that begins on the road moves the vehicle whose cells it begins in, if there is one.
- **2.7** During a drag, the cells where the vehicle would land are marked in its colour. Once letting go would solve the level, the way out is marked instead.
- **2.8** A vehicle that is let go between cells lands in the nearest ones that it can reach.
- **2.9** A vehicle can be grabbed while the last one is still sliding into its cells, and the last one still ends up there.
- **2.10** The whole game can be played from the keyboard. Space chooses the next vehicle, Shift and Space the one before, the arrow keys slide the chosen vehicle 1 cell at a time, and Escape lets go of it.
- **2.11** The vehicle that was chosen from the keyboard is marked on the board until it is let go.
- **2.12** An arrow key slides the chosen vehicle the way that the arrow points on the screen, however the board is turned.

## 3. Counting moves

- **3.1** A slide counts as 1 move, however far it goes.
- **3.2** Sliding the same vehicle again is part of the same move.
- **3.3** Sliding a vehicle back to where its move began takes the move away.
- **3.4** The page shows the number of moves so far, and the fewest that the level can be solved in.
- **3.5** Undo takes back 1 whole move at a time. It is off when there is nothing to take back.
- **3.6** Reset takes back every move. It is off when there is nothing to take back.

## 4. Solving a level

- **4.1** A level is solved once the cabrio reaches the exit. The cabrio then drives the rest of the way out by itself.
- **4.2** A message over the board says that the level is solved, how many moves that took, and the fewest that it could have taken.
- **4.3** Solving a level in the fewest possible moves gets a different message.
- **4.4** The vehicles cannot be moved while the message is there.
- **4.5** Reset in the message starts the level again.
- **4.6** Random in the message opens another level that matches the filters. It is off when no level matches them.
- **4.7** Undo takes away the message along with the last move. The message has an Undo button of its own.
- **4.8** For someone playing from the keyboard, the message takes over the focus, and gives it back to the board afterwards.

## 5. Watching the solution

- **5.1** Show solution plays a solution with the fewest possible moves, from the start of the level to the exit, whatever has been moved already.
- **5.2** The solution can be paused, carried on, and replayed.
- **5.3** The solution can be stepped through 1 move at a time in both directions, and a slider goes straight to any point.
- **5.4** The solution can play at normal, double, or half speed.
- **5.5** The vehicles cannot be moved while the solution is open.
- **5.6** Closing the solution puts the board, the number of moves, and the focus back as they were.
- **5.7** Watching the solution does not count as solving the level. If the level was solved already, closing the solution brings the message back.
- **5.8** While the solution is open, the page counts its moves instead of the player's own.

## 6. Finding a level

- **6.1** Levels can be filtered by their difficulty, and by how many trucks, cars, and cones they have. Each filter has a lowest and a highest value, and includes both. The cabrio does not count as a car.
- **6.2** The lowest and the highest value of a filter can meet, but not cross.
- **6.3** The filters show how many levels match them.
- **6.4** Each filter has a chart of how many levels there are for each of its values, among those that match the other filters.
- **6.5** The first time that someone plays, the filters start at a difficulty of 4 to 8, and up to 4 trucks and 11 cars, with no other limits. Default goes back to that, and Clear filters removes every limit.
- **6.6** Random opens a level that matches the filters.
- **6.7** Random gives every level that matches the same chance.
- **6.8** Random never picks the same level twice in a row, unless it is the only one that matches.
- **6.9** Random is off when no level matches.
- **6.10** If someone asks for a level before the last one has arrived, only the newer one opens.
- **6.11** The page says so when a level is taking a while to load.
- **6.12** A level opens untouched, even if a vehicle was being dragged when it arrived.
- **6.13** The handles of a filter mark the 2 edges of the values that it allows. They never cover each other, so each one can always be told apart and dragged, even when both are on the same value.
- **6.14** Filters opens the filters over the board. The same button, the Escape key, or a click anywhere else closes them. They leave Random in reach and, except on the smallest phones, the number of moves and the difficulty in view.
- **6.15** The browser remembers the filters, however they were changed, so they are still the same when the game is next opened. If it has none that make sense, or does not let the game store anything, they start as they do the first time. Filters from before there was one for the difficulty keep their values, and allow every difficulty.
- **6.16** On a large screen, each filter is as wide as the panel that they are in. On a phone, they are in 2 columns, so that all of them fit without scrolling.

## 7. Links

- **7.1** Every level has a link of its own, which ends in an ID of 7 letters and digits.
- **7.2** The address of the page is always the link to the current game, or to the level editor while that is open. Back and Forward go through the levels that were opened, and find each one as it was left.
- **7.3** A link goes on leading to the same level, with the same moves, for good.
- **7.4** A link needs nothing from the list of levels, so it works even when that cannot be loaded.
- **7.5** Copy link copies the link to the current game. If the browser does not allow that, the page says where else to find it.
- **7.6** Without a link, the game opens a random level with a difficulty of 1 to 3.
- **7.7** If a link does not lead to a level, or its board cannot be solved, the page says which, and opens a random level instead.
- **7.8** Once there are moves, the link also holds each of them, as 1 more letter or digit after a hyphen. It brings back the whole game: where the vehicles are, how many moves there have been, everything that Undo can take back, and the message if the level is solved.
- **7.9** If the moves in a link are not possible in its level, the page says so, and the level opens from its start.

## 8. The view

- **8.1** The edge of the board is closed all the way around, apart from an opening at the exit.
- **8.2** Every vehicle and cone is drawn within the cells that it takes up, and fills most of them.
- **8.3** The cabrio can be told apart from every other vehicle.
- **8.4** Scrolling up tilts the view, and scrolling down returns to overhead. Dragging up and down does the same with Shift held or with 2 fingers, even on top of a vehicle, and so do the up and down arrow keys when no vehicle is chosen. What Shift does to a drag is settled when the drag begins, and 2 fingers leave a vehicle alone if it is already on its way to other cells.
- **8.5** The whole board and its exit stay in view, however far the view is tilted and the board is turned, and none of the page's controls cover them.
- **8.7** Everything fits in the window without scrolling, on any screen from the size of a small phone up, whichever way the phone is held.
- **8.8** Dragging the barriers around the board, or the road outside them, turns the board as far around as someone likes. A drag that begins on empty road inside the barriers does not. The point that was grabbed stays between the middle of the board and the pointer, except that the board holds for a moment wherever it is straight, so that it is easy to stop there. The left and right arrow keys turn the board when no vehicle is chosen.
- **8.9** EXIT is painted on the way out, facing the cabrio's driver, with an arrow above it that points out.
- **8.10** The board stays the same size and in the same place while it turns.
- **8.11** The shape of a mouse's pointer shows what a drag would do: move a vehicle, turn the board, tilt the view while Shift is held, or nothing.
- **8.12** The cabrio's gold reflects the vehicles around it, and the reflections change as those vehicles move.

## 9. Accessibility

- **9.1** Every vehicle in a level has a name of its own, for use in announcements.
- **9.2** A screen reader announces each new level, along with the fewest moves that it can be solved in, and how many moves its link already has.
- **9.3** A screen reader announces each move, with the vehicle, the direction, and the distance, and says when that solves the level.
- **9.4** A screen reader announces each vehicle that is chosen from the keyboard, with its place and how far it can go each way.
- **9.5** A screen reader announces Undo and Reset.
- **9.6** A screen reader announces how many levels match whenever the filters change.
- **9.7** A screen reader announces each step that someone goes to in the solution, and the end of the solution.
- **9.8** For someone who has asked their device for less motion, vehicles go straight to where they belong instead of sliding there.
- **9.9** Announcements give directions as they are on the screen, however the board is turned.
- **9.10** The board is outlined while the keyboard controls it, but not while someone uses a mouse or a finger, even with Shift held.
- **9.11** A screen reader announces the difficulty of each new level, once it is known.
- **9.12** A screen reader announces how many levels are on a sheet to print, each time that it is filled.
- **9.13** A screen reader announces each change that someone makes in the level editor, with the name and the place of whatever it was, and then whether the level can be solved. It announces where the keyboard is on the board, and what would happen there, along the way.

## 10. When something goes wrong

- **10.1** If a level's files are missing or damaged, the page says that the level could not be loaded, and leaves the current level in place.
- **10.2** If the first level could not be loaded, Try again has another go at the same one.
- **10.3** If the list of levels could not be loaded, the page says so, and Try again has another go. Random and Print are off until then.
- **10.4** If the browser cannot draw in 3D, the page explains that, and hides everything that needs a board.
- **10.5** The board comes back by itself after the browser takes its graphics memory away.
- **10.6** Without JavaScript, the page says that the game needs it.
- **10.7** If only the pictures of the concrete and the asphalt are missing, a level opens without them, and can be played.

## 11. The page

- **11.1** About explains the rules, the keys, and how to tilt the view and turn the board, credits the sources of the levels and the open-source work in the game, and links to the game's own code.
- **11.2** About closes with its Close button, the Escape key, or a click outside it, and then gives back the focus.
- **11.3** The game asks for nothing from any other site.
- **11.4** The licences that About links to cover all of the open-source work in the game, and nothing else.
- **11.5** The page has its own look from the first thing that it shows. Until its typefaces arrive, their words are blank, and nothing moves once they do.
- **11.6** The first board fades in, unless someone has asked their device for less motion. Every board after that appears at once.

## 12. Printing levels

- **12.1** Print opens a sheet of levels that match the filters. Each one has a box to tick, its ID, a small map of where its vehicles and cones start, the fewest moves that it can be solved in, and its difficulty.
- **12.2** The maps are in black and white. They still tell the cabrio, the cars, the trucks, and the cones apart, and show the way out.
- **12.3** The easiest levels come first.
- **12.4** Every level that matches has the same chance of being on the sheet, and none is there twice.
- **12.5** Someone can choose how many pages to fill, from 1 to 10, and the size of their paper. The sheet has as many levels as fit on those pages, or all of those that match if there are fewer.
- **12.6** The paper starts as Letter in the parts of the world that use it, and as A4 everywhere else. The browser remembers any other choice.
- **12.7** Each row has as many maps as there is room for, in the window and on whichever paper the sheet is printed on. No map is split between 2 pages.
- **12.8** The sheet starts with the filters that the game has. Changing them there picks other levels, and leaves the game's own filters as they were.
- **12.9** The level on the board starts out on the sheet too, even if the filters leave it out. It stays until they are changed to something that leaves it out, or someone picks others.
- **12.10** Pick others replaces every level on the sheet.
- **12.11** Print on the sheet prints the maps, and none of the page around them. It is off until every map is there.
- **12.12** If a level on the sheet cannot be loaded, the sheet says so, and Pick others has another go.
- **12.13** The sheet closes with its Close button or the Escape key, which leave the game as it was and give back the focus. Going back or forward to another level closes it too.

## 13. Editing levels

- **13.1** Edit level opens the level editor, with the current level on its board as it is at the start. Everything on it looks the same as in the game, and the view can be tilted and turned in the same ways.
- **13.2** Dragging across 2 empty cells puts a car there, and dragging across 3 puts a truck. Tapping an empty cell puts a cone there. A drag that goes further than that, or into something that is in the way, only draws what there is room for.
- **13.3** Dragging a vehicle or a cone moves it to any cells that it fits in, without turning it. If it does not fit, it goes back to where it was.
- **13.4** Nothing can be put where the rules of the game do not allow it. There is always 1 cabrio, in the row that leads to the exit. No other vehicle points along that row, there are at most 2 cones, and none of them is in front of the cabrio. The page says why something was refused.
- **13.5** While something is being drawn or moved, the empty cells where the rules or a lack of room keep it out are hatched. For something that is being drawn, those are only the cells beside where it began.
- **13.6** Tapping a vehicle or a cone marks it, and puts a cross on it that removes it. The same goes for whatever was just added or moved. There is no cross on the cabrio.
- **13.7** A strip under the board says how many moves the level can be solved in, and its difficulty. If there is no way out for the cabrio, or it is at the exit already, the strip says that instead. If that cannot be worked out, the strip says to reload the page.
- **13.8** Play it opens the level in the game, and Copy link copies its link. Both are off for as long as there is no way to solve it.
- **13.9** Hardest start puts the vehicles in the hardest arrangement that they can reach. It is off when they are in it already.
- **13.10** Suggest a part adds the vehicle or cone that makes the level take the most moves. If nothing would make it take more, the page says so. It is off when there is no way to solve the level.
- **13.11** Clear removes everything apart from the cabrio.
- **13.12** The address of the page is always a link to the editor with what is on its board, so nothing is lost if the page is reloaded. Going back from a game that was opened from the editor leads to the editor as it was left. Going back also undoes Hardest start, Suggest a part, or Clear.
- **13.13** Back to the game closes the editor, and so does going back to before it was opened. Either way, the game is as it was left. If the editor was opened from its own link, with no game before it, Back to the game opens a first level, and going back from there leads to the editor again.
- **13.14** Everything can be done from the keyboard. Space goes to the cabrio, and then the arrow keys go from cell to cell, in the direction that they point on the screen. Space takes hold of what is there, or starts to draw on an empty cell, and Space again lets go. Delete removes what is there. Escape lets go of it without changing anything, or leaves the cells, and then the arrow keys tilt and turn the view as in the game.
- **13.15** A vehicle keeps its colour for as long as it is on the editor's board, and still has it after someone goes back to that board. Each new one gets a colour that none of the others has, for as long as there are enough colours. The colours can change once the level is played or the page is reloaded, because they then follow from the level's ID.
