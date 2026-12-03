/* Agent Avenue: Infinity Edition — čista logika igre (dijele je server i klijent) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- Ploča ----------
  // Prsten od 18 polja (kazaljka na satu). Gornji red 4, donji red 4, lijeva i desna strana po 5 (4 + home).
  const RING = 18;
  const HOMES = [16, 7];      // home polje: igrač 0 (zeleni, lijevo), igrač 1 (plavi, desno)
  const BMS = [5, 14];        // dvije crne tržnice u dijagonalnim uglovima
  const START_GAP = 9;        // početna udaljenost između figura
  // koordinate polja (kolona, red) u mreži 6x5
  const COORDS = [
    [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0],
    [5, 1], [5, 2], [5, 3], [5, 4],
    [4, 4], [3, 4], [2, 4], [1, 4], [0, 4],
    [0, 3], [0, 2], [0, 1]
  ];

  // ---------- Agent karte (38) ----------
  const AGENTS = {
    double_agent: { name: 'Double Agent', icons: [-1, 6, -1], count: 6, emoji: '🦊' },
    enforcer:     { name: 'Enforcer',     icons: [1, 2, 3],   count: 6, emoji: '🐿️' },
    codebreaker:  { name: 'Codebreaker',  icons: [0, 0, 'WIN'], count: 6, emoji: '🦉' },
    saboteur:     { name: 'Saboteur',     icons: [-1, -1, -2], count: 6, emoji: '🐺' },
    daredevil:    { name: 'Daredevil',    icons: [2, 3, 'LOSE'], count: 6, emoji: '🐆' },
    sentinel:     { name: 'Sentinel',     icons: [0, 2, 6],   count: 6, emoji: '🦅' },
    sidekick:     { name: 'Sidekick',     icons: [4],         count: 1, emoji: '🦝' },
    mole:         { name: 'Mole',         icons: [-3],        count: 1, emoji: '🐀' }
  };
  const AGENT_ORDER = ['double_agent', 'enforcer', 'codebreaker', 'saboteur', 'daredevil', 'sentinel', 'sidekick', 'mole'];

  // ---------- Black market karte (sve su beskonačne / ongoing) ----------
  const BM = {
    security_camera: { name: 'Security Camera', emoji: '📹', text: 'Na kraju poteza, ako se protivnikova figura nalazi na tvom home polju, pobjeđuješ.' },
    getaway_car:     { name: 'Getaway Car',     emoji: '🚗', text: 'Kad se pomjerajući zaustaviš točno na svom home polju, odmah se pomjeri još 3 polja naprijed.' },
    mastermind:      { name: 'Mastermind',      emoji: '🧠', text: 'Ako imaš 7 različitih agenata u igri, automatski pobjeđuješ (na kraju poteza).' },
    the_boss:        { name: 'The Boss',        emoji: '🕴️', text: 'Ne možeš ići unazad. Ako imaš 3 Saboteura u igri, umjesto da gubiš — pobjeđuješ.' },
    wiretap:         { name: 'Wiretap',         emoji: '🎧', text: 'Kad biraš koga ćeš regrutirati, vidiš i skrivenu kartu (licem dolje).' },
    roadblock:       { name: 'Roadblock',       emoji: '🚧', text: 'Protivnik se jednom agent kartom ne može pomjeriti više od 4 polja naprijed.' },
    safe_house:      { name: 'Safe House',      emoji: '🏡', text: 'Dok ti je figura na tvom home polju na kraju poteza, ne možeš biti uhvaćen.' },
    sleeper_cell:    { name: 'Sleeper Cell',    emoji: '💤', text: 'Ako imaš 4 ili više agenata istog imena u igri, pobjeđuješ (na kraju poteza).' },
    counterspy:      { name: 'Counterspy',      emoji: '🕵️', text: 'Kad protivnik regrutira Double Agenta, ti se pomjeriš 2 polja naprijed.' },
    briefcase:       { name: 'Briefcase',       emoji: '💼', text: 'Veličina tvoje ruke je 5 karata umjesto 4.' },
    stunt_double:    { name: 'Stunt Double',    emoji: '🎬', text: 'Ne gubiš od 3 Daredevila. Umjesto toga, svaki Daredevil koji bi bio 3. ikona te pomjera 5 polja naprijed.' },
    underdog:        { name: 'Underdog',        emoji: '🐶', text: 'Dok si dalje od hvatanja nego protivnik, svako tvoje pomjeranje naprijed s agent kartom je +1.' },
    smuggler:        { name: 'Smuggler',        emoji: '📦', text: 'Svaki put kad uzmeš kartu s crne tržnice (osim samog Smugglera), pomjeri se 2 polja naprijed.' },
    informant:       { name: 'Informant',       emoji: '📞', text: 'Na početku tvog poteza vidiš jednu nasumičnu kartu iz protivnikove ruke.' },
    forger:          { name: 'Forger',          emoji: '🖨️', text: 'Smiješ odigrati dvije karte istog imena (jednu gore, jednu dolje).' },
    double_life:     { name: 'Double Life',     emoji: '🎭', text: 'Tvoj Mole te pomjera 3 polja naprijed umjesto 3 unazad.' },
    long_arm:        { name: 'Long Arm',        emoji: '🦾', text: 'Hvataš protivnika čim si mu na udaljenosti od 1 polja ili manje.' },
    shredder:        { name: 'Shredder',        emoji: '🗑️', text: 'Smiješ odbaciti kartu iz ruke do 7 puta u igri (umjesto 4).' }
  };
  const BM_ORDER = Object.keys(BM);

  // ---------- Pomoćne ----------
  const err = (m) => ({ error: m });
  const ok = () => ({ ok: true });
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const nm = (st, s) => st.names[s];
  const has = (st, s, id) => st.players[s].bm.indexOf(id) !== -1;
  const handSize = (st, s) => (has(st, s, 'briefcase') ? 5 : 4);
  const discardLimit = (st, s) => (has(st, s, 'shredder') ? 7 : 4);
  const ringOf = (seat, pos) => (((HOMES[seat] + pos) % RING) + RING) % RING;
  const ringIndex = (st, s) => ringOf(s, st.players[s].pos);
  function gap(st) { return START_GAP + st.players[1].pos - st.players[0].pos; }
  // koliko polja igraču s treba da uhvati protivnika
  function distToCatch(st, s) { const d = gap(st); return s === 0 ? d : RING - d; }
  function log(st, text) { st.log.push({ n: ++st.logN, t: text }); if (st.log.length > 120) st.log.shift(); }
  const typeCount = (st, s, t) => st.players[s].tableau.filter((c) => c.type === t).length;

  // ---------- Nova igra ----------
  function newGame(names, startSeat) {
    const deck = [];
    for (const t of AGENT_ORDER) for (let i = 1; i <= AGENTS[t].count; i++) deck.push({ id: t + '#' + i, type: t });
    shuffle(deck);
    const bmDeck = shuffle(BM_ORDER.slice());
    const st = {
      names: names.slice(),
      over: false, winner: null, reason: '',
      turn: 1,
      active: startSeat === 0 || startSeat === 1 ? startSeat : (Math.random() < 0.5 ? 0 : 1),
      phase: 'play',          // play | recruit | resolve | bm | over
      deck, bmDeck,
      bmSupply: [bmDeck.shift(), bmDeck.shift(), bmDeck.shift()],
      players: [0, 1].map(() => ({ hand: [], tableau: [], bm: [], discards: 0, pile: [], pos: 0, peek: null })),
      play: null, lastPlay: null, pending: null, res: null,
      log: [], logN: 0
    };
    for (let i = 0; i < 4; i++) for (const s of [0, 1]) st.players[s].hand.push(st.deck.shift());
    log(st, `Igra počinje. Prvi na potezu: ${nm(st, st.active)}.`);
    return st;
  }

  // ---------- Pomjeranje ----------
  function computeMove(st, s, card, underdogActive) {
    const o = 1 - s;
    const count = typeCount(st, s, card.type); // uključuje tek regrutiranu
    const idx = Math.min(count, 3) - 1;
    const icon = AGENTS[card.type].icons[idx];
    let n = 0;
    if (typeof icon === 'number') n = icon;
    if (card.type === 'daredevil' && icon === 'LOSE' && has(st, s, 'stunt_double')) n = 5;
    if (card.type === 'mole' && has(st, s, 'double_life')) n = 3;
    if (n > 0 && underdogActive) n += 1;
    if (n > 4 && has(st, o, 'roadblock')) n = 4;
    if (n < 0 && has(st, s, 'the_boss')) n = 0;
    return { n, icon, count };
  }
  const fmt = (n) => (n > 0 ? '+' + n : '' + n);

  // ---------- Provjera pobjede / poraza ----------
  function evaluate(st) {
    const W = [false, false], L = [false, false], whyW = ['', ''], whyL = ['', ''];
    for (const s of [0, 1]) {
      const o = 1 - s;
      const counts = {};
      for (const c of st.players[s].tableau) counts[c.type] = (counts[c.type] || 0) + 1;
      const thr = has(st, s, 'long_arm') ? 1 : 0;
      const shielded = has(st, o, 'safe_house') && ringIndex(st, o) === HOMES[o];
      const set = (why) => { if (!W[s]) { W[s] = true; whyW[s] = why; } };
      if (distToCatch(st, s) <= thr && !shielded) set('protivnikova figura je uhvaćena');
      if ((counts.codebreaker || 0) >= 3) set('3 Codebreakera u igri');
      if (has(st, s, 'security_camera') && ringIndex(st, o) === HOMES[s]) set('Security Camera — protivnik je na njegovom home polju');
      if (has(st, s, 'mastermind') && Object.keys(counts).length >= 7) set('Mastermind — 7 različitih agenata');
      if (has(st, s, 'the_boss') && (counts.saboteur || 0) >= 3) set('The Boss — 3 Saboteura');
      if (has(st, s, 'sleeper_cell') && Object.values(counts).some((v) => v >= 4)) set('Sleeper Cell — 4 agenta istog imena');
      if ((counts.daredevil || 0) >= 3 && !has(st, s, 'stunt_double')) { L[s] = true; whyL[s] = '3 Daredevila u igri — gubi'; }
    }
    return { W, L, whyW, whyL };
  }

  function decide(st) {
    const ev = evaluate(st);
    const cand = [ev.W[0] || ev.L[1], ev.W[1] || ev.L[0]];
    let winner = null, tie = false;
    if (cand[0] && cand[1]) { winner = st.active; tie = true; }
    else if (cand[0]) winner = 0;
    else if (cand[1]) winner = 1;
    if (winner === null) return null;
    const loser = 1 - winner;
    let reason = ev.W[winner] ? `${nm(st, winner)}: ${ev.whyW[winner]}.` : `${nm(st, loser)}: ${ev.whyL[loser]}.`;
    if (tie) reason += ' (Istovremeni uvjeti — pobjeđuje igrač na potezu.)';
    return { winner, reason };
  }

  function finish(st, out) {
    st.over = true; st.phase = 'over'; st.winner = out.winner; st.reason = out.reason;
    st.pending = null; st.res = null;
    log(st, `🏆 ${nm(st, out.winner)} pobjeđuje! ${out.reason}`);
  }

  // ---------- Tok poteza ----------
  function drawUpTo(st, s, n) {
    while (st.players[s].hand.length < n && st.deck.length) st.players[s].hand.push(st.deck.shift());
  }

  function startTurn(st, seat) {
    st.active = seat; st.turn++; st.phase = 'play'; st.play = null; st.pending = null; st.res = null;
    st.players[0].peek = null; st.players[1].peek = null;
    const opp = st.players[1 - seat];
    if (has(st, seat, 'informant') && opp.hand.length) {
      const c = opp.hand[Math.floor(Math.random() * opp.hand.length)];
      st.players[seat].peek = c.type;
    }
  }

  function endStep(st) {
    const out = decide(st);
    if (out) return finish(st, out);
    const next = 1 - st.active;
    if (st.deck.length === 0 && st.players[next].hand.length < 2) {
      const dist = [0, 1].map((s) => distToCatch(st, s) - (has(st, s, 'long_arm') ? 1 : 0));
      let winner;
      let extra = '';
      if (dist[0] === dist[1]) { winner = st.active; extra = ' Izjednačeno — pobjeđuje igrač na potezu.'; }
      else winner = dist[0] < dist[1] ? 0 : 1;
      return finish(st, { winner, reason: `Ponestalo je karata — ${nm(st, winner)} je bliže hvatanju protivnika.${extra}` });
    }
    startTurn(st, next);
  }

  function stepResolution(st) {
    const R = st.res;
    while (R.i < 2) {
      const s = R.order[R.i];
      let guard = 0;
      while (R.moved[s] !== 0 && guard++ < 12) {
        const idx = ringIndex(st, s);
        if (idx === HOMES[s] && has(st, s, 'getaway_car')) {
          st.players[s].pos += 3; R.moved[s] = 3;
          log(st, `🚗 Getaway Car: ${nm(st, s)} staje na svoj home i juri još 3 polja naprijed!`);
          continue;
        }
        if (BMS.indexOf(idx) !== -1) {
          R.moved[s] = 0;
          st.phase = 'bm';
          st.pending = { type: 'bm_pick', seat: s, smuggler: has(st, s, 'smuggler') };
          log(st, `🕶️ ${nm(st, s)} staje na Crnu tržnicu!`);
          return;
        }
        break;
      }
      R.i++;
    }
    st.res = null; st.pending = null; st.phase = 'resolve';
    endStep(st);
  }

  function afterBmCard(st) {
    const P = st.pending; const s = P.seat;
    const R = st.res;
    st.pending = null; st.phase = 'resolve';
    if (P.smuggler) {
      st.players[s].pos += 2; R.moved[s] = 2;
      log(st, `📦 Smuggler: ${nm(st, s)} se pomjera još 2 polja naprijed.`);
    } else R.moved[s] = 0;
    stepResolution(st);
  }

  function canPlayPair(st, s, a, b) {
    const hand = st.players[s].hand;
    const ca = hand.find((c) => c.id === a), cb = hand.find((c) => c.id === b);
    if (!ca || !cb || a === b) return false;
    if (ca.type !== cb.type) return true;
    if (has(st, s, 'forger')) return true;
    return hand.every((c) => c.type === ca.type); // rijedak slučaj: sve karte u ruci istog imena
  }

  function doRecruit(st, chooser, choice) {
    const active = st.active;
    const chosen = st.play[choice];
    const other = st.play[choice === 'up' ? 'down' : 'up'];
    st.players[chooser].tableau.push(chosen);
    st.players[active].tableau.push(other);
    st.lastPlay = { active, up: st.play.up, down: st.play.down, choice, chooser, turn: st.turn };
    st.play = null;
    const recruited = [null, null]; recruited[chooser] = chosen; recruited[active] = other;
    log(st, `🤝 ${nm(st, chooser)} regrutira ${AGENTS[chosen.type].name}${choice === 'down' ? ' (skrivenu kartu)' : ''}; ${nm(st, active)} dobija ${AGENTS[other.type].name}.`);

    const under = [0, 1].map((s) => has(st, s, 'underdog') && distToCatch(st, s) > distToCatch(st, 1 - s));
    const moved = [0, 0];
    for (const s of [active, 1 - active]) {
      const card = recruited[s];
      const r = computeMove(st, s, card, under[s]);
      let total = r.n;
      let txt = `${AGENTS[card.type].emoji} ${nm(st, s)}: ${AGENTS[card.type].name} (${r.count}. u igri) → `;
      if (typeof r.icon === 'string' && !(card.type === 'daredevil' && has(st, s, 'stunt_double'))) txt += r.icon === 'WIN' ? '✔ ikona pobjede' : '✖ ikona poraza';
      else txt += r.n === 0 ? 'ne pomjera se' : `${r.n > 0 ? 'naprijed' : 'nazad'} ${Math.abs(r.n)}`;
      if (has(st, s, 'counterspy') && recruited[1 - s].type === 'double_agent') {
        total += 2; txt += ' + 🕵️ Counterspy +2';
      }
      st.players[s].pos += total; moved[s] = total;
      log(st, txt);
    }
    st.res = { order: [active, 1 - active], i: 0, moved };
    st.phase = 'resolve';
    stepResolution(st);
  }

  // ---------- Akcije igrača ----------
  function act(st, seat, a) {
    if (st.over) return err('Igra je završena.');
    const me = st.players[seat];
    switch (a && a.type) {
      case 'discard': {
        if (st.phase !== 'play' || st.active !== seat) return err('Nije tvoj red za odbacivanje.');
        if (me.discards >= discardLimit(st, seat)) return err('Iskoristio si sva odbacivanja.');
        if (!st.deck.length) return err('Špil je prazan — ne možeš odbacivati.');
        const i = me.hand.findIndex((c) => c.id === a.card);
        if (i < 0) return err('Te karte nema u ruci.');
        me.pile.push(me.hand.splice(i, 1)[0]);
        me.discards++;
        me.hand.push(st.deck.shift());
        log(st, `♻️ ${nm(st, seat)} odbacuje kartu i vuče novu (${me.discards}/${discardLimit(st, seat)}).`);
        return ok();
      }
      case 'play': {
        if (st.phase !== 'play' || st.active !== seat) return err('Nisi na potezu.');
        if (!canPlayPair(st, seat, a.up, a.down)) return err('Karte moraju imati različita imena.');
        const take = (id) => me.hand.splice(me.hand.findIndex((c) => c.id === id), 1)[0];
        const up = take(a.up), down = take(a.down);
        st.play = { up, down };
        drawUpTo(st, seat, handSize(st, seat));
        st.phase = 'recruit';
        me.peek = null;
        log(st, `🃏 ${nm(st, seat)} igra: ${AGENTS[up.type].name} (gore) i jednu skrivenu kartu (dolje).`);
        return ok();
      }
      case 'recruit': {
        if (st.phase !== 'recruit' || st.active === seat) return err('Sada ne biraš karte.');
        if (a.choice !== 'up' && a.choice !== 'down') return err('Neispravan izbor.');
        doRecruit(st, seat, a.choice);
        return ok();
      }
      case 'bm_pick': {
        const P = st.pending;
        if (st.phase !== 'bm' || !P || P.type !== 'bm_pick' || P.seat !== seat) return err('Sada ne biraš kartu s crne tržnice.');
        const i = st.bmSupply.indexOf(a.id);
        if (i < 0) return err('Te karte nema na tržnici.');
        const id = st.bmSupply[i];
        if (st.bmDeck.length) st.bmSupply[i] = st.bmDeck.shift(); else st.bmSupply.splice(i, 1);
        log(st, `🛍️ ${nm(st, seat)} uzima kartu: ${BM[id].emoji} ${BM[id].name}.`);
        if (me.bm.length >= 2) {
          st.pending = { type: 'bm_replace', seat, newCard: id, smuggler: P.smuggler };
        } else {
          me.bm.push(id);
          afterBmCard(st);
        }
        return ok();
      }
      case 'bm_replace': {
        const P = st.pending;
        if (st.phase !== 'bm' || !P || P.type !== 'bm_replace' || P.seat !== seat) return err('Sada ne mijenjaš kartu.');
        const i = me.bm.indexOf(a.id);
        if (i < 0) return err('Te karte nemaš.');
        const old = me.bm.splice(i, 1)[0];
        st.bmDeck.push(old);
        me.bm.push(P.newCard);
        log(st, `🔄 ${nm(st, seat)} mijenja ${BM[old].name} za ${BM[P.newCard].name} (stara ide na dno špila).`);
        afterBmCard(st);
        return ok();
      }
      default: return err('Nepoznata akcija.');
    }
  }

  // ---------- Pogled za igrača (skriva tuđe tajne) ----------
  function viewFor(st, seat) {
    const opp = 1 - seat;
    const me = st.players[seat], op = st.players[opp];
    const chooser = st.phase === 'recruit' ? 1 - st.active : null;
    const v = {
      phase: st.phase, active: st.active, turn: st.turn,
      over: st.over, winner: st.winner, reason: st.reason,
      names: st.names,
      pos: [st.players[0].pos, st.players[1].pos],
      ring: [ringIndex(st, 0), ringIndex(st, 1)],
      dist: [distToCatch(st, 0), distToCatch(st, 1)],
      deckCount: st.deck.length, bmDeckCount: st.bmDeck.length, bmSupply: st.bmSupply.slice(),
      me: { hand: me.hand, tableau: me.tableau, bm: me.bm, discards: me.discards, discardLimit: discardLimit(st, seat), handSize: handSize(st, seat), pile: me.pile.length },
      opp: { handCount: op.hand.length, tableau: op.tableau, bm: op.bm, discards: op.discards, discardLimit: discardLimit(st, opp), handSize: handSize(st, opp), pile: op.pile.length },
      play: null,
      lastPlay: st.lastPlay,
      pending: st.pending ? { type: st.pending.type, seat: st.pending.seat, newCard: st.pending.seat === seat ? st.pending.newCard : undefined } : null,
      peek: me.peek,
      log: st.log.slice(-60)
    };
    if (st.play) {
      const showDown = seat === st.active || (seat === chooser && has(st, seat, 'wiretap'));
      v.play = { up: st.play.up, down: showDown ? st.play.down : null };
    }
    return v;
  }

  return {
    RING, HOMES, BMS, START_GAP, COORDS, AGENTS, AGENT_ORDER, BM, BM_ORDER,
    newGame, act, viewFor, evaluate, decide, computeMove, canPlayPair, distToCatch, ringOf, ringIndex,
    has, handSize, discardLimit, clone, gap, shuffle
  };
});
