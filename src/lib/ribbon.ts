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
	twistLength: 3.5,
	twistJitter: 0.4,
	curl: 0.45,
	waves: 0.7,
	flare: 0.3,
	fork: 0.42,
	angle: 0,
	outline: 2.5,
	seed: 1,
	bands: SYLVEON_BANDS,
	blend: 0.3,
};

/** Ranges the randomiser and the ribbon maker's sliders use: [min, max, step]. */
export const RIBBON_RANGES = {
	length: [150, 1200, 10],
	thickness: [10, 120, 1],
	twists: [0, 5, 1],
	twistLength: [1.5, 7, 0.1],
	twistJitter: [0, 0.9, 0.05],
	curl: [0, 1, 0.01],
	waves: [0.3, 3, 0.05],
	flare: [0, 0.8, 0.05],
	fork: [0, 0.9, 0.05],
	angle: [-180, 180, 1],
	outline: [0, 8, 0.25],
	blend: [0, 2, 0.05],
} as const satisfies Partial<Record<keyof RibbonOptions, readonly [number, number, number]>>;

export type RibbonRangeKey = keyof typeof RIBBON_RANGES;
type Ranges = Partial<Record<RibbonRangeKey, readonly [number, number]>>;

/** Narrower ranges for random ribbons: what looks good, rather than all that's possible. */
const RANDOM_RANGES: Ranges = {
	thickness: [28, 64],
	twists: [0, 2.49],
	twistLength: [2.8, 4.8],
	curl: [0.2, 0.65],
	waves: [0.35, 0.95],
	flare: [0.2, 0.45],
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

interface Sample {
	u: number;
	c: Pt;
	/** Unit tangent and normal. */
	t: Pt;
	n: Pt;
	/** Signed half-width across the ribbon: its sign says which face shows. */
	h: number;
	/** Half-width foreshortened along the ribbon, so a twist turns on a slant. */
	k: number;
	/** cos of the twist phase: 1 or −1 lying flat, 0 edge-on. */
	cos: number;
}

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
	const width = (u: number) => T * (1 + o.flare * smooth((u - flareStart) / (1 - flareStart || 1)));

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
	// keep clear of both ends, and twistJitter shuffles where each one falls.
	const zoneHalf = (Math.max(0.5, o.twistLength) * T) / 2 / L;
	const usable = [0.08, flareStart - zoneHalf];
	const maxTwists = Math.max(0, Math.floor((usable[1] - usable[0]) / (2 * zoneHalf * 1.1)));
	const twists = Math.max(0, Math.min(maxTwists, Math.round(o.twists)));
	const spacing = (usable[1] - usable[0]) / Math.max(1, twists);
	const zone = Math.min(zoneHalf, spacing * 0.48);
	const centres = Array.from({ length: twists }, (_, k) => {
		const even = usable[0] + spacing * (k + 0.5);
		return even + (r() - 0.5) * o.twistJitter * Math.max(0, spacing - 2 * zone);
	});
	const phase = (u: number) => {
		let p = 0;
		for (const c of centres) p += smooth((u - c + zone) / (2 * zone));
		return Math.PI * p;
	};

	// How far a twist turns on a slant. Tight twists would fold back past
	// themselves, so the slant shrinks to fit.
	let slant = 0.5;
	for (let i = 0; i < 200; i++) {
		const u = i / 200;
		const rate = Math.abs(phase(u + 0.0025) - phase(u)) / (0.0025 * L);
		slant = Math.min(slant, 0.45 / Math.max(1e-6, rate * (width(u) / 2)));
	}

	// Integrate the centreline on a fine grid.
	const N = Math.max(80, Math.ceil(L / 2.5));
	const grid: Pt[] = [{ x: 0, y: 0 }];
	for (let i = 1; i <= N; i++) {
		const a = heading((i - 0.5) / N);
		const p = grid[i - 1];
		grid.push({ x: p.x + (Math.cos(a) * L) / N, y: p.y + (Math.sin(a) * L) / N });
	}
	const sample = (u: number): Sample => {
		const f = Math.min(N, Math.max(0, u * N));
		const i = Math.min(N - 1, Math.floor(f));
		const k = f - i;
		const c = { x: grid[i].x + (grid[i + 1].x - grid[i].x) * k, y: grid[i].y + (grid[i + 1].y - grid[i].y) * k };
		const a = heading(u);
		const t = { x: Math.cos(a), y: Math.sin(a) };
		const ph = phase(u);
		const cos = Math.cos(ph);
		const w = width(u) / 2;
		return { u, c, t, n: { x: -t.y, y: t.x }, h: w * cos, k: w * slant * Math.sin(ph), cos };
	};

	// Pinch points, where the ribbon is edge-on: the phase crosses (k + ½)π.
	const pinches = centres.slice().sort((a, b) => a - b);

	const left = (p: Sample) => ({ x: p.c.x + p.n.x * p.h + p.t.x * p.k, y: p.c.y + p.n.y * p.h + p.t.y * p.k });
	const right = (p: Sample) => ({ x: p.c.x - p.n.x * p.h - p.t.x * p.k, y: p.c.y - p.n.y * p.h - p.t.y * p.k });

	const steps = Array.from({ length: N + 1 }, (_, i) => i / N);
	const between = (a: number, b: number) => [a, ...steps.filter((u) => u > a && u < b), b];

	// Polygon for the stretch [a, b], with the rounded root and the forked tip
	// added when the stretch reaches an end.
	const polygon = (a: number, b: number): Pt[] => {
		const ss = between(a, b).map(sample);
		const pts: Pt[] = ss.map(left);
		if (b >= 1) {
			// Swallowtail: each prong carries on from its edge, rounds over and
			// sweeps back into the notch, so the tips are soft, not spiky.
			const e = ss[ss.length - 1];
			const w = Math.abs(e.h) * 2;
			const notch = { x: e.c.x - e.t.x * o.fork * w, y: e.c.y - e.t.y * o.fork * w };
			const reach = w * (0.3 + 0.2 * o.fork);
			// A cubic from the edge's end to the notch: both handles sit ahead of
			// the ribbon, so each prong rounds over in a soft dome.
			const prong = (from: Pt, to: Pt, out: boolean) => {
				const edge = out ? from : to;
				const c1 = { x: edge.x + e.t.x * reach, y: edge.y + e.t.y * reach };
				const lift = reach + o.fork * w;
				const c2 = {
					x: notch.x + (edge.x - notch.x) * 0.3 + e.t.x * lift,
					y: notch.y + (edge.y - notch.y) * 0.3 + e.t.y * lift,
				};
				const [p1, p2] = out ? [c1, c2] : [c2, c1];
				for (let i = 1; i < 16; i++) {
					const q = i / 16;
					const m = 1 - q;
					pts.push({
						x: m * m * m * from.x + 3 * m * m * q * p1.x + 3 * m * q * q * p2.x + q * q * q * to.x,
						y: m * m * m * from.y + 3 * m * m * q * p1.y + 3 * m * q * q * p2.y + q * q * q * to.y,
					});
				}
			};
			prong(left(e), notch, true);
			pts.push(notch);
			prong(notch, right(e), false);
		}
		for (let i = ss.length - 1; i >= 0; i--) pts.push(right(ss[i]));
		if (a <= 0) {
			const s0 = ss[0];
			const rad = Math.abs(s0.h);
			for (let i = 1; i < 16; i++) {
				const al = (Math.PI * i) / 16;
				pts.push({
					x: s0.c.x - s0.n.x * s0.h * Math.cos(al) - s0.t.x * rad * Math.sin(al) * 0.8,
					y: s0.c.y - s0.n.y * s0.h * Math.cos(al) - s0.t.y * rad * Math.sin(al) * 0.8,
				});
			}
		}
		return pts;
	};
	const d = (pts: Pt[]) => 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') + 'Z';

	// Colour along the ribbon: bands placed in widths back from the tip, each
	// fading into the next over `blend` widths.
	const bands = [...o.bands].sort((a, b) => b.fromTip - a.fromTip).map((b) => ({ ...b, rgb: toRgb(b.color) }));
	const baseColour = (u: number): number[] => {
		const fromTip = ((1 - u) * L) / T;
		let c = bands[0]?.rgb ?? [255, 255, 255];
		for (let i = 1; i < bands.length; i++) {
			const edge = (bands[i - 1].fromTip + bands[i].fromTip) / 2;
			const half = Math.max(0.01, o.blend / 2);
			c = mix(c, bands[i].rgb, smooth((edge + half - fromTip) / (2 * half)));
		}
		return c;
	};
	// The back face leans mauve; any part turning away from the viewer is
	// shaded a little, so a twist reads as a curved surface.
	const colour = (s: Sample) => {
		let c = baseColour(s.u);
		if (s.cos < 0) c = mix(c, BACK_TINT, 0.2);
		c = mix(c, BACK_TINT, 0.4 * (1 - Math.abs(s.cos)));
		return toHex(c);
	};

	// One lobe per stretch between pinches; drawn root first so later lobes
	// lie on top where the ribbon crosses itself. Inside a lobe, the fill is
	// cut into slices of one colour each, merged where neighbours match.
	const cuts = [0, ...pinches, 1];
	const parts: string[] = [];
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (let i = 0; i < cuts.length - 1; i++) {
		const a = cuts[i];
		const b = cuts[i + 1];
		const us = between(a, b);
		const fills: string[] = [];
		let start = us[0];
		let current = colour(sample((us[0] + us[1]) / 2));
		for (let j = 1; j < us.length; j++) {
			const next = j < us.length - 1 ? colour(sample((us[j] + us[j + 1]) / 2)) : null;
			if (next !== current) {
				// Each slice reaches a hair into the next, so no seam shows.
				const end = j < us.length - 1 ? Math.min(b, us[j] + 0.25 / N) : us[j];
				fills.push(`<path d="${d(polygon(start, end))}" fill="${current}"/>`);
				start = us[j];
				if (next) current = next;
			}
		}
		const outline = polygon(a, b);
		for (const p of outline) {
			minX = Math.min(minX, p.x);
			minY = Math.min(minY, p.y);
			maxX = Math.max(maxX, p.x);
			maxY = Math.max(maxY, p.y);
		}
		parts.push(`<g>${fills.join('')}</g>`);
		if (o.outline > 0)
			parts.push(
				`<path d="${d(outline)}" fill="none" stroke="${OUTLINE_COLOR}" stroke-width="${o.outline}" stroke-linejoin="round" stroke-linecap="round"/>`,
			);
	}
	const pad = o.outline / 2 + 1;
	return {
		markup: parts.join(''),
		bbox: { x: minX - pad, y: minY - pad, width: maxX - minX + 2 * pad, height: maxY - minY + 2 * pad },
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
