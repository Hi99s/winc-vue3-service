// Winc Vue 3 · 适配 Vue 3.4.5 的虚拟文件和 tsserver 接口。
const kebab = name => name.replace(/\B[A-Z]/g, c => '-' + c).toLowerCase()
const parts = text => [{ kind: 'text', text }]
const directives = new Map([
  ['v-if', '条件为真时渲染元素。'],
  ['v-show', '通过 display 切换元素的可见性。'],
  ['v-for', '遍历数据并为每项渲染元素。'],
  ['v-model', '绑定值并监听对应的更新事件。'],
  ['v-bind', '动态绑定属性或组件参数。'],
  ['v-on', '监听 DOM 或组件事件。'],
  ['v-slot', '声明具名或作用域插槽。']
])

// 仅处理开始标签中的名称。表达式、注释、文本和其他语言交回官方服务。
function context(template, position) {
  if (!template?.ast || template.lang !== 'html') return
  const offset = position - template.startTagEnd
  if (offset < 0 || offset > template.content.length) return
  let children = template.ast.children
  while (children) {
    const node = children.find(n => n.loc.start.offset <= offset && offset <= n.loc.end.offset)
    if (!node) return
    if (!node.tag) {
      children = node.branches ?? node.children
      continue
    }
    const start = node.loc.start.offset
    const tagEnd = start + 1 + node.tag.length
    if (offset > start && offset <= tagEnd) {
      return { tag: node.tag, name: node.tag, start: template.startTagEnd + start + 1, component: true }
    }
    // 编译器会从 props 移除 v-if 和 v-for。按原始位置跳过完整的属性值。
    const attr = /\s+([^\s=/>]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?/y
    attr.lastIndex = tagEnd
    while (attr.lastIndex <= offset) {
      const match = attr.exec(template.content)
      if (!match) break
      const name = match[1]
      const a = match.index + match[0].search(/\S/)
      if (offset >= a && offset <= a + name.length) {
        return { tag: node.tag, name, start: template.startTagEnd + a }
      }
      if (offset < attr.lastIndex) return
    }
    children = node.children
  }
}

function createAdapter(ts, info) {
  const cache = new WeakMap()
  function check() {
    const token = info.languageServiceHost?.getCancellationToken?.()
    if (token?.isCancellationRequested()) throw new ts.OperationCanceledException()
  }
  function tokenAt(file, position) {
    const vue = info.project?.__vue__
    if (!ts || !vue?.getScript || !file.endsWith('.vue')) return
    check()
    const ir = vue.getScript(file)?.generated?.root?.ir
    return context(ir?.template, position)
  }
  function lookup(file, position) {
    const token = tokenAt(file, position)
    if (!token) return
    if (!token.component && directives.has(token.name)) {
      return { token, entry: { type: token.name, doc: directives.get(token.name) } }
    }
    const program = info.languageService.getProgram()
    const source = program?.getSourceFile(file)
    if (!source) return
    const checker = program.getTypeChecker()
    let imports = cache.get(program)
    if (!imports) cache.set(program, imports = new WeakMap())
    let components = imports.get(source)
    if (!components) {
      components = new Map()
      for (const stmt of source.statements) {
        const clause = stmt.importClause
        if (!clause?.name || clause.isTypeOnly || !stmt.moduleSpecifier.text.endsWith('.vue')) continue
        const binding = { id: clause.name }
        components.set(clause.name.text, binding)
        components.set(kebab(clause.name.text), binding)
      }
      imports.set(source, components)
    }
    const component = components.get(token.tag)
    if (!component) return
    // 仅在元数据完整时缓存。Program 更新时连同依赖文件的旧类型一起失效。
    const meta = component.meta ??= describe(component.id.text, component.id)
    return { token, entry: token.component ? meta : meta?.attrs.get(token.name) }

    function describe(name, id) {
      const ctor = checker.getTypeAtLocation(id).getConstructSignatures()[0]
      const props = ctor?.getReturnType().getProperty('$props')
      if (!props) return
      const members = checker.getTypeOfSymbolAtLocation(props, id).getProperties()
      const lines = [], attrs = new Map()
      for (const member of members) {
        check()
        if (/^(key|ref|ref_for|ref_key|class|style|onVnode.*)$/.test(member.name)) continue
        const event = /^on[A-Z]/.test(member.name)
        const label = event ? '@' + kebab(member.name.slice(2)) : kebab(member.name)
        const type = checker.typeToString(checker.getTypeOfSymbolAtLocation(member, id), id, ts.TypeFormatFlags.NoTruncation)
        const doc = ts.displayPartsToString(member.getDocumentationComment(checker))
        const signature = label + (member.flags & ts.SymbolFlags.Optional ? '?' : '') + ': ' + type
        lines.push(signature + (doc ? '  // ' + doc : ''))
        attrs.set(label, { type: signature, doc })
        if (!event) attrs.set(':' + label, { type: signature, doc })
      }
      const symbol = checker.getSymbolAtLocation(id)
      const target = symbol && (symbol.flags & ts.SymbolFlags.Alias) && checker.getAliasedSymbol(symbol)
      const path = target?.declarations?.[0]?.getSourceFile().fileName
      const setup = path && info.project.__vue__.getScript(path)?.generated?.root?.ir?.scriptSetup
      const first = setup?.ast.statements[0]
      const comment = first && ts.isExpressionStatement(first) && first.expression.expression?.text === 'defineProps'
        ? first.jsDoc?.[0]?.comment : undefined
      const doc = typeof comment === 'string' ? comment : ts.displayPartsToString(ctor.getDocumentationComment(checker))
      return { type: name + ' {\n  ' + lines.join('\n  ') + '\n}', doc, attrs }
    }
  }

  return {
    check,
    completionFilter(file, position) {
      const tag = tokenAt(file, position)?.component
      // TS 的 Vue 组合式 API 自动导入会混入标签列表。保留内置组件和用户组件。
      return (entry, index) => {
        if ((index & 127) === 0) check()
        return !(tag && entry.hasAction && entry.source === 'vue' && /^[a-z]/.test(entry.name))
      }
    },
    hover(file, pos, original) {
      const data = lookup(file, pos)
      const entry = data?.entry
      if (!entry) return original
      return { kind: 'property', kindModifiers: '', ...original,
        textSpan: { start: data.token.start, length: data.token.name.length },
        displayParts: parts(entry.type),
        documentation: entry.doc ? parts(entry.doc) : original?.documentation }
    }
  }
}

module.exports = { createAdapter }
