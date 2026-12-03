// Simulacija nasumičnih partija + provjera invarijanti. Pokretanje: node test/sim.js [brojPartija]
const G = require('../public/game.js');

const N = parseInt(process.argv[2] || '3000', 10);
let maxTurns = 0, ends = {}, bmTaken = {}, wins = [0, 0], stuck = 0;

function checkInvariants(st, tag) {
  const ids = [];
  const add = (c) => c && ids.push(c.id);
  st.deck.forEach(add);
  st.players.forEach((p) => { p.hand.forEach(add); p.tableau.forEach(add); p.pile.forEach(add); });
  if (st.play) { add(st.play.up); add(st.play.down); }
  if (ids.length !== 38 || new Set(ids).size !== 38) throw new Error(tag + ': agent karte ne štimaju ' + ids.length);
  const b = [].concat(st.bmDeck, st.bmSupply, st.players[0].bm, st.players[1].bm);
  if (st.pending && st.pending.type === 'bm_replace') b.push(st.pending.newCard);
  if (b.length !== G.BM_ORDER.length || new Set(b).size !== G.BM_ORDER.length) throw new Error(tag + ': BM karte ne štimaju ' + b.length);
  st.players.forEach((p, i) => { if (p.bm.length > 2) throw new Error('više od 2 BM karte'); });
  if (st.bmSupply.length !== 3) throw new Error('supply nije 3');
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];

for (let g = 0; g < N; g++) {
  const st = G.newGame(['A', 'B']);
  let steps = 0;
  while (!st.over && steps++ < 2000) {
    let seat, action;
    if (st.phase === 'play') {
      seat = st.active;
      const me = st.players[seat];
      if (Math.random() < 0.25 && me.discards < G.discardLimit(st, seat) && st.deck.length) {
        action = { type: 'discard', card: pick(me.hand).id };
      } else {
        const pairs = [];
        for (const a of me.hand) for (const b of me.hand) if (G.canPlayPair(st, seat, a.id, b.id)) pairs.push([a.id, b.id]);
        if (!pairs.length) throw new Error('nema legalnog para! hand=' + me.hand.map((c) => c.type));
        const [u, d] = pick(pairs);
        action = { type: 'play', up: u, down: d };
      }
    } else if (st.phase === 'recruit') {
      seat = 1 - st.active; action = { type: 'recruit', choice: pick(['up', 'down']) };
    } else if (st.phase === 'bm') {
      seat = st.pending.seat;
      if (st.pending.type === 'bm_pick') action = { type: 'bm_pick', id: pick(st.bmSupply) };
      else action = { type: 'bm_replace', id: pick(st.players[seat].bm) };
    } else throw new Error('čudna faza ' + st.phase);
    const r = G.act(st, seat, action);
    if (r.error) throw new Error('akcija odbijena: ' + r.error + ' ' + JSON.stringify(action));
    checkInvariants(st, 'g' + g);
    if (action.type === 'bm_pick') bmTaken[action.id] = (bmTaken[action.id] || 0) + 1;
    // pogled ne smije otkriti skrivenu kartu protivniku
    if (st.phase === 'recruit') {
      const vOpp = G.viewFor(st, 1 - st.active);
      const hasWT = G.has(st, 1 - st.active, 'wiretap');
      if (!hasWT && vOpp.play.down) throw new Error('curi skrivena karta');
      if (JSON.stringify(vOpp).indexOf(st.players[st.active].hand.length ? st.players[st.active].hand[0].id : '@@') !== -1) throw new Error('curi ruka');
    }
  }
  if (!st.over) { stuck++; continue; }
  maxTurns = Math.max(maxTurns, st.turn);
  wins[st.winner]++;
  const key = st.reason.replace(/^[^ ]+ /, '').replace(/\d/g, '#').slice(0, 40);
  ends[key] = (ends[key] || 0) + 1;
}
console.log('partija:', N, 'zaglavljenih:', stuck, 'max poteza:', maxTurns, 'pobjede:', wins);
console.log('načini završetka:', ends);
console.log('uzete BM karte:', bmTaken);
if (stuck) process.exit(1);
