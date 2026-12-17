// The "Australia from above" showcase, built with Plotlay's own engine without a browser: every SA2 of the mainland and
// Tasmania from the built-in ABS boundaries (core/boundaries.js), each filled with the average colour of its ground in
// the Sentinel-2 cloud-free mosaic (core/imagecolour.js, what the app's Colour from imagery and the connector's
// colour_from_imagery run) for one 10-day period in each season of 2020: 12 to 21 April (autumn), July (winter),
// October (spring) and December (summer), shown in each area's own colour (core/datastyle.js method own).
//   example   templates/australia-from-above/: the project (its time slider over the four seasons, a map picture in
//             Analysis) and the colours as a table of their own
//   numbers   <build>/numbers.json: every figure the page, the video and the post use, worked out from the colours
//   stills    <build>/stills/: the page's map pictures (each season, national and close up, 16:9 and 1:1)
//   frames    <build>/frames-<WxH>/: the video's pictures, as the map picture draws them: holds at a view and date
//             (hold-<view>-<date>.png) and moves between views at one date (move-<name>/f00000.png...), plan.json
// Pictures are core/mapchart.js map pictures made PNGs by resvg (supabase/functions/mcp/chartpng.ts), as the
// connector draws them. Mosaic reads are kept in <build>/data/.cache (scripts/avgcolour/australia.mjs keeps them the
// same way), so a second run reads nothing.
//   node scripts/avgcolour/australia-from-above.mjs <build dir> [--steps example,numbers,stills,frames]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as B from '../../src/core/boundaries.js';
import * as IC from '../../src/core/imagecolour.js';
import * as RA from '../../src/core/raster.js';
import * as T from '../../src/core/geotiff.js';
import * as J from '../../src/core/datajoin.js';
import * as D from '../../src/core/datalayers.js';
import * as S from '../../src/core/datastyle.js';
import * as DM from '../../src/core/datamaps.js';
import * as MC from '../../src/core/mapchart.js';
import * as CH from '../../src/core/charts.js';
import { newProject, frameOf } from '../../src/core/agent.js';
import { useLocal, svgToPng, RESVG_WASM, CHART_FONTS } from '../../supabase/functions/mcp/chartpng.ts';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BUILD = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'tests/out/australia-from-above');
const STEPS = arg('--steps', 'example,numbers,stills,frames').split(',');
const SLUG = 'australia-from-above';
const DATES = ['2020-04-12', '2020-07-12', '2020-10-12', '2020-12-12'];
const SEASON = { '2020-04-12': 'Autumn', '2020-07-12': 'Winter', '2020-10-12': 'Spring', '2020-12-12': 'Summer' };
const CACHE = path.join(BUILD, 'data/.cache');
fs.mkdirSync(CACHE, { recursive: true });

// ── reads by range, each kept on disk by its address and range ──
const cachedFetch = async (url, init = {}) => {
    const range = init.headers?.Range || '';
    const f = path.join(CACHE, crypto.createHash('sha1').update(`${url}|${range}`).digest('hex'));
    if (fs.existsSync(f)) { const b = fs.readFileSync(f); if (!b.length) return new Response('not found', { status: 404 }); return new Response(b, { status: range ? 206 : 200, headers: { 'content-range': fs.readFileSync(f + '.cr', 'utf8') } }); }
    let r;
    for (let k = 0; ; k++) { try { r = await fetch(url, { ...init, signal: AbortSignal.timeout(60000) }); break; } catch (e) { if (k >= 3) throw e; await new Promise((ok) => setTimeout(ok, 1000 * (k + 1))); } }
    if (r.status === 404 || r.status === 403) { fs.writeFileSync(f, ''); return new Response('not found', { status: 404 }); }
    const b = Buffer.from(await r.arrayBuffer());
    fs.writeFileSync(f, b); fs.writeFileSync(f + '.cr', r.headers.get('content-range') || '');
    return new Response(b, { status: r.status, headers: { 'content-range': r.headers.get('content-range') || '' } });
};
const io = {
    async range(url, s, e) { const r = await cachedFetch(url, { headers: { Range: `bytes=${s}-${e - 1}` } }); return r.status === 404 ? new Uint8Array(0) : new Uint8Array(await r.arrayBuffer()); },
    async text(url) { return (await fetch(url)).text(); },
    async json(url) { return (await fetch(url)).json(); },
    async index(id) { return JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/boundaries/v1', `${id}.json`), 'utf8')); },
};

// ── 1. the project: the SA2s, their colours on the four dates ──
const manifest = await (await fetch(B.BOUNDARY_BASE + 'manifest.json')).json();
const plan = await B.planBoundaries({ manifest, country: 'AU', level: 'sa2', extent: { all: true }, io });
const got = await B.loadBoundaries(plan, { io });
const p = newProject({ name: 'Australia from above', lat: -27, lng: 134 });
const made = B.addBoundaries(p, { set: plan.set, features: got.features, manifest, name: 'Australia by SA2' });
const dl = D.findDataLayer(p, made.layer_id);
// (the mainland and Tasmania with their islands: the external territories and Lord Howe Island out to sea are left out,
// so the map is framed on the continent; part by part, as Unincorporated NSW is the Far West and Lord Howe together)
{
    const f = frameOf(p), far = new Set();
    for (const a of D.shapesOf(p, dl)) { const g = D.shapeGeomM(a, f); const ll = g.ring?.length ? f.fromM(D.ringCentroid(g.ring)) : null; if (ll && (ll[1] < 112.5 || ll[1] > 154.5 || ll[0] < -44.5)) far.add(a.id); }
    p.annotations = p.annotations.filter((a) => !far.has(a.id));
}
const shapes = RA.zonalShapes(p, { layer: dl.id });
const bounds = IC.boundsOfShapes(shapes), boxes = IC.boxesOfShapes(shapes);
const open = (u) => T.openTiff(T.rangeSource(u, { fetchFn: cachedFetch }));
const runs = [];
let cell = null;
for (const date of DATES) {
    const img = await IC.readMosaic(bounds, { date, open, boxes, maxCells: IC.COLOUR_LIMITS.cells });
    const res = IC.shapeColours(img, shapes, { stat: 'mean' });
    runs.push({ date: img.period.start, rows: res.rows, missing: res.missing });
    cell = img.cell;
}
const table = IC.colourTable(runs);
table.name = 'Colour from imagery';
const BLOB = 'bl_australiafromabovecolours';
const link = IC.linkImageColour(p, { layer: dl.id, table, blob: BLOB, how: { stat: 'mean', cell }, date: '2020-07-12' });
const tables = { [link.dataset.id]: table };
const words = IC.colourWords({ runs, cell, stat: 'mean', shapes: shapes.length });
console.log(words);
const E = { datalayers: D, datastyle: S, datajoin: J, datamaps: DM, frameOf };
const props = Object.fromEntries(D.shapesOf(p, dl).map((a) => [a.data.key, a.data.props || {}]));

// ── the figures ──
// green share: green / (red + green + blue) of an area's average colour (the green chromatic coordinate that
// phenology cameras use), so a darker or lighter picture of the same ground scores the same
function numbers() {
    const ci = (n) => table.columns.findIndex((c) => c.name === n);
    const [ki, di, ri, gi, bi] = ['key', 'date', 'red', 'green', 'blue'].map(ci);
    const by = {};
    for (const r of table.rows) (by[r[ki]] ||= {})[String(r[di]).slice(0, 10)] = [+r[ri], +r[gi], +r[bi]];
    const gcc = (c) => c[1] / (c[0] + c[1] + c[2]);
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lab = (c) => { const [r, g, b] = c.map(lin); const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883; const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116); return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))]; };
    const dE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
    const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
    const keys = Object.keys(by).filter((k) => DATES.every((d) => by[k][d]));
    const area = (k) => +props[k].official_area_km2 || 0;
    const idx = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/boundaries/v1/au-asgs3-sa2.json'), 'utf8'));
    const latOf = (k) => idx.pt[k][1];
    const totalArea = keys.reduce((s, k) => s + area(k), 0);
    const swing = (k) => { const g = DATES.map((d) => gcc(by[k][d])); return Math.max(...g) - Math.min(...g); };
    const greenest = (k) => DATES.reduce((a, d) => (gcc(by[k][d]) > gcc(by[k][a]) ? d : a), DATES[0]);
    const MOVE = 0.01;
    const moving = keys.filter((k) => swing(k) >= MOVE), still = keys.filter((k) => swing(k) < MOVE);
    const band = (lo, hi) => {
        const ks = moving.filter((k) => latOf(k) >= lo && latOf(k) < hi), a = ks.reduce((s, k) => s + area(k), 0);
        const out = { areas: ks.length, km2: Math.round(a) };
        for (const d of DATES) { const kk = ks.filter((k) => greenest(k) === d); out[d] = { areas: kk.length, share: +(kk.reduce((s, k) => s + area(k), 0) / a * 100).toFixed(1) }; }
        return out;
    };
    const state = {};
    for (const k of moving) { const s = props[k].state; (state[s] ||= { moving: 0 }); state[s].moving++; const g = greenest(k); state[s][g] = (state[s][g] || 0) + 1; }
    const range = (k) => { let m = 0; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) m = Math.max(m, dE(by[k][DATES[i]], by[k][DATES[j]])); return m; };
    const ranked = [...keys].sort((a, b) => range(b) - range(a));
    const one = (k) => ({ key: k, name: props[k].name, state: props[k].state, km2: Math.round(area(k)), colours: Object.fromEntries(DATES.map((d) => [d, hex(by[k][d])])), green: Object.fromEntries(DATES.map((d) => [d, +(gcc(by[k][d]) * 100).toFixed(1)])), range: +range(k).toFixed(1) });
    const named = (n) => keys.find((k) => props[k].name === n);
    const greenestCount = Object.fromEntries(DATES.map((d) => [d, keys.filter((k) => greenest(k) === d).length]));
    return {
        areas: keys.length, cell_m: cell, dates: DATES, periods: DATES.map((d) => IC.periodWords(IC.mosaicPeriod(d))), words,
        move_threshold_points: MOVE * 100,
        still: { areas: still.length, land_share: +(still.reduce((s, k) => s + area(k), 0) / totalArea * 100).toFixed(1) },
        moving: { areas: moving.length, land_share: +(moving.reduce((s, k) => s + area(k), 0) / totalArea * 100).toFixed(1) },
        south_of_30: band(-90, -30), between: band(-30, -23.44), tropics: band(-23.44, 0),
        state, greenest_all: greenestCount,
        biggest: ranked.slice(0, 10).map(one), steadiest_big: ranked.filter((k) => area(k) > 10000).slice(-8).reverse().map(one),
        places: Object.fromEntries(['Merredin', 'Moira', 'Jindabyne - Berridale', 'Tumbarumba', 'Alligator', 'Daly', 'Petermann - Simpson', 'Outback', 'East Pilbara'].map((n) => [n, one(named(n))])),
    };
}

// ── resvg and the fonts, as the connector has them ──
async function drawing() {
    const wasm = new Uint8Array(await (await fetch(RESVG_WASM.url)).arrayBuffer());
    if (Buffer.from(await crypto.subtle.digest('SHA-256', wasm)).toString('hex') !== RESVG_WASM.sha256) throw new Error('resvg did not match its checksum');
    await useLocal(wasm, CHART_FONTS.map((f) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'assets/fonts', `${f}.ttf`)))));
}
const inputs = new Map();
const inputAt = (date) => { if (!inputs.has(date)) inputs.set(date, MC.mapInput(p, dl, E, tables, { stop: date })); return inputs.get(date); };
const CODES = { merredin: '509021240', moira: '216021412', jindabyne: '101031016', alligator: '702031057', petermann: '702011050' };
// the views: the continent, and close ups (south-west wheat belt, south-east with the Murray and the Alps, the north)
const AREAS = {
    au: [[-44, 113], [-10.5, 154]],
    north: [[-20.5, 121.5], [-10.8, 146.5]],
    se: [[-38.3, 142.8], [-34.0, 150.4]],
    sw: [[-35.4, 114.6], [-29.4, 121.2]],
};
const CALLOUTS = {
    au: [],
    north: [{ key: CODES.alligator, text: 'Alligator (Kakadu)' }],
    se: [{ key: CODES.moira, text: 'Moira, on the Murray', dx: -70, dy: -60 }, { key: CODES.jindabyne, text: 'Snowy Mountains', dx: 70, dy: 70 }],
    sw: [{ key: CODES.merredin, text: 'Merredin' }],
};
function viewFor(name, w, h, wide) {
    if (name === 'au') {
        // (the continent a little high and to the left of the middle: the date stands under Tasmania, over the Tasman Sea)
        const v = MC.fitView(AREAS.au, w, h, { margin: 0.09 });
        return wide ? { center: [v.center[0] - 3.2, v.center[1] + 1.5], zoom: v.zoom - 0.12 } : { center: [v.center[0] - 2.6, v.center[1] + 1.0], zoom: v.zoom + 0.08 };
    }
    return MC.fitView(AREAS[name], w, h, { margin: 0.04 });
}
function picture({ size, view, date, title = '', subtitle = '', callouts = [], legend = false, counter = true }) {
    const wide = size === '16:9', W = wide ? 960 : 960, H = wide ? 540 : 960;
    const chart = { type: 'map', size, source: `layer:${dl.id}`, title, subtitle, map: { legend, scale: true, north: false, view, callouts, calloutSize: 'large' } };
    const out = MC.mapChartSVG(chart, inputAt(date), { fontCss: '', width: W, height: H, ...(counter ? { counter: IC.periodWords(IC.mosaicPeriod(date)), counterLabel: SEASON[date] } : {}) });
    return out.svg;
}
async function png(svg, px, file) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, await svgToPng(svg, px)); }
// a view between two: the zoom eased, the centre so the frame's middle moves evenly on screen (in world pixels at zoom 0)
function between(a, b, k) {
    const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
    const z = a.zoom + (b.zoom - a.zoom) * e;
    const pa = MC.worldPx(a.center, 0), pb = MC.worldPx(b.center, 0);
    const s0 = 2 ** -a.zoom, s1 = 2 ** -b.zoom, s = 2 ** -z;
    const u = Math.abs(s1 - s0) > 1e-9 ? (s - s0) / (s1 - s0) : e;
    return { center: MC.fromWorldPx([pa[0] + (pb[0] - pa[0]) * u, pa[1] + (pb[1] - pa[1]) * u], 0), zoom: z };
}

// ── example ──
if (STEPS.includes('example')) {
    const dir = path.join(ROOT, 'templates', SLUG); fs.mkdirSync(dir, { recursive: true });
    const now = new Date().toISOString();
    p.view = { center: [-27.5, 134], zoom: 4, bounds: AREAS.au };
    p.basemap = 'quiet';
    p.settings = { ...(p.settings || {}), showItemLabels: false, snapping: false, units: 'metric', ownBasemap: 'quiet' };
    CH.addChart(p, { type: 'map', size: '16:9', source: `layer:${dl.id}`, name: 'Australia from above', title: 'Australia from above', subtitle: 'Each SA2 in the average colour of its ground, from Sentinel-2', map: { legend: true, scale: true, north: false, view: viewFor('au', 960, 540, true) } });
    p.created = p.updated = now;
    const file = `${SLUG}-colours-table.json`;
    fs.writeFileSync(path.join(dir, file), J.packTable(table));
    fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify({ format: 'map-overlay-project', version: 1, exported: now, project: p, blobs: { [BLOB]: file } }));
    console.log(`example: ${D.shapesOf(p, dl).length} areas, ${(fs.statSync(path.join(dir, 'project.json')).size / 1e6).toFixed(1)} MB project, ${(fs.statSync(path.join(dir, file)).size / 1e6).toFixed(1)} MB table`);
}
if (STEPS.includes('numbers')) {
    const n = numbers();
    fs.writeFileSync(path.join(BUILD, 'numbers.json'), JSON.stringify(n, null, 1));
    console.log(JSON.stringify({ still: n.still, moving: n.moving, south: n.south_of_30, tropics: n.tropics, top: n.biggest.slice(0, 3).map((x) => [x.name, x.range]) }));
    // the colours with each area's name, state and official area, for the public repository
    const ki = table.columns.findIndex((c) => c.name === 'key');
    const rows = table.rows.map((r) => { const k = r[ki], pr = props[k]; return [k, `"${pr.name}"`, pr.state, pr.official_area_km2, ...r.slice(1)].join(','); });
    fs.writeFileSync(path.join(BUILD, 'colours-sa2.csv'), ['sa2_code,sa2_name,state,area_km2,' + table.columns.slice(1).map((c) => c.name).join(','), ...rows].join('\n') + '\n');
}
if (STEPS.includes('stills') || STEPS.includes('frames')) await drawing();
// ── the page's pictures ──
if (STEPS.includes('stills')) {
    const dir = path.join(BUILD, 'stills');
    for (const [size, tag, px] of [['16:9', '16x9', 1920], ['1:1', '1x1', 1080]]) {
        const wide = size === '16:9', W = 960, H = wide ? 540 : 960;
        for (const date of DATES) {
            await png(picture({ size, view: viewFor('au', W, H, wide), date, title: 'Australia from above', subtitle: 'Each SA2 in the average colour of its ground, from Sentinel-2', legend: false }), px, path.join(dir, `au-${date}_${tag}.png`));
            for (const v of ['north', 'se', 'sw']) await png(picture({ size, view: viewFor(v, W, H, wide), date, callouts: CALLOUTS[v] }), px, path.join(dir, `${v}-${date}_${tag}.png`));
        }
    }
    console.log('stills', dir);
}
// ── the video's pictures ──
if (STEPS.includes('frames')) {
    const FPS = 30;
    for (const [size, tag, px] of [['1:1', '1080x1080', 1080], ['16:9', '1920x1080', 1920]]) {
        const wide = size === '16:9', W = 960, H = wide ? 540 : 960, dir = path.join(BUILD, `frames-${tag}`);
        fs.mkdirSync(dir, { recursive: true });
        const V = Object.fromEntries(['au', 'north', 'se', 'sw'].map((v) => [v, viewFor(v, W, H, wide)]));
        // holds: one picture for each view and date the video stays on (the slow push in is the composer's)
        const holds = [['au', '2020-04-12'], ['au', '2020-07-12'], ['au', '2020-12-12'], ['north', '2020-04-12'], ['se', '2020-07-12'], ['sw', '2020-07-12'], ['sw', '2020-12-12']];
        for (const [v, date] of holds) await png(picture({ size, view: V[v], date, callouts: CALLOUTS[v] }), px, path.join(dir, `hold-${v}-${date}.png`));
        // moves at one date: in to the north, back out, in to the south-east, across to the south-west, back out
        const moves = [['au-north', 'au', 'north', '2020-04-12', 2.0], ['north-au', 'north', 'au', '2020-04-12', 2.0], ['au-se', 'au', 'se', '2020-07-12', 2.0], ['se-sw', 'se', 'sw', '2020-07-12', 2.5], ['sw-au', 'sw', 'au', '2020-12-12', 2.0]];
        const plan = { fps: FPS, size, holds: holds.map(([v, d]) => `hold-${v}-${d}.png`), moves: {} };
        for (const [name, a, b, date, secs] of moves) {
            const n = Math.round(secs * FPS), md = path.join(dir, `move-${name}`); fs.mkdirSync(md, { recursive: true });
            // (a move between two close ups goes out a little on the way, so the eye keeps its place)
            const mid = a !== 'au' && b !== 'au' ? { ...between(V[a], V[b], 0.5), zoom: Math.min(V[a].zoom, V[b].zoom) - 1.1 } : null;
            for (let i = 0; i < n; i++) {
                const k = i / (n - 1);
                const view = mid ? (k < 0.5 ? between(V[a], mid, k * 2) : between(mid, V[b], k * 2 - 1)) : between(V[a], V[b], k);
                const f = path.join(md, `f${String(i).padStart(5, '0')}.png`);
                if (!fs.existsSync(f)) await png(picture({ size, view, date, callouts: [] }), px, f);
            }
            plan.moves[name] = { frames: n, date, from: a, to: b };
            console.log(tag, name, n, 'frames');
        }
        fs.writeFileSync(path.join(dir, 'plan.json'), JSON.stringify(plan, null, 1));
    }
}
console.log('done');
