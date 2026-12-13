// Place any global data in this file.
// You can import this data from anywhere in your site by using the `import` keyword.

export const SITE_TITLE = "Sylveon Life";
export const SITE_DESCRIPTION =
	"An unofficial fan site celebrating Sylveon, the Intertwining Pokémon: facts, guides, fan art and community.";

/** The primary domain. Canonical URLs, the sitemap and RSS all point here. */
export const PRIMARY_DOMAIN = "sylveon.life";

/** Every custom domain this Worker answers on, with the vibe each one has. */
export const DOMAINS = [
	{
		host: "sylveon.life",
		name: "Sylveon Life",
		tagline: "Everything about living the ribbon life.",
		emoji: "🎀",
	},
	{
		host: "sylveon.live",
		name: "Sylveon Live",
		tagline: "Streams, events and community happenings.",
		emoji: "✨",
	},
	{
		host: "sylveon.love",
		name: "Sylveon Love",
		tagline: "Fan art, stories and appreciation posts.",
		emoji: "💖",
	},
] as const;

export const DISCLAIMER =
	"Sylveon Life is an unofficial, non-commercial fan site. It is not affiliated with, endorsed by or sponsored by Nintendo, Game Freak, Creatures Inc. or The Pokémon Company. Pokémon and Sylveon are trademarks of their respective owners.";
