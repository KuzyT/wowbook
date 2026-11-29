# WOWBook design

WOWBook is a free audiobook player for WoW Forever and Retail. CurseForge ships the Lua addon, and GitHub Releases will ship the optional Electron / TypeScript companion for Windows and macOS. The existing MIT license applies to project code.

## Ownership of files

- `Interface/AddOns/WOWBook/` belongs to CurseForge. The companion finds it and checks it exists.
- One addon source tree and one companion serve both clients. The addon ships a TOC with the verified interface versions, initially 16001 and 120105. The companion can remember both installations and selects one active installation at a time. Each installation owns its library and SavedVariables, and prepared books retain the same UUID when copied across clients. CurseForge releases are tagged for both clients when both are verified.
- `Interface/AddOns/WOWBook_Library/` is the active library. It is a local data addon with a fixed TOC and a generated Lua catalog. WoW loads the catalog through its addon loader and plays OGG files directly from this folder. The catalog contains data, generated from validated manifests. Book titles and paths are serialized as literals.
- A prepared book is `Books/<uuid>/book.json`, `Audio/000000.ogg` etc., and optionally `cover.tga`. The versioned manifest contains the stable ID, title, optional author, segment bounds (seconds), and optional legacy offset. Prepared folders can be imported or exported as files. Export is optional. The companion offers recovery from ordered audio if metadata is missing; if it cannot recover the original ID, the user chooses whether to link the recovered book to its old bookmark. Keep a UUID on reimport and resolve duplicates explicitly.
- WOWBook saves a cursor per UUID in SavedVariables when WoW flushes them. The companion reads that file without executing Lua and writes incoming changes into the local data addon. The API key lives in the companion's protected storage. The companion accesses files and the optional Audiobookshelf API.

## Experience

- Choose books in game. Show title, cursor and total, a seek bar and media icons with tooltips. Minimap button and slash command reopen the window. Compact mode hides the cover. Two playable original demos are available in a fresh install and can be hidden independently.
- Read CatQuest when installed. Look for stable playback state in Spoken and supported native dialogue signals on the real Forever client. Expose each supported and available source as an independent checkbox, enabled by default. Resume only after all enabled sources stop and if the user still requests playback. No general audio detection.
- The companion provides a library view, settings, directory selection, import of a source folder (natural file order), prepared import/recovery, cover selection, and removal. FFmpeg decodes files into OGG segments (1–30 seconds, 5 by default). Seek and resume start on the nearest preceding segment. Cover priority is explicit selection, embedded art, then user-selected Audiobookshelf art. Files are staged and validated before being added to the catalog. Removing a prepared book leaves the source folder alone.
- Optional Audiobookshelf URL and token reveal mapping and Sync controls. Browse authorized libraries, offer likely matches using title, author and duration, and require a confirmed item per UUID. Sync one, all mapped, or periodically while the companion runs. Default is furthest position, scoped to the matched account, server and edition. The addon sees incoming positions on its next load. Support old WOWBook manifests, audio and saved progress where the UUID matches.

## Distribution choices

Electron avoids maintaining two GUI codebases and allows packaged runtime downloads. Bundle FFmpeg only after verifying its redistribution terms and including the necessary artifacts. Provide locked source builds and unsigned preview binaries if platform policy allows, then add Windows signing and macOS Developer ID and notarization separately if desired.

The smoke check on each client includes discovering a new `WOWBook_Library`, loading audio and covers from it, and updating the main addon through CurseForge with the library intact. Restart WoW after creating a library until the client's discovery behavior is confirmed.
