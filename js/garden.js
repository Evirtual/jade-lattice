// Jade Lattice: the gardens. Each look has its own (Jade: a pond with bamboo, Ink: washed mountains with a plum tree, Paper: cut and layered paper),
// and each level its own hour (day, sunset, full moon, thin moon with fireflies).
// Garden.view(look, level, box) returns the HTML of one view, drawn for the place it is shown in: one still picture, and a few small parts that move.
// What moves changes 10 to 30 times a second, everything at the same moments, and only by transform and opacity: any more often costs a phone's
// battery and can't be seen in movement this slow. app.js (stir) starts it, pauses it while nobody sees it, and leaves it out with reduced motion.
const Garden = (() => {
  const f1 = n => +n.toFixed(1);
  const seeded = n => () => (n = (n * 16807) % 2147483647) / 2147483647;
  const mixed = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');

  // ---------- colours: sky top and bottom, far, middle and near ground, water top and bottom, the light, plants, windows ----------
  const C = {
    jade: {
      easy:   { s: ['#8fd6e8', '#d9f2dc'], h: ['#7fb99b', '#4f9d78', '#2f7a5a'], w: ['#6fb8a4', '#2f7a63'], sun: '#fff6cf', p: ['#3f9464', '#54ad77'], pad: '#3d8f66', win: '#f3e6c4', roof: '#b25634', glint: '#ffffff' },
      medium: { s: ['#e0795a', '#f7c777'], h: ['#a98a63', '#53705a', '#2f5443'], w: ['#c48b62', '#5c5a45'], sun: '#ffe2a0', p: ['#2f7d55', '#4a9a68'], pad: '#38795a', win: '#ffe1a0', roof: '#13203e', lines: 'light', glint: '#ffe9c4' },
      hard:   { s: ['#10243f', '#2b5a6e'], h: ['#25505a', '#1c4538', '#123128'], w: ['#24505f', '#0f2f33'], sun: '#f6f1d8', p: ['#1f6b4c', '#2a8059'], pad: '#1d5b43', win: '#ffd98a', roof: '#219ba1', ends: '#f0bf55', glint: '#eaf6ff' },
      expert: { s: ['#070b1c', '#1b2447'], h: ['#1c2c42', '#1a2b35', '#0e1c22'], w: ['#17233f', '#0a1322'], sun: '#f6f1d8', p: ['#1c5f46', '#257350'], pad: '#1a5040', win: '#ffd98a', roof: '#894d84', ends: '#f0bf55', glint: '#d9e4ff' },
    },
    ink: {
      easy:   { s: ['#a9a3cf', '#e9e3f2'], h: ['#b3abd2', '#7f75ab', '#4a4078'], w: ['#b7afd4', '#5d5289'], sun: '#ffffff', p: ['#2c2246', '#f7d3e4'], pad: '#4f4580', win: '#fff0d0', roof: '#372c5c', glint: '#ffffff' },
      medium: { s: ['#8a4a86', '#f3b7a6'], h: ['#b27a9c', '#744a83', '#40295c'], w: ['#c0869c', '#4d3164'], sun: '#ffe3c4', p: ['#271738', '#f9c3d2'], pad: '#4a3166', win: '#ffdf9c', roof: '#2f1c48', glint: '#ffe6da' },
      hard:   { s: ['#191541', '#5a55a0'], h: ['#5b559b', '#38316f', '#1e1846'], w: ['#4a4590', '#191440'], sun: '#f5f0ff', p: ['#120d2a', '#dcc3ee'], pad: '#2d2660', win: '#ffd98a', roof: '#17113a', glint: '#eee8ff' },
      expert: { s: ['#090616', '#2b2350'], h: ['#2f2758', '#1e1840', '#110c28'], w: ['#241c48', '#0c081c'], sun: '#efe9ff', p: ['#5b4d88', '#b9a2d6'], pad: '#221b48', win: '#ffd98a', roof: '#463a74', glint: '#cfc6f5' },
    },
    paper: {
      easy:   { s: ['#bfe0e6', '#f3f0dc'], h: ['#cfdcb8', '#a5c39a', '#6fa07c'], w: ['#b9dcdc', '#7fb9bd'], sun: '#ffd77a', p: ['#7a4e36', '#e2814f'], pad: '#6fa07c', win: '#fff3cf', roof: '#b5503c', glint: '#ffffff' },
      medium: { s: ['#f3a98a', '#fbe0b0'], h: ['#eec39a', '#cf9a7c', '#94705f'], w: ['#efc09c', '#c08a78'], sun: '#fff0c0', p: ['#6b3f30', '#d2553c'], pad: '#8c8a62', win: '#fff0b8', roof: '#93382f', glint: '#fff3da' },
      hard:   { s: ['#6f8bab', '#c3d2da'], h: ['#a3b7c4', '#7d99a6', '#557684'], w: ['#9ab4c4', '#5f8097'], sun: '#fffbe8', p: ['#5a4038', '#c0694f'], pad: '#5c8576', win: '#ffe39a', roof: '#80403c', glint: '#ffffff' },
      expert: { s: ['#4c5a80', '#a59fbe'], h: ['#8a88ac', '#69698f', '#4a4c70'], w: ['#8482a8', '#50547c'], sun: '#fff6d8', p: ['#4a3638', '#a85a54'], pad: '#4e6c70', win: '#ffdf8e', roof: '#6c383e', glint: '#f3efff' },
    },
  };
  const NIGHT = lv => lv === 'hard' || lv === 'expert';

  // ---------- parts ----------
  // a ridge from edge to edge; k is the height of each top, as a share of `up`
  const ridge = (W, H, y, up, k, sharp) => {
    const n = k.length, dx = W / (n - 1); let d = `M-9 ${f1(H)}V${f1(y - k[0] * up)}H0`;
    for (let i = 1; i < n; i++) { const x0 = (i - 1) * dx, x1 = i * dx, y0 = y - k[i - 1] * up, y1 = y - k[i] * up, m = sharp ? .32 : .5; d += `C${f1(x0 + dx * m)} ${f1(y0)} ${f1(x1 - dx * m)} ${f1(y1)} ${f1(x1)} ${f1(y1)}`; }
    return d + `H${f1(W + 9)}V${f1(H)}z`;
  };
  const moon = (x, y, r, c) => `<path d="M${f1(x + r * .3)} ${f1(y - r)}A${r} ${r} 0 1 0 ${f1(x + r)} ${f1(y + r * .42)}A${f1(r * .86)} ${f1(r * .86)} 0 1 1 ${f1(x + r * .3)} ${f1(y - r)}z" fill="${c}"/>`;
  const craters = (x, y, r, c) => `<g fill="${c}"><circle cx="${f1(x - r * .32)}" cy="${f1(y - r * .24)}" r="${f1(r * .2)}"/><circle cx="${f1(x + r * .32)}" cy="${f1(y + r * .28)}" r="${f1(r * .16)}"/><circle cx="${f1(x + r * .16)}" cy="${f1(y - r * .4)}" r="${f1(r * .1)}"/></g>`;
  // Tiles: a roof stands out by its lines, not only by its colour. One slope of the Jade roof is t wide at the top (half of it) and e at the eaves, from y0 down
  // to y1, and sags through m, ym; its rows of tiles follow that curve. Gives three paths: the dark left end, the light right end (the sun and the moon stand
  // to the right) and the rows
  const slope = (t, e, m, y0, y1, ym, n) => {
    const row = q => `${f1(t * q)} ${y0}Q${f1(m * q)} ${ym} ${f1(e * q)} ${f1(y1 - (Math.abs(q) > .8 ? .6 : 0))}`, part = (a, b) => `M${row(a)}L${f1(e * b)} ${y1}Q${f1(m * b)} ${ym} ${f1(t * b)} ${y0}z`, end = 2 * Math.round(n * .3) / n;
    return [part(-1, end - 1), part(1 - end, 1), Array.from({ length: n - 1 }, (_, i) => 'M' + row(-1 + 2 * (i + 1) / n)).join('')];
  };
  const LOW = slope(16, 37, 22, -46, -26.4, -32, 10), HIGH = slope(6, 22, 10, -60, -44.4, -50, 6);
  // the Jade pavilion, drawn around its own middle: 0,0 is the ground under it, 68 high and 80 wide. The house is the same in every level, the roof is not:
  // each has a colour that stands out from the hills and the sky behind it. At sunset only a very dark one does, so its tiles have light lines.
  // Both roofs share their paths: the fewer parts, the quicker a level opens
  const pavilion = c => {
    const line = (d, w, col) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
    return `<rect x="-26" y="-28" width="52" height="29" fill="#5a3522"/><path d="M-19-24h16v23h-16zM3-24h16v23H3z" fill="${c.win}"/><path d="M-11-24v23M-19-12h16M11-24v23M3-12h16" stroke="#5a3522" stroke-width="1.6"/><path d="M-26-27h52v7h-52z" fill="#000" opacity=".2"/><path d="M-26-27h52v4h-52z" fill="#000" opacity=".3"/>
    <path d="M-40-27Q-22-32-16-46H16Q22-32 40-27 34-23 26-26H-26Q-34-23-40-27zM-24-45Q-10-50-6-60H6Q10-50 24-45 18-42 12-44H-12Q-18-42-24-45z" fill="${c.roof}"/><path d="${LOW[0] + HIGH[0]}" fill="#000" opacity=".2"/><path d="${LOW[1] + HIGH[1]}" fill="#fff" opacity=".13"/>${line(LOW[2] + HIGH[2], 1.1, c.lines ? mixed(c.roof, '#ffffff', .26) : mixed(c.roof, '#000000', .42))}<path d="M-15-43.6h30v2.6h-30z" fill="#000" opacity=".28"/>
    ${line('M-40-27.4Q-34-23.4-26-26H26Q34-23.4 40-27.4M-24-45.4Q-18-42.4-12-44H12Q18-42.4 24-45.4M-7.5-60.4h15', 2.6, mixed(c.roof, '#000000', .45))}${line('M-39.4-28.2Q-34-25-26-27.5H26Q34-25 39.4-28.2M-23.4-46.2Q-18-43.8-12-45.4H12Q18-43.8 23.4-46.2M-7-61.2h14', 1.25, mixed(c.roof, '#ffffff', .38))}<circle cy="-64.6" r="3.2" fill="#f5c451"/>${c.ends ? line('M-39.6-28.4h.01M39.6-28.4h.01M-23.6-46.4h.01M23.6-46.4h.01', 3.6, c.ends) : ''}`;
  };
  // the Ink pagoda: five roofs, each smaller than the one below; 84 high. What all five have in the same colour is one path
  const pagoda = c => {
    const hi = mixed(c.roof, c.s[1], .47); let wall = '', win = '', roof = '', shade = '', rows = '', edge = '';
    for (let i = 0; i < 5; i++) {
      const y = -i * 14.5, w = 19 - i * 2.7, n = i < 2 ? 6 : 4, p = (x, v) => `${f1(x)} ${f1(y - v)}`;
      for (let j = 1; j < n; j++) { const q = -1 + 2 * j / n; rows += `M${p(w * .5 * q, 13.6)}Q${p(w * .7 * q, 10)} ${p(w * q, 8.4)}`; }
      wall += `M${-w * .62} ${y}v-9h${w * 1.24}v9z`; win += `M-2.6 ${y}v-6.4h5.2V${y}z`; shade += `M${p(-w * .62, 8.4)}h${f1(w * 1.24)}v2.6h${f1(-w * 1.24)}z`;
      roof += `M${-w - 4} ${y - 7}Q${-w * .8} ${y - 9.4} ${-w * .5} ${y - 14.5}H${w * .5}Q${w * .8} ${y - 9.4} ${w + 4} ${y - 7} ${w} ${y - 7.6} ${w * .8} ${y - 8}H${-w * .8}Q${-w} ${y - 7.6} ${-w - 4} ${y - 7}z`;
      edge += `M${p(-w - 3.6, 7.3)}Q${p(-w, 8)} ${p(-w * .8, 8.3)}H${f1(w * .8)}Q${p(w, 8)} ${p(w + 3.6, 7.3)}`;
    }
    return `<path d="${wall}" fill="${mixed(c.roof, c.h[1], .25)}"/><path d="${win}" fill="${c.win}"/><path d="${shade}" fill="#000" opacity=".3"/><path d="${roof}" fill="${c.roof}"/><path d="${rows}" fill="none" stroke="${hi}" stroke-width=".9" opacity=".75"/><path d="${edge}" fill="none" stroke="${hi}" stroke-width="1.1" stroke-linecap="round"/><path d="M0-71v-13" stroke="${c.roof}" stroke-width="1.8"/><path d="M-2.6-74h5.2M-1.8-78h3.6" stroke="${c.roof}" stroke-width="1.3"/>`;
  };
  // the Paper tea house: folded paper with its shade on the left, away from the sun
  const teahouse = c => `<path d="M-27 0v-25h54V0z" fill="#fff8e6"/><path d="M-6.5 0v-25H-27V0z" fill="#e6d6b8"/><path d="M-20-19h12v19h-12zM-4-19H6v12H-4zM13-19h9v19h-9z" fill="${c.win}" stroke="#8a5a40" stroke-width="1.3"/><path d="M-14-19V0M1-19v12M-4-13H6" stroke="#8a5a40" stroke-width="1"/><path d="M-27-24h54v5h-54z" fill="#000" opacity=".2"/>
    <path d="M-39-23L-21-46H21L39-23z" fill="${c.roof}"/><path d="M-6.5-23L-13-46H-21L-39-23z" fill="${mixed(c.roof, '#000000', .2)}"/><path d="M-23-46h46v4h-46z" fill="${mixed(c.roof, '#ffffff', .25)}"/><path d="${[-3, -2, -1, 0, 1, 2, 3].map(i => `M${f1(i * 5.25)}-42L${f1(i * 9.75)}-23`).join('')}" fill="none" stroke="${mixed(c.roof, '#000000', .48)}" stroke-width="1.1"/><path d="M-39.5-22.6h79" stroke="${mixed(c.roof, '#000000', .34)}" stroke-width="2.2"/><path d="M-39-24h78" stroke="${mixed(c.roof, '#ffffff', .38)}" stroke-width="1.2"/>`;
  const lily = (c, flower) => `<ellipse cx="20" cy="17" rx="19" ry="5.5" fill="${c.pad}"/><path d="M20 17l14-4" stroke="${mixed(c.pad, '#000000', .25)}" stroke-width="1"/>` + (flower ? '<path d="M20 15.5q-11-3-10-13 8 3 10 13-3-12 0-14 3 2 0 14 2-10 10-13 1 10-10 13z" fill="#f3a9c0"/><path d="M20 15.5q-6-4-5-10 4 3 5 10 1-7 5-10 1 6-5 10z" fill="#ffd3df"/>' : '');
  const LEAF = { jade: c => `<path d="M1 5Q7-1 15 5 7 9 1 5z" fill="${c.p[1]}"/>`, ink: c => `<path d="M3 5Q3 1 8 1q5 1 5 5-4 4-8 3-2-1-2-4z" fill="${c.p[1]}"/>`,
    paper: c => `<path d="M8 9.5L7.5 7 3 8l1.5-2L1 4l3-.5L4 1l3 2 1-3 1 3 3-2v2.5l3 .5-3.5 2L13 8 8.5 7z" fill="${c.p[1]}"/>` };

  // ---------- one view ----------
  // b: w, h; hz the waterline; u the size of things; px where the house stands (null: no room); sx, sy the sun or moon; plant: x of the bamboo or the tree,
  // from: where the plant's top is; pads: [x, y, flower]; flies: [x0, x1, y0, y1] where fireflies live; land: where a falling leaf meets the water
  let uid = 0;
  function view(look, level, b) {
    const c = C[look][level], night = NIGHT(level), id = 'g' + (++uid), { w: W, h: H, hz, u, sx } = b, r = seeded(77 + W), far = [], mv = [];
    const R = (level === 'medium' ? 24 : 18) * u, sy = level === 'medium' ? Math.min(b.sy + 16 * u, hz - 30 * u) : b.sy;
    const put = (cls, x, y, w, h, vb, s, k, more = '') => (/g-(tw|cloud)/.test(cls) ? far : mv).push(`<svg class="mv ${cls}" style="left:${f1(x)}px;top:${f1(y)}px;width:${f1(w)}px;height:${f1(h)}px;${/^d/.test(more) ? '' : more}" data-d="${Math.round(k * 40) / 5}" ${/^d/.test(more) ? more : ''} viewBox="${vb}">${s}</svg>`);
    let s = `<defs><linearGradient id="${id}s" x2="0" y2="1"><stop stop-color="${c.s[0]}"/><stop offset="1" stop-color="${c.s[1]}"/></linearGradient><linearGradient id="${id}w" x2="0" y2="1"><stop stop-color="${c.w[0]}"/><stop offset="1" stop-color="${c.w[1]}"/></linearGradient><radialGradient id="${id}g"><stop stop-color="${look === 'ink' && !night ? '#ffffff' : c.sun}" stop-opacity=".6"/><stop offset="1" stop-color="${c.sun}" stop-opacity="0"/></radialGradient>`;
    if (look === 'ink') for (let i = 0; i < 3; i++) s += `<linearGradient id="${id}h${i}" x2="0" y2="1"><stop stop-color="${c.h[i]}"/><stop offset="${i === 2 ? .8 : .62}" stop-color="${c.h[i]}" stop-opacity="${i === 2 ? .9 : .55}"/><stop offset="1" stop-color="${mixed(c.h[i], c.s[1], .5)}" stop-opacity="${i === 2 ? .8 : .1}"/></linearGradient>`;
    s += `</defs><rect width="${W}" height="${f1(hz + 2)}" fill="url(#${id}s)"/>`;
    const skyTo = hz - (look === 'ink' ? Math.min(u, b.room * .74 / 92) * 88 : 40 * u);
    // stars, more of them under the thin moon
    if (night) {
      const n = Math.min(70, Math.round(W * hz / 2600)) + (level === 'expert' ? 14 : 4);
      s += `<g fill="${look === 'paper' ? '#fff6d8' : '#ffffff'}">`;
      for (let i = 0; i < n; i++) { const x = r() * W, y = r() * skyTo, q = look === 'paper' ? 1 + r() * 1.3 : .5 + r() * .9; if (Math.hypot(x - sx, y - sy) < R + 10 * u) continue; s += look === 'paper' ? `<path d="M${f1(x)} ${f1(y - q * 1.7)}l${f1(q * .5)} ${f1(q * 1.2)} ${f1(q * 1.2)} ${f1(q * .5)}-${f1(q * 1.2)} ${f1(q * .5)}-${f1(q * .5)} ${f1(q * 1.2)}-${f1(q * .5)}-${f1(q * 1.2)}-${f1(q * 1.2)}-${f1(q * .5)} ${f1(q * 1.2)}-${f1(q * .5)}z"/>` : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(q)}" opacity="${f1(.35 + r() * .6)}"/>`; }
      s += '</g>';
      for (let i = 0; i < 4; i++) { const x = r() * W * .92, y = (b.top < skyTo - 20 * u ? b.top : 6) + r() * (skyTo - 10 * u - (b.top < skyTo - 20 * u ? b.top : 6)); if (Math.hypot(x - sx, y - sy) > R + 14 * u) put('g-tw', x, y, 7 * u, 7 * u, '0 0 14 14', `<path d="M7 0l1.3 5.7L14 7 8.3 8.3 7 14 5.7 8.3 0 7l5.7-1.3z" fill="#fff"/>`, r() * 2); }
    }
    // the sun or the moon: low at sunset, half behind the hills
    if (look === 'paper') s += `<circle cx="${f1(sx + 1.5)}" cy="${f1(sy + 2.5)}" r="${f1(R + 7 * u)}" fill="#000" opacity=".12"/><circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(R + 7 * u)}" fill="${mixed(c.sun, c.s[1], .55)}"/>`;
    else s += `<circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(R * 2.6)}" fill="url(#${id}g)"${level === 'expert' ? ' opacity=".5"' : ''}/>`;
    s += level === 'expert' ? (look === 'paper' ? moon(sx + 1, sy + 2, R, '#0003') : '') + moon(sx, sy, R, c.sun) : `<circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(R)}" fill="${c.sun}"/>` + (level === 'hard' ? craters(sx, sy, R, mixed(c.sun, '#8a8370', .28)) : '');
    // clouds by day and at sunset; they stay in the sky, above the hills
    if (!night && look !== 'ink') for (const [i, [x, y, k]] of [[.12, .22, 1], [.68, .1, .72]].entries()) {
      const cy = b.top + (hz - 62 * u - b.top) * y + (look === 'paper' ? 4 : 0), cw = 64 * u * k;
      if (cy < b.top - 4 || cy > hz - 58 * u) continue;
      put('g-cloud', W * x, cy, cw, cw * .4, '0 0 64 26', level === 'medium' && look === 'jade' ? '<path d="M8 8h40a3 3 0 010 6H8a3 3 0 010-6zM20 17h36a2.5 2.5 0 010 5H20a2.5 2.5 0 010-5z" fill="#ffd3ae" opacity=".8"/>'
        : (look === 'paper' ? '<path d="M7 24q-6-1-5-7 2-6 10-5 3-10 14-9 8 1 11 8 9-5 14 3 9-1 9 6 0 4-5 4z" transform="translate(1 2)" fill="#000" opacity=".13"/>' : '') + `<path d="M7 22q-6-1-5-7 2-6 10-5 3-10 14-9 8 1 11 8 9-5 14 3 9-1 9 6 0 4-5 4z" fill="${look === 'paper' ? (level === 'medium' ? '#fff0dc' : '#fffdf5') : '#fff'}" opacity="${look === 'paper' ? 1 : .85}"/>`, i * 2 + r());
    }
    // the hills
    const n = Math.max(4, Math.round(W / (95 * u)) + 1), tops = (lo, hi, q) => Array.from({ length: n * q - q + 1 }, (_, i) => (i % 2 ? hi : lo) + (r() - .5) * .3 * hi);
    const bot = hz + 1;
    if (look === 'jade') s += `<path d="${ridge(W, bot, hz, 46 * u, tops(.45, 1, 1))}" fill="${c.h[0]}" opacity=".9"/><path d="${ridge(W, bot, hz, 34 * u, tops(.4, .95, 1))}" fill="${c.h[1]}"/><path d="${ridge(W, bot, hz, 13 * u, tops(.6, 1, 1))}" fill="${c.h[2]}"/>`;
    if (look === 'ink') { // tall washed peaks, each paler with distance and lost in mist at its foot
      const m = Math.min(u, b.room * .74 / 92), pk = (up, q, i) => `<path d="${ridge(W, bot, hz, up * m, tops(.28, 1, q), true)}" fill="url(#${id}h${i})"/>`;
      s += pk(92, 2, 0) + pk(62, 2, 1) + pk(17, 1, 2);
    }
    if (look === 'paper') for (const [i, [up, lo]] of [[50, .5], [32, .45], [14, .6]].entries()) { // sheets of paper, each with an edge that catches the light and a shadow on the one behind
      const d = ridge(W, bot, hz, up * u, tops(lo, 1, 1));
      s += `<path d="${d}" fill="#000" opacity=".13" transform="translate(1.5 -2.5)"/><path d="${d}" fill="${c.h[i]}"/><path d="${d}" fill="none" stroke="#fff" stroke-opacity=".45"/>`;
    }
    // the water
    s += `<rect y="${f1(hz)}" width="${W}" height="${f1(H - hz)}" fill="url(#${id}w)"/>`;
    if (look === 'ink') { s += `<g fill="${c.glint}">`; for (let i = 0; i < Math.min(26, (H - hz) / 18); i++) { const q = r(), y = hz + 8 + i * 18 + r() * 8; s += `<path d="M${f1(q * W * .8)} ${f1(y)}q${f1(W * .12)}-2.5 ${f1(W * .26)} 0-${f1(W * .13)} 2-${f1(W * .26)} 0z" opacity="${night ? .08 : .2}"/>`; } s += '</g>'; }
    // light on the water, under the sun or moon
    for (let i = 0; i < b.glints; i++) { if (b.hide && hz + (7 + i * 10) * u > b.hide[0]) break; const l = 40 * (1 - i / (b.glints + 3)) * (i % 2 ? .72 : 1); put('g-gl', sx - (l / 2 + (i % 3 - 1) * 3) * u, hz + (7 + i * 10) * u, l * u, 2.8 * u, '0 0 40 3" preserveAspectRatio="none', `<path d="M0 1.5Q10 .1 20 .1T40 1.5Q30 2.9 20 2.9T0 1.5z" fill="${c.glint}" opacity="${f1(.95 - i * .5 / b.glints)}"/>`, r() * 2); }
    // sheets of paper water slide a little against each other
    if (look === 'paper') for (let i = 0; i < b.waves; i++) {
      const y = hz + (16 + i * 30) * u, L = W + 60; if (y > H - 20) break;
      const col = mixed(c.w[0], c.w[1], .12 + .88 * Math.sqrt((i + 1) / b.waves)); let d = 'M0 12'; for (let x = 0; x < L; x += 30) d += 'q15-13 30 0'; d += `V64H0z`;
      const under = i % 2 || b.hide && y > b.hide[0] && y + 30 * u < b.hide[1];   // every other sheet lies still; so does what the board covers
      put('g-wv' + (under ? ' set' : ''), -30, y, L, 64, `0 0 ${L} 64`, `<path d="${d}" fill="#000" opacity=".1" transform="translate(0 -2)"/><path d="${d}" fill="${col}"/><path d="${d.slice(0, d.indexOf('V'))}" fill="none" stroke="#fff" stroke-opacity=".3"/>`, i * .37);
      if (i === b.waves - 1 || y + 30 * u > H - 20) mv.push(`<div class="fill" style="top:${f1(y + 60)}px;background:${col}"></div>`);
    }
    // the house on its island
    let house = null;                                     // left, right, top, bottom
    const front = [], svg = z => `<svg class="still" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${z}</svg>`;
    if (b.px != null) {
      const k = Math.min(b.hs, b.room / { jade: 72, ink: 100, paper: 52 }[look]), isl = look === 'ink' ? `<path d="M-46 3Q-40-6-24-7-10-12 6-8 26-10 34-4 46-2 50 3 20 9 0 8-30 9-46 3z" fill="${c.h[2]}"/>` : look === 'paper' ? `<ellipse cx="1" cy="3" rx="52" ry="7" fill="#000" opacity=".14"/><ellipse rx="52" ry="6.5" cy="1" fill="${c.h[2]}"/>` : `<ellipse rx="54" ry="7" cy="1" fill="${mixed(c.h[2], '#000000', .12)}"/>`;
      house = [b.px - 54 * k, b.px + 54 * k, b.py - { jade: 72, ink: 100, paper: 52 }[look] * k, b.py + 9 * k];
      const art = look === 'ink' ? `<g transform="translate(0 -7)">${pagoda(c)}</g>` : look === 'paper' ? teahouse(c) : pavilion(c);
      front.push(`<g transform="translate(${f1(b.px)} ${f1(b.py)}) scale(${f1(k * 10) / 10})">${isl}${art}</g>`);
    }
    // Paper: a maple stands on the shore
    const tree = b.tree;
    if (look === 'paper' && tree) {
      const [x, y, k] = tree, bl = (cx, cy, q, t) => `<g transform="translate(${cx} ${cy})"><path d="M-${q} 2q-5-9 4-13 0-10 11-9 7-7 15 0 11-1 11 9 8 5 2 13-6 7-14 3-8 6-15 0-9 5-14-3z" transform="translate(1 2.5)" fill="#000" opacity=".16"/><path d="M-${q} 2q-5-9 4-13 0-10 11-9 7-7 15 0 11-1 11 9 8 5 2 13-6 7-14 3-8 6-15 0-9 5-14-3z" fill="${mixed(c.p[1], t < 0 ? '#000000' : '#ffffff', Math.abs(t))}"/></g>`;
      front.push(`<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(k)})"><ellipse rx="30" ry="5" cy="1" fill="${c.h[2]}"/><path d="M-5 0Q-2-18-3-34L-14-48l3-2L-1-40 8-54l3 2L3-36Q3-16 6 0z" fill="${c.p[0]}"/></g>`);
      put('g-tree', x - 45 * k, y - 96 * k, 90 * k, 70 * k, '-45 -96 90 70', bl(-15, -52, 15, -.12) + bl(14, -56, 15, -.04) + bl(0, -72, 16, .12), .3);
    }
    // Jade: bamboo on the near bank, rooted below what is seen
    if (look === 'jade') for (const [i, [x, t, k]] of b.bamboo.entries()) {
      const L = H + 12 - t, w = 78 * u, m = 42 * u; let q = `<path d="M${f1(m)} ${f1(L)}Q${f1(m + 3)} ${f1(L * .5)} ${f1(m - 4)} 4" stroke="${c.p[0]}" stroke-width="${f1(k * u)}" fill="none" stroke-linecap="round"/>`;
      const at = y => { const v = (y - 4) / (L - 4); return m - 4 + 7 * v * (1 - v) * 2 + 4 * v * v; };
      for (let y = 16 * u, j = 0; y < L - 6; y += 31 * u, j++) { const g = at(y); q += `<path d="M${f1(g - k * u * .7)} ${f1(y)}h${f1(k * u * 1.4)}" stroke="${mixed(c.p[0], '#000000', .55)}" stroke-width="1.3"/>`;
        const leaf = d => `<path d="${d}" fill="${mixed(c.p[1], '#000000', (j * 3 + i) % 4 * .06)}"/>`;
        q += `<g transform="translate(${f1(g)} ${f1(y)}) scale(${f1(u)})">` + leaf('M0 0q-22-2-34 13 20 1 34-13z') + leaf(j % 2 ? 'M0 0q-12 12-12 29 13-11 12-29z' : 'M0 0q10 12 9 27-11-11-9-27z') + leaf('M0 0q18-3 30 9-17 3-30-9z') + '</g>'; }
      put('g-bam', x - m, t, w, L, `0 0 ${f1(w)} ${f1(L)}`, q, i * .39 + .1, `transform-origin:${f1(m)}px 100%;`);
    }
    // Ink: a plum branch reaches in from a tree beyond the edge
    if (look === 'ink') for (const [i, [x, y, k, flip]] of b.branch.entries()) {
      const fl = (a, d, q = 1) => { let z = ''; for (let j = 0; j < 5; j++) z += `<circle cx="${f1(a + Math.cos(j * 1.257 - 1.57) * 3.1 * q)}" cy="${f1(d + Math.sin(j * 1.257 - 1.57) * 3.1 * q)}" r="${f1(2.7 * q)}"/>`; return `<g fill="${c.p[1]}">${z}</g><circle cx="${a}" cy="${d}" r="${1.5 * q}" fill="${level === 'expert' ? '#8a6a3a' : '#e0a84e'}"/>`; };
      const br = `<path d="M122 12Q96 20 80 34 62 44 44 42 26 44 8 58" stroke="${c.p[0]}" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M96 23Q84 12 66 12 54 8 44 12M70 40Q60 56 46 66M44 42Q32 34 20 34M80 34Q84 50 78 64" stroke="${c.p[0]}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
        + [[8, 58, 1], [44, 12, 1.1], [62, 11, .8], [46, 66, 1], [20, 34, 1], [34, 43, 1.15], [58, 43, .8], [78, 64, .9], [82, 20, 1], [66, 44, 1.1], [92, 27, .8], [55, 55, .7]].map(a => fl(...a)).join('') + `<g fill="${c.p[1]}"><circle cx="27" cy="47" r="1.8"/><circle cx="52" cy="9" r="1.6"/><circle cx="80" cy="50" r="1.8"/></g>`;
      put('g-br', x - 122 * k, y, 124 * k, 74 * k, '0 0 124 74', br, i * .4 + .1, `transform-origin:100% 16%;`);
    }
    // on the water: lily leaves; in Ink stones with reeds
    for (const [i, [x, y, fw]] of b.pads.entries()) {
      if (look === 'ink' && !fw) s += `<g transform="translate(${f1(x)} ${f1(y)}) scale(${f1(u)})"><path d="M-17 5Q-16-5-6-6 2-11 9-5 17-3 18 5 0 9-17 5z" fill="${c.h[2]}"/><path d="M-10-4Q-4-9 2-7" stroke="${c.glint}" stroke-opacity=".3" stroke-width="1.2" fill="none"/></g>`;
      else if (!fw) s += `<g transform="translate(${f1(x - 20 * u)} ${f1(y - 16 * u)}) scale(${f1(u)})">${look === 'paper' ? '<ellipse cx="21" cy="19" rx="19" ry="5.5" fill="#000" opacity=".14"/>' : ''}${lily(c, 0)}</g>`;   // only the flowers rock
      else put('g-bob', x - 20 * u, y - 16 * u, 40 * u, 24 * u, '0 0 40 24', (look === 'paper' ? '<ellipse cx="21" cy="19" rx="19" ry="5.5" fill="#000" opacity=".14"/>' : '') + lily(c, fw), r() * 2);
    }
    // Ink: bands of mist drift along the foot of the mountains
    if (look === 'ink') for (let i = 0; i < 2; i++) put('g-mist', W * (i ? .4 : -.1), hz - (22 - i * 12) * u, W * .7, 16 * u, '0 0 100 10', `<defs><radialGradient id="${id}m${i}"><stop stop-color="${mixed(c.s[1], '#ffffff', night ? .1 : .5)}" stop-opacity="${night ? .35 : .75}"/><stop offset="1" stop-color="${c.s[1]}" stop-opacity="0"/></radialGradient></defs><ellipse cx="50" cy="5" rx="50" ry="5" fill="url(#${id}m${i})"/>`, i * 2.2 + .5);
    // leaves or petals come down from the plant and are gone where they meet the water; more of them after a win
    if (level !== 'expert') for (let i = 0; i < b.fall + 5; i++) {
      const drop = b.land - b.from[1], x = b.from[0] + (r() - .5) * b.from[2];
      put('g-fall' + (b.quick ? ' quick' : '') + (i >= b.fall ? ' more' : ''), x, b.from[1], 15 * u * .8, 10 * u * .8, '0 0 16 10', LEAF[look](c), (i + r() * .6) / (b.fall + 5) * (b.quick ? .9 : 2), `data-x="${f1(-(.1 + r() * .32) * Math.min(W, 420))}" data-y="${f1(drop + r() * 16)}"`);
    }
    // fireflies, each on its own small round (19 px to a side, 12 up and down), never in front of the house: there one looks like a stain
    if (level === 'expert') for (let i = 0; i < b.nf + 8; i++) {
      const g = b.flies[i % b.flies.length], q = look === 'paper' ? 20 : 14, ex = 19 + q * u / 2, ey = 12 + q * u / 2;
      let x, y, n = 0; do { x = g[0] + r() * (g[1] - g[0]); y = g[2] + r() * (g[3] - g[2]); } while (house && x > house[0] - ex && x < house[1] + ex && y > house[2] - ey && y < house[3] + ey && ++n < 40);
      if (n === 40) continue;
      put('g-fly f' + i % 3 + (i >= b.nf ? ' more' : ''), x - q * u / 2, y - q * u / 2, q * u, q * u, '0 0 14 14', `<circle cx="7" cy="7" r="6.5" fill="url(#${id}f)"/><circle cx="7" cy="7" r="1.7" fill="#fff6c0"/>`, r() * 1.6);
    }
    s += `<defs><radialGradient id="${id}f"><stop stop-color="#ffe27a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd24a" stop-opacity="0"/></radialGradient></defs>`;
    // the house stands in front of the hills, but things that move on the water pass before it
    return svg(s) + far.join('') + (front.length ? svg(front.join('')) : '') + `${mv.join('')}<div class="glow" style="left:${f1(sx - 150 * u)}px;top:${f1(sy - 150 * u)}px;width:${f1(300 * u)}px;height:${f1(300 * u)}px;--g:${c.sun}"></div>`;
  }

  // ---------- where things stand ----------
  // behind the game: g has the edges of the bar, the board and the keys, so the house shows between the bar and the board and the lilies under it,
  // or, on a wide screen, beside them
  const behind = (w, h, g, look) => {
    const ink = look === 'ink', paper = look === 'paper';
    const above = g.boardTop - g.barBottom, below = g.keysTop - g.boardBottom, side = Math.min(g.left, w - g.right);
    if (!g.side) {                                       // upright: the keys under the board
      const u = Math.min(1.5, Math.max(.8, w / 380)), hz = above > 40 ? g.boardTop - 12 : Math.max(g.boardTop + 40, h * .3), hs = 1.25 * u;
      const y1 = below > 44 ? g.boardBottom + below * .32 : h - 150, y2 = below > 44 ? g.boardBottom + below * .66 : h - 110;
      return { w, h, u, hz, room: above > 44 ? above - 10 : 60, top: g.barBottom, px: above > 44 ? w * .26 : null, py: g.boardTop - 7, hs, sx: w * (ink ? .5 : paper ? .6 : .64), sy: above > 44 ? g.barBottom + Math.max(24 * u, above * .3) : g.barBottom - 28, glints: 5, waves: Math.min(14, Math.ceil((h - hz) / (30 * u))), tree: above > 44 ? [w * .87, g.boardTop - 5, Math.min(1.2 * u, (above - 8) / 104)] : null,
        hide: [g.boardTop, g.boardBottom], bamboo: [[w - 34 * u, Math.max(40, g.barBottom - 26), 5], [w - 12 * u, Math.max(20, g.barBottom - 60), 4.4]], branch: [[w + 2, g.barBottom - 2, Math.min(1.1 * u, Math.max(.7, above / 92))]],
        pads: [[w * .13, y1, 1], [w * .27, y2, 0], [w * .4, y1 - 4, 0], [w * .55, y1 + 6, 1], [w * .7, y2 + 3, 0]], from: [w * .84, g.barBottom + 8, w * .22], land: y1, fall: 3, flies: above > 44 ? [[w * .05, w * .75, g.boardTop - above * .4, g.boardTop - 6], [w * .05, w * .9, g.boardBottom + 8, g.keysTop - 6]] : [[0, w, g.barBottom, h]], nf: 8 };
    }
    // on its side: room only left and right. Too little of it for a house: the pond, the hills and the plants alone
    const u = Math.min(2.2, Math.max(.75, side / 130)), hz = h * .56, hs = Math.min(u * 1.25, (side - 12) / 104), wide = side >= 84;
    return { w, h, u, hz, room: h * .5, top: 8, px: wide ? g.left / 2 : null, py: hz + 8 * hs, hs, sx: g.right + (w - g.right) * .42, sy: h * .2, glints: 5, waves: 14, tree: wide ? [g.right + (w - g.right) * .52, hz + 7 * hs, Math.min(u * 1.2, side / 96)] : null, hide: null,
      bamboo: [[w - 46 * u, h * .3, 5], [w - 22 * u, h * .1, 5], [w - 4 * u, h * .22, 4.4]], branch: [[w + 2, h * .3, Math.min(1.7 * u, side / 100)]],
      pads: [[g.left * .3, h * .74, 1], [g.left * .62, h * .84, 0], [g.left * .4, h * .93, 1], [g.right + (w - g.right) * .3, h * .8, 1], [g.right + (w - g.right) * .55, h * .9, 0]], from: [g.right + (w - g.right) * .7, h * .32, (w - g.right) * .4], land: h * .8, fall: 3, flies: [[8, g.left - 14, h * .5, h * .92], [g.right + 14, w - 8, h * .5, h * .92]], nf: 8 };
  };

  // ---------- the movements ----------
  // One kind of movement: how long it takes, in how many equal steps, and what it looks like at the moment t (0 to 1), given at n points.
  // The step count belongs to the whole movement, not to the stretch between two points: so the browser has nothing to work out in the frames
  // in between, and all parts step at the same few moments. That is why these are not CSS animations. 30 steps a second for what falls,
  // 15 for what sways, 10 for what hardly moves.
  const kind = (sel, sec, steps, css, n = 12) => [sel, { duration: sec * 1000, easing: `steps(${sec * steps})`, iterations: Infinity }, d => Array.from({ length: n + 1 }, (_, i) => css(i / n, d))];
  const wave = (t, k = 1, p = 0) => Math.sin((t * k + p) * 2 * Math.PI), n2 = x => +x.toFixed(2);
  const turn = f => t => ({ transform: `rotate(${n2(f(t))}deg)` }), slide = px => t => ({ transform: `translateX(${n2(wave(t) * px)}px)` });
  const fall = (t, d) => ({ opacity: t < .06 ? n2(t / .06) : t > .93 ? n2(Math.max(0, (1 - t) / .07)) : 1, transform: `translate(${n2(d.x * t + wave(t, 3) * 12)}px,${n2(d.y * Math.min(1, t * 1.06))}px) rotate(${n2(wave(t, 3, .2) * 55)}deg)` });
  const MOVES = [
    kind('.g-bam', 8.8, 15, turn(t => wave(t) * .55 + wave(t, 2, .2) * .2)), kind('.g-br', 9.6, 15, turn(t => wave(t) * .9 + wave(t, 2, .3) * .3)), kind('.g-tree', 9.2, 15, turn(t => wave(t) * .8)),
    kind('.g-gl', 5.6, 10, t => ({ opacity: n2(.6 + wave(t) * .3), transform: `scaleX(${n2(.9 + wave(t, 1, .1) * .1)})` })),
    kind('.g-bob', 6, 10, t => ({ transform: `translateY(${n2(wave(t) * .9)}px) rotate(${n2(wave(t, 1, .2) * .7)}deg)` })),
    kind('.g-tw', 6.8, 10, t => ({ opacity: n2(Math.max(.05, .45 + wave(t) * .4)) })),
    kind('.g-cloud', 48, 10, slide(16), 24), kind('.g-mist', 40, 10, slide(22), 24), kind('.g-wv', 10, 10, slide(7)),
    kind('.g-fall.quick', 8.8, 30, fall, 24), kind('.g-fall', 18.4, 30, fall, 24),
    ...[0, 1, 2].map(i => kind('.g-fly.f' + i, 12.8 + i * 1.6, 15, t => ({ opacity: n2(Math.max(0, .55 + wave(t, 2 + i, i * .3) * .55)), transform: `translate(${n2(wave(t, 1, i * .2) * 14 + wave(t, 2) * 5)}px,${n2(wave(t, 1, .25 + i * .2) * 9 + wave(t, 3) * 3)}px)` }), 24)),
  ];
  // sets the parts of a view moving (more: the extra ones that come after a win) and returns their animations
  const move = (el, more = false) => [...el.querySelectorAll(more ? '.mv.more' : '.mv:not(.more,.set)')].map(m => {
    const [, how, frames] = MOVES.find(k => m.matches(k[0])), d = { x: +m.dataset.x, y: +m.dataset.y };
    return m.animate(frames(d), { ...how, delay: -m.dataset.d * 1000 });
  });
  const top = (look, level) => C[look][level].s[0];
  return { view, behind, move, top, mixed };
})();
if (typeof module !== 'undefined') module.exports = Garden;
