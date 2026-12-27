# Shared Game Lab cover art

The original SVG covers in `lab/covers/` are first-party artworks in one flat poster style: a three-stop sky, a large sun or moon disc, layered silhouettes, one central subject and the same dark corner shapes at the bottom. Right of Way set the style; the other six were redrawn to match it on Dec 22, 2026. None embeds, fetches, hotlinks or reproduces official Magic: The Gathering card images, frames, symbols or Scryfall artwork, or art from other games.

- **Hive Run** — a glowing alien swarm pouring out of a honeycomb hive mound under a green moon.
- **Stackbreaker** — a rising stack of plain spell cards with the top one shattering in violet light.
- **Mana Heist** — a stone vault door with five colored gem seals, swinging open on golden light.
- **GRAFTBOUND** — The Blank, with a grafted claw and wing and three reward cards above it, facing a horned enemy across an isometric tactical arena (`#tactical-arena`, `#enemy-threat`).
- **ARCHEMANCY** — five crystal towers firing at a line of invaders on a winding mountain road at sunset.
- **Mana Legends** — a commander raising a banner on a hill while two one-star creatures merge into a three-star champion.
- **Right of Way** — a fast train crossing a river below the Austin skyline.

Every cover uses a 960×540 view box, an `aria-label`, no images, scripts or external links. Mana Legends' older painted cover (`mana-legends/assets/firstlight-cover.webp`) stays in its folder but is no longer used by the catalog.

## Catalog URL and route preservation

The canonical Lab homepage is `/`, with the prior `/lab/` catalog retained for incoming links. Both catalog pages use the same text and cover illustrations; only their local asset references differ. The catalog's automated tests verify both entry pages stay synchronized.

- **Austin Below** — a generated, locally hosted WebP cover showing the Austin skyline and a mint metro below street level.
