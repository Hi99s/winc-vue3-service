const vscode = require('vscode')
const path = require('node:path')
const fs = require('node:fs')

exports.run = async () => {
  let timer
  try {
    await Promise.race([probe(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('VS Code Vue probe timed out')), 60000)
    })])
  } finally {
    clearTimeout(timer)
  }
}

async function probe() {
  for (let i = 0; i < 50 && !vscode.extensions.getExtension('vscode.typescript-language-features'); i++) {
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  const doc = await vscode.workspace.openTextDocument(path.resolve(__dirname, '../fixture/Editor.vue'))
  await vscode.window.showTextDocument(doc)
  const vue = vscode.extensions.getExtension('Vue.volar')
  if (!vue) throw Error('Vue.volar unavailable')
  await vue.activate()
  const report = { vscode: vscode.version, vue: vue.packageJSON.version }
  const query = (method, offset) => vscode.commands.executeCommand(
    'vscode.execute' + method + 'Provider', doc.uri, doc.positionAt(offset))
  const line = doc.getText().lastIndexOf('<ProfileCard')
  for (let i = 0; i < 20; i++) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    for (const [key, token, delta] of [
      ['component', '<Profile', 4], ['prop', 'display-name', 3],
      ['event', '@save', 2], ['directive', 'v-if', 2], ['handler', 'persist', 2]
    ]) {
      const pos = doc.getText().indexOf(token, line) + delta
      const hover = await query('Hover', pos)
      report[key] = { hover: hover.flatMap(h => h.contents.map(c => c.value)) }
      if (key === 'handler') continue
      const list = await query('CompletionItem', pos)
      report[key].labels = list.items.map(i => i.label.label ?? i.label)
        .filter(name => /^(profile-?card|:?display-?name|@?save|v-if)$/i.test(name))
    }
    if (report.handler.hover.length && report.prop.labels.includes(':display-name') &&
        report.component.hover.length && !JSON.stringify(report).includes('(loading...)')) break
  }
  if (!report.handler.hover.length || !report.component.hover.length ||
      !report.prop.labels.includes(':display-name') || JSON.stringify(report).includes('(loading...)')) {
    throw Error('Vue language service did not become ready')
  }
  const auto = await vscode.workspace.openTextDocument(path.resolve(__dirname, '../fixture/Auto.vue'))
  await vscode.window.showTextDocument(auto)
  for (let i = 0; i < 5; i++) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    const result = await vscode.commands.executeCommand('vscode.executeCompletionItemProvider',
      auto.uri, auto.positionAt(auto.getText().indexOf('<p ') + 2))
    report.autoImport = result.items.filter(i => (i.label.label ?? i.label) === 'ProfileCard')
      .map(i => ({ label: 'ProfileCard', detail: i.detail, edits: i.additionalTextEdits?.map(e => e.newText) }))
    if (report.autoImport.length) break
  }
  console.log(JSON.stringify(report))
  if (process.env.WINC_PROBE_OUTPUT) fs.writeFileSync(process.env.WINC_PROBE_OUTPUT, JSON.stringify(report, null, 2))
}
