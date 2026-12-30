import { existsSync } from 'node:fs'
import { delimiter, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'

// Windows 的 winc.cmd 会添加 --launcher，CLI 子命令需直接运行 winc.exe。
let cli = 'winc'
if (process.platform === 'win32') {
  cli = 'winc.exe'
  for (const entry of process.env.PATH.split(delimiter)) {
    const dir = entry.replace(/^"|"$/g, '')
    if (!dir) continue
    if (existsSync(resolve(dir, 'winc.exe'))) {
      cli = resolve(dir, 'winc.exe')
      break
    }
    if (existsSync(resolve(dir, 'winc.cmd')) && existsSync(resolve(dir, '../winc.exe'))) {
      cli = resolve(dir, '../winc.exe')
      break
    }
  }
}
const result = spawnSync(cli, ['plugin', ...process.argv.slice(2)], {
  encoding: 'utf8', windowsHide: true
})
if (result.error) throw result.error
process.stdout.write(result.stdout)
process.stderr.write(result.stderr)
process.exitCode = result.status ?? 1
