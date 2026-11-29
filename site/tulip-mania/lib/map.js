/* map.js: the map kit, a paper map and a night globe on one view, for an upright short (900 x 1600) and a landscape
   documentary (1600 x 900) alike: the stage is the engine's SW x SH. Pure functions of the beat clock, like the kits.
   Loaded after engine.js and ../img/geo-lite.js (geo.py), before the chapter; the globe (lib/globe.js, three.js in
   lib/vendor/ and img/night.webp, also from geo.py --globe) loads with loadGlobe(). Works beside shorts.js or film.js;
   it uses only the engine's helpers and its own colours.

   A view is { lon, lat, H, dx, dy, roll }: the point at the stage centre, the Earth's radius as 450 / H stage px (1.15
   the whole world, .42 China, .1 a country like Italy, .02 a province, .003 a city), the frame shifted by dx, dy px,
   turned clockwise by roll degrees. The globe and the paper map take the same view(t), so a shot hands over from one to
   the other without a jump: put both in the shot, fade the map's group in over a few tenths, and give each an `on`.

   paperMap(p, D, view, opts) -> M     the paper map in this panel; opts, all optional:
     lit(iso, t) -> 0..1                a country lit (iso as in geo-lite.js: ISO 3166 alpha-3, 'CHN', 'ITA', 'ATA')
     litFill: MAP_COL.hot               the fill of lit and region: a colour, or (key, t) => colour to mix several or to
                                        turn them on the story's turn (t => mix(MAP_COL.hot, MAP_COL.dim, ramp01(t, 4, 5)))
     region(name, t, iso) -> 0..1       a region lit ('Hubei', 'Lombardia': geo.py --regions CHN,ITA:region)
                                        names as geo.py prints them ('North Holland', not 'Noord-Holland'). A lit,
                                        region or hatch that lights nothing at any time of the beat is a console
                                        error naming the keys the data has, as is a regions entry not in it
     regions: true | ['CHN']            draw the borders of every region in the data (true) or of these countries'
     hatch(key, t) -> 0..1              ink hatching over a country (iso) or a region (name): an order, a lockdown, what
                                        is not the colour of the film's subject
     areas: [[shape, at, style]]        an area of your own: shape an iso ('ITA'), 'ITA/Lombardia', or rings of
                                        [lon, lat] (mapCircle(ll, km) is one); at a time (shown over .35 s) or (t) -> 0..1;
                                        style { fill: 'hatch' | colour | (t) => colour | null, line: MAP_COL.ink | null, width: 3 }
     detail: 'Wuhan' | true             rivers, lakes and built-up areas of a place cut by geo.py --detail, faded in as
                                        the view closes in (H .22 to .06); the built-up areas under lit countries and
                                        regions, rivers and lakes over them, all under the marks
     urban: false                       leave out the built-up areas (today's: Schiphol in 1637), keep rivers and lakes
     dots: [[lon, lat, t0, r = 7, colour]]   dots popping in at t0, r px, in MAP_COL.hot or colour: a colour or
                                        (t) => colour (greyed later: t => mix(MAP_COL.hot, MAP_COL.dim, ramp01(t, 4, 4.5));
                                        ramp01 is the shorts kit's, span01 the documentary kit's)
     routes: [[a, b, t0, dur = .8, style]]   an arc drawn from [lon, lat] a to b; a dot lands at b when it arrives.
                                        style { colour: MAP_COL.hot or (t) => colour, width: 3.5, dash: [10, 8], via:
                                        [[lon, lat]...] (a sea route round a cape: one line through them), dot: false (no
                                        landing dot), t1 (faded out over .4 s from then: a trade that stops) };
                                        what is not the subject goes in ink: { colour: MAP_COL.ink, dash: [10, 8] }
     cities: [[name, t0, side, t1, label]]   an ink dot and a label (CITIES; side 'l' or 'r', default 'r'), faded out at
                                        t1 when given (a camera pulling out: towns that would pile up; null or left out:
                                        it stays); label is what the film shows when it is not the name in CITIES (a film
                                        in another language: ['Cairo', 2, 'r', null, 'القاهرة']); labels keep inside
                                        the safe box, hide when their city is off it, take the other side when theirs
                                        covers an earlier label, and hide while both would (said in the console)
     labelSize: 36 · safe: [x0, y0, x1, y1] (the shorts' 50,150,810,1290 upright; 60,60,SW-60,SH-230 landscape)
     on: [t0, t1]                       drawn only then, and hidden outside it (a seek past it shows no stale frame).
                                        Default: the shot's window when p is a shorts shot(), else the whole beat. A layer
                                        that is covered (the globe after the hand-over, a map under a later shot) must not
                                        be drawn: Firefox pays for every drawn canvas
     bg: MAP_COL.night | null           the ground around the disc (null: transparent) · px: 1 canvas px per stage px
   M = { g, view(t), xy(ll, t) -> [x, y] stage px or null behind the globe }: draw your own marks above M.g with M.xy.
   The map redraws only when something on it changes: a view that holds still with nothing popping costs nothing a
   frame, and its projected shapes are kept while the view holds. Labels, dots and routes may start at any time.
   Move a map through its view(t), never by scaling a group above it: Gecko re-rasters a canvas under a scaled parent.
   ?mapgrid on the page's address (with ?beat=N&t=S, or shot.py --query mapgrid) draws over every paper map its safe box,
   the view (lon, lat, H) and every place in CITIES as a dot and its name, whatever its t0: where the named places fall,
   for planning a view before the beat is built. A place grey is outside the safe box, where a label would hide.

   mapBand(p, str, x, y, t0, { size: 64, sub, anchor, ground: COL.board, fill: COL.chalk, t1 }) -> g   a word or two
                                        on a band of the film's ground (its palette's board and chalk), readable over
                                        the map: titles, a number, a name; `sub` a smaller line under it
   globeShot(p, D, view, dotsOn, arcsOn, { on })   the night globe here (one WebGL canvas for the whole film, moved into
                                        each beat); marks from Globe.clearMarks() / Globe.dot(lon, lat) / Globe.arc(a, b);
                                        dotsOn(i, t), arcsOn(i, t) -> 0..1; the view may add gain (city lights, 1.6) and
                                        dotScale. on as for paperMap
   loadGlobe() -> Promise               loads lib/globe.js and its texture: loadGlobe().then(startShorts) (or boot); when
                                        a file is missing it names it in the console and resolves, Globe drawing nothing (Globe.missing)
   mapXY(ll, v) -> [x, y] | null       a lon/lat to stage px for a view (globe and map alike), null on the far side
   mapKeys([[t, lon, lat, H, dx, dy]...], ease = io) -> view(t)   a camera through keys, eased between them, the first
                                        held from 0 and the last after; lon takes the short way round, H changes evenly
   mapRings(key) -> [[lon, lat]...][]   a country's ('ITA') or region's ('ITA/Lombardia') outline, for areas or SVG
   mapCircle([lon, lat], km) -> ring    a circle on the ground, for areas
   CITIES {name: [lon, lat]}            from geo-lite.js (capitals, big cities, geo.py --cities)
   MAP_COL                              land, sea, ink, line, night, hot (marks; book.css --red), mark, dim, urban, river:
                                        each from book.css --map-<name> when set (--map-land: #ece3cd) */
'use strict';
const { paperMap, mapBand, globeShot, loadGlobe, mapXY, mapKeys, mapRings, mapCircle, CITIES, MAP_COL } = (() => {
  const DEG = Math.PI / 180, R0 = Math.min(SW, SH) / 2;   // the Earth's radius at H = 1, in stage px
  const X = document.createElement('canvas').getContext('2d');
  const css = (k, d) => { X.fillStyle = d; X.fillStyle = bookSetting(k) || d; return X.fillStyle; };
  const MAP_COL = { land: css('--map-land', '#ece3cd'), sea: css('--map-sea', '#bfcac6'), ink: css('--map-ink', '#2b2520'),
    line: css('--map-line', '#9a8a70'), night: css('--map-night', '#04060a'), hot: css('--map-hot', css('--red', '#c8281e')),
    mark: css('--map-mark', css('--mark', '#f4c430')), dim: css('--map-dim', '#6f6a62'), urban: css('--map-urban', '#cdb995'), river: css('--map-river', '#8fa9ad') };
  // Oswald has no Arabic letters: an Arabic label takes the faces after it
  const FONT = bookSetting('--map-font') || '"Oswald", "Arial Narrow", "Segoe UI", "SF Arabic", "Geeza Pro", "Noto Sans Arabic", sans-serif';
  const PORTRAIT = SH > SW, SAFE = PORTRAIT ? [50, 150, 810, 1290] : [60, 60, SW - 60, SH - 230];
  const clamp01 = v => Math.min(1, Math.max(0, v)), ramp = (t, a, b) => clamp01((t - a) / (b - a));
  const within = (t, on) => !on || (t >= on[0] && t <= on[1]);
  // a layer outside its window is hidden, not left showing the last frame it drew (a seek past it would show that)
  const shown = (e, v) => { const d = v ? '' : 'none'; if (e.style.display !== d) e.style.display = d; return v; };
  const GRID = new URLSearchParams(location.search).has('mapgrid');
  // a shorts shot() records its window on its group: the default `on` of a map or globe inside it
  const shotOn = p => { for (let e = p; e && e.nodeType === 1; e = e.parentNode) if (e._on) return e._on; };

  /* ---------- data ---------- */
  const unpack = (rs, q = 100) => rs.map(r => {   // delta integers -> {lam, cphi, sphi, c: centre unit vector, rad}
    const n = r.length / 2, lam = new Float32Array(n), cphi = new Float32Array(n), sphi = new Float32Array(n);
    let x = 0, y = 0, cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < n; i++) {
      x += r[2 * i]; y += r[2 * i + 1];
      lam[i] = x / q * DEG; const f = y / q * DEG; cphi[i] = Math.cos(f); sphi[i] = Math.sin(f);
      cx += cphi[i] * Math.cos(lam[i]); cy += cphi[i] * Math.sin(lam[i]); cz += sphi[i];
    }
    const l = Math.hypot(cx, cy, cz) || 1; cx /= l; cy /= l; cz /= l;
    let rad = 0;
    for (let i = 0; i < n; i++) rad = Math.max(rad, Math.acos(Math.min(1, cphi[i] * Math.cos(lam[i]) * cx + cphi[i] * Math.sin(lam[i]) * cy + sphi[i] * cz)));
    return { n, lam, cphi, sphi, c: [cx, cy, cz], rad };
  });
  const GL = window.GEO_LITE || { lod: [{}, {}], cities: {} };
  if (!window.GEO_LITE) console.error('map.js: no GEO_LITE; load ../img/geo-lite.js (made by geo.py) before map.js');
  const each = (o, f) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, f(v)]));
  let DATA;
  const data = () => DATA || (DATA = {
    lod: GL.lod.map(L => each(L, rs => unpack(rs))),
    regions: each(GL.regions, R => each(R, rs => unpack(rs))),
    detail: each(GL.detail, d => ({ lakes: unpack(d.lakes, 1e4), urban: unpack(d.urban, 1e4), rivers: unpack(d.rivers, 1e4) })),
  });
  const decode = (rs, q = 100) => rs.map(r => { const o = []; let x = 0, y = 0; for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; o.push([x / q, y / q]); } return o; });
  const rawShape = key => { const [c, n] = key.split('/'); return n ? GL.regions?.[c]?.[n] : GL.lod[1][c] || GL.lod[0][c]; };
  function mapRings(key) {
    const rs = rawShape(key);
    if (!rs) throw new Error(`mapRings: no ${key} in geo-lite.js`);
    return decode(rs);
  }
  const mapCircle = ([lon, lat], km) => [...Array(48)].map((_, i) => { const a = i / 48 * 2 * Math.PI; return [lon + km / 111.2 / Math.cos(lat * DEG) * Math.cos(a), lat + km / 111.2 * Math.sin(a)]; });
  // lon/lat rings given by hand, packed like the data so they project the same way
  const pack = rings => unpack((typeof rings[0][0] === 'number' ? [rings] : rings).map(r => {
    const o = []; let px = 0, py = 0; for (const [x, y] of r) { const qx = Math.round(x * 1e4), qy = Math.round(y * 1e4); o.push(qx - px, qy - py); px = qx; py = qy; } return o; }), 1e4);

  /* ---------- views ---------- */
  function mapXY([lon, lat], v) {
    const k = R0 / v.H, dl = (lon - v.lon) * DEG, f = lat * DEG, f0 = v.lat * DEG;
    if (Math.sin(f0) * Math.sin(f) + Math.cos(f0) * Math.cos(f) * Math.cos(dl) < 0) return null;
    let x = Math.cos(f) * Math.sin(dl), y = Math.cos(f0) * Math.sin(f) - Math.sin(f0) * Math.cos(f) * Math.cos(dl);
    if (v.roll) { const c = Math.cos(v.roll * DEG), s = Math.sin(v.roll * DEG); [x, y] = [x * c + y * s, y * c - x * s]; }
    return [SW / 2 + (v.dx || 0) + k * x, SH / 2 + (v.dy || 0) - k * y];
  }
  function mapKeys(K, ease = io) {
    return t => {
      let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
      const [t0, l0, f0, h0, x0 = 0, y0 = 0] = K[i], [t1, l1, f1, h1, x1 = 0, y1 = 0] = K[Math.min(i + 1, K.length - 1)];
      const q = t1 > t0 ? ease(ramp(t, t0, t1)) : 1, dl = ((l1 - l0) % 360 + 540) % 360 - 180;   // the short way round
      return { lon: l0 + dl * q, lat: f0 + (f1 - f0) * q, H: h0 * (h1 / h0) ** q, dx: x0 + (x1 - x0) * q, dy: y0 + (y1 - y0) * q };
    };
  }

  /* ---------- the paper map ---------- */
  // a colour with a paper grain multiplied in, as a pattern fixed to the canvas: baked once, free every frame (a grain
  // blended over the whole canvas each frame cost Firefox 7 ms)
  const GRAIN = {};
  let NOISE;
  function grained(ctx, colour) {
    if (!NOISE) {
      NOISE = document.createElement('canvas'); NOISE.width = NOISE.height = 256;
      const x = NOISE.getContext('2d'), im = x.createImageData(256, 256);
      let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < im.data.length; i += 4) { const v = 255 - R() * R() * 70; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      x.putImageData(im, 0, 0);
    }
    if (!GRAIN[colour]) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const x = c.getContext('2d'); x.fillStyle = colour; x.fillRect(0, 0, 256, 256);
      x.globalCompositeOperation = 'multiply'; x.globalAlpha = .5; x.drawImage(NOISE, 0, 0);
      GRAIN[colour] = c;
    }
    return ctx.createPattern(GRAIN[colour], 'repeat');
  }
  function hatchPattern(ctx) {
    const tile = document.createElement('canvas'); tile.width = tile.height = 12;
    const tc = tile.getContext('2d'); tc.strokeStyle = MAP_COL.ink; tc.lineWidth = 2.6;
    tc.beginPath(); tc.moveTo(-3, 15); tc.lineTo(15, -3); tc.moveTo(-3, 3); tc.lineTo(3, -3); tc.moveTo(9, 15); tc.lineTo(15, 9); tc.stroke();
    return ctx.createPattern(tile, 'repeat');
  }
  const measure = (str, size) => { X.font = `600 ${size}px ${FONT}`; return X.measureText(str).width; };
  const backEase = typeof back === 'function' ? back : out;

  function paperMap(p, D, view, { lit, litFill, region, regions = false, hatch, areas = [], detail, dots = [], routes = [],
    cities = [], urban = true, labelSize = 36, safe = SAFE, on = shotOn(p), bg = MAP_COL.night, px = 1 } = {}) {
    const fillOf = typeof litFill === 'function' ? litFill : () => litFill || MAP_COL.hot;
    const colAt = (c, t) => typeof c === 'function' ? c(t) : c;
    const geo = data();
    const g = G(p, {}), fo = mk('foreignObject', { x: 0, y: 0, width: SW, height: SH }, g);
    const cv = document.createElement('canvas'); cv.width = SW * px; cv.height = SH * px;
    cv.style.cssText = `width:${SW}px;height:${SH}px;display:block`;
    fo.appendChild(cv);
    const ctx = cv.getContext('2d'), land = grained(ctx, MAP_COL.land), sea = grained(ctx, MAP_COL.sea), hatchFill = hatchPattern(ctx);
    const lab = G(g, {});
    // a city: [name in geo-lite.js, t0, side, t1, label shown]; the label defaults to the name, so a film in another
    // language looks the city up by its geo-lite name and shows its own: ['Cairo', 2, 'l', null, 'القاهرة']
    const labels = cities.map(([name, t0, side = 'r', t1, shown = name]) => {
      if (!CITIES[name]) throw new Error(`paperMap: no city ${name} in geo-lite.js (geo.py --cities); a label in the film's language goes fifth: [name, t0, side, t1, label]`);
      const e = G(lab, { o: 0 }), w = measure(shown.toUpperCase(), labelSize);
      const tx = T(e, shown.toUpperCase(), { x: 0, y: 0, size: labelSize, fill: MAP_COL.ink, font: FONT, weight: 600, anchor: 'start' });
      tx.setAttribute('stroke', MAP_COL.land); tx.setAttribute('stroke-width', labelSize / 5); tx.setAttribute('paint-order', 'stroke'); tx.setAttribute('stroke-linejoin', 'round');
      return { e, name, ll: CITIES[name], t0, t1, side, w };
    });
    // labels are placed every frame from the view (cheap: put() writes only what changed), so a seek and a played
    // frame agree; in list order, each on its side, else the other, else hidden while it would cover an earlier one
    const said = new Set();
    const OFF = { x: -999, y: -999, o: 0 };   // a hidden label parked in one place, so a seek and a played frame agree
    function placeLabels(s, a, t) {
      const boxes = [];
      labels.forEach((l, i) => {
        const P = s.roll ? mapXY(l.ll, s) : mapXY(l.ll, { ...s, roll: 0 });   // the canvas is turned by the roll, the SVG labels are not
        if (!a[i] || !P || P[0] < safe[0] || P[0] > safe[2] || P[1] < safe[1] || P[1] > safe[3]) return put(l.e, OFF);
        const y = Math.max(safe[1] + labelSize * .8, Math.min(safe[3], P[1] + labelSize * .3));
        const at = side => { let x = side === 'l' ? P[0] - 14 - l.w : P[0] + 14;
          if (x + l.w > safe[2]) x = P[0] - 14 - l.w; if (x < safe[0]) x = P[0] + 14;
          return Math.max(safe[0], Math.min(safe[2] - l.w, x)); };
        const hit = x => boxes.find(b => x < b.x1 + 6 && x + l.w > b.x0 - 6 && y - labelSize * .8 < b.y1 && y + labelSize * .25 > b.y0);
        const x = [at(l.side), at(l.side === 'l' ? 'r' : 'l')].find(x => !hit(x));
        if (x === undefined) {
          const b = hit(at(l.side));
          if (!said.has(l.name + b.name)) { said.add(l.name + b.name); console.warn(`paperMap: label ${l.name} hidden from ${t.toFixed(1)} s, on top of ${b.name}: give one an end (t1, the fourth item of its cities entry)`); }
          return put(l.e, OFF);
        }
        boxes.push({ name: l.name, x0: x, x1: x + l.w, y0: y - labelSize * .8, y1: y + labelSize * .25 });
        put(l.e, { x, y, o: a[i] });
      });
    }
    const rkeys = regions === true ? Object.keys(geo.regions) : regions || [];
    const regionSets = Object.entries(geo.regions).flatMap(([c, R]) => Object.entries(R).map(([n, rs]) => ({ c, n, rs })));
    const rlost = rkeys.filter(c => !geo.regions[c]);
    if (rlost.length) console.error(`paperMap: regions ${rlost.join(', ')} not in geo-lite.js, which has regions of ${Object.keys(geo.regions).join(', ') || 'no country (geo.py --regions)'}`);
    // a name misspelt in lit, region or hatch lights nothing and says nothing: try each over the beat, and name the keys
    // when none of them is ever lit
    const nothing = (f, names, what) => {
      const span = isFinite(D) && D > 0 ? D : 10;
      for (let i = 0; i <= 24; i++) { const t = span * i / 24; if (names.some(([n, c]) => f(n, t, c) > 0)) return; }
      const ns = names.map(([n]) => n);
      console.error(`paperMap: ${what} lights nothing in ${span.toFixed(1)} s: its keys are ${ns.slice(0, 40).join(', ')}${ns.length > 40 ? ` … (${ns.length})` : ''}`);
    };
    const isos = [...new Set([...Object.keys(geo.lod[0]), ...Object.keys(geo.lod[1])])].map(c => [c]);
    if (typeof lit === 'function') nothing(lit, isos, 'lit');
    if (typeof region === 'function') nothing(region, regionSets.map(R => [R.n, R.c]), 'region');
    if (typeof hatch === 'function') nothing(hatch, [...isos, ...regionSets.map(R => [R.n])], 'hatch');
    const AREAS = areas.map(([shape, at, style = {}]) => {
      const rs = typeof shape === 'string'
        ? (shape.includes('/') ? geo.regions[shape.split('/')[0]]?.[shape.split('/')[1]] : geo.lod[1][shape] || geo.lod[0][shape]) : pack(shape);
      if (!rs) throw new Error(`paperMap: no area ${shape} in geo-lite.js`);
      return { rs, a: typeof at === 'function' ? at : t => ramp(t, at, at + .35), fill: 'fill' in style ? style.fill : 'hatch',
        line: 'line' in style ? style.line : MAP_COL.ink, width: style.width ?? 3 };
    });
    const details = detail === true ? Object.values(geo.detail) : detail ? [geo.detail[detail]] : [];
    if (details.some(d => !d)) throw new Error(`paperMap: no detail ${detail} in geo-lite.js (geo.py --detail)`);
    const vf = t => ({ lon: 0, lat: 0, H: 1.15, ...view(t) });

    // project rings into a Path2D for view v; open: a river, not closed
    function addRing(P, r, v, open) {
      const { l0, sf0, cf0, k, cx, cy } = v;
      let lx = 1e9, ly = 1e9;
      for (let i = 0; i < r.n; i++) {
        const dl = r.lam[i] - l0, cdl = Math.cos(dl), cp = r.cphi[i], sp = r.sphi[i];
        let x = cp * Math.sin(dl), y = cf0 * sp - sf0 * cp * cdl;
        if (sf0 * sp + cf0 * cp * cdl < 0) { const l = Math.hypot(x, y) || 1; x /= l; y /= l; }   // far side: onto the rim
        const Xp = cx + k * x, Yp = cy - k * y;
        if (!i) { P.moveTo(Xp, Yp); lx = Xp; ly = Yp; }
        else if (Math.abs(Xp - lx) + Math.abs(Yp - ly) > 1 || i === r.n - 1) { P.lineTo(Xp, Yp); lx = Xp; ly = Yp; }   // under a pixel: dropped
      }
      if (!open) P.closePath();
    }
    const visible = (r, v) => {
      const d = Math.acos(Math.max(-1, Math.min(1, r.c[0] * v.ex + r.c[1] * v.ey + r.c[2] * v.ez)));
      return d - r.rad < v.reach && r.rad * v.k > .6;
    };
    // projected shapes are cached while the view holds: a lit country fading in costs a fill, not a projection
    let cacheSig, cache;
    const shape = (id, rs, v, open) => {
      if (!cache.has(id)) { const P = new Path2D(); for (const r of rs || []) if (visible(r, v)) addRing(P, r, v, open); cache.set(id, P); }
      return cache.get(id);
    };

    let drawn = null;   // the signature of what is on the canvas: nothing changed, nothing drawn
    clockRun(t => {
      if (!shown(g, within(t, on))) return;
      const s = vf(t), k = R0 / s.H;
      const L = k > 900 ? geo.lod[1] : geo.lod[0], keys = Object.keys(L);
      const pop = (t0, d = .25) => { const q = ramp(t, t0, t0 + d); return q && backEase(q); };
      const vals = {
        lit: lit ? keys.map(c => clamp01(lit(c, t))) : [],
        reg: region ? regionSets.map(R => clamp01(region(R.n, t, R.c))) : [],
        hat: hatch ? [...keys, ...regionSets.map(R => R.n)].map(c => clamp01(hatch(c, t))) : [],
        area: AREAS.map(A => clamp01(A.a(t))),
        det: details.length ? ramp(k, R0 / .22, R0 / .06) : 0,
        route: routes.map(([, , t0, dur = .8]) => ramp(t, t0, t0 + dur) + pop(t0 + dur)),
        rfade: routes.map(([, , , , st]) => st?.t1 == null ? 1 : 1 - ramp(t, st.t1, st.t1 + .4)),
        rcol: routes.map(([, , , , st]) => colAt(st?.colour ?? MAP_COL.hot, t)),
        areac: AREAS.map(A => colAt(A.fill, t)),
        dot: dots.map(d => pop(d[2])),
        dotc: dots.map(d => typeof d[4] === 'function' ? d[4](t) : d[4]),
        lab: labels.map(l => ramp(t, l.t0, l.t0 + .3) * (l.t1 == null ? 1 : 1 - ramp(t, l.t1, l.t1 + .4))),
      };
      vals.litc = keys.map((c, i) => vals.lit[i] ? fillOf(c, t) : 0);   // the fills in the signature: a colour turning redraws
      vals.regc = regionSets.map((R, i) => vals.reg[i] ? fillOf(R.n, t) : 0);
      placeLabels(s, vals.lab, t);
      const vsig = [s.lon, s.lat, s.H, s.dx || 0, s.dy || 0, s.roll || 0].map(n => n.toPrecision(9)).join();   // relative: H .006 is a city
      const sig = vsig + JSON.stringify(vals);
      if (sig === drawn) return;
      drawn = sig;
      const l0 = s.lon * DEG, f0 = s.lat * DEG;
      const v = { l0, sf0: Math.sin(f0), cf0: Math.cos(f0), k, cx: SW / 2 + (s.dx || 0), cy: SH / 2 + (s.dy || 0),
        ex: Math.cos(f0) * Math.cos(l0), ey: Math.cos(f0) * Math.sin(l0), ez: Math.sin(f0) };
      const diag = Math.hypot(SW / 2 + Math.abs(s.dx || 0), SH / 2 + Math.abs(s.dy || 0));
      v.reach = diag >= k ? Math.PI / 2 : Math.asin(diag / k);
      if (vsig !== cacheSig) { cacheSig = vsig; cache = new Map(); }
      ctx.setTransform(px, 0, 0, px, 0, 0);
      if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, SW, SH); } else ctx.clearRect(0, 0, SW, SH);
      // roll: clockwise, as the globe's camera and mapXY turn it
      if (s.roll) { ctx.translate(v.cx, v.cy); ctx.rotate(s.roll * DEG); ctx.translate(-v.cx, -v.cy); }
      const disc = new Path2D(); disc.arc(v.cx, v.cy, k, 0, 2 * Math.PI);
      ctx.fillStyle = sea; ctx.fill(disc);
      ctx.save(); ctx.clip(disc);
      const all = shape('all', keys.flatMap(c => L[c]), v);
      ctx.fillStyle = land; ctx.fill(all);
      ctx.strokeStyle = MAP_COL.line; ctx.lineWidth = 1; ctx.lineJoin = 'bevel'; ctx.stroke(all);   // round joins: most of a 10 ms stroke
      if (vals.det && urban) for (const [j, d] of details.entries()) {   // under the lit countries, never blotching them
        ctx.globalAlpha = .8 * vals.det; ctx.fillStyle = MAP_COL.urban; ctx.fill(shape('du' + j, d.urban, v)); ctx.globalAlpha = 1;
      }
      const fillA = (P, a, f) => { if (a > 0) { ctx.globalAlpha = a * .85; ctx.fillStyle = f; ctx.fill(P); ctx.globalAlpha = 1; } };
      keys.forEach((c, i) => vals.lit[i] && fillA(shape('c' + c, L[c], v), vals.lit[i], vals.litc[i]));
      regionSets.forEach((R, i) => vals.reg[i] && fillA(shape('r' + R.c + R.n, R.rs, v), vals.reg[i], vals.regc[i]));
      if (rkeys.length) {
        const P = shape('borders', regionSets.filter(R => rkeys.includes(R.c)).flatMap(R => R.rs), v);
        ctx.setLineDash([4, 3]); ctx.lineWidth = .9; ctx.strokeStyle = MAP_COL.line; ctx.stroke(P); ctx.setLineDash([]);
      }
      if (vals.det) for (const [j, d] of details.entries()) {
        ctx.globalAlpha = vals.det; ctx.fillStyle = sea; const lk = shape('dl' + j, d.lakes, v); ctx.fill(lk);
        ctx.strokeStyle = MAP_COL.river; ctx.lineJoin = 'round'; ctx.lineWidth = 1; ctx.stroke(lk);
        ctx.lineWidth = Math.min(5, k / 4000); ctx.lineCap = 'round'; ctx.stroke(shape('dr' + j, d.rivers, v, true));
        ctx.globalAlpha = 1; ctx.lineJoin = 'bevel';
      }
      const hatchA = (P, a) => { if (a > 0) { ctx.globalAlpha = a * .7; ctx.fillStyle = hatchFill; ctx.fill(P); ctx.globalAlpha = a * .12; ctx.fillStyle = MAP_COL.ink; ctx.fill(P); ctx.globalAlpha = 1; } };
      if (hatch) {
        keys.forEach((c, i) => vals.hat[i] && hatchA(shape('c' + c, L[c], v), vals.hat[i]));
        regionSets.forEach((R, i) => vals.hat[keys.length + i] && hatchA(shape('r' + R.c + R.n, R.rs, v), vals.hat[keys.length + i]));
      }
      AREAS.forEach((A, i) => {
        const a = vals.area[i]; if (!a) return;
        const P = shape('a' + i, A.rs, v);
        const f = vals.areac[i];
        if (f === 'hatch') hatchA(P, a); else if (f) fillA(P, a / .85, f);
        if (A.line) { ctx.globalAlpha = a; ctx.strokeStyle = A.line; ctx.lineWidth = A.width; ctx.lineJoin = 'round'; ctx.stroke(P); ctx.globalAlpha = 1; ctx.lineJoin = 'bevel'; }
      });
      ctx.restore();
      // marks in stage px, so they keep their size at every zoom
      const xy = ll => mapXY(ll, { ...s, roll: 0 });
      ctx.save(); ctx.clip(disc);   // arcs over the rim would float in space
      ctx.lineCap = 'round';
      routes.forEach(([a, b, t0, dur = .8, { width = 3.5, dash, via = [], dot = true } = {}], ri) => {
        const q = ramp(t, t0, t0 + dur), P = [a, ...via, b].map(xy), colour = vals.rcol[ri];
        if (!q || !vals.rfade[ri] || P.some(x => !x)) return;
        ctx.globalAlpha = vals.rfade[ri];
        // a gentle arc through each leg (a quarter of its length high; an eighth of that through via points), sampled,
        // and the first q of the samples drawn
        const S = [P[0]];
        P.slice(1).forEach((B, i) => { const A = P[i], lift = Math.hypot(B[0] - A[0], B[1] - A[1]) * (via.length ? .08 : .25),
          mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2 - lift, n = via.length ? 16 : 24;
          for (let j = 1; j <= n; j++) { const u = j / n; S.push([(1 - u) ** 2 * A[0] + 2 * u * (1 - u) * mx + u * u * B[0], (1 - u) ** 2 * A[1] + 2 * u * (1 - u) * my + u * u * B[1]]); } });
        ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash || []);
        ctx.beginPath(); ctx.moveTo(...S[0]);
        for (let i = 1; i <= (S.length - 1) * q; i++) ctx.lineTo(...S[i]);
        ctx.stroke(); ctx.setLineDash([]);
        if (q >= 1 && dot) dotAt(P[P.length - 1], 7 * pop(t0 + dur), colour, vals.rfade[ri]);
        ctx.globalAlpha = 1;
      });
      ctx.restore();
      dots.forEach(([lon, lat, , r = 7], i) => { const P = xy([lon, lat]); if (P) dotAt(P, r * vals.dot[i], vals.dotc[i]); });
      ctx.fillStyle = MAP_COL.ink;
      labels.forEach((l, i) => {
        const P = xy(l.ll), a = vals.lab[i];
        if (P && a) { ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(P[0], P[1], 5, 0, 2 * Math.PI); ctx.fill(); ctx.globalAlpha = 1; }
      });
      if (GRID) drawGrid(s, xy);
    }, D, { tail: true });
    // ?mapgrid: the safe box, the view, and every place in CITIES where this view puts it, for planning
    function drawGrid(s, xy) {
      ctx.strokeStyle = MAP_COL.hot; ctx.lineWidth = 2; ctx.setLineDash([12, 8]);
      ctx.strokeRect(safe[0], safe[1], safe[2] - safe[0], safe[3] - safe[1]); ctx.setLineDash([]);
      ctx.font = `600 22px ${FONT}`; ctx.textBaseline = 'middle';
      for (const [name, ll] of Object.entries(CITIES)) {
        const P = xy(ll); if (!P || P[0] < 0 || P[0] > SW || P[1] < 0 || P[1] > SH) continue;
        const inside = P[0] >= safe[0] && P[0] <= safe[2] && P[1] >= safe[1] && P[1] <= safe[3];
        ctx.fillStyle = inside ? MAP_COL.ink : MAP_COL.dim;
        ctx.beginPath(); ctx.arc(P[0], P[1], 4, 0, 2 * Math.PI); ctx.fill();
        ctx.fillText(`${name} ${P[0].toFixed(0)},${P[1].toFixed(0)}`, P[0] + 8, P[1]);
      }
      ctx.fillStyle = MAP_COL.hot; ctx.textBaseline = 'top';
      ctx.fillText(`lon ${s.lon.toFixed(3)} lat ${s.lat.toFixed(3)} H ${s.H.toPrecision(3)}` + (s.dx || s.dy ? ` dx ${s.dx || 0} dy ${s.dy || 0}` : ''), safe[0] + 8, safe[1] + 8);
      ctx.textBaseline = 'alphabetic';
    }
    function dotAt([x, y], r, colour = MAP_COL.hot, a = 1) {
      if (r <= 0) return;
      ctx.fillStyle = colour; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fill();
      ctx.globalAlpha = .25 * a; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, 2 * Math.PI); ctx.fill(); ctx.globalAlpha = 1;
    }
    return { g, view: vf, xy: (ll, t) => mapXY(ll, vf(t)) };
  }

  // words on a band of the film's ground, readable over the paper map (cream words vanish on its land); centred on
  // (x, y) or anchored 'start' / 'end', a smaller second line `sub` under it; faded in at t0, out at t1 when given
  function mapBand(p, str, x, y, t0, { size = 64, sub, anchor = 'middle', ground = COL.board, fill = COL.chalk, o = .94, t1 } = {}) {
    str = str.toUpperCase();
    const ls = isRTL(str) ? 0 : .02;   // Arabic letters join: no spacing between them
    const w = Math.max(measure(str, size) * (1 + ls), sub ? measure(sub, size * .42) : 0) + size * .9, g = G(p, { x, y, o: 0 });
    const x0 = anchor === 'middle' ? -w / 2 : anchor === 'end' ? -w : 0;
    mk('rect', { x: x0, y: -size * 1.02, width: w, height: size * 1.32 + (sub ? size * .62 : 0), fill: ground, opacity: o }, g);
    T(g, str, { x: x0 + w / 2, y: 0, size, fill, font: FONT, weight: 600, anchor: 'middle' }).setAttribute('letter-spacing', `${ls}em`);
    if (sub) T(g, sub, { x: x0 + w / 2, y: size * .66, size: size * .42, fill: COL.dim, font: FONT, anchor: 'middle' });
    g._w = w; tw(g, { o: 1 }, t0, .35, out);
    if (t1 != null) hide(g, t1, .4);
    return g;
  }

  /* ---------- the globe ---------- */
  function globeShot(p, D, view, dotsOn, arcsOn, { on = shotOn(p) } = {}) {
    if (!window.Globe) throw new Error('globeShot: the globe is not loaded; start the chapter with loadGlobe().then(...)');
    const g = Globe.mount(p);
    clockRun(t => shown(g, within(t, on)) && Globe.draw({ H: 1.15, ...view(t) }, dotsOn && (i => dotsOn(i, t)), arcsOn && (i => arcsOn(i, t))), D, { tail: true });
    return g;
  }
  // a globe that fails to load is said, file by file, and the film plays on: each globeShot() then shows nothing
  const HERE = document.currentScript?.src || location.href;
  const loadGlobe = () => import('./globe.js').then(() => new Promise(r => { (function w() { window.GLOBE_READY ? r() : setTimeout(w, 30); })(); }))
    .catch(async e => {
      const files = ['globe.js', 'vendor/three.module.js', 'vendor/three.core.js'];
      const gone = (await Promise.all(files.map(f => fetch(new URL(f, HERE), { method: 'HEAD' }).then(r => !r.ok, () => true)))).map((g, i) => g && 'lib/' + files[i]).filter(Boolean);
      console.error(`map.js: the globe did not load (${gone.length ? 'missing ' + gone.join(', ') + ': geo.py --globe <book>/lib makes them' : e.message}); its shots stay empty`);
      const none = () => {};   // a Globe that draws nothing, so the chapter's own Globe.dot() calls and globeShot() run
      window.Globe = { missing: true, draw: none, dot: none, arc: none, vec: none, clearMarks: none, mount: p => G(p, {}) };
    });

  return { paperMap, mapBand, globeShot, loadGlobe, mapXY, mapKeys, mapRings, mapCircle, CITIES: GL.cities, MAP_COL };
})();
