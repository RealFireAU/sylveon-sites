# Sylveon Life

An unofficial Sylveon fan site built with [Astro](https://astro.build) and deployed to Cloudflare Workers as a static site.

One Worker serves all three custom domains, configured as `routes` with `custom_domain: true` in `wrangler.json`:

| Domain | Focus |
| :-- | :-- |
| [sylveon.life](https://sylveon.life) | Primary hub: facts, guides, news (canonical domain) |
| [sylveon.live](https://sylveon.live) | Streams, events and community happenings |
| [sylveon.love](https://sylveon.love) | Fan art, stories and appreciation posts |

Every domain serves the same build. A small script in `src/components/BaseHead.astro` swaps the site name and tagline to match the domain being visited; canonical URLs, the sitemap and RSS always point at `sylveon.life`. Domain names and taglines live in `src/consts.ts`.

The domains must be zones on the same Cloudflare account as the Worker; `npm run deploy` attaches them.

All page and post content is placeholder copy, marked as such, to be replaced before launch.

## Ribbons

Ribbons are drawn from parameters, not fixed artwork. `src/lib/ribbon.ts` models each ribbon as a lit 3D strip: length, thickness, root taper, tip flare, fork depth, twists (count, length, spacing), curl, bends, direction, outline, colour fade and band curve, plus a seed. The same seed always gives the same ribbon.

- `<Ribbon />` (`src/components/Ribbon.astro`) renders one as inline SVG at build time. Pass any option as a prop; add `random` to roll the rest from `seed`.
- `<BowRibbons />` is the bow with a pair of long ribbons trailing from its knot. They re-roll on every visit and when the bow is clicked. Their ranges are in `src/lib/bowRibbons.ts`.
- `/ribbons` is the ribbon maker: sliders, randomise (with locks), a bow preview, SVG download and the `<Ribbon>` props to paste.

The original artwork is in `public/images/brand/`.

### Rendered ribbons (Blender)

`scripts/ribbons/render.py` builds ribbons as real 3D strips in Blender 5.0 and renders them in a flat cartoon style with outlines. Each ribbon is described in `scripts/ribbons/ribbons.json`: a path through 3D space, its twists (where, how long, which edge it rolls over), plus thickness, taper, flare, fork, bands and camera tilt. Outlines follow the reference art: an edge's line stops a little short and tapers where it passes under a fold (`edgeGap`, `edgeTaper`), and folds get at most a short tapered stroke (`foldWidth`, `foldGap`, `foldTaper`; all in outline widths). From the repository root:

```bash
blender -b -P scripts/ribbons/render.py -- sample
```

This writes `public/images/ribbons/sample.png` and `scripts/ribbons/blend/sample.blend` (not committed), which opens in Blender to inspect or adjust the ribbon in 3D. Leave off the name to render every ribbon.

## Getting Started

This site started from Cloudflare's Astro blog starter template.

## 🚀 Project Structure

Astro looks for `.astro` or `.md` files in the `src/pages/` directory. Each page is exposed as a route based on its file name.

There's nothing special about `src/components/`, but that's where we like to put any Astro/React/Vue/Svelte/Preact components.

The `src/content/` directory contains "collections" of related Markdown and MDX documents. Use `getCollection()` to retrieve posts from `src/content/blog/`, and type-check your frontmatter using an optional schema. See [Astro's Content Collections docs](https://docs.astro.build/en/guides/content-collections/) to learn more.

Any static assets, like images, can be placed in the `public/` directory.

## 🧞 Commands

All commands are run from the root of the project, from a terminal:

| Command                           | Action                                           |
| :-------------------------------- | :----------------------------------------------- |
| `npm install`                     | Installs dependencies                            |
| `npm run dev`                     | Starts local dev server at `localhost:4321`      |
| `npm run build`                   | Build your production site to `./dist/`          |
| `npm run preview`                 | Preview your build locally, before deploying     |
| `npm run astro ...`               | Run CLI commands like `astro add`, `astro check` |
| `npm run astro -- --help`         | Get help using the Astro CLI                     |
| `npm run build && npm run deploy` | Deploy your production site to Cloudflare        |
| `npm wrangler tail`               | View real-time logs for all Workers              |

## 👀 Want to learn more?

Check out [our documentation](https://docs.astro.build) or jump into our [Discord server](https://astro.build/chat).

## Credit

This theme is based off of the lovely [Bear Blog](https://github.com/HermanMartinus/bearblog/).
