import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './review.css';

// The page that compares the layouts. It shows pictures of all of them, and opens any of them as a playable game.

interface Option { id: string; name: string; idea: string; cost: string }

const OPTIONS: Option[] = [
  { id: 'corners', name: 'Corners', idea: 'White type on the bare road, with the buttons tucked into the corners and the count in large figures.', cost: 'The controls are spread out, so there is no single place to look.' },
  { id: 'dock', name: 'Dock', idea: 'Everything is on 1 floating bar at the bottom, like a media player. The solution’s controls take over the same bar.', cost: 'The bar takes a strip of height from the board on a wide screen.' },
  { id: 'line', name: 'One line', idea: 'A single strip along the top. The filters drop down across the whole width, with all 4 side by side.', cost: 'It is the plainest of them, and the closest to an ordinary toolbar.' },
  { id: 'cards', name: 'Cards', idea: 'Today’s panels, cut loose and laid on the road. The filters are always in view on a wide screen.', cost: 'The board is smaller here than in any other layout, because there is a card on each side of it.' },
  { id: 'exit', name: 'Exit road', idea: 'The board moves to the left, and the way out leads across the page to the next level. Random stands at the end of the road.', cost: 'A phone is too narrow for the road, so Random goes at the bottom of the page there. Once the board is turned, the road no longer leads to it.' },
  { id: 'clear', name: 'Clear road', idea: 'Only 1 button, which also shows the count and how close it is to the best. Everything else is in a menu behind it.', cost: 'Undo and Random always take 2 presses.' },
  { id: 'satnav', name: 'Sat nav', idea: 'The board as a map, with a search box, a chip for each filter, round buttons, and a card for the trip. It also has a button that tilts the view.', cost: 'Undo, Reset, and Copy link are only pictures, without words.' },
  { id: 'gantry', name: 'Gantry', idea: 'Motorway signs hang from a gantry over the road. Blue ones are for this level, and the yellow one is for finding another.', cost: 'The signs take height from the board on a wide screen.' },
  { id: 'posts', name: 'Signposts', idea: 'Each control is a road sign, and its colour says what it is for: white for moves, brown for sights such as the solution, and yellow for diversions to other levels.', cost: 'It is the busiest of them, with 9 signs around the board.' },
  { id: 'matrix', name: 'Message sign', idea: 'A lit sign gives the count, like the ones that warn of roadworks, with lane signals for buttons and lights for the filters’ bars.', cost: 'Dark panels stand out more than anything else on the page, vehicles included.' },
  { id: 'dashboard', name: 'Dashboard', idea: 'A dial in each corner. One counts moves, and turns red past the best possible. The other shows the range of moves to pick from, around a start button for Random.', cost: 'The dials say in a large space what 2 numbers could.' },
  { id: 'paint', name: 'Road paint', idea: 'Everything is painted on the road, so it tilts along with the board. Drag the road up to see it.', cost: 'Painted words are harder to read when the view is tilted, and small on a phone. They also turn along with the board.' },
];
const stills = import.meta.glob<string>('./stills/*.jpg', { eager: true, query: '?url', import: 'default' });
/** The sizes that a layout can be shown at, besides filling the page. */
const SIZES: Record<string, [width: number, height: number]> = { wide: [1280, 800], tall: [390, 844] };

const find = <Type extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<Type>(selector)!;
const picture = ({ id, name }: Option, shape: 'wide' | 'tall') => `<img class="${shape}" src="${stills[`./stills/${id}-${shape}.jpg`]}" alt="${name} on a ${shape === 'wide' ? 'desktop' : 'phone'}" width="${SIZES[shape][0]}" height="${SIZES[shape][1]}" loading="lazy">`;

find('#options').innerHTML = OPTIONS.map((option, i) => `
  <article>
    <a href="#${option.id}">${picture(option, 'wide')}${picture(option, 'tall')}</a>
    <h2><a href="#${option.id}">${i + 1}. ${option.name}</a></h2>
    <p>${option.idea}</p>
    <p class="cost">${option.cost}</p>
  </article>`).join('');

let size = 'fill';
/** Where the list of layouts was scrolled to. */
let scrolled = 0;

/** Fits the game into the space for it. A game that has a size of its own is drawn at that size, and then shrunk. */
function fit(): void {
  const frame = document.querySelector<HTMLElement>('#stage iframe');
  if (!frame) return;
  const { clientWidth, clientHeight } = find('#stage');
  const [width, height] = SIZES[size] ?? [clientWidth, clientHeight];
  const scale = Math.min(1, clientWidth / width, clientHeight / height);
  Object.assign(frame.style, { width: `${width}px`, height: `${height}px`, transform: `translate(-50%, -50%) scale(${scale})` });
}

/** Shows whatever the address names: 1 layout, or all of them. */
function show(): void {
  const index = OPTIONS.findIndex(({ id }) => `#${id}` === location.hash);
  const open = index >= 0;
  if (open && !find('#all').hidden) scrolled = scrollY;
  find('#all').hidden = open;
  find('#one').hidden = !open;
  find('#stage').replaceChildren();
  if (!open) {
    scrollTo(0, scrolled);
    return;
  }
  const { id, name } = OPTIONS[index];
  find('#title').textContent = `${index + 1}. ${name}`;
  find<HTMLAnchorElement>('#previous').href = `#${OPTIONS.at(index - 1)!.id}`;
  find<HTMLAnchorElement>('#next').href = `#${OPTIONS[(index + 1) % OPTIONS.length].id}`;
  const frame = document.createElement('iframe');
  frame.src = `play.html#${id}`;
  frame.title = `${name} layout`;
  find('#stage').append(frame);
  fit();
}

for (const button of document.querySelectorAll<HTMLElement>('[data-size]')) {
  button.addEventListener('click', () => {
    size = button.dataset.size!;
    for (const other of document.querySelectorAll('[data-size]')) other.setAttribute('aria-pressed', String(other === button));
    fit();
  });
}
new ResizeObserver(fit).observe(find('#stage'));
addEventListener('hashchange', show);
show();
