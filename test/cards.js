// Ciljani testovi pravila i svih Black Market karata. Pokretanje: node test/cards.js
const G = require('../public/game.js');
let n = 0, failed = 0;
const eq = (a, b, msg) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) { failed++; console.log('✗', msg, '— očekivano', JSON.stringify(b), 'dobiveno', JSON.stringify(a)); } };
const T = (c, msg) => eq(!!c, true, msg);

let uid = 0;
const card = (type) => ({ id: type + '#t' + (++uid), type });
function setup(o) {
  o = o || {};
  const st = G.newGame(['A', 'B'], o.active === undefined ? 0 : o.active);
  const pos = o.pos || [0, 0];
  [0, 1].forEach((s) => {
    st.players[s].pos = pos[s];
    st.players[s].tableau = ((o.tab || [[], []])[s] || []).map(card);
    st.players[s].bm = ((o.bm || [[], []])[s] || []).slice();
  });
  // karte u ruci ostaju iz nasumičnog dijeljenja; BM ponuda/špil: ukloni dodijeljene iz ponude/špila radi konzistentnosti
  const all = [].concat(st.bmDeck, st.bmSupply);
  const taken = [].concat(st.players[0].bm, st.players[1].bm);
  const free = all.filter((x) => taken.indexOf(x) === -1);
  st.bmSupply = free.slice(0, 3); st.bmDeck = free.slice(3);
  return st;
}
// aktivni igrač odigra (up, down); izabirač uzima `choice`
function rec(st, up, down, choice) {
  st.play = { up: card(up), down: card(down) }; st.phase = 'recruit';
  return G.act(st, 1 - st.active, { type: 'recruit', choice: choice || 'up' });
}

// --- osnovna pravila ---
{ // Enforcer 1. ikona = 1, protivnik dobija Codebreaker (0)
  const st = setup({ active: 1 });
  rec(st, 'enforcer', 'codebreaker', 'up'); // chooser = seat 0 uzima enforcera
  eq(st.players[0].pos, 1, 'enforcer +1'); eq(st.players[1].pos, 0, 'codebreaker 0'); eq(st.active, 0, 'potez prelazi na drugog igrača');
}
{ // 2. i 3. ikona zavise o broju karata istog imena u igri
  const st = setup({ active: 1, tab: [['enforcer'], []] });
  rec(st, 'enforcer', 'codebreaker', 'up');
  eq(st.players[0].pos, 2, 'drugi Enforcer = +2');
  const st2 = setup({ active: 1, tab: [['enforcer', 'enforcer', 'enforcer', 'enforcer'], []] });
  rec(st2, 'enforcer', 'codebreaker', 'up');
  eq(st2.players[0].pos, 3, '5. Enforcer računa se kao 3.');
}
{ // hvatanje: seat0 mora pomaknuti 9 naprijed (Double Agent 2. ikona = 6, prethodno 3 + sidekick)
  const st = setup({ active: 1, tab: [['double_agent'], []], pos: [3, 0] });
  rec(st, 'double_agent', 'codebreaker', 'up'); // 2. DA = +6 -> pos 9 -> d=0
  T(st.over && st.winner === 0, 'seat0 hvata protivnika');
}
{ // "pobjegne naprijed" tokom istog poteza ne računa se kao hvatanje
  const st = setup({ active: 1, tab: [['double_agent'], ['double_agent']], pos: [3, 0] });
  rec(st, 'double_agent', 'double_agent', 'up'); // oba 2. DA: +6; seat0 pos 9, seat1 pos 6 -> d = 9+6-9 = 6
  T(!st.over, 'nema hvatanja ako je protivnik pobjegao');
}
{ // 3 Codebreakera = pobjeda, 3 Daredevila = poraz
  const st = setup({ active: 1, tab: [['codebreaker', 'codebreaker'], []] }); rec(st, 'codebreaker', 'enforcer', 'up');
  T(st.over && st.winner === 0, '3 Codebreakera pobjeđuju');
  const s2 = setup({ active: 1, tab: [['daredevil', 'daredevil'], []] }); rec(s2, 'daredevil', 'enforcer', 'up');
  T(s2.over && s2.winner === 1, '3 Daredevila gube');
}
{ // istovremeni uvjeti: pobjeđuje igrač na potezu (aktivni)
  const st = setup({ active: 1, tab: [['codebreaker', 'codebreaker'], ['codebreaker', 'codebreaker']] });
  rec(st, 'codebreaker', 'codebreaker', 'up');
  T(st.over && st.winner === 1, 'tie -> aktivni igrač pobjeđuje');
}
{ // slijetanje točno na Black Market uzima kartu; ponuda se odmah dopunjava
  const st = setup({ active: 1, pos: [3, 0] }); // seat0 ring 19%18=1 ; +4 (sidekick) -> pos 7 -> ring 5 (BM)
  rec(st, 'sidekick', 'codebreaker', 'up');
  eq(st.phase, 'bm', 'faza bm'); eq(st.pending.seat, 0, 'seat0 bira');
  const pick = st.bmSupply[1]; const top = st.bmDeck[0];
  eq(G.act(st, 0, { type: 'bm_pick', id: pick }).ok, true, 'pick ok');
  eq(st.bmSupply[1], top, 'ponuda dopunjena sa vrha špila'); T(st.players[0].bm.indexOf(pick) >= 0, 'karta kod igrača');
}
{ // prelazak preko BM ne računa; ostanak na BM bez pomjeranja ne računa
  const st = setup({ active: 1, pos: [2, 0] }); rec(st, 'sidekick', 'codebreaker', 'up'); // ring 0 -> 6, prešao 5
  T(st.phase === 'play', 'prelazak preko tržnice nema efekta');
  const s2 = setup({ active: 1, pos: [7, 0] }); // već na BM (ring 5)
  rec(s2, 'codebreaker', 'sentinel', 'up'); // seat0 uzima codebreaker (0)
  T(s2.phase === 'play', 'bez pomjeranja nema nove karte');
}
{ // slijetanje unazad takođe vrijedi
  const st = setup({ active: 1, pos: [8, 0] }); // ring 6 ; Saboteur -1 -> ring 5
  rec(st, 'saboteur', 'codebreaker', 'up');
  eq(st.phase, 'bm', 'nazad na BM uzima kartu');
}
{ // treća akciona karta -> zamjena, stara na dno špila
  const st = setup({ active: 1, pos: [3, 0], bm: [['wiretap', 'forger'], []] });
  rec(st, 'sidekick', 'codebreaker', 'up');
  const pick = st.bmSupply[0];
  G.act(st, 0, { type: 'bm_pick', id: pick });
  eq(st.pending.type, 'bm_replace', 'traži zamjenu');
  G.act(st, 0, { type: 'bm_replace', id: 'wiretap' });
  eq(st.players[0].bm.sort(), ['forger', pick].sort(), 'zamijenjeno');
  eq(st.bmDeck[st.bmDeck.length - 1], 'wiretap', 'stara karta na dnu špila');
  eq(st.players[0].bm.length, 2, 'najviše 2 karte');
}
{ // oba na tržnici: prvo aktivni
  const st = setup({ active: 1, pos: [3, 0 + 0] });
  // seat1 ring = 7+pos; da stane na 14 treba pos 7: postavi 3 pa +4
  st.players[1].pos = 3;
  rec(st, 'sidekick', 'sidekick', 'up'); // seat0 pos 7 (ring 5), seat1 pos 7 (ring 14)
  eq(st.pending.seat, 1, 'aktivni igrač (seat1) prvi uzima');
  G.act(st, 1, { type: 'bm_pick', id: st.bmSupply[0] });
  eq(st.pending.seat, 0, 'zatim drugi');
}
{ // ponestalo karata
  const st = setup({ active: 1, pos: [0, 2] }); st.deck = []; st.players[0].hand = [card('enforcer')];
  rec(st, 'codebreaker', 'codebreaker', 'up'); // nema pomjeranja; sljedeći (seat0) ima 1 kartu
  T(st.over, 'kraj zbog nedostatka karata');
  eq(st.winner, 1, 'bliži hvatanju pobjeđuje (seat1 se pomakao 2 naprijed => d veći)');
}

// --- 18 Black Market karata ---
{ // Security Camera
  const st = setup({ active: 1, pos: [2, 9], bm: [['security_camera'], []] }); // seat1 ring 16 = home seat0
  rec(st, 'codebreaker', 'codebreaker', 'up');
  T(st.over && st.winner === 0 && /Security Camera/.test(st.reason), 'Security Camera');
}
{ // Getaway Car
  const st = setup({ active: 1, pos: [-1, 0], bm: [['getaway_car'], []] });
  rec(st, 'enforcer', 'codebreaker', 'up'); // seat0 -1 -> 0 (home) -> +3
  eq(st.players[0].pos, 3, 'Getaway Car +3');
  const s2 = setup({ active: 1, pos: [-1, 0], bm: [[], []] }); rec(s2, 'enforcer', 'codebreaker', 'up');
  eq(s2.players[0].pos, 0, 'bez Getaway Car-a nema bonusa');
}
{ // Mastermind
  const st = setup({ active: 1, tab: [['double_agent', 'enforcer', 'codebreaker', 'saboteur', 'daredevil', 'sentinel'], []], bm: [['mastermind'], []] });
  rec(st, 'sidekick', 'mole', 'up'); // seat0 dobija 7. različitog (sidekick)
  T(st.over && st.winner === 0, 'Mastermind (7 različitih)');
  const s2 = setup({ active: 1, tab: [['double_agent', 'enforcer', 'codebreaker', 'saboteur', 'daredevil'], []], bm: [['mastermind'], []] });
  rec(s2, 'sidekick', 'codebreaker', 'up'); T(!s2.over, 'Mastermind sa 6 ne pobjeđuje');
}
{ // The Boss
  const st = setup({ active: 1, tab: [['saboteur', 'saboteur'], []], bm: [['the_boss'], []] });
  rec(st, 'saboteur', 'codebreaker', 'up');
  eq(st.players[0].pos, 0, 'Boss: nema kretanja unazad'); T(st.over && st.winner === 0, 'Boss: 3 Saboteura = pobjeda');
  const s2 = setup({ active: 1, bm: [['the_boss'], []] }); rec(s2, 'mole', 'codebreaker', 'up'); eq(s2.players[0].pos, 0, 'Boss: Mole ne vuče unazad');
}
{ // Roadblock
  const st = setup({ active: 1, tab: [['double_agent'], []], bm: [[], ['roadblock']] });
  rec(st, 'double_agent', 'codebreaker', 'up'); // 2. DA = 6, ograničeno na 4
  eq(st.players[0].pos, 4, 'Roadblock ograničava na 4');
}
{ // Safe House
  const st = setup({ active: 1, pos: [0, 0], bm: [[], ['safe_house']] }); // seat1 na home (ring 7)
  st.players[0].pos = 9; // seat0 bi uhvatio (ring 7 = seat1 home)
  const out = G.decide(st); T(!out, 'Safe House sprečava hvatanje na home polju');
  const st2 = setup({ active: 1, pos: [9, 0] }); T(G.decide(st2) && G.decide(st2).winner === 0, 'bez Safe House se hvata');
}
{ // Sleeper Cell
  const st = setup({ active: 1, tab: [['enforcer', 'enforcer', 'enforcer'], []], bm: [['sleeper_cell'], []] });
  rec(st, 'enforcer', 'codebreaker', 'up'); T(st.over && st.winner === 0, 'Sleeper Cell 4 ista');
}
{ // Counterspy
  const st = setup({ active: 1, bm: [['counterspy'], []] });
  rec(st, 'double_agent', 'codebreaker', 'down'); // seat0 uzima codebreaker(0); seat1 dobija double agent (-1)
  eq(st.players[0].pos, 2, 'Counterspy +2 kad protivnik regrutira Double Agenta'); eq(st.players[1].pos, -1, 'DA -1');
}
{ // Briefcase
  const st = setup({ active: 0, bm: [['briefcase'], []] });
  G.act(st, 0, { type: 'play', up: st.players[0].hand[0].id, down: st.players[0].hand.find((c, i) => i && c.type !== st.players[0].hand[0].type).id });
  eq(st.players[0].hand.length, 5, 'Briefcase: ruka 5');
}
{ // Stunt Double
  const st = setup({ active: 1, tab: [['daredevil', 'daredevil'], []], bm: [['stunt_double'], []] });
  rec(st, 'daredevil', 'codebreaker', 'up');
  T(!st.over, 'Stunt Double: 3 Daredevila ne gube'); eq(st.players[0].pos, 5, 'Stunt Double +5');
}
{ // Underdog (seat0 dalje od hvatanja: d=12 -> dist0=12 > dist1=6)
  const st = setup({ active: 1, pos: [0, 3], bm: [['underdog'], []] });
  rec(st, 'enforcer', 'codebreaker', 'up'); eq(st.players[0].pos, 2, 'Underdog +1');
  const s2 = setup({ active: 1, pos: [3, 0], bm: [['underdog'], []] });
  rec(s2, 'enforcer', 'codebreaker', 'up'); eq(s2.players[0].pos, 4, 'Underdog neaktivan kad si bliže');
}
{ // Smuggler (+ lanac s Getaway Car: ring 5 + 2 = 7 = home seat1)
  // seat1 stoji na pos 12 (ring 1), Sidekick +4 -> pos 16 -> ring 5 (BM)
  }
{
  const st = setup({ active: 0, pos: [0, 12], bm: [[], ['smuggler', 'getaway_car']] });
  rec(st, 'sidekick', 'codebreaker', 'up'); // chooser seat1 uzima sidekick +4: pos 16 -> ring 5
  eq(st.phase, 'bm', 'seat1 na tržnici'); eq(st.pending.seat, 1, 'seat1 bira');
  const before = st.players[1].pos;
  G.act(st, 1, { type: 'bm_replace', id: 'x' }); // neispravno
  const pick = st.bmSupply.find((x) => true);
  G.act(st, 1, { type: 'bm_pick', id: pick });
  // ima 2 karte -> zamjena
  if (st.pending && st.pending.type === 'bm_replace') G.act(st, 1, { type: 'bm_replace', id: 'getaway_car' });
  // Smuggler (imao prije uzimanja) -> +2 : ring 7 = home seat1 -> Getaway Car (ako ga ima) +3
  const hasGC = st.players[1].bm.indexOf('getaway_car') >= 0;
  eq(st.players[1].pos, before + 2 + (hasGC ? 3 : 0), 'Smuggler +2 (i Getaway Car lanac ako je ostao)');
}
{ // Informant
  const st = setup({ active: 0, bm: [[], ['informant']] });
  st.players[0].hand = [card('enforcer'), card('saboteur'), card('mole'), card('sentinel')];
  G.act(st, 0, { type: 'play', up: st.players[0].hand[0].id, down: st.players[0].hand[1].id });
  G.act(st, 1, { type: 'recruit', choice: 'up' });
  eq(st.active, 1, 'potez prešao na informanta'); T(['enforcer', 'saboteur', 'mole', 'sentinel', 'double_agent', 'codebreaker', 'daredevil'].indexOf(st.players[1].peek) >= 0, 'Informant vidi kartu');
  T(st.players[0].hand.some((c) => c.type === st.players[1].peek), 'peek je stvarna karta iz protivnikove ruke');
  eq(G.viewFor(st, 0).peek, null, 'protivnik ne vidi peek');
}
{ // Forger
  const st = setup({ active: 0, bm: [['forger'], []] });
  st.players[0].hand = [card('enforcer'), card('enforcer'), card('mole'), card('sentinel')];
  eq(G.canPlayPair(st, 0, st.players[0].hand[0].id, st.players[0].hand[1].id), true, 'Forger: ista imena');
  const s2 = setup({ active: 0 }); s2.players[0].hand = [card('enforcer'), card('enforcer'), card('mole'), card('sentinel')];
  eq(G.canPlayPair(s2, 0, s2.players[0].hand[0].id, s2.players[0].hand[1].id), false, 'bez Forgera: ista imena zabranjena');
  s2.players[0].hand = [card('enforcer'), card('enforcer'), card('enforcer'), card('enforcer')];
  eq(G.canPlayPair(s2, 0, s2.players[0].hand[0].id, s2.players[0].hand[1].id), true, 'rijedak slučaj: sve karte iste');
}
{ // Double Life
  const st = setup({ active: 1, bm: [['double_life'], []] }); rec(st, 'mole', 'codebreaker', 'up');
  eq(st.players[0].pos, 3, 'Double Life: Mole +3');
}
{ // Long Arm
  const st = setup({ active: 1, pos: [8, 0], bm: [['long_arm'], []] }); // d = 1
  T(G.decide(st) && G.decide(st).winner === 0, 'Long Arm hvata na 1 polje'); const s2 = setup({ active: 1, pos: [8, 0] }); T(!G.decide(s2), 'bez Long Arm-a ne hvata');
}
{ // Shredder
  const st = setup({ active: 0, bm: [['shredder'], []] });
  st.players[0].discards = 4;
  eq(G.act(st, 0, { type: 'discard', card: st.players[0].hand[0].id }).ok, true, 'Shredder: 5. odbacivanje');
  const s2 = setup({ active: 0 }); s2.players[0].discards = 4;
  T(G.act(s2, 0, { type: 'discard', card: s2.players[0].hand[0].id }).error, 'bez Shreddera: max 4');
}
{ // Wiretap
  const st = setup({ active: 0, bm: [[], ['wiretap']] });
  const a = st.players[0].hand;
  G.act(st, 0, { type: 'play', up: a[0].id, down: a.find((c) => c.type !== a[0].type).id });
  T(G.viewFor(st, 1).play.down, 'Wiretap: chooser vidi skrivenu'); const s2 = setup({ active: 0 });
  const b = s2.players[0].hand; G.act(s2, 0, { type: 'play', up: b[0].id, down: b.find((c) => c.type !== b[0].type).id });
  eq(G.viewFor(s2, 1).play.down, null, 'bez Wiretapa skrivena karta je skrivena');
}
eq(G.BM_ORDER.length >= 15, true, 'najmanje 15 BM karata');
console.log(`${n} provjera, ${failed} palih; BM karata: ${G.BM_ORDER.length}`);
process.exit(failed ? 1 : 0);
