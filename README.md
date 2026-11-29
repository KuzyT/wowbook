# WOWBook

<img src="assets/wowbook-curseforge.png" width="96" height="96" alt="WOWBook logo">

Listen to audiobooks in World of Warcraft. WOWBook plays prepared audio through WoW and keeps a separate bookmark for each book. It can pause for CatQuest narration and native Talking Head dialogue.

**First beta:** WoW Forever 1.60.1 is the target. Retail 12.1.5 is declared in the add-on manifest and remains experimental.

## Get started

1. Close WoW, then install the add-on through CurseForge when available, or extract the release ZIP into your client's `Interface/AddOns/` folder. The result should be `Interface/AddOns/WOWBook/WOWBook.toc`.
2. Start WoW. Click the round book icon by the minimap or type `/wowbook`.
3. Click the book icon beside the gear to pick one of the two included English demo stories. Start playback. The demos work on their own.

The gear menu has compact mode, dark and parchment themes, automatic pause options, and playback at login. Playback at login is off by default. Drag the panel by an empty area, or drag its minimap icon around the rim. WOWBook saves their positions and your bookmarks when WoW reloads its UI or exits normally.

## Import your books

The companion interface is in Russian. On Windows x64, run `WOWBook-Setup-0.3.0-beta.4-x64.exe`, then open **WOWBook** from the Start menu. The installer contains the application runtime. For audio import and cover conversion, keep FFmpeg with Ogg Vorbis support on your PATH. The installed app uses the same settings as the source version.

### Run from source

The companion is designed for Windows and macOS. The macOS build still needs a smoke test.

Install Node.js 24 LTS and put FFmpeg and ffprobe on your PATH. The FFmpeg build must support the Ogg Vorbis encoder (`libvorbis`). From the repository root, run:

```sh
cd companion
npm ci
npm start
```

1. Click **Выбрать папку** and select the installed `WOWBook` folder for the WoW client you use.
2. Click **Добавить аудиокнигу** and pick a folder containing the source audio. Files are sorted by name with numbers in order (for example, 2 before 10). Set the segment length from 1 to 30 seconds. The default is 5 seconds.
3. Restart WoW after the first import so the client can discover the new `WOWBook_Library` add-on folder. Use `/reload` to load later library updates.

The companion prepares files in `Interface/AddOns/WOWBook_Library`, next to WOWBook. Each game installation has its own library. For import, select the book's main folder. The companion includes audio from its subfolders and sorts names numerically, so Part 2 comes before Part 10. In the companion, **Настроить** beside a book lets you rename it and change its cover. Import can use a cover image in the source directory or embedded art.

On Windows, build the installer from `companion/` with `npm ci` and `npm run package:win`. The installer is written to `companion/out/`.

## Audiobookshelf

Connect your server in **Настройки** using its address and an API key. HTTPS is required by default. Once connected, open **Настроить** beside a book and choose the matching edition. Candidate books are filtered by duration.

Use **Синхронизировать сейчас** for one book, **Синхронизировать все связанные книги** for the active library, or optionally enable automatic synchronization every 30 seconds while the companion is open. The furthest confirmed position wins. You can also fetch a cover from the matched book on your server. Synchronization currently supports one WoW account with a WOWBook save file per game installation.

WoW writes its save file on `/reload` and normal exit. Use either to save your current progress before sending it to Audiobookshelf. To apply a bookmark received from the server, use `/reload` or restart WoW.

The companion works with local add-on files and, when connected, your Audiobookshelf server. It does not control the game process, read the screen, or simulate keyboard or mouse input.

## Build the add-on ZIP

From the repository root, run `python tools/build-release.py` with Python 3. It writes the versioned CurseForge archive to `dist/`. The archive contains the in-game add-on, two original English demo stories with synthesized narration, and the required assets and license.

- [Changelog](CHANGELOG.md)
- [CurseForge upload guide](docs/curseforge-upload.md)
- [Design](docs/superpowers/specs/2026-11-26-wowbook-design.md)

## Русский

WOWBook проигрывает аудиокниги прямо в WoW, сохраняет закладки и ставит книгу на паузу при озвучке CatQuest и сюжетных репликах в окне Talking Head. Обычные приветствия торговцев и стражи не определяются. Чтобы попробовать аддон, нажми значок у миникарты или введи `/wowbook`, открой список книг и включи одну из двух английских демозаписей. Для своих книг установи Node.js 24 LTS и FFmpeg с ffprobe, запусти компаньон командами выше и укажи папку установленного аддона.

Licensed under the [MIT License](LICENSE).
