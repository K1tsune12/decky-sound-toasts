# Decky Sound Toasts

A [Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader) plugin that
plays a **custom, per-category sound** for Steam Deck notification toasts.
Inspired by [kitsune-notifications](https://github.com/K1tsune12/kitsune-notifications)
(which targets Millennium / desktop Steam).

## Features

- **Per-category sounds** — pick a different sound for messages, achievements,
  screenshots, friend online, friend in-game, and everything else.
- **Built-in sounds** — six sounds ship with the plugin (`chime`, `ping`,
  `marimba`, `pop`, `alert`, `knock`), selectable from a dropdown. No file
  hunting needed for the common case.
- **Custom file** — or pick your own `.mp3/.ogg/.wav/...` with the Deck's file
  browser (folder navigation + extension filter).
- **Per-category volume** and a **Test** button for each category.
- **Works with Decky Trophy Toasts** — while it plays its own achievement sound,
  the achievement sound here is skipped, so only one plays. If its sound fails,
  this one plays instead.

## How it works

The plugin wraps `NotificationStore.PlayNotificationSound(e)` in the shared
SteamUI context. Each notification carries a type id (`eType`,
`EClientNotificationType`); the plugin maps it to a category and, if that
category has a custom sound enabled, plays the chosen file and suppresses the
native sound. Sound files are read by the small Python backend and returned as
`data:` URIs (CEF can't load raw filesystem paths in `<audio>`), cached in
memory for instant playback.

### Categories

| Category | eType(s) |
|---|---|
| Messages | FriendMessage (8), GroupChatMessage (9), Comment (27) |
| Achievements | Achievement (5) |
| Screenshots | Screenshot (14) |
| Friend online | FriendOnline (4) |
| Friend in-game | FriendInGame (3) |
| General | everything else (fallback) |

Steam occasionally adds new notification types; unmapped ones fall back to
**General**. Enable **Debug: log eType** to print each notification's real type
id to the console and adjust the mapping in [`src/categories.ts`](src/categories.ts).

## Build

```bash
pnpm install
pnpm run build   # outputs dist/index.js
```

## Install

**Install from ZIP (Decky Developer Mode):**

1. Enable **Developer Mode** in Decky (gear → Settings → General).
2. Developer → **Install Plugin from ZIP** and point it at the packaged zip.

**Manual:** copy the plugin folder (with `dist/`, `plugin.json`, `main.py`,
`assets/`) into `~/homebrew/plugins/` on the Deck and restart Decky.

## Usage

1. Turn on **Enable custom notification sounds**.
2. For a category: toggle **Enabled**, pick a sound (built-in or **Custom
   file…**), and set the volume.
3. Press **Test** to preview it.

## License

BSD-3-Clause — see [LICENSE](LICENSE).
