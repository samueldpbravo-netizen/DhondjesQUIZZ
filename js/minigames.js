// De 5 kerstspelletjes die op de gsm gespeeld worden.
// Elk spel: MiniGames[naam](box, api) -> stopfunctie
//   api.endAt                    het moment (servertijd, ms) waarop de tijd om is
//   api.report(score, label, done)  stuurt het resultaat door; hogere score = beter
(function () {
  const now = () => (window.Store ? Store.now() : Date.now());
  const left = (api) => api.endAt - now();
  // Controleert om de 200 ms of de tijd om is.
  function watch(api, onEnd) {
    const iv = setInterval(() => {
      if (left(api) <= 0) {
        clearInterval(iv);
        onEnd();
      }
    }, 200);
    return () => clearInterval(iv);
  }

  const G = {};

  // 1. Cadeaus vangen: tik zoveel mogelijk cadeautjes, pas op voor de steenkool.
  G.catch = (box, api) => {
    let score = 0;
    let alive = true;
    const info = h('p', { class: 'mg-info' }, 'Gevangen: 0');
    const field = h('div', { class: 'mg-field' });
    fill(box, h('p', { class: 'hint' }, 'Tik op de cadeautjes! Een ster is 2 waard. Pas op voor de steenkool (-2).'), info, field);
    const ITEMS = [['🎁', 1], ['🎁', 1], ['🎁', 1], ['🎄', 1], ['🍪', 1], ['⭐', 2], ['🪨', -2], ['🪨', -2]];
    const label = () => score + ' gevangen';
    function spawn() {
      if (!alive) return;
      const [e, v] = ITEMS[Math.floor(Math.random() * ITEMS.length)];
      const el = h('button', { type: 'button', class: 'mg-item', style: `left:${4 + Math.random() * 80}%;top:${4 + Math.random() * 78}%` }, e);
      el.onpointerdown = (ev) => {
        ev.preventDefault();
        if (el.done || !alive) return;
        el.done = true;
        score = Math.max(0, score + v);
        el.classList.add(v > 0 ? 'hit' : 'bad');
        if (v > 0) SFX.pop();
        else SFX.bad();
        info.textContent = 'Gevangen: ' + score;
        api.report(score, label());
        setTimeout(() => el.remove(), 250);
      };
      field.append(el);
      setTimeout(() => !el.done && el.remove(), 850 + Math.random() * 500);
      setTimeout(spawn, 350 + Math.random() * 300);
    }
    const stopWatch = watch(api, () => {
      alive = false;
      field.replaceChildren(h('p', { class: 'status' }, 'Tijd om!'));
      info.textContent = 'Klaar! ' + label();
      api.report(score, label(), true);
    });
    api.report(0, label());
    spawn();
    return () => {
      alive = false;
      stopWatch();
    };
  };

  // 2. Sneeuwbal-reflex: wacht tot de sneeuwbal verschijnt en tik zo snel mogelijk.
  //    Zoveel pogingen als je wilt tot de tijd om is; de 10 beste tellen.
  G.reflex = (box, api) => {
    const BEST = 10;
    const times = [];
    let phase = 'idle';
    let t0 = 0;
    let timer = null;
    let alive = true;
    const pad = h('button', { type: 'button', class: 'mg-pad' }, 'Tik om te starten');
    const info = h('p', { class: 'mg-info' }, 'Poging 1');
    const best = h('p', { class: 'mg-best' }, `De ${BEST} beste pogingen tellen. Blijf spelen tot de tijd om is!`);
    fill(box, h('p', { class: 'hint' }, 'Wacht tot de sneeuwbal verschijnt en tik dan zo snel mogelijk! Te vroeg = 1 seconde straf.'), info, pad, best);
    const top = () => times.slice().sort((x, y) => x - y).slice(0, BEST);
    const avg = () => Math.round(top().reduce((a, b) => a + b, 0) / top().length);
    const send = (done) => (times.length ? api.report(Math.round(1e6 / avg()), `${avg()} ms gemiddeld`, done) : api.report(0, 'geen poging', done));
    function arm() {
      phase = 'wait';
      pad.className = 'mg-pad wait';
      pad.textContent = 'Wacht…';
      timer = setTimeout(() => {
        if (!alive) return;
        phase = 'go';
        t0 = performance.now();
        pad.className = 'mg-pad go';
        pad.textContent = '❄️ NU!';
      }, 1200 + Math.random() * 2300);
    }
    pad.onpointerdown = (e) => {
      e.preventDefault();
      if (!alive) return;
      if (phase === 'idle' || phase === 'between') return arm();
      if (phase === 'wait') {
        clearTimeout(timer);
        times.push(1000);
        SFX.bad();
        pad.className = 'mg-pad early';
        pad.textContent = 'Te vroeg! Tik om verder te gaan';
      } else if (phase === 'go') {
        const ms = Math.round(performance.now() - t0);
        times.push(ms);
        SFX.good();
        pad.className = 'mg-pad done';
        pad.textContent = `${ms} ms! Tik voor de volgende`;
      }
      phase = 'between';
      info.textContent = `Poging ${times.length + 1}`;
      best.textContent = `Gemiddelde van je ${Math.min(BEST, times.length)} beste: ${avg()} ms`;
      send(false);
    };
    const stopWatch = watch(api, () => {
      if (!alive) return;
      alive = false;
      clearTimeout(timer);
      pad.className = 'mg-pad done';
      pad.textContent = times.length ? `Tijd om! Gemiddeld ${avg()} ms` : 'Tijd om!';
      send(true);
    });
    api.report(0, 'nog bezig');
    return () => {
      alive = false;
      clearTimeout(timer);
      stopWatch();
    };
  };

  // 2b. Kerstballen tikken: in een 5x5-vak verschijnen kerstballen; tik ze zo snel mogelijk aan.
  //     5 rondes (3, 4, 5, 6 en 7 ballen). Daarna je gemiddelde snelheid, en dan is de
  //     volgende speler van de groep aan de beurt. De beste speler telt voor de groep.
  G.baubles = (box, api) => {
    const ROUNDS = [3, 4, 5, 6, 7];
    const BALLS = ['#e8283c', '#2bb35e', '#f2c24a', '#3a86ff', '#b15ad8'];
    const runs = []; // gemiddelde ms per bal van elke speler
    let alive = true;
    let round = 0;
    let left = 0;
    let t0 = 0;
    let runTime = 0;
    let runBalls = 0;
    let busy = false;
    const info = h('p', { class: 'mg-info' });
    const field = h('div', { class: 'mg-bauble-grid' });
    const result = h('div', { class: 'mg-runs' });
    fill(box, h('p', { class: 'hint' }, 'Tik zo snel mogelijk op alle kerstballen. Mis je? Dan kost dat een kwart seconde.'), info, field, result);
    const bestAvg = () => Math.min(...runs);
    const label = () => (runs.length ? `${bestAvg()} ms per bal (beste speler)` : 'nog bezig');
    function cells(fn) {
      field.replaceChildren(...Array.from({ length: 25 }, (_, i) => fn(i)));
    }
    function paintRuns() {
      fill(
        result,
        runs.length ? h('p', { class: 'mg-best' }, runs.map((r, i) => `Speler ${i + 1}: ${r} ms`).join(' · ')) : null
      );
    }
    function startScreen() {
      busy = false;
      const who = runs.length ? `Speler ${runs.length + 1}, jij bent!` : 'Speler 1, klaar?';
      info.textContent = who;
      cells((i) =>
        i === 12
          ? h('button', { type: 'button', class: 'mg-bauble-start', onclick: () => alive && startRun() }, 'Start')
          : h('div', { class: 'mg-bauble-cell' })
      );
      paintRuns();
    }
    function startRun() {
      round = 0;
      runTime = 0;
      runBalls = 0;
      nextRound();
    }
    function nextRound() {
      if (!alive) return;
      const n = ROUNDS[round];
      const spots = shuffled([...Array(25).keys()]).slice(0, n);
      left = n;
      info.textContent = `Ronde ${round + 1} van ${ROUNDS.length}: ${n} ballen`;
      cells((i) => {
        const c = h('div', { class: 'mg-bauble-cell' });
        if (spots.includes(i)) {
          const ball = h('button', { type: 'button', class: 'mg-bauble', style: `--c:${BALLS[(i + round) % BALLS.length]}`, 'aria-label': 'kerstbal' });
          ball.onpointerdown = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!alive || ball.done) return;
            ball.done = true;
            ball.classList.add('popped');
            SFX.pop();
            if (--left === 0) endRound();
          };
          c.append(ball);
        } else {
          c.onpointerdown = (e) => {
            e.preventDefault();
            if (!alive || busy) return;
            t0 -= 250; // straf voor misklikken
            SFX.bad();
            c.classList.add('miss');
            setTimeout(() => c.classList.remove('miss'), 250);
          };
        }
        return c;
      });
      busy = false;
      t0 = performance.now();
    }
    function endRound() {
      busy = true;
      const ms = Math.round(performance.now() - t0);
      runTime += ms;
      runBalls += ROUNDS[round];
      info.textContent = `${(ms / 1000).toFixed(2)} s voor ${ROUNDS[round]} ballen!`;
      round++;
      if (round < ROUNDS.length) return setTimeout(nextRound, 800);
      // klaar: gemiddelde snelheid per bal
      const avg = Math.round(runTime / runBalls);
      runs.push(avg);
      SFX.good();
      FX.burstAt(field, 60, 7);
      api.report(Math.round(1e6 / bestAvg()), label());
      info.textContent = `Gemiddeld ${avg} ms per bal!`;
      setTimeout(() => {
        if (!alive) return;
        cells((i) =>
          i === 12
            ? h('button', { type: 'button', class: 'mg-bauble-start', onclick: () => alive && startScreen() }, 'Volgende speler')
            : h('div', { class: 'mg-bauble-cell' })
        );
        paintRuns();
      }, 900);
    }
    const stopWatch = watch(api, () => {
      if (!alive) return;
      alive = false;
      info.textContent = runs.length ? `Tijd om! Beste: ${bestAvg()} ms per bal` : 'Tijd om!';
      field.classList.add('over');
      api.report(runs.length ? Math.round(1e6 / bestAvg()) : 0, label(), true);
    });
    api.report(0, label());
    startScreen();
    return () => {
      alive = false;
      stopWatch();
    };
  };

  // 3. Kerst-memory: zoek de 8 paren. Alles gevonden? Dan telt ook de snelheid.
  G.memory = (box, api) => {
    const E = ['🎄', '🎅', '⛄', '🦌', '🎁', '🔔', '⭐', '🍪'];
    const cards = shuffled([...E, ...E]);
    let open = [];
    let found = 0;
    let lock = false;
    let alive = true;
    const start = now();
    const info = h('p', { class: 'mg-info' }, 'Paren: 0 / 8');
    const grid = h(
      'div',
      { class: 'mg-memory' },
      cards.map((e) => {
        const c = h('button', { type: 'button', class: 'mg-card' }, h('span', {}, e));
        c.onclick = () => flip(c, e);
        return c;
      })
    );
    fill(box, h('p', { class: 'hint' }, 'Zoek de paren. Hoe sneller, hoe beter!'), info, grid);
    function report(done) {
      const all = found === E.length;
      const secs = Math.round((now() - start) / 1000);
      const bonus = all ? Math.max(0, Math.round(left(api) / 1000)) * 10 : 0;
      info.textContent = all ? `Alles gevonden in ${secs} s!` : `Paren: ${found} / 8`;
      api.report(found * 100 + bonus, all ? `alle paren in ${secs} s` : `${found} paren`, all || done);
      if (all) alive = false;
    }
    function flip(c, e) {
      if (!alive || lock || c.classList.contains('open')) return;
      c.classList.add('open');
      SFX.click();
      open.push([c, e]);
      if (open.length < 2) return;
      const [[a, x], [b, y]] = open;
      open = [];
      if (x === y) {
        found++;
        a.classList.add('found');
        b.classList.add('found');
        SFX.good();
        report(false);
      } else {
        lock = true;
        setTimeout(() => {
          a.classList.remove('open');
          b.classList.remove('open');
          lock = false;
        }, 650);
      }
    }
    const stopWatch = watch(api, () => {
      if (!alive) return;
      alive = false;
      report(true);
    });
    api.report(0, '0 paren');
    return () => {
      alive = false;
      stopWatch();
    };
  };

  // 4. Kerstwoorden ontwarren: zoveel mogelijk woorden in de tijd.
  G.words = (box, api) => {
    const W = ['KERSTBOOM', 'SNEEUWMAN', 'RENDIER', 'KERSTMAN', 'CADEAU', 'SLINGER', 'KAARS', 'ENGEL', 'KALKOEN', 'ARRESLEE',
      'KRANS', 'MARETAK', 'HULST', 'KERSTSTOL', 'PAKJES', 'SNEEUWVLOK', 'PEPERKOEK', 'KLOKJES', 'KERSTBAL', 'VUURWERK'];
    const list = shuffled(W);
    let i = 0;
    let solved = 0;
    let alive = true;
    const info = h('p', { class: 'mg-info' }, 'Opgelost: 0');
    const tiles = h('div', { class: 'tiles' });
    const input = h('input', { autocomplete: 'off', autocapitalize: 'characters', placeholder: 'Typ het woord', enterKeyHint: 'send' });
    const word = () => list[i % list.length];
    function scramble(w) {
      let s = w;
      for (let k = 0; k < 20 && s === w; k++) s = shuffled(w.split('')).join('');
      return s;
    }
    function show() {
      tiles.replaceChildren(...scramble(word()).split('').map((ch) => plaque('div', { class: 'tile' }, ch)));
      input.value = '';
    }
    const form = h(
      'form',
      {
        onsubmit: (e) => {
          e.preventDefault();
          if (!alive) return;
          if (normalizeText(input.value).replace(/ /g, '') === normalizeText(word())) {
            solved++;
            SFX.good();
            FX.burstAt(tiles, 30, 5);
            i++;
            show();
            info.textContent = 'Opgelost: ' + solved;
            api.report(solved, solved + ' woorden');
          } else {
            SFX.bad();
            FX.shake(input);
          }
        }
      },
      input,
      h(
        'div',
        { class: 'sub-buttons' },
        plaque('button', { type: 'button', class: 'skip', onclick: () => alive && (i++, show(), SFX.click()) }, 'Sla over'),
        plaque('button', {}, 'Controleer')
      )
    );
    fill(box, h('p', { class: 'hint' }, 'Welk kerstwoord zit hier verstopt?'), info, tiles, form);
    show();
    input.focus();
    const stopWatch = watch(api, () => {
      if (!alive) return;
      alive = false;
      input.disabled = true;
      info.textContent = 'Tijd om! ' + solved + ' woorden';
      api.report(solved, solved + ' woorden', true);
    });
    api.report(0, '0 woorden');
    return () => {
      alive = false;
      stopWatch();
    };
  };

  // 5. Kerstlichtjes onthouden: herhaal de volgorde waarin de lichtjes oplichten.
  G.simon = (box, api) => {
    const COLORS = ['#e8283c', '#2bb35e', '#f2c24a', '#3a86ff'];
    const NOTES = [523.3, 659.3, 784, 1046.5];
    const timers = [];
    let seq = [];
    let pos = 0;
    let showing = true;
    let alive = true;
    let top = 0;
    const bulbs = COLORS.map((c, k) => {
      const b = h('button', { type: 'button', class: 'mg-bulb', style: `--c:${c}` });
      b.onpointerdown = (e) => {
        e.preventDefault();
        press(k);
      };
      return b;
    });
    const info = h('p', { class: 'mg-info' }, 'Kijk goed…');
    const best = h('p', { class: 'mg-best' }, 'Langste reeks: 0');
    fill(box, h('p', { class: 'hint' }, 'Onthoud welke lichtjes oplichten en tik ze in dezelfde volgorde.'), info, h('div', { class: 'mg-bulbs' }, bulbs), best);
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    function flash(k, ms) {
      bulbs[k].classList.add('lit');
      SFX.note(NOTES[k]);
      later(() => bulbs[k].classList.remove('lit'), ms);
    }
    function next() {
      if (!alive) return;
      seq.push(Math.floor(Math.random() * 4));
      pos = 0;
      showing = true;
      info.textContent = 'Kijk goed…';
      seq.forEach((k, i) => later(() => alive && flash(k, 380), 600 + i * 560));
      later(() => {
        showing = false;
        if (alive) info.textContent = 'Jouw beurt!';
      }, 600 + seq.length * 560);
    }
    function press(k) {
      if (!alive || showing) return;
      flash(k, 200);
      if (k !== seq[pos]) {
        SFX.bad();
        FX.shake(info);
        info.textContent = 'Fout! Opnieuw…';
        seq = [];
        showing = true;
        return later(next, 900);
      }
      pos++;
      if (pos === seq.length) {
        top = Math.max(top, seq.length);
        best.textContent = 'Langste reeks: ' + top;
        api.report(top, `reeks van ${top}`);
        showing = true;
        later(next, 700);
      }
    }
    const stopWatch = watch(api, () => {
      if (!alive) return;
      alive = false;
      timers.forEach(clearTimeout);
      info.textContent = 'Tijd om!';
      api.report(top, `reeks van ${top}`, true);
    });
    api.report(0, 'reeks van 0');
    next();
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
      stopWatch();
    };
  };

  // 6. Cadeaudoku (zoals Meowdoku): zet in elk kleurvak precies één cadeau.
  //    Eén cadeau per rij en per kolom, en cadeaus raken elkaar niet, ook niet schuin.
  //    Alle groepen krijgen dezelfde puzzels (zelfde startgetal), steeds een beetje groter.
  function seeded(seed) {
    let x = Math.abs(Math.floor(seed)) % 2147483647 || 1;
    return () => (x = (x * 16807) % 2147483647) / 2147483647;
  }
  function dokuSolve(N, reg, limit) {
    let count = 0;
    const cols = new Array(N).fill(false);
    const regs = new Array(N).fill(false);
    (function row(r, prev) {
      if (count >= limit) return;
      if (r === N) return void count++;
      for (let c = 0; c < N; c++) {
        const g = reg[r * N + c];
        if (cols[c] || regs[g] || (prev >= 0 && Math.abs(c - prev) <= 1)) continue;
        cols[c] = regs[g] = true;
        row(r + 1, c);
        cols[c] = regs[g] = false;
        if (count >= limit) return;
      }
    })(0, -1);
    return count;
  }
  function dokuMake(N, rnd) {
    for (let attempt = 0; attempt < 5000; attempt++) {
      // 1. een geldige plaatsing van N cadeaus
      let q = null;
      for (let t = 0; t < 200 && !q; t++) {
        const p = [];
        const used = new Set();
        for (let r = 0; r < N; r++) {
          const opts = [...Array(N).keys()].filter((c) => !used.has(c) && (r === 0 || Math.abs(c - p[r - 1]) > 1));
          if (!opts.length) break;
          const c = opts[Math.floor(rnd() * opts.length)];
          p.push(c);
          used.add(c);
        }
        if (p.length === N) q = p;
      }
      // 2. vanuit elk cadeau een kleurvak laten groeien
      const reg = new Array(N * N).fill(-1);
      const front = [];
      q.forEach((c, r) => {
        reg[r * N + c] = r;
        front.push(r * N + c);
      });
      let todo = N * N - N;
      while (todo > 0) {
        const i = Math.floor(rnd() * front.length);
        const cell = front[i];
        const r = Math.floor(cell / N);
        const c = cell % N;
        const nb = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && reg[a * N + b] < 0);
        if (!nb.length) {
          front.splice(i, 1);
          continue;
        }
        const [a, b] = nb[Math.floor(rnd() * nb.length)];
        reg[a * N + b] = reg[cell];
        front.push(a * N + b);
        todo--;
      }
      // 3. alleen houden als er precies één oplossing is
      if (dokuSolve(N, reg, 2) === 1) return reg;
    }
    return null;
  }
  const DOKU_COLORS = ['#e8737a', '#f2bd4c', '#7cc77c', '#6aaee8', '#b48ad8', '#f39ac0', '#4fbfb0', '#c9a27a'];
  const DOKU_SIZES = [5, 5, 6, 6, 7, 7, 8, 8, 8, 8];

  G.gifts = (box, api) => {
    const rnd = seeded(api.seed || api.endAt);
    let level = 0;
    let solved = 0;
    let points = 0;
    let alive = true;
    let N = 0;
    let reg = null;
    let marks = [];
    const info = h('p', { class: 'mg-info' });
    const rules = h(
      'div',
      { class: 'doku-rules' },
      h('span', {}, '1 cadeau per kleur'),
      h('span', {}, '1 per rij en kolom'),
      h('span', {}, 'Cadeaus raken elkaar niet, ook niet schuin')
    );
    const grid = h('div', { class: 'doku' });
    // Tikken: leeg -> ✕ -> 🎁 -> leeg. Slepen: alle lege vakjes onderweg worden een ✕.
    let drag = null;
    // Welk vakje ligt onder de vinger? Berekend uit de positie, niet uit het element,
    // zodat het ook werkt terwijl een vakje nog aan het animeren is.
    const cellAt = (e) => {
      const r = grid.getBoundingClientRect();
      const col = Math.floor(((e.clientX - r.left) / r.width) * N);
      const row = Math.floor(((e.clientY - r.top) / r.height) * N);
      return col >= 0 && row >= 0 && col < N && row < N ? row * N + col : null;
    };
    const cross = (i) => {
      if (i == null || marks[i] !== 0) return;
      marks[i] = 1;
      SFX.click();
    };
    grid.addEventListener('pointerdown', (e) => {
      const i = cellAt(e);
      if (!alive || i == null) return;
      e.preventDefault();
      drag = { start: i, moved: false };
      if (grid.setPointerCapture) grid.setPointerCapture(e.pointerId);
    });
    grid.addEventListener('pointermove', (e) => {
      if (!drag || !alive) return;
      const i = cellAt(e);
      if (i == null || (i === drag.start && !drag.moved)) return;
      if (!drag.moved) {
        drag.moved = true;
        cross(drag.start);
      }
      cross(i);
      paint();
    });
    const end = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (!alive || d.moved) return;
      marks[d.start] = (marks[d.start] + 1) % 3;
      SFX.click();
      paint();
    };
    grid.addEventListener('pointerup', end);
    grid.addEventListener('pointercancel', () => (drag = null));
    fill(box, rules, info, grid, h('p', { class: 'hint small-text' }, 'Tik één keer voor ✕, twee keer voor 🎁, drie keer om leeg te maken. Sleep over vakjes voor snelle kruisjes.'));
    const label = () => `${solved} ${solved === 1 ? 'puzzel' : 'puzzels'}`;

    function clashes() {
      const gifts = [];
      marks.forEach((m, i) => m === 2 && gifts.push(i));
      const bad = new Set();
      for (const a of gifts) {
        for (const b of gifts) {
          if (a >= b) continue;
          const ra = Math.floor(a / N);
          const ca = a % N;
          const rb = Math.floor(b / N);
          const cb = b % N;
          if (ra === rb || ca === cb || reg[a] === reg[b] || (Math.abs(ra - rb) <= 1 && Math.abs(ca - cb) <= 1)) {
            bad.add(a);
            bad.add(b);
          }
        }
      }
      return { gifts, bad };
    }
    function paint() {
      const { gifts, bad } = clashes();
      [...grid.children].forEach((el, i) => {
        el.textContent = marks[i] === 2 ? '🎁' : marks[i] === 1 ? '✕' : '';
        el.classList.toggle('has-gift', marks[i] === 2);
        el.classList.toggle('clash', bad.has(i));
      });
      info.textContent = `Puzzel ${level + 1}: ${gifts.length} / ${N} 🎁`;
      if (gifts.length === N && !bad.size) win();
    }
    function win() {
      alive = false;
      solved++;
      points += N * 100;
      grid.classList.add('solved');
      SFX.good();
      FX.burstAt(grid, 80, 8);
      info.textContent = 'Opgelost!';
      api.report(points, label());
      setTimeout(() => {
        if (left(api) <= 0) return;
        level++;
        alive = true;
        start();
      }, 1100);
    }
    function start() {
      N = DOKU_SIZES[Math.min(level, DOKU_SIZES.length - 1)];
      reg = dokuMake(N, rnd);
      marks = new Array(N * N).fill(0);
      grid.classList.remove('solved');
      grid.style.gridTemplateColumns = `repeat(${N}, minmax(0, 1fr))`;
      grid.style.gridTemplateRows = `repeat(${N}, minmax(0, 1fr))`;
      grid.replaceChildren(
        ...reg.map((g, i) => {
          const c = h('button', { type: 'button', class: 'doku-cell', style: `background:${DOKU_COLORS[g % DOKU_COLORS.length]}` });
          // dikkere rand waar een ander kleurvak begint
          const r = Math.floor(i / N);
          const col = i % N;
          if (col < N - 1 && reg[i + 1] !== g) c.classList.add('edge-r');
          if (r < N - 1 && reg[i + N] !== g) c.classList.add('edge-b');
          c.dataset.i = i;
          return c;
        })
      );
      paint();
    }
    const stopWatch = watch(api, () => {
      alive = false;
      grid.classList.add('solved');
      info.textContent = 'Tijd om! ' + label();
      api.report(points, label(), true);
    });
    api.report(0, label());
    start();
    return () => {
      alive = false;
      stopWatch();
    };
  };

  window.MiniGames = G;
})();
