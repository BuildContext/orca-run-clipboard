// Reads the clipboard on this computer and runs it in a new terminal of the focused workspace,
// so it runs on that workspace's host (local, SSH or a paired server).
import { execFile } from 'node:child_process'

const READERS = {
  darwin: [['pbpaste', []]],
  win32: [
    [
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Get-Clipboard -Raw'
      ]
    ]
  ],
  linux: [
    ['wl-paste', ['--no-newline']],
    ['xclip', ['-selection', 'clipboard', '-o']],
    ['xsel', ['--clipboard', '--output']]
  ]
}

const WRITERS = {
  darwin: [['pbcopy', []]],
  win32: [
    [
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        '[Console]::InputEncoding = [Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())'
      ]
    ]
  ],
  linux: [
    ['wl-copy', []],
    ['xclip', ['-selection', 'clipboard', '-i']],
    ['xsel', ['--clipboard', '--input']]
  ]
}

// Waits until the shortcut's keys are released (else Cmd+C arrives as Cmd+Shift+C), presses Cmd+C and
// reports whether the pasteboard changed, so an empty selection leaves the clipboard untouched.
const MAC_COPY = `ObjC.import('AppKit');
function copy() {
  const board = $.NSPasteboard.generalPasteboard;
  const before = board.changeCount;
  const held = (1 << 17) | (1 << 18) | (1 << 19) | (1 << 20);
  const start = Date.now();
  while (($.NSEvent.modifierFlags & held) && Date.now() - start < 2000) delay(0.02);
  // Key code 8 is the physical C key: keystroke('c') becomes Cmd+A in Cyrillic layouts.
  Application('System Events').keyCode(8, { using: 'command down' });
  for (let i = 0; i < 30; i++) {
    if (board.changeCount !== before) return 'copied';
    delay(0.02);
  }
  return 'none';
}
copy();`

const COPIERS = {
  darwin: [['osascript', ['-l', 'JavaScript', '-e', MAC_COPY]]],
  win32: [
    [
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "Start-Sleep -Milliseconds 300; Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.SendKeys]::SendWait('^c')"
      ]
    ]
  ],
  linux: [['xdotool', ['key', '--clearmodifiers', 'ctrl+c']]]
}

function run(file, args, input) {
  return new Promise((resolve, reject) => {
    // Orca starts workers without LANG, and pbpaste then writes non-UTF-8 (Cyrillic turns into "?").
    const child = execFile(
      file,
      args,
      {
        maxBuffer: 1024 * 1024,
        windowsHide: true,
        encoding: 'utf8',
        env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' }
      },
      (error, stdout, stderr) => (error ? reject(Object.assign(error, { stderr })) : resolve(stdout))
    )
    if (input !== undefined) {
      child.stdin.end(input)
    }
  })
}

async function firstThatRuns(table, input, failure) {
  let lastError
  for (const [file, args] of table[process.platform] ?? table.linux) {
    try {
      return await run(file, args, input)
    } catch (error) {
      lastError = error
    }
  }
  throw Object.assign(new Error(failure), { cause: lastError })
}

const readClipboard = () =>
  firstThatRuns(READERS, undefined, 'Could not read the clipboard (on Linux install wl-clipboard or xclip).')
const writeClipboard = (text) =>
  firstThatRuns(WRITERS, text, 'Could not write the clipboard (on Linux install wl-clipboard or xclip).')

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Copies Orca's selection and returns it; null when nothing is selected. Throws when keys can't be pressed. */
async function copySelection() {
  if (process.platform === 'darwin') {
    const outcome = await firstThatRuns(COPIERS, undefined, 'Could not press Copy.')
    return outcome.trim() === 'copied' ? readClipboard() : null
  }
  const previous = await readClipboard().catch(() => '')
  // A marker, so an empty selection is told apart from copying the same text again.
  const marker = `orca-run-clipboard:${process.pid}:${Date.now()}`
  await writeClipboard(marker)
  try {
    await firstThatRuns(COPIERS, undefined, 'Could not press Copy.')
  } catch (error) {
    await writeClipboard(previous).catch(() => {})
    throw error
  }
  for (let waited = 0; waited < 600; waited += 50) {
    const text = await readClipboard().catch(() => marker)
    if (text !== marker) {
      return text
    }
    await delay(50)
  }
  await writeClipboard(previous).catch(() => {})
  return null
}

function accessibilityHint(error) {
  const stderr = String(error.cause?.stderr ?? '')
  if (process.platform === 'darwin') {
    return /not allowed|1002|assistive/i.test(stderr)
      ? 'Ran the clipboard. To run selected text too, allow Orca in System Settings → Privacy & Security → Accessibility.'
      : `Ran the clipboard; could not copy the selection (${stderr.trim() || error.message}).`
  }
  if (process.platform === 'win32') {
    return `Ran the clipboard; could not press Ctrl+C (${stderr.trim() || error.message}).`
  }
  return process.env.WAYLAND_DISPLAY && !process.env.DISPLAY
    ? "Ran the clipboard. Copying the selection doesn't work on Wayland: turn on Orca's Copy on select instead."
    : "Ran the clipboard. To run selected text too, install xdotool, or turn on Orca's Copy on select."
}

// Chat copies of `console` blocks keep their prompts, and Claude Code's shell mode adds "! ";
// in a shell "! cmd && next" negates cmd and skips next, so both prefixes are dropped.
function toCommand(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\s+$/, '').split('\n')
  const prompted = (prefix) => lines.every((line) => line === '' || line.startsWith(prefix))
  const prefix = ['$ ', '! '].find(prompted)
  return (prefix ? lines.map((line) => line.slice(prefix.length)) : lines).join('\n')
}

async function runInNewTerminal(orca, text) {
  const command = toCommand(text)
  if (!command.trim()) {
    return 'Nothing to run: copy or select a command first.'
  }
  const context = await orca.host.call('workspace.readContext', {})
  if (!context?.workspaceId) {
    return 'Open a workspace first.'
  }
  const firstLine = command.split('\n')[0]
  const title = firstLine.length > 40 ? `${firstLine.slice(0, 39)}…` : firstLine
  const { terminalId } = await orca.host.call('terminal.create', {
    workspaceId: context.workspaceId,
    title,
    command
  })
  await orca.host.call('terminal.focus', { terminalId })
}

async function syncStatusBarButton(orca) {
  const visible = (await orca.settings.get('showStatusBarButton')) !== false
  await orca.host.call('statusBar.update', { id: 'run', visible })
}

export default function activate(orca) {
  void syncStatusBarButton(orca)
  orca.settings.onDidChange(() => void syncStatusBarButton(orca))
  // With runSelection on, selected text wins; otherwise (or with nothing selected) the clipboard runs.
  orca.commands.register('run-clipboard', async () => {
    let hint
    if ((await orca.settings.get('runSelection')) === true) {
      try {
        const selection = await copySelection()
        if (selection !== null) {
          return runInNewTerminal(orca, selection)
        }
      } catch (error) {
        hint = accessibilityHint(error)
      }
    }
    return (await runInNewTerminal(orca, await readClipboard())) ?? hint
  })
}
