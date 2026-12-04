/* Agent Avenue: Infinity Edition — klijent */
(function () {
  'use strict';
  const G = window.AA;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const setHTML = (el, html) => { if (el._h !== html) { el.innerHTML = html; el._h = html; } };
  const S = { seenTab: null, handInit: false, lastPos: null, wasMine: false, view: null, code: null, token: null, seat: 0, selUp: null, selDown: null, es: null, logOpen: false, lastEndShown: false, prevHandIds: null, newHandIds: new Set() };

  // ---------- pomoćne ----------
  let toastT;
  function toast(msg, bad) {
    const t = $('toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, 2800);
  }
  async function post(path, body) {
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast(j.error || 'Greška', true); return null; }
      return j;
    } catch (e) { toast('Nema veze sa serverom.', true); return null; }
  }
  const save = () => { try { localStorage.setItem('aa_session', JSON.stringify({ code: S.code, token: S.token, seat: S.seat })); } catch (e) { /* */ } };
  const clearSave = () => { try { localStorage.removeItem('aa_session'); } catch (e) { /* */ } };
  const getName = () => { const v = $('nameInput').value.trim(); try { if (v) localStorage.setItem('aa_name', v); } catch (e) { /* */ } return v; };
  function show(id) { ['screen-home', 'screen-lobby', 'screen-game'].forEach((s) => $(s).classList.toggle('hidden', s !== id)); }

  // ---------- zvuk (sintetizovan, bez fajlova) ----------
  const Snd = {
    on: (() => { try { return localStorage.getItem('aa_sound') !== '0'; } catch (e) { return true; } })(), ctx: null,
    tone(f, d, type, vol, when) {
      if (!this.on) return;
      try {
        const C = this.ctx || (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
        if (C.state === 'suspended') C.resume();
        const t0 = C.currentTime + (when || 0), o = C.createOscillator(), g = C.createGain();
        o.type = type || 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        o.connect(g); g.connect(C.destination); o.start(t0); o.stop(t0 + d + 0.02);
      } catch (e) { /* zvuk nije kritičan */ }
    },
    pick() { this.tone(660, 0.06, 'triangle', 0.06); },
    step() { this.tone(300 + Math.random() * 60, 0.07, 'square', 0.025); },
    turn() { this.tone(523, 0.12, 'sine', 0.07); this.tone(784, 0.16, 'sine', 0.07, 0.11); },
    win() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.08, i * 0.13)); },
    lose() { [392, 330, 262].forEach((f, i) => this.tone(f, 0.28, 'sawtooth', 0.04, i * 0.18)); }
  };
  const syncSoundBtn = () => { const b = $('btnSound'); if (b) b.textContent = Snd.on ? '🔊' : '🔇'; };
  $('btnSound').onclick = () => { Snd.on = !Snd.on; try { localStorage.setItem('aa_sound', Snd.on ? '1' : '0'); } catch (e) { /* */ } syncSoundBtn(); Snd.pick(); };
  syncSoundBtn();
  // učitaj slike unaprijed da se kartice nikad ne pojavljuju "na pola"
  G.AGENT_ORDER.forEach((t) => { const i = new Image(); i.src = `assets/agents/${t}.webp`; });
  ['green_house', 'blue_house', 'black_market'].forEach((n) => { const i = new Image(); i.src = `assets/icons/${n}.webp`; });

  // ---------- veza ----------
  let unloading = false;
  window.addEventListener('beforeunload', () => { unloading = true; });
  window.addEventListener('pagehide', () => { unloading = true; });
  function connect() {
    if (S.es) S.es.close();
    const es = new EventSource(`/api/events?code=${encodeURIComponent(S.code)}&token=${encodeURIComponent(S.token)}`);
    S.es = es;
    es.addEventListener('state', (e) => { S.view = JSON.parse(e.data); render(); });
    es.onerror = async () => {
      if (es.readyState !== 2 || unloading || S.es !== es) return;
      let gone = false;
      try { const r = await fetch(`/api/check?code=${encodeURIComponent(S.code)}&token=${encodeURIComponent(S.token)}`); gone = r.status === 404; } catch (e) { /* mreža */ }
      if (unloading || S.es !== es) return;
      if (gone) { clearSave(); S.view = null; toast('Soba više ne postoji (server se restartovao?).', true); show('screen-home'); }
      else setTimeout(() => { if (S.es === es && S.code) connect(); }, 2000);
    };
  }
  function resetAnim() { S.tugPos = null; S.seenTab = null; S.handInit = false; S.lastPos = null; S.wasMine = false; document.title = 'Agent Avenue - Infinity Edition'; }
  function enter(j) { resetAnim(); S.code = j.code; S.token = j.token; S.seat = j.seat; S.selUp = S.selDown = null; save(); connect(); }
  function leave() { resetAnim(); disp[0] = disp[1] = null; if (S.es) S.es.close(); clearSave(); S.view = null; S.code = null; closeModal(); history.replaceState(null, '', location.pathname); show('screen-home'); }

  $('btnCreate').onclick = async () => { const n = getName(); const j = await post('/api/create', { name: n }); if (j) enter(j); };
  $('btnBot').onclick = async () => { const n = getName(); const j = await post('/api/create', { name: n, bot: true }); if (j) enter(j); };
  $('btnJoin').onclick = async () => {
    const code = $('codeInput').value.trim().toUpperCase();
    if (code.length !== 4) return toast('Upiši kod sobe (4 slova).', true);
    const j = await post('/api/join', { code, name: getName() }); if (j) enter(j);
  };
  $('codeInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btnJoin').click(); });
  $('btnRules').onclick = $('btnRules2').onclick = openRules;
  $('btnQuit').onclick = () => { if (confirm('Napustiti partiju?')) leave(); };
  $('btnLeaveLobby').onclick = leave;
  $('btnLogOpen').onclick = openLog;
  $('btnCopyLink').onclick = async () => {
    const link = `${location.origin}${location.pathname}?room=${S.code}`;
    try { await navigator.clipboard.writeText(link); toast('Link kopiran! Pošalji ga prijatelju.'); } catch (e) { prompt('Kopiraj link:', link); }
  };

  // ---------- crtanje karata ----------
  function iconInfo(ic) {
    if (ic === 'WIN') return { cls: 'w', txt: '✔' };
    if (ic === 'LOSE') return { cls: 'l', txt: '✖' };
    if (ic > 0) return { cls: 'p', txt: '+' + ic };
    if (ic < 0) return { cls: 'n', txt: String(ic) };
    return { cls: 'z', txt: '0' };
  }
  function iconHTML(ic, on) { const i = iconInfo(ic); return `<li class="${i.cls}${on ? ' on' : ''}">${i.txt.replace('+', '')}</li>`; }
  function agentCard(card, o) {
    o = o || {};
    const A = G.AGENTS[card.type];
    const lvl = o.level;
    const icons = A.icons.map((ic, i) => iconHTML(ic, lvl === i)).join('');
    const badge = o.badge && lvl !== undefined ? (() => { const i = iconInfo(A.icons[lvl]); return `<div class="lvlbadge ${i.cls}">${i.txt}</div>`; })() : '';
    const tip = `${A.name}: ${A.icons.map((i) => (i === 'WIN' ? 'POBJEDA' : i === 'LOSE' ? 'PORAZ' : i)).join(' / ')}`;
    return `<div class="card agent t-${card.type} sz-${o.size || 'slot'}${o.cls ? ' ' + o.cls : ''}" data-id="${esc(card.id)}" title="${esc(tip)}">
      <div class="art"><img class="agent-art-img" src="assets/agents/${card.type}.webp" alt="${esc(A.name)}" draggable="false" decoding="async" onerror="this.remove();this.parentNode.querySelector('.art-fallback').style.display='grid'"><span class="art-fallback">${A.emoji}</span></div>
      <ul class="icons">${icons}</ul>${badge}<div class="ch">${esc(A.name)}</div>${o.ribbon ? `<div class="ribbon">${o.ribbon}</div>` : ''}</div>`;
  }
  function backCard(w, cls) { return `<div class="card back${cls ? ' ' + cls : ''}"${w ? ` style="--w:${w}px"` : ''}><div class="bk"><i>🕵️</i>AGENT<br>AVENUE</div></div>`; }
  function bmCard(id, o) {
    o = o || {}; const B = G.BM[id];
    return `<div class="card bm${o.cls ? ' ' + o.cls : ''}" data-bm="${id}"><div class="bmh"><span class="inf">∞</span>${esc(B.name)}</div><div class="art">${B.emoji}</div><p class="txt">${esc(B.text)}</p></div>`;
  }
  function bmChip(id) { const B = G.BM[id]; return `<div class="bmchip"><div class="em">${B.emoji}</div><div><b>∞ ${esc(B.name)}</b><span>${esc(B.text)}</span></div></div>`; }
  function tableauHTML(tab) {
    if (!tab.length) return '<div class="empty">Još nema regrutovanih agenata.</div>';
    const groups = {};
    tab.forEach((c) => { (groups[c.type] = groups[c.type] || []).push(c); });
    return G.AGENT_ORDER.filter((t) => groups[t]).map((t) => {
      const n = groups[t].length, top = groups[t][n - 1];
      const fresh = S.seenTab && !S.seenTab.has(top.id);
      return `<div class="stack${n > 1 ? ' multi' : ''}">${n > 1 ? `<span class="cnt">×${n}</span>` : ''}${agentCard(top, { size: 'tab', badge: true, level: Math.min(n, 3) - 1, cls: fresh ? 'card-recruit' : '' })}</div>`;
    }).join('');
  }

  // ---------- render ----------
  function render() {
    const v = S.view; if (!v) return;
    if (!v.started) {
      show('screen-lobby'); $('lobbyCode').textContent = v.code; return;
    }
    show('screen-game');
    const g = v.game, me = v.you, opp = 1 - me;
    S.seat = me;
    if (g.turn === 1 && S.seenTab && S.handInit) resetAnim();
    $('roomChip').textContent = `Soba ${v.code}`;
    $('turnChip').textContent = `Potez ${g.turn}`;
    renderPrompt(v, g, me);
    renderPanels(v, g, me, opp);
    renderBoardCenter(v, g, me);
    renderTable(v, g, me);
    renderHand(v, g, me);
    animateMeeples(g);
    renderModal(v, g, me);
    S.seenTab = new Set(g.me.tableau.concat(g.opp.tableau).map((c) => c.id));
  }

  function renderPrompt(v, g, me) {
    const el = $('prompt'); const act = g.active; const aName = esc(g.names[act]); let html = '', mine = false;
    const chooser = 1 - act;
    if (g.over) html = `🏁 Igra je završena. ${esc(g.reason)}`;
    else if (g.phase === 'play') {
      if (act === me) { mine = true; html = '🃏 <b>Tvoj potez:</b> odaberi 1 kartu <b>licem gore</b> i 1 kartu <b>licem dolje</b> (različita imena), pa klikni „Odigraj".'; }
      else html = `⏳ <b>${aName}</b> bira karte za igranje…`;
      if (g.peek && act === me) html += ` <span class="peek">📞 Informant: protivnik drži <b>${esc(G.AGENTS[g.peek].name)}</b></span>`;
    } else if (g.phase === 'recruit') {
      if (chooser === me) { mine = true; html = `🤝 <b>${aName}</b> je odigrao dvije karte. Izaberi koju ćeš <b>regrutovati</b> — drugu dobija on.`; }
      else html = `⏳ <b>${esc(g.names[chooser])}</b> bira koju će kartu regrutovati…`;
    } else if (g.phase === 'bm') {
      const p = g.pending;
      if (p.seat === me) { mine = true; html = p.type === 'bm_pick' ? '🕶️ <b>Crna tržnica!</b> Izaberi 1 kartu.' : '🔄 Već imaš 2 akcione karte — izaberi koju zamjenjuješ.'; }
      else html = `🕶️ <b>${esc(g.names[p.seat])}</b> je na Crnoj tržnici i bira kartu…`;
    } else html = '…';
    let btns = '';
    if (!g.over && g.phase === 'play' && act === me) {
      btns = '';
    } else if (!g.over && g.phase === 'recruit' && chooser === me) {
      btns = '<button class="btn primary" data-rec="up">Regrutuj GORNJU ⬆</button><button class="btn primary" data-rec="down">Regrutuj SKRIVENU 🂠</button>';
    }
    el.className = 'prompt' + (mine ? ' mine' : '');
    setHTML(el, `<div class="ptext">${html}</div>${btns ? `<div class="pbtns">${btns}</div>` : ''}`);
    if (mine && !S.wasMine) Snd.turn();
    S.wasMine = mine;
    document.title = mine && !g.over ? '🟡 Tvoj potez! — Agent Avenue' : 'Agent Avenue - Infinity Edition';
    el.querySelectorAll('[data-rec]').forEach((b) => { b.onclick = () => doAction({ type: 'recruit', choice: b.dataset.rec }); });
  }

  function dotHTML(seat) { return `<span class="dot s${seat}"></span>`; }
  function renderPanels(v, g, me, opp) {
    const pn = (seat, isMe) => {
      const P = isMe ? g.me : g.opp;
      const online = v.online[seat];
      const backs = isMe ? '' : `<div class="sec">Ruka</div><div class="backs">${Array.from({ length: P.handCount }, () => backCard(46)).join('') || '<span class="empty">prazna</span>'}</div>`;
      return `<div class="pname">${dotHTML(seat)} ${esc(g.names[seat])}${isMe ? ' <small>(ti)</small>' : ''}
          ${g.active === seat && !g.over ? '<span class="tag">NA POTEZU</span>' : ''}${online ? '' : '<span class="tag off">offline</span>'}</div>
        <div class="meta">Odbacivanja: ${P.discards}/${P.discardLimit} · Ruka do ${P.handSize}${isMe ? ` · Ruka: ${P.hand.length}` : ''}</div>
        ${backs}
        <div class="sec">Agenti u igri</div><div class="tableau">${tableauHTML(P.tableau)}</div>
        <div class="sec">Black Market (${P.bm.length}/2)</div><div class="bmlist">${P.bm.length ? P.bm.map(bmChip).join('') : '<div class="empty">Nema akcionih karata.</div>'}</div>`;
    };
    $('oppPanel').className = 'panel' + (g.active === opp && !g.over ? ' active' : '');
    $('mePanel').className = 'panel' + (g.active === me && !g.over ? ' active' : '');
    setHTML($('oppPanel'), pn(opp, false));
    const lp = $('logPanel'); const lh = `<div class="sec" style="margin-top:0">Dnevnik</div><div class="log" id="sideLog">${logHTML(g)}</div>`; if (lp._h !== lh) { setHTML(lp, lh); const sl = $('sideLog'); sl.scrollTop = sl.scrollHeight; }
    setHTML($('mePanel'), pn(me, true));
  }

  function renderBoardCenter(v, g, me) {
    const d0 = g.dist[0], d1 = g.dist[1];
    const pos = Math.max(3, Math.min(97, (d0 / 18) * 100));
    setHTML($('bcenter'), `
      <div class="tuglbl"><span>${dotHTML(0)} ${esc(g.names[0])}</span><span>${esc(g.names[1])} ${dotHTML(1)}</span></div>
      <div class="tugbar"><i></i></div>
      <div class="deckrow"><span>🂠 Agent: <b>${g.deckCount}</b></span><span>🕶️ Tržnica: <b>${g.bmDeckCount}</b></span></div>`);
    const tb = document.querySelector('#bcenter .tugbar i');
    if (tb) {
      if (S.tugPos === undefined || S.tugPos === null) S.tugPos = pos;
      tb.style.left = S.tugPos + '%';
      if (S.tugPos !== pos) { S.tugPos = pos; requestAnimationFrame(() => requestAnimationFrame(() => { tb.style.left = pos + '%'; })); }
    }
    buildBoardOnce();
  }

  // ----- ploča -----
  let boardBuilt = false, meepleEls = [null, null], cellEls = [];
  function buildBoardOnce() {
    if (boardBuilt) return; boardBuilt = true;
    const b = $('board'); const arrows = ['→', '↓', '←', '↑'];
    G.COORDS.forEach((c, i) => {
      const el = document.createElement('div');
      let cls = 'cell', ico = '';
      if (i === G.HOMES[0]) { cls += ' home0'; ico = '🏠'; } else if (i === G.HOMES[1]) { cls += ' home1'; ico = '🏠'; }
      if (G.BMS.indexOf(i) !== -1) { cls += ' bm'; ico = '🕶️'; }
      el.className = cls; el.style.gridColumn = c[0] + 1; el.style.gridRow = c[1] + 1;
      const dir = i <= 4 ? 0 : i <= 8 ? 1 : i <= 13 ? 2 : 3;
      const iconSrc = i === G.HOMES[0] ? 'assets/icons/green_house.webp' : i === G.HOMES[1] ? 'assets/icons/blue_house.webp' : G.BMS.includes(i) ? 'assets/icons/black_market.webp' : '';
      const fallbackIcon = i === G.HOMES[0] || i === G.HOMES[1] ? '🏠' : G.BMS.includes(i) ? '🕶️' : '';
      el.innerHTML = `<span class="n">${i}</span>${ico ? `<span class="ico">${iconSrc ? `<img src="${iconSrc}" alt="" onerror="this.remove();this.nextElementSibling.style.display='block'">` : ''}<span class="ico-fallback">${fallbackIcon}</span></span>` : `<span class="arr">${arrows[dir]}</span>`}`;
      b.insertBefore(el, $('bcenter')); cellEls[i] = el;
    });
    const meeSVG = '<svg viewBox="0 0 100 100"><path d="M50 8c-9 0-15 6-15 14 0 5 2 9 6 12-10 4-20 13-22 26-1 6 3 8 8 8h10c-1 9-4 15-10 20-3 3-1 6 3 6h60c4 0 6-3 3-6-6-5-9-11-10-20h10c5 0 9-2 8-8-2-13-12-22-22-26 4-3 6-7 6-12 0-8-6-14-15-14z" fill="currentColor" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>';
    [0, 1].forEach((s) => { const m = document.createElement('div'); m.className = `meeple s${s}`; m.innerHTML = meeSVG; $('meeples').appendChild(m); meepleEls[s] = m; });
  }
  const disp = [null, null], timers = [null, null];
  const cellPct = (r) => { const c = G.COORDS[r]; return [(c[0] + 0.5) / 6 * 100, (c[1] + 0.5) / 5 * 100]; };
  function placeMeeples() {
    const rings = [0, 1].map((s) => G.ringOf(s, disp[s]));
    [0, 1].forEach((s) => {
      const [x, y] = cellPct(rings[s]); const m = meepleEls[s];
      const same = rings[0] === rings[1];
      m.style.left = (x + (same ? (s === 0 ? -3.6 : 3.6) : 0)) + '%';
      m.style.top = y + '%';
      m.classList.toggle('me', s === S.seat);
      m.style.zIndex = same ? 5 + s : 5;
    });
    cellEls.forEach((c, i) => { c.classList.toggle('occ0', i === rings[0]); c.classList.toggle('occ1', i === rings[1]); });
  }
  function popDelta(s, n, delay) {
    setTimeout(() => {
      const [x, y] = cellPct(G.ringOf(s, disp[s] === null ? 0 : disp[s]));
      const p = document.createElement('div');
      p.className = 'mpop ' + (n > 0 ? 'p' : 'n'); p.textContent = n > 0 ? '+' + n : String(n);
      p.style.left = x + '%'; p.style.top = y + '%';
      $('meeples').appendChild(p); setTimeout(() => p.remove(), 1600);
    }, delay);
  }
  function animateMeeples(g) {
    const fresh = g.turn === 1 && g.pos[0] === 0 && g.pos[1] === 0;
    [0, 1].forEach((s) => {
      const target = g.pos[s];
      if (disp[s] === null || fresh) { clearInterval(timers[s]); disp[s] = target; return; }
      const diff = target - (S.lastPos ? S.lastPos[s] : disp[s]);
      const dist = Math.abs(target - disp[s]);
      if (diff !== 0 && dist > 0) popDelta(s, diff, dist * 150);
      clearInterval(timers[s]);
      if (dist === 0) return;
      const every = Math.max(90, Math.min(200, 1000 / dist));
      timers[s] = setInterval(() => {
        if (disp[s] === target) { clearInterval(timers[s]); return; }
        disp[s] += Math.sign(target - disp[s]); placeMeeples();
        const m = meepleEls[s]; m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop'); Snd.step();
      }, every);
    });
    S.lastPos = g.pos.slice();
    placeMeeples();
  }

  // ----- tržnica + zona igranja -----
  function canPlayPairClient(g, a, b) {
    const hand = g.me.hand; const ca = hand.find((c) => c.id === a), cb = hand.find((c) => c.id === b);
    if (!ca || !cb || a === b) return false;
    if (ca.type !== cb.type) return true;
    if (g.me.bm.indexOf('forger') !== -1) return true;
    return hand.every((c) => c.type === ca.type);
  }
  function renderTable(v, g, me) {
    setHTML($('supplyZone'), `<div class="pname">🕶️ Ponuda Crne tržnice</div><div class="meta">Sve karte su trajne (∞). Staješ li tačno na tržnicu — uzmi 1.</div><div class="bmlist" style="margin-top:8px">${g.bmSupply.map(bmChip).join('')}</div>`);
    let h = '';
    const act = g.active, chooser = 1 - act;
    if (g.phase === 'play' && act === me) {
      const slot = (key, label) => {
        const id = S[key]; const c = id && g.me.hand.find((x) => x.id === id);
        return `<div class="slot" data-slot="${key}">${c ? agentCard(c, { size: 'slot', cls: 'clickable' }) : `<div class="ph sz-slot">?</div>`}<div>${label}</div></div>`;
      };
      h = `<h4><span>Tvoje karte za ovaj potez</span><span>klik na kartu u ruci ↓</span></h4><div class="slots">${slot('selUp', 'GORE (vidljiva)')}${slot('selDown', 'DOLJE (skrivena)')}</div>`;
    } else if (g.phase === 'recruit' && g.play) {
      const down = g.play.down;
      if (chooser === me) {
        h = `<h4><span>Odluči koga regrutuješ</span></h4><div class="slots">
          <div class="slot">${agentCard(g.play.up, { size: 'slot' })}<div>GORE (vidljiva)</div></div>
          <div class="slot">${down ? agentCard(down, { size: 'slot' }) : backCard(0, 'sz-slot')}<div>${down ? 'DOLJE (Wiretap 🎧)' : 'DOLJE (skrivena)'}</div></div></div>`;
      } else {
        h = `<h4><span>Tvoje odigrane karte</span></h4><div class="slots">
          <div class="slot">${agentCard(g.play.up, { size: 'slot' })}<div>GORE</div></div>
          <div class="slot">${g.play.down ? agentCard(g.play.down, { size: 'slot' }) : backCard(0, 'sz-slot')}<div>DOLJE</div></div></div>`;
      }
    } else if (g.lastPlay) {
      const L = g.lastPlay;
      const animateReveal = S.lastPlayAnimTurn !== L.turn;
      S.lastPlayAnimTurn = L.turn;
      const who = (s) => esc(g.names[s]);
      const upOwner = L.choice === 'up' ? L.chooser : L.active, downOwner = L.choice === 'down' ? L.chooser : L.active;
      h = `<h4><span>Otkrivanje prethodnog poteza</span><span class="reveal-note">Obje karte su sada otkrivene</span></h4><div class="slots">
        <div class="slot ${animateReveal ? 'slot-reveal' : ''}">${agentCard(L.up, { size: 'slot', cls: animateReveal ? 'card-reveal' : '' })}<div>GORE → <b>${who(upOwner)}</b></div></div>
        <div class="slot ${animateReveal ? 'slot-reveal delay' : ''}">${agentCard(L.down, { size: 'slot', cls: animateReveal ? 'card-reveal' : '' })}<div>DOLJE → <b>${who(downOwner)}</b></div></div></div>`;
    } else h = `<h4><span>Zona igranja</span></h4><div class="empty" style="text-align:center;padding:18px 0">Odigrane karte će se pojaviti ovdje.</div>`;
    setHTML($('playZone'), h);
    document.querySelectorAll('[data-slot]').forEach((s) => { s.onclick = () => { S[s.dataset.slot] = null; render(); }; });
  }

  // ----- ruka (karte se ponovo koriste po ID-u => glatke tranzicije, bez treperenja) -----
  function renderHand(v, g, me) {
    const mine = g.phase === 'play' && g.active === me && !g.over;
    const hand0 = g.me.hand;
    if (S.selUp && !hand0.some((c) => c.id === S.selUp)) S.selUp = null;
    if (S.selDown && !hand0.some((c) => c.id === S.selDown)) S.selDown = null;
    if (!mine) S.selUp = S.selDown = null;
    const bar = $('handBar');
    if (!$('hand')) bar.innerHTML = '<div class="hand" id="hand"></div><div class="handinfo" id="handInfo"></div>';
    const hand = $('hand');
    const existing = new Map();
    [...hand.children].forEach((e) => { if (e.dataset && e.dataset.id) existing.set(e.dataset.id, e); else e.remove(); });
    const ordered = [];
    hand0.forEach((c, idx) => {
      const tag = c.id === S.selUp ? 'GORE' : c.id === S.selDown ? 'DOLJE' : '';
      let el = existing.get(c.id);
      if (!el) {
        const t = document.createElement('div');
        t.innerHTML = agentCard(c, { size: 'hand', cls: S.handInit ? 'card-drawn' : '' });
        el = t.firstElementChild; el.tabIndex = 0; el.setAttribute('role', 'button');
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
        const img = el.querySelector('img'); if (img) img.addEventListener('animationend', () => {}); // placeholder za buduće
        el.addEventListener('animationend', () => el.classList.remove('card-drawn'));
      }
      existing.delete(c.id);
      el.classList.toggle('clickable', mine); el.classList.toggle('dim', !mine); el.classList.toggle('sel', !!tag);
      el.setAttribute('aria-pressed', tag ? 'true' : 'false');
      let r = el.querySelector('.ribbon');
      if (tag) { if (!r) { r = document.createElement('div'); r.className = 'ribbon'; el.appendChild(r); } r.textContent = tag; } else if (r) r.remove();
      el.onclick = mine ? () => selectCard(c.id) : null;
      ordered.push(el);
    });
    existing.forEach((e) => e.remove());
    ordered.forEach((el, i) => { if (hand.children[i] !== el) hand.insertBefore(el, hand.children[i] || null); });
    if (!ordered.length) hand.innerHTML = '<div class="empty" style="color:#cfe">Ruka je prazna.</div>';
    S.handInit = true;

    const nSel = (S.selUp ? 1 : 0) + (S.selDown ? 1 : 0);
    const canDiscard = mine && nSel === 1 && g.me.discards < g.me.discardLimit && g.deckCount > 0;
    const canPlay = mine && S.selUp && S.selDown && canPlayPairClient(g, S.selUp, S.selDown);
    setHTML($('handInfo'), `<div>Ruka: <b>${hand0.length}</b> / ${g.me.handSize}</div>
      <div>Odbacivanja: <b>${g.me.discards}/${g.me.discardLimit}</b></div>
      ${mine ? `<button class="btn primary small" id="btnPlayHand" ${canPlay ? '' : 'disabled'}>Odigraj ▶<kbd>Enter</kbd></button>` : ''}
      <button class="btn small" id="btnDiscard" ${canDiscard ? '' : 'disabled'} title="Odaberi tačno jednu kartu, odbaci je i povuci novu">♻ Odbaci odabranu</button>`);
    const bp = $('btnPlayHand'); if (bp) bp.onclick = () => doAction({ type: 'play', up: S.selUp, down: S.selDown }, () => { S.selUp = S.selDown = null; });
    const bd = $('btnDiscard'); if (bd) bd.onclick = () => { const id = S.selUp || S.selDown; S.selUp = S.selDown = null; doAction({ type: 'discard', card: id }); };
  }
  function selectCard(id) {
    if (S.selUp === id) S.selUp = null; else if (S.selDown === id) S.selDown = null;
    else if (!S.selUp) S.selUp = id; else if (!S.selDown) S.selDown = id; else S.selDown = id;
    Snd.pick(); render();
  }

  async function doAction(action, after) {
    const j = await post('/api/action', { code: S.code, token: S.token, action });
    if (j && after) after();
  }

  // ---------- modali ----------
  function openModal(html, kind) { $('modalCard').innerHTML = html; $('modalCard').dataset.kind = kind || ''; $('modal').classList.remove('hidden'); }
  function closeModal() { $('modal').classList.add('hidden'); $('modalCard').dataset.kind = ''; if (S.view && S.view.started) render(); }
  $('modal').addEventListener('click', (e) => { if (e.target === $('modal') && $('modalCard').dataset.kind !== 'bm' && $('modalCard').dataset.kind !== 'end') closeModal(); });

  function renderModal(v, g, me) {
    const kind = $('modalCard').dataset.kind;
    const needsBm = g.phase === 'bm' && g.pending && g.pending.seat === me;
    if ((kind === 'log' || kind === 'rules') && !needsBm) { if (kind === 'log') refreshLog(); return; }
    if (g.over) {
      const win = g.winner === me;
      if (!S.endSounded) { S.endSounded = true; win ? Snd.win() : Snd.lose(); }
      openModal(`<div class="endbanner ${win ? 'win' : 'lose'}"><p class="trophy">${win ? '🏆' : '🕵️'}</p><h2>${win ? 'POBJEDA!' : 'PORAZ'}</h2>
        <p>${esc(g.reason)}</p>
        <div class="row"><button class="btn primary big" id="btnRematch">${v.rematch[me] ? 'Čekam protivnika…' : '🔁 Revanš'}</button><button class="btn big" id="btnLog2">📜 Dnevnik</button><button class="btn big" id="btnExit">Izađi</button></div>
        ${v.rematch[1 - me] && !v.vsBot ? '<p class="center">Protivnik želi revanš!</p>' : ''}</div>`, 'end');
      $('btnRematch').onclick = () => post('/api/rematch', { code: S.code, token: S.token });
      $('btnExit').onclick = leave;
      $('btnLog2').onclick = () => { closeModal(); openLog(); };
      return;
    }
    if (kind === 'end') { S.endSounded = false; closeModal(); }
    const p = g.pending;
    if (g.phase === 'bm' && p && p.seat === me) {
      if (p.type === 'bm_pick') {
        openModal(`<h2>🕶️ Crna tržnica</h2><p>Staješ na Crnu tržnicu — uzmi <b>1</b> kartu. Sve karte su <b>trajne (∞)</b>. Možeš imati najviše 2; treću moraš zamijeniti nekom od svojih.</p>
          <div class="row">${g.bmSupply.map((id) => bmCard(id, { cls: 'clickable' })).join('')}</div>
          <p class="meta center">Tvoje karte: ${g.me.bm.length ? g.me.bm.map((id) => G.BM[id].emoji + ' ' + G.BM[id].name).join(', ') : 'nema'}</p>`, 'bm');
        document.querySelectorAll('#modalCard [data-bm]').forEach((el) => { el.onclick = () => doAction({ type: 'bm_pick', id: el.dataset.bm }); });
      } else {
        openModal(`<h2>🔄 Zamijeni kartu</h2><p>Već imaš 2 akcione karte. Uzimaš <b>${esc(G.BM[p.newCard].name)}</b> — izaberi koju od svojih odbacuješ (ide na dno špila Crne tržnice).</p>
          <div class="row">${bmCard(p.newCard, { cls: 'sel' })}<div style="align-self:center;font-size:30px">⇄</div>${g.me.bm.map((id) => bmCard(id, { cls: 'clickable' })).join('')}</div>`, 'bm');
        document.querySelectorAll('#modalCard .clickable[data-bm]').forEach((el) => { el.onclick = () => doAction({ type: 'bm_replace', id: el.dataset.bm }); });
      }
      return;
    }
    if (kind === 'bm') closeModal();
  }

  function logHTML(g) { return g.log.map((l) => `<div>${esc(l.t)}</div>`).join(''); }
  function refreshLog() {
    const g = S.view && S.view.game; const lg = document.querySelector('#modalCard .log'); if (!g || !lg) return;
    lg.innerHTML = logHTML(g); lg.scrollTop = lg.scrollHeight;
  }
  function openLog() {
    const g = S.view && S.view.game; if (!g) return;
    openModal(`<h2>📜 Dnevnik</h2><div class="log" style="max-height:60vh"></div><div class="row"><button class="btn" id="btnCloseM">Zatvori</button></div>`, 'log');
    $('btnCloseM').onclick = closeModal;
    refreshLog();
  }

  function openRules() {
    const bm = G.BM_ORDER.map((id) => `<div class="bmchip"><div class="em">${G.BM[id].emoji}</div><div><b>∞ ${esc(G.BM[id].name)}</b><span>${esc(G.BM[id].text)}</span></div></div>`).join('');
    const ag = G.AGENT_ORDER.map((t) => {
      const A = G.AGENTS[t];
      const ic = A.icons.map((i) => (i === 'WIN' ? '✔ pobjeda' : i === 'LOSE' ? '✖ poraz' : i > 0 ? '+' + i : i)).join(' / ');
      return `<li><b>${A.emoji} ${A.name}</b> ×${A.count}: ${ic}</li>`;
    }).join('');
    openModal(`<div class="rules"><h2>📖 Pravila</h2>
      <p>Svaki igrač ima figuru na svom home polju. Cilj: <b>uhvati protivnikovu figuru</b> prije nego on uhvati tvoju. Figure se kreću u smjeru kazaljke na satu; uhvatiš ga kad tvoja figura <b>dosegne ili pretekne</b> njegovu poziciju (kretanje unazad je takođe bitno).</p>
      <h3>Potez</h3>
      <ul><li><b>1. Igranje:</b> odigraj 2 karte iz ruke — jednu licem gore, jednu licem dolje — s <b>različitim imenima</b>. Prije toga možeš odbaciti kartu i povući novu (najviše 4× u cijeloj igri). Nakon igranja dopuni ruku na 4.</li>
        <li><b>2. Regrutacija:</b> protivnik bira jednu od dvije karte i regrutuje je; drugu moraš regrutovati ti. Pogledaj koliko karata tog imena imaš u igri (uključujući novu): 1 → gornja ikona, 2 → srednja, 3+ → donja. Oba igrača se odmah pomjeraju po ikoni svoje nove karte (pozitivno = naprijed, negativno = nazad).</li>
        <li><b>Black Market:</b> ako se nakon pomjeranja <b>tačno zaustaviš</b> na crnoj tržnici (🕶️, 2 ugla), uzmi 1 od 3 karte u ponudi. Prelazak preko polja ne računa. Ako je protivnik takođe stao na tržnicu, prvi uzima igrač na potezu.</li>
        <li><b>3. Kraj:</b> provjerava se pobjeda/poraz. Samo na kraju poteza! Ako oba igrača ispune uvjet, pobjeđuje igrač na potezu.</li></ul>
      <h3>Uvjeti pobjede / poraza</h3>
      <ul><li>Uhvatiš protivnikovu figuru → pobjeda</li><li>3 Codebreakera u igri → pobjeda</li><li>3 Daredevila u igri → poraz</li>
        <li>Nestane karata: ako je špil prazan i protivniku (idućem na potezu) ostane manje od 2 karte, pobjeđuje igrač koji je bliže hvatanju (neriješeno → igrač na potezu).</li></ul>
      <h3>Karte agenata (38) — ikone 1. / 2. / 3.+</h3><ul>${ag}</ul>
      <h3>Black Market (${G.BM_ORDER.length} trajnih karata)</h3>
      <p>Sve karte s Crne tržnice su <b>beskonačne (∞)</b> — djeluju do kraja igre, nema jednokratnih. Smiješ imati najviše <b>2</b>. Ako povučeš 3., moraš zamijeniti jednu od svojih; stara ide na dno špila Crne tržnice.</p>
      <div class="bmgrid">${bm}</div>
      <div class="row"><button class="btn primary" id="btnCloseM">Zatvori</button></div></div>`, 'rules');
    $('btnCloseM').onclick = closeModal;
  }

  // ---------- tipkovnica ----------
  document.addEventListener('keydown', (e) => {
    if (/INPUT|TEXTAREA/.test((e.target.tagName || ''))) return;
    const m = $('modal');
    if (!m.classList.contains('hidden')) { if (e.key === 'Escape' && !['bm', 'end'].includes($('modalCard').dataset.kind)) closeModal(); return; }
    if (e.key === 'Enter') { const b = $('btnPlayHand'); if (b && !b.disabled) { e.preventDefault(); b.click(); } return; }
    if (/^[1-9]$/.test(e.key)) { const c = $('hand') && $('hand').children[+e.key - 1]; if (c && c.classList.contains('clickable')) c.click(); }
  });

  // ---------- start ----------
  (function init() {
    try { const n = localStorage.getItem('aa_name'); if (n) $('nameInput').value = n; } catch (e) { /* */ }
    const room = new URLSearchParams(location.search).get('room');
    if (room) $('codeInput').value = room.toUpperCase().slice(0, 4);
    let saved = null; try { saved = JSON.parse(localStorage.getItem('aa_session') || 'null'); } catch (e) { /* */ }
    if (saved && saved.code && saved.token && !(room && room.toUpperCase() !== saved.code)) {
      S.code = saved.code; S.token = saved.token; S.seat = saved.seat; connect();
    } else show('screen-home');
  })();
})();
