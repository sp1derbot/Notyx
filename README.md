<img src="images/icon.png" width="72" alt="">

# Notyx

Notyx is an infinite whiteboard for notes and drawings on Windows. It works offline, needs no account and keeps your notes on your own PC.

Open source and made with vibecoding.

**[Download for Windows](../../releases/latest)**

![A Notyx board with sticky notes, a task list, shapes and connectors](images/screenshot.png)

## What you can do

- Write on sticky notes, or place text anywhere on the board
- Turn any note, shape or text into a checklist and see how much is done
- Draw with a pen or highlighter; strokes are smoothed as you go
- Add rectangles, ellipses and images
- Connect things with curved lines and label them, or draw a line by hand and let Notyx connect it
- Keep the toolbar on whichever side you like
- Build a mind map from the keyboard: `Tab` adds a linked note, `Shift Tab` a sibling
- Change the font, size, style and alignment of any text, or format just the words you select
- Group objects so they move together, and connect whole groups
- Keep as many boards as you like, sort them into folders, pin the important ones and search inside all of them
- Choose the interface color and the language, English or Spanish
- Export a board as a PNG image, or as a `.notyx` file you can import again

Everything saves on its own while you work. Deleted boards stay in the trash for 30 days.

## Install

1. Download the `setup.exe` file from the [latest release](../../releases/latest).
2. Run it. It does not ask for administrator permission.

You need Windows 10 or 11, 64-bit.

Windows may warn that the publisher is unknown, because the installer has no commercial code-signing certificate. To continue, choose **More info** and then **Run anyway**.

## Updates

When Notyx opens, and every six hours while it is running, it checks this repository for a new version. You can also check from **Settings**. If there is one, an **Update** button appears at the top. Click it and Notyx saves your work, updates and reopens. Each update is checked against the developer's signing key before it is installed.

That check is the only connection Notyx makes. Your notes are never uploaded.

## Shortcuts

| Key | Action |
| --- | --- |
| `V` `H` | Select, move the board |
| `N` `T` | Sticky note, text |
| `P` `M` `E` | Pen, highlighter, eraser |
| `L` | Checklist |
| `R` `O` `C` `I` | Rectangle, ellipse, connector, image |
| Mouse wheel | Zoom |
| `Space` + drag | Move around the board |
| `Shift 1` | Fit everything on screen |
| `Ctrl N` | New board |
| `Ctrl F` | Search all boards |
| `Ctrl Z` `Ctrl Y` | Undo, redo |
| `Ctrl G` `Ctrl Shift G` | Group, ungroup |
| `Ctrl` + click | Pick one object inside a group |
| `Ctrl B` `Ctrl I` `Ctrl U` | While writing: bold, italic, underline the selected words |
| `Ctrl ,` | Settings |
| `F1` | One-minute tutorial |

## Built with

- **Rust** and [Tauri 2](https://tauri.app) for the desktop app, file storage and updates
- **TypeScript** for the board and the interface, drawn on an HTML canvas
- **HTML** and **CSS** for the layout and styles

Notyx is a vibecoding project: it was built by describing what it should do and letting AI write the code.

## Build from source

You need [Node.js](https://nodejs.org), [Rust](https://rustup.rs) and the Visual Studio C++ Build Tools.

```powershell
npm install
npm run tauri dev                     # run with live reload
npm test                              # board and interface tests
npm run tauri build -- --no-bundle    # creates src-tauri/target/release/notyx.exe
```

Code comments are in Spanish. The installers in this repository are signed with a private key, so a build of your own will not include the installer.

## License

[MIT](LICENSE). You can use, change and share the code, as long as you keep the license notice.
