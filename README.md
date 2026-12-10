# Bolt Launcher

Bolt is a small Windows game launcher built with Electron. This folder contains the app source code and the files needed to run or build it.

## Set up and run

1. Install [Node.js](https://nodejs.org/) on Windows. The current LTS release is recommended.
2. Extract the ZIP to a normal folder, such as `C:\Games\Bolt`.
3. Open that folder in PowerShell or Command Prompt.
4. Run `npm install` once to download the app dependencies.
5. Run `npm start` to open Bolt.

You can also double-click `RUN-BOLT.bat` after installing dependencies. To build Windows installers, run `npm run dist` or double-click `BUILD-EXE.bat`. The installer and portable build are written to the `dist` folder.

<img width="1919" height="1078" alt="preview" src="https://github.com/user-attachments/assets/d92b0520-91f3-46ae-aac9-6ea5b4ac17c0" />












## Add and launch games

- Choose **+ Add games** to select `.exe`, `.lnk`, or `.bat` game launchers.
- Use **Settings → Scan a folder for games** to look through a games folder. Bolt checks a few folder levels for likely game executables.
- You can also drag game files or folders into the Bolt window. Drop a game onto a folder tab to organize it.
- Bolt tries to find cover art using the Steam store. Right-click a game to rename it, choose your own cover, search for art again, set launch options, or remove it from Bolt. Removing a game from Bolt does not delete its game files.
- Select a game and press **Enter** or click **Play** to launch it. Bolt tracks the last-played time and playtime for `.exe` games while their process is running.

## Import a custom CSS theme

1. Create a plain text `.css` file. Add a `:root` rule containing the colors you want to change. The optional `theme` comment becomes the theme's display name:

   ```css
   /* theme: Deep Ocean */
   :root {
     --ink: #07131a;
     --deep: #0c2029;
     --violet: #28c4bb;
     --violet2: #4777ff;
     --cyan: #7cf5dc;
     --spark: #e0ff9b;
     --text: #effffc;
     --mute: #8bbab5;
   }
   ```

2. In Bolt, open the **Settings** button (gear), then choose **Import CSS theme…** and select your file.
3. Choose the theme from the Theme list. Bolt saves imported CSS and your selected theme in its settings, so they are still there next time you start the app.
4. To remove one, select it and choose **Remove selected theme**.

You can also include other CSS rules and animations to restyle the interface. For safety and offline use, imported stylesheets cannot use `@import`, external or local `url(...)` resources, `expression(...)`, or `-webkit-app-region`. Keep the file at or below 64 KB. The built-in themes are Bolt, Aurora, Sunset, Rose, and Forest.

The main color variables are `--ink` (window background), `--deep` (menus and dialogs), `--violet` and `--violet2` (interface accents), `--cyan` (glow accents), `--spark` (highlight color), `--text` (main text), and `--mute` (secondary text).

## Organization and settings

- Use **All games**, **Favorites**, and **+ New folder** to arrange the library. Drag a game card onto a folder tab to move it.
- Search the library from the top bar. Change sorting with the sort menu, and resize cover cards in Settings.
- Right-click a game for more actions. Right-click a folder tab to rename or remove that folder.
- **Minimize Bolt while playing** hides the launcher shortly after starting a game. **Start with Windows** adds Bolt to your Windows sign-in startup apps.
- **Open Bolt data folder** opens the local folder where Bolt keeps your library, cover art, and settings. Back up that folder if you want to preserve your collection and imported themes.

## Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` or `/` | Focus search |
| `Esc` | Clear search, close a menu, or close a dialog |
| `F` | Favorite the selected game |
| `R` | Pick a surprise game |
| Arrow keys | Move selection through the library |
| `Enter` | Launch the selected game |
| `Ctrl+P` | Command palette: find any game or action and launch it with `Enter` (`Shift+Enter` jumps to it instead) |
| `1`–`5` / `0` | Rate the selected game / clear its rating |
| `F11` | Full screen |
| `Alt+1` / `Alt+2` | Open quick shortcut 1 / 2 |
| `Ctrl+O` | Add games |
| `Ctrl+N` | New folder |
| `Ctrl+D` | Create a desktop shortcut for the selected game |
| `F2` | Rename the selected game and edit its launch options |
| `Delete` | Remove the selected game from Bolt (an Undo button appears) |
| `Home` / `End` | Jump to the first or last game |
| `Ctrl+Shift+B` | Show or hide Bolt from anywhere in Windows (can be turned off in Settings) |

## Shortcuts, tray and backups

- **Desktop and Start menu shortcuts:** right-click a game (or use the **Desktop shortcut** button, or `Ctrl+D`). The shortcut points straight at the game and uses its own icon. Choose **Desktop shortcut that opens through Bolt** instead if you want Bolt to keep tracking playtime and apply your launch options; it starts the game without opening the launcher window.
- **Drag a card to the desktop:** hold `Alt` while dragging a game card out of the window and drop it on the desktop or in any folder to create a shortcut there.
- **Run as administrator:** right-click a game and turn on **Always run as administrator**. Playtime is not tracked for games started this way.
- **Locate file:** if a game's file moved, its card is greyed out. Right-click it and choose **Locate file…** to point Bolt at the new location.
- **Undo remove:** removing a game shows an **Undo** button for a few seconds.
- **Tray icon:** turn on **Keep running in the tray** in Settings so closing the window hides Bolt. The tray menu lists your recent games.
- **Settings tools:** **Find missing covers**, **Remove games with missing files**, and **Export / Import backup** (saves your library, folders and favorites to a `.json` file; covers are fetched again after an import). Bolt also remembers its window size and position.

## More everyday tools

- **Command palette (`Ctrl+P`):** type a few letters of any game (typos in the middle are fine) or an action such as Add games, Library stats or Surprise me.
- **Recent and Backlog tabs:** Recent lists everything you have played, newest first. Backlog lists games you have never launched.
- **Ratings and notes:** click the stars under a game's title (or press `1`–`5`). Choose **Rename, notes and launch options** to jot down where you left off. Sort by **Highest rated** or **Most launched** from the sort menu.
- **Playing now:** while a game runs its card shows a green dot, the banner says **Playing now**, and a **Close game** button appears. Bolt will not start a second copy.
- **Watch a folder:** in Settings choose **Watch a folder for new games…**. Each time Bolt starts it adds new games found there and fetches their covers. Games you removed are not added back.
- **Library stats:** totals, never-played count and an animated most-played chart.
- **Controller support:** d-pad or left stick to move, `A` to play, `Y` to favorite, `X` for a random pick, `B` to clear the search.
- **Skip the intro animation** in Settings for the fastest possible start.

## Quick shortcut buttons

Two buttons sit in the top bar, left of the dice. Click an empty one to set it up, or right-click any of them to open, edit or clear it.

- **Web page:** paste an address such as `youtube.com` or `https://example.com`. Bolt grabs the site's icon and opens the page in your default browser.
- **App, file or folder:** type a path or use **Choose file…** / **Choose folder…**. Apps show their own icon. For apps you can add arguments (for example `--profile work`).
- **Anything else:** app links like `steam://open/main` or `discord://`, `mailto:` addresses, and simple Windows commands such as `notepad` or `calc` all work.
- **Fast access:** press `Alt+1` or `Alt+2` to open the shortcuts, or find them in the `Ctrl+P` palette. On narrower windows the buttons shrink to just their icons.

For safety Bolt does not open `javascript:`, `data:` or `file:` links.

## Controller mode
<img width="1919" height="1078" alt="Screenshot 2026-12-10 025204" src="https://github.com/user-attachments/assets/b4f80153-0a69-4c38-a101-a3bfc3f9e4e2" />

Plug in or pair a controller and press any button. A **Controller connected** pop-up appears in the corner. Click it, press **RB** (**R1** on PlayStation pads), press `Ctrl+Shift+C`, or use the `Ctrl+P` palette to open Controller mode. It is a full-screen 3D carousel of your games with a blurred backdrop that follows the focused cover. Covers slide with spring physics and tilt slightly with the motion, so quick or held scrolling stays smooth.

| Input | In the carousel |
| --- | --- |
| D-pad or either stick, left / right | Move through games (hold to scroll) |
| `LT` / `RT` | Jump five games |
| `A` | Open the options panel for the focused game |
| `X` | Play straight away |
| `Y` | Favorite / unfavorite |
| `View` (Xbox) / touchpad click (PlayStation) | Open the on-screen search keyboard |
| Menu / Start | Clear the current search, with the keyboard open or closed |
| D-pad or either stick, **down** | Open the **Collections** shelf: All games, Favorites, Recent, Backlog and each of your folders, shown as stacks of covers |
| `LB` / `RB` | Switch to the previous / next collection |
| Hold `B` | Fill the hold ring, then exit controller mode |

In the **options panel** (`A`): Play (or Close game), favorite, **Rating** (left / right sets the stars), **Add to folder**, Desktop shortcut. `B` goes back. On the shelf use left / right and `A` to choose a collection, and up or `B` to close it.

The keyboard and mouse work too: arrow keys, `Enter`, `Esc`, `F`, `X`, `Q` / `E`, mouse wheel and clicks. In Settings you can turn controller sounds on or off and make Bolt open controller mode by itself whenever a controller connects. Bolt detects Xbox, PlayStation and Nintendo Switch pads and shows matching face button glyphs. Xbox face buttons use the colored A/B/X/Y artwork. In controller mode, **View** (Xbox) or the PlayStation touchpad opens a searchable on-screen keyboard; use the D-pad and `A` to type, `X` to delete, `Y` for a space, and `B` to close it. **Menu / Start clears the search** in controller mode and the normal launcher. **High animation mode** adds more ambient particles, faster cover highlights and more expressive controller transitions. **Potato PC mode** turns off animations, ambient particles, blur effects and carousel spring motion to reduce rendering work; it takes precedence if both modes are enabled.

## Also new

- In controller mode, favoriting a game sends its cover through a glowing jump-and-swish toward the front of the carousel, with sparks centered on the cover.
- A soft animated aurora glows behind the library, and new, unplayed games wear a **NEW** badge for two days.
- `Ctrl` + mouse wheel zooms the cover size.

## Project files

- `index.html` — user interface, animations, built-in themes, and CSS theme application
- `main.js` — Electron window, game library, file dialogs, storage, and launch handling
- `preload.js` — narrow bridge between the interface and Electron APIs
- `plugins/` — starter plugin and the folder Bolt scans
- `icon.png` — app icon
- `package.json` — app dependencies and Windows build configuration

A ready-to-import example is included at `themes/Deep-Ocean.css`. Copy it to make your own variant, then import the `.css` file from Settings.

# Bolt plugins

The **Plugins** tab adds small JavaScript extensions to Bolt. In the source ZIP, plugin files go in the `plugins` folder beside `main.js` and `index.html`.

1. Open Bolt and choose the **Plugins** tab.
2. Choose **Open plugin folder**. Create or copy a `.js` file in that folder. `plugins/library-helper.js` is a working starter example; copy it under a new filename before editing.
3. Press **Reload** in the Plugins tab. Bolt lists the plugin, runs its `activate` function, and shows any panels and actions it adds.
4. Use **Disable** on a plugin to pause it. Reload after changing its file.

When running from the source folder (`npm start`), this is the ZIP's `plugins` folder. In a packaged app, Bolt uses its per-user data folder so plugin files remain writable; the **Open plugin folder** button always opens the active location. The example plugin is copied there the first time the packaged app starts.

## Plugin structure

A plugin is one `.js` file. It calls the `registerBoltPlugin` function supplied by Bolt and provides a manifest and an `activate` function:

```js
registerBoltPlugin({
  manifest: {
    id: 'my-plugin',
    name: 'My Plugin',
    version: '1.0.0',
    description: 'A short explanation of what it adds.'
  },
  activate(api) {
    api.addPanel({
      title: 'My panel',
      render(container) {
        const button = document.createElement('button');
        button.textContent = 'Say hello';
        button.onclick = () => api.notify('Hello from my plugin!');
        container.append(button);
      }
    });
  }
});
```

The `api` passed to `activate` provides:

- `api.getGames()` — read the current game list.
- `api.getSelectedGame()` — get the selected game, or `null`.
- `api.addGames()` — open Bolt's game picker, add the chosen files, and return the updated library.
- `api.launchGame(id)` and `api.toggleFavorite(id)` — launch or favorite a game by its ID.
- `api.notify(message)` — show a Bolt notification.
- `api.addPanel({ title, render(container, api) })` — add a card to the Plugins page.
- `api.addAction({ label, run(api) })` — add a quick action button to the Plugins page.
- `api.onGameUpdated(callback)` — subscribe to game updates. It returns a function to unsubscribe.
- `api.fetch('https://…', options)` — make HTTPS requests to web APIs. Non-HTTPS URLs are blocked by the plugin API.
- `api.pickMedia()` — open a multi-select video picker and get file paths and playable file URLs.
- `api.getData()` / `api.saveData(data)` — persist up to 2 MB of plugin-specific JSON data in Bolt's settings.

`activate` may return a cleanup function. Bolt calls it when plugins are reloaded, which is useful for stopping timers or other listeners.

Plugins run JavaScript inside Bolt's interface and can change what the Plugins page displays. Only install code you trust. A plugin file can be at most 256 KB. Plugin files should contain code only; add one `.js` file per plugin.


## Media Library plugin

`plugins/media-library.js` is a ready-to-use plugin for importing local movies and TV episodes. It adds **Movies & shows** to the Plugins tab, lets you import multiple video files, filters and searches the collection, and opens selected videos in an in-app player. Names like `Show Name S01E02 Episode Title.mp4` are automatically recognized as episodes; other files can be imported as movies or assigned a show title and episode number.

The plugin stores file locations and library details in Bolt's settings. It does not copy or alter the original video files. Playback depends on Chromium's built-in codecs, so MP4 files encoded with H.264 video and AAC audio are the most compatible; some MKV, AVI, or other files may not play on a given Windows build.
