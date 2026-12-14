/**
 * The bow with two long ribbons sweeping out from its knot. Each seed
 * gives a different pair; the home page renders seed 1 at build time and
 * re-rolls in the browser.
 */
import { randomRibbon, ribbonGeometry, rng, type RibbonRangeKey } from './ribbon';

/** Bow image size and where its knot sits, in the scene's units. Knot = (0, 0). */
export const BOW = { width: 300, height: 235, x: -139, y: -134 };

/** The scene's fixed frame, so re-rolling never shifts the page layout. */
export const SCENE = { x: -620, y: -300, width: 1240, height: 780 };

type Ranges = Partial<Record<RibbonRangeKey, readonly [number, number]>>;

/** Ranges for ribbons hanging from the bow (the right-hand one; the left mirrors it). */
export const BOW_RIBBON_RANGES: Ranges = {
	length: [520, 820],
	thickness: [48, 62],
	twists: [0.5, 2.49],
	twistLength: [5.5, 8],
	curl: [0.3, 0.7],
	waves: [0.35, 0.9],
	flare: [0.25, 0.45],
	taper: [0.3, 0.45],
	fork: [0.32, 0.48],
	angle: [10, 80],
};

const SIDES: Ranges[] = [
	{ ...BOW_RIBBON_RANGES, angle: [100, 170] }, // left, sweeping out
	{ ...BOW_RIBBON_RANGES }, // right
];

const MARGIN = 6;

/** SVG markup for both ribbons, root at the knot. */
export function bowRibbonsMarkup(seed: number): string {
	const r = rng(seed);
	return SIDES.map((ranges, side) => {
		// Try seeds until the ribbon fits the frame; keep the last try otherwise.
		let markup = '';
		for (let i = 0; i < 40; i++) {
			const g = ribbonGeometry(randomRibbon(Math.floor(r() * 2 ** 31), { outline: 3.5 }, ranges));
			markup = g.markup;
			const b = g.bbox;
			// Each ribbon keeps mostly to its own side, so the pair doesn't tangle.
			const centre = b.x + b.width / 2;
			const ownSide = side === 0 ? centre < -BOW.width / 4 : centre > BOW.width / 4;
			if (
				ownSide &&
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
