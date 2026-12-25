# Cadence

[![Latest Release](https://img.shields.io/github/v/release/Sushil2k4/Cadence?label=Latest%20Release&color=ff8750)](https://github.com/Sushil2k4/Cadence/releases/latest)
![Platform: Windows | macOS](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-424447)
[![License: MIT](https://img.shields.io/badge/License-MIT-424447)](LICENSE)
![100% Offline](https://img.shields.io/badge/100%25-Offline-38775b)

**Close the browser. Keep the flow.**

Cadence is a desktop focus timer and generative audio workstation for Windows and macOS. Pick three priorities, put on headphones, and build a soundscape for the work ahead. Everything runs on your machine, even with Wi-Fi off. No account or subscription required.

[Preview the sounds on the website](https://cadence-docs-six.vercel.app/) · [Read the release notes](https://github.com/Sushil2k4/Cadence/releases/latest)

## Download

| Platform | Edition | Latest download |
| --- | --- | --- |
| Windows x64 | Installer | [Cadence-Setup.exe](https://github.com/Sushil2k4/Cadence/releases/latest/download/Cadence-Setup.exe) |
| Windows x64 | Portable, no installation needed | [Cadence-Portable.exe](https://github.com/Sushil2k4/Cadence/releases/latest/download/Cadence-Portable.exe) |
| macOS | Apple Silicon | [Cadence-arm64.dmg](https://github.com/Sushil2k4/Cadence/releases/latest/download/Cadence-arm64.dmg) |
| macOS | Intel | [Cadence-x64.dmg](https://github.com/Sushil2k4/Cadence/releases/latest/download/Cadence-x64.dmg) |

On a Mac, check **Apple menu → About This Mac** to identify your chip. Open the matching disk image and drag Cadence into Applications.

> **Unsigned builds** may trigger Windows SmartScreen or macOS Gatekeeper. Verify that the download came from this repository’s [GitHub Releases](https://github.com/Sushil2k4/Cadence/releases) before opening it. Stop if your system reports malware or file damage.

## Inside Cadence

- **Drift-free timing.** A Web Worker ticks the clock. Elapsed time comes from timestamps, so delayed ticks don’t stretch a session. Choose a focus block, short or long break, or an open-ended stopwatch.
- **Six procedural sounds.** Mix brown noise, rain, ambient drone, binaural beats, fireplace crackle, and wind. Web Audio synthesizes every channel locally. Save your favorite combinations as scenes.
- **Generative lo-fi.** Dial in the tempo, key, mood, and swing. Position instruments and ambient sounds with the 3D HRTF spatializer, then shape the mix with three-band EQ, convolution reverb, tape saturation, and limiting.
- **Three priorities a day.** Link sessions to a task, compare estimated and actual Pomodoros, and track progress by category.
- **Focus integrity.** See how often you switched away and how long you were gone. Optional strict mode can pause the timer or play a gentle nudge when you return.
- **Local history.** IndexedDB stores sessions and scenes, with a localStorage fallback. Explore a year of activity, export CSV, or back up and restore your data with JSON.

### Desktop controls

Use the system tray to show or hide Cadence, control the timer, mute audio, or keep the window on top. Global shortcuts work while another app has focus.

| Action | Windows | macOS |
| --- | --- | --- |
| Start or pause | `Ctrl+Shift+Space` | `Cmd+Shift+Space` |
| Toggle mute | `Ctrl+Shift+M` | `Cmd+Shift+M` |
| Open command palette in Cadence | `Ctrl+K` | `Cmd+K` |

Closing the window stops audio and keeps Cadence in the tray. Choose **Quit** from the tray menu to exit completely.

## Architecture

```mermaid
flowchart LR
    subgraph Renderer
        Engine["AppEngine"] -->|"Events and snapshots via bridge.js"| Bridge["DesktopBridge"]
        UI["Interface"] <-->|"Controls and events"| Engine
        UI -->|"Native requests"| Bridge
    end
    Bridge -->|"Scoped IPC"| Main["Electron Main Process"]
    Main -->|"Tray and shortcut commands"| Bridge
    Bridge -->|"Commands via bridge.js"| Engine
```

[`engine.js`](engine.js) owns timing, synthesis, tasks, and persistence. [`preload.js`](preload.js) exposes a narrow, context-isolated API to the renderer. [`main.js`](main.js) handles native windows, tray controls, global shortcuts, login launch, and save dialogs. The browser version runs without the desktop bridge.

## Local development

With Node.js and npm installed, run these commands from the repository root. The release workflow uses Node.js 24.

```sh
npm install
npm start
```

To build the Windows installer and portable executable on Windows, run the following after quitting Cadence.

```sh
npm run build:win
```

Run `npm run build:mac` on macOS for both disk images. Desktop artifacts land in `dist/`. For the standalone web app, `npm run build` validates the renderer and writes its assets to `dist/web/`.

## License

[MIT](LICENSE) © 2026 Sushil Kumar Mishra
