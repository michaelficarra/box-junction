// Behaviour for the mockup page: a playable board, and a card for each vehicle.
// This is throwaway code: the real engine is built test-first once the mockup is approved.
import { N, EXIT_AT, parse } from './level.js';

const $ = (selector, root = document) => root.querySelector(selector);
const [levels, counts] = await Promise.all(['levels.json', 'counts.json'].map(async path => (await fetch(path)).json()));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const fonts = Promise.race([document.fonts.load('800 40px "Barlow Condensed"'), new Promise(done => setTimeout(done, 2500))]);
let Stage, MAX_TILT, VARIANTS;
try { await fonts; ({ Stage, MAX_TILT } = await import('./scene.js')); ({ VARIANTS } = await import('./models.js')); } catch (error) { $('#problem').hidden = false; throw error; }

// Column in a counts.json row, label, and full range for each filter.
const FILTERS = [['moves', 1, 'Required moves', 1, 60], ['trucks', 2, 'Trucks', 0, 7], ['cars', 3, 'Cars', 0, 15], ['cones', 0, 'Cones', 0, 2]];
// The ranges that a level search starts with, and that the Default button restores.
const DEFAULTS = { moves: [1, 60], trucks: [0, 4], cars: [0, 11], cones: [0, 2] };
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
    this.stage.set(this.level, this.index);
    this.draw();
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
      // Only the keyboard needs its choice marked on the board. A pointer is already on the vehicle.
      this.active = null; this.draw();
    };
    canvas.onpointermove = event => {
      if (!drag) canvas.style.cursor = under(event) ? 'grab' : 'ns-resize';
      else if (drag.v) { this.at[drag.v.id] = clamp(along(drag.v, event) - drag.grab, ...drag.reach); this.draw(); } else this.lean(drag.tilt + (drag.y - event.clientY) / (canvas.clientHeight * 0.45) * MAX_TILT);
    };
    canvas.onlostpointercapture = () => { const done = drag; drag = null; if (done?.v) this.commit(done.v, done.from, Math.round(this.at[done.v.id])); else this.draw(); };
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
// 1 stage draws every card in turn, because each card only needs drawing again when it is turned or resized.
const table = new Stage(true), VIEWS = { angle: { tilt: 0.98, turn: 0.6 }, above: { tilt: 0, turn: 0 } };
$('#cards').innerHTML = [['cabrio', 'Cabrio'], ['car', 'Cars'], ['truck', 'Trucks']].map(([kind, label]) => `<section class="kind ${kind}"><h3>${label}</h3><div class="cards">${VARIANTS[kind].map(([name], i) => `<figure><canvas tabindex="0" role="img" data-card="${kind} ${i}" aria-label="${name}. The arrow keys turn it."></canvas>${kind === 'cabrio' ? '' : `<figcaption>${name}</figcaption>`}</figure>`).join('')}</div></section>`).join('');
const cards = [...document.querySelectorAll('[data-card]')].map((canvas, i) => {
  const [kind, variant] = canvas.dataset.card.split(' '), card = { canvas, kind, variant: +variant, color: i, ...VIEWS.angle }; let drag = null;
  const turn = (dx, dy) => { card.turn = (drag ?? card).turn - dx; card.tilt = clamp((drag ?? card).tilt - dy, 0, 1.35); drawCard(card); };
  canvas.onpointerdown = event => { if (event.button) return; canvas.setPointerCapture(event.pointerId); drag = { x: event.clientX, y: event.clientY, turn: card.turn, tilt: card.tilt }; };
  canvas.onpointermove = event => { if (drag) turn((event.clientX - drag.x) / 90, (event.clientY - drag.y) / 130); };
  canvas.onlostpointercapture = () => { drag = null; };
  canvas.onkeydown = event => { const by = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[event.key]; if (by) { event.preventDefault(); turn(...by); } };
  return card;
});
function drawCard({ canvas, kind, variant, color, tilt, turn }) { table.show(kind, variant, color); table.draw(canvas, { tilt, turn, ratio: 1.4 }); }

// --- Page ---
new Game($('#hero'));
$('#view').onchange = event => { for (const card of cards) { Object.assign(card, VIEWS[event.target.value]); drawCard(card); } };
new ResizeObserver(() => cards.forEach(drawCard)).observe($('#cards'));
requestAnimationFrame(() => requestAnimationFrame(() => { document.documentElement.dataset.ready = 'true'; }));
