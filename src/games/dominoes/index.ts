import { h, clear } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { delay } from '../../core/twoPlayer';
import { newRound, ends, fits, playable, play, draw, pass, roundResult, aiChoose, handPips, type DState, type Tile, type Side } from './logic';
import './dominoes.css';

interface Saved {
  s: DState;
  level: string;
}

const PIP_POS: Record<number, [number, number][]> = {
  0: [],
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]],
};

/** SVG for a tile. Horizontal tiles are 2:1, vertical 1:2 (for doubles in the line). */
function tileSvg(t: Tile, vertical: boolean): string {
  const half = (v: number, ox: number, oy: number) =>
    PIP_POS[v]
      .map(([r, c]) => {
        // For horizontal halves, rotate pip layout so 2/3/6 run along the tile.
        const [x, y] = vertical ? [c, r] : [r, c];
        return `<circle cx="${ox + 12 + x * 13}" cy="${oy + 12 + y * 13}" r="4.2"/>`;
      })
      .join('');
  if (vertical)
    return `<svg viewBox="0 0 50 100"><rect x="1" y="1" width="48" height="98" rx="8"/><line x1="8" y1="50" x2="42" y2="50"/><g>${half(t[0], 0, 0)}${half(t[1], 0, 50)}</g></svg>`;
  return `<svg viewBox="0 0 100 50"><rect x="1" y="1" width="98" height="48" rx="8"/><line x1="50" y1="8" x2="50" y2="42"/><g>${half(t[0], 0, 0)}${half(t[1], 50, 0)}</g></svg>`;
}

export function create(ctx: GameContext): Game {
  let s: DState | null = null;
  let level = 'medium';
  let gen = 0;
  let busy = false;
  let lineEl: HTMLElement;
  let handEl: HTMLElement;
  let oppEl: HTMLElement;
  let actEl: HTMLElement;
  let boneEl: HTMLElement;
  const NAMES = ['You', '🤖 Ada', '🤖 Bo', '🤖 Cy'];

  const save = () => s && ctx.save({ s, level } satisfies Saved);

  function render() {
    if (!s) return;
    clear(oppEl);
    for (let p = 1; p < s.hands.length; p++) {
      oppEl.appendChild(
        h(
          'div',
          { class: `dopp${s.turn === p ? ' on' : ''}` },
          h('b', null, NAMES[p]),
          h('span', { class: 'dbacks' }, '▮'.repeat(s.hands[p].length)),
          h('small', null, `${s.scores[p]} pts`),
        ),
      );
    }
    clear(lineEl);
    const e = ends(s);
    if (!s.line.length) lineEl.appendChild(h('div', { class: 'dempty muted' }, s.turn === 0 ? 'Play any tile to start' : 'Waiting for the first tile…'));
    s.line.forEach((pl, i) => {
      const dbl = pl.t[0] === pl.t[1];
      const el = h('div', { class: `dtile line${dbl ? ' v' : ''}${pl.by === 0 ? ' mine' : ''}`, html: tileSvg(pl.t, dbl) });
      if (i === 0) el.classList.add('endL');
      if (i === s!.line.length - 1) el.classList.add('endR');
      lineEl.appendChild(el);
    });
    clear(handEl);
    const myTurn = s.turn === 0 && !busy && !roundResult(s);
    const can = myTurn ? playable(s, 0) : [];
    s.hands[0].forEach((t) => {
      const ok = can.some((x) => x === t);
      handEl.appendChild(
        h('button', { class: `dtile hand${ok ? ' ok' : ''}`, 'aria-label': `Tile ${t[0]}-${t[1]}`, disabled: !myTurn, html: tileSvg(t, true), onclick: () => void onTile(t) }),
      );
    });
    clear(actEl);
    if (myTurn && !can.length) {
      if (s.bone.length) actEl.appendChild(h('button', { class: 'btn primary', onclick: () => onDraw() }, `Draw (${s.bone.length} left)`));
      else actEl.appendChild(h('button', { class: 'btn primary', onclick: () => onPass() }, 'Pass'));
    }
    boneEl.textContent = `🦴 ${s.bone.length} · You ${s.scores[0]} pts${s.target ? ` / ${s.target}` : ''}`;
    if (!roundResult(s)) {
      ctx.ui.setStatus(s.turn === 0 ? (can.length ? `Your turn · ends ${e ? `${e[0]} | ${e[1]}` : 'open'}` : s.bone.length ? 'No match — draw a tile' : 'No match — pass') : `${NAMES[s.turn]} is playing…`);
    }
    // Keep the newest tiles in view.
    lineEl.scrollTop = lineEl.scrollHeight;
  }

  async function onTile(t: Tile) {
    if (!s || s.turn !== 0 || busy) return;
    const sides = fits(s, t);
    if (!sides.length) {
      ctx.sound('error');
      ctx.ui.toast('That tile doesn’t match an end', 900);
      return;
    }
    let side: Side = sides[0];
    const e = ends(s);
    if (sides.length === 2 && e && e[0] !== e[1]) {
      const myGen = gen;
      const v = await ctx.ui.overlay({
        title: `Play ${t[0]}–${t[1]} where?`,
        buttons: [
          { label: `◀ Left end (${e[0]})`, value: 'L', kind: 'primary' },
          { label: `Right end (${e[1]}) ▶`, value: 'R', kind: 'primary' },
          { label: 'Cancel', value: 'x', kind: 'ghost' },
        ],
        dismissable: true,
      });
      if (myGen !== gen || (v !== 'L' && v !== 'R')) return;
      side = v;
    }
    play(s, t, side);
    ctx.sound('place');
    ctx.vibrate(10);
    afterMove();
  }

  function onDraw() {
    if (!s || s.turn !== 0) return;
    const t = draw(s);
    if (t) ctx.sound('tap');
    save();
    render();
  }

  function onPass() {
    if (!s || s.turn !== 0) return;
    pass(s);
    ctx.ui.toast('You pass');
    afterMove();
  }

  function afterMove() {
    if (!s) return;
    save();
    render();
    if (checkRound()) return;
    void aiLoop();
  }

  function checkRound(): boolean {
    if (!s) return false;
    const r = roundResult(s);
    if (!r) return false;
    s.scores[r.winner] += r.points;
    const matchOver = !s.target || s.scores[r.winner] >= s.target;
    render();
    const head = r.winner === 0 ? 'You win the round! 🎉' : `${NAMES[r.winner]} wins the round`;
    const how = r.blocked ? 'Blocked game — lightest hand wins.' : 'Domino!';
    const table = s.scores.map((v, i) => `${NAMES[i]}: <b>${v}</b>`).join(' · ');
    if (matchOver) {
      const outcome = r.winner === 0 ? 'win' : 'loss';
      ctx.reportEnd({ outcome });
      ctx.sound(outcome === 'win' ? 'win' : 'lose');
      ctx.ui.setStatus(outcome === 'win' ? 'You win! 🎉' : `${NAMES[r.winner]} wins`);
      setTimeout(() => void ctx.ui.gameOver(r.winner === 0 ? 'You win the match! 🎉' : `${NAMES[r.winner]} wins`, `${how} +${r.points} points.<br>${table}`), 700);
    } else {
      ctx.sound(r.winner === 0 ? 'win' : 'lose');
      const myGen = gen;
      setTimeout(async () => {
        await ctx.ui.overlay({ title: head, body: `${how} +${r.points} points.<br>${table}<br>Hands left: ${s!.hands.map((hh, i) => `${NAMES[i]} ${handPips(hh)}`).join(', ')}`, buttons: [{ label: 'Next round ▶', value: 'n' }] });
        if (myGen !== gen || !s) return;
        s = newRound(s.hands.length, s.scores, s.target, s.round + 1);
        save();
        render();
        void aiLoop();
      }, 700);
      save();
    }
    return true;
  }

  async function aiLoop() {
    const myGen = gen;
    while (s && s.turn !== 0 && !roundResult(s)) {
      busy = true;
      render();
      await delay(650);
      if (myGen !== gen || !s) return;
      let choice = aiChoose(s, level);
      let drew = 0;
      while (!choice && s.bone.length) {
        draw(s);
        drew++;
        choice = aiChoose(s, level);
      }
      if (drew) ctx.ui.toast(`${NAMES[s.turn]} drew ${drew}`, 900);
      if (choice) {
        play(s, choice.t, choice.side);
        ctx.sound('place');
      } else {
        ctx.ui.toast(`${NAMES[s.turn]} passes`, 900);
        pass(s);
      }
      busy = false;
      save();
      render();
      if (checkRound()) return;
    }
    busy = false;
    render();
  }

  async function newGame() {
    gen++;
    const myGen = gen;
    busy = false;
    const o = await ctx.ui.setup([
      { key: 'opps', label: 'Opponents', default: '1', options: [{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }] },
      { key: 'level', label: 'Difficulty', default: 'medium', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
      { key: 'target', label: 'Play to', default: '100', options: [{ value: '0', label: '1 round' }, { value: '50', label: '50 pts' }, { value: '100', label: '100 pts' }] },
    ]);
    if (myGen !== gen) return;
    level = o.level;
    const n = Number(o.opps) + 1;
    s = newRound(n, Array(n).fill(0), Number(o.target), 1);
    save();
    render();
    void aiLoop();
  }

  return {
    mount(container) {
      oppEl = h('div', { class: 'dopps' });
      lineEl = h('div', { class: 'dline' });
      handEl = h('div', { class: 'dhand' });
      actEl = h('div', { class: 'dact' });
      boneEl = h('div', { class: 'muted small dbone' });
      container.append(oppEl, lineEl, boneEl, actEl, handEl);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        s = saved.s;
        level = saved.level;
        render();
        if (!checkRound()) void aiLoop();
      } else void newGame();
    },
    unmount() {
      gen++;
    },
    restart() {
      void newGame();
    },
  };
}
