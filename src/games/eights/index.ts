import { h, clear, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { cardEl, SUIT_SYMBOLS, SUIT_NAMES, isRedSuit, type PCard } from '../../core/cards';
import { newRound, canPlay, play, draw, pass, playable, roundWinner, settle, aiChoice, top, bestSuit, type C8State, type Level } from './logic';
import './eights.css';

interface Saved {
  s: C8State;
  level: Level;
  target: number;
}

const AI_NAMES = ['Pip 🦊', 'Moss 🐢', 'Juno 🦉'];

export function create(ctx: GameContext): Game {
  let s: C8State = newRound(2, Math.random);
  let level: Level = 'medium';
  let target = 100;
  let busy = false;
  let gen = 0;
  let root: HTMLElement;
  let oppEl: HTMLElement;
  let centerEl: HTMLElement;
  let handEl: HTMLElement;
  let actionsEl: HTMLElement;

  const save = () => ctx.save({ s, level, target } satisfies Saved);
  const name = (p: number) => (p === 0 ? 'You' : AI_NAMES[p - 1]);

  function render() {
    clear(oppEl);
    for (let p = 1; p < s.hands.length; p++) {
      const fan = h('div', { class: 'c8fan' });
      const n = s.hands[p].length;
      for (let i = 0; i < Math.min(n, 10); i++) fan.appendChild(cardEl(null, false));
      oppEl.appendChild(h('div', { class: `c8opp${s.turn === p ? ' on' : ''}` }, h('b', null, name(p)), fan, h('small', null, `${n} card${n === 1 ? '' : 's'} · ${s.scores[p]} pts`)));
    }
    clear(centerEl);
    const pileBtn = h('button', { class: 'c8pile', 'aria-label': 'Draw a card', onclick: onDraw }, s.pile.length ? cardEl(null, false) : h('div', { class: 'pslot' }, '↻'), h('small', null, `${s.pile.length}`));
    const t = top(s);
    const disc = h('div', { class: 'c8discard' }, cardEl(t, true, 'pop'));
    const suitTag = h('div', { class: `c8suit${isRedSuit(s.suit) ? ' red' : ''}` }, SUIT_SYMBOLS[s.suit]);
    centerEl.append(pileBtn, disc, suitTag);
    clear(handEl);
    const mine = s.hands[0];
    const myTurn = s.turn === 0 && !busy && roundWinner(s) == null;
    const play0 = myTurn ? new Set(playable(s, 0).map((c) => c.id)) : new Set<number>();
    const sorted = [...mine].sort((a, b) => a.s - b.s || a.r - b.r);
    const n = sorted.length;
    handEl.style.setProperty('--n', String(n));
    sorted.forEach((c) => {
      const ok = play0.has(c.id);
      const el = cardEl(c, true, `${ok ? 'c8ok' : myTurn ? 'dim' : ''}${s.drawn?.id === c.id ? ' c8new' : ''}`);
      el.addEventListener('click', () => onCard(c, el));
      handEl.appendChild(el);
    });
    clear(actionsEl);
    if (myTurn && s.drawn) actionsEl.appendChild(h('button', { class: 'btn small', onclick: onPass }, 'Pass ➜'));
    else if (myTurn && !s.pile.length && s.discard.length <= 1) actionsEl.appendChild(h('button', { class: 'btn small', onclick: onPass }, 'Pass ➜'));
    actionsEl.appendChild(h('small', { class: 'muted' }, `You: ${s.scores[0]} pts · first to ${target}`));
    ctx.ui.setStatus(roundWinner(s) != null ? 'Round over' : s.turn === 0 ? (s.drawn ? 'Play the drawn card or pass' : play0.size ? 'Your turn — play a card' : 'No match — draw a card') : `${name(s.turn)} is thinking…`);
    root.classList.toggle('myturn', myTurn);
  }

  function shake(el: HTMLElement) {
    ctx.sound('error');
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  async function onCard(c: PCard, el: HTMLElement) {
    if (busy || s.turn !== 0 || roundWinner(s) != null) return;
    if (!canPlay(s, c) || (s.drawn && s.drawn.id !== c.id)) return shake(el);
    let suit = c.s;
    if (c.r === 8) {
      const myGen = gen;
      busy = true;
      const v = await ctx.ui.overlay({
        title: 'Wild eight! Pick a suit',
        buttons: [0, 1, 2, 3].map((k) => ({ label: `${SUIT_SYMBOLS[k]} ${SUIT_NAMES[k]}`, value: String(k), kind: k === bestSuit(s.hands[0], c) ? 'primary' : 'ghost' })),
      });
      busy = false;
      if (myGen !== gen) return;
      suit = Number(v);
    }
    play(s, c, suit);
    ctx.sound(c.r === 8 ? 'ding' : 'place');
    ctx.vibrate(10);
    afterMove();
  }

  function onDraw() {
    if (busy || s.turn !== 0 || s.drawn || roundWinner(s) != null) return;
    if (playable(s, 0).length) {
      ctx.ui.toast('You have a card you can play', 1000);
      ctx.sound('error');
      return;
    }
    const c = draw(s, Math.random);
    ctx.sound('whoosh');
    if (!c) {
      ctx.ui.toast('No cards left to draw', 1000);
      pass(s);
      afterMove();
      return;
    }
    if (!canPlay(s, c)) {
      ctx.ui.toast('No luck — turn passes', 900);
      pass(s);
      afterMove();
      return;
    }
    save();
    render();
  }

  function onPass() {
    if (busy || s.turn !== 0) return;
    pass(s);
    afterMove();
  }

  function afterMove() {
    save();
    render();
    const w = roundWinner(s);
    if (w != null) return void endRound(w);
    if (s.turn !== 0) void aiTurns();
  }

  async function aiTurns() {
    const myGen = gen;
    busy = true;
    render();
    while (s.turn !== 0 && roundWinner(s) == null) {
      await sleep(750);
      if (myGen !== gen) return;
      let c = aiChoice(s, level);
      if (!c) {
        const d = draw(s, Math.random);
        ctx.sound('whoosh');
        render();
        await sleep(450);
        if (myGen !== gen) return;
        c = d ? aiChoice(s, level) : null;
        if (!c) {
          pass(s);
          render();
          continue;
        }
      }
      play(s, c.card, c.suit);
      ctx.sound(c.card.r === 8 ? 'ding' : 'place');
      if (c.card.r === 8) ctx.ui.toast(`${name((s.turn + s.hands.length - 1) % s.hands.length)} chose ${SUIT_SYMBOLS[c.suit]}`, 1100);
      const left = s.hands.find((hh) => hh.length === 1);
      if (left && s.hands.indexOf(left) !== 0) ctx.ui.toast(`${name(s.hands.indexOf(left))}: last card!`, 900);
      save();
      render();
    }
    busy = false;
    render();
    const w = roundWinner(s);
    if (w != null) void endRound(w);
  }

  async function endRound(w: number) {
    const myGen = gen;
    const pts = settle(s, w);
    render();
    const champ = s.scores.findIndex((x) => x >= target);
    if (champ >= 0) {
      ctx.clearSave();
      ctx.reportEnd({ outcome: champ === 0 ? 'win' : 'loss', score: s.scores[0] });
      ctx.sound(champ === 0 ? 'win' : 'lose');
      const table = s.scores.map((x, p) => `${name(p)}: <b>${x}</b>`).join('<br>');
      setTimeout(() => void ctx.ui.gameOver(champ === 0 ? 'You win the match! 🎉' : `${name(champ)} wins the match`, table), 600);
      return;
    }
    ctx.sound(w === 0 ? 'win' : 'pop');
    save();
    await ctx.ui.overlay({
      title: w === 0 ? `You won the round! +${pts}` : `${name(w)} won the round (+${pts})`,
      body: s.scores.map((x, p) => `${name(p)}: <b>${x}</b>`).join('<br>') + `<br><small>First to ${target} wins</small>`,
      buttons: [{ label: 'Next round ▶', value: 'next' }],
    });
    if (myGen !== gen) return;
    s = newRound(s.hands.length, Math.random, s.scores, s.round + 1);
    save();
    render();
    if (s.turn !== 0) void aiTurns();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    busy = false;
    const o = await ctx.ui.setup([
      { key: 'players', label: 'Opponents', default: '1', options: [{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'target', label: 'Play to', default: '100', options: [{ value: '1', label: '1 round' }, { value: '100', label: '100 pts' }, { value: '200', label: '200 pts' }] },
    ]);
    if (myGen !== gen) return;
    level = o.level as Level;
    target = Number(o.target);
    s = newRound(Number(o.players) + 1, Math.random);
    save();
    render();
    if (s.turn !== 0) void aiTurns();
  }

  return {
    mount(container) {
      oppEl = h('div', { class: 'c8opps' });
      centerEl = h('div', { class: 'c8center' });
      handEl = h('div', { class: 'c8hand' });
      actionsEl = h('div', { class: 'c8actions' });
      root = h('div', { class: 'c8root felt' }, oppEl, centerEl, actionsEl, handEl);
      container.appendChild(root);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ s, level, target } = saved);
        render();
        const w = roundWinner(s);
        if (w != null) void endRound(w);
        else if (s.turn !== 0) void aiTurns();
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
