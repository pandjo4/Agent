// Jednostavan računarski igrač: 1-ply minimax preko prave logike igre.
const G = require('./public/game.js');

const BM_PRIORITY = {
  security_camera: 7, mastermind: 4, the_boss: 5, getaway_car: 6, safe_house: 8, long_arm: 9, underdog: 6,
  roadblock: 8, smuggler: 5, counterspy: 4, stunt_double: 7, briefcase: 5, wiretap: 7, informant: 4,
  forger: 3, sleeper_cell: 3, double_life: 2, shredder: 3
};

function value(sim, seat) {
  let s = sim;
  if (!s.over && s.pending) { // zaustavljeno na crnoj tržnici — provjeri samo uvjete
    const out = G.decide(s);
    if (out) return out.winner === seat ? 1000 : -1000;
  }
  if (s.over) return s.winner === seat ? 1000 : -1000;
  return G.distToCatch(s, 1 - seat) - G.distToCatch(s, seat);
}

function simulate(st, active, up, down, choice) {
  const s = G.clone(st);
  s.active = active; s.phase = 'recruit'; s.pending = null; s.res = null;
  s.play = { up, down };
  G.act(s, 1 - active, { type: 'recruit', choice });
  return s;
}

function unknownPool(st, seat, known) {
  const left = {};
  for (const t of G.AGENT_ORDER) left[t] = G.AGENTS[t].count;
  const sub = (c) => { if (c && left[c.type] > 0) left[c.type]--; };
  st.players.forEach((p) => p.tableau.forEach(sub));
  st.players[seat].hand.forEach(sub);
  (known || []).forEach(sub);
  const pool = [];
  for (const t of G.AGENT_ORDER) if (left[t] > 0) pool.push([t, left[t]]);
  return pool;
}

function decide(st, seat) {
  if (st.over) return null;
  const me = st.players[seat];

  if (st.phase === 'play' && st.active === seat) {
    let best = null, bestV = -1e9;
    for (const a of me.hand) for (const b of me.hand) {
      if (!G.canPlayPair(st, seat, a.id, b.id)) continue;
      // a gore, b dolje
      const vs = ['up', 'down'].map((ch) => value(simulate(st, seat, a, b, ch), seat));
      const v = Math.min(vs[0], vs[1]) + Math.random() * 0.5;
      if (v > bestV) { bestV = v; best = { type: 'play', up: a.id, down: b.id }; }
    }
    return best;
  }

  if (st.phase === 'recruit' && st.active !== seat) {
    const active = st.active;
    const up = st.play.up;
    const wire = G.has(st, seat, 'wiretap');
    let down = st.play.down; // vidljivo samo uz Wiretap (u punom stanju vidljivo je uvijek — ne varamo)
    if (!wire) down = null;
    const evalChoice = (choice) => {
      if (down) return value(simulate(st, active, up, down, choice), seat);
      const pool = unknownPool(st, seat, [up]);
      let tot = 0, w = 0;
      for (const [t, n] of pool) {
        tot += n * value(simulate(st, active, up, { id: 'sim#' + t, type: t }, choice), seat); w += n;
      }
      return w ? tot / w : 0;
    };
    const vu = evalChoice('up') + Math.random() * 0.3, vd = evalChoice('down') + Math.random() * 0.3;
    return { type: 'recruit', choice: vu >= vd ? 'up' : 'down' };
  }

  if (st.phase === 'bm' && st.pending && st.pending.seat === seat) {
    if (st.pending.type === 'bm_pick') {
      let best = st.bmSupply[0], bv = -1;
      for (const id of st.bmSupply) { const v = (BM_PRIORITY[id] || 1) + Math.random(); if (v > bv) { bv = v; best = id; } }
      return { type: 'bm_pick', id: best };
    }
    let worst = me.bm[0], wv = 1e9;
    for (const id of me.bm) { const v = (BM_PRIORITY[id] || 1) + Math.random(); if (v < wv) { wv = v; worst = id; } }
    return { type: 'bm_replace', id: worst };
  }
  return null;
}

module.exports = { decide };
