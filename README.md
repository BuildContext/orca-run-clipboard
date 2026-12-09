# Run Clipboard in Terminal

Run a command from an Orca chat in one keystroke: click **Copy** on a code block, then press
**Cmd+]** (Ctrl+] on Windows and Linux). The command opens in a new terminal of the focused
workspace and runs there, on that workspace's host (local, SSH or a paired server).

![Run Clipboard](images/cover.png)

- **No Copy button?** Just select the command text and press **Cmd+]**: with text selected the
  plugin copies the selection and runs it; with nothing selected it runs the clipboard. On macOS this
  needs Orca allowed under System Settings → Privacy & Security → Accessibility (the plugin presses
  Cmd+C for you); without it the clipboard still runs. In the code editor, Cmd+C with nothing
  selected copies the current line, so turn off *Run selected text first* if you press it there.
- Works with any keyboard layout that puts `]` on the same key (English, Russian `ъ`, Ukrainian `ї`).
- Multi-line scripts run as a whole; a block whose lines all start with `$ ` or `! ` (Claude Code shell mode) has the prefix removed.
- The **Run copied** button in the status bar does the same thing.

## Settings

- **Shortcut**: Settings → Shortcuts → Plugins → "Run selected or copied command in new terminal".
- **Run selected text first**: Settings → Plugins → Run Clipboard in Terminal (on by default).
- **Status bar button**: Settings → Plugins → Run Clipboard → *Show the Run copied button in the status bar*.

## Notes

The clipboard is read on this computer (`pbpaste` on macOS, `Get-Clipboard` on Windows,
`wl-paste`, `xclip` or `xsel` on Linux). It runs whatever is in the clipboard, so copy before you press.

## License

MIT
