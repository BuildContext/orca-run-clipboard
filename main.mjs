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

const FENCE = /^\s*(`{3,}|~{3,})[\w+.-]*\s*$/

// Text selected in a terminal agent (omp, etc.) keeps the code block's ``` lines, which the shell would
// read as command substitution: keep only what is inside the fences (an unclosed one runs to the end).
function stripFences(lines) {
  const fences = lines.flatMap((line, i) => (FENCE.test(line) ? [i] : []))
  if (fences.length === 0) {
    return lines
  }
  const nonEmpty = lines.flatMap((line, i) => (line.trim() ? [i] : []))
  if (fences.length === 1 && fences[0] === nonEmpty.at(-1)) {
    return lines.slice(0, fences[0])
  }
  const kept = []
  for (let k = 0; k < fences.length; k += 2) {
    kept.push(...lines.slice(fences[k] + 1, fences[k + 1] ?? lines.length))
  }
  return kept
}

// Terminal UIs indent code blocks; drop the indentation every line shares.
function dedent(lines) {
  const indents = lines.filter((line) => line.trim()).map((line) => line.match(/^[ \t]*/)[0].length)
  const common = indents.length ? Math.min(...indents) : 0
  return common ? lines.map((line) => line.slice(common)) : lines
}

// Programs that, left without arguments at the end of a line, would wait for input instead of running.
const NEEDS_ARGUMENT = new Set([
  'bash', 'sh', 'zsh', 'fish', 'dash', 'python', 'python3', 'node', 'bun', 'deno', 'ruby', 'perl',
  'sudo', 'env', 'exec', 'source', '.', 'nohup', 'time', 'xargs', 'npx', 'bunx', 'uv', 'uvx'
])

// A selection copied from a terminal turns soft-wrapped lines into hard ones, so a long command arrives
// split in two. Join a line to the next when the split can't be meant: the next line starts with a flag or
// an operator, or this line ends with a bare interpreter such as "/bin/bash".
function wrappedHere(line, next) {
  if (/\\$/.test(line) || /(&&|\|\||\|)\s*$/.test(line)) {
    return false
  }
  if (/^(-{1,2}[\w-]|&&|\|\||\||;|>|<|2>)/.test(next.trim())) {
    return true
  }
  const lastCommand = line.split(/&&|\|\||[|;]/).at(-1).trim()
  return !/\s/.test(lastCommand) && NEEDS_ARGUMENT.has(lastCommand.split('/').at(-1))
}

function unwrap(lines) {
  if (lines.some((line) => line.includes('<<'))) {
    return lines // a heredoc's lines are data
  }
  const out = []
  for (const line of lines) {
    const last = out.at(-1)
    if (last !== undefined && last.trim() && line.trim() && wrappedHere(last, line)) {
      out[out.length - 1] = `${last.trimEnd()} ${line.trim()}`
    } else {
      out.push(line)
    }
  }
  return out
}

// Chat copies of `console` blocks keep their prompts, and Claude Code's shell mode adds "! ";
// in a shell "! cmd && next" negates cmd and skips next, so both prefixes are dropped.
function toCommand(text, { oneLine = false } = {}) {
  let lines = stripFences(text.replace(/\r\n/g, '\n').replace(/\s+$/, '').split('\n'))
  const prompted = (prefix) => lines.every((line) => line === '' || line.startsWith(prefix))
  const prefix = ['$ ', '! '].find(prompted)
  lines = dedent(prefix ? lines.map((line) => line.slice(prefix.length)) : lines)
  if (oneLine) {
    return lines.map((line) => line.trim()).filter(Boolean).join(' ')
  }
  return unwrap(lines).join('\n').replace(/^\n+|\s+$/g, '')
}

async function runInNewTerminal(orca, text, options) {
  const command = toCommand(text, options)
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
  const runCopied = (options) => async () => {
    let hint
    if ((await orca.settings.get('runSelection')) === true) {
      try {
        const selection = await copySelection()
        if (selection !== null) {
          return runInNewTerminal(orca, selection, options)
        }
      } catch (error) {
        hint = accessibilityHint(error)
      }
    }
    return (await runInNewTerminal(orca, await readClipboard(), options)) ?? hint
  }
  orca.commands.register('run-clipboard', runCopied())
  // For a wrap the automatic joining misses: every line becomes part of one command.
  orca.commands.register('run-clipboard-one-line', runCopied({ oneLine: true }))
}
