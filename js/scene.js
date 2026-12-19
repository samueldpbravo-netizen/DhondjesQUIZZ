// Tekent de achtergrond: een kerstkamer met versierde boom, sneeuw achter het raam,
// een haardvuur met kousen en een slinger met lampjes.
// Staat er een foto media/achtergrond.jpg, dan wordt die gebruikt in plaats van de tekening.
(function () {
  let seed = 25;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const f1 = (v) => v.toFixed(1);
  const r = (x, y, w, h, fill, extra) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra || ''}/>`;
  const LIGHTS = ['#ffd66b', '#ff5a5a', '#7dff9a', '#7cc8ff', '#ffb04a', '#ff8ad8'];

  // Een lampje dat knippert (de animatie staat in style.css)
  function bulb(x, y, rad, color) {
    const d = f1(rnd() * -4);
    const dur = f1(1.6 + rnd() * 2.4);
    return (
      `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad * 3.2)}" fill="${color}" opacity=".35" class="sc-halo" style="animation-delay:${d}s;animation-duration:${dur}s"/>` +
      `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad)}" fill="${color}" class="sc-light" style="animation-delay:${d}s;animation-duration:${dur}s"/>`
    );
  }

  // Slinger van dennentakken met lampjes, hangend in bogen
  function garland(x0, x1, y, sag, arcs, lightsPerArc) {
    const w = (x1 - x0) / arcs;
    let d = `M${x0} ${y}`;
    for (let i = 0; i < arcs; i++) d += ` Q${x0 + w * i + w / 2} ${y + sag * 2} ${x0 + w * (i + 1)} ${y}`;
    let s = `<path d="${d}" stroke="#0e2a19" stroke-width="30" fill="none" stroke-linecap="round"/>`;
    s += `<path d="${d}" stroke="#1d4d2e" stroke-width="20" fill="none" stroke-dasharray="3 5" stroke-linecap="round"/>`;
    s += `<path d="${d}" stroke="#2f6b40" stroke-width="10" fill="none" stroke-dasharray="2 9" stroke-linecap="round"/>`;
    for (let i = 0; i < arcs; i++) {
      for (let k = 1; k <= lightsPerArc; k++) {
        const t = k / (lightsPerArc + 1);
        const bx = x0 + w * i + w * t;
        const by = y + sag * 2 * 2 * t * (1 - t);
        s += bulb(bx, by + 10, 5, LIGHTS[(i * lightsPerArc + k) % LIGHTS.length]);
      }
      // strik bovenaan elke boog
      const sx = x0 + w * i;
      s += `<path d="M${sx} ${y} l-16 -10 v20 Z M${sx} ${y} l16 -10 v20 Z" fill="#b3122a"/><circle cx="${sx}" cy="${y}" r="5" fill="#e23a4c"/>`;
    }
    return s;
  }

  // De kerstboom
  function tree(cx, top, base, halfW) {
    let s = `<ellipse cx="${cx}" cy="${base - 260}" rx="${halfW * 1.5}" ry="${(base - top) * 0.62}" fill="url(#treeGlow)" class="sc-treeglow"/>`;
    const tiers = 6;
    const greens = ['#0f3a22', '#134629', '#175231', '#1b5c37'];
    for (let i = 0; i < tiers; i++) {
      const t0 = top + ((base - top) * i * 0.85) / tiers;
      const t1 = top + ((base - top) * (i + 1.25)) / tiers;
      const hw = halfW * Math.min(1, (t1 - top) / (base - top)) * 1.05;
      let bottom = '';
      const n = 6 + i;
      for (let k = 0; k <= n; k++) {
        const x = cx + hw - (2 * hw * k) / n;
        bottom += ` L${f1(x)} ${f1(t1 + (k % 2 ? 14 : 0))}`;
      }
      s += `<path d="M${cx} ${t0}${bottom.replace(' L', ' L')} Z" fill="${greens[i % greens.length]}"/>`;
      s += `<path d="M${cx} ${t0} L${f1(cx + hw * 0.55)} ${f1(t1)} L${cx} ${f1(t1)} Z" fill="#000" opacity=".18"/>`;
    }
    // stam en pot
    s += r(cx - 20, base, 40, 34, '#3a2414') + `<path d="M${cx - 54} ${base + 28} h108 l-12 46 h-84 Z" fill="#9e1426"/>` + r(cx - 58, base + 26, 116, 10, '#c9a24a');
    // gouden guirlandes
    for (let i = 0; i < 4; i++) {
      const y = top + (base - top) * (0.28 + i * 0.18);
      const hw = halfW * ((y - top) / (base - top));
      s += `<path d="M${f1(cx - hw * 0.85)} ${f1(y - 20)} Q${cx} ${f1(y + 40)} ${f1(cx + hw * 0.85)} ${f1(y - 40)}" stroke="#e8c15a" stroke-width="4" fill="none" stroke-dasharray="1 6" stroke-linecap="round" opacity=".9"/>`;
    }
    const inside = () => {
      const y = top + 50 + rnd() * (base - top - 70);
      const hw = halfW * ((y - top) / (base - top)) * 0.82;
      return [cx + (rnd() * 2 - 1) * hw, y];
    };
    // ballen
    for (let i = 0; i < 26; i++) {
      const [x, y] = inside();
      const col = pick(['#c8102e', '#e8c15a', '#d9dde6', '#2a6fd6', '#a0103a']);
      const rad = 9 + rnd() * 6;
      s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rad)}" fill="${col}"/><circle cx="${f1(x - rad * 0.35)}" cy="${f1(y - rad * 0.35)}" r="${f1(rad * 0.3)}" fill="#fff" opacity=".55"/>`;
    }
    // lampjes
    for (let i = 0; i < 44; i++) {
      const [x, y] = inside();
      s += bulb(x, y, 4, pick(LIGHTS));
    }
    // ster
    const star = (R, ri) =>
      Array.from({ length: 10 }, (_, k) => {
        const a = (Math.PI / 5) * k - Math.PI / 2;
        const rr = k % 2 ? ri : R;
        return `${f1(cx + Math.cos(a) * rr)},${f1(top - 8 + Math.sin(a) * rr)}`;
      }).join(' ');
    s += `<circle cx="${cx}" cy="${top - 8}" r="70" fill="url(#starGlow)" class="sc-star-glow"/>`;
    s += `<polygon points="${star(38, 16)}" fill="#ffd34d" stroke="#fff3b0" stroke-width="2" class="sc-star"/>`;
    return s;
  }

  function present(x, y, w, h, box, ribbon) {
    return (
      r(x, y - h, w, h, box, 'rx="3"') +
      r(x, y - h, w, h * 0.22, '#000', 'opacity=".15"') +
      r(x + w / 2 - 6, y - h, 12, h, ribbon) +
      r(x, y - h * 0.62, w, 10, ribbon) +
      `<path d="M${x + w / 2} ${y - h} q-30 -26 -34 -4 q4 14 34 4 q30 10 34 -4 q-4 -22 -34 4 Z" fill="${ribbon}"/>`
    );
  }

  function stocking(x, y, body, cuff) {
    return (
      `<path d="M${x - 20} ${y + 10} v90 q0 34 34 34 h34 q22 0 22 -20 q0 -22 -22 -22 h-26 v-82 Z" fill="${body}"/>` +
      r(x - 26, y - 4, 52, 26, cuff, 'rx="8"') +
      `<path d="M${x} ${y - 4} v-14" stroke="#c9a24a" stroke-width="3"/>`
    );
  }

  function candle(x, base, hgt) {
    return (
      `<ellipse cx="${x}" cy="${base - hgt - 14}" rx="46" ry="46" fill="url(#candleGlow)" class="sc-candle-glow"/>` +
      r(x - 9, base - hgt, 18, hgt, '#c8102e', 'rx="3"') +
      `<path class="sc-candle" d="M${x} ${base - hgt - 26} C${x + 8} ${base - hgt - 12} ${x + 5} ${base - hgt - 2} ${x} ${base - hgt - 2} C${x - 5} ${base - hgt - 2} ${x - 8} ${base - hgt - 12} ${x} ${base - hgt - 26} Z" fill="#ffd27a"/>`
    );
  }

  function flame(cx, base, w, hgt, cls, fill) {
    return `<path class="sc-flame ${cls}" style="transform-origin:${cx}px ${base}px" d="M${cx} ${base - hgt} C${cx + w * 0.9} ${base - hgt * 0.45} ${cx + w} ${base - hgt * 0.1} ${cx} ${base} C${cx - w} ${base - hgt * 0.1} ${cx - w * 0.7} ${base - hgt * 0.5} ${cx} ${base - hgt} Z" fill="${fill}"/>`;
  }

  function pine(x, base, hgt, col, snow) {
    let s = '';
    for (let i = 0; i < 4; i++) {
      const w = hgt * (0.4 - i * 0.08);
      const top = base - hgt * (0.38 + i * 0.2);
      const bot = base - hgt * (i * 0.2);
      s += `<path d="M${x} ${f1(top)} L${f1(x + w)} ${f1(bot)} L${f1(x - w)} ${f1(bot)} Z" fill="${col}"/>`;
      if (snow) s += `<path d="M${x} ${f1(top)} L${f1(x + w * 0.45)} ${f1(top + (bot - top) * 0.45)} L${f1(x - w * 0.45)} ${f1(top + (bot - top) * 0.45)} Z" fill="#dfe8f2" opacity=".85"/>`;
    }
    return s;
  }

  function build() {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
<defs>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0d14"/><stop offset="1" stop-color="#4d121b"/></linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2215"/><stop offset="1" stop-color="#160c06"/></linearGradient>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c1730"/><stop offset="1" stop-color="#2b4370"/></linearGradient>
  <linearGradient id="fl1" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff7a1a"/><stop offset=".6" stop-color="#ffb030"/><stop offset="1" stop-color="#ffe9a0"/></linearGradient>
  <linearGradient id="fl2" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e2491a"/><stop offset="1" stop-color="#ff9a2a"/></linearGradient>
  <radialGradient id="fireGlow"><stop offset="0" stop-color="#ff9a3c" stop-opacity=".7"/><stop offset=".45" stop-color="#ff7a20" stop-opacity=".25"/><stop offset="1" stop-color="#ff7a20" stop-opacity="0"/></radialGradient>
  <radialGradient id="treeGlow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".28"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
  <radialGradient id="starGlow"><stop offset="0" stop-color="#fff3b0" stop-opacity=".9"/><stop offset=".35" stop-color="#ffd34d" stop-opacity=".35"/><stop offset="1" stop-color="#ffd34d" stop-opacity="0"/></radialGradient>
  <radialGradient id="candleGlow"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".55"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient>
  <radialGradient id="shade" cx="50%" cy="45%" r="80%"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></radialGradient>
  <pattern id="paper" width="80" height="80" patternUnits="userSpaceOnUse"><path d="M40 6 l8 12 l-8 12 l-8 -12 Z" fill="#c9a24a" opacity=".12"/><rect x="0" width="2" height="80" fill="#000" opacity=".12"/></pattern>
  <pattern id="tartan" width="48" height="48" patternUnits="userSpaceOnUse"><rect width="48" height="48" fill="#8e1022"/><rect width="16" height="48" fill="#123d25" opacity=".7"/><rect width="48" height="16" fill="#123d25" opacity=".7"/><rect x="30" width="3" height="48" fill="#e8c15a" opacity=".5"/><rect y="30" width="48" height="3" fill="#e8c15a" opacity=".5"/></pattern>
  <clipPath id="winclip"><rect x="520" y="118" width="300" height="372"/></clipPath>
</defs>`;
    // Muur met behang en lambrisering
    s += r(0, 0, 1600, 900, 'url(#wall)') + r(0, 0, 1600, 760, 'url(#paper)');
    s += r(0, 600, 1600, 160, '#0f2a1c') + r(0, 600, 1600, 6, '#c9a24a', 'opacity=".55"');
    for (let x = 30; x < 1600; x += 170) s += r(x, 625, 140, 110, 'none', 'stroke="#c9a24a" stroke-opacity=".22" stroke-width="2" rx="4"');

    // Raam met sneeuwlandschap en vallende sneeuw
    s += r(500, 98, 340, 412, '#e8dcc6') + `<g clip-path="url(#winclip)">` + r(520, 118, 300, 372, 'url(#sky)');
    s += `<circle cx="760" cy="180" r="24" fill="#f2efe0" opacity=".9"/>`;
    for (let i = 0; i < 22; i++) s += `<circle cx="${f1(525 + rnd() * 290)}" cy="${f1(125 + rnd() * 160)}" r="${f1(0.7 + rnd())}" fill="#fff" opacity="${f1(0.3 + rnd() * 0.5)}"/>`;
    s += `<path d="M520 400 Q600 340 690 380 T820 360 V490 H520 Z" fill="#c9d6e6"/>`;
    // huisjes met verlichte ramen
    for (const [hx, hy, hw] of [[560, 398, 60], [690, 386, 72]]) {
      s += r(hx, hy, hw, 44, '#3a2a2a') + `<path d="M${hx - 8} ${hy} L${hx + hw / 2} ${hy - 30} L${hx + hw + 8} ${hy} Z" fill="#eef3f8"/>`;
      s += r(hx + 10, hy + 12, 14, 14, '#ffd27a', 'class="sc-window"') + r(hx + hw - 24, hy + 12, 14, 14, '#ffd27a', 'class="sc-window"');
    }
    s += pine(540, 470, 150, '#0b2a1c', true) + pine(800, 470, 190, '#09241a', true) + pine(650, 486, 110, '#0b2a1c', true);
    s += r(520, 470, 300, 20, '#e6edf5');
    for (let i = 0; i < 46; i++) {
      s += `<circle cx="${f1(522 + rnd() * 296)}" cy="${f1(80 + rnd() * 40)}" r="${f1(1.2 + rnd() * 2.2)}" fill="#fff" opacity="${f1(0.55 + rnd() * 0.45)}" class="sc-snowfall" style="animation-duration:${f1(6 + rnd() * 7)}s;animation-delay:${f1(-rnd() * 13)}s"/>`;
    }
    s += `</g>`;
    s += r(662, 118, 16, 372, '#e8dcc6') + r(520, 296, 300, 14, '#e8dcc6');
    s += r(484, 506, 372, 24, '#d8cbb2') + `<path d="M490 506 q40 -16 90 -6 q60 -14 120 -2 q70 -12 150 6 Z" fill="#f4f7fb"/>`;
    s += candle(560, 506, 38) + candle(780, 506, 30);

    // Krans in het midden van de muur
    s += `<circle cx="1000" cy="250" r="62" fill="none" stroke="#0f3a22" stroke-width="34"/><circle cx="1000" cy="250" r="62" fill="none" stroke="#1f5c36" stroke-width="20" stroke-dasharray="4 7"/>`;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s += `<circle cx="${f1(1000 + Math.cos(a) * 62)}" cy="${f1(250 + Math.sin(a) * 62)}" r="6" fill="#d11a2e"/>`;
    }
    s += `<path d="M1000 312 l-34 -18 v36 Z M1000 312 l34 -18 v36 Z" fill="#b3122a"/><path d="M994 316 l-18 50 l14 -4 l8 12 Z M1006 316 l18 50 l-14 -4 l-8 12 Z" fill="#9e1426"/><circle cx="1000" cy="312" r="8" fill="#e23a4c"/>`;

    // Schouw met haardvuur en kousen
    s += r(1110, 250, 460, 510, '#6a2a1e');
    for (let y = 262; y < 760; y += 30) {
      const off = (Math.floor((y - 262) / 30) % 2) * 35;
      for (let x = 1110 - off; x < 1570; x += 70) s += r(Math.max(1110, x + 2), y, Math.min(66, 1570 - Math.max(1110, x + 2)), 26, pick(['#7a3224', '#70301f', '#823a2a', '#682a1c']), 'rx="3"');
    }
    s += r(1076, 232, 528, 40, '#2a160c') + r(1076, 232, 528, 8, '#4a2a16');
    s += `<path d="M1206 840 V560 q0 -70 134 -70 q134 0 134 70 V840 Z" fill="#070302"/>`;
    s += `<ellipse cx="1340" cy="720" rx="330" ry="300" fill="url(#fireGlow)" class="sc-glow"/>`;
    s += `<g transform="rotate(-9 1340 800)">${r(1244, 786, 196, 30, '#2a1509', 'rx="14"')}</g><g transform="rotate(8 1340 812)">${r(1236, 800, 204, 32, '#1e0f06', 'rx="15"')}</g>`;
    s += `<g class="sc-fire">` + flame(1290, 800, 44, 150, 'f2', 'url(#fl2)') + flame(1392, 802, 40, 135, 'f3', 'url(#fl2)') + flame(1340, 800, 58, 215, 'f1', 'url(#fl1)') + flame(1312, 802, 30, 120, 'f4', 'url(#fl1)') + flame(1372, 802, 28, 105, 'f5', '#ffe9a0') + `</g>`;
    s += r(1170, 838, 340, 16, '#1a0e08');
    s += garland(1080, 1600, 256, 14, 3, 4);
    s += stocking(1150, 286, '#b3122a', '#f4f1ea') + stocking(1250, 290, '#14532d', '#f4f1ea') + stocking(1440, 288, '#b3122a', '#f4f1ea') + stocking(1530, 286, '#c9a24a', '#f4f1ea');
    s += candle(1110, 232, 44) + candle(1570, 232, 56);
    // Krans boven de schouw
    s += `<circle cx="1340" cy="140" r="46" fill="none" stroke="#0f3a22" stroke-width="26"/><circle cx="1340" cy="140" r="46" fill="none" stroke="#1f5c36" stroke-width="14" stroke-dasharray="3 6"/>`;
    s += `<path d="M1340 186 l-24 -13 v26 Z M1340 186 l24 -13 v26 Z" fill="#b3122a"/>`;

    // Vloer en tapijt
    s += r(0, 760, 1600, 140, 'url(#floor)');
    for (let x = -40; x < 1600; x += 190) s += `<path d="M${x} 900 L${x + 90} 760" stroke="#000" stroke-width="2" opacity=".3"/>`;
    s += `<path d="M520 900 L640 800 H1130 L1250 900 Z" fill="url(#tartan)" opacity=".85"/><path d="M560 900 L664 814 H1106 L1210 900 Z" fill="none" stroke="#e8c15a" stroke-width="3" opacity=".5"/>`;

    // Kerstboom met cadeautjes
    s += tree(250, 150, 790, 225);
    s += present(70, 860, 96, 70, '#b3122a', '#e8c15a') + present(180, 872, 70, 52, '#14532d', '#d11a2e') + present(280, 864, 110, 78, '#e8c15a', '#b3122a') + present(400, 870, 74, 56, '#2a5fae', '#f4f1ea') + present(20, 880, 60, 44, '#f4f1ea', '#14532d');

    // Slinger met lampjes bovenaan
    s += garland(-40, 1640, 26, 26, 8, 5);

    // Alles wat donkerder, zodat de plaketten goed leesbaar blijven
    s += r(0, 0, 1600, 900, 'url(#shade)');
    return s + '</svg>';
  }

  function init() {
    const bg = document.querySelector('.bg');
    if (!bg) return;
    const holder = document.createElement('div');
    holder.className = 'scene';
    holder.innerHTML = build();
    bg.append(holder);
    // Eigen foto aanwezig? Dan die tonen en de tekening verbergen.
    const img = new Image();
    img.onload = () => {
      bg.style.background = 'url(media/achtergrond.jpg) center / cover no-repeat';
      bg.classList.add('has-photo');
    };
    img.src = 'media/achtergrond.jpg';
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
