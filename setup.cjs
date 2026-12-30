const { spawnSync } = require('node:child_process')
const { existsSync, readFileSync, mkdirSync, writeFileSync } = require('node:fs')
const { join, delimiter, resolve } = require('node:path')

const versions = {
  '@vue/language-server': '3.4.5',
  'typescript-language-server': '6.1.0',
  typescript: '5.9.3',
  'vue-tsc': '3.4.5',
}

// Windows npm.cmd 需要 cmd.exe。仅传入本文件定义的固定参数，避开项目下的同名脚本。
function npm(args, capture = false) {
  const win = process.platform === 'win32'
  const result = spawnSync(win ? process.env.ComSpec : 'npm',
    win ? ['/d', '/c', 'npm.cmd', ...args] : args, {
      cwd: __dirname, windowsHide: true, encoding: 'utf8',
      stdio: capture ? ['ignore', 'pipe', 'inherit'] : 'inherit'
    })
  if (result.error || result.status !== 0) {
    throw new Error('npm 执行失败。请检查 Node.js、npm、网络和全局安装目录的写入权限。')
  }
  return capture ? result.stdout.trim() : ''
}

function globalRoot() {
  const root = npm(['root', '-g'], true)
  if (!root) throw new Error('无法确定 npm 全局目录。')
  return root
}

function installFilter(root) {
  const dir = join(root, 'winc-vue3-completion-filter')
  installFile(dir, 'vue-adapter.cjs', 'vue-adapter.cjs')
  installFile(dir, 'completion-filter.cjs', 'index.js')
}

function installFile(dir, file, name) {
  const target = join(dir, name)
  const source = readFileSync(join(__dirname, file), 'utf8')
  if (existsSync(target)) {
    const current = readFileSync(target, 'utf8')
    if (current === source) return
    if (!current.startsWith('// Winc Vue 3 ·')) throw new Error('已有同名文件，请检查 ' + target)
  }
  mkdirSync(dir, { recursive: true })
  writeFileSync(target, source)
}

function setup() {
  const [major, minor, patch] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && (minor < 22 || (minor === 22 && patch < 2)))) {
    throw new Error('请先安装 Node.js 22.22.2 或更高版本。')
  }
  console.log('正在检查 npm 全局工具…')
  const root = globalRoot()
  const win = process.platform === 'win32'
  const bin = resolve(root, win ? '..' : '../../bin')
  const tools = Object.entries(versions)
  function ready([name, version]) {
    try {
      const pkg = JSON.parse(readFileSync(join(root, name, 'package.json'), 'utf8'))
      return pkg.version === version && Object.entries(pkg.bin).every(([command, file]) =>
        existsSync(join(root, name, file)) && existsSync(join(bin, command + (win ? '.cmd' : ''))))
    } catch {
      return false
    }
  }
  if (!tools.every(ready)) {
    const packages = tools.map(([name, version]) => name + '@' + version)
    console.log('正在全局安装', packages.join(' '))
    npm(['install', '-g', '--ignore-scripts', '--no-audit', '--no-fund', ...packages])
    if (!tools.every(ready)) throw new Error('工具安装不完整，请检查 ' + root)
  }
  installFilter(root)
  const normalize = dir => win ? resolve(dir).toLowerCase() : resolve(dir)
  if (!process.env.PATH.split(delimiter).some(dir => normalize(dir) === normalize(bin))) {
    console.warn('请将以下目录加入 PATH 后重启 Winc：', bin)
  }
  console.log('四项工具已就绪。首次安装或升级后请重启 Winc。')
}

module.exports = { globalRoot, versions, installFilter }
if (require.main === module) {
  try {
    if (process.argv[2] === '--filter-only') {
      installFilter(globalRoot())
      console.log('Vue 服务适配层和补全过滤器已安装，请重启 Winc。')
    } else {
      setup()
    }
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
