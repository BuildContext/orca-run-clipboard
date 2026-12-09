// Reads the clipboard on this computer and runs it in a new terminal of the focused workspace,
// so it runs on that workspace's host (local, SSH or a paired server).
import { execFile } from 'node:child_process'

const READERS = {
  darwin: [['pbpaste', []]],
  win32: [['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Get-Clipboard -Raw']]],
  linux: [
    ['wl-paste', ['--no-newline']],
    ['xclip', ['-selection', 'clipboard', '-o']],
    ['xsel', ['--clipboard', '--output']]
  ]
}

function run(file, args) {
  return new Promise((resolve, reject) =>
    execFile(file, args, { maxBuffer: 1024 * 1024, windowsHide: true }, (error, stdout) =>
      error ? reject(error) : resolve(stdout)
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

// Chat copies of `console` blocks keep their prompts; drop a leading "$ " so they still run.
function toCommand(text) {
  const lines = text.replace(/\r\n/g, '\n').replace(/\s+$/, '').split('\n')
  return lines.every((line) => line === '' || line.startsWith('$ '))
    ? lines.map((line) => line.slice(2)).join('\n')
    : lines.join('\n')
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
