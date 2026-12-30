import { test } from 'node:test'
import assert from 'node:assert/strict'
import ts from 'typescript'
import init from '../completion-filter.cjs'

test('仅从标签名候选中移除 Vue 小写 API，保留组件、属性和表达式补全', () => {
  const content = '<Pr :title="provide" />'
  const node = { tag: 'Pr', loc: { start: { offset: 0 }, end: { offset: content.length } } }
  const template = { lang: 'html', startTagEnd: 0, content, ast: { children: [node] } }
  const entries = ['provide', 'Transition', 'ProfileCard'].map(name => ({
    name, hasAction: true, source: name === 'ProfileCard' ? './ProfileCard.vue' : 'vue'
  }))
  const service = init({ typescript: ts }).create({
    project: { __vue__: { getScript: () => ({ generated: { root: { ir: { template } } } }) } },
    languageService: { getCompletionsAtPosition: () => ({ entries }) }
  })
  assert.deepEqual(service.getCompletionsAtPosition('App.vue', 3).entries, entries.slice(1))
  for (const offset of [6, 14]) assert.equal(service.getCompletionsAtPosition('App.vue', offset).entries, entries)
})

test('收到取消信号后停止计算，不调用下游补全和悬停', () => {
  const service = init({ typescript: ts }).create({
    languageServiceHost: { getCancellationToken: () => ({ isCancellationRequested: () => true }) },
    languageService: { getCompletionsAtPosition: assert.fail, getQuickInfoAtPosition: assert.fail }
  })
  assert.throws(() => service.getCompletionsAtPosition('App.vue', 1), ts.OperationCanceledException)
  assert.throws(() => service.getQuickInfoAtPosition('App.vue', 1), ts.OperationCanceledException)
})

test('只拦截已导入组件的同名类型，保留接口和其他类型导入', () => {
  const plain = "import AlarmDetailDrawer from './alarm-detail-drawer.vue'"
  const typed = "import type AlarmDetailDrawer from './alarm-detail-drawer.vue'"
  const keep = [plain, 'import { type DrawerProps } from "./types"', ', type DrawerProps',
    "import type { EquListParams } from '@/api/equ/type'",
    "import type Other from './other.vue'"]
  const source = ts.createSourceFile('App.vue', plain, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS)
  const edits = [...keep, typed]
  const codeActions = edits.map(newText => ({ changes: [{ textChanges: [{ newText }] }] }))
  const entries = edits.map(insertText => ({ insertText }))
  const service = init().create({ languageService: {
    getProgram: () => ({ getSourceFile: () => source }),
    getCompletionEntryDetails: () => ({ codeActions }),
    getCompletionsAtPosition: () => ({ entries })
  } })
  assert.deepEqual(service.getCompletionEntryDetails('App.vue').codeActions, codeActions.slice(0,-1))
  assert.deepEqual(service.getCompletionsAtPosition('App.vue').entries, entries.slice(0,-1))
  assert.equal(service.getCompletionEntryDetails('main.ts').codeActions.length, edits.length)
  assert.equal(service.getCompletionsAtPosition('main.ts').entries.length, edits.length)
})
