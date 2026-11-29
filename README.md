# WOWBook

**English** · [Русский](README.ru.md)

<img src="assets/wowbook-curseforge.png" width="96" height="96" alt="WOWBook logo">

Listen to audiobooks in World of Warcraft. WOWBook plays prepared audio through WoW and keeps a separate bookmark for each book. It can pause for CatQuest narration and native Talking Head dialogue.

**First beta:** WoW Forever 1.60.1 is the target. Retail 12.1.5 is declared in the add-on manifest and remains experimental.

## Get started

1. Close WoW, then install the add-on through CurseForge when available, or extract the release ZIP into your client's `Interface/AddOns/` folder. The result should be `Interface/AddOns/WOWBook/WOWBook.toc`.
2. Start WoW. Click the round book icon by the minimap or type `/wowbook`.
3. Click the book icon beside the gear to pick one of the two included English demo stories. Start playback. The demos work on their own.

The player uses Russian on Russian WoW clients and English on other clients. The gear menu has compact mode, dark and parchment themes, automatic pause options, and playback at login. Playback at login is off by default. Drag the panel by an empty area, or drag its minimap icon around the rim. WOWBook saves their positions and your bookmarks when WoW reloads its UI or exits normally.

## Import your books

You can use the optional companion or [prepare the files yourself](#add-a-book-without-the-companion).

The companion supports English and Russian. It starts in Russian on Russian systems and English elsewhere. You can change the language in **Settings**. On Windows x64, run the `WOWBook-Setup-…-x64.exe` installer, then open **WOWBook** from the Start menu. The installer contains the application runtime. For audio import and cover conversion, keep FFmpeg with Ogg Vorbis support on your PATH. The installed app uses the same settings as the source version. [GitHub Releases](https://github.com/KuzyT/wowbook/releases)

1. Click **Choose folder** and select the installed `WOWBook` folder for the WoW client you use.
2. Set the segment length from 1 to 30 seconds. The default is 5 seconds. Click **Add audiobook** and select the book's main folder. Audio in nested folders is included. Numbered names are sorted numerically, so Part 2 comes before Part 10.
3. Restart WoW after the first import so the client can discover the new `WOWBook_Library` add-on folder. Use `/reload` to load later library updates.

The companion prepares files in `Interface/AddOns/WOWBook_Library`, next to WOWBook. Each game installation has its own library. In the companion, **Configure** beside a book lets you rename it and change its cover. Import can use a cover image in the source directory or embedded art.

### Run from source

The companion is designed for Windows and macOS. The macOS build still needs a smoke test.

Install Node.js 24 LTS and put FFmpeg on your PATH. The FFmpeg build must support the Ogg Vorbis encoder (`libvorbis`). Run these commands from the repository root.

```sh
cd companion
npm ci
npm start
```

On Windows, build the installer from `companion/` with `npm ci` and `npm run package:win`. The installer is written to `companion/out/`.

## Add a book without the companion

Fully exit WoW. In the game's `Interface/AddOns/` folder, create `WOWBook_Library` alongside `WOWBook`. Give each book a unique ID of 32 lowercase hexadecimal characters (digits and letters `a` to `f`). A UUID without hyphens works. Use the same ID in the folder and the catalog. Keep it when updating the book so your bookmark still applies.

Create `WOWBook_Library/Books/<id>/Audio/`, replacing `<id>` with the book's ID and export short Ogg Vorbis clips in playback order as `000000.ogg`, `000001.ogg`, `000002.ogg`, and so on. If the book spans several MP3s, arrange the chapters in order in an audio editor and export one WAV first. For example, with FFmpeg installed, run this command from the book's ID folder containing the empty `Audio` folder. Replace `book.wav` with the path to your source audio.

```sh
ffmpeg -i "book.wav" -map 0:a:0 -map_metadata -1 -ac 1 -ar 24000 -c:a libvorbis -q:a 4 -f segment -segment_time 5 -segment_start_number 0 -reset_timestamps 1 -segment_list segments.csv "Audio/%06d.ogg"
```

Create `WOWBook_Library/WOWBook_Library.toc` as a plain-text file with these contents.

```text
## Interface: 16001, 120105
## Title: WOWBook Library (local data)
## Dependencies: WOWBook
## LoadOnDemand: 1

Books.lua
```

Create `WOWBook_Library/Books.lua` as UTF-8 text. This example has three clips under `WOWBook_Library/Books/7b0e4d17fba3454d982e41a7e56ec491/Audio/`.

```lua
WOWBook_RegisterLibrary(1, {
    { id = "7b0e4d17fba3454d982e41a7e56ec491", title = "My audiobook", bounds = { 0, 5.008, 10.000, 12.510667 } },
})
```

Start `bounds` with `0`, then add the cumulative end time in seconds of every clip. With the command above, copy the **third** column from each row of `segments.csv` in order. Use decimal points and keep the fractional times, including the last one. Replace the example title and ID with your own. If `Books.lua` already exists, append the new entry inside the existing table. To add a cover, put `cover.tga` beside `Audio` and add `cover = true` to the entry.

Start WoW and select the book in `/wowbook`. If it is missing, check that `WOWBook Library (local data)` is enabled in the game's AddOns list.

If you later use the companion for this library, also save a UTF-8 `book.json` beside `Audio` with the same ID, title, and boundaries. The companion rebuilds `Books.lua` from these manifests. If you added a cover, include `"cover": true` in the manifest.

```json
{
  "version": 1,
  "id": "7b0e4d17fba3454d982e41a7e56ec491",
  "title": "My audiobook",
  "bounds": [0, 5.008, 10.000, 12.510667]
}
```

## Audiobookshelf

Connect your server in **Settings** using its address and an API key. HTTPS is required by default. Once connected, open **Configure** beside a book and choose the matching edition. Candidate books are filtered by duration.

Use **Sync now** for one book, **Sync all linked books** for the active library, or optionally enable automatic synchronization every 30 seconds while the companion is open. The furthest confirmed position wins. You can also fetch a cover from the matched book on your server. Synchronization currently supports one WoW account with a WOWBook save file per game installation.

WoW writes its save file on `/reload` and normal exit. Use either to save your current progress before sending it to Audiobookshelf. To apply a bookmark received from the server, use `/reload` or restart WoW.

The companion works with local add-on files and, when connected, your Audiobookshelf server. It does not control the game process, read the screen, or simulate keyboard or mouse input.

## A note from the author

I've been playing WoW for 17 years. I've used Curse for add-ons for most of that time, but I'd never written one myself.

These days I play casually, and I've got into the habit of listening to audiobooks while I play, mostly through my self-hosted Audiobookshelf.

When Forever came out, I discovered CatQuest, an add-on that voices quests and other events. I really like it. It draws me into the world. But the narration sometimes starts at unexpected moments. I kept having to pause my audiobook or rewind when I'd missed something, and it got annoying. That gave me the idea of syncing my audiobook with WoW. I didn't want to make a third-party app that watches the screen, partly because I didn't want to risk running afoul of Blizzard's terms. So I vibe-coded a pretty simple solution that works, using the game's built-in add-on features. I'd seen a couple of music players on Curse, but they didn't solve my problem.

The idea is to split the audiobook into pieces about five seconds long by default and put them in a library folder next to the add-on. WoW's add-on audio API can't start a long file at an arbitrary position. WOWBook loads the library and shows a player in-game. When CatQuest starts speaking, WOWBook pauses the book. When the line ends, it starts again from the beginning of the same piece.

I also made a small Windows app to split audiobooks, add them to the library, and set a cover if you want one. If, like me, you want to sync your progress with Audiobookshelf, enter your server address and API key. You can sync on demand or every 30 seconds. The app reads the bookmark WoW writes to the add-on's settings file on a UI reload or normal exit. The app doesn't connect to the game client. You can build it yourself from my GitHub source or get the ready-made Windows build there. The app is optional, and you can prepare books by hand.

I know there are other add-ons like CatQuest. If you try WOWBook and there's something you'd like it to do, tell me in the comments. I'll try to add it if I can!

## Build the add-on ZIP

From the repository root, run `python tools/build-release.py` with Python 3. It writes the versioned CurseForge archive to `dist/`. The archive contains the in-game add-on, two original English demo stories with synthesized narration, and the required assets and license.

- [Changelog](CHANGELOG.md)
- [CurseForge upload guide](docs/curseforge-upload.md)
- [Design](docs/superpowers/specs/2026-11-26-wowbook-design.md)

Licensed under the [MIT License](LICENSE).
