import { h, clear, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { cardEl, type PCard } from '../../core/cards';
import { newRound, doPass, legalPlays, playCard, scoreRound, passDir, gameOver, aiPass, aiPlay, points, type HState, type Level, type Play } from './logic';
import './hearts.css';

interface Saved {
  s: HState;
  level: Level;
  target: number;
  lastTrick: Play[];
}

const NAMES = ['You', 'West 🦊', 'North 🦉', 'East 🐢'];
const DIR_LABEL = ['⬅ left', '➡ right', '⬆ across', ''];

export function create(ctx: GameContext): Game {
  let s: HState = newRound(Math.random);
  let level: Level = 'medium';
  let target = 100;
  let selected = new Set<number>();
  let shown: Play[] = []; // cards currently on the table
  let lastTrick: Play[] = [];
  let busy = false;
  let gen = 0;
  let root: HTMLElement;
  let seats: HTMLElement[] = [];
  let tableEl: HTMLElement;
  let handEl: HTMLElement;
  let barEl: HTMLElement;

  const save = () => ctx.save({ s, level, target, lastTrick } satisfies Saved);

  function render() {
    for (let p = 1; p < 4; p++) {
      const el = seats[p];
      clear(el);
      el.className = `hseat hs${p}${s.phase === 'play' && s.turn === p ? ' on' : ''}`;
      el.append(h('b', null, NAMES[p]), h('small', null, `🂠 ${s.hands[p].length} · ${s.taken[p] ? `♥ ${s.taken[p]} · ` : ''}${s.totals[p]}`));
    }
    clear(tableEl);
    for (const t of shown) {
      const el = cardEl(t.c, true, `htc hp${t.p}`);
      tableEl.appendChild(el);
    }
    clear(handEl);
    const legal = s.phase === 'play' && s.turn === 0 && !busy ? new Set(legalPlays(s, 0).map((c) => c.id)) : null;
    handEl.style.setProperty('--n', String(s.hands[0].length));
    for (const c of s.hands[0]) {
      const cls = s.phase === 'pass' ? (selected.has(c.id) ? 'hsel' : '') : legal ? (legal.has(c.id) ? 'hok' : 'dim') : '';
      const el = cardEl(c, true, cls);
      el.addEventListener('click', () => onCard(c, el));
      handEl.appendChild(el);
    }
    clear(barEl);
    if (s.phase === 'pass') {
      const btn = h('button', { class: 'btn primary small', disabled: selected.size !== 3 || busy, onclick: onPass }, `Pass 3 ${DIR_LABEL[passDir(s.round)]}`);
      barEl.append(btn);
    } else barEl.append(h('small', { class: 'muted' }, `You: ${s.totals[0]}${s.taken[0] ? ` (+${s.taken[0]})` : ''} · to ${target}`));
    if (lastTrick.length && s.phase === 'play') barEl.append(h('button', { class: 'btn small ghost', onclick: showLast }, 'Last trick'));
    ctx.ui.setStatus(
      s.phase === 'pass'
        ? `Round ${s.round}: pick 3 cards to pass ${DIR_LABEL[passDir(s.round)].split(' ')[1]}`
        : s.turn === 0 && !busy
          ? s.trick.length
            ? 'Your turn — follow suit if you can'
            : 'Your lead'
          : `${NAMES[s.turn]} is playing…`,
    );
    root.classList.toggle('myturn', !!legal);
  }

  function showLast() {
    const body = h('div', { class: 'hlast' }, ...lastTrick.map((t) => h('div', null, cardEl(t.c, true), h('small', null, NAMES[t.p]))));
    void ctx.ui.overlay({ title: 'Last trick', body, buttons: [{ label: 'OK', value: 'ok' }], dismissable: true });
  }

  function shake(el: HTMLElement) {
    ctx.sound('error');
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  function onCard(c: PCard, el: HTMLElement) {
    if (busy) return;
    if (s.phase === 'pass') {
      if (selected.has(c.id)) selected.delete(c.id);
      else if (selected.size < 3) selected.add(c.id);
      else return shake(el);
      ctx.sound('tap');
      render();
      return;
    }
    if (s.phase !== 'play' || s.turn !== 0) return;
    if (!legalPlays(s, 0).some((x) => x.id === c.id)) {
      if (s.trick.length) ctx.ui.toast('You must follow suit', 900);
      else if (s.tricks === 0) ctx.ui.toast('The 2♣ leads the first trick', 900);
      else ctx.ui.toast('Hearts aren’t broken yet', 900);
      return shake(el);
    }
    void playAndContinue(0, c);
  }

  function onPass() {
    if (selected.size !== 3 || busy) return;
    const mine = s.hands[0].filter((c) => selected.has(c.id));
    const picks = [mine, ...[1, 2, 3].map((p) => aiPass(s.hands[p], level))];
    doPass(s, picks);
    const got = s.hands[0].filter((c) => picks[(4 + 0 - [1, 3, 2][passDir(s.round)]) % 4]?.some((x) => x.id === c.id));
    selected = new Set();
    ctx.sound('whoosh');
    if (got.length) ctx.ui.toast(`You received ${got.map((c) => `${['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][c.r - 1]}${'♠♥♦♣'[c.s]}`).join(' ')}`, 2200);
    save();
    render();
    void loop();
  }

  async function playAndContinue(p: number, c: PCard) {
    await playOne(p, c);
    void loop();
  }

  async function playOne(p: number, c: PCard) {
    const myGen = gen;
    const before = s.trick.length;
    const winner = playCard(s, p, c);
    shown = before === 0 ? [{ p, c }] : [...shown, { p, c }];
    ctx.sound(c.s === 0 && c.r === 12 ? 'sink' : 'place');
    render();
    if (winner != null) {
      busy = true;
      lastTrick = shown;
      const pts = shown.reduce((n, t) => n + points(t.c), 0);
      await sleep(950);
      if (myGen !== gen) return;
      if (pts) {
        ctx.ui.toast(`${NAMES[winner]} took ${pts} point${pts > 1 ? 's' : ''}${winner === 0 ? ' 😬' : ''}`, 1100);
        if (winner === 0) ctx.vibrate(30);
      }
      tableEl.classList.add(`hsweep${winner}`);
      await sleep(300);
      tableEl.classList.remove(`hsweep${winner}`);
      shown = [];
      busy = false;
    }
    save();
    render();
  }

  async function loop() {
    const myGen = gen;
    busy = true;
    while (s.phase === 'play' && s.turn !== 0) {
      await sleep(550);
      if (myGen !== gen) return;
      await playOne(s.turn, aiPlay(s, s.turn, level));
      if (myGen !== gen) return;
      busy = true;
    }
    busy = false;
    render();
    if (s.phase === 'done') await endRound();
  }

  async function endRound() {
    const myGen = gen;
    const { scores, moon } = scoreRound(s);
    save();
    const table = [0, 1, 2, 3].map((p) => `${NAMES[p]}: +${scores[p]} → <b>${s.totals[p]}</b>`).join('<br>');
    if (gameOver(s.totals, target)) {
      const best = Math.min(...s.totals);
      const won = s.totals[0] === best;
      ctx.clearSave();
      ctx.reportEnd({ outcome: won ? 'win' : 'loss', score: -s.totals[0] });
      ctx.sound(won ? 'win' : 'lose');
      void ctx.ui.gameOver(won ? 'You win! Lowest score 🎉' : `${NAMES[s.totals.indexOf(best)]} wins`, table);
      return;
    }
    await ctx.ui.overlay({ title: moon >= 0 ? `🌙 ${NAMES[moon]} shot the moon!` : `Round ${s.round} done`, body: table, buttons: [{ label: 'Next round ▶', value: 'next' }] });
    if (myGen !== gen) return;
    s = newRound(Math.random, s.totals, s.round + 1);
    lastTrick = [];
    shown = [];
    save();
    render();
    if (s.phase === 'play') void loop();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    busy = false;
    const o = await ctx.ui.setup([
      { key: 'level', label: 'Difficulty', default: 'medium', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'target', label: 'Game ends at', default: '100', options: [{ value: '50', label: '50' }, { value: '100', label: '100' }] },
    ]);
    if (myGen !== gen) return;
    level = o.level as Level;
    target = Number(o.target);
    s = newRound(Math.random);
    selected = new Set();
    shown = [];
    lastTrick = [];
    save();
    render();
    if (s.phase === 'play') void loop();
  }

  return {
    mount(container) {
      seats = [h('div'), h('div'), h('div'), h('div')];
      tableEl = h('div', { class: 'htable' });
      handEl = h('div', { class: 'hhand' });
      barEl = h('div', { class: 'hbar' });
      root = h('div', { class: 'hroot felt' }, h('div', { class: 'hnorth' }, seats[2]), h('div', { class: 'hmid' }, seats[1], tableEl, seats[3]), barEl, handEl);
      container.appendChild(root);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ s, level, target, lastTrick } = saved);
        shown = s.trick;
        render();
        if (s.phase === 'done') void endRound();
        else if (s.phase === 'play' && s.turn !== 0) void loop();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
    },
    restart() {
      void newGameFlow();
    },
  };
}
