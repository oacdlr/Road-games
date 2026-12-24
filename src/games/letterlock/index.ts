import { h, clear, sleep } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { score, isWord, keyStates, hardModeError, dailyAnswer, dayNumber, randomAnswer, shareGrid, type Mark } from './logic';
import './letterlock.css';

interface Saved {
  answer: string;
  guesses: string[];
  current: string;
  daily: number | null;
  hard: boolean;
}

interface DailyRecord {
  day: number;
  guesses: string[];
  won: boolean;
}

const ROWS = ['qwertyuiop', 'asdfghjkl', '⏎zxcvbnm⌫'];

export function create(ctx: GameContext): Game {
  let answer = randomAnswer();
  let guesses: string[] = [];
  let current = '';
  let daily: number | null = null;
  let hard = false;
  let over = false;
  let busy = false;
  let gen = 0;
  let root: HTMLElement;
  let gridEl: HTMLElement;
  let kbEl: HTMLElement;
  let tiles: HTMLElement[][] = [];
  let keyEls: Record<string, HTMLElement> = {};

  const save = () => !over && ctx.save({ answer, guesses, current, daily, hard } satisfies Saved);
  const modeLabel = () => (daily != null ? `Daily #${daily + 1}` : 'Endless') + (hard ? ' · hard' : '');

  function buildGrid() {
    clear(gridEl);
    tiles = [];
    for (let r = 0; r < 6; r++) {
      const row = h('div', { class: 'llrow' });
      const ts: HTMLElement[] = [];
      for (let c = 0; c < 5; c++) {
        const t = h('div', { class: 'lltile' });
        ts.push(t);
        row.appendChild(t);
      }
      tiles.push(ts);
      gridEl.appendChild(row);
    }
  }

  function buildKeyboard() {
    clear(kbEl);
    keyEls = {};
    for (const row of ROWS) {
      const rowEl = h('div', { class: 'llkrow' });
      for (const k of row) {
        const wide = k === '⏎' || k === '⌫';
        const el = h('button', { class: `llkey${wide ? ' wide' : ''}`, 'aria-label': k === '⏎' ? 'Enter' : k === '⌫' ? 'Delete' : k }, k === '⏎' ? 'ENTER' : k === '⌫' ? '⌫' : k.toUpperCase());
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          press(k);
        });
        keyEls[k] = el;
        rowEl.appendChild(el);
      }
      kbEl.appendChild(rowEl);
    }
  }

  function paintRow(r: number, word: string, marks?: Mark[]) {
    for (let c = 0; c < 5; c++) {
      const t = tiles[r][c];
      t.textContent = (word[c] ?? '').toUpperCase();
      t.className = `lltile${word[c] ? ' filled' : ''}${marks ? ` ${marks[c]}` : ''}`;
    }
  }

  function paintKeys() {
    const st = keyStates(guesses, answer);
    for (const [k, el] of Object.entries(keyEls)) {
      el.classList.remove('hit', 'near', 'miss');
      if (st[k]) el.classList.add(st[k]);
    }
  }

  function render() {
    for (let r = 0; r < 6; r++) {
      if (r < guesses.length) paintRow(r, guesses[r], score(guesses[r], answer));
      else if (r === guesses.length && !over) paintRow(r, current);
      else paintRow(r, '');
    }
    paintKeys();
    ctx.ui.setStatus(`${modeLabel()} · ${Math.min(guesses.length + (over ? 0 : 1), 6)}/6`);
  }

  function shakeRow(msg: string) {
    ctx.ui.toast(msg, 1100);
    ctx.sound('error');
    ctx.vibrate(40);
    const row = gridEl.children[guesses.length] as HTMLElement;
    row.classList.remove('shake');
    void row.offsetWidth;
    row.classList.add('shake');
  }

  function press(k: string) {
    if (over || busy) return;
    if (k === '⌫') {
      current = current.slice(0, -1);
      render();
      return;
    }
    if (k === '⏎') return void submit();
    if (current.length < 5 && /^[a-z]$/.test(k)) {
      current += k;
      ctx.sound('tap');
      render();
      const t = tiles[guesses.length][current.length - 1];
      t.classList.add('pop');
    }
  }

  async function submit() {
    if (current.length < 5) return shakeRow('Not enough letters');
    if (!isWord(current)) return shakeRow('Not in word list');
    if (hard) {
      const err = hardModeError(current, guesses, answer);
      if (err) return shakeRow(err);
    }
    const myGen = gen;
    const r = guesses.length;
    const word = current;
    const marks = score(word, answer);
    busy = true;
    guesses.push(word);
    current = '';
    save();
    for (let c = 0; c < 5; c++) {
      const t = tiles[r][c];
      t.classList.add('flip');
      await sleep(160);
      if (myGen !== gen) return;
      t.classList.add(marks[c]);
      ctx.sound(marks[c] === 'hit' ? 'ding' : marks[c] === 'near' ? 'tap' : 'move');
      await sleep(90);
    }
    if (myGen !== gen) return;
    busy = false;
    paintKeys();
    const won = word === answer;
    if (won || guesses.length === 6) return void finish(won);
    render();
  }

  async function finish(won: boolean) {
    over = true;
    render();
    const n = guesses.length;
    if (won) {
      const row = gridEl.children[n - 1] as HTMLElement;
      row.classList.add('dance');
      ctx.sound('win');
      ctx.vibrate([20, 40, 20]);
    } else ctx.sound('lose');
    if (daily != null) ctx.prefs.set('daily', { day: daily, guesses, won } satisfies DailyRecord);
    const streak = updateStreak(won);
    ctx.reportEnd({ outcome: won ? 'win' : 'loss', score: won ? 7 - n : 0 });
    const praise = ['Genius!', 'Magnificent!', 'Impressive!', 'Splendid!', 'Great!', 'Phew!'][n - 1];
    ctx.ui.setStatus(won ? `${praise} ${n}/6` : `The word was ${answer.toUpperCase()}`);
    await sleep(won ? 1300 : 700);
    showResult(won, streak);
  }

  function updateStreak(won: boolean): { cur: number; best: number } {
    const st = ctx.prefs.get<{ cur: number; best: number; dist: number[] }>('streak', { cur: 0, best: 0, dist: [0, 0, 0, 0, 0, 0] });
    st.cur = won ? st.cur + 1 : 0;
    st.best = Math.max(st.best, st.cur);
    if (won) st.dist[guesses.length - 1]++;
    ctx.prefs.set('streak', st);
    return st;
  }

  async function showResult(won: boolean, streak: { cur: number; best: number }) {
    const myGen = gen;
    const grid = shareGrid(guesses, answer);
    const body = h(
      'div',
      { class: 'llresult' },
      h('p', null, won ? `Solved in <b>${guesses.length}/6</b>` : `The word was <b>${answer.toUpperCase()}</b>`),
      h('pre', null, grid),
      h('p', { class: 'muted' }, `Streak ${streak.cur} · best ${streak.best}`),
    );
    const v = await ctx.ui.overlay({
      title: won ? 'You got it! 🔓' : 'Locked out 🔒',
      body,
      buttons: [
        { label: '📋 Copy result', value: 'share', kind: 'ghost' },
        { label: 'Endless ▶', value: 'endless', kind: 'primary' },
        { label: 'Hub', value: 'hub', kind: 'ghost' },
      ],
    });
    if (myGen !== gen) return;
    if (v === 'share') {
      const text = `Letter Lock ${daily != null ? `#${daily + 1}` : '∞'} ${won ? guesses.length : 'X'}/6${hard ? '*' : ''}\n${grid}`;
      try {
        await navigator.clipboard.writeText(text);
        ctx.ui.toast('Copied!', 900);
      } catch {
        ctx.ui.toast('Couldn’t copy', 900);
      }
      return void showResult(won, streak);
    }
    if (v === 'hub') return ctx.exit();
    start(randomAnswer(), null);
  }

  function start(ans: string, day: number | null, prior: string[] = []) {
    answer = ans;
    daily = day;
    guesses = [...prior];
    current = '';
    over = false;
    busy = false;
    render();
    save();
  }

  async function newGameFlow() {
    gen++;
    const myGen = gen;
    const today = dayNumber();
    const rec = ctx.prefs.get<DailyRecord | null>('daily', null);
    const doneToday = rec?.day === today;
    const o = await ctx.ui.setup(
      [
        { key: 'mode', label: 'Mode', default: 'daily', options: [{ value: 'daily', label: doneToday ? '📅 Daily ✓' : '📅 Daily' }, { value: 'endless', label: '∞ Endless' }] },
        { key: 'hard', label: 'Hard mode', default: 'off', options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }] },
      ],
      'Letter Lock',
    );
    if (myGen !== gen) return;
    hard = o.hard === 'on';
    if (o.mode === 'daily' && doneToday && rec) {
      start(dailyAnswer(today), today, rec.guesses);
      over = true;
      render();
      ctx.clearSave();
      ctx.ui.toast('You already played today’s word', 1500);
      await sleep(600);
      if (myGen !== gen) return;
      const st = ctx.prefs.get<{ cur: number; best: number }>('streak', { cur: 0, best: 0 });
      return void showResult(rec.won, st);
    }
    if (o.mode === 'daily') start(dailyAnswer(today), today);
    else start(randomAnswer(), null);
  }

  function onKey(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('.overlay')) return;
    if (e.key === 'Enter') press('⏎');
    else if (e.key === 'Backspace') press('⌫');
    else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
    else return;
    e.preventDefault();
  }

  return {
    mount(container) {
      gridEl = h('div', { class: 'llgrid' });
      kbEl = h('div', { class: 'llkb' });
      root = h('div', { class: 'llroot' }, h('div', { class: 'llgridwrap' }, gridEl), kbEl);
      container.appendChild(root);
      buildGrid();
      buildKeyboard();
      window.addEventListener('keydown', onKey);
      const saved = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (saved) {
        ({ answer, guesses, current, daily, hard } = saved);
        render();
      } else void newGameFlow();
    },
    unmount() {
      gen++;
      save();
      window.removeEventListener('keydown', onKey);
    },
    restart() {
      void newGameFlow();
    },
  };
}
