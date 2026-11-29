# WOWBook project text

## Summary

An in-game player for your audiobooks, with bookmarks, dialogue-aware pause, and optional Audiobookshelf sync.

## Description

### English

WOWBook adds a movable audiobook player to World of Warcraft. Pick a book from the player, listen through the game's audio, and continue from your saved position the next time you log in.

- Pause, resume, and seek, with a separate bookmark for each book.
- Open the player with the minimap button or `/wowbook`. Drag the panel and minimap button to fit your UI.
- Choose a dark or parchment theme, and switch to compact mode when you want to hide the cover.
- Automatically pause for CatQuest narration and native Talking Head dialogue. Ordinary vendor and guard greetings are outside the scope of this feature.
- Play two included English demo stories without installing any other software. Playback at login is off by default.

You can prepare your local audiobooks by hand, following the steps below, or use the optional WOWBook companion. The companion can also sync bookmarks and retrieve covers from a connected Audiobookshelf server. See the README in the project's source repository for setup.

This beta targets WoW Forever. CatQuest is optional.

#### Add a book without the companion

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

If you later use the companion with the same library, see the project's README for the matching `book.json` example.

#### A note from the author

I've been playing WoW for 17 years. I've used Curse for add-ons for most of that time, but I'd never written one myself.

These days I play casually, and I've got into the habit of listening to audiobooks while I play, mostly through my self-hosted Audiobookshelf.

When Forever came out, I discovered CatQuest, an add-on that voices quests and other events. I really like it. It draws me into the world. But the narration sometimes starts at unexpected moments. I kept having to pause my audiobook or rewind when I'd missed something, and it got annoying. That gave me the idea of syncing my audiobook with WoW. I didn't want to make a third-party app that watches the screen, partly because I didn't want to risk running afoul of Blizzard's terms. So I vibe-coded a pretty simple solution that works, using the game's built-in add-on features. I'd seen a couple of music players on Curse, but they didn't solve my problem.

The idea is to split the audiobook into pieces about five seconds long by default and put them in a library folder next to the add-on. WoW's add-on audio API can't start a long file at an arbitrary position. WOWBook loads the library and shows a player in-game. When CatQuest starts speaking, WOWBook pauses the book. When the line ends, it starts again from the beginning of the same piece.

I also made a small Windows app to split audiobooks, add them to the library, and set a cover if you want one. If, like me, you want to sync your progress with Audiobookshelf, enter your server address and API key. You can sync on demand or every 30 seconds. The app reads the bookmark WoW writes to the add-on's settings file on a UI reload or normal exit. The app doesn't connect to the game client. You can build it yourself from my GitHub source or get the ready-made Windows build there. The app is optional, and you can prepare books by hand.

I know there are other add-ons like CatQuest. If you try WOWBook and there's something you'd like it to do, tell me in the comments. I'll try to add it if I can!

### Русский

WOWBook добавляет в World of Warcraft переносной плеер аудиокниг. Выбирай книгу прямо в игре и продолжай с сохранённого места после повторного входа.

- Пауза, продолжение и перемотка с отдельной закладкой для каждой книги.
- Плеер открывается кнопкой у миникарты или командой `/wowbook`. Положение плеера и кнопки можно менять.
- Тёмная и пергаментная темы, компактный режим без обложки.
- Автопауза при озвучке CatQuest и сюжетных репликах Talking Head. Обычные приветствия торговцев и стражи не распознаются.
- Две английские демозаписи работают сразу после установки. Автовоспроизведение при входе выключено по умолчанию.

Свои книги можно подготовить вручную по инструкции ниже или через компаньон WOWBook. Компаньон также умеет синхронизировать закладки и загружать обложки с подключённого сервера Audiobookshelf. Настройка описана в README репозитория.

Эта бета рассчитана на WoW Forever. CatQuest устанавливается по желанию.

#### Как добавить книгу без компаньона

Полностью закрой WoW. В папке игры `Interface/AddOns/` создай `WOWBook_Library` рядом с `WOWBook`. Для каждой книги нужен уникальный ID из 32 символов: цифр и строчных букв от `a` до `f`. Подойдёт UUID без дефисов. Укажи один и тот же ID в имени папки и в каталоге. При обновлении книги сохрани ID, чтобы осталась закладка.

Создай `WOWBook_Library/Books/<id>/Audio/`, подставив ID книги вместо `<id>`. Сохрани короткие фрагменты в формате Ogg Vorbis и назови их в порядке воспроизведения `000000.ogg`, `000001.ogg`, `000002.ogg` и так далее. Если книга состоит из нескольких MP3, можно расставить главы по порядку в аудиоредакторе и сначала экспортировать один WAV. Если установлен FFmpeg, выполни команду ниже из папки с ID книги, где уже создана пустая подпапка `Audio`. Замени `book.wav` на путь к исходному аудио.

```sh
ffmpeg -i "book.wav" -map 0:a:0 -map_metadata -1 -ac 1 -ar 24000 -c:a libvorbis -q:a 4 -f segment -segment_time 5 -segment_start_number 0 -reset_timestamps 1 -segment_list segments.csv "Audio/%06d.ogg"
```

Создай обычный текстовый файл `WOWBook_Library/WOWBook_Library.toc` с таким содержимым.

```text
## Interface: 16001, 120105
## Title: WOWBook Library (local data)
## Dependencies: WOWBook
## LoadOnDemand: 1

Books.lua
```

Создай `WOWBook_Library/Books.lua` в кодировке UTF-8. В этом примере три фрагмента лежат в `WOWBook_Library/Books/7b0e4d17fba3454d982e41a7e56ec491/Audio/`.

```lua
WOWBook_RegisterLibrary(1, {
    { id = "7b0e4d17fba3454d982e41a7e56ec491", title = "Моя аудиокнига", bounds = { 0, 5.008, 10.000, 12.510667 } },
})
```

Первое число в `bounds` — `0`, затем идёт время окончания каждого фрагмента в секундах от начала книги. Если использовал команду выше, возьми по порядку значения из **третьего** столбца `segments.csv`. Используй точку в десятичных дробях и сохрани дробные значения, включая последнее. Замени название и ID в примере на свои. Если `Books.lua` уже есть, добавь запись внутрь существующей таблицы. Для обложки положи `cover.tga` рядом с `Audio` и добавь `cover = true` к записи.

Запусти WoW и выбери книгу в плеере `/wowbook`. Если её нет, проверь, что `WOWBook Library (local data)` включён в списке модификаций игры.

Если позже захочешь использовать эту библиотеку с компаньоном, в README есть пример файла `book.json`.

#### От автора

Играю в WoW уже 17 лет. Пользуюсь Curse для аддонов уже очень давно, большую часть этого времени. Но раньше не приходилось писать аддоны самому.

Последние годы я играю казуально и привык слушать аудиокниги, в основном через локально установленный Audiobookshelf.

Когда вышел Forever, открыл для себя аддон CatQuest, который озвучивает квесты и другие события. Очень нравится, погружает в мир. Но озвучка порой включается в неожиданные моменты, и приходится ставить аудиокнигу на паузу или проматывать назад, если что-то не расслышал. Стало неудобно. Возникла идея сделать какую-нибудь синхронизацию аудиокниги с WoW. Делать стороннее приложение, которое бы «следило за экраном», не хотелось, в том числе из-за опасений насчёт пользовательского соглашения Blizzard. Поэтому навайбкодил довольно простое, но рабочее решение в виде аддона, который использует штатный функционал игры. Я видел на Curse пару аддонов, которые играли музыку, но они не решали мою проблему.

Основной принцип такой. Аудиокнига нарезается на короткие кусочки, по умолчанию примерно по 5 секунд, и кладётся в папку-библиотеку рядом с аддоном. Это нужно, потому что через API аддонов WoW нельзя запустить длинный аудиофайл с произвольной позиции. WOWBook загружает библиотеку и показывает плеер в игре. Когда CatQuest начинает говорить, WOWBook ставит книгу на паузу, а после реплики продолжает с начала того же кусочка.

Также я сделал небольшую программу для Windows, которая помогает нарезать аудиокнигу на кусочки, добавить её в библиотеку и установить обложку, если нужно. А если, как и мне, хочется синхронизировать прогресс книги с Audiobookshelf, можно указать адрес сервера и API-ключ. Синхронизацию можно запустить вручную или включить раз в 30 секунд. Программа читает позицию, которую WoW сохраняет в файле настроек аддона при перезагрузке интерфейса или обычном выходе. К клиенту игры программа-компаньон, разумеется, не подключается. Её можно собрать самостоятельно из исходников у меня на GitHub или скачать там готовую версию для Windows. Компаньон необязателен, книги можно подготовить вручную.

Я знаю, что есть и другие аддоны, подобные CatQuest. Так что если кто-нибудь попробует мой аддон и захочет что-то доработать, пишите в комментариях, что нужно. Постараюсь доработать функционал, если это будет возможно!
