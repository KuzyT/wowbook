# Как выложить WOWBook на CurseForge

## Карточка проекта

Открой [CurseForge Author Console](https://authors.curseforge.com/#/projects/create/choose-game), войди в свой аккаунт и создай проект для **World of Warcraft**.

| Поле | Значение |
| --- | --- |
| Project name | WOWBook |
| Class | Addons |
| Main category | Audio & Video |
| License | MIT License |
| Logo | `assets/wowbook-curseforge.png`, PNG 400 × 400 |
| Summary и Description | Скопируй соответствующие разделы из [готового текста](curseforge-description.md). Оставь английский первым. |
| Source | Укажи URL репозитория, когда исходники и README будут доступны читателям. |

Инструкция по запуску компаньона находится в README. Для неё используй поле **Source**. Прямые ссылки на скачивание файлов с других сайтов в описание не добавляй.

## Первый файл

Если нужен новый ZIP, выполни `python tools/build-release.py` из корня репозитория. Во вкладке **Files** загрузи `dist/WOWBook-0.3.0-beta.1.zip`.

| Поле | Значение |
| --- | --- |
| Display Name | WOWBook 0.3.0-beta.1 |
| Release Type | Beta |
| Supported Version | WoW Forever 1.60.1 |
| Related Projects | CatQuest как необязательная зависимость |
| Changelog | Скопируй раздел **Add-on** версии 0.3.0-beta.1 из [списка изменений](../CHANGELOG.md). |

В архиве одна корневая папка `WOWBook/`. Файл `WOWBook.toc` лежит прямо в ней. После чистой установки доступны две демозаписи. Исходники компаньона лежат в репозитории, личные книги остаются у пользователя.

Версия Retail в манифесте экспериментальная. Добавляй тег Retail после проверки в игре. Beta можно отправить на модерацию. Для появления проекта в приложении CurseForge нужна хотя бы одна сборка с типом **Release**. Статус первой загрузки виден в Author Console.

[Creating and Submitting a Project](https://support.curseforge.com/support/solutions/articles/9000197241-creating-and-submitting-a-project) · [Moderation Policies](https://support.curseforge.com/support/solutions/articles/9000197279-moderation-policies) · [WoW archive layout and app visibility](https://support.curseforge.com/support/solutions/articles/9000196615-known-issues)
