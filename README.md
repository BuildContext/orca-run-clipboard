# Run Clipboard in Terminal

Run a command from an Orca chat in one keystroke: click **Copy** on a code block, then press
**Cmd+]** (Ctrl+] on Windows and Linux). The command opens in a new terminal of the focused
workspace and runs there, on that workspace's host (local, SSH or a paired server).

![Run Clipboard](images/cover.png)

- **No Copy button?** Select the command text and press **Cmd+\\** (Ctrl+\\): the plugin copies the
  selection and runs it in one step. On macOS the first use asks to allow Orca under System Settings →
  Privacy & Security → Accessibility, since the plugin presses Cmd+C for you. With nothing selected
  it runs nothing and leaves your clipboard as it was.
- Works with any keyboard layout that puts `]` on the same key (English, Russian `ъ`, Ukrainian `ї`).
- Multi-line scripts run as a whole; a block whose lines all start with `$ ` or `! ` (Claude Code shell mode) has the prefix removed.
- The **Run copied** button in the status bar does the same thing.

## Settings

- **Shortcuts**: Settings → Shortcuts → Plugins ("Run copied command…" and "Run selected text…").
- **Status bar button**: Settings → Plugins → Run Clipboard → *Show the Run copied button in the status bar*.

## Notes

The clipboard is read on this computer (`pbpaste` on macOS, `Get-Clipboard` on Windows,
`wl-paste`, `xclip` or `xsel` on Linux). It runs whatever is in the clipboard, so copy before you press.

## License

MIT
