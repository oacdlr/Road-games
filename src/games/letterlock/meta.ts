import type { GameMeta } from '../../core/types';

const meta: GameMeta = {
  id: 'letterlock',
  title: 'Letter Lock',
  category: 'Puzzle',
  icon: '🔤',
  color: '#2a9d5c',
  tagline: 'Crack the five-letter word in six tries',
  statKind: 'wins',
  howTo: [
    'Guess the hidden five-letter word. Type a real word and tap ENTER.',
    '<b style="color:#2a9d5c">Green</b>: right letter, right spot. <b style="color:#d4a72c">Yellow</b>: in the word, wrong spot. Gray: not in the word.',
    'Repeated letters count separately — if a letter appears once in the answer, only one copy lights up.',
    '📅 Daily: one shared word per day, streaks included. ∞ Endless: play as many as you like.',
    'Hard mode: every letter you’ve revealed must be used in later guesses. Works fully offline.',
  ],
};
export default meta;
