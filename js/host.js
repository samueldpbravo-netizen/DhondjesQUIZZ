// Host-scherm (het grote scherm): maakt het spel en de code, beheert spelers,
// toont de vragen en spelletjes en telt de punten.
//
// Database-structuur onder games/{pin}:
//   createdAt, title
//   config   { teamMode, teams: { t1: {name}, ... } }
//   players  { playerId: { name, teamId, joinedAt } }        <- geschreven door spelers
//   answers  { q{nr}: { playerId: { v, ms } } }              <- geschreven door spelers
//   scores   { playerId: { total, last, lastQn, frac, detail, answered, msg } } <- door host
//   state    { phase, qn, roundId, roundName, ... }
//   played   { roundId: true }
//   whois    { hints: { playerId: tekst } }                  <- Wie is het?
//   teampick { playerId: 1 | 2 }                             <- Teamspel
//   hide     { spots: { playerId: {x, y} }, found: { playerId: { anderId: true } } }
//   iq       { group: { playerId: groepId }, req: { naarId: { vanId: true } }, prog: { playerId: {pts, n} } }
//
// Fases: lobby -> select -> (ronde) -> select -> ... -> end
//   quiz:   question -> reveal -> ...
//   whois:  whois-write -> question -> reveal -> ...
//   teams:  teams-pick -> gameresult
//   hide:   hide-place -> hide-seek -> gameresult
//   iq:     iq-group -> iq-play -> gameresult

(async function () {
  const PIN_KEY = 'quiz-host-pin';
  const DYN_KEY = 'quiz-host-dyn';
  const TIMED = ['whois-write', 'hide-place', 'hide-seek', 'iq-play', 'globe-pick', 'mg-play'];
  const RES_KEY = 'quiz-host-resolved';
  const ASKED_KEY = 'quiz-host-asked';
  const REACTIONS = ['😂', '🎉', '😱', '👏', '🔥', '❤️'];
  let pin = null;
  let game = {};
  let lastPhaseKey = '';
  let builtQn = -1;
  let revealBuiltQn = -1;
  let gameKey = '';
  let teamSig = '';
  let selectSig = '';
  let busy = false;
  let stage = 'answer'; // tijdens reveal/gameresult: 'answer' of 'board'
  let endBuilt = false;
  let dialogId = null;
  let opened = false;
  let dyn = null; // de vragen van "Wie is het?", gemaakt uit de hints
  let resolved = null; // de laatst ingevulde 'dynamic'-vraag
  let asked = []; // teksten van de vragen die al gesteld zijn
  let explainKey = '';
  let hostGlobe = null;
  let lastOrder = []; // volgorde van de vorige tussenstand
  const seenReact = {};
  const known = new Set();
  const iqEls = new Map();
  const timer = { started: false, timeup: false, lastSec: null, answers: 0, grouped: 0 };

  try {
    dyn = JSON.parse(sessionStorage.getItem(DYN_KEY));
    resolved = JSON.parse(sessionStorage.getItem(RES_KEY));
    asked = JSON.parse(sessionStorage.getItem(ASKED_KEY)) || [];
  } catch (e) {}

  const players = () => game.players || {};
  const state = () => game.state || { phase: 'lobby' };
  const config = () => game.config || {};
  const scores = () => game.scores || {};
  const path = (sub) => 'games/' + pin + (sub ? '/' + sub : '');
  const findRound = (id) => (dyn && dyn.id === id ? dyn : QUIZ.rounds.find((r) => r.id === id));
  const baseRound = (id) => QUIZ.rounds.find((r) => r.id === id) || {};
  const nameOf = (id) => (players()[id] ? players()[id].name : '?');
  const byName = (a, b) => nameOf(a).localeCompare(nameOf(b));

  $('#quizTitle').textContent = QUIZ.title;
  letters($('#curtainTitle'), QUIZ.title);
  $('#curtainSub').textContent = QUIZ.subtitle || '';
  document.title = QUIZ.title + ' – Host';

  // ---------- Startscherm, geluid en muziek ----------
  function setMusic() {
    if (!opened) return;
    if (!SFX.musicOn) return SFX.music(null);
    const p = state().phase;
    SFX.music(['question', 'hide-seek', 'iq-play', 'mg-play'].includes(p) ? 'tense' : 'lounge');
  }
  // ---------- Volledig scherm ----------
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  function toggleFull(on) {
    const el = document.documentElement;
    const want = on == null ? !isFull() : on;
    try {
      if (want && !isFull()) (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch(() => {});
      else if (!want && isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch(() => {});
    } catch (e) {}
  }
  const paintFull = () => ($('#fullBtn').textContent = isFull() ? '⛶ Venster' : '⛶ Volledig scherm');
  $('#fullBtn').onclick = () => toggleFull();
  document.addEventListener('fullscreenchange', paintFull);
  document.addEventListener('webkitfullscreenchange', paintFull);
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'f' || e.key === 'F') && !e.target.matches('input, textarea, select') && !e.ctrlKey && !e.metaKey) toggleFull();
  });
  if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) $('#fullBtn').hidden = true;

  $('#openBtn').onclick = () => {
    toggleFull(true);
    SFX.unlock();
    SFX.fireOn();
    SFX.question();
    opened = true;
    setMusic();
    $('#curtain').classList.add('open');
  };
  const musicBtn = $('#musicBtn');
  const paintMusic = () => (musicBtn.textContent = 'Muziek: ' + (SFX.musicOn ? 'aan' : 'uit'));
  musicBtn.onclick = () => {
    SFX.setMusicOn(!SFX.musicOn);
    paintMusic();
    setMusic();
  };
  paintMusic();
  const soundBtn = $('#soundBtn');
  const paintSound = () => (soundBtn.textContent = 'Geluid: ' + (SFX.muted ? 'uit' : 'aan'));
  soundBtn.onclick = () => {
    SFX.setMuted(!SFX.muted);
    paintSound();
  };
  paintSound();
  document.addEventListener('click', (e) => {
    if (e.target.closest('button') && !e.target.closest('#openBtn')) SFX.click();
  });
  // Spatie, Enter of pijltje rechts = de knop rechtsonder
  document.addEventListener('keydown', (e) => {
    if (![' ', 'Enter', 'ArrowRight'].includes(e.key)) return;
    const t = e.target;
    if (t.matches('input, select, textarea') || $('#playerDialog').open) return;
    const visible = (el) => el.getClientRects().length > 0;
    if (t.matches('button, summary') && visible(t)) return;
    const btn = !opened ? $('#openBtn') : [...document.querySelectorAll('.btn-next')].find((b) => visible(b) && !b.disabled);
    if (btn) {
      e.preventDefault();
      btn.click();
    }
  });

  try {
    await Store.ready;
  } catch (e) {
    $('#loadingText').textContent = e.message;
    return;
  }
  if (Store.mode === 'demo') {
    showBanner('Demo-modus: werkt alleen tussen tabbladen van deze browser. Vul js/firebase-config.js in om online te spelen.');
  }

  try {
    pin = sessionStorage.getItem(PIN_KEY);
    if (pin && !(await Store.get(path('createdAt')))) pin = null;
    if (!pin) pin = await createGame();
  } catch (e) {
    $('#loadingText').textContent = 'Geen verbinding met de database: ' + e.message;
    return;
  }
  sessionStorage.setItem(PIN_KEY, pin);
  // Laat de gsm's weten welke versie het grote scherm draait (zie APP_VERSION).
  Store.set(path('version'), APP_VERSION);

  Store.on(path(), (g) => {
    game = g || {};
    handleReactions();
    render();
  });
  setInterval(onTick, 100);

  // ---------- Spel aanmaken ----------
  async function createGame() {
    for (let i = 0; i < 20; i++) {
      const p = String(Math.floor(100000 + Math.random() * 900000));
      if (await Store.get('games/' + p + '/createdAt')) continue;
      await Store.set('games/' + p, {
        createdAt: Store.now(),
        title: QUIZ.title,
        config: { teamMode: false, teams: makeTeams(2, {}) },
        state: { phase: 'lobby', qn: 0 }
      });
      return p;
    }
    throw new Error('kon geen vrije spelcode vinden');
  }

  function makeTeams(n, old) {
    const teams = {};
    for (let i = 1; i <= n; i++) teams['t' + i] = { name: (old['t' + i] && old['t' + i].name) || 'Groep ' + i };
    return teams;
  }

  $('#newGame').onclick = () => {
    if (!confirm('Een nieuw spel starten? Het huidige spel stopt.')) return;
    sessionStorage.removeItem(PIN_KEY);
    [DYN_KEY, RES_KEY, ASKED_KEY].forEach((k) => sessionStorage.removeItem(k));
    location.reload();
  };

  // ---------- Spelers: naam wijzigen of verwijderen ----------
  const dialog = $('#playerDialog');
  function openPlayerDialog(id) {
    dialogId = id;
    $('#renameInput').value = players()[id].name;
    dialog.showModal();
    $('#renameInput').select();
  }
  function saveName() {
    const name = $('#renameInput').value.trim().slice(0, 16);
    if (name && players()[dialogId]) Store.set(path('players/' + dialogId + '/name'), name);
    dialog.close();
  }
  $('#renameSave').onclick = saveName;
  $('#renameInput').onkeydown = (e) => e.key === 'Enter' && saveName();
  $('#playerRemove').onclick = () => {
    if (players()[dialogId]) Store.remove(path('players/' + dialogId));
    dialog.close();
  };
  $('#dialogCancel').onclick = () => dialog.close();

  // ---------- Vaste groepen (lobby) ----------
  const countSel = $('#teamCount');
  for (let i = 2; i <= 8; i++) countSel.append(h('option', { value: i }, i));

  $('#teamMode').onchange = (e) => Store.set(path('config/teamMode'), e.target.checked);

  countSel.onchange = () => {
    const teams = makeTeams(Number(countSel.value), config().teams || {});
    const upd = { 'config/teams': teams };
    for (const [id, p] of Object.entries(players())) {
      if (p.teamId && !teams[p.teamId]) upd['players/' + id + '/teamId'] = null;
    }
    Store.update(path(), upd);
  };

  $('#shuffleTeams').onclick = () => {
    const ids = shuffled(Object.keys(players()));
    const teams = teamList(config());
    const upd = {};
    ids.forEach((id, i) => (upd['players/' + id + '/teamId'] = teams[i % teams.length].id));
    if (ids.length) Store.update(path(), upd);
  };

  // ---------- Start ----------
  $('#startBtn').onclick = () => {
    const upd = { state: { phase: 'select', qn: 0 } };
    if (config().teamMode) {
      const teams = teamList(config());
      const size = {};
      teams.forEach((t) => (size[t.id] = 0));
      const loose = [];
      for (const [id, p] of Object.entries(players())) {
        if (p.teamId && size[p.teamId] != null) size[p.teamId]++;
        else loose.push(id);
      }
      for (const id of loose) {
        const t = teams.reduce((a, b) => (size[b.id] < size[a.id] ? b : a));
        size[t.id]++;
        upd['players/' + id + '/teamId'] = t.id;
      }
    }
    Store.update(path(), upd);
  };

  // Eerst de uitlegpagina, dan pas de ronde zelf.
  function explainRound(round, i) {
    if (!round.explain || !round.explain.length) return startRound(round);
    // Het rondenummer volgt de volgorde die de host kiest.
    const num = Object.keys(game.played || {}).filter((id) => id !== round.id).length + 1;
    Store.set(path('state'), baseState(round, 'explain', { num, steps: round.explain, video: round.video || null }));
  }

  function startRound(round) {
    if (round.kind === 'whois') startWhois(round);
    else if (round.kind === 'teams') startTeams(round);
    else if (round.kind === 'hide') startHide(round);
    else if (round.kind === 'globe') startGlobe(round);
    else if (round.kind === 'minigame') startMinigame(round);
    else if (round.kind === 'iq') startIq(round);
    else startQuestion(round, 0);
  }

  const baseState = (round, phase, extra) => ({ phase, qn: state().qn || 0, roundId: round.id, roundName: round.name, ...extra });

  // ================= VRAGEN =================
  // Stuurt een vraag naar iedereen (zonder het antwoord).
  function startQuestion(round, index) {
    let q = round.questions[index];
    if (q.dynamic) {
      q = resolveDynamic(q);
      if (!q) {
        // Deze vraag kan nu niet gesteld worden: overslaan.
        if (index + 1 < round.questions.length) return startQuestion(round, index + 1);
        return Store.update(path(), { ['played/' + round.id]: true, state: { phase: 'select', qn: state().qn || 0 } });
      }
      resolved = { key: round.id + ':' + index, q };
      sessionStorage.setItem(RES_KEY, JSON.stringify(resolved));
    }
    if (q.type !== 'who') {
      asked.push(q.text);
      asked = asked.slice(-80);
      sessionStorage.setItem(ASKED_KEY, JSON.stringify(asked));
    }
    const type = q.type || 'choice';
    const pub = { type, text: q.text, media: q.media || null, duration: q.duration || DEFAULT_DURATION };
    if (type === 'choice') pub.options = q.options;
    if (type === 'text' && q.scramble) pub.scramble = q.scramble;
    if (type === 'number' && q.unit) pub.unit = q.unit;
    if (type === 'location') pub.map = q.map;
    if (type === 'order') {
      let items = shuffled(q.items);
      for (let i = 0; i < 10 && items.every((it, k) => it === q.items[k]); i++) items = shuffled(q.items);
      pub.items = items;
      pub.hint = q.hint || null;
    }
    if (q.noPoints) pub.fun = true;
    if (type === 'who') {
      pub.label = 'Profiel';
      pub.profile = q.profile || null;
      pub.names = Object.keys(players())
        .sort(byName)
        .map((id) => ({ id, name: nameOf(id) }));
    }
    Store.set(path('state'), {
      phase: 'question',
      qn: (state().qn || 0) + 1,
      roundId: round.id,
      roundName: round.name,
      qIndex: index,
      qTotal: round.questions.length,
      question: pub,
      startedAt: Store.now() + INTRO_MS
    });
  }

  // Vragen die zichzelf invullen op het moment dat ze gesteld worden.
  function resolveDynamic(q) {
    const ps = players();
    const count = Object.keys(ps).length;
    const base = { duration: q.duration || 20, note: q.note || null };
    if (q.dynamic === 'playerCount') {
      return {
        ...base,
        type: 'number',
        text: q.text || 'Hoeveel mensen zijn er op dit moment ingelogd in deze quiz?',
        correct: count,
        tolerance: q.tolerance || Math.max(3, Math.round(count * 0.5))
      };
    }
    if (q.dynamic === 'previousQuestion') {
      const prev = asked[asked.length - 1];
      if (!prev) return null;
      const all = QUIZ.rounds.flatMap((r) => (r.questions || []).filter((x) => x.text).map((x) => x.text));
      const older = shuffled(asked.slice(0, -1).filter((t) => t !== prev));
      const pool = [...new Set([...older.slice(0, 2), ...shuffled(all)])].filter((t) => t !== prev).slice(0, 3);
      if (pool.length < 2) return null;
      const options = shuffled([prev, ...pool]);
      return { ...base, type: 'choice', text: q.text || 'Wat was de vorige vraag?', options, correct: options.indexOf(prev) };
    }
    if (q.dynamic === 'leader') {
      const r = buildRanking(ps, scores(), {}).individuals;
      if (r.length < 2 || !r[0].total || r[0].total === r[1].total) return null;
      const options = shuffled(r.slice(0, 4).map((x) => x.name));
      return { ...base, type: 'choice', text: q.text || 'Wie staat er op dit moment op de eerste plaats?', options, correct: options.indexOf(r[0].name) };
    }
    if (q.dynamic === 'teamWinner') {
      const f = game.facts && game.facts.teamWinner;
      if (!f) return null;
      const options = [...f.names, 'Het was gelijkspel'];
      return { ...base, type: 'choice', text: q.text || 'Welk team won het teamspel?', options, correct: f.winner - 1 };
    }
    return null;
  }

  function currentQuestion() {
    const s = state();
    const round = findRound(s.roundId);
    const raw = round && round.questions ? round.questions[s.qIndex] : null;
    if (raw && raw.dynamic) return resolved && resolved.key === s.roundId + ':' + s.qIndex ? resolved.q : null;
    return raw;
  }

  function solutionOf(q) {
    switch (q.type || 'choice') {
      case 'choice':
        return { correct: q.correct, all: !!q.allCorrect };
      case 'text':
        return { answer: q.answers[0] };
      case 'number':
        return { value: q.correct };
      case 'location':
        return { lat: q.lat, lon: q.lon, label: q.label || '' };
      case 'order':
        return { items: q.items };
      case 'who':
        return { id: q.correct, name: players()[q.correct] ? nameOf(q.correct) : q.correctName };
    }
  }

  // Toont het juiste antwoord en telt de punten (één keer per vraag).
  function reveal() {
    const s = state();
    const q = currentQuestion();
    if (s.phase !== 'question' || busy || !q) return;
    busy = true;
    const round = findRound(s.roundId);
    const max = q.maxPoints || round.maxPoints || 1000;
    const answers = (game.answers && game.answers['q' + s.qn]) || {};
    const upd = { 'state/phase': 'reveal', 'state/solution': solutionOf(q), 'state/note': q.note || null };
    const streakOf = (id) => (scores()[id] && scores()[id].streak) || 0;
    for (const id of Object.keys(players())) {
      const prev = (scores()[id] && scores()[id].total) || 0;
      if (q.type === 'who' && id === q.correct) {
        // Wie geraden moet worden, krijgt zelf geen punten.
        upd['scores/' + id] = { total: prev, last: 0, lastQn: s.qn, frac: 0, answered: false, msg: 'Dat was jouw profiel!', streak: streakOf(id) };
        continue;
      }
      const a = answers[id];
      const res = a ? judgeAnswer(q, a.v) : { frac: 0 };
      let pts = a ? calcPoints(res.frac, a.ms, s.question.duration, max) : 0;
      if (a && res.frac <= 0) pts = round.wrongPoints || 0; // troostpunten
      if (q.noPoints) pts = 0; // vraag voor de fun
      upd['scores/' + id] = {
        total: prev + pts,
        last: pts,
        lastQn: s.qn,
        frac: res.frac,
        detail: res.detail == null ? null : res.detail,
        answered: !!a,
        streak: q.noPoints ? streakOf(id) : res.frac >= 1 ? streakOf(id) + 1 : 0 // aantal juiste antwoorden op rij
      };
    }
    SFX.reveal();
    setTimeout(() => Store.update(path(), upd), 650);
  }
  $('#revealBtn').onclick = reveal;

  // Een getypt antwoord toch goed of fout rekenen.
  function toggleText(ids, makeOk) {
    const s = state();
    const round = findRound(s.roundId);
    const max = (round && round.maxPoints) || 1000;
    const answers = (game.answers && game.answers['q' + s.qn]) || {};
    const upd = {};
    for (const id of ids) {
      const sc = scores()[id];
      if (!sc || sc.lastQn !== s.qn || !answers[id]) continue;
      const pts = makeOk ? calcPoints(1, answers[id].ms, s.question.duration, max) : 0;
      upd['scores/' + id] = { ...sc, total: sc.total - sc.last + pts, last: pts, frac: makeOk ? 1 : 0 };
    }
    Store.update(path(), upd);
  }

  function showBoard() {
    const s = state();
    stage = 'board';
    showView('v-board');
    SFX.board();
    const r = buildRanking(players(), scores(), config());
    $('#boardTeamsWrap').hidden = !r.teams.length;
    renderBoard($('#boardTeams'), r.teams, 8, true);
    raceBoard($('#boardPlayers'), r.individuals, r.teams.length ? 5 : 8);
    const more = s.phase === 'reveal' && s.qIndex + 1 < s.qTotal;
    $('#nextBtn .plaque-text').textContent = more ? 'Volgende vraag' : 'Einde ronde';
  }

  // Tussenstand waarbij je ziet wie wie inhaalt: de rijen starten op hun oude plaats
  // en schuiven dan naar hun nieuwe plaats.
  function raceBoard(container, rows, limit) {
    const show = rows.slice(0, limit);
    const oldPos = new Map(lastOrder.map((id, i) => [id, i]));
    renderBoard(container, show, limit, true);
    const els = [...container.children];
    const step = els[0] ? els[0].offsetHeight + 7 : 0;
    els.forEach((el, i) => {
      const row = show[i];
      const sc = scores()[row.id] || {};
      const nameEl = el.querySelector('.board-name');
      if (sc.streak >= 3) nameEl.append(h('span', { class: 'streak' }, ' 🔥' + sc.streak));
      if (!oldPos.has(row.id)) return;
      const was = oldPos.get(row.id);
      const delta = was - i;
      if (delta) nameEl.append(h('span', { class: 'delta ' + (delta > 0 ? 'up' : 'down') }, (delta > 0 ? '▲' : '▼') + Math.abs(delta)));
      el.classList.remove('slide');
      el.style.animation = 'none';
      const from = Math.min(was, limit) - i;
      if (!from) return;
      el.style.transform = `translateY(${from * step}px)`;
      if (was >= limit) el.style.opacity = 0;
      setTimeout(() => {
        el.style.transition = 'transform 1.1s cubic-bezier(0.3, 1.2, 0.4, 1), opacity 0.6s';
        el.style.transform = '';
        el.style.opacity = 1;
        if (delta > 0) {
          el.classList.add('overtake');
          SFX.pop();
        }
      }, 1200);
    });
    lastOrder = rows.map((r) => r.id);
  }

  function nextStep() {
    const s = state();
    if (s.phase !== 'reveal' && s.phase !== 'gameresult') return;
    const round = findRound(s.roundId);
    if (s.phase === 'reveal' && round && s.qIndex + 1 < s.qTotal) {
      startQuestion(round, s.qIndex + 1);
    } else {
      // Na sommige rondes komt er een cadeau-moment (zie giftEvery in js/quiz-data.js).
      const done = Object.keys(game.played || {}).filter((id) => id !== s.roundId).length + 1;
      const every = QUIZ.giftEvery || 0;
      const next = every && done % every === 0 && Object.keys(players()).length ? giftState(s.qn) : { phase: 'select', qn: s.qn };
      Store.update(path(), { ['played/' + s.roundId]: true, state: next });
    }
  }

  $('#boardBtn').onclick = () => {
    const s = state();
    if (s.phase !== 'reveal') return;
    const round = findRound(s.roundId);
    // Snelle rondes (Wie is het?) tonen de stand pas op het einde.
    if (round && round.fast && s.qIndex + 1 < s.qTotal) nextStep();
    else showBoard();
  };
  $('#nextBtn').onclick = nextStep;

  $('#giftBtn').onclick = () => {
    if (state().phase === 'select' && Object.keys(players()).length) Store.set(path('state'), giftState(state().qn || 0));
  };

  $('#endBtn').onclick = () => {
    if (confirm('De quiz beëindigen en de eindstand tonen?')) {
      Store.set(path('state'), { phase: 'end', qn: state().qn || 0 });
    }
  };

  // Geeft iedereen punten voor een spelletje. fn(id) -> { pts, frac, msg, detail, answered }
  function awardAll(qn, fn) {
    const upd = {};
    for (const id of Object.keys(players())) {
      const r = fn(id) || {};
      const pts = Math.max(0, Math.round(r.pts || 0));
      upd['scores/' + id] = {
        total: ((scores()[id] && scores()[id].total) || 0) + pts,
        last: pts,
        lastQn: qn,
        frac: r.frac == null ? (pts > 0 ? 1 : 0) : r.frac,
        detail: r.detail == null ? null : r.detail,
        answered: r.answered !== false,
        msg: r.msg || null,
        streak: (scores()[id] && scores()[id].streak) || 0
      };
    }
    return upd;
  }

  // ================= WIE IS HET? =================
  function startWhois(round) {
    Store.update(path(), {
      whois: null,
      state: baseState(round, 'whois-write', {
        startedAt: Store.now(),
        duration: round.writeSeconds || 120,
        traits: round.traits || [],
        maxTraits: round.maxTraits || 4
      })
    });
  }

  function whoisHints() {
    const hints = (game.whois && game.whois.hints) || {};
    return Object.keys(hints).filter((id) => players()[id] && hints[id] && typeof hints[id] === 'object');
  }
  const whoisCount = (round) => Math.max(1, Math.ceil(Object.keys(players()).length * (round.share || 0.5)));

  function startGuessing() {
    const s = state();
    const round = baseRound(s.roundId);
    const ids = whoisHints();
    if (!ids.length) return;
    const chosen = shuffled(ids).slice(0, whoisCount(round));
    const max = Math.min(1000, Math.round((round.totalPoints || 12000) / chosen.length / 10) * 10);
    dyn = {
      id: round.id,
      name: round.name,
      kind: 'whois',
      fast: true,
      maxPoints: max,
      wrongPoints: Math.round(max * (round.wrongShare || 0)),
      questions: chosen.map((id) => ({
        type: 'who',
        text: String(game.whois.hints[id].text || '').trim() || 'Wie is dit?',
        profile: {
          color: game.whois.hints[id].color || null,
          animal: game.whois.hints[id].animal || null,
          traits: game.whois.hints[id].traits || [],
          k: game.whois.hints[id].k || null
        },
        correct: id,
        correctName: nameOf(id),
        duration: round.guessSeconds || 20
      }))
    };
    sessionStorage.setItem(DYN_KEY, JSON.stringify(dyn));
    startQuestion(dyn, 0);
  }

  // ================= TEAMSPEL =================
  function startTeams(round) {
    Store.update(path(), {
      teampick: null,
      state: baseState(round, 'teams-pick', { teamNames: round.teamNames || ['Team 1', 'Team 2'] })
    });
  }

  function finishTeams(winner) {
    const s = state();
    const round = baseRound(s.roundId);
    const picks = game.teampick || {};
    const names = round.teamNames || ['Team 1', 'Team 2'];
    const qn = (s.qn || 0) + 1;
    const upd = awardAll(qn, (id) => {
      if (!picks[id]) return { pts: 0, frac: 0, answered: false, msg: 'Je koos geen team' };
      const won = picks[id] === winner;
      return {
        pts: won ? round.winPoints : round.losePoints,
        frac: won ? 1 : 0.5,
        msg: won ? 'Jouw team wint!' : 'Jouw team verliest'
      };
    });
    upd.state = baseState(round, 'gameresult', { qn, game: 'teams', winner, title: names[winner - 1] + ' wint!' });
    upd['facts/teamWinner'] = { winner, names };
    SFX.reveal();
    setTimeout(() => Store.update(path(), upd), 650);
  }

  // ================= VERSTOPPERTJE =================
  function startHide(round) {
    Store.update(path(), {
      hide: null,
      state: baseState(round, 'hide-place', { map: round.map, startedAt: Store.now(), duration: round.placeSeconds || 60 })
    });
  }
  const hideSpots = () => (game.hide && game.hide.spots) || {};
  const hideFound = () => (game.hide && game.hide.found) || {};
  const foundCount = (id) => Object.keys(hideFound()[id] || {}).filter((t) => players()[t]).length;

  function startSeek() {
    const s = state();
    const round = baseRound(s.roundId);
    Store.set(
      path('state'),
      baseState(round, 'hide-seek', {
        map: round.map,
        radius: round.radius || 4,
        startedAt: Store.now() + INTRO_MS,
        duration: round.seekSeconds || 300,
        intro: 'Zoeken!'
      })
    );
  }

  function finishHide() {
    const s = state();
    const round = baseRound(s.roundId);
    const qn = (s.qn || 0) + 1;
    const upd = awardAll(qn, (id) => {
      const n = foundCount(id);
      return { pts: n * (round.findPoints || 200), frac: n ? 1 : 0, detail: n, msg: n + (n === 1 ? ' persoon gevonden' : ' personen gevonden') };
    });
    upd.state = baseState(round, 'gameresult', { qn, game: 'hide', map: round.map, title: 'Hier zat iedereen verstopt' });
    SFX.reveal();
    setTimeout(() => Store.update(path(), upd), 650);
  }

  // ================= KERSTSPELLETJES =================
  function startMinigame(round) {
    Store.update(path(), {
      mg: null,
      state: baseState(round, 'mg-play', {
        game: round.game,
        how: round.how || '',
        startedAt: Store.now() + INTRO_MS,
        duration: round.seconds || 45,
        intro: round.name
      })
    });
  }
  function mgRows() {
    const mg = game.mg || {};
    return Object.keys(players())
      .map((id) => ({
        id,
        name: nameOf(id),
        score: (mg[id] && mg[id].score) || 0,
        label: (mg[id] && mg[id].label) || 'nog niet gestart',
        done: !!(mg[id] && mg[id].done)
      }))
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  }
  function mgBoard(rows, withPoints) {
    return h(
      'ol',
      { class: 'board' },
      rows.map((r, i) =>
        h(
          'li',
          { class: 'board-row slide', style: `animation-delay:${i * 90}ms` },
          h('span', { class: 'board-pos' }, i + 1),
          h('span', { class: 'board-name' }, r.name, r.done && !withPoints ? h('small', {}, ' ✓ klaar') : null),
          h('span', { class: 'mg-label' }, r.label),
          withPoints ? h('span', { class: 'board-score' }, '+' + fmt((scores()[r.id] && scores()[r.id].last) || 0)) : null
        )
      )
    );
  }
  function finishMinigame() {
    const s = state();
    if (s.phase !== 'mg-play' || busy) return;
    busy = true;
    const round = baseRound(s.roundId);
    const qn = (s.qn || 0) + 1;
    const rows = mgRows();
    const best = Math.max(0, ...rows.map((r) => r.score));
    const max = round.maxPoints || 1000;
    // De beste groep krijgt alle punten, de rest naar verhouding.
    const upd = awardAll(qn, (id) => {
      const r = rows.find((x) => x.id === id);
      const sc = r ? r.score : 0;
      return {
        pts: best ? (max * sc) / best : 0,
        frac: best && sc >= best ? 1 : sc > 0 ? 0.5 : 0,
        answered: sc > 0,
        msg: sc > 0 ? 'Jullie resultaat: ' + r.label : 'Geen resultaat'
      };
    });
    upd.state = baseState(round, 'gameresult', { qn, game: 'mg', title: round.name + ': de uitslag' });
    SFX.reveal();
    setTimeout(() => Store.update(path(), upd), 650);
  }

  // ================= CADEAU-MOMENT =================
  // Kiest een willekeurige verrassing uit QUIZ.gifts en een willekeurige groep.
  function giftState(qn) {
    const list = QUIZ.gifts && QUIZ.gifts.length ? QUIZ.gifts : [{ type: 'real', text: '{naam} mag een cadeautje uit de stapel openen!' }];
    const g = list[Math.floor(Math.random() * list.length)];
    // Eerlijk om de beurt: kies willekeurig onder de groepen die het minst kregen.
    const ids = Object.keys(players());
    const got = game.giftCount || {};
    const least = Math.min(...ids.map((id) => got[id] || 0));
    const turn = ids.filter((id) => (got[id] || 0) === least);
    const target = turn[Math.floor(Math.random() * turn.length)] || null;
    return {
      phase: 'gift',
      qn: qn || 0,
      roundId: 'gift-' + Date.now().toString(36),
      roundName: 'Cadeau-moment',
      gift: {
        type: g.type || 'real',
        points: g.points || 0,
        target: g.type === 'all' ? null : target,
        text: String(g.text || '').replace(/\{naam\}/g, target ? nameOf(target) : 'Iemand')
      },
      opened: false
    };
  }
  function openGift() {
    const s = state();
    if (s.phase !== 'gift') return;
    if (s.opened) return Store.set(path('state'), { phase: 'select', qn: s.qn || 0 });
    const upd = { 'state/opened': true };
    const g = s.gift || {};
    if (g.target && players()[g.target]) upd['giftCount/' + g.target] = ((game.giftCount || {})[g.target] || 0) + 1;
    if (g.points && (g.type === 'bonus' || g.type === 'all')) {
      const ids = g.type === 'all' ? Object.keys(players()) : [g.target].filter((id) => id && players()[id]);
      for (const id of ids) {
        const sc = scores()[id] || {};
        upd['scores/' + id + '/total'] = (sc.total || 0) + g.points;
      }
    }
    Store.update(path(), upd);
  }

  // ================= VER VAN IEDEREEN (wereldbol) =================
  function startGlobe(round) {
    Store.update(path(), {
      globe: null,
      state: baseState(round, 'globe-pick', { startedAt: Store.now(), duration: round.seconds || 60 })
    });
  }
  function globePicks() {
    const all = (game.globe && game.globe.picks) || {};
    const out = {};
    for (const id of Object.keys(all)) if (players()[id]) out[id] = all[id];
    return out;
  }
  // Voor elke speler: de afstand tot de dichtste andere speler.
  function globeNearest() {
    const picks = globePicks();
    const ids = Object.keys(picks);
    const out = {};
    for (const id of ids) {
      let best = null;
      for (const o of ids) {
        if (o === id) continue;
        const km = distanceKm(picks[id], picks[o]);
        if (!best || km < best.km) best = { km, id: o };
      }
      out[id] = best || { km: 20000, id: null };
    }
    return out;
  }
  function finishGlobe() {
    const s = state();
    const round = baseRound(s.roundId);
    const qn = (s.qn || 0) + 1;
    const near = globeNearest();
    const top = Math.max(1, ...Object.values(near).map((n) => n.km));
    const max = round.maxPoints || 2000;
    const upd = awardAll(qn, (id) => {
      const n = near[id];
      if (!n) return { pts: 0, frac: 0, answered: false, msg: 'Je koos geen plek' };
      return {
        pts: (max * n.km) / top,
        frac: n.km >= top ? 1 : 0.5,
        detail: Math.round(n.km),
        msg: n.id ? `Dichtste buur: ${nameOf(n.id)}, op ${fmt(Math.round(n.km))} km` : 'Je was de enige op de wereldbol'
      };
    });
    upd.state = baseState(round, 'gameresult', { qn, game: 'globe', title: 'Wie zat het verst van iedereen?' });
    SFX.reveal();
    setTimeout(() => Store.update(path(), upd), 650);
  }

  // ================= IQ-TEST =================
  function startIq(round) {
    Store.update(path(), { iq: null, state: baseState(round, 'iq-group', { groupMax: round.groupMax || 3 }) });
  }

  function startIqPlay() {
    const s = state();
    const round = baseRound(s.roundId);
    Store.set(
      path('state'),
      baseState(round, 'iq-play', {
        groupMax: round.groupMax || 3,
        startedAt: Store.now() + INTRO_MS,
        duration: round.seconds || 300,
        intro: 'IQ-test'
      })
    );
  }

  // Groepjes: spelers met dezelfde groepId horen samen. Wie alleen is, vormt zijn eigen groep.
  function iqClusters() {
    const g = (game.iq && game.iq.group) || {};
    const map = new Map();
    for (const id of Object.keys(players())) {
      const gid = g[id] || 'solo-' + id;
      if (!map.has(gid)) map.set(gid, []);
      map.get(gid).push(id);
    }
    return [...map.entries()].map(([gid, ids]) => ({ gid: ids.length > 1 ? gid : 'solo-' + ids[0], ids: ids.sort(byName) }));
  }
  const iqProg = (id) => (game.iq && game.iq.prog && game.iq.prog[id]) || { pts: 0, n: 0 };

  function finishIq() {
    const s = state();
    const round = baseRound(s.roundId);
    const qn = (s.qn || 0) + 1;
    const avgOf = {};
    for (const c of iqClusters()) {
      const avg = Math.round(c.ids.reduce((sum, id) => sum + iqProg(id).pts, 0) / c.ids.length);
      c.ids.forEach((id) => (avgOf[id] = { avg, size: c.ids.length }));
    }
    const upd = awardAll(qn, (id) => {
      const own = iqProg(id).pts;
      const { avg, size } = avgOf[id];
      return {
        pts: avg,
        frac: avg > 0 ? 1 : 0,
        detail: own,
        msg: size > 1 ? `Groepsgemiddelde (jij haalde ${fmt(own)})` : 'Jouw IQ-score'
      };
    });
    upd.state = baseState(round, 'gameresult', { qn, game: 'iq', title: 'Resultaat van de IQ-test' });
    SFX.reveal();
    setTimeout(() => Store.update(path(), upd), 650);
  }

  // ---------- Timer ----------
  function onTick() {
    const s = state();
    const now = Store.now();
    if (s.phase === 'question') {
      const dur = s.question.duration;
      if (introTick(s.startedAt - now, (s.question.label || 'Vraag') + ' ' + (s.qIndex + 1), s.roundName)) {
        $('#timer').textContent = dur;
        $('#fuse').style.width = '100%';
        return;
      }
      countdown(dur - (now - s.startedAt) / 1000, dur, $('#timer'), $('#timerBox'), $('#revealBtn'), 5, false);
      $('#fuse').style.width = Math.max(0, ((dur - (now - s.startedAt) / 1000) / dur) * 100) + '%';
    } else if (TIMED.includes(s.phase)) {
      if (introTick(s.startedAt - now, s.intro || s.roundName, s.roundName)) {
        $('#gTimer').textContent = clock(s.duration);
        return;
      }
      countdown(s.duration - (now - s.startedAt) / 1000, s.duration, $('#gTimer'), $('#gTimerBox'), $('#gBtn'), 10, true);
    } else {
      introTick(0);
    }
  }

  function countdown(left, dur, label, box, readyBtn, urgentFrom, asClock) {
    if (!timer.started) {
      timer.started = true;
      SFX.go();
    }
    const sec = Math.max(0, Math.ceil(left));
    label.textContent = asClock ? clock(left) : sec;
    box.classList.toggle('urgent', sec <= urgentFrom && left > 0);
    if (sec !== timer.lastSec) {
      timer.lastSec = sec;
      if (sec <= 5 && sec > 0) SFX.tick(sec <= 3);
    }
    if (left <= 0 && !timer.timeup) {
      timer.timeup = true;
      SFX.timeup();
      readyBtn.classList.add('ready');
    }
  }

  // ---------- Weergave ----------
  function render() {
    const s = state();
    const key = s.phase + '|' + (s.qn || 0);
    if (key !== lastPhaseKey) {
      lastPhaseKey = key;
      busy = false;
      if (s.phase !== 'reveal' && s.phase !== 'gameresult') stage = 'answer';
      if (s.phase !== 'question' && s.phase !== 'reveal') Object.assign(timer, { started: false, timeup: false, lastSec: null, answers: 0 });
      if (s.phase !== 'explain') stopVideos();
      setMusic();
    }
    $('#pinSmall').textContent = s.phase === 'lobby' ? '' : 'Code: ' + pin;
    if (s.phase === 'lobby') renderLobby();
    else if (s.phase === 'select') renderSelect();
    else if (s.phase === 'question' || s.phase === 'reveal') renderQuestion(s);
    else if (s.phase === 'end') renderEnd();
    else if (s.phase === 'explain') renderExplain(s);
    else renderGame(s);
  }

  // De uitlegpagina die voor elke ronde komt.
  function renderExplain(s) {
    showView('v-explain');
    const key = s.roundId + '|' + (s.qn || 0);
    if (key === explainKey) return;
    explainKey = key;
    $('#exNum').textContent = 'Ronde ' + s.num;
    letters($('#exTitle'), s.roundName);
    $('#exSteps').replaceChildren(
      ...(s.steps || []).map((text, i) =>
        h('div', { class: 'ex-step', style: `animation-delay:${900 + i * 900}ms` }, plaque('div', { class: 'ex-num' }, i + 1), h('p', {}, text))
      )
    );
    if (s.video) {
      // Uitlegvideo: speelt meteen af; de muziek pauzeert zolang ze loopt.
      // Lukt het laden niet, dan blijven de gewone uitlegstappen staan.
      const steps = [...$('#exSteps').children];
      const v = h('video', { class: 'ex-video', src: s.video, controls: true, autoplay: true, playsInline: true, preload: 'auto' });
      v.onerror = () => $('#exSteps').replaceChildren(...steps);
      v.onplay = () => SFX.music(null);
      v.onended = () => setMusic();
      $('#exSteps').replaceChildren(v);
      return;
    }
    SFX.question();
    (s.steps || []).forEach((_, i) => setTimeout(() => state().phase === 'explain' && SFX.pop(), 900 + i * 900));
  }
  // Een uitlegvideo stopt zodra de host verder gaat.
  function stopVideos() {
    document.querySelectorAll('.ex-video').forEach((v) => {
      v.pause();
      v.remove();
    });
  }
  $('#exBtn').onclick = () => {
    stopVideos();
    const s = state();
    if (s.phase === 'explain') startRound(baseRound(s.roundId));
  };

  // Emoji-reacties van de spelers zweven over het grote scherm.
  function handleReactions() {
    for (const [id, v] of Object.entries(game.reactions || {})) {
      if (!v || seenReact[id] === v.t) continue;
      const fresh = Store.now() - v.t < 6000;
      seenReact[id] = v.t;
      if (!fresh || !players()[id] || !REACTIONS.includes(v.e)) continue;
      const el = h(
        'div',
        { class: 'react-float', style: `left:${6 + Math.random() * 86}%` },
        h('span', { class: 'react-emoji' }, v.e),
        h('span', { class: 'react-name' }, nameOf(id))
      );
      $('#reactions').append(el);
      setTimeout(() => el.remove(), 4300);
    }
  }

  function renderLobby() {
    showView('v-lobby');
    const c = config();
    const teams = teamList(c);
    const ps = players();
    const ids = Object.keys(ps).sort((a, b) => ps[a].joinedAt - ps[b].joinedAt);

    if (!$('#pinBig').children.length) {
      $('#pinBig').replaceChildren(
        ...pin.split('').map((d, i) => plaque('div', { class: 'digit', style: `animation-delay:${i * 90}ms` }, d))
      );
    }
    $('#joinUrl').textContent = location.href.replace(/host\.html.*$/, '').replace(/^https?:\/\//, '').replace(/\/$/, '');
    $('#teamMode').checked = !!c.teamMode;
    $('#teamSettings').hidden = !c.teamMode;
    countSel.value = teams.length;

    const sig = teams.map((t) => t.id).join(',');
    if (sig !== teamSig) {
      teamSig = sig;
      $('#teamNames').replaceChildren(
        ...teams.map((t) =>
          h(
            'div',
            { class: 'team-name' },
            h('span', { class: 'dot', style: 'background:' + t.color }),
            h('input', {
              type: 'text',
              maxLength: 20,
              value: t.name,
              'data-team': t.id,
              onchange: (e) => Store.set(path('config/teams/' + t.id + '/name'), e.target.value.trim() || t.name)
            })
          )
        )
      );
    }

    $('#playerCount').textContent = ids.length ? `${ids.length} ${ids.length === 1 ? 'groep' : 'groepen'}` : '';
    const nameEl = (id) =>
      plaque('button', { class: 'name' + (known.has(id) ? '' : ' pop'), onclick: () => openPlayerDialog(id) }, ps[id].name);
    const list = $('#playerList');
    if (!ids.length) {
      list.replaceChildren(h('p', { class: 'waiting' }, 'Wachten op de groepen…'));
    } else if (c.teamMode) {
      const groups = teams.map((t) => ({ ...t, ids: ids.filter((id) => ps[id].teamId === t.id) }));
      const loose = ids.filter((id) => !teams.some((t) => t.id === ps[id].teamId));
      if (loose.length) groups.push({ name: 'Nog geen groep', color: '#8a7a66', ids: loose });
      list.replaceChildren(
        ...groups.map((g) =>
          h(
            'div',
            { class: 'team-group' },
            h('h3', {}, h('span', { class: 'dot', style: 'background:' + g.color }), `${g.name} (${g.ids.length})`),
            h('div', { class: 'names' }, g.ids.map(nameEl))
          )
        )
      );
    } else {
      list.replaceChildren(h('div', { class: 'names' }, ids.map(nameEl)));
    }
    const fresh = ids.filter((id) => !known.has(id));
    fresh.forEach((id) => known.add(id));
    if (fresh.length) SFX.pop();
    for (const id of [...known]) if (!ps[id]) known.delete(id);
    $('#startBtn').disabled = !ids.length;
  }

  function renderSelect() {
    showView('v-select');
    const played = game.played || {};
    const sig = JSON.stringify(played);
    if (sig !== selectSig || !$('#rounds').children.length) {
      selectSig = sig;
      $('#rounds').replaceChildren(
        ...QUIZ.rounds.map((round, i) => {
          const isQuiz = !round.kind || round.kind === 'quiz';
          const n = isQuiz ? round.questions.length : 1;
          const done = played[round.id];
          return plaque(
            'button',
            {
              class: 'round' + (done ? ' done' : ''),
              orn: true,
              style: `animation-delay:${i * 110}ms`,
              disabled: !n,
              onclick: () => {
                if (done && !confirm('Deze ronde is al gespeeld. Opnieuw spelen?')) return;
                explainRound(round, i);
              }
            },
            round.name,
            h('small', {}, done ? 'gespeeld' : !n ? 'binnenkort' : isQuiz ? n + ' vragen' : round.desc || '')
          );
        })
      );
    }
    const r = buildRanking(players(), scores(), config());
    $('#selBoardPanel').hidden = !Object.keys(scores()).length;
    $('#selTeamBoard').hidden = !r.teams.length;
    renderBoard($('#selTeamBoard'), r.teams);
    renderBoard($('#selBoard'), r.individuals, 8);
  }

  function renderQuestion(s) {
    const q = s.question;
    const isReveal = s.phase === 'reveal';
    if (isReveal && stage === 'board') return;
    showView('v-question');
    const round = findRound(s.roundId) || {};

    // Vraag maar één keer opbouwen, zodat animaties en video's niet herstarten.
    if (builtQn !== s.qn) {
      builtQn = s.qn;
      Object.assign(timer, { started: false, timeup: false, lastSec: null, answers: 0 });
      $('#qCount').textContent = `${s.qIndex + 1} / ${s.qTotal}`;
      $('#qRound').textContent = s.roundName + (q.fun ? ' · voor de fun, zonder punten' : '');
      $('#qText').textContent = q.text;
      const box = $('#qText').parentElement;
      box.style.animation = 'none';
      void box.offsetWidth;
      box.style.animation = '';
      renderMedia($('#qMedia'), q.media);
      buildBody(q);
      $('#qReveal').replaceChildren();
      $('#revealBtn').classList.remove('ready');
      if (!isReveal) SFX.question();
    }

    const ps = players();
    const answers = (game.answers && game.answers['q' + s.qn]) || {};
    const answeredIds = Object.keys(answers).filter((id) => ps[id]);
    const total = Object.keys(ps).length - (q.type === 'who' ? 1 : 0);
    $('#answered').textContent = `${answeredIds.length} / ${total} antwoorden`;
    if (!isReveal && answeredIds.length > timer.answers) SFX.blip();
    timer.answers = answeredIds.length;
    if (!isReveal && total > 0 && answeredIds.length >= total) $('#revealBtn').classList.add('ready');

    $('#revealBtn').hidden = isReveal;
    $('#boardBtn').hidden = !isReveal;
    $('#boardBtn .plaque-text').textContent = round.fast && s.qIndex + 1 < s.qTotal ? 'Volgende' : 'Stand';
    $('#timerBox').hidden = isReveal;
    $('#fuse').parentElement.hidden = isReveal;

    if (isReveal) {
      const first = revealBuiltQn !== s.qn;
      if (first || q.type === 'text') {
        revealBuiltQn = s.qn;
        buildReveal(s, answeredIds, answers, first);
      }
    }
    onTick();
  }

  // Het deel onder de vraag, per soort vraag.
  function buildBody(q) {
    const body = $('#qBody');
    if (q.type === 'choice') {
      fill(
        body,
        h(
          'div',
          { class: 'options' },
          q.options.map((text) => {
            const el = plaque('div', { class: 'option', orn: true }, text);
            el.append(h('span', { class: 'count' }));
            return el;
          })
        )
      );
    } else if (q.type === 'text') {
      fill(
        body,
        q.scramble
          ? h(
              'div',
              { class: 'tiles' },
              q.scramble.split('').map((ch, i) => plaque('div', { class: 'tile', style: `animation-delay:${i * 70}ms` }, ch))
            )
          : null,
        h('p', { class: 'hint' }, 'Typ je antwoord op je gsm')
      );
    } else if (q.type === 'number') {
      fill(body, h('p', { class: 'hint' }, 'Geef je antwoord in op je gsm' + (q.unit ? ` (in ${q.unit})` : '')));
    } else if (q.type === 'location') {
      fill(body, h('div', { class: 'map-wrap' }, buildMap(q.map)));
      $('#qRound').textContent = 'Duid de plek aan op je gsm';
    } else if (q.type === 'order') {
      fill(
        body,
        h('p', { class: 'hint' }, 'Zet in de juiste volgorde' + (q.hint ? ': ' + q.hint : '')),
        h('div', { class: 'order-list' }, q.items.map((it) => plaque('div', { class: 'order-item' }, it)))
      );
    } else if (q.type === 'who') {
      fill(body, profileCard(q.profile), h('p', { class: 'hint' }, 'Wie is dit? Kies de juiste naam op je gsm.'));
    }
  }

  const fracClass = (f) => (f >= 1 ? 'ok' : f > 0 ? 'near' : 'no');

  // De onthulling, per soort vraag.
  function buildReveal(s, ids, answers, first) {
    const q = s.question;
    const sol = s.solution || {};
    const ps = players();
    const sc = scores();
    const fracOf = (id) => (sc[id] && sc[id].lastQn === s.qn ? sc[id].frac || 0 : 0);
    const out = $('#qReveal');
    let sparkTarget = null;
    const delay = (i) => `animation-delay:${Math.min(i, 30) * 70}ms`;

    if (q.type === 'choice') {
      document.querySelectorAll('#qBody .option').forEach((el, i) => {
        const ok = sol.all || i === sol.correct;
        el.classList.toggle('correct', ok);
        el.classList.toggle('dim', !ok);
        el.querySelector('.count').textContent = ids.filter((id) => answers[id].v === i).length;
        if (i === sol.correct) sparkTarget = el;
      });
    } else if (q.type === 'text') {
      const groups = new Map();
      for (const id of ids) {
        const key = normalizeText(answers[id].v);
        if (!groups.has(key)) groups.set(key, { text: String(answers[id].v), ids: [], ok: fracOf(id) >= 1 });
        groups.get(key).ids.push(id);
      }
      const list = [...groups.values()].sort((a, b) => b.ids.length - a.ids.length);
      const big = plaque('div', { class: 'answer-big correct', orn: true }, sol.answer);
      fill(
        out,
        big,
        h(
          'div',
          { class: 'words' + (first ? '' : ' static') },
          list.map((g, i) =>
            h(
              'button',
              {
                class: 'word ' + (g.ok ? 'ok' : 'no') + (g.ids.length > 1 ? ' big' : ''),
                style: delay(i),
                title: 'Klik om dit antwoord goed of fout te rekenen',
                onclick: () => toggleText(g.ids, !g.ok)
              },
              g.text,
              g.ids.length > 1 ? h('small', {}, '×' + g.ids.length) : null
            )
          )
        ),
        list.length ? h('p', { class: 'hint small-text' }, 'Klik op een antwoord om het toch goed of fout te rekenen.') : null
      );
      sparkTarget = big;
    } else if (q.type === 'who') {
      // Op wie werd er gestemd?
      const votes = new Map();
      for (const id of ids) votes.set(answers[id].v, (votes.get(answers[id].v) || 0) + 1);
      const list = [...votes.entries()].sort((a, b) => b[1] - a[1]);
      const big = plaque('div', { class: 'answer-big correct', orn: true }, sol.name);
      fill(
        out,
        big,
        h(
          'div',
          { class: 'words' },
          list.map(([target, n], i) =>
            h('span', { class: 'word ' + (target === sol.id ? 'ok' : 'no') + (n > 1 ? ' big' : ''), style: delay(i) }, nameOf(target), h('small', {}, '×' + n))
          )
        )
      );
      sparkTarget = big;
    } else if (q.type === 'number') {
      const sorted = ids.slice().sort((a, b) => fracOf(b) - fracOf(a) || Math.abs(answers[a].v - sol.value) - Math.abs(answers[b].v - sol.value));
      const big = plaque('div', { class: 'answer-big correct', orn: true }, fmt(sol.value) + (q.unit ? ' ' + q.unit : ''));
      fill(
        out,
        big,
        h(
          'div',
          { class: 'words' },
          sorted.map((id, i) => h('span', { class: 'word ' + fracClass(fracOf(id)), style: delay(i) }, ps[id].name, h('small', {}, fmt(answers[id].v))))
        )
      );
      sparkTarget = big;
    } else if (q.type === 'location') {
      const pins = ids.map((id) => ({ lat: answers[id].v.lat, lon: answers[id].v.lon, cls: fracClass(fracOf(id)) }));
      pins.push({ lat: sol.lat, lon: sol.lon, cls: 'sol', label: sol.label });
      const map = buildMap(q.map, pins);
      $('#qBody').replaceChildren(h('div', { class: 'map-wrap' }, map));
      const best = ids.slice().sort((a, b) => (sc[a].detail || 0) - (sc[b].detail || 0))[0];
      fill(out, best ? h('p', { class: 'hint' }, `Dichtst bij: ${ps[best].name} (${fmt(sc[best].detail)} km)`) : null);
      if (first) setTimeout(() => FX.burstAt(map.querySelector('.pin.sol'), 70, 6), 600);
    } else if (q.type === 'order') {
      const full = ids.filter((id) => fracOf(id) >= 1).length;
      const list = h(
        'div',
        { class: 'order-list' },
        sol.items.map((it, i) => {
          const el = plaque('div', { class: 'order-item correct' }, it);
          el.querySelector('.plaque-text').prepend(h('span', { class: 'num' }, i + 1 + '.'));
          return el;
        })
      );
      $('#qBody').replaceChildren(list);
      fill(out, h('p', { class: 'hint' }, `${full} van de ${ids.length} helemaal juist`));
      sparkTarget = list;
    }
    // Wie was het snelst juist?
    const right = ids.filter((id) => fracOf(id) >= 1).sort((a, b) => answers[a].ms - answers[b].ms);
    if (right.length) {
      out.append(h('p', { class: 'fastest' }, `⚡ Snelste: ${ps[right[0]].name} (${fmt(Math.round(answers[right[0]].ms / 100) / 10)} s)`));
    }
    if (s.note) out.append(h('p', { class: 'reveal-note' }, s.note));
    if (first && sparkTarget) FX.burstAt(sparkTarget, 90, 8);
  }

  // ================= WEERGAVE VAN DE SPELLETJES =================
  function setGame(o) {
    $('#gName').textContent = o.name;
    $('#gTitle').textContent = o.title || '';
    $('#gTitle').hidden = !o.title;
    $('#gSub').textContent = o.sub || '';
    $('#gFoot').textContent = '';
    $('#gTimerBox').hidden = !o.timer;
    $('#gTimerBox').classList.remove('urgent');
    const btn = $('#gBtn');
    btn.hidden = !o.btn;
    btn.classList.remove('ready');
    btn.disabled = false;
    btn.querySelector('.plaque-text').textContent = o.btn || '';
    btn.onclick = o.onBtn || null;
  }
  const timeOver = (s) => Store.now() >= s.startedAt + s.duration * 1000;

  function renderGame(s) {
    if (s.phase === 'gameresult' && stage === 'board') return;
    showView('v-game');
    const key = s.phase + '|' + (s.qn || 0) + '|' + s.roundId;
    const first = key !== gameKey;
    gameKey = key;
    if (first && hostGlobe) {
      hostGlobe.destroy();
      hostGlobe = null;
    }
    const round = baseRound(s.roundId);
    const body = $('#gBody');
    const ps = players();
    const total = Object.keys(ps).length;

    if (s.phase === 'whois-write') {
      const ids = whoisHints();
      if (first) {
        setGame({
          name: s.roundName,
          title: 'Maak een mysterieus profiel van jezelf',
          sub: 'Kies op je gsm je lievelingskleur, je lievelingsdier en wat bij je past, en schrijf een kleine hint. Verklap niet te veel!',
          btn: 'Start het raden',
          onBtn: startGuessing,
          timer: true
        });
      }
      fill(
        body,
        plaque('div', { class: 'answer-big' }, `${ids.length} / ${total} profielen binnen`),
        h('div', { class: 'names' }, ids.sort(byName).map((id) => plaque('div', { class: 'name' }, nameOf(id)))),
        h('p', { class: 'hint' }, `Niet iedereen komt aan bod: we raden ${Math.min(whoisCount(round), Math.max(1, ids.length))} profielen.`)
      );
      $('#gBtn').disabled = !ids.length;
      if (total && ids.length >= total) $('#gBtn').classList.add('ready');
    } else if (s.phase === 'teams-pick') {
      const picks = game.teampick || {};
      const names = round.teamNames || ['Team 1', 'Team 2'];
      if (first) {
        setGame({
          name: s.roundName,
          title: 'Kies je team',
          sub: `Kies op je gsm. Het winnende team krijgt ${fmt(round.winPoints)} punten, het andere ${fmt(round.losePoints)}.`
        });
      }
      const col = (t) => {
        const ids = Object.keys(ps)
          .filter((id) => picks[id] === t)
          .sort(byName);
        return h(
          'div',
          { class: 'panel team-col' },
          h('h2', {}, `${names[t - 1]} (${ids.length})`),
          h('div', { class: 'names' }, ids.map((id) => plaque('div', { class: 'name' }, nameOf(id)))),
          plaque('button', { class: 'win-btn', onclick: () => confirm(names[t - 1] + ' wint. Punten uitdelen?') && finishTeams(t) }, names[t - 1] + ' wint')
        );
      };
      const none = Object.keys(ps)
        .filter((id) => !picks[id])
        .sort(byName);
      fill(body, h('div', { class: 'columns' }, col(1), col(2)), none.length ? h('p', { class: 'hint' }, 'Nog niet gekozen: ' + none.map(nameOf).join(', ')) : null);
    } else if (s.phase === 'hide-place') {
      if (first) {
        setGame({
          name: s.roundName,
          title: 'Verstop je op de kaart',
          sub: 'Tik op je gsm op de plek waar je je verstopt. Daarna gaat iedereen zoeken.',
          btn: 'Start het zoeken',
          onBtn: startSeek,
          timer: true
        });
        fill(body, h('div', { class: 'map-wrap wide-map' }, buildImageMap(s.map)));
      }
      const n = Object.keys(hideSpots()).filter((id) => ps[id]).length;
      $('#gFoot').textContent = `${n} / ${total} verstopt`;
      if (total && n >= total) $('#gBtn').classList.add('ready');
    } else if (s.phase === 'hide-seek') {
      if (first) {
        setGame({
          name: s.roundName,
          title: 'Zoek de anderen!',
          sub: `Tik op je gsm op de kaart waar je iemand vermoedt. Elke gevonden persoon is ${fmt(round.findPoints)} punten waard.`,
          btn: 'Stop en toon alles',
          onBtn: () => (timeOver(s) || confirm('De tijd is nog niet om. Toch stoppen?')) && finishHide(),
          timer: true
        });
        fill(
          body,
          h('div', { class: 'columns' }, h('div', { class: 'map-wrap wide-map grow' }, buildImageMap(s.map)), h('div', { class: 'panel' }, h('h2', {}, 'Beste speurders'), h('ol', { class: 'board compact', id: 'seekBoard' })))
        );
      }
      const rows = Object.keys(ps)
        .map((id) => ({ name: nameOf(id), total: foundCount(id) }))
        .filter((r) => r.total)
        .sort((a, b) => b.total - a.total);
      renderBoard($('#seekBoard'), rows, 8);
      const all = rows.reduce((sum, r) => sum + r.total, 0);
      if (all > timer.answers) SFX.blip();
      timer.answers = all;
    } else if (s.phase === 'mg-play') {
      if (first) {
        setGame({
          name: s.roundName,
          title: s.roundName,
          sub: s.how,
          btn: 'Toon de uitslag',
          onBtn: () => (timeOver(s) || mgRows().every((r) => r.done) || confirm('De tijd is nog niet om. Toch stoppen?')) && finishMinigame(),
          timer: true
        });
      }
      const rows = mgRows();
      fill(body, mgBoard(rows, false));
      body.querySelectorAll('.board-row').forEach((el) => el.classList.remove('slide'));
      const playing = rows.filter((r) => r.done).length;
      $('#gFoot').textContent = `${playing} / ${rows.length} groepen klaar`;
      if (rows.length && rows.every((r) => r.done)) $('#gBtn').classList.add('ready');
    } else if (s.phase === 'gift') {
      const g = s.gift || {};
      if (first) {
        setGame({ name: 'Cadeau-moment', title: 'Tijd voor een cadeautje uit de boom!', sub: 'Welke groep is aan de beurt?', btn: 'Toon wie mag', onBtn: openGift });
        fill(
          body,
          h(
            'div',
            { class: 'gift-stage' },
            h('div', { class: 'gift' }, h('div', { class: 'gift-lid' }), h('div', { class: 'gift-box' }), h('div', { class: 'gift-bow' })),
            h('div', { class: 'gift-reveal', hidden: true })
          )
        );
        SFX.pop();
      }
      const stage = body.querySelector('.gift-stage');
      if (s.opened && stage && !stage.classList.contains('opened')) {
        stage.classList.add('opened');
        $('#gTitle').textContent = g.target && players()[g.target] ? 'Aan de beurt: ' + nameOf(g.target) + '!' : 'Verrassing!';
        $('#gSub').textContent = '';
        $('#gBtn .plaque-text').textContent = 'Verder';
        const rev = stage.querySelector('.gift-reveal');
        rev.hidden = false;
        fill(
          rev,
          plaque('div', { class: 'answer-big correct', orn: true }, g.text),
          g.points && g.type !== 'task' ? h('p', { class: 'fastest' }, `+${fmt(g.points)} punten` + (g.type === 'all' ? ' voor iedereen' : '')) : null
        );
        SFX.fanfare();
        setTimeout(() => FX.burstAt(stage.querySelector('.gift'), 160, 11), 350);
      }
    } else if (s.phase === 'globe-pick') {
      if (first) {
        setGame({
          name: s.roundName,
          title: 'Kies een plek op het land',
          sub: 'Draai de wereldbol op je gsm en tik op land. Probeer zo ver mogelijk van alle anderen te zitten!',
          btn: 'Toon de wereldbol',
          onBtn: () => (timeOver(s) || confirm('De tijd is nog niet om. Toch stoppen?')) && finishGlobe(),
          timer: true
        });
        hostGlobe = Globe.create({ autoRotate: true, speed: 0.02 });
        fill(body, h('div', { class: 'globe-wrap' }, hostGlobe.el));
      }
      const n = Object.keys(globePicks()).length;
      $('#gFoot').textContent = `${n} / ${total} gekozen`;
      if (n > timer.answers) SFX.blip();
      timer.answers = n;
      if (total && n >= total) $('#gBtn').classList.add('ready');
    } else if (s.phase === 'iq-group' || s.phase === 'iq-play') {
      const playing = s.phase === 'iq-play';
      if (first) {
        setGame(
          playing
            ? {
                name: s.roundName,
                sub: 'Los zoveel mogelijk puzzels op. Kun je er eentje niet? Sla ze over!',
                btn: 'Toon resultaat',
                onBtn: () => (timeOver(s) || confirm('De tijd is nog niet om. Toch stoppen?')) && finishIq(),
                timer: true
              }
            : {
                name: s.roundName,
                title: 'Vorm een groepje (of speel alleen)',
                sub: `Vraag op je gsm iemand om samen te spelen, met maximaal ${s.groupMax}. Iedereen puzzelt op zijn eigen gsm; je krijgt het gemiddelde van je groepje.`,
                btn: 'Start de IQ-test',
                onBtn: startIqPlay
              }
        );
        if (!body.querySelector('.iq-board')) {
          iqEls.clear();
          fill(body, h('div', { class: 'iq-board' }));
        }
      }
      layoutIq(body.querySelector('.iq-board'), playing);
    } else if (s.phase === 'gameresult') {
      if (!first) return;
      setGame({ name: s.roundName, title: s.title, btn: 'Stand', onBtn: showBoard });
      if (s.game === 'teams') {
        const picks = game.teampick || {};
        const winners = Object.keys(ps)
          .filter((id) => picks[id] === s.winner)
          .sort(byName);
        const names = h('div', { class: 'names' }, winners.map((id) => plaque('div', { class: 'name pop' }, nameOf(id))));
        fill(body, h('p', { class: 'hint' }, `+${fmt(round.winPoints)} punten voor de winnaars, +${fmt(round.losePoints)} voor het andere team`), names);
        FX.burstAt($('#gTitle'), 140, 10);
        SFX.fanfare();
      } else if (s.game === 'hide') {
        const pins = Object.keys(hideSpots())
          .filter((id) => ps[id])
          .map((id) => ({ x: hideSpots()[id].x, y: hideSpots()[id].y, cls: 'near', label: nameOf(id) }));
        const rows = Object.keys(ps)
          .map((id) => ({ name: nameOf(id), total: foundCount(id) }))
          .sort((a, b) => b.total - a.total);
        fill(
          body,
          h('div', { class: 'columns' }, h('div', { class: 'map-wrap wide-map grow' }, buildImageMap(s.map, pins)), h('div', { class: 'panel' }, h('h2', {}, 'Gevonden'), h('ol', { class: 'board compact', id: 'seekBoard' })))
        );
        renderBoard($('#seekBoard'), rows, 10);
      } else if (s.game === 'mg') {
        fill(body, mgBoard(mgRows(), true));
        setTimeout(() => FX.burstAt($('#gTitle'), 120, 10), 300);
      } else if (s.game === 'globe') {
        const picks = globePicks();
        const near = globeNearest();
        const rows = Object.keys(picks)
          .map((id) => ({ id, name: nameOf(id), total: Math.round(near[id].km) }))
          .sort((a, b) => b.total - a.total);
        const win = rows[0];
        hostGlobe = Globe.create({
          autoRotate: true,
          speed: 0.015,
          lon: win ? picks[win.id].lon : 10,
          lat: win ? Math.max(-50, Math.min(50, picks[win.id].lat)) : 20,
          pins: rows.map((r) => ({ lat: picks[r.id].lat, lon: picks[r.id].lon, label: r.name, cls: win && r.id === win.id ? 'win' : '' }))
        });
        fill(
          body,
          h(
            'div',
            { class: 'columns' },
            h('div', { class: 'globe-wrap grow' }, hostGlobe.el),
            h('div', { class: 'panel' }, h('h2', {}, 'Afstand tot de dichtste buur (km)'), h('ol', { class: 'board compact', id: 'seekBoard' }))
          )
        );
        renderBoard($('#seekBoard'), rows, 10);
        if (win) setTimeout(() => FX.burstAt($('#gTitle'), 120, 10), 300);
      } else if (s.game === 'iq') {
        const rows = iqClusters()
          .map((c) => ({
            name: c.ids.map(nameOf).join(' + '),
            total: Math.round(c.ids.reduce((sum, id) => sum + iqProg(id).pts, 0) / c.ids.length)
          }))
          .sort((a, b) => b.total - a.total);
        const list = h('ol', { class: 'board' });
        fill(body, list);
        renderBoard(list, rows, 10, false);
        list.querySelectorAll('.board-row').forEach((el, i) => {
          el.classList.add('slide');
          el.style.animationDelay = i * 120 + 'ms';
        });
        FX.burstAt($('#gTitle'), 100, 9);
      }
    }
    onTick();
  }

  // Zet de namen op het IQ-bord: iedereen op een vaste willekeurige plek,
  // groepjes schuiven naar elkaar toe.
  function layoutIq(board, playing) {
    if (!board) return;
    const clusters = iqClusters();
    const seen = new Set();
    let grouped = 0;
    for (const c of clusters) {
      const inGroup = c.ids.length > 1;
      const anchor = inGroup ? c.gid : c.ids[0];
      const x = 9 + hash01(anchor, 1) * 82;
      const y = 6 + hash01(anchor, 2) * (inGroup ? 62 : 80);
      const color = TEAM_COLORS[Math.floor(hash01(anchor, 3) * TEAM_COLORS.length)];
      c.ids.forEach((id, i) => {
        seen.add(id);
        if (inGroup) grouped++;
        let el = iqEls.get(id);
        if (!el) {
          el = plaque('div', { class: 'name iq-name pop' }, '');
          iqEls.set(id, el);
          board.append(el);
        }
        const n = iqProg(id).n;
        el.querySelector('.plaque-text').textContent = nameOf(id) + (playing && n ? ' · ' + n : '');
        el.style.left = x + '%';
        el.style.top = `calc(${y}% + ${i * 2.5}em)`;
        el.classList.toggle('grouped', inGroup);
        el.style.setProperty('--group', inGroup ? color : 'transparent');
      });
    }
    for (const [id, el] of iqEls) {
      if (!seen.has(id)) {
        el.remove();
        iqEls.delete(id);
      }
    }
    if (grouped > timer.grouped) SFX.pop();
    timer.grouped = grouped;
    const solved = Object.keys(players()).reduce((sum, id) => sum + iqProg(id).n, 0);
    if (playing) {
      $('#gFoot').textContent = solved + ' puzzels opgelost';
      if (solved > timer.answers) SFX.blip();
      timer.answers = solved;
    } else {
      const groups = clusters.filter((c) => c.ids.length > 1).length;
      $('#gFoot').textContent = groups + (groups === 1 ? ' groepje' : ' groepjes');
    }
  }

  function renderEnd() {
    showView('v-end');
    if (endBuilt) return;
    endBuilt = true;
    const r = buildRanking(players(), scores(), config());
    const top = (r.teams.length ? r.teams : r.individuals).slice(0, 3);
    const step = (row, place) =>
      row
        ? h(
            'div',
            { class: 'step p' + place },
            h('div', { class: 'who' }, row.name),
            h('div', { class: 'pts' }, fmt(row.total)),
            plaque('div', { class: 'block' }, place)
          )
        : null;
    $('#podium').replaceChildren(...[step(top[1], 2), step(top[0], 1), step(top[2], 3)].filter(Boolean));
    if (top[2]) setTimeout(SFX.drum, 500);
    if (top[1]) setTimeout(SFX.drum, 1700);
    setTimeout(() => {
      SFX.drum();
      SFX.fanfare();
      FX.rain(9);
      FX.burstAt($('.step.p1'), 160, 11);
    }, 3100);
    setTimeout(() => {
      $('#endLists').hidden = false;
      $('#endTeamPanel').hidden = !r.teams.length;
      renderBoard($('#endTeamBoard'), r.teams);
      renderBoard($('#endBoard'), r.individuals);
    }, 4600);
  }
})();
