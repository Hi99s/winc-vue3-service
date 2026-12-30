import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, delimiter } from 'node:path'
import { spawnSync } from 'node:child_process'
import { versions } from '../setup.cjs'

const plugin = JSON.parse(readFileSync('plugin.json'))
const pkg = JSON.parse(readFileSync('package.json'))
const setup = plugin.contributes.commands.find(command => command.id === 'setup')

test('安装命令必须经确认，工具版本与测试环境一致', () => {
  assert.equal(plugin.version, pkg.version)
  assert.ok(setup.confirm.includes('全局'))
  assert.equal(setup.shell, false)
  assert.deepEqual(setup.args, ['${plugin:dir}/setup.cjs', '${plugin:dir}/completion-filter.cjs', '${plugin:dir}/vue-adapter.cjs'])
  for (const [name, version] of Object.entries(versions)) {
    assert.equal(pkg.devDependencies[name], version)
  }
})

test('独立 npm 前缀安装、离线重用和全局类型检查', {
  skip: process.env.WINC_TEST_INSTALL !== '1'
}, () => {
  const base = mkdtempSync(join(tmpdir(), 'winc vue test '))
  const prefix = join(base, 'tools')
  const bin = process.platform === 'win32' ? prefix : join(prefix, 'bin')
  const env = { ...process.env, npm_config_prefix: prefix, PATH: bin + delimiter + process.env.PATH }
  const app = join(base, 'app')
  mkdirSync(app)
  const run = file => {
    const result = spawnSync(process.execPath, [join(base, file)], {
      cwd: app, env, encoding: 'utf8', timeout: 180000
    })
    assert.equal(result.status, 0, result.stdout + result.stderr)
    return result.stdout
  }
  for (const file of ['setup.cjs', 'typecheck.cjs', 'completion-filter.cjs', 'vue-adapter.cjs']) cpSync(file, join(base, file))
  console.log('正在隔离目录安装工具', base)
  assert.match(run('setup.cjs'), /正在全局安装/)
  env.npm_config_offline = 'true'
  assert.doesNotMatch(run('setup.cjs'), /正在全局安装/)
  writeFileSync(join(app, 'tsconfig.json'), '{"include":["*.ts"]}')
  writeFileSync(join(app, 'index.ts'), 'const title: string = "Vue"')
  assert.match(run('typecheck.cjs'), /类型检查通过/)
})
