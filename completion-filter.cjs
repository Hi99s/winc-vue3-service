// Winc Vue 3 · 仅拦截与已有组件值导入重名的默认类型导入。
const componentType = /\bimport\s+type\s+([\w$\p{ID_Start}]+)\s+from\s+['"][^'"]+\.vue['"]/u

function duplicateChecker(service, file) {
  let bindings
  return text => {
    const match = componentType.exec(text)
    if (!match) return false
    // 只在遇到组件类型导入时读取 TS 已解析的语法树，避免扫描补全列表时反复解析。
    if (!bindings) {
      bindings = new Set()
      const source = service.getProgram()?.getSourceFile(file)
      for (const node of source?.statements ?? []) {
        const clause = node.importClause
        if (clause?.name && !clause.isTypeOnly && node.moduleSpecifier.text.endsWith('.vue')) {
          bindings.add(clause.name.text)
        }
      }
    }
    return bindings.has(match[1])
  }
}

const { createAdapter } = require('./vue-adapter.cjs')

module.exports = function init({ typescript } = {}) {
  return {
    create(info) {
      const service = info.languageService
      const adapter = createAdapter(typescript, info)
      const proxy = Object.create(null)
      proxy.getQuickInfoAtPosition = (file, pos, ...args) => {
        adapter.check()
        const original = service.getQuickInfoAtPosition(file, pos, ...args)
        return adapter.hover(file, pos, original)
      }
      proxy.getCompletionEntryDetails = (file, ...args) => {
        adapter.check()
        const details = service.getCompletionEntryDetails(file, ...args)
        if (!file.endsWith('.vue') || !details?.codeActions?.length) return details
        const duplicate = duplicateChecker(service, file)
        const codeActions = details.codeActions.filter(action =>
          !action.changes.some(change => change.textChanges.some(edit => duplicate(edit.newText))))
        return codeActions.length === details.codeActions.length ? details : { ...details, codeActions }
      }
      proxy.getCompletionsAtPosition = (file, ...args) => {
        adapter.check()
        const result = service.getCompletionsAtPosition(file, ...args)
        if (!result || !file.endsWith('.vue')) return result
        const duplicate = duplicateChecker(service, file)
        const keep = adapter.completionFilter(file, args[0])
        const entries = result.entries.filter((entry, index) =>
          keep(entry, index) && (!entry.insertText || !duplicate(entry.insertText)))
        return entries.length === result.entries.length ? result : { ...result, entries }
      }
      return new Proxy(service, {
        get(target, key) { return proxy[key] ?? target[key] }
      })
    }
  }
}
