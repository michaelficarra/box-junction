// Behaviour for the mockup page. Each framed screen is an independent `Game`, so every option can be tried in place.
// This is throwaway code: the real engine is built test-first once a combination is approved.
import { SEQUENCE, GOLD, N, MARGIN, BOARD_W, parse, drawLevel, drawPart, forget } from './draw.js';

const $ = (selector, root = document) => root.querySelector(selector);
const [levels, counts] = await Promise.all(['levels.json', 'counts.json'].map(async path => (await fetch(path)).json()));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const NAMES = new Map([[GOLD, 'Gold'], ...SEQUENCE.map(([name, color]) => [color, name])]);

// Column in a counts.json row, label, and full range for each filter.
const FILTERS = [['moves', 1, 'Required moves', 1, 60], ['trucks', 2, 'Trucks', 0, 7], ['cars', 3, 'Cars', 0, 15], ['cones', 0, 'Cones', 0, 2]];
const GROUPS = {
  vehicles: ['A. Vehicles', ['A1', 'A2', 'A3']], board: ['B. Board', ['B1', 'B2', 'B3']], layout: ['C. Layout', ['C1', 'C2', 'C3']],
  filters: ['D. Filters', ['D1', 'D2']], playback: ['E. Playback', ['E1', 'E2']],
};
const picks = { vehicles: 'A1', board: 'B1', layout: 'C1', filters: 'D1', playback: 'E1' };
// Keeps the current choices when a new version of the page replaces an open one.
Object.assign(picks, window.claude?.hot?.data?.picks);
window.claude?.hot?.snapshot?.(() => ({ picks }));
const TEXT = {
  A1: ['Scale models', 'Glossy paint, glass, and soft shadows. The richest look, and gold reads as real metal.', true],
  A2: ['Road-sign pictograms', 'Flat and chunky with a white outline. The clearest at small sizes.'],
  A3: ['Road stencils', 'Worn paint with gaps that show the road. The most unusual, and the hardest to read over busy markings.'],
  B1: ['Full box junction', 'The whole board is hatched, as the name suggests. The crossings mark the middle of each cell.', true],
  B2: ['Dusk lanes', 'Dashed lane lines under street lamps, with hatching only at the exit. The calmest under the vehicles.'],
  B3: ['Car-park deck', 'Pale concrete with a cross at each cell corner, and a solid yellow exit lane. The brightest.'],
  C1: ['Side panel', 'Search is always beside the board, so you can change filters mid-game. On a phone it sits below the board.', true],
  C2: ['Separate browse screen', 'The most room for results, and the board has a screen to itself. Switching levels takes 1 more step.'],
  C3: ['Slide-up sheet', 'The board keeps the full width, and search slides over it when needed. It covers the board while open.'],
  D1: ['Sliders with histograms', 'Shows where the levels are before you narrow the range.', true],
  D2: ['Steppers', 'More compact and exact, but gives no sense of how levels are spread.'],
  E1: ['Scrubber', 'Drag to any point in the solution. Takes little space.', true],
  E2: ['Move list', 'Every move is written out and can be clicked. Better for studying, but taller on a phone.'],
};
const heading = id => `<h3>${id}. ${TEXT[id][0]}${TEXT[id][2] ? ' <span class="best">Recommended</span>' : ''}</h3><p class="note">${TEXT[id][1]}</p>`;

let serial = 0;
class Game {
  constructor(root, { style, parts = ['play', 'find'], view = 'play', level = 0, playing = false }) {
    Object.assign(this, { root, style, parts, view, key: `g${serial++}`, range: Object.fromEntries(FILTERS.map(([id, , , min, max]) => [id, [min, max]])), speed: 1 });
    this.load(level, false);
    if (playing) this.solution = true;
    this.render();
    new ResizeObserver(() => this.draw()).observe(root);
  }

  load(index, render = true) {
    this.stop();
    Object.assign(this, { index, level: parse(levels[index].board), history: [], solution: false, step: 0, active: null });
    this.at = Object.fromEntries(this.level.vehicles.map(v => [v.id, v.pos]));
    this.saved = null;
    if (render) this.render();
  }

  // --- Markup ---
  render() {
    const { layout } = this.style, framed = this.parts.length === 2;
    const play = `<section class="play" aria-label="Board"><canvas tabindex="0" role="application" aria-label="Puzzle board. Press Space to choose a vehicle, and the arrow keys to move it."></canvas>
      <div class="status"><span><b data-moves></b></span><span>Best possible: ${levels[this.index].moves}</span></div>
      ${this.solution ? this.playerMarkup() : `<div class="actions"><button data-do="undo">Undo</button><button data-do="reset">Reset</button><button data-do="solve">Show solution</button><button data-do="copy">Copy link</button></div>`}</section>`;
    const find = `<section class="find" aria-label="Find a level"><div class="filters"></div><div class="found"><span><b data-count></b> levels match</span><button class="primary" data-do="random">Play a random match</button></div><div class="results"></div></section>`;
    this.root.innerHTML = framed
      ? `<div class="app" data-layout="${layout}" data-view="${this.view}"><div class="top"><span class="mark">Box Junction</span><button class="browse" data-do="browse" aria-pressed="${this.view === 'browse'}">${this.view === 'browse' && layout === 'C2' ? 'Board' : 'Find a level'}</button><button>About</button></div><div class="main">${play}${find}</div></div>`
      : this.parts[0] === 'play' ? play : find;
    if (this.parts.includes('find')) this.renderFilters();
    this.bind();
    this.draw();
  }

  playerMarkup() {
    const { solution } = levels[this.index], list = this.style.playback === 'E2';
    const words = move => { const v = this.level.vehicles.find(v => v.id === move[0]), d = +move.slice(1); return [v.color, `${NAMES.get(v.color)} ${v.vertical ? (d > 0 ? 'down' : 'up') : d > 0 ? 'right' : 'left'} ${Math.abs(d)}`]; };
    return `<div class="player">${list ? '' : `<input class="scrub" id="${this.key}-scrub" type="range" min="0" max="${solution.length}" value="${this.step}" aria-label="Position in the solution">`}
      <div class="transport"><button data-do="back" aria-label="Previous move">◀</button><button class="primary" data-do="toggle">Play</button><button data-do="forward" aria-label="Next move">▶</button><button data-do="speed" aria-label="Playback speed">${this.speed}×</button><button data-do="close">Close</button><span class="count" data-step></span></div>
      ${list ? `<ol class="moves">${solution.map((m, i) => { const [color, text] = words(m); return `<li><button data-step-to="${i + 1}"><i style="background:${color}"></i>${text}</button></li>`; }).join('')}</ol>` : ''}</div>`;
  }

  matches(row, except) { return FILTERS.every(([id, column]) => id === except || (row[column] >= this.range[id][0] && row[column] <= this.range[id][1])); }

  renderFilters() {
    const box = $('.filters', this.root), sliders = this.style.filters === 'D1';
    box.innerHTML = FILTERS.map(([id, , label, min, max]) => {
      const [low, high] = this.range[id];
      return `<fieldset class="range" data-filter="${id}"><legend>${label}<span data-label></span></legend>${sliders
        ? `<div class="bars" aria-hidden="true">${'<i></i>'.repeat(max - min + 1)}</div><div class="dual"><input type="range" id="${this.key}-${id}-min" aria-label="Fewest: ${label}" min="${min}" max="${max}" value="${low}" data-end="0"><input type="range" id="${this.key}-${id}-max" aria-label="Most: ${label}" min="${min}" max="${max}" value="${high}" data-end="1"></div>`
        : `<div class="steps">${[0, 1].map(end => `<span class="stepper"><button type="button" data-end="${end}" data-by="-1" aria-label="Lower the ${end ? 'maximum' : 'minimum'}: ${label}">−</button><output></output><button type="button" data-end="${end}" data-by="1" aria-label="Raise the ${end ? 'maximum' : 'minimum'}: ${label}">+</button></span>`).join('<span>to</span>')}</div>`}</fieldset>`;
    }).join('') + '<div class="presets"><button type="button" data-do="printed">Fits a printed set</button><button type="button" data-do="clear">Clear filters</button></div>';
    this.updateFilters();
  }

  setRange(id, end, value) {
    const [, , , min, max] = FILTERS.find(f => f[0] === id), range = this.range[id];
    range[end] = Math.max(end ? range[0] : min, Math.min(end ? max : range[1], value));
    this.updateFilters();
  }

  updateFilters() {
    for (const [id, column, , min, max] of FILTERS) {
      const set = $(`[data-filter=${id}]`, this.root), [low, high] = this.range[id];
      $('[data-label]', set).textContent = low === high ? low : `${low} to ${high}`;
      if (this.style.filters === 'D1') {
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
      } else set.querySelectorAll('output').forEach((output, end) => { output.textContent = this.range[id][end]; });
    }
    const total = counts.reduce((sum, row) => sum + (this.matches(row) ? row[4] : 0), 0);
    $('[data-count]', this.root).textContent = total.toLocaleString('en-GB');
    $('[data-do=random]', this.root).disabled = !this.shown().length;
    const results = $('.results', this.root);
    if (!results) return;
    results.innerHTML = this.shown().map(i => `<button data-level="${i}" aria-current="${i === this.index}"><canvas aria-hidden="true"></canvas><span>${levels[i].moves} moves</span></button>`).join('') || (total ? '<p>No sample board fits these filters. The finished game would list every match.</p>' : '<p>No levels match. Widen a range to see some.</p>');
    this.drawResults();
  }

  shown() { return levels.flatMap((l, i) => (this.matches([l.cones, l.moves, l.trucks, l.cars]) ? [i] : [])); }

  // --- Drawing ---
  draw() {
    const canvas = $('.play canvas', this.root);
    if (canvas && canvas.clientWidth) drawLevel(canvas, this.level, { ...this.style, at: this.at, active: this.active, width: canvas.clientWidth });
    this.drawResults();
    const best = levels[this.index].solution, moves = $('[data-moves]', this.root);
    if (moves) moves.textContent = this.solution ? 'Solution' : this.at.A === N - 2 ? `Solved in ${this.history.length}` : `${this.history.length} ${this.history.length === 1 ? 'move' : 'moves'}`;
    if (this.solution && canvas) {
      $('[data-step]', this.root).textContent = `${this.step} of ${best.length}`;
      $('[data-do=toggle]', this.root).textContent = this.timer ? 'Pause' : this.step === best.length ? 'Replay' : 'Play';
      const scrub = $('.scrub', this.root); if (scrub) scrub.value = this.step;
      this.root.querySelectorAll('[data-step-to]').forEach(b => b.setAttribute('aria-current', +b.dataset.stepTo === this.step));
    }
    const undo = $('[data-do=undo]', this.root); if (undo) undo.disabled = !this.history.length;
  }

  drawResults() {
    this.root.querySelectorAll('.results button').forEach(b => { const canvas = $('canvas', b); if (canvas.clientWidth) drawLevel(canvas, parse(levels[b.dataset.level].board), { ...this.style, width: canvas.clientWidth }); });
  }

  // --- Play ---
  /** Returns the lowest and highest positions that a vehicle can slide to without passing through anything. */
  reach(v) {
    const taken = new Set(this.level.cones), cell = (u, i) => (u.vertical ? i * N + u.line : u.line * N + i);
    for (const u of this.level.vehicles) if (u !== v) for (let i = 0; i < u.len; i++) taken.add(cell(u, this.at[u.id] + i));
    let low = this.at[v.id], high = low;
    while (low > 0 && !taken.has(cell(v, low - 1))) low--;
    while (high + v.len < N && !taken.has(cell(v, high + v.len))) high++;
    return [low, high];
  }

  commit(v, from, to) {
    this.at[v.id] = to;
    if (from === to) return this.draw();
    const last = this.history.at(-1);
    // Sliding the same vehicle again extends the previous move, or cancels it by returning to where it began.
    if (last?.id === v.id) { if (last.from === to) this.history.pop(); } else this.history.push({ id: v.id, from });
    $('#announce').textContent = `${NAMES.get(v.color)} ${v.kind} moved ${v.vertical ? (to > from ? 'down' : 'up') : to > from ? 'right' : 'left'} ${Math.abs(to - from)}.${this.at.A === N - 2 ? ' Solved.' : ''}`;
    this.draw();
  }

  bind() {
    const canvas = $('.play canvas', this.root);
    this.root.onclick = event => {
      const button = event.target.closest('button'); if (!button) return;
      if (button.dataset.level) { this.view = 'play'; this.load(+button.dataset.level); }
      else if (button.dataset.stepTo) { this.stop(); this.seek(+button.dataset.stepTo); }
      else if (button.dataset.by) { const id = button.closest('[data-filter]').dataset.filter, end = +button.dataset.end; this.setRange(id, end, this.range[id][end] + +button.dataset.by); }
      else this.act(button.dataset.do, button);
    };
    this.root.oninput = event => {
      const input = event.target;
      if (input.classList.contains('scrub')) { this.stop(); this.seek(+input.value); }
      else if (input.dataset.end) this.setRange(input.closest('[data-filter]').dataset.filter, +input.dataset.end, +input.value);
    };
    if (!canvas) return;
    let drag = null;
    const locate = event => { const r = canvas.getBoundingClientRect(), s = r.width / BOARD_W; return [(event.clientX - r.left) / s - MARGIN, (event.clientY - r.top) / s - MARGIN]; };
    canvas.onpointerdown = event => {
      if (event.button || this.solution) return;
      const [x, y] = locate(event), v = this.level.vehicles.find(v => { const along = v.vertical ? y : x, across = v.vertical ? x : y; return Math.floor(across) === v.line && along >= this.at[v.id] && along < this.at[v.id] + v.len; });
      if (!v) return;
      canvas.setPointerCapture(event.pointerId); canvas.classList.add('dragging');
      drag = { v, from: this.at[v.id], grab: (v.vertical ? y : x) - this.at[v.id], reach: this.reach(v) }; this.active = v.id; this.draw();
    };
    canvas.onpointermove = event => {
      if (!drag) return;
      const [x, y] = locate(event); this.at[drag.v.id] = Math.max(drag.reach[0], Math.min(drag.reach[1], (drag.v.vertical ? y : x) - drag.grab)); this.draw();
    };
    canvas.onlostpointercapture = () => { if (!drag) return; const { v, from } = drag; drag = null; canvas.classList.remove('dragging'); this.active = null; this.commit(v, from, Math.round(this.at[v.id])); };
    canvas.onkeydown = event => {
      if (this.solution) return;
      const all = this.level.vehicles, i = all.findIndex(v => v.id === this.active);
      if (event.key === ' ') { event.preventDefault(); const v = all[(i + 1) % all.length]; this.active = v.id; $('#announce').textContent = `${NAMES.get(v.color)} ${v.kind} chosen.`; return this.draw(); }
      const step = { ArrowLeft: [false, -1], ArrowRight: [false, 1], ArrowUp: [true, -1], ArrowDown: [true, 1] }[event.key], v = all[i];
      if (!step) return; event.preventDefault();
      if (!v || v.vertical !== step[0]) return;
      const to = this.at[v.id] + step[1], [low, high] = this.reach(v); if (to >= low && to <= high) this.commit(v, this.at[v.id], to);
    };
  }

  act(name, button) {
    const start = () => Object.fromEntries(this.level.vehicles.map(v => [v.id, v.pos])), last = levels[this.index].solution.length;
    if (name === 'undo') { const m = this.history.pop(); if (m) this.at[m.id] = m.from; this.draw(); }
    if (name === 'reset') { this.history = []; this.at = start(); this.draw(); }
    if (name === 'solve') { this.saved = this.at; this.at = start(); this.active = null; this.solution = true; this.step = 0; this.render(); this.play(); }
    if (name === 'close') { this.stop(); this.at = this.saved ?? start(); this.solution = false; this.render(); }
    if (name === 'toggle') { if (this.timer) { this.stop(); this.seek(this.step); } else { if (this.step === last) this.seek(0); this.play(); } }
    if (name === 'back' || name === 'forward') { this.stop(); this.seek(Math.max(0, Math.min(last, this.step + (name === 'back' ? -1 : 1)))); }
    if (name === 'speed') { this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 0.5 : 1; button.textContent = `${this.speed}×`; }
    if (name === 'browse') { this.view = this.view === 'browse' ? 'play' : 'browse'; const app = $('.app', this.root); app.dataset.view = this.view; button.setAttribute('aria-pressed', this.view === 'browse'); if (this.style.layout === 'C2') button.textContent = this.view === 'browse' ? 'Board' : 'Find a level'; this.draw(); }
    if (name === 'random') { const options = this.shown().filter(i => i !== this.index); if (options.length) { this.view = 'play'; this.load(options[Math.floor(Math.random() * options.length)]); } }
    if (name === 'printed') { this.range.trucks = [0, 4]; this.range.cars = [0, 11]; this.updateFilters(); }
    if (name === 'clear') { for (const [id, , , min, max] of FILTERS) this.range[id] = [min, max]; this.updateFilters(); }
    if (name === 'copy') { button.textContent = 'Not in the mockup'; setTimeout(() => { button.textContent = 'Copy link'; }, 1600); }
  }

  // --- Solution playback ---
  positions(step) {
    const at = Object.fromEntries(this.level.vehicles.map(v => [v.id, v.pos]));
    for (const move of levels[this.index].solution.slice(0, step)) at[move[0]] += +move.slice(1);
    return at;
  }
  seek(step) { this.step = step; this.at = this.positions(step); this.draw(); }
  stop() { cancelAnimationFrame(this.frame); clearTimeout(this.timer); this.timer = null; }
  play() {
    if (this.step >= levels[this.index].solution.length) { this.stop(); return this.draw(); }
    const from = this.positions(this.step), to = this.positions(this.step + 1), begun = performance.now(), length = still.matches ? 0 : 360 / this.speed;
    const tick = now => {
      const t = length ? Math.min(1, Math.max(0, (now - begun) / length)) : 1, eased = t * t * (3 - 2 * t);
      for (const id in to) this.at[id] = from[id] + (to[id] - from[id]) * eased;
      if (t < 1) { this.draw(); this.frame = requestAnimationFrame(tick); return; }
      this.step++;
      if (this.step === levels[this.index].solution.length) this.stop(); else this.timer = setTimeout(() => this.play(), 260 / this.speed);
      this.draw();
    };
    this.timer = this.timer || 1; this.frame = requestAnimationFrame(tick);
  }
}

// --- Page ---
await Promise.race([document.fonts.load('800 40px "Barlow Condensed"'), new Promise(done => setTimeout(done, 2500))]);
forget();

const hero = new Game($('#hero'), { style: picks });
$('#picker').innerHTML = Object.entries(GROUPS).map(([group, [label, ids]]) => `<fieldset><legend>${label}</legend><div class="segments">${ids.map(id => `<label title="${TEXT[id][0]}"><input type="radio" name="${group}" id="pick-${id}" value="${id}" ${picks[group] === id ? 'checked' : ''} aria-label="${id}, ${TEXT[id][0]}"><span>${id}</span></label>`).join('')}</div></fieldset>`).join('') + '<button type="submit" class="primary">Copy my choices</button>';
$('#picker').onchange = event => { picks[event.target.name] = event.target.value; hero.stop(); hero.render(); if (hero.solution) hero.seek(hero.step); };
$('#picker').onsubmit = async event => {
  event.preventDefault();
  const text = Object.values(picks).join(', '), button = $('button', event.target);
  try { await navigator.clipboard.writeText(text); button.textContent = `Copied: ${text}`; } catch { button.textContent = text; }
};

const option = (id, body) => `<article class="option">${heading(id)}${body}</article>`;
$('#vehicle-options').innerHTML = GROUPS.vehicles[1].map(id => option(id, `<canvas data-parade="${id}" role="img" aria-label="Trucks, cars, the gold cabrio, and a cone in style ${id}"></canvas><div class="pair"><canvas class="small" data-sample="${id}" role="img" aria-label="A whole board at thumbnail size"></canvas><span class="note">At thumbnail size</span></div>`)).join('');
$('#board-options').innerHTML = GROUPS.board[1].map(id => option(id, `<canvas data-empty="${id}" role="img" aria-label="Empty board in style ${id}"></canvas><canvas data-full="${id}" role="img" aria-label="Board ${id} with vehicles"></canvas>`)).join('');
$('#sequence').innerHTML = `<li><i style="background:linear-gradient(120deg,#8a6414,#e2b84a,#fff2bf,#d9a832,#93690f)"></i>Cabrio</li>` + SEQUENCE.map(([name, color], i) => `<li><i style="background:${color}"></i>${i + 1} ${name}</li>`).join('');

/** Lays out 1 of everything on plain tarmac, large enough to judge the detail. */
function parade(canvas, style) {
  const width = canvas.clientWidth, ratio = Math.min(devicePixelRatio || 1, 3), s = width * ratio / 6.4, c = canvas.getContext('2d');
  canvas.width = width * ratio; canvas.height = s * 5.5;
  c.fillStyle = '#5d636b'; c.fillRect(0, 0, canvas.width, canvas.height);
  const part = (kind, len, variant, color, x, y) => drawPart(c, style, { kind, len, variant, color, vertical: false, flip: false, line: 1, pos: variant }, s, x * s, y * s);
  part('cabrio', 2, 0, GOLD, 1.45, 0.85); part('cone', 1, 0, GOLD, 3.1, 0.85); part('car', 2, 0, SEQUENCE[0][1], 4.9, 0.85);
  part('car', 2, 1, SEQUENCE[1][1], 1.45, 2.05); part('car', 2, 2, SEQUENCE[2][1], 4.9, 2.05);
  part('truck', 3, 0, SEQUENCE[3][1], 1.75, 3.3); part('truck', 3, 1, SEQUENCE[4][1], 4.75, 3.3); part('truck', 3, 2, SEQUENCE[5][1], 3.2, 4.55);
}
function drawOptions() {
  document.querySelectorAll('[data-parade]').forEach(c => parade(c, c.dataset.parade));
  document.querySelectorAll('[data-sample]').forEach(c => drawLevel(c, parse(levels[0].board), { vehicles: c.dataset.sample, board: 'B1', width: c.clientWidth }));
  document.querySelectorAll('[data-empty]').forEach(c => drawLevel(c, { vehicles: [], cones: [] }, { vehicles: 'A1', board: c.dataset.empty, width: c.clientWidth }));
  document.querySelectorAll('[data-full]').forEach(c => drawLevel(c, parse(levels[0].board), { vehicles: 'A1', board: c.dataset.full, width: c.clientWidth }));
}
drawOptions();
new ResizeObserver(drawOptions).observe($('#board-options'));

$('#layout-options').innerHTML = GROUPS.layout[1].map(id => `<article class="option">${heading(id)}<div class="devices"><div class="scroll"><div class="frame desktop" data-frame="${id}"></div></div><div class="frame phone" data-frame="${id}"></div></div></article>`).join('');
document.querySelectorAll('[data-frame]').forEach(root => new Game(root, { style: { ...picks, layout: root.dataset.frame }, view: root.dataset.frame === 'C1' ? 'play' : 'browse' }));

$('#filter-options').innerHTML = GROUPS.filters[1].map(id => option(id, `<div class="frame" data-filters="${id}"></div>`)).join('');
document.querySelectorAll('[data-filters]').forEach(root => { const game = new Game(root, { style: { ...picks, filters: root.dataset.filters }, parts: ['find'] }); game.range.moves = [12, 20]; game.range.cones = [0, 1]; game.updateFilters(); });

$('#playback-options').innerHTML = GROUPS.playback[1].map(id => option(id, `<div class="frame" data-playback="${id}"></div>`)).join('');
document.querySelectorAll('[data-playback]').forEach(root => { const game = new Game(root, { style: { ...picks, playback: root.dataset.playback }, parts: ['play'], playing: true }); game.seek(4); });
document.documentElement.dataset.ready = 'true';
