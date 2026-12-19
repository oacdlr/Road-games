import { h, clear, onPress, sleep, shuffle } from '../../core/dom';
import type { Game, GameContext } from '../../core/types';
import { SPECIES, MOVES, TYPES, STATUS, LADDER, speciesById, effectiveness, ppOf, type Type } from './data';
import { newBattle, resolveTurn, chooseAction, pickReplacement, needsReplacement, replace, active, canSwitchTo, type Battle, type Action, type BattleEvent, type Mon } from './battle';
import './critters.css';

type Mode = 'ladder' | 'quick' | 'pvp';
interface Saved {
  mode: Mode;
  battle: Battle;
  rung: number;
  level: 'easy' | 'medium' | 'hard';
}
interface LadderProgress {
  beaten: number;
  crowns: number;
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const typeChip = (t: Type) => h('span', { class: 'ctype', style: `--tc:${TYPES[t].color}` }, `${TYPES[t].icon} ${TYPES[t].name}`);

export function create(ctx: GameContext): Game {
  let root: HTMLElement;
  let gen = 0;
  let saved: Saved | null = null;
  /** The state currently drawn (lags behind the engine while events play). */
  let view: Battle | null = null;
  /** Whose perspective is drawn at the bottom of the screen. */
  let me: 0 | 1 = 0;
  let pickResolve: ((a: Action) => void) | null = null;
  let mustReplace = false;
  let msgEl: HTMLElement | null = null;
  const ladder = () => ctx.prefs.get<LadderProgress>('ladder', { beaten: 0, crowns: 0 });
  const human = (side: 0 | 1) => !saved || saved.battle.sides[side].ai == null;

  // ------------------------------------------------------------ team picker

  function pickTeam(title: string, myGen: number): Promise<string[] | null> {
    return new Promise((resolve) => {
      const chosen: string[] = ctx.prefs.get<string[]>('lastTeam', []).filter((id) => SPECIES.some((s) => s.id === id));
      clear(root);
      const slots = h('div', { class: 'cslots' });
      const go = h('button', { class: 'btn primary', onclick: () => chosen.length === 3 && done(chosen) }, 'Battle! ⚔️');
      const grid = h('div', { class: 'cgrid' });
      const cards = new Map<string, HTMLElement>();
      const done = (team: string[] | null) => {
        if (myGen !== gen) return;
        if (team) ctx.prefs.set('lastTeam', team);
        resolve(team);
      };
      const refresh = () => {
        clear(slots);
        for (let i = 0; i < 3; i++) {
          const id = chosen[i];
          slots.appendChild(h('span', { class: `cslot${id ? ' on' : ''}` }, id ? speciesById(id).icon : String(i + 1)));
        }
        for (const [id, el] of cards) {
          const n = chosen.indexOf(id);
          el.classList.toggle('sel', n >= 0);
          el.dataset.n = n >= 0 ? String(n + 1) : '';
        }
        go.toggleAttribute('disabled', chosen.length !== 3);
      };
      for (const sp of SPECIES) {
        const el = h(
          'button',
          { class: 'ccard', style: `--tc:${TYPES[sp.type].color}`, 'aria-label': sp.name },
          h('span', { class: 'cemo' }, sp.icon),
          h('b', null, sp.name),
          h('small', null, `${TYPES[sp.type].icon} ${TYPES[sp.type].name}`),
        );
        onPress(el, {
          tap: () => {
            const n = chosen.indexOf(sp.id);
            if (n >= 0) chosen.splice(n, 1);
            else if (chosen.length < 3) chosen.push(sp.id);
            else {
              ctx.sound('error');
              ctx.ui.toast('Your team is full — tap one to remove it', 1200);
              return;
            }
            ctx.sound('tap');
            refresh();
          },
          long: () => void showInfo(sp.id),
        });
        cards.set(sp.id, el);
        grid.appendChild(el);
      }
      root.appendChild(
        h(
          'div',
          { class: 'cpick' },
          h('div', { class: 'cpickhead' }, h('b', null, title), h('small', null, 'Tap 3 critters (first one leads). Long-press for details.')),
          grid,
          h(
            'div',
            { class: 'cpickbar' },
            slots,
            h('button', { class: 'btn ghost small', 'aria-label': 'Random team', onclick: () => { chosen.splice(0, 3, ...shuffle(SPECIES.map((s) => s.id)).slice(0, 3)); ctx.sound('tap'); refresh(); } }, '🎲'),
            go,
          ),
        ),
      );
      refresh();
    });
  }

  async function showInfo(id: string) {
    const sp = speciesById(id);
    const bar = (label: string, v: number) => h('div', { class: 'cstat' }, h('span', null, label), h('i', { style: `--v:${Math.min(100, (v / 110) * 100)}%` }), h('b', null, String(v)));
    const strong = (Object.keys(TYPES) as Type[]).filter((t) => effectiveness(t, sp.type) === 2).map((t) => TYPES[t].icon).join(' ');
    const body = h(
      'div',
      { class: 'cinfo-pop' },
      h('div', { class: 'cinfohead' }, h('span', { class: 'cemo big' }, sp.icon), typeChip(sp.type)),
      bar('HP', sp.hp),
      bar('ATK', sp.atk),
      bar('DEF', sp.def),
      bar('SPD', sp.spd),
      h('div', { class: 'cweak' }, `Weak to: ${strong || '—'}`),
      ...sp.moves.map((m) => {
        const mv = MOVES[m];
        return h('div', { class: 'cmoveinfo', style: `--tc:${TYPES[mv.type].color}` }, h('b', null, `${TYPES[mv.type].icon} ${mv.name}`), h('small', null, `${mv.power ? `Power ${mv.power} · ` : ''}Acc ${mv.acc} · ${mv.desc}`));
      }),
    );
    await ctx.ui.overlay({ title: sp.name, body, buttons: [{ label: 'OK', value: 'ok' }], dismissable: true });
  }

  // ------------------------------------------------------------ battle view

  function monPanel(b: Battle, side: 0 | 1, isMe: boolean) {
    const s = b.sides[side];
    const m = s.team[s.active];
    const sp = speciesById(m.species);
    const pct = Math.max(0, m.hp / m.maxHp);
    const info = h(
      'div',
      { class: 'cinfo' },
      h('div', { class: 'cname' }, h('b', null, sp.name), m.status ? h('span', { class: `cstatus ${m.status}` }, STATUS[m.status].name) : ''),
      h('div', { class: 'chp' }, h('i', { style: `width:${pct * 100}%;background:${pct > 0.5 ? '#06d6a0' : pct > 0.2 ? '#ffd166' : '#ef476f'}` })),
      h('div', { class: 'csub' }, typeChip(sp.type), isMe ? h('small', null, `${m.hp}/${m.maxHp}`) : h('small', null, `${Math.ceil(pct * 100)}%`)),
      h('div', { class: 'cpips' }, h('small', null, s.name), ...s.team.map((t) => h('span', { class: `cpip${t.hp <= 0 ? ' out' : ''}` }))),
    );
    const mon = h('div', { class: `cmon${m.hp <= 0 ? ' fainted' : ''}`, 'data-side': String(side), style: `--tc:${TYPES[sp.type].color}` }, h('span', { class: 'cemo' }, sp.icon));
    return h('div', { class: `cside ${isMe ? 'me' : 'foe'}` }, isMe ? mon : info, isMe ? info : mon);
  }

  function actionsPanel(b: Battle, side: 0 | 1) {
    const s = b.sides[side];
    const m = s.team[s.active];
    const panel = h('div', { class: 'cactions' });
    if (!pickResolve) return panel;
    if (!mustReplace) {
      const sp = speciesById(m.species);
      const out = m.pp.every((p) => p <= 0);
      const moves = h('div', { class: 'cmoves' });
      sp.moves.forEach((id, i) => {
        const mv = MOVES[id];
        const foeType = speciesById(active(b, (1 - side) as 0 | 1).species).type;
        const eff = mv.power ? effectiveness(mv.type, foeType) : 1;
        const hint = mv.power ? (eff > 1 ? ' · 💥' : eff < 1 ? ' · 🛡️' : '') : '';
        const btn = h(
          'button',
          { class: 'cmove', style: `--tc:${TYPES[mv.type].color}`, disabled: !out && m.pp[i] <= 0, onclick: () => choose({ t: 'move', i }) },
          h('b', null, out ? 'Last Stand' : mv.name),
          h('small', null, `${TYPES[mv.type].icon} ${mv.power ? mv.power : '—'}${hint} · PP ${m.pp[i]}/${ppOf(mv)}`),
        );
        onPress(btn, { long: () => ctx.ui.toast(`${mv.name}: ${mv.desc}`, 1800) });
        moves.appendChild(btn);
      });
      panel.appendChild(moves);
    } else panel.appendChild(h('div', { class: 'cprompt' }, `Choose who goes in next`));
    const bench = h('div', { class: 'cbench' });
    s.team.forEach((t, i) => {
      if (i === s.active) return;
      const sp = speciesById(t.species);
      bench.appendChild(
        h(
          'button',
          { class: 'cswap', disabled: !canSwitchTo(s, i), onclick: () => choose({ t: 'switch', to: i }) },
          h('span', null, sp.icon),
          h('span', { class: 'cswapt' }, h('b', null, sp.name), h('small', null, t.hp > 0 ? `${Math.ceil((t.hp / t.maxHp) * 100)}% ${t.status ? STATUS[t.status].icon : ''}` : 'Fainted')),
        ),
      );
    });
    panel.appendChild(bench);
    return panel;
  }

  function choose(a: Action) {
    if (!pickResolve) return;
    const r = pickResolve;
    pickResolve = null;
    ctx.sound('tap');
    r(a);
  }

  function draw(msg?: string) {
    if (!view) return;
    const foe = (1 - me) as 0 | 1;
    clear(root);
    msgEl = h('div', { class: 'cmsg', 'aria-live': 'polite' }, msg ?? msgEl?.textContent ?? '');
    root.appendChild(h('div', { class: 'cbattle' }, h('div', { class: 'carena' }, monPanel(view, foe, false), monPanel(view, me, true)), msgEl, actionsPanel(view, me)));
  }

  function say(text: string) {
    if (msgEl) msgEl.textContent = text;
  }

  function flash(side: 0 | 1, cls: string) {
    const el = root.querySelector<HTMLElement>(`.cmon[data-side="${side}"]`);
    if (!el) return;
    const list = cls.split(' ');
    el.classList.remove(...list);
    void el.offsetWidth;
    el.classList.add(...list);
  }

  const pace = () => (ctx.prefs.get('fast', false) ? 380 : 750);

  async function playEvents(events: BattleEvent[], after: Battle, myGen: number) {
    for (const e of events) {
      if (myGen !== gen || !view) return;
      const s = view.sides[e.k === 'msg' ? 0 : e.side];
      const m: Mon = s.team[s.active];
      switch (e.k) {
        case 'msg':
          say(e.text);
          await sleep(pace());
          break;
        case 'use':
          flash(e.side, 'lunge');
          break;
        case 'hit':
          m.hp = Math.max(0, m.hp - e.dmg);
          draw();
          flash(e.side, e.eff > 1 ? 'hit big' : 'hit');
          ctx.sound(e.eff > 1 ? 'capture' : 'hit');
          if (e.side === me) ctx.vibrate(e.eff > 1 || e.crit ? [30, 30, 30] : 20);
          await sleep(250);
          break;
        case 'heal':
          m.hp = Math.min(m.maxHp, m.hp + e.amt);
          draw();
          ctx.sound('coin');
          break;
        case 'status':
          m.status = e.status;
          draw();
          ctx.sound('pop');
          break;
        case 'faint':
          m.hp = 0;
          draw();
          ctx.sound('sink');
          break;
        case 'switch':
          s.active = e.to;
          draw();
          ctx.sound('whoosh');
          break;
      }
    }
    view = clone(after);
    draw();
  }

  async function humanAction(side: 0 | 1, replacing: boolean, myGen: number): Promise<Action | null> {
    if (!saved) return null;
    if (saved.mode === 'pvp') {
      await ctx.ui.handover(saved.battle.sides[side].name, replacing ? 'Choose your next critter.' : 'Choose your move.');
      if (myGen !== gen) return null;
    }
    me = side;
    mustReplace = replacing;
    view = clone(saved.battle);
    const p = new Promise<Action>((r) => (pickResolve = r));
    draw(replacing ? 'Who will you send in?' : `What will ${speciesById(active(saved.battle, side).species).name} do?`);
    const a = await p;
    mustReplace = false;
    return myGen === gen ? a : null;
  }

  async function battleLoop(myGen: number) {
    if (!saved) return;
    const b = saved.battle;
    ctx.ui.setStatus(statusLine());
    while (b.winner == null) {
      // Replacements owed from the previous turn (e.g. after resuming).
      for (const side of [0, 1] as const) {
        if (!needsReplacement(b, side)) continue;
        let to: number;
        if (human(side)) {
          const a = await humanAction(side, true, myGen);
          if (!a || a.t !== 'switch') return;
          to = a.to;
        } else to = pickReplacement(b, side, b.sides[side].ai);
        const ev = replace(b, side, to);
        view = clone(b);
        if (saved.mode !== 'pvp' || !human(side)) me = humanSide();
        draw();
        for (const e of ev) if (e.k === 'msg') say(e.text);
        await sleep(pace());
        if (myGen !== gen) return;
      }
      ctx.save(saved);
      const acts: Action[] = [];
      for (const side of [0, 1] as const) {
        if (human(side)) {
          const a = await humanAction(side, false, myGen);
          if (!a) return;
          acts[side] = a;
        } else acts[side] = chooseAction(b, side, b.sides[side].ai, Math.random);
      }
      if (myGen !== gen) return;
      const before = clone(b);
      const events = resolveTurn(b, acts[0], acts[1]);
      view = before;
      me = humanSide();
      draw();
      await playEvents(events, b, myGen);
      if (myGen !== gen) return;
    }
    end(myGen);
  }

  /** In pass-and-play, resolve turns from player 1's side; otherwise from the human's side. */
  const humanSide = (): 0 | 1 => (saved && saved.mode !== 'pvp' && saved.battle.sides[0].ai ? 1 : 0);

  function statusLine() {
    if (!saved) return '';
    if (saved.mode === 'ladder') return `Ladder ${saved.rung + 1}/${LADDER.length} · vs ${LADDER[saved.rung].name}`;
    if (saved.mode === 'quick') return `Quick battle · ${saved.level}`;
    return 'Pass & play';
  }

  function end(myGen: number) {
    if (!saved) return;
    const b = saved.battle;
    const mode = saved.mode;
    const rung = saved.rung;
    ctx.clearSave();
    if (mode === 'pvp') {
      const name = b.sides[b.winner!].name;
      ctx.reportEnd({});
      ctx.sound('win');
      void ctx.ui.gameOver(`${name} wins! 🏆`, `${b.turn - 1} turns`);
      return;
    }
    const won = b.winner === 0;
    ctx.reportEnd({ outcome: won ? 'win' : 'loss' });
    ctx.sound(won ? 'win' : 'lose');
    ctx.vibrate(won ? [30, 50, 30] : [80]);
    if (mode === 'quick') {
      void ctx.ui.gameOver(won ? 'You win! 🎉' : 'You lost…', won ? 'Your critters are on fire (some literally).' : 'Try a team that covers more types.');
      return;
    }
    const t = LADDER[rung];
    const prog = ladder();
    if (won) {
      prog.beaten = Math.max(prog.beaten, rung + 1);
      if (rung === LADDER.length - 1) prog.crowns++;
      ctx.prefs.set('ladder', prog);
    }
    const last = rung === LADDER.length - 1;
    const title = won ? (last ? '👑 You are the Champion!' : `You beat ${t.name}! 🎉`) : `${t.name} wins…`;
    const body = won ? (last ? 'The whole ladder bows to you. Go again for another crown?' : `Next up: ${LADDER[rung + 1].icon} <b>${LADDER[rung + 1].name}</b>`) : 'Tweak your team and try again!';
    void ctx.ui
      .overlay({
        title,
        body,
        buttons: [
          ...(won && !last ? [{ label: `▶ Challenge ${LADDER[rung + 1].name.split(' ')[1]}`, value: 'next' }] : []),
          ...(!won ? [{ label: '↻ Retry', value: 'retry' }] : []),
          { label: 'Ladder', value: 'ladder', kind: 'ghost' as const },
        ],
      })
      .then((v) => {
        if (myGen !== gen) return;
        if (v === 'next') void startLadder(rung + 1);
        else if (v === 'retry') void startLadder(rung);
        else void showLadder();
      });
  }

  // ------------------------------------------------------------ flows

  async function startLadder(rung: number) {
    const myGen = ++gen;
    const t = LADDER[rung];
    const team = await pickTeam(`vs ${t.icon} ${t.name}`, myGen);
    if (!team || myGen !== gen) return;
    saved = { mode: 'ladder', rung, level: t.level, battle: newBattle({ name: 'You', team }, { name: t.name, team: [...t.team], ai: t.level, boost: t.boost }) };
    me = 0;
    view = clone(saved.battle);
    draw(`${t.icon} ${t.name}: “${t.quote}”`);
    ctx.ui.setStatus(statusLine());
    await sleep(1400);
    if (myGen !== gen) return;
    say(`${t.name} sends out ${speciesById(t.team[0]).name}!`);
    await sleep(pace());
    if (myGen === gen) void battleLoop(myGen);
  }

  async function showLadder() {
    const myGen = ++gen;
    clear(root);
    view = null;
    const prog = ladder();
    const list = h('div', { class: 'cladder' });
    LADDER.forEach((t, i) => {
      const locked = i > prog.beaten;
      const done = i < prog.beaten;
      list.appendChild(
        h(
          'button',
          { class: `crung${locked ? ' locked' : ''}${done ? ' done' : ''}`, disabled: locked, onclick: () => { ctx.ui.closeOverlay(); if (myGen === gen) void startLadder(i); } },
          h('span', { class: 'ci' }, locked ? '🔒' : t.icon),
          h('span', { class: 'ct' }, h('b', null, t.name), h('small', null, locked ? 'Beat the trainer above first' : `${t.team.map((id) => speciesById(id).icon).join(' ')} · ${t.level}`)),
          h('span', null, done ? '✅' : ''),
        ),
      );
    });
    ctx.ui.setStatus(prog.crowns ? `👑 × ${prog.crowns}` : 'Trainer ladder');
    await ctx.ui.overlay({ title: '🏆 Trainer Ladder', body: list, buttons: [{ label: 'Back', value: 'back', kind: 'ghost' }] }).then((v) => {
      if (v === 'back' && myGen === gen) void menu();
    });
  }

  async function startQuick(level: Saved['level']) {
    const myGen = ++gen;
    const team = await pickTeam('Quick battle', myGen);
    if (!team || myGen !== gen) return;
    const foe = shuffle(SPECIES.map((s) => s.id)).slice(0, 3);
    saved = { mode: 'quick', rung: 0, level, battle: newBattle({ name: 'You', team }, { name: 'Rival', team: foe, ai: level }) };
    me = 0;
    view = clone(saved.battle);
    draw(`A wild Rival appears with ${foe.map((id) => speciesById(id).icon).join(' ')}!`);
    await sleep(1200);
    if (myGen === gen) void battleLoop(myGen);
  }

  async function startPvp() {
    const myGen = ++gen;
    await ctx.ui.handover('Player 1', 'Pick your team in secret.');
    if (myGen !== gen) return;
    const t1 = await pickTeam('Player 1 — pick 3', myGen);
    if (!t1 || myGen !== gen) return;
    clear(root);
    await ctx.ui.handover('Player 2', 'Pick your team in secret.');
    if (myGen !== gen) return;
    const t2 = await pickTeam('Player 2 — pick 3', myGen);
    if (!t2 || myGen !== gen) return;
    clear(root);
    saved = { mode: 'pvp', rung: 0, level: 'medium', battle: newBattle({ name: 'Player 1', team: t1 }, { name: 'Player 2', team: t2 }) };
    me = 0;
    view = clone(saved.battle);
    void battleLoop(myGen);
  }

  async function menu() {
    const myGen = ++gen;
    saved = null;
    view = null;
    clear(root);
    root.appendChild(h('div', { class: 'csplash' }, h('div', { class: 'cemo-row' }, ...shuffle(SPECIES.map((s) => s.icon)).slice(0, 5).map((e) => h('span', null, e)))));
    const o = await ctx.ui.setup(
      [
        { key: 'mode', label: 'Mode', default: 'ladder', options: [{ value: 'ladder', label: '🏆 Trainer ladder' }, { value: 'quick', label: '⚔️ Quick battle' }, { value: 'pvp', label: '👥 Pass & play' }] },
        { key: 'level', label: 'Difficulty', default: 'medium', showIf: (v) => v.mode === 'quick', options: [{ value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }] },
        { key: 'fast', label: 'Battle text', default: 'normal', options: [{ value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }] },
      ],
      'Critter Clash',
    );
    if (myGen !== gen) return;
    ctx.prefs.set('fast', o.fast === 'fast');
    if (o.mode === 'ladder') void showLadder();
    else if (o.mode === 'quick') void startQuick(o.level as Saved['level']);
    else void startPvp();
  }

  return {
    mount(container) {
      root = h('div', { class: 'croot' });
      container.appendChild(root);
      const s = ctx.resume ? ctx.loadSave<Saved>() : null;
      if (s && s.battle.winner == null) {
        saved = s;
        me = humanSide();
        view = clone(s.battle);
        const myGen = ++gen;
        draw('Battle resumed!');
        void battleLoop(myGen);
      } else void menu();
    },
    unmount() {
      gen++;
      pickResolve = null;
      if (saved && saved.battle.winner == null) ctx.save(saved);
    },
    restart() {
      pickResolve = null;
      if (saved?.mode === 'ladder') void startLadder(saved.rung);
      else if (saved?.mode === 'quick') void startQuick(saved.level);
      else void menu();
    },
  };
}
