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

  // 2. Sneeuwbal-reflex: wacht tot de sneeuwbal verschijnt en tik zo snel mogelijk (5 pogingen).
  G.reflex = (box, api) => {
    const TRIES = 5;
    const times = [];
    let phase = 'idle';
    let t0 = 0;
    let timer = null;
    let alive = true;
    const pad = h('button', { type: 'button', class: 'mg-pad' }, 'Tik om te starten');
    const info = h('p', { class: 'mg-info' }, `Poging 1 van ${TRIES}`);
    fill(box, h('p', { class: 'hint' }, 'Wacht tot de sneeuwbal verschijnt en tik dan zo snel mogelijk! Te vroeg = 1 seconde straf.'), info, pad);
    const avg = () => Math.round(times.reduce((a, b) => a + b, 0) / times.length);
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
      const done = times.length >= TRIES;
      info.textContent = done ? `Klaar! Gemiddeld ${avg()} ms` : `Poging ${times.length + 1} van ${TRIES}`;
      send(done);
      if (done) {
        alive = false;
        pad.className = 'mg-pad done';
        pad.textContent = `Gemiddeld ${avg()} ms`;
      }
    };
    const stopWatch = watch(api, () => {
      if (!alive) return;
      alive = false;
      clearTimeout(timer);
      pad.className = 'mg-pad done';
      pad.textContent = 'Tijd om!';
      send(true);
    });
    api.report(0, 'nog bezig');
    return () => {
      alive = false;
      clearTimeout(timer);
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

  window.MiniGames = G;
})();
