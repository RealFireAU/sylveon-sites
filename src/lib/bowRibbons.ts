/**
 * The bow with two long, twisting ribbons trailing from its knot. Each seed
 * gives a different pair; the home page renders seed 1 at build time and
 * re-rolls in the browser.
 */
import { randomRibbon, ribbonGeometry, rng, type RibbonRangeKey } from './ribbon';

/** Bow image size and where its knot sits, in the scene's units. Knot = (0, 0). */
export const BOW = { width: 300, height: 235, x: -139, y: -134 };

/** The scene's fixed frame, so re-rolling never shifts the page layout. */
export const SCENE = { x: -360, y: -140, width: 720, height: 640 };

type Ranges = Partial<Record<RibbonRangeKey, readonly [number, number]>>;

/** Ranges for ribbons hanging from the bow (the right-hand one; the left mirrors it). */
export const BOW_RIBBON_RANGES: Ranges = {
	length: [460, 680],
	thickness: [36, 48],
	twists: [1, 3.49],
	curl: [0.15, 0.55],
	waves: [0.8, 2.2],
	flare: [0.1, 0.45],
	fork: [0.35, 0.65],
	angle: [55, 85],
};

const SIDES: Ranges[] = [
	{ ...BOW_RIBBON_RANGES, angle: [95, 125] }, // left, trailing down and out
	{ ...BOW_RIBBON_RANGES }, // right
];

const MARGIN = 6;

/** SVG markup for both ribbons, root at the knot. */
export function bowRibbonsMarkup(seed: number): string {
	const r = rng(seed);
	return SIDES.map((ranges) => {
		// Try seeds until the ribbon fits the frame; keep the last try otherwise.
		let markup = '';
		for (let i = 0; i < 25; i++) {
			const g = ribbonGeometry(randomRibbon(Math.floor(r() * 2 ** 31), { outline: 4 }, ranges));
			markup = g.markup;
			const b = g.bbox;
			if (
				b.x > SCENE.x + MARGIN &&
				b.y > SCENE.y + MARGIN &&
				b.x + b.width < SCENE.x + SCENE.width - MARGIN &&
				b.y + b.height < SCENE.y + SCENE.height - MARGIN
			)
				break;
		}
		return `<g>${markup}</g>`;
	}).join('');
}
