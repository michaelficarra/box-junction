import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-condensed/latin-800.css';
import './review.css';
import { COLOURS } from '../../src/render/colours.ts';
import { sequence, type Swatch } from './palette.ts';
import { GROUPS, LEVELS, SCHEMES } from './schemes.ts';

// The page that compares the colour schemes. It shows a picture of the board in each one, and opens any of them to play.

interface Option { id: string; title: string; swatches: Swatch[] }

/** What the game uses today, for comparison. It has no number, because it is not one of the choices. */
const TODAY: Option = { id: 'today', title: 'Today’s pastels', swatches: COLOURS.map(([, hex]) => ({ hex, own: true })) };
const OPTIONS: Option[] = [...SCHEMES.map((scheme, i) => ({ id: scheme.id, title: `${i + 1}. ${scheme.name}`, swatches: sequence(scheme) })), TODAY];
const option = (id: string) => OPTIONS.find(option => option.id === id)!;

/** A sheet of pictures for each level, with the options in order, 7 to a row. */
const sheets = import.meta.glob<string>('./stills/*.webp', { eager: true, query: '?url', import: 'default' });
const ROW = 7;
const picture = (id: string) => {
  const index = OPTIONS.findIndex(option => option.id === id);
  return `<i class="picture" style="background-position: ${100 * (index % ROW) / (ROW - 1)}% ${100 * Math.floor(index / ROW) / (Math.ceil(OPTIONS.length / ROW) - 1)}%"></i>`;
};
const find = <Type extends HTMLElement = HTMLElement>(selector: string) => document.querySelector<Type>(selector)!;
const all = (selector: string) => document.querySelectorAll<HTMLElement>(selector);

/** Which of the levels is on show, everywhere on the page. */
let level = 1;
/** Whether only the shortlist is on show. */
let short = false;
/** Where the list of schemes was scrolled to. */
let scrolled = 0;

// --- The shortlist ----------------------------------------------------------------------------------------------

const STORE = 'box-junction-colours';
const kept = new Set<string>();
// A browser can refuse to store anything, and then the shortlist lasts for as long as the page is open.
try {
  for (const id of JSON.parse(localStorage.getItem(STORE) ?? '[]') as string[]) if (OPTIONS.some(option => option.id === id)) kept.add(id);
} catch { /* It starts empty. */ }

function toggle(id: string): void {
  if (!kept.delete(id)) kept.add(id);
  try { localStorage.setItem(STORE, JSON.stringify([...kept])); } catch { /* It is not stored. */ }
  refresh();
}

// --- The list ---------------------------------------------------------------------------------------------------

const palette = (swatches: readonly Swatch[]) => `<div class="palette">${swatches.map(({ hex, own }) => `<i class="${own ? 'own' : 'made'}" style="background:${hex}" title="${hex}"></i>`).join('')}</div>`;
const card = ({ id, title, swatches }: Option) => `
  <article data-id="${id}">
    <a href="#${id}" aria-label="Play in ${title.replace(/^\d+\. /, '')}">${picture(id)}</a>
    ${palette(swatches)}
    <div><h3><a href="#${id}">${title}</a></h3><button type="button" class="keep"></button></div>
  </article>`;

find('#schemes').innerHTML = GROUPS.map(({ name, schemes }, i) => `
  <section>
    <h2>${i ? name : 'The one you asked for, and what the game has now'}</h2>
    <div class="cards">${[...schemes.map(({ id }) => option(id)), ...(i ? [] : [TODAY])].map(card).join('')}</div>
  </section>`).join('') + '<p id="none">Nothing is on the shortlist yet. Press Shortlist under any board to add it.</p>';
for (const button of all('.keep')) button.addEventListener('click', () => { toggle(button.closest('article')!.dataset.id!); });
for (const [button, value] of [['#every', false], ['#kept', true]] as const) find(button).addEventListener('click', () => { short = value; refresh(); });

for (const group of all('[data-levels]')) {
  group.innerHTML = LEVELS.map(({ vehicles }, i) => `<button type="button" data-level="${i}">${vehicles} vehicles</button>`).join('');
}
for (const button of all('[data-level]')) {
  button.addEventListener('click', () => {
    level = Number(button.dataset.level);
    refresh();
    show();
  });
}

/** Brings the whole page into line with the level and the shortlist. */
function refresh(): void {
  const mark = (button: HTMLElement, id: string) => {
    button.setAttribute('aria-pressed', String(kept.has(id)));
    button.textContent = kept.has(id) ? 'Shortlisted' : 'Shortlist';
  };
  document.body.style.setProperty('--sheet', `url("${new URL(sheets[`./stills/${LEVELS[level].vehicles}.webp`], document.baseURI)}")`);
  for (const button of all('[data-level]')) button.setAttribute('aria-pressed', String(Number(button.dataset.level) === level));
  for (const article of all('article')) {
    const id = article.dataset.id!;
    article.hidden = short && !kept.has(id);
    mark(article.querySelector('.keep')!, id);
  }
  for (const section of all('section')) section.hidden = !section.querySelector('article:not([hidden])');
  find('#none').hidden = !short || kept.size > 0;
  find('#count').textContent = String(kept.size);
  find('#every').setAttribute('aria-pressed', String(!short));
  find('#kept').setAttribute('aria-pressed', String(short));
  if (!find('#one').hidden) mark(find('#keep'), shown().id);
}

// --- 1 scheme ---------------------------------------------------------------------------------------------------

const shown = () => OPTIONS.find(({ id }) => `#${id}` === location.hash) ?? OPTIONS[0];
find('#keep').addEventListener('click', () => { toggle(shown().id); });

/** Shows whatever the address names: 1 scheme, or all of them. */
function show(): void {
  const open = OPTIONS.some(({ id }) => `#${id}` === location.hash);
  if (open && !find('#all').hidden) scrolled = scrollY;
  find('#all').hidden = open;
  find('#one').hidden = !open;
  if (!open) {
    find('#stage').replaceChildren();
    scrollTo(0, scrolled);
    return;
  }
  const { id, title, swatches } = shown();
  // Previous and Next stay within the shortlist when that is what the list shows, as long as this scheme is on it.
  const among = short && kept.has(id) ? OPTIONS.filter(option => kept.has(option.id)) : OPTIONS;
  const index = among.findIndex(option => option.id === id);
  find('#title').textContent = title;
  find('#palette').innerHTML = palette(swatches);
  find<HTMLAnchorElement>('#previous').href = `#${among.at(index - 1)!.id}`;
  find<HTMLAnchorElement>('#next').href = `#${among[(index + 1) % among.length].id}`;
  const frame = document.createElement('iframe');
  frame.src = `play.html#${id}-${level}`;
  frame.title = `The board in ${title}`;
  // The picture is the same as the board at the start, so nothing seems to happen while the game loads in front of it.
  find('#stage').innerHTML = picture(id);
  find('#stage').append(frame);
  refresh();
}

addEventListener('hashchange', show);
refresh();
show();
