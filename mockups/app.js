// Behaviour for the mockup page. Each framed screen is an independent `Game`, so every option can be tried in place.
// This is throwaway code: the real engine is built test-first once a combination is approved.
import { SEQUENCE, N, parse, shades } from './level.js';

const $ = (selector, root = document) => root.querySelector(selector);
const [levels, counts] = await Promise.all(['levels.json', 'counts.json'].map(async path => (await fetch(path)).json()));
const still = matchMedia('(prefers-reduced-motion: reduce)');
const fonts = Promise.race([document.fonts.load('800 40px "Barlow Condensed"'), new Promise(done => setTimeout(done, 2500))]);
let Stage;
try { await fonts; ({ Stage } = await import('./scene.js')); } catch (error) { $('#problem').hidden = false; throw error; }

// Column in a counts.json row, label, and full range for each filter.
const FILTERS = [['moves', 1, 'Required moves', 1, 60], ['trucks', 2, 'Trucks', 0, 7], ['cars', 3, 'Cars', 0, 15], ['cones', 0, 'Cones', 0, 2]];
// The ranges that a level search starts with, and that the Default button restores.
const DEFAULTS = { moves: [1, 60], trucks: [0, 4], cars: [0, 11], cones: [0, 2] };
const GROUPS = {
  model: ['F. Models', ['F1', 'F2']], camera: ['G. Camera', ['G1', 'G2']], palette: ['H. Colours', ['H1', 'H2']],
  marks: ['J. Road', ['J1', 'J2']], playback: ['E. Playback', ['E1', 'E2']],
};
const picks = { model: 'F1', camera: 'G1', palette: 'H1', marks: 'J1', playback: 'E1' };
// Keeps the current choices when a new version of the page replaces an open one.
const kept = window.claude?.hot?.data?.picks ?? {};
for (const [group, [, ids]] of Object.entries(GROUPS)) if (ids.includes(kept[group])) picks[group] = kept[group];
window.claude?.hot?.snapshot?.(() => ({ picks }));
const TEXT = {
  F1: ['Smooth', 'Rounded bodywork with glossy paint, like a well-made toy.', true],
  F2: ['Faceted', 'The same vehicles in crisp, flat planes. More stylised, and a little sharper at small sizes.'],
  G1: ['Straight down', 'Every cell is the same size, so distances are easy to judge. You still see some of the sides near the edges.', true],
  G2: ['Tilted', 'Shows far more of the models, but tall trucks partly hide what is behind them.'],
  H1: ['Pastel', 'The full-strength set. Easiest to tell apart.', true],
  H2: ['Softer pastel', 'The same hues, paler and calmer.'],
  J1: ['Clear road', 'Only the cabrio lane is marked.', true],
  J2: ['Cell marks', 'Adds a faint white cross at each cell corner, to help with judging distance.'],
  E1: ['Scrubber', 'Drag to any point in the solution. Takes little space.', true],
  E2: ['Move list', 'Every move is written out and can be clicked. Better for studying, but taller on a phone.'],
};
const heading = id => `<h3>${id}. ${TEXT[id][0]}${TEXT[id][2] ? ' <span class="best">Recommended</span>' : ''}</h3><p class="note">${TEXT[id][1]}</p>`;

let serial = 0;
class Game {
  constructor(root, { style, parts = ['play', 'find'], level = 0, playing = false }) {
    Object.assign(this, { root, style, parts, key: `g${serial++}`, range: structuredClone(DEFAULTS), speed: 1, stage: new Stage() });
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
    const framed = this.parts.length === 2;
    this.stage.set(this.level, { ...this.style });
    this.stage.framed = null;
    const play = `<section class="play" aria-label="Board"><canvas tabindex="0" role="application" aria-label="Puzzle board. Press Space to choose a vehicle, and the arrow keys to move it."></canvas>
      <div class="status"><span><b data-moves></b></span><span>Best possible: ${levels[this.index].moves}</span></div>
      ${this.solution ? this.playerMarkup() : `<div class="actions"><button data-do="undo">Undo</button><button data-do="reset">Reset</button><button data-do="solve">Show solution</button><button data-do="copy">Copy link</button></div>`}</section>`;
    const find = `<section class="find" aria-label="Find a level"><div class="filters"></div><div class="found"><span><b data-count></b> levels match</span><button class="primary" data-do="random">Random</button></div></section>`;
    this.root.innerHTML = framed
      ? `<div class="app"><div class="top"><span class="mark">Box Junction</span><button>About</button></div><div class="main">${play}${find}</div></div>`
      : this.parts[0] === 'play' ? play : find;
    if (this.parts.includes('find')) this.renderFilters();
    this.bind();
    this.draw();
  }

  playerMarkup() {
    const { solution } = levels[this.index], list = this.style.playback === 'E2';
    const words = move => { const v = this.level.vehicles.find(v => v.id === move[0]), d = +move.slice(1); return [v.color < 0 ? '#e8ad2e' : shades(v.color, this.style.palette).base, `${v.name} ${v.vertical ? (d > 0 ? 'down' : 'up') : d > 0 ? 'right' : 'left'} ${Math.abs(d)}`]; };
    return `<div class="player">${list ? '' : `<input class="scrub" id="${this.key}-scrub" type="range" min="0" max="${solution.length}" value="${this.step}" aria-label="Position in the solution">`}
      <div class="transport"><button data-do="back" aria-label="Previous move">◀</button><button class="primary" data-do="toggle">Play</button><button data-do="forward" aria-label="Next move">▶</button><button data-do="speed" aria-label="Playback speed">${this.speed}×</button><button data-do="close">Close</button><span class="count" data-step></span></div>
      ${list ? `<ol class="moves">${solution.map((m, i) => { const [color, text] = words(m); return `<li><button data-step-to="${i + 1}"><i style="background:${color}"></i>${text}</button></li>`; }).join('')}</ol>` : ''}</div>`;
  }

  matches(row, except) { return FILTERS.every(([id, column]) => id === except || (row[column] >= this.range[id][0] && row[column] <= this.range[id][1])); }

  renderFilters() {
    const box = $('.filters', this.root);
    box.innerHTML = FILTERS.map(([id, , label, min, max]) => {
      const [low, high] = this.range[id];
      return `<fieldset class="range" data-filter="${id}"><legend>${label}<span data-label></span></legend><div class="bars" aria-hidden="true">${'<i></i>'.repeat(max - min + 1)}</div><div class="dual"><input type="range" id="${this.key}-${id}-min" aria-label="Fewest: ${label}" min="${min}" max="${max}" value="${low}" data-end="0"><input type="range" id="${this.key}-${id}-max" aria-label="Most: ${label}" min="${min}" max="${max}" value="${high}" data-end="1"></div></fieldset>`;
    }).join('') + '<div class="presets"><button type="button" data-do="default">Default</button><button type="button" data-do="clear">Clear filters</button></div>';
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
      {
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
    }
    const total = counts.reduce((sum, row) => sum + (this.matches(row) ? row[4] : 0), 0);
    $('[data-count]', this.root).textContent = total.toLocaleString('en-GB');
    $('[data-do=random]', this.root).disabled = !this.shown().length;
  }

  shown() { return levels.flatMap((l, i) => (this.matches([l.cones, l.moves, l.trucks, l.cars]) ? [i] : [])); }

  // --- Drawing ---
  draw() {
    const canvas = $('.play canvas', this.root);
    if (canvas) this.stage.draw(canvas, { at: this.at, active: this.active });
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
    $('#announce').textContent = `${v.name} ${v.kind} moved ${v.vertical ? (to > from ? 'down' : 'up') : to > from ? 'right' : 'left'} ${Math.abs(to - from)}.${this.at.A === N - 2 ? ' Solved.' : ''}`;
    this.draw();
  }

  bind() {
    const canvas = $('.play canvas', this.root);
    this.root.onclick = event => {
      const button = event.target.closest('button'); if (!button) return;
      if (button.dataset.stepTo) { this.stop(); this.seek(+button.dataset.stepTo); }
      else this.act(button.dataset.do, button);
    };
    this.root.oninput = event => {
      const input = event.target;
      if (input.classList.contains('scrub')) { this.stop(); this.seek(+input.value); }
      else if (input.dataset.end) this.setRange(input.closest('[data-filter]').dataset.filter, +input.dataset.end, +input.value);
    };
    if (!canvas) return;
    let drag = null;
    const along = (v, event) => { const p = this.stage.point(canvas, event); return v.vertical ? p.z : p.x; };
    canvas.onpointerdown = event => {
      if (event.button || this.solution) return;
      const v = this.stage.pick(canvas, event);
      if (!v) return;
      canvas.setPointerCapture(event.pointerId); canvas.classList.add('dragging');
      drag = { v, from: this.at[v.id], grab: along(v, event) - this.at[v.id], reach: this.reach(v) }; this.active = v.id; this.draw();
    };
    canvas.onpointermove = event => {
      if (!drag) return;
      this.at[drag.v.id] = Math.max(drag.reach[0], Math.min(drag.reach[1], along(drag.v, event) - drag.grab)); this.draw();
    };
    canvas.onlostpointercapture = () => { if (!drag) return; const { v, from } = drag; drag = null; canvas.classList.remove('dragging'); this.active = null; this.commit(v, from, Math.round(this.at[v.id])); };
    canvas.onkeydown = event => {
      if (this.solution) return;
      const all = this.level.vehicles, i = all.findIndex(v => v.id === this.active);
      if (event.key === ' ') { event.preventDefault(); const v = all[(i + 1) % all.length]; this.active = v.id; $('#announce').textContent = `${v.name} ${v.kind} chosen.`; return this.draw(); }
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
    if (name === 'random') { const options = this.shown().filter(i => i !== this.index); if (options.length) this.load(options[Math.floor(Math.random() * options.length)]); }
    if (name === 'default') { this.range = structuredClone(DEFAULTS); this.updateFilters(); }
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
const hero = new Game($('#hero'), { style: picks });
$('#picker').innerHTML = Object.entries(GROUPS).map(([group, [label, ids]]) => `<fieldset><legend>${label}</legend><div class="segments">${ids.map(id => `<label title="${TEXT[id][0]}"><input type="radio" name="${group}" id="pick-${id}" value="${id}" ${picks[group] === id ? 'checked' : ''} aria-label="${id}, ${TEXT[id][0]}"><span>${id}</span></label>`).join('')}</div></fieldset>`).join('') + '<button type="submit" class="primary">Copy my choices</button>';
$('#picker').onchange = event => { picks[event.target.name] = event.target.value; hero.stop(); hero.render(); drawOptions(); };
$('#picker').onsubmit = async event => {
  event.preventDefault();
  const text = Object.values(picks).join(', '), button = $('button', event.target);
  try { await navigator.clipboard.writeText(text); button.textContent = `Copied: ${text}`; } catch { button.textContent = text; }
};

const option = (id, body) => `<article class="option">${heading(id)}${body}</article>`;
const still3d = (id, label) => `<canvas data-still="${id}" role="img" aria-label="${label}"></canvas>`;
$('#model-options').innerHTML = GROUPS.model[1].map(id => option(id, still3d(id, `The cabrio, a cone, 3 cars, and 3 trucks in style ${id}`))).join('');
$('#camera-options').innerHTML = GROUPS.camera[1].map(id => option(id, still3d(id, `A full board with camera ${id}`))).join('');
$('#mark-options').innerHTML = GROUPS.marks[1].map(id => option(id, still3d(id, `An empty road with markings ${id}`))).join('');
$('#palette-options').innerHTML = GROUPS.palette[1].map(id => option(id, `<ol class="sequence">${SEQUENCE.map(([name], i) => { const s = shades(i, id); return `<li><span class="trio"><i style="background:${s.light}"></i><i style="background:${s.base}"></i><i style="background:${s.dark}"></i></span>${i + 1} ${name}</li>`; }).join('')}</ol>`)).join('');

// 1 of everything, side by side, for judging the models up close.
const LINEUP = [['cabrio', 0, -1, 1.15, 0.6], ['cone', 0, 0, 2.75, 0.6], ['car', 0, 0, 4.3, 0.6], ['car', 1, 1, 1.15, 1.75], ['car', 2, 2, 4.3, 1.75], ['truck', 0, 4, 1.6, 2.95], ['truck', 1, 5, 4.7, 2.95], ['truck', 2, 6, 3.15, 4.1]].map(([kind, variant, color, x, z]) => ({ kind, variant, color, x, z }));
const stills = [...document.querySelectorAll('[data-still]')].map(canvas => {
  const id = canvas.dataset.still, group = Object.keys(GROUPS).find(g => GROUPS[g][1].includes(id));
  return { canvas, id, group, stage: group === 'model' ? new Stage(LINEUP, { x0: -0.1, x1: 6.4, z0: 0, z1: 4.75 }) : new Stage() };
});
function drawOptions() {
  for (const { canvas, id, group, stage } of stills) {
    stage.set(group === 'marks' ? { vehicles: [], cones: [] } : parse(levels[0].board), { ...picks, ...(group === 'model' ? { camera: 'G1' } : {}), [group]: id });
    stage.framed = null; stage.draw(canvas);
  }
}
drawOptions();
new ResizeObserver(() => stills.forEach(({ canvas, stage }) => stage.draw(canvas))).observe($('#model-options'));

$('#playback-options').innerHTML = GROUPS.playback[1].map(id => option(id, `<div class="frame" data-playback="${id}"></div>`)).join('');
document.querySelectorAll('[data-playback]').forEach(root => { const game = new Game(root, { style: { ...picks, playback: root.dataset.playback }, parts: ['play'], playing: true }); game.seek(4); });
document.documentElement.dataset.ready = 'true';
