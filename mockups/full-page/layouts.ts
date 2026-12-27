/** The numbers that a layout can draw in its own way. */
interface Numbers { moves: number; best: number; required: number[] }

/** A part of the road, in cells from the top left corner of the board. */
interface Area { left: number; right: number; top: number; bottom: number }

/** 1 way to lay the game out over the whole page. */
export interface Layout {
  id: string;
  /** Holds the layout's own elements, with a placeholder wherever a part of the real game belongs. */
  html: string;
  /** How much of the road has to be in view, for a layout that is painted onto it. */
  ground?: { wide: Area; tall: Area };
  update?: (ui: HTMLElement, numbers: Numbers) => void;
}

const icon = (paths: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;

/** The pictures on the game's own buttons, by their ids. A layout can hide either the picture or the words. */
export const ICONS = {
  undo: icon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  reset: icon('<path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/>'),
  solve: icon('<path d="M7 4.5v15l12-7.5z"/>'),
  copy: icon('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.600l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.400 0l-3 3a4.500 4.500 0 0 0 6.400 6.400l1-1"/>'),
  random: icon('<path d="M3 7h3.500c5 0 6 10 11 10H21"/><path d="M3 17h3.500c1.800 0 3-1.300 4-3M13.500 9.800c1-1.600 2.200-2.800 4-2.800H21"/><path d="m18.500 4.500 2.500 2.500-2.500 2.500M18.500 14.500 21 17l-2.500 2.500"/>'),
  'about-open': icon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.500v.1"/>'),
};
const SLIDERS = icon('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>');
const TILT = icon('<path d="M7 6h10l4 12H3z"/><path d="M5 12h14M12 6v12"/>');

const put = (selector: string, classes = '') => `<i data-put="${selector}" class="${classes}"></i>`;
const show = (name: string) => `<span data-show="${name}"></span>`;

const name = put('#name');
const about = put('#about-open');
const actions = ['#undo', '#reset', '#solve', '#copy'].map(id => put(id)).join('');
const random = put('#random');
const player = put('#player');
const hint = put('#hint');
const filterFields = `${put('#filters')}${put('#matches')}${put('#unlisted')}<div class="row">${put('#default')}${put('#clear')}</div>`;
/** The button that asks for the filters, and the card that they are on. */
const filterButton = (text = 'Filters') => `<button type="button" class="filter" popovertarget="pop">${SLIDERS}<span>${text}</span></button>`;
const filterCard = `<div popover id="pop" class="card" aria-label="Filters">${filterFields}</div>`;
const score = `<p class="score"><b class="number">${show('moves')}</b> <span>${show('unit')}</span></p><p class="target">Best possible: <b class="number">${show('best')}</b></p>`;

/** Finds a place on a dial, given how far round it is in degrees clockwise from straight up. */
const around = (radius: number, angle: number) => [Math.sin(angle * Math.PI / 180) * radius, -Math.cos(angle * Math.PI / 180) * radius].map(value => value.toFixed(1)).join(' ');
const arc = (radius: number, from: number, to: number) => `M${around(radius, from)}A${radius} ${radius} 0 0 1 ${around(radius, to)}`;

/** Draws a quarter of a dial, with its middle in a corner of the page. `turn` is where it starts, in degrees clockwise from straight up. */
function dial(turn: number, most: number, every: number, zone: [number, number], needle: number, zoneClass: string): string {
  const at = (value: number) => turn + 5 + 80 * Math.min(1, value / most);
  const step = most > 30 ? 5 : 1;
  const ticks = Array.from({ length: Math.floor(most / step) + 1 }, (_, i) => i * step);
  return `
    <path class="face" d="M0 0L${around(200, turn - 4)}A200 200 0 0 1 ${around(200, turn + 94)}Z"/>
    <path class="${zoneClass}" d="${arc(184, at(zone[0]), at(zone[1]))}"/>
    ${ticks.map(tick => `<path class="tick" d="M${around(191, at(tick))}L${around(tick % every ? 181 : 174, at(tick))}"/>`).join('')}
    ${ticks.filter(tick => tick % every === 0).map(tick => { const [x, y] = around(155, at(tick)).split(' '); return `<text x="${x}" y="${y}" dy="5">${tick}</text>`; }).join('')}
    <path class="needle" d="M${around(96, at(needle))}L${around(180, at(needle))}"/>`;
}

export const LAYOUTS: Layout[] = [
  {
    id: 'corners',
    html: `
      <header data-edge>${name}${about}</header>
      <div class="status" data-edge>${score}</div>
      <div class="left" data-edge>${hint}${actions}${player}</div>
      <div class="right" data-edge>${filterButton()}${random}</div>
      ${filterCard}`,
  },
  {
    id: 'dock',
    html: `
      <header>${name}${about}</header>
      <div class="dock solid" data-edge>
        <div class="group act">${put('#undo')}${put('#reset')}</div>
        <div class="status playing">${score}</div>
        <div class="group act">${put('#solve')}${put('#copy')}</div>
        ${player}
        <div class="group next">${filterButton()}${random}</div>
      </div>
      ${filterCard}`,
  },
  {
    id: 'line',
    html: `
      <div class="bar top solid" data-edge>${name}<div class="status">${score}</div>${about}</div>
      <div class="bar tools solid" data-edge>${actions}${player}${filterButton()}${random}</div>
      ${filterCard}`,
  },
  {
    id: 'cards',
    html: `
      <div class="column" data-edge>
        <div class="plate solid title">${name}${about}</div>
        <div class="plate solid game"><div class="status">${score}</div><div class="acts">${actions}</div>${player}</div>
      </div>
      <div class="plate solid find" data-edge>${filterFields}${random}</div>
      <div class="phone" data-edge>${filterButton()}<button type="button" class="primary again">${ICONS.random}<span>Random</span></button></div>`,
    update: ui => {
      // On a phone, the filters open over the board, and Random stays outside them.
      const [find, open, again] = [ui.querySelector<HTMLElement>('.find')!, ui.querySelector<HTMLElement>('.filter')!, ui.querySelector<HTMLElement>('.again')!];
      open.removeAttribute('popovertarget');
      open.onclick = () => find.classList.toggle('open');
      again.onclick = () => { find.classList.remove('open'); ui.querySelector<HTMLElement>('#random')!.click(); };
    },
  },
  {
    id: 'exit',
    html: `
      <div class="above" data-edge>${name}${about}</div>
      <div class="lane">${random}</div>
      <div class="below" data-edge><div class="status">${score}</div><div class="acts">${actions}</div>${player}${filterButton('Choose what Random picks from')}</div>
      ${filterCard}`,
  },
  {
    id: 'clear',
    html: `
      <button type="button" class="badge" popovertarget="menu" aria-label="Menu"><b class="number">${show('moves')}</b><span>of ${show('best')}</span></button>
      <div popover id="menu">
        <div class="inside">
          <header>${name}${about}</header>
          <div class="list"><div class="status">${score}</div>${actions}</div>
          <div class="find">${filterFields}${random}</div>
        </div>
        <button type="button" class="close" popovertarget="menu">Back to the road</button>
      </div>
      <div class="watch">${player}</div>`,
    update: ui => { for (const button of ui.querySelectorAll<HTMLElement>('#menu .act')) button.onclick = () => ui.querySelector<HTMLElement>('#menu')!.hidePopover(); },
  },
  {
    id: 'satnav',
    html: `
      <div class="search" data-edge>
        <div class="field solid">${name}${about}</div>
        <div class="chips">${['required', 'trucks', 'cars', 'cones'].map(filter => `<button type="button" popovertarget="pop">${show(filter)} ${filter === 'required' ? 'moves' : filter}</button>`).join('')}</div>
      </div>
      <div class="trip solid" data-edge>
        <div class="status">${score}</div>
        <div class="route">${put('#solve')}${random}</div>
        ${player}
      </div>
      <div class="round" data-edge>${put('#undo')}${put('#reset')}${put('#copy')}<button type="button" id="tip">${TILT}<span>Tilt the view</span></button></div>
      ${filterCard}`,
  },
  {
    id: 'gantry',
    html: `
      <div class="over" data-edge><div class="truss"></div><div class="signs">
        <div class="panel solid name">${name}${about}</div>
        <div class="panel solid status">${score}</div>
        <div class="panel solid lanes">${actions}${player}</div>
        <div class="panel solid diversion">${filterButton()}${random}</div>
      </div></div>
      ${filterCard}`,
  },
  {
    id: 'posts',
    html: `
      <div class="post one" data-edge><div class="panel solid name">${name}</div><div class="panel solid status">${score}</div>${put('#undo', 'back')}${put('#reset', 'back')}${about}</div>
      <div class="post two" data-edge>${put('#solve')}${put('#copy')}${filterButton()}${random}</div>
      <div class="watch solid">${player}</div>
      ${filterCard}`,
  },
  {
    id: 'matrix',
    html: `
      <div class="column" data-edge>
        <header>${name}${about}</header>
        <div class="display solid"><p class="led"><span class="number">${show('moves')}</span> ${show('unit')}</p><p class="led">best ${show('best')}</p></div>
        <div class="signals">${actions}</div>
        ${player}
      </div>
      <div class="find" data-edge><div class="display solid">${filterFields}</div>${random}</div>
      <div class="phone" data-edge><button type="button" class="filter">${SLIDERS}<span>Filters</span></button><button type="button" class="again">${ICONS.random}<span>Random</span></button></div>`,
    update: ui => {
      const find = ui.querySelector<HTMLElement>('.find')!;
      ui.querySelector<HTMLElement>('.filter')!.onclick = () => find.classList.toggle('open');
      ui.querySelector<HTMLElement>('.again')!.onclick = () => { find.classList.remove('open'); ui.querySelector<HTMLElement>('#random')!.click(); };
    },
  },
  {
    id: 'dashboard',
    html: `
      <header data-edge>${name}${about}</header>
      <div class="lamps" data-edge>${actions}</div>
      <div class="dial moves" data-edge><svg viewBox="0 -204 204 204" aria-hidden="true"></svg><div class="status">${score}</div></div>
      <div class="dial levels" data-edge><svg viewBox="-204 -204 204 204" aria-hidden="true"></svg>${random}${filterButton()}</div>
      <div class="watch solid">${player}</div>
      ${filterCard}`,
    update: (ui, { moves, best, required }) => {
      const most = Math.max(10, Math.ceil(best * 1.5 / 5) * 5);
      ui.querySelector('.moves svg')!.innerHTML = dial(0, most, 5, [best, most], moves, 'red');
      ui.querySelector('.levels svg')!.innerHTML = dial(-90, 60, 20, [required[0], required[1] ?? required[0]], best, 'range');
    },
  },
  {
    id: 'paint',
    ground: { wide: { left: -2.75, right: 9.95, top: -0.5, bottom: 6.5 }, tall: { left: -0.5, right: 7.55, top: -3.3, bottom: 10.6 } },
    html: `
      <div id="ground">
        <div class="mark name">${name}</div>
        <div class="mark about">${about}</div>
        <div class="mark status">${score}</div>
        <div class="mark acts">${actions}${player}</div>
        <div class="mark next">${random}</div>
        <div class="mark choose"><button type="button">${SLIDERS}<span>Filters</span></button></div>
        <div class="mark find">${filterFields}</div>
      </div>`,
    update: ui => {
      ui.querySelector<HTMLElement>('.choose button')!.onclick = () => {
        const open = document.body.classList.toggle('choosing');
        ui.querySelector('.choose span')!.textContent = open ? 'Done' : 'Filters';
      };
    },
  },
];
