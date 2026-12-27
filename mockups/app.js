// Behaviour for the mockup page: a playable board, a card for each vehicle, and side-by-side comparisons.
// This is throwaway code: the real engine is built test-first once a combination is approved.
import { SEQUENCE, N, EXIT_AT, parse, shades } from './level.js';

const $ = (selector, root = document) => root.querySelector(selector);
const [levels, counts] = await Promise.all(['levels.json', 'counts.json'].map(async path => (await fetch(path)).json()));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const fonts = Promise.race([document.fonts.load('800 40px "Barlow Condensed"'), new Promise(done => setTimeout(done, 2500))]);
let Stage, MAX_TILT, STYLES;
try { await fonts; ({ Stage, MAX_TILT } = await import('./scene.js')); ({ STYLES } = await import('./models.js')); } catch (error) { $('#problem').hidden = false; throw error; }

// Column in a counts.json row, label, and full range for each filter.
const FILTERS = [['moves', 1, 'Required moves', 1, 60], ['trucks', 2, 'Trucks', 0, 7], ['cars', 3, 'Cars', 0, 15], ['cones', 0, 'Cones', 0, 2]];
// The ranges that a level search starts with, and that the Default button restores.
const DEFAULTS = { moves: [1, 60], trucks: [0, 4], cars: [0, 11], cones: [0, 2] };
const GROUPS = { palette: ['H. Colours', ['H1', 'H3']], lane: ['K. Cabrio lane', ['K1', 'K2']] };
const TEXT = {
  H1: ['Pastel', 'The set from last time.'],
  H3: ['Pastel, more contrast', 'The same 15 colours, with lighter light shades and darker dark ones.', true],
  K1: ['Hatched', 'The whole lane is hatched, with a solid line around it.'],
  K2: ['Dashed', 'A dashed line on each side, and nothing in between.', true],
};
const KINDS = { cabrio: 'Cabrios', car: 'Cars', truck: 'Trucks' }, ALL = Object.keys(STYLES);

// `ticked` holds the styles included for each kind of vehicle, and `only` limits the board to 1 style for a closer look.
const picks = { palette: 'H3', lane: 'K2', only: '' }, ticked = Object.fromEntries(Object.keys(KINDS).map(kind => [kind, [...ALL]]));
// Keeps the current choices when a new version of the page replaces an open one.
const kept = window.claude?.hot?.data ?? {};
for (const [group, [, ids]] of Object.entries(GROUPS)) if (ids.includes(kept.picks?.[group])) picks[group] = kept.picks[group];
for (const kind in KINDS) if (Array.isArray(kept.ticked?.[kind])) ticked[kind] = ALL.filter(style => kept.ticked[kind].includes(style));
window.claude?.hot?.snapshot?.(() => ({ picks, ticked }));

/** The styles to draw. A kind with nothing ticked shows every style, because a level cannot go without it. */
const chosen = () => Object.fromEntries(Object.keys(KINDS).map(kind => [kind, picks.only ? [picks.only] : ticked[kind].length ? ticked[kind] : ALL]));
const heading = id => `<h3>${id}. ${TEXT[id][0]}${TEXT[id][2] ? ' <span class="best">Recommended</span>' : ''}</h3><p class="note">${TEXT[id][1]}</p>`;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

/** Returns every vehicle's position after `step` moves of a level's solution. The last move takes the cabrio out through the gap. */
function positions(index, vehicles, step) {
  const at = Object.fromEntries(vehicles.map(v => [v.id, v.pos])), { solution } = levels[index];
  for (const move of solution.slice(0, step)) at[move[0]] += +move.slice(1);
  if (step === solution.length) at.A = EXIT_AT;
  return at;
}

class Game {
  constructor(root) {
    Object.assign(this, { root, range: structuredClone(DEFAULTS), speed: 1, tilt: 0, stage: new Stage() });
    this.load(0);
    new ResizeObserver(() => this.draw()).observe(root);
  }

  load(index) {
    this.stop();
    Object.assign(this, { index, level: parse(levels[index].board), history: [], solution: false, step: 0, active: null, glide: null, saved: null });
    this.at = positions(index, this.level.vehicles, 0);
    this.render();
  }

  /** Redraws the vehicles and road after a change of style, without disturbing the game in progress. */
  restyle() { this.stage.set(this.level, { ...picks, styles: chosen(), shift: this.index }); this.draw(); }

  // --- Markup ---
  render() {
    const { moves, solution } = levels[this.index];
    this.root.innerHTML = `<div class="app"><div class="top"><span class="mark">Box Junction</span><button>About</button></div><div class="main">
      <section class="play" aria-label="Board"><canvas tabindex="0" role="application" aria-label="Puzzle board. Press Space to choose a vehicle, and the arrow keys to move it. Press Escape to let go, and then the up and down arrow keys tilt the view."></canvas>
      <div class="status"><span><b data-moves></b></span><span>Best possible: ${moves}</span></div>
      ${this.solution ? `<div class="player"><input class="scrub" id="scrub" type="range" min="0" max="${solution.length}" value="${this.step}" aria-label="Position in the solution">
      <div class="transport"><button data-do="back" aria-label="Previous move">◀</button><button class="primary" data-do="toggle">Play</button><button data-do="forward" aria-label="Next move">▶</button><button data-do="speed" aria-label="Playback speed">${this.speed}×</button><button data-do="close">Close</button><span class="count" data-step></span></div></div>`
      : '<div class="actions"><button data-do="undo">Undo</button><button data-do="reset">Reset</button><button data-do="solve">Show solution</button><button data-do="copy">Copy link</button></div>'}
      <p class="note" data-hint>Drag the road up to tilt the view.</p></section>
      <section class="find" aria-label="Find a level"><div class="filters"></div><p><b data-count></b> levels match</p><div class="row"><button data-do="default">Default</button><button data-do="clear">Clear filters</button><button class="primary" data-do="random">Random</button></div></section></div></div>`;
    this.renderFilters();
    this.bind();
    this.restyle();
  }

  matches(row, except) { return FILTERS.every(([id, column]) => id === except || (row[column] >= this.range[id][0] && row[column] <= this.range[id][1])); }

  renderFilters() {
    $('.filters', this.root).innerHTML = FILTERS.map(([id, , label, min, max]) => {
      const [low, high] = this.range[id];
      return `<fieldset class="range" data-filter="${id}"><legend>${label}<span data-label></span></legend><div class="bars" aria-hidden="true">${'<i></i>'.repeat(max - min + 1)}</div><div class="dual"><input type="range" id="${id}-min" aria-label="Fewest: ${label}" min="${min}" max="${max}" value="${low}" data-end="0"><input type="range" id="${id}-max" aria-label="Most: ${label}" min="${min}" max="${max}" value="${high}" data-end="1"></div></fieldset>`;
    }).join('');
    this.updateFilters();
  }

  setRange(id, end, value) {
    const [, , , min, max] = FILTERS.find(f => f[0] === id), range = this.range[id];
    range[end] = clamp(value, end ? range[0] : min, end ? max : range[1]);
    this.updateFilters();
  }

  updateFilters() {
    for (const [id, column, , min, max] of FILTERS) {
      const set = $(`[data-filter=${id}]`, this.root), [low, high] = this.range[id];
      $('[data-label]', set).textContent = low === high ? low : `${low} to ${high}`;
      // Each histogram reflects the other filters, on a square-root scale so that rare levels stay visible.
      const tally = Array(max - min + 1).fill(0);
      for (const row of counts) if (this.matches(row, id)) tally[row[column] - min] += row[4];
      const top = Math.sqrt(Math.max(1, ...tally));
      set.querySelectorAll('.bars i').forEach((bar, i) => { bar.style.height = `${Math.sqrt(tally[i]) / top * 100}%`; bar.className = i + min >= low && i + min <= high ? 'in' : ''; });
      const dual = $('.dual', set), place = v => `calc(12px + (100% - 24px) * ${(v - min) / (max - min)})`;
      dual.style.setProperty('--from', place(low)); dual.style.setProperty('--to', place(high));
      set.querySelectorAll('input').forEach((input, end) => { input.value = this.range[id][end]; });
      // When both thumbs meet at the top, the lower one must stay on top so that it can still be dragged away.
      set.querySelector('input').style.zIndex = low === max ? 1 : 0;
    }
    const total = counts.reduce((sum, row) => sum + (this.matches(row) ? row[4] : 0), 0);
    $('[data-count]', this.root).textContent = total.toLocaleString('en-GB');
    $('[data-do=random]', this.root).disabled = !this.found().length;
  }

  found() { return levels.flatMap((l, i) => (this.matches([l.cones, l.moves, l.trucks, l.cars]) ? [i] : [])); }

  // --- Drawing ---
  draw() {
    let at = this.at;
    if (this.glide) {
      const { id, from, begun } = this.glide, t = Math.min(1, (performance.now() - begun) / 160);
      if (t < 1) { at = { ...at, [id]: from + (at[id] - from) * t * (2 - t) }; requestAnimationFrame(() => this.draw()); } else this.glide = null;
    }
    this.stage.draw($('canvas', this.root), { at, active: this.active, tilt: this.tilt });
    const last = levels[this.index].solution.length, made = this.history.length;
    $('[data-moves]', this.root).textContent = this.solution ? 'Solution' : this.at.A === EXIT_AT ? `Solved in ${made}` : `${made} ${made === 1 ? 'move' : 'moves'}`;
    $('[data-hint]', this.root).style.visibility = this.tilted ? 'hidden' : '';
    if (this.solution) {
      $('[data-step]', this.root).textContent = `${this.step} of ${last}`;
      $('[data-do=toggle]', this.root).textContent = this.timer ? 'Pause' : this.step === last ? 'Replay' : 'Play';
      $('.scrub', this.root).value = this.step;
    } else $('[data-do=undo]', this.root).disabled = !made;
  }

  lean(tilt) { this.tilt = clamp(tilt, 0, MAX_TILT); this.tilted ||= this.tilt > 0.1; this.draw(); }

  // --- Play ---
  /** Returns the lowest and highest positions that a vehicle can slide to. Only the cabrio can go past the edge, by 1 cell. */
  reach(v) {
    const taken = new Set(this.level.cones), cell = (u, i) => (u.vertical ? i * N + u.line : u.line * N + i), end = v.kind === 'cabrio' ? N + 1 : N;
    for (const u of this.level.vehicles) if (u !== v) for (let i = 0; i < u.len; i++) if (this.at[u.id] + i < N) taken.add(cell(u, this.at[u.id] + i));
    let low = this.at[v.id], high = low;
    while (low > 0 && !taken.has(cell(v, low - 1))) low--;
    while (high + v.len < end && (high + v.len >= N || !taken.has(cell(v, high + v.len)))) high++;
    return [low, high];
  }

  commit(v, from, to) {
    const shown = this.at[v.id];
    // Nothing can block the cabrio once it reaches the gap, so it drives the rest of the way out by itself.
    if (v.kind === 'cabrio' && to >= N - 2) to = EXIT_AT;
    this.at[v.id] = to;
    if (shown !== to && !still.matches) this.glide = { id: v.id, from: shown, begun: performance.now() };
    if (from !== to) {
      const last = this.history.at(-1);
      // Sliding the same vehicle again extends the previous move, or cancels it by returning to where it began.
      if (last?.id === v.id) { if (last.from === to) this.history.pop(); } else this.history.push({ id: v.id, from });
      $('#announce').textContent = `${v.name} ${v.kind} moved ${v.vertical ? (to > from ? 'down' : 'up') : to > from ? 'right' : 'left'} ${Math.abs(to - from)}.${this.at.A === EXIT_AT ? ' Solved.' : ''}`;
    }
    this.draw();
  }

  bind() {
    const canvas = $('canvas', this.root);
    this.root.onclick = event => { const button = event.target.closest('button'); if (button) this.act(button.dataset.do, button); };
    this.root.oninput = event => {
      const input = event.target;
      if (input.id === 'scrub') { this.stop(); this.seek(+input.value); } else if (input.dataset.end) this.setRange(input.closest('[data-filter]').dataset.filter, +input.dataset.end, +input.value);
    };
    // Dragging a vehicle slides it, and dragging anywhere else tilts the view: up to tilt it, and down to return to overhead. During playback, every drag tilts.
    let drag = null;
    const along = (v, event) => { const p = this.stage.point(canvas, event); return v.vertical ? p.z : p.x; }, under = event => (this.solution ? null : this.stage.pick(canvas, event));
    canvas.onpointerdown = event => {
      if (event.button || drag) return;
      const v = under(event); canvas.setPointerCapture(event.pointerId);
      if (v) { this.glide = null; drag = { v, from: this.at[v.id], grab: along(v, event) - this.at[v.id], reach: this.reach(v) }; canvas.style.cursor = 'grabbing'; } else drag = { y: event.clientY, tilt: this.tilt };
      this.active = v?.id ?? null; this.draw();
    };
    canvas.onpointermove = event => {
      if (!drag) canvas.style.cursor = under(event) ? 'grab' : 'ns-resize';
      else if (drag.v) { this.at[drag.v.id] = clamp(along(drag.v, event) - drag.grab, ...drag.reach); this.draw(); } else this.lean(drag.tilt + (drag.y - event.clientY) / (canvas.clientHeight * 0.45) * MAX_TILT);
    };
    canvas.onlostpointercapture = () => { const done = drag; drag = null; this.active = null; if (done?.v) this.commit(done.v, done.from, Math.round(this.at[done.v.id])); else this.draw(); };
    canvas.onkeydown = event => {
      const all = this.level.vehicles, i = all.findIndex(v => v.id === this.active), v = all[i];
      if (event.key === ' ' && !this.solution) { event.preventDefault(); const next = all[(i + 1) % all.length]; this.active = next.id; $('#announce').textContent = `${next.name} ${next.kind} chosen.`; return this.draw(); }
      if (event.key === 'Escape') { this.active = null; return this.draw(); }
      const step = { ArrowLeft: [false, -1], ArrowRight: [false, 1], ArrowUp: [true, -1], ArrowDown: [true, 1] }[event.key];
      if (!step) return; event.preventDefault();
      if (!v) { if (step[0]) this.lean(this.tilt - step[1] * MAX_TILT / 6); return; }
      if (v.vertical !== step[0]) return;
      const to = this.at[v.id] + step[1], [low, high] = this.reach(v); if (to >= low && to <= high) this.commit(v, this.at[v.id], to);
    };
  }

  act(name, button) {
    const last = levels[this.index].solution.length, start = () => positions(this.index, this.level.vehicles, 0);
    if (name === 'undo') { const m = this.history.pop(); if (m) this.at[m.id] = m.from; this.draw(); }
    if (name === 'reset') { this.history = []; this.at = start(); this.draw(); }
    if (name === 'solve') { this.saved = this.at; this.at = start(); this.active = null; this.solution = true; this.step = 0; this.render(); this.play(); }
    if (name === 'close') { this.stop(); this.at = this.saved; this.solution = false; this.render(); }
    if (name === 'toggle') { if (this.timer) { this.stop(); this.seek(this.step); } else { if (this.step === last) this.seek(0); this.play(); } }
    if (name === 'back' || name === 'forward') { this.stop(); this.seek(clamp(this.step + (name === 'back' ? -1 : 1), 0, last)); }
    if (name === 'speed') { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 0.5 : 1; button.textContent = `${this.speed}×`; }
    if (name === 'random') { const options = this.found().filter(i => i !== this.index); if (options.length) this.load(options[Math.floor(Math.random() * options.length)]); }
    if (name === 'default') { this.range = structuredClone(DEFAULTS); this.updateFilters(); }
    if (name === 'clear') { for (const [id, , , min, max] of FILTERS) this.range[id] = [min, max]; this.updateFilters(); }
    if (name === 'copy') { button.textContent = 'Not in the mockup'; setTimeout(() => { button.textContent = 'Copy link'; }, 1600); }
  }

  // --- Solution playback ---
  seek(step) { this.step = step; this.at = positions(this.index, this.level.vehicles, step); this.draw(); }
  stop() { cancelAnimationFrame(this.frame); clearTimeout(this.timer); this.timer = null; }
  play() {
    const last = levels[this.index].solution.length; if (this.step >= last) { this.stop(); return this.draw(); }
    const [from, to] = [0, 1].map(n => positions(this.index, this.level.vehicles, this.step + n)), begun = performance.now(), length = still.matches ? 0 : 360 / this.speed;
    const tick = now => {
      const t = length ? clamp((now - begun) / length, 0, 1) : 1, eased = t * t * (3 - 2 * t);
      for (const id in to) this.at[id] = from[id] + (to[id] - from[id]) * eased;
      if (t < 1) { this.draw(); this.frame = requestAnimationFrame(tick); return; }
      this.step++;
      if (this.step === last) this.stop(); else this.timer = setTimeout(() => this.play(), 260 / this.speed);
      this.draw();
    };
    this.timer = this.timer || 1; this.frame = requestAnimationFrame(tick);
  }
}

// --- Vehicle cards ---
// 1 stage draws every card in turn, because each card only needs drawing again when it is turned or restyled.
const table = new Stage(true), ANGLE = { tilt: 0.98, turn: 0.6 }, ABOVE = { tilt: 0, turn: 0 };
$('#cards').innerHTML = ALL.map(style => { const [name, about, vehicles] = STYLES[style]; return `<section class="style" id="style-${style}"><h3>${name}</h3><p class="note">${about}</p><div class="cards">${Object.keys(KINDS).map(kind => `<div class="card"><canvas tabindex="0" role="img" data-card="${kind} ${style}" aria-label="${name}: ${vehicles[kind]}. The arrow keys turn it."></canvas><label><input type="checkbox" id="tick-${kind}-${style}" data-kind="${kind}" value="${style}" ${ticked[kind].includes(style) ? 'checked' : ''}>${vehicles[kind]}</label></div>`).join('')}</div></section>`; }).join('');
const cards = [...document.querySelectorAll('[data-card]')].map((canvas, i) => {
  const [kind, style] = canvas.dataset.card.split(' '), card = { canvas, kind, style, color: i, ...ANGLE }; let drag = null;
  const turn = (dx, dy) => { card.turn = drag ? drag.turn - dx : card.turn - dx; card.tilt = clamp((drag ? drag.tilt : card.tilt) - dy, 0, 1.35); drawCard(card); };
  canvas.onpointerdown = event => { if (event.button) return; canvas.setPointerCapture(event.pointerId); drag = { x: event.clientX, y: event.clientY, turn: card.turn, tilt: card.tilt }; };
  canvas.onpointermove = event => { if (drag) turn((event.clientX - drag.x) / 90, (event.clientY - drag.y) / 130); };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onkeydown = event => { const by = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[event.key]; if (by) { event.preventDefault(); turn(...by); } };
  return card;
});
function drawCard({ canvas, kind, style, color, tilt, turn }) { table.show(kind, style, color, picks.palette); table.draw(canvas, { tilt, turn, ratio: kind === 'truck' ? 1.5 : 1 }); }

// --- Page ---
const hero = new Game($('#hero'));
$('#picker').innerHTML = Object.entries(GROUPS).map(([group, [label, ids]]) => `<fieldset><legend>${label}</legend><div class="segments">${ids.map(id => `<label title="${TEXT[id][0]}"><input type="radio" name="${group}" id="pick-${id}" value="${id}" ${picks[group] === id ? 'checked' : ''} aria-label="${id}, ${TEXT[id][0]}"><span>${id}</span></label>`).join('')}</div></fieldset>`).join('')
  + `<label class="only" for="only">Vehicles on the board<select id="only" name="only"><option value="">Everything ticked</option>${ALL.map(style => `<option value="${style}">${STYLES[style][0]} only</option>`).join('')}</select></label><button type="submit" class="primary">Copy my choices</button>`;
$('#picker').onchange = event => { picks[event.target.name] = event.target.value; hero.restyle(); if (event.target.name === 'palette') cards.forEach(drawCard); drawComparisons(); };
$('#picker').onsubmit = async event => {
  event.preventDefault();
  const lines = Object.entries(KINDS).map(([kind, label]) => `${label}: ${ticked[kind].length === ALL.length ? 'all' : ticked[kind].map(style => STYLES[style][0]).join(', ') || 'none'}`);
  const text = [`${picks.palette}, ${picks.lane}`, ...lines].join('\n'), button = $('button', event.target), summary = $('#summary');
  summary.textContent = text; summary.hidden = false;
  try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; } catch { button.textContent = 'Copy the text below'; }
  setTimeout(() => { button.textContent = 'Copy my choices'; }, 2500);
};
const tally = () => { $('#tally').textContent = `${Object.values(ticked).flat().length} of ${cards.length} ticked`; };
$('#cards').onchange = event => { const { kind } = event.target.dataset; ticked[kind] = ALL.filter(style => $(`#tick-${kind}-${style}`).checked); tally(); hero.restyle(); drawComparisons(); };
$('#view').onchange = event => { const view = event.target.value === 'above' ? ABOVE : ANGLE; for (const card of cards) { Object.assign(card, view); drawCard(card); } };

// The colours are compared at the start of a level, and the lanes at the end, where the cabrio is on its way out.
for (const group in GROUPS) $(`#${group}-options`).innerHTML = GROUPS[group][1].map(id => `<article class="option">${heading(id)}<canvas data-compare="${group} ${id}" role="img" aria-label="A full board with ${TEXT[id][0].toLowerCase()} ${group === 'lane' ? 'lane markings' : 'colours'}"></canvas>${group === 'palette' ? `<ol class="sequence">${SEQUENCE.map(([name], i) => { const s = shades(i, id); return `<li><span class="trio"><i style="background:${s.light}"></i><i style="background:${s.base}"></i><i style="background:${s.dark}"></i></span>${i + 1} ${name}</li>`; }).join('')}</ol>` : ''}</article>`).join('');
const comparisons = [...document.querySelectorAll('[data-compare]')].map(canvas => { const [group, id] = canvas.dataset.compare.split(' '); return { canvas, group, id }; }), wall = new Stage(), sample = parse(levels[0].board);
function drawComparisons() { for (const { canvas, group, id } of comparisons) { wall.set(sample, { ...picks, styles: chosen(), [group]: id }); wall.draw(canvas, { at: positions(0, sample.vehicles, group === 'lane' ? levels[0].solution.length : 0) }); } }

tally();
new ResizeObserver(() => cards.forEach(drawCard)).observe($('#cards'));
new ResizeObserver(drawComparisons).observe($('#palette-options'));
requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.dataset.ready = 'true'; }));
