# WOWBook

A local audiobook player for World of Warcraft: Forever and Retail. The game addon plays prepared books. The Windows and macOS companion manages prepared files and will exchange saved bookmarks with Audiobookshelf.

## Development

- `addon/WOWBook/` — the addon distributed through CurseForge.
- `companion/` — the Electron companion.
- [Design](docs/superpowers/specs/2026-11-26-wowbook-design.md) and [implementation plan](docs/superpowers/plans/2026-11-26-wowbook.md).

The companion locates `Interface/AddOns/WOWBook_Library` next to the installed addon. Forever and Retail each read from the library in their installation. An exported copy can be kept anywhere and reattached in either version without re-encoding. Keep a copy before reinstalling or moving the game.

## Status

Development checkout. In-game verification on Forever and Retail, and release packages, are tracked in the implementation plan.

For the companion, install Node.js 24 LTS and FFmpeg with Ogg Vorbis support on your PATH. Run `npm ci` and `npm start` in `companion/`. The first development version can remember each installation and prepare audio from source folders. Restart WoW after the first import to discover the local data addon.

Demo recordings made with `tools/dev-demos.ps1` are for local development. Public packages will use recordings cleared for redistribution.
