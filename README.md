<img src="images/icon.png" width="72" alt="">

# Notyx

Notyx is an infinite whiteboard for notes and drawings on Windows. It works offline, needs no account and keeps your notes on your own PC.

![Rust](https://img.shields.io/badge/Rust-b7410e?logo=rust&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white) ![Tauri](https://img.shields.io/badge/Tauri_2-24c8db?logo=tauri&logoColor=white)

**[Download for Windows](../../releases/latest)**

![A Notyx board with sticky notes, a task list, shapes and connectors](images/screenshot.png)

## What you can do

- Write on sticky notes, or place text anywhere on the board
- Turn a note into a task list with checkboxes
- Draw with a pen or highlighter; strokes are smoothed as you go
- Add rectangles, ellipses and images
- Connect things with curved lines and label them
- Build a mind map from the keyboard: `Tab` adds a linked note, `Shift Tab` a sibling
- Change the font, size, style and alignment of any text
- Keep as many boards as you like, pin the important ones and search inside all of them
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
| `R` `O` `C` `I` | Rectangle, ellipse, connector, image |
| Mouse wheel | Zoom |
| `Space` + drag | Move around the board |
| `Shift 1` | Fit everything on screen |
| `Ctrl N` | New board |
| `Ctrl F` | Search all boards |
| `Ctrl Z` `Ctrl Y` | Undo, redo |
| `Ctrl ,` | Settings |
| `F1` | One-minute tutorial |

## Built with

- **Rust** and [Tauri 2](https://tauri.app) for the desktop app, file storage and updates
- **TypeScript** for the board and the interface, drawn on an HTML canvas
- **HTML** and **CSS** for the layout and styles

## About this repository

It holds the installers and update information. The source code is not published.
