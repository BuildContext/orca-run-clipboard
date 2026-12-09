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

function run(file, args) {
  return new Promise((resolve, reject) =>
    // Orca starts workers without LANG, and pbpaste then writes non-UTF-8 (Cyrillic turns into "?").
    execFile(
      file,
      args,
      {
        maxBuffer: 1024 * 1024,
        windowsHide: true,
        encoding: 'utf8',
        env: { ...process.env, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8' }
      },
      (error, stdout) => (error ? reject(error) : resolve(stdout))
    )
  )
}

async function readClipboard() {
  for (const [file, args] of READERS[process.platform] ?? READERS.linux) {
    try {
      return await run(file, args)
    } catch {
      // Try the next reader (Wayland, then X11).
    }
  }
  throw new Error('Could not read the clipboard (install wl-clipboard or xclip on Linux).')
}

// Chat copies of `console` blocks keep their prompts, and Claude Code's shell mode adds "! ";
// in a shell "! cmd && next" negates cmd and skips next, so both prefixes are dropped.
function toCommand(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\s+$/, '').split('\n')
  const prompted = (prefix) => lines.every((line) => line === '' || line.startsWith(prefix))
  const prefix = ['$ ', '! '].find(prompted)
  return (prefix ? lines.map((line) => line.slice(prefix.length)) : lines).join('\n')
}

async function syncStatusBarButton(orca) {
  const visible = (await orca.settings.get('showStatusBarButton')) !== false
  await orca.host.call('statusBar.update', { id: 'run', visible })
}

export default function activate(orca) {
  void syncStatusBarButton(orca)
  orca.settings.onDidChange(() => void syncStatusBarButton(orca))
  orca.commands.register('run-clipboard', async () => {
    const command = toCommand(await readClipboard())
    if (!command.trim()) {
      return 'Clipboard is empty: copy a command first.'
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
  })
}
