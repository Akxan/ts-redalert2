# Three languages: Simplified Chinese, English, Spanish

Order of the player (23 December): "之后游戏要有多语言 ，中文，英文，和西班牙语，这个最后做就行" (later the game shall have several languages: Chinese, English and Spanish; do it last).
The game will run on the player's own server for people with ordinary browsers in several countries.

## How it is now (24 December, 15:00)
- `Application.loadTranslations` loads `public/general.csf` (4480 entries, **Chinese**; units, buildings, countries, tooltips, messages of the original kind) and puts `public/res/locale/<locale>.json` over it.
  The language comes out of the csf file, nobody can choose it.
- `zh-CN.json` has 1233 keys, `en-US.json` 704 (529 of the Chinese ones are missing), Spanish does not exist. In English today the names of all units would be Chinese.
- About 95 files in `src` contain Chinese characters: many are tests and comments (they stay), some are texts for the player (they become keys).
- Texts before the strings are there: `index.html`, the first loading page, errors such as "the browser cannot draw 3D" and "the graphics card was reset".

## What it shall be
1. **Every text a player can meet exists in all three languages**, in `public/res/locale/zh-CN.json`, `en-US.json`, `es-ES.json`: menus, options, hints, tooltips, names of units, buildings, countries, super weapons, maps, messages
   during a match, results, chat and room messages, errors, the pages `own.html`/`play.html`, tab title. In English and Spanish nothing may fall back to the Chinese csf: missing in Spanish → English → the key's own plain words, with one warning in the console.
2. **Choice:** first start takes the browser's language (zh… → Chinese, es… → Spanish, else English); the options have "语言 / Language / Idioma" with the names in their own language (简体中文, English, Español); it is remembered on
   this device; changing it works at once if that is safe, otherwise after an automatic reload of the page outside of a match. `<html lang>` follows. A link may carry `?lang=es`.
3. **Players of different languages in one online match**: only codes and ids travel over the network, never finished sentences; the simulation never sees a language.
4. **Every language reads as if a person who plays such games had written it**: short words on buttons, one word for one thing everywhere, no word for word translation, plural forms, numbers and dates in the custom of the language
   (Spanish: 1.234,5; ¿? ¡!; ordinary sentence case in titles). The mood is dry, military, cold war, in none of them silly. All texts are written by ourselves, nothing is copied from a retail game.
5. Layout: Spanish is up to 40 % longer than English and three times wider than Chinese: buttons grow or wrap, nothing is cut off. The new full-screen menus are being built by other groups at the same time
   (`$WORK/lab/menus/BUILD.md`); do not rebuild pages, but note the longest texts per key (`max` hints).
6. A test (`src/test/lang/*.test.ts`) fails when a key that the client uses is missing in one of the three tables, when placeholders (`%s`, `%d`, `{name}`) differ between languages, or when Chinese characters stand in an English or Spanish text.

## Who owns what
- **audit**: `scripts/strings/audit.mjs` and the list `L/results/languages/used-keys.json`: `{ key, zh, en, es, where: [file:line…], kind: button|title|tooltip|name|message|error|long, max }` for every key the client really asks for, also those that
  are put together at run time (`ts:result…`), those named by the rules (`UIName=Name:…`), by ui.ini, by the maps (names and trigger texts) and hard-coded texts that must become keys.
- **core** (`L/w/lang-core`): everything in `src` (choice, loading, fallback, switch in the options, hard-coded texts → keys, first page, errors, dates and numbers, fonts with ñ á é í ó ú ü ¿ ¡ «», the test). Nobody else edits `src`.
- **english** (`L/w/lang-english`): `en-US.json` only. **spanish** (`L/w/lang-spanish`): `es-ES.json` only. **chinese** (`L/w/lang-chinese`): `zh-CN.json` only (one voice, one term for one thing, no English left-overs, typing errors,
  names from the csf that are odd). New keys of core are announced in `L/results/languages/new-keys.md` (append lines `key | Chinese | English | where`), the three writers take them over.
- Terms: `L/results/languages/TERMS.md` (written by audit first: a table of about 150 terms in three languages: units, buildings, resources, commands, weather, ground); a writer who wants to change a term changes it there with a reason.
- About fifty other groups add texts at the same time in their own workspaces; a second pass over the joined version comes later with the same tools. So the tools matter as much as the texts.
