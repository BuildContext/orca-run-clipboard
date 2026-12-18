# Run Clipboard in Terminal

Run a command from an Orca chat in one keystroke: click **Copy** on a code block, then press
**Cmd+]** (Ctrl+] on Windows and Linux). The command opens in a new terminal of the focused
workspace and runs there, on that workspace's host (local, SSH or a paired server).

![Run Clipboard](images/cover.png)

- **No Copy button?** Turn on Orca's **Settings → Terminal → Copy on select**: selecting text in a
  chat or terminal then copies it, so you select and press **Cmd+]**. No extra permissions needed,
  on any OS.
- Works with any keyboard layout that puts `]` on the same key (English, Russian `ъ`, Ukrainian `ї`).
- Multi-line scripts run as a whole; a block whose lines all start with `$ ` or `! ` (Claude Code shell mode) has the prefix removed.
- Text selected in a terminal agent such as omp works too: the ```` ``` ```` fence lines and the
  code block's indentation are dropped, and a long command the terminal wrapped onto two lines is
  joined back when the break can't be real (the next line starts with a flag or `|`/`&&`, or the line
  ends with a bare `bash`, `python`, `sudo` and the like).
- If a wrapped command still splits, run **Run copied command as one line in new terminal** from the
  command palette (or give it a shortcut in Settings → Shortcuts → Plugins): every line becomes one command.
- The **Run copied** button in the status bar does the same thing.

## Settings

- **Shortcut**: Settings → Shortcuts → Plugins → "Run copied command in new terminal".
- **Copy the selection before running**: Settings → Plugins → Run Clipboard in Terminal (off by default).
- **Status bar button**: Settings → Plugins → Run Clipboard → *Show the Run copied button in the status bar*.

## Copy the selection before running (optional)

Off by default. When on, the shortcut first presses Cmd+C / Ctrl+C for you, so selected text runs
anywhere in Orca, not only where *Copy on select* works. With nothing selected it runs the clipboard.

### macOS

1. Turn the option on: Settings → Plugins → Run Clipboard in Terminal.
2. Press the shortcut once; macOS asks to let Orca control the computer.
3. Allow Orca in **System Settings → Privacy & Security → Accessibility** (restart Orca if it still
   doesn't copy).

### Windows

Turn the option on. Nothing else to set up.

### Linux

1. Install `xdotool` (for example `sudo apt install xdotool`).
2. Turn the option on.

Works on X11 only. On Wayland apps can't press keys for you; use *Copy on select* instead.

### Code editor

With nothing selected, Cmd+C / Ctrl+C in Orca's code editor copies the current line, so the shortcut
would run that line. Select the text first, or keep the option off.

## Notes

The clipboard is read on this computer (`pbpaste` on macOS, `Get-Clipboard` on Windows,
`wl-paste`, `xclip` or `xsel` on Linux). It runs whatever is in the clipboard, so copy before you press.

## License

MIT
