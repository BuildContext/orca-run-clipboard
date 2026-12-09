# Run Clipboard in Terminal

Run a command from an Orca chat in one keystroke: click **Copy** on a code block, then press
**Cmd+]** (Ctrl+] on Windows and Linux). The command opens in a new terminal of the focused
workspace and runs there, on that workspace's host (local, SSH or a paired server).

![Run Clipboard](images/cover.png)

- **No Copy button?** Turn on Orca's **Settings → Terminal → Copy on select**: selecting text in a
  chat or terminal then copies it, so you select and press **Cmd+]**. No extra permissions needed.
  (Optional: the *Copy the selection before running* setting presses Cmd+C / Ctrl+C for you anywhere.
  macOS: allow Orca under System Settings → Privacy & Security → Accessibility. Windows: no setup.
  Linux: install `xdotool`; X11 only, not Wayland.)
- Works with any keyboard layout that puts `]` on the same key (English, Russian `ъ`, Ukrainian `ї`).
- Multi-line scripts run as a whole; a block whose lines all start with `$ ` or `! ` (Claude Code shell mode) has the prefix removed.
- The **Run copied** button in the status bar does the same thing.

## Settings

- **Shortcut**: Settings → Shortcuts → Plugins → "Run copied command in new terminal".
- **Copy the selection before running**: Settings → Plugins → Run Clipboard in Terminal (off by default).
- **Status bar button**: Settings → Plugins → Run Clipboard → *Show the Run copied button in the status bar*.

## Notes

The clipboard is read on this computer (`pbpaste` on macOS, `Get-Clipboard` on Windows,
`wl-paste`, `xclip` or `xsel` on Linux). It runs whatever is in the clipboard, so copy before you press.

## License

MIT
