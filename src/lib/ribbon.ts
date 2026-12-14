/**
 * Procedural Sylveon-style ribbons.
 *
 * A ribbon is a strip of cloth drawn along a wandering centreline. Its
 * colour bands (white → pink → blue → light blue, as in
 * public/images/brand/ribbon-tip.svg) run across it, and each twist pinches
 * it to a point where it flips over and shows its slightly darker back face.
 * The same seed always gives the same ribbon, so a page can render one at
 * build time and re-roll it in the browser.
 */

export interface RibbonBand {
	/** Where the band starts, as a fraction of the length (0 = root, 1 = tip). */
	at: number;
	color: string;
}

export interface RibbonOptions {
	/** Length along the centreline, in px. */
	length: number;
	/** Width of the ribbon at its root, in px. */
	thickness: number;
	/** How many times the ribbon twists over (each twist is one pinch). */
	twists: number;
	/** 0–1: how unevenly the twists are spaced along the ribbon. */
	twistJitter: number;
	/** 0–1: how far the centreline wanders from a straight line. */
	curl: number;
	/** How many bends the centreline makes, roughly. */
	waves: number;
	/** Width growth from root to tip: 0 = even, 0.5 = tip is 50% wider. */
	flare: number;
	/** Depth of the swallowtail notch at the tip, as a fraction of its width. 0 = square end. */
	fork: number;
	/** Direction the ribbon leaves its root, in degrees (0 = right, 90 = down). */
	angle: number;
	/** Outline width in px. 0 = none. */
	outline: number;
	/** Random seed: same seed, same ribbon. */
	seed: number;
	/** Colour bands, root first. */
	bands: RibbonBand[];
}

export const SYLVEON_BANDS: RibbonBand[] = [
	{ at: 0, color: '#fcfdff' },
	{ at: 0.36, color: '#e8a0af' },
	{ at: 0.52, color: '#6e91cb' },
	{ at: 0.64, color: '#bde0f4' },
];

export const OUTLINE_COLOR = '#1f1f21';

export const DEFAULT_RIBBON: RibbonOptions = {
	length: 420,
	thickness: 60,
	twists: 1,
	twistJitter: 0.4,
	curl: 0.35,
	waves: 1.5,
	flare: 0.25,
	fork: 0.45,
	angle: 0,
	outline: 5,
	seed: 1,
	bands: SYLVEON_BANDS,
};

/** Ranges the randomiser and the playground sliders use. */
export const RIBBON_RANGES = {
	length: [120, 900, 10],
	thickness: [12, 140, 1],
	twists: [0, 6, 1],
	twistJitter: [0, 0.9, 0.05],
	curl: [0, 1, 0.01],
	waves: [0.5, 4, 0.1],
	flare: [-0.3, 1, 0.05],
	fork: [0, 1, 0.05],
	angle: [-180, 180, 1],
	outline: [0, 12, 0.5],
} as const satisfies Partial<Record<keyof RibbonOptions, readonly [number, number, number]>>;

export type RibbonRangeKey = keyof typeof RIBBON_RANGES;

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

/**
 * Random options within sensible bounds. Anything in `fixed` is kept as given;
 * `ranges` narrows the range for any key.
 */
export function randomRibbon(
	seed: number,
	fixed: Partial<RibbonOptions> = {},
	ranges: Partial<Record<RibbonRangeKey, readonly [number, number]>> = {},
): RibbonOptions {
	const r = rng(seed ^ 0x9e3779b9);
	const pick = (k: RibbonRangeKey, lo?: number, hi?: number) => {
		const [a, b] = ranges[k] ?? [lo ?? RIBBON_RANGES[k][0], hi ?? RIBBON_RANGES[k][1]];
		return a + (b - a) * r();
	};
	const opts: RibbonOptions = {
		...DEFAULT_RIBBON,
		thickness: Math.round(pick('thickness', 30, 80)),
		length: 0,
		twists: Math.round(pick('twists', 0, 3.49)),
		twistJitter: round2(pick('twistJitter')),
		curl: round2(pick('curl', 0.1, 0.55)),
		waves: round2(pick('waves', 0.8, 2.5)),
		flare: round2(pick('flare', 0, 0.5)),
		fork: round2(pick('fork', 0.25, 0.7)),
		angle: Math.round(pick('angle')),
		seed,
	};
	// Long enough to look like a ribbon rather than a sweet wrapper.
	const t = fixed.thickness ?? opts.thickness;
	opts.length = Math.round(Math.max(t * 5, pick('length', 240, 700)));
	return { ...opts, ...fixed, seed: fixed.seed ?? seed };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

interface Pt {
	x: number;
	y: number;
}

interface Sample {
	s: number;
	c: Pt;
	/** Unit tangent and normal. */
	t: Pt;
	n: Pt;
	/** Signed half-width across the ribbon: its sign says which face shows. */
	h: number;
	/** Half-width foreshortened along the ribbon, so a twist folds on a slant. */
	k: number;
}

export interface RibbonGeometry {
	/** SVG markup for the ribbon, root at (0, 0). */
	markup: string;
	/** Bounding box in the same coordinates, outline included. */
	bbox: { x: number; y: number; width: number; height: number };
}

/** Build the ribbon's shapes, root at the origin. */
export function ribbonGeometry(o: RibbonOptions): RibbonGeometry {
	const r = rng(o.seed);
	const L = Math.max(10, o.length);
	// Each twisted section should be at least ~1.2× as long as the ribbon is
	// wide, or it reads as a knot rather than a twist.
	const maxTwists = Math.floor((0.8 * L) / (1.2 * o.thickness * (1 + Math.max(0, o.flare) / 2)));
	const twists = Math.max(0, Math.min(maxTwists, Math.round(o.twists)));

	// Centreline heading: the start angle plus a few sine waves with random
	// frequency and phase, so every seed bends its own way.
	const waves = Array.from({ length: 3 }, (_, i) => ({
		amp: (i === 0 ? 1 : 0.3 / i) * (0.6 + 0.8 * r()),
		freq: Math.max(0.25, o.waves * (0.6 + 0.8 * r()) * (i + 1) * 0.7),
		phase: r() * Math.PI * 2,
	}));
	const ampSum = waves.reduce((a, w) => a + w.amp, 0);
	const wobble = (u: number) => {
		let v = 0;
		for (const w of waves) v += w.amp * (Math.sin(2 * Math.PI * w.freq * u + w.phase) - Math.sin(w.phase));
		return (o.curl * (Math.PI / 1.6) * v) / ampSum;
	};
	const width = (u: number) => o.thickness * (1 + o.flare * u);
	// A bend tighter than the ribbon's half-width folds its inner edge back on
	// itself, so cap the curvature: scale the wobble down until it fits.
	let bendScale = 1;
	for (let i = 0; i < 200; i++) {
		const u = i / 200;
		const turn = Math.abs(wobble(u + 0.0025) - wobble(u)) / (0.0025 * L);
		bendScale = Math.min(bendScale, 0.75 / Math.max(1e-6, turn * (width(u) / 2)));
	}
	const heading = (u: number) => (o.angle * Math.PI) / 180 + bendScale * wobble(u);

	// Twist phase. A ribbon lies flat most of the way and turns over in
	// short stretches, so the phase is a staircase: it holds at kπ, then
	// rises by π over a twist zone about two widths long. Twists stay off
	// the first and last tenth so both ends lie flat, and twistJitter
	// shuffles where along the ribbon each one falls.
	const spacing = 0.8 / Math.max(1, twists);
	const zone = Math.min(o.thickness / L, spacing * 0.45);
	const centres = Array.from({ length: twists }, (_, k) => {
		const even = 0.1 + spacing * (k + 0.5);
		return even + (r() - 0.5) * o.twistJitter * (spacing - 2 * zone);
	});
	const ease = (v: number) => {
		const x = Math.min(1, Math.max(0, v));
		return x * x * (3 - 2 * x);
	};
	const phase = (u: number) => {
		let p = 0;
		for (const c of centres) p += ease((u - c + zone) / (2 * zone));
		return Math.PI * p;
	};

	// How far a twist folds on a slant. Packed tightly, a slanted fold would
	// run backwards past its neighbour, so tighter twists fold straighter.
	let slant = 0.55;
	for (let i = 0; i < 200; i++) {
		const u = i / 200;
		const rate = Math.abs(phase(u + 0.0025) - phase(u)) / (0.0025 * L);
		slant = Math.min(slant, 0.5 / Math.max(1e-6, rate * (width(u) / 2)));
	}

	// Integrate the centreline on a fine grid.
	const N = Math.max(60, Math.ceil(L / 3));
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
		const cs = Math.cos(ph);
		const h = (width(u) / 2) * cs;
		return { s: u, c, t, n: { x: -t.y, y: t.x }, h, k: (width(u) / 2) * slant * Math.sin(ph) };
	};

	// Pinch points: where the phase crosses (k + ½)π. Found by bisection.
	const pinches: number[] = [];
	for (let k = 0; k < twists; k++) {
		const target = Math.PI * (k + 0.5);
		let lo = 0;
		let hi = 1;
		for (let i = 0; i < 40; i++) {
			const mid = (lo + hi) / 2;
			if (phase(mid) < target) lo = mid;
			else hi = mid;
		}
		pinches.push((lo + hi) / 2);
	}
	const bands = [...o.bands].sort((a, b) => a.at - b.at);
	const bandCuts = bands.map((b) => b.at).filter((a) => a > 0 && a < 1);

	const steps = Array.from({ length: N + 1 }, (_, i) => i / N);
	const between = (a: number, b: number) => [a, ...steps.filter((u) => u > a && u < b), b];

	const left = (p: Sample) => ({ x: p.c.x + p.n.x * p.h + p.t.x * p.k, y: p.c.y + p.n.y * p.h + p.t.y * p.k });
	const right = (p: Sample) => ({ x: p.c.x - p.n.x * p.h - p.t.x * p.k, y: p.c.y - p.n.y * p.h - p.t.y * p.k });

	// Polygon for the stretch [a, b], with the rounded root cap and the forked
	// tip added when the stretch reaches an end.
	const polygon = (a: number, b: number): Pt[] => {
		const ss = between(a, b).map(sample);
		const pts: Pt[] = ss.map(left);
		if (b >= 1) {
			const e = ss[ss.length - 1];
			const w = Math.abs(e.h) * 2;
			pts.push({ x: e.c.x - e.t.x * o.fork * w, y: e.c.y - e.t.y * o.fork * w });
		}
		for (let i = ss.length - 1; i >= 0; i--) pts.push(right(ss[i]));
		if (a <= 0) {
			const s0 = ss[0];
			const rad = Math.abs(s0.h);
			for (let i = 1; i < 16; i++) {
				const al = (Math.PI * i) / 16;
				pts.push({
					x: s0.c.x - s0.n.x * s0.h * Math.cos(al) - s0.t.x * rad * Math.sin(al),
					y: s0.c.y - s0.n.y * s0.h * Math.cos(al) - s0.t.y * rad * Math.sin(al),
				});
			}
		}
		return pts;
	};

	const d = (pts: Pt[]) => 'M' + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') + 'Z';

	const colorAt = (u: number) => {
		let c = bands[0]?.color ?? '#fff';
		for (const b of bands) if (u >= b.at) c = b.color;
		return c;
	};

	// One lobe per stretch between pinches; drawn root first so later lobes
	// lie on top where the ribbon crosses itself.
	const cuts = [0, ...pinches, 1];
	const parts: string[] = [];
	let minX = Infinity;
	let minY = Infinity;
	let maxX = -Infinity;
	let maxY = -Infinity;
	for (let i = 0; i < cuts.length - 1; i++) {
		const a = cuts[i];
		const b = cuts[i + 1];
		const back = Math.cos(phase((a + b) / 2)) < 0;
		const inner = [a, ...bandCuts.filter((c) => c > a && c < b), b];
		const fills: string[] = [];
		for (let j = 0; j < inner.length - 1; j++) {
			const color = colorAt((inner[j] + inner[j + 1]) / 2);
			fills.push(`<path d="${d(polygon(inner[j], inner[j + 1]))}" fill="${back ? backFace(color) : color}"/>`);
		}
		const outline = polygon(a, b);
		for (const p of outline) {
			minX = Math.min(minX, p.x);
			minY = Math.min(minY, p.y);
			maxX = Math.max(maxX, p.x);
			maxY = Math.max(maxY, p.y);
		}
		// The bands touch edge to edge; a hairline stroke in the same colour
		// hides the antialiasing seam between them.
		parts.push(
			`<g stroke-width="0.6" stroke-linejoin="round">${fills.map((f) => f.replace(/fill="([^"]+)"/, 'fill="$1" stroke="$1"')).join('')}</g>`,
		);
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

/** The back of the cloth: the same colour, a little darker and cooler. */
function backFace(hex: string) {
	const m = /^#?([0-9a-f]{6})$/i.exec(hex);
	if (!m) return hex;
	const n = parseInt(m[1], 16);
	const shadow = [168, 150, 196];
	const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v * 0.78 + shadow[i] * 0.22) - 6);
	return '#' + c.map((v) => Math.max(0, v).toString(16).padStart(2, '0')).join('');
}
