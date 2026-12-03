// Bot protiv bota kroz pravu logiku — provjera da bot ne pravi ilegalne poteze.
const G = require('../public/game.js'); const bot = require('../bot.js');
let games = +process.argv[2] || 200, ends = {}, turns = 0, w = [0, 0];
for (let g = 0; g < games; g++) {
  const st = G.newGame(['B0', 'B1']); let guard = 0;
  while (!st.over && guard++ < 500) {
    let seat = st.phase === 'play' ? st.active : st.phase === 'recruit' ? 1 - st.active : st.pending.seat;
    const a = bot.decide(st, seat); if (!a) throw new Error('bot nema akciju u fazi ' + st.phase);
    const r = G.act(st, seat, a); if (r.error) throw new Error('bot ilegalan potez: ' + r.error);
  }
  if (!st.over) throw new Error('zaglavljeno'); turns += st.turn; w[st.winner]++;
  const k = st.reason.replace(/^[^:]+: /, '').replace(/\d/g, '#').split('.')[0].slice(0, 36); ends[k] = (ends[k] || 0) + 1;
}
console.log('bot partije:', games, 'prosj. poteza:', (turns / games).toFixed(1), 'pobjede', w, ends);
