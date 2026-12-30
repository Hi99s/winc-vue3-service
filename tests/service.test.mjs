import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import rpc from 'vscode-jsonrpc/node.js'

const root = resolve('tests/fixture')
const rootUri = pathToFileURL(root).href
const uri = rootUri + '/App.vue'
const text = readFileSync(resolve(root, 'App.vue'), 'utf8')
const manifest = JSON.parse(readFileSync('plugin.json'))
const platform = { win32: 'windows', darwin: 'macos' }[process.platform] ?? 'linux'
const [vue, ts] = manifest.contributes.languageServers.filter(s => s.platforms.includes(platform))

test('各平台启动命令和 v3ts 片段顺序', () => {
  for (const os of ['windows', 'macos', 'linux']) {
    const servers = manifest.contributes.languageServers.filter(s => s.platforms.includes(os))
    const ext = os === 'windows' ? '.cmd' : ''
    assert.deepEqual(servers.map(s => s.command), ['vue-language-server' + ext, 'typescript-language-server' + ext])
    for (const server of servers) assert.ok(manifest.permissions.some(p => p.command === server.command))
  }
  const snippets = JSON.parse(readFileSync(manifest.contributes.snippets[0].path))
  const body = Object.values(snippets).find(s => s.prefix === 'v3ts').body
  assert.deepEqual(body.filter(line => /^<[a-z]/.test(line)), ['<template>', '<script setup lang="ts">', '<style scoped>'])
})

test('项目类型检查', () => {
  const result = spawnSync(process.execPath, [resolve('typecheck.cjs')], { cwd: root, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test('Vue 与 TS 协作', { timeout: 30000 }, async t => {
  const start = performance.now()
  function launch(server) {
    const windows = platform === 'windows'
    const child = spawn(windows ? process.env.ComSpec : server.command,
      windows ? ['/d', '/c', server.command, ...server.args] : server.args, {
      cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit']
    })
    const client = rpc.createMessageConnection(
      new rpc.StreamMessageReader(child.stdout), new rpc.StreamMessageWriter(child.stdin))
    t.after(() => { client.dispose(); child.kill() })
    client.onRequest('workspace/configuration', ({ items }) => items.map(() => null))
    client.listen()
    return client
  }

  console.log('启动语言服务器')
  const types = launch(ts)
  const sfc = launch(vue)
  const options = JSON.parse(JSON.stringify(vue.companion.initializationOptions)
    .replace('"${server:package}"', JSON.stringify(resolve('node_modules', vue.npmPackage.name))))
  let project
  sfc.onNotification('tsserver/request', async ([id, command, args]) => {
    const result = await types.sendRequest('workspace/executeCommand', {
      command: 'typescript.tsserverRequest', arguments: [command, args, { isAsync: false, expectsResult: true }]
    })
    if (command === '_vue:projectInfo') project = result?.body?.configFileName
    await sfc.sendNotification('tsserver/response', [id, result?.body])
  })
  for (const client of [types, sfc]) {
    await client.sendRequest('initialize', {
      processId: process.pid, rootUri, workspaceFolders: [{ uri: rootUri, name: 'fixture' }],
      capabilities: { textDocument: { diagnostic: {}, publishDiagnostics: {} } },
      initializationOptions: client === types ? options : {}
    })
    await client.sendNotification('initialized', {})
    await client.sendNotification('textDocument/didOpen', {
      textDocument: { uri, text, languageId: 'vue', version: 1 }
    })
  }
  const request = (method, character) => types.sendRequest('textDocument/' + method, {
    textDocument: { uri }, position: { line: 4, character }
  })
  const at = text.split('\n')[4].indexOf('name')
  const initial = await types.sendRequest('textDocument/hover', {
    textDocument: { uri }, position: { line: 1, character: 15 }
  })
  assert.match(JSON.stringify(initial), /interface User/)
  const symbols = await sfc.sendRequest('textDocument/documentSymbol', { textDocument: { uri } })
  assert.ok(symbols.some(symbol => symbol.name.includes('template')))
  assert.ok(project?.endsWith('fixture/tsconfig.json'))
  const hover = await request('hover', at + 1)
  assert.match(JSON.stringify(hover), /string/)
  console.log('启动到首次悬停耗时 %d ms', Math.round(performance.now() - start))
  const completion = await request('completion', at)
  assert.ok((completion.items ?? completion).some(item => item.label === 'name'))
  const definitions = await request('definition', at + 1)
  assert.ok(definitions.some(loc => (loc.uri ?? loc.targetUri).endsWith('/types.ts')))
  const rename = await types.sendRequest('textDocument/rename', {
    textDocument: { uri }, position: { line: 4, character: at + 1 }, newName: 'displayName'
  })
  assert.match(JSON.stringify(rename), /displayName/)
  const times = []
  for (let i = 0; i < 11; i++) {
    const before = performance.now()
    assert.ok(await request('hover', at + 1))
    times.push(performance.now() - before)
  }
  console.log('重复悬停中位数 %d ms', Math.round(times.sort((a,b) => a-b)[5]))
  const diagnostic = new Promise(resolve => {
    types.onNotification('textDocument/publishDiagnostics', report => {
      console.log(report.uri, report.diagnostics.map(d => d.message))
      if (report.uri.endsWith('/App.vue') && report.diagnostics.some(d => d.message.includes('toFixed'))) resolve()
    })
  })
  for (const client of [types, sfc]) {
    await client.sendNotification('textDocument/didChange', {
      textDocument: { uri, version: 2 },
      contentChanges: [{ text: text.replace('toUpperCase', 'toFixed') }]
    })
  }
  await diagnostic
  for (const client of [sfc, types]) {
    await client.sendRequest('shutdown')
    await client.sendNotification('exit')
  }
})
