/**
 * Procedural Sylveon-style ribbons.
 *
 * A ribbon is a strip of cloth drawn along a long, sweeping centreline. It is
 * white most of its length; near the tip it fades through pink, a narrow
 * dark-blue band and light blue into a pointed swallowtail fork. Each twist is
 * a long, gentle turn: the ribbon narrows as it shows its edge, then lies flat
 * again with its pinky-mauve back face up. The same seed always gives the same
 * ribbon, so a page can render one at build time and re-roll it in the browser.
 */

export interface RibbonBand {
	/** Where this colour is at full strength, in ribbon widths back from the tip. */
	fromTip: number;
	color: string;
}

export interface RibbonOptions {
	/** Length along the centreline, in px. */
	length: number;
	/** Width of the ribbon, in px. */
	thickness: number;
	/** How many times the ribbon turns over. */
	twists: number;
	/** How long each twist takes, in ribbon widths. Longer is gentler. */
	twistLength: number;
	/** 0–1: how unevenly the twists are spaced along the ribbon. */
	twistJitter: number;
	/** 0–1: how far the centreline sweeps away from a straight line. */
	curl: number;
	/** How many sweeps the centreline makes, roughly. */
	waves: number;
	/** How much wider the tip is than the rest: 0.3 = 30% wider. */
	flare: number;
	/** How much narrower the root is: 0.3 = starts at 70% width. */
	taper: number;
	/** Depth of the swallowtail notch, as a fraction of the tip's width. */
	fork: number;
	/** Direction the ribbon leaves its root, in degrees (0 = right, 90 = down). */
	angle: number;
	/** Outline width in px. 0 = none. */
	outline: number;
	/** Random seed: same seed, same ribbon. */
	seed: number;
	/** Colour bands, root first. The first band runs all the way to the root. */
	bands: RibbonBand[];
	/** How far colours fade into each other, in ribbon widths. */
	blend: number;
	/** How far each band boundary bows toward the tip in the middle, in ribbon widths. */
	bandCurve: number;
	/** Where a twist turns: 0 about the centre line, 1 about an edge. Off-centre rolls over more softly. */
	twistPivot: number;
	/** How far the view tilts, so depth shows: 0 straight on. */
	tilt: number;
}

export const SYLVEON_BANDS: RibbonBand[] = [
	{ fromTip: 4.2, color: '#fcfdff' },
	{ fromTip: 3.0, color: '#f0a7bb' },
	{ fromTip: 1.9, color: '#6f8fd0' },
	{ fromTip: 1.4, color: '#a9dcf6' },
];

export const OUTLINE_COLOR = '#2a2228';

/** The back of the cloth leans toward this mauve. */
const BACK_TINT = [200, 160, 188];

export const DEFAULT_RIBBON: RibbonOptions = {
	length: 640,
	thickness: 54,
	twists: 1,
	twistLength: 6,
	twistJitter: 0.4,
	curl: 0.45,
	waves: 0.7,
	flare: 0.3,
	taper: 0.25,
	fork: 0.42,
	angle: 0,
	outline: 2.5,
	seed: 1,
	bands: SYLVEON_BANDS,
	blend: 0.3,
	bandCurve: 0.35,
	twistPivot: 0.8,
	tilt: 0.8,
};

/** Ranges the randomiser and the ribbon maker's sliders use: [min, max, step]. */
export const RIBBON_RANGES = {
	length: [150, 1200, 10],
	thickness: [10, 120, 1],
	twists: [0, 5, 1],
	twistLength: [1.5, 12, 0.1],
	twistJitter: [0, 0.9, 0.05],
	curl: [0, 1, 0.01],
	waves: [0.3, 3, 0.05],
	flare: [0, 0.8, 0.05],
	taper: [0, 0.8, 0.05],
	fork: [0, 0.9, 0.05],
	angle: [-180, 180, 1],
	outline: [0, 8, 0.25],
	blend: [0, 2, 0.05],
	bandCurve: [0, 1.5, 0.05],
	twistPivot: [0, 0.95, 0.05],
	tilt: [0, 1.2, 0.05],
} as const satisfies Partial<Record<keyof RibbonOptions, readonly [number, number, number]>>;

export type RibbonRangeKey = keyof typeof RIBBON_RANGES;
type Ranges = Partial<Record<RibbonRangeKey, readonly [number, number]>>;

/** Narrower ranges for random ribbons: what looks good, rather than all that's possible. */
const RANDOM_RANGES: Ranges = {
	thickness: [28, 64],
	twists: [0.6, 2.49],
	twistLength: [5, 8],
	curl: [0.2, 0.65],
	waves: [0.35, 0.95],
	flare: [0.2, 0.45],
	taper: [0.15, 0.35],
	twistPivot: [0.65, 0.9],
	fork: [0.32, 0.5],
};

/** mulberry32: small, fast, seedable. */
export function rng(seed: number) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Random options within sensible bounds. Anything in `fixed` is kept as given;
 * `ranges` narrows the range for any key.
 */
export function randomRibbon(seed: number, fixed: Partial<RibbonOptions> = {}, ranges: Ranges = {}): RibbonOptions {
	const r = rng(seed ^ 0x9e3779b9);
	const pick = (k: RibbonRangeKey) => {
		const [a, b] = ranges[k] ?? RANDOM_RANGES[k] ?? RIBBON_RANGES[k];
		return a + (b - a) * r();
	};
	const thickness = fixed.thickness ?? Math.round(pick('thickness'));
	// Long and slender, like the real thing: 10–16 widths unless told otherwise.
	const length = ranges.length ? Math.round(pick('length')) : Math.round(thickness * (10 + 6 * r()));
	const opts: RibbonOptions = {
		...DEFAULT_RIBBON,
		thickness,
		length,
		twists: Math.round(pick('twists')),
		twistLength: round2(pick('twistLength')),
		twistJitter: round2(pick('twistJitter')),
		curl: round2(pick('curl')),
		waves: round2(pick('waves')),
		flare: round2(pick('flare')),
		taper: round2(pick('taper')),
		twistPivot: round2(pick('twistPivot')),
		fork: round2(pick('fork')),
		angle: Math.round(pick('angle')),
		outline: Math.max(1.5, round2(thickness / 20)),
		seed,
	};
	return { ...opts, ...fixed, seed: fixed.seed ?? seed };
}

interface Pt {
	x: number;
	y: number;
}

interface Pt3 extends Pt {
	/** Depth toward the viewer. */
	z: number;
}

/** A cross-section of the ribbon at fraction u along it. */
interface Frame {
	u: number;
	c: Pt;
	/** Unit tangent. */
	t: Pt;
	/** Half the width. */
	hw: number;
	/** Sideways offset of the ribbon from its path, in half-widths: each twist moves it a little. */
	shift: number;
	/** 1 front face up, −1 back face up (outside a twist). */
	face: number;
	/** Inside a twist: the line it turns about (in half-widths) and how far it has turned (0–π). */
	pivot: number;
	turn: number;
}

/** Which way depth shows on screen: toward the viewer is up and to the right. */
const OBLIQUE = { x: 0.65, y: -0.76 };
/** Ids for clip paths and filters: a fresh prefix per page load keeps them unique. */
const ID_PREFIX = 'rb' + Math.random().toString(36).slice(2, 7);
let uid = 0;
const shift = (p: Pt, t: Pt, by: number): Pt => ({ x: p.x + t.x * by, y: p.y + t.y * by });
const unit = (v: number[]) => {
	const m = Math.hypot(...v) || 1;
	return v.map((x) => x / m);
};
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const LIGHT = unit([-0.4, -0.7, 0.6]);
const HALF = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const SHEEN0 = Math.pow(HALF[2], 24);
const SHADOW = [140, 104, 140];
const WHITE = [255, 255, 255];

export interface RibbonGeometry {
	/** SVG markup for the ribbon, root at (0, 0). */
	markup: string;
	/** Bounding box in the same coordinates, outline included. */
	bbox: { x: number; y: number; width: number; height: number };
}

const smooth = (v: number) => {
	const x = Math.min(1, Math.max(0, v));
	return x * x * (3 - 2 * x);
};

/** Build the ribbon's shapes, root at the origin. */
export function ribbonGeometry(o: RibbonOptions): RibbonGeometry {
	const r = rng(o.seed);
	const L = Math.max(10, o.length);
	const T = Math.max(1, o.thickness);

	// The ribbon keeps its width, then widens over the last couple of widths
	// into the fork.
	const flareStart = Math.max(0, 1 - (2.2 * T) / L);
	// It also starts narrower at the root and widens over the first stretch.
	const width = (u: number) =>
		T * (1 - o.taper * (1 - smooth(u / 0.4))) * (1 + o.flare * smooth((u - flareStart) / (1 - flareStart || 1)));

	// Centreline heading: the start angle plus one broad sweep and a smaller
	// one, with random frequency and phase, so every seed curves its own way.
	const sweeps = [
		{ amp: 1, freq: Math.max(0.2, o.waves * (0.7 + 0.6 * r())), phase: r() * Math.PI * 2 },
		{ amp: 0.15 * r(), freq: Math.max(0.4, o.waves * (1.6 + 0.8 * r())), phase: r() * Math.PI * 2 },
	];
	const ampSum = sweeps.reduce((a, w) => a + w.amp, 0);
	const sweep = (u: number) => {
		let v = 0;
		for (const w of sweeps) v += w.amp * (Math.sin(2 * Math.PI * w.freq * u + w.phase) - Math.sin(w.phase));
		return (o.curl * (Math.PI / 1.1) * v) / ampSum;
	};
	// A bend tighter than the ribbon's half-width folds its inner edge back on
	// itself, so scale the sweep down until every bend is gentle enough.
	let bendScale = 1;
	for (let i = 0; i < 200; i++) {
		const u = i / 200;
		const turn = Math.abs(sweep(u + 0.0025) - sweep(u)) / (0.0025 * L);
		bendScale = Math.min(bendScale, 0.7 / Math.max(1e-6, turn * (width(u) / 2)));
	}
	const heading = (u: number) => (o.angle * Math.PI) / 180 + bendScale * sweep(u);

	// Twists. The phase is a staircase: it holds at kπ while the ribbon lies
	// flat, then rises by π over a twist zone twistLength widths long. Twists
	// finish before the fork, and twistJitter shuffles where each one falls.
	const zoneHalf = (Math.max(0.5, o.twistLength) * T) / 2 / L;
	const usable = [0.03 + zoneHalf * 0.25, 1 - (0.9 * T) / L - zoneHalf];
	// Short of room, a twist may tighten to about half its length before it
	// is dropped.
	const maxTwists = Math.max(0, Math.floor((usable[1] - usable[0]) / (zoneHalf * 1.15)));
	const twists = Math.max(0, Math.min(maxTwists, Math.round(o.twists)));
	const spacing = (usable[1] - usable[0]) / Math.max(1, twists);
	const zone = Math.min(zoneHalf, spacing * 0.5);
	const centres = Array.from({ length: twists }, (_, k) => {
		const even = usable[0] + spacing * (k + 0.5);
		return even + (r() - 0.5) * o.twistJitter * Math.max(0, spacing - 2 * zone);
	});
	centres.sort((p, q) => p - q);
	// Each twist turns the ribbon about a line between its centre and one
	// edge, not about its centre, so one edge carries on smoothly while the
	// other rolls over it in a long arc, the way cloth turns. Turning about
	// that line also moves the ribbon sideways; the next twist moves it back.
	const pivot = Math.min(0.95, Math.max(0, o.twistPivot)) * (r() < 0.5 ? 1 : -1);
	const twistState = (u: number) => {
		let shift = 0;
		let face = 1;
		for (const c of centres) {
			const prog = smooth((u - c + zone) / (2 * zone));
			if (prog <= 0) break;
			if (prog >= 1) {
				shift = 2 * pivot - shift;
				face = -face;
				continue;
			}
			return { shift, face, pivot, turn: Math.PI * prog };
		}
		return { shift, face, pivot, turn: 0 };
	};
	const view = { x: OBLIQUE.x * o.tilt, y: OBLIQUE.y * o.tilt };
	/** Toward the viewer: every point along this line lands on the same spot on screen. */
	const toViewer = [-view.x, -view.y, 1];

	// Integrate the centreline on a fine grid.
	const N = Math.max(80, Math.ceil(L / 2.5));
	const grid: Pt[] = [{ x: 0, y: 0 }];
	for (let i = 1; i <= N; i++) {
		const a = heading((i - 0.5) / N);
		const p = grid[i - 1];
		grid.push({ x: p.x + (Math.cos(a) * L) / N, y: p.y + (Math.sin(a) * L) / N });
	}

	// The ribbon in 3D: at each point along it, the cross-section turns about
	// the centreline by the twist phase, then everything is drawn from a
	// slightly oblique view so a turning edge swings in front of the other.
	const frame = (u: number): Frame => {
		const f = Math.min(N, Math.max(0, u * N));
		const i = Math.min(N - 1, Math.floor(f));
		const k = f - i;
		const a = heading(u);
		return {
			u,
			c: { x: grid[i].x + (grid[i + 1].x - grid[i].x) * k, y: grid[i].y + (grid[i + 1].y - grid[i].y) * k },
			t: { x: Math.cos(a), y: Math.sin(a) },
			hw: width(u) / 2,
			...twistState(u),
		};
	};
	/** The point at `rho` across the cloth (−1 one edge, 1 the other), in 3D. */
	const point3 = (f: Frame, rho: number) => {
		const across = f.shift + f.face * rho;
		let side = across;
		let z = 0;
		if (f.turn > 0) {
			const d = across - f.pivot;
			side = f.pivot + d * Math.cos(f.turn);
			z = d * Math.sin(f.turn);
		}
		return { x: f.c.x - f.t.y * side * f.hw, y: f.c.y + f.t.x * side * f.hw, z: z * f.hw };
	};
	/** The same point as drawn: depth shows as an offset up and to the right. */
	const at = (f: Frame, rho: number): Pt3 => {
		const p = point3(f, rho);
		return { x: p.x + view.x * p.z, y: p.y + view.y * p.z, z: p.z };
	};
	/** Surface normal on the cloth's front side, from the shape itself. */
	const normalAt = (f: Frame, rho: number): number[] => {
		const du = 0.5 / N;
		const a = point3(frame(Math.max(0, f.u - du)), rho);
		const b = point3(frame(Math.min(1, f.u + du)), rho);
		const c = point3(f, rho - 0.02);
		const e = point3(f, rho + 0.02);
		const pu = [b.x - a.x, b.y - a.y, b.z - a.z];
		const pr = [e.x - c.x, e.y - c.y, e.z - c.z];
		return unit([pu[1] * pr[2] - pu[2] * pr[1], pu[2] * pr[0] - pu[0] * pr[2], pu[0] * pr[1] - pu[1] * pr[0]]);
	};

	// Colour: bands placed in widths back from the tip. Each boundary bows
	// toward the tip in the middle of the ribbon, and fades over `blend`.
	const bands = [...o.bands].sort((a, b) => b.fromTip - a.fromTip).map((b) => ({ ...b, rgb: toRgb(b.color) }));
	const baseColour = (u: number, rho: number): number[] => {
		const fromTip = ((1 - u) * L) / T + o.bandCurve * (1 - rho * rho);
		let c = bands[0]?.rgb ?? [255, 255, 255];
		for (let i = 1; i < bands.length; i++) {
			const edge = (bands[i - 1].fromTip + bands[i].fromTip) / 2;
			const half = Math.max(0.01, o.blend / 2);
			c = mix(c, bands[i].rgb, smooth((edge + half - fromTip) / (2 * half)));
		}
		return c;
	};
	// Lit from the upper left: the back face leans mauve, surfaces turning
	// from the light fall into shadow, and satin catches a sheen.
	const colourAt = (f: Frame, rho: number) => {
		let c = baseColour(f.u, rho);
		let n = normalAt(f, rho);
		if (dot(n, toViewer) < 0) {
			n = n.map((v) => -v);
			c = mix(c, BACK_TINT, 0.15);
		}
		const lit = Math.max(0, dot(n, LIGHT)) / LIGHT[2];
		c = lit < 1 ? mix(c, SHADOW, (1 - lit) * 0.4) : mix(c, WHITE, Math.min(1, lit - 1) * 0.5);
		const sheen = Math.max(0, Math.pow(Math.max(0, dot(n, HALF)), 24) - SHEEN0) / (1 - SHEEN0);
		return toHex(mix(c, WHITE, sheen * 0.6));
	};

	const steps = Array.from({ length: N + 1 }, (_, i) => i / N);
	const between = (a: number, b: number) => [a, ...steps.filter((u) => u > a && u < b), b];

	const parts: string[] = [];
	const all: Pt[] = [];
	const d = (pts: Pt[], close = true, track = true) => {
		if (track) all.push(...pts);
		return 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') + (close ? 'Z' : '');
	};
	const fill = (pts: Pt[], colour: string) => parts.push(`<path d="${d(pts)}" fill="${colour}" stroke="${colour}" stroke-width=".6"/>`);
	const line = (pts: Pt[], close = false) => {
		if (o.outline > 0)
			parts.push(
				`<path d="${d(pts, close)}" fill="none" stroke="${OUTLINE_COLOR}" stroke-width="${o.outline}" stroke-linecap="round" stroke-linejoin="round"/>`,
			);
	};

	// Rounded root: from one edge round the back to the other (ends excluded).
	const rootCap = (f: Frame): Pt[] => {
		const r = at(f, -1);
		const l = at(f, 1);
		const m = { x: (r.x + l.x) / 2, y: (r.y + l.y) / 2 };
		const out: Pt[] = [];
		for (let i = 1; i < 16; i++) {
			const al = (Math.PI * i) / 16;
			out.push({
				x: m.x + (r.x - m.x) * Math.cos(al) - f.t.x * f.hw * Math.sin(al) * 0.8,
				y: m.y + (r.y - m.y) * Math.cos(al) - f.t.y * f.hw * Math.sin(al) * 0.8,
			});
		}
		return out;
	};
	// Swallowtail: each prong carries on from its edge, rounds over in a soft
	// dome and sweeps back into the notch (ends excluded).
	const forkTip = (f: Frame): Pt[] => {
		const w = f.hw * 2;
		const l = at(f, 1);
		const r = at(f, -1);
		const notch = { x: (l.x + r.x) / 2 - f.t.x * o.fork * w, y: (l.y + r.y) / 2 - f.t.y * o.fork * w };
		const reach = w * (0.3 + 0.2 * o.fork);
		const lift = reach + o.fork * w;
		const out: Pt[] = [];
		const prong = (from: Pt, to: Pt, edge: Pt, first: boolean) => {
			const c1 = { x: edge.x + f.t.x * reach, y: edge.y + f.t.y * reach };
			const c2 = {
				x: notch.x + (edge.x - notch.x) * 0.3 + f.t.x * lift,
				y: notch.y + (edge.y - notch.y) * 0.3 + f.t.y * lift,
			};
			const [p1, p2] = first ? [c1, c2] : [c2, c1];
			for (let i = 1; i < 16; i++) {
				const q = i / 16;
				const m = 1 - q;
				out.push({
					x: m * m * m * from.x + 3 * m * m * q * p1.x + 3 * m * q * q * p2.x + q * q * q * to.x,
					y: m * m * m * from.y + 3 * m * m * q * p1.y + 3 * m * q * q * p2.y + q * q * q * to.y,
				});
			}
		};
		prong(l, notch, l, true);
		out.push(notch);
		prong(notch, r, r, false);
		return out;
	};

	const STRIPS = 6;
	const rhos = Array.from({ length: STRIPS + 1 }, (_, j) => -1 + (2 * j) / STRIPS);

	// Where band boundary `edge` (in widths from the tip) crosses the ribbon,
	// bowed toward the tip in the middle. Runs from `-extent` to `extent` across.
	const boundary = (edge: number, extent: number): Pt[] =>
		Array.from({ length: 17 }, (_, i) => {
			const rho = -extent + (2 * extent * i) / 16;
			const fromTip = edge - o.bandCurve * Math.max(0, 1 - rho * rho);
			return at(frame(Math.min(1, Math.max(0, 1 - (fromTip * T) / L))), rho);
		});

	// A stretch where the ribbon lies flat: one shape in the base colour, the
	// curved bands laid over it, softened and clipped to the ribbon, then the
	// outline. Lying flat, nothing in it overlaps, so no sorting is needed.
	const flat = (a: number, b: number) => {
		const fs = between(a, b).map(frame);
		const first = fs[0];
		const last = fs[fs.length - 1];
		const root = a <= 0 ? rootCap(first) : null;
		const tip = b >= 1 ? forkTip(last) : null;
		const left = fs.map((f) => at(f, 1));
		const right = fs.map((f) => at(f, -1));
		const shape = [...left, ...(tip ?? []), ...right.slice().reverse(), ...(root ?? [])];
		const back = frame((a + b) / 2).face < 0;
		const tone = (rgb: number[]) => toHex(back ? mix(rgb, BACK_TINT, 0.15) : rgb);

		const id = `${ID_PREFIX}${++uid}`;
		const shapeD = d(shape);
		let inner = `<path d="${shapeD}" fill="${tone(bands[0]?.rgb ?? WHITE)}"/>`;
		// Bands that reach into this stretch. Each band's shape runs from one
		// curved boundary to the next along both sides of the ribbon (a little
		// outside it), so it follows the ribbon round any bend; the last one
		// carries on past the tip.
		const reach = (fromTip: number) => Math.min(1, Math.max(0, 1 - (fromTip * T) / L));
		const SIDE = 1.3;
		const side = (u1: number, u2: number, rho: number) => between(u1, u2).map((u) => at(frame(u), rho));
		const overlays: string[] = [];
		for (let i = 1; i < bands.length; i++) {
			const start = (bands[i - 1].fromTip + bands[i].fromTip) / 2;
			const isLast = i + 1 >= bands.length;
			const end = isLast ? 0 : (bands[i].fromTip + bands[i + 1].fromTip) / 2;
			const uStart = reach(start);
			const uEnd = isLast ? 1 : reach(end);
			if (uStart - (o.bandCurve * T) / L > b || uEnd < a) continue;
			const pts: Pt[] = [...boundary(start, SIDE)];
			pts.push(...side(uStart, uEnd, SIDE));
			if (isLast) {
				const f = frame(1);
				pts.push(shift(at(f, SIDE), f.t, 3 * T), shift(at(f, -SIDE), f.t, 3 * T));
			} else pts.push(...boundary(end, SIDE).reverse());
			pts.push(...side(uStart, uEnd, -SIDE).reverse());
			overlays.push(`<path d="${d(pts, true, false)}" fill="${tone(bands[i].rgb)}"/>`);
		}
		const blur = o.blend * T * 0.18;
		let defs = `<clipPath id="${id}"><path d="${shapeD}"/></clipPath>`;
		if (overlays.length) {
			if (blur > 0.2) {
				defs += `<filter id="${id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${blur.toFixed(1)}"/></filter>`;
				inner += `<g filter="url(#${id}b)">${overlays.join('')}</g>`;
			} else inner += overlays.join('');
		}
		parts.push(`<defs>${defs}</defs><g clip-path="url(#${id})">${inner}</g>`);

		if (root && tip) line(shape, true);
		else if (tip) line([...left, ...tip, ...right.reverse()]);
		else if (root) line([...right.reverse(), ...root, ...left]);
		else {
			line(left);
			line(right);
		}
	};

	// A twist: small patches drawn back to front, so the edge swinging toward
	// the viewer covers the far side, each outer patch with its bit of outline.
	const twist = (a: number, b: number) => {
		const fs = between(a, b)
			.filter((_, i, arr) => i % 2 === 0 || i === arr.length - 1)
			.map(frame);
		const items: { z: number; i: number; pts: Pt3[]; colour: string; edge: Pt[] | null }[] = [];
		for (let i = 0; i < fs.length - 1; i++) {
			const fm = frame((fs[i].u + fs[i + 1].u) / 2);
			for (let j = 0; j < STRIPS; j++) {
				const pts = [at(fs[i], rhos[j]), at(fs[i + 1], rhos[j]), at(fs[i + 1], rhos[j + 1]), at(fs[i], rhos[j + 1])];
				const edge = j === 0 ? [pts[0], pts[1]] : j === STRIPS - 1 ? [pts[3], pts[2]] : null;
				items.push({ z: pts.reduce((s, p) => s + p.z, 0) / 4, i, pts, colour: colourAt(fm, (rhos[j] + rhos[j + 1]) / 2), edge });
			}
		}
		// The fold: where the cloth turns edge-on to the viewer, its surface
		// curves out of sight, and that line is outlined like an edge.
		const FOLD_SAMPLES = 16;
		const folds = fs.map((f) => {
			const out: number[] = [];
			let prev = 0;
			for (let j = 0; j <= FOLD_SAMPLES; j++) {
				const rho = -1 + (2 * j) / FOLD_SAMPLES;
				const g = dot(normalAt(f, rho), toViewer);
				if (j > 0 && Math.sign(g) !== Math.sign(prev) && g !== 0) {
					const r0 = rho - 2 / FOLD_SAMPLES;
					out.push(r0 + ((2 / FOLD_SAMPLES) * prev) / (prev - g));
				}
				prev = g;
			}
			return out;
		});
		for (let i = 0; i < fs.length - 1; i++) {
			for (const rho of folds[i]) {
				// Join to the nearest fold point on the next cross-section.
				let best: number | null = null;
				for (const r2 of folds[i + 1]) if (best === null || Math.abs(r2 - rho) < Math.abs(best - rho)) best = r2;
				if (best === null || Math.abs(best - rho) > 0.5) continue;
				const p1 = at(fs[i], rho);
				const p2 = at(fs[i + 1], best);
				items.push({ z: (p1.z + p2.z) / 2 + 0.02 * fs[i].hw, i, pts: [], colour: '', edge: [p1, p2] });
			}
		}

		items.sort((p, q) => p.z - q.z || p.i - q.i);
		for (const it of items) {
			if (it.pts.length) fill(it.pts, it.colour);
			if (it.edge) line(it.edge);
		}
	};

	// Flat stretches and twists in order along the ribbon, so where it
	// crosses itself the later part lies on top.
	const zones = centres
		.slice()
		.sort((p, q) => p - q)
		.map((c) => [Math.max(0, c - zone), Math.min(1, c + zone)] as const);
	let u0 = 0;
	for (const [za, zb] of zones) {
		if (za > u0) flat(u0, za);
		twist(Math.max(u0, za), zb);
		u0 = zb;
	}
	flat(u0, 1);

	const pad = o.outline / 2 + 1;
	const xs = all.map((p) => p.x);
	const ys = all.map((p) => p.y);
	const minX = Math.min(...xs);
	const minY = Math.min(...ys);
	return {
		markup: parts.join(''),
		bbox: { x: minX - pad, y: minY - pad, width: Math.max(...xs) - minX + 2 * pad, height: Math.max(...ys) - minY + 2 * pad },
	};
}

/** A complete, standalone SVG document for a ribbon. */
export function ribbonSvg(o: RibbonOptions, attrs = ''): string {
	const { markup, bbox } = ribbonGeometry(o);
	const vb = [bbox.x, bbox.y, bbox.width, bbox.height].map((n) => n.toFixed(1)).join(' ');
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${Math.round(bbox.width)}" height="${Math.round(bbox.height)}" ${attrs}>${markup}</svg>`;
}

function toRgb(hex: string): number[] {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!m) return [255, 255, 255];
	const n = parseInt(m[1], 16);
	return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(a: number[], b: number[], t: number): number[] {
	return a.map((v, i) => v + (b[i] - v) * t);
}

/** Rounded to steps of 3 so neighbouring slices of near-equal colour merge. */
function toHex(c: number[]): string {
	return '#' + c.map((v) => (Math.min(255, Math.round(v / 3) * 3) | 0).toString(16).padStart(2, '0')).join('');
}
