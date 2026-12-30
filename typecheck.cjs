const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const config = ['tsconfig.app.json', 'tsconfig.json'].find(file => fs.existsSync(file))
if (!config) {
  console.error('请在 Winc 中打开包含 tsconfig.app.json 或 tsconfig.json 的项目目录。')
  process.exit(1)
}
let cli
try {
  cli = require.resolve('vue-tsc/bin/vue-tsc.js', { paths: [process.cwd()] })
} catch {
  try {
    const root = require('./setup.cjs').globalRoot()
    cli = require.resolve(path.join(root, 'vue-tsc/bin/vue-tsc.js'))
  } catch {
    console.error('未找到 vue-tsc。请运行「Vue 3 · 一键安装语言工具」或在项目中安装 vue-tsc 和 TypeScript。')
    process.exit(1)
  }
}
console.log('正在检查', path.resolve(config))
const result = spawnSync(process.execPath, [cli, '--noEmit', '--project', config], { stdio: 'inherit' })
if (result.error) throw result.error
if (result.status === 0) console.log('类型检查通过')
process.exitCode = result.status ?? 1
