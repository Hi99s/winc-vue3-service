# Vue 3 + TypeScript for Winc

为 [Winc](https://github.com/DEEIX-AI/Winc) 提供 Vue 3 单文件组件支持。使用 Vue 官方语言工具，在模板和 `<script setup lang="ts">` 中提供类型提示、补全、诊断、跳转和重命名。另含 8 个代码片段和手动类型检查命令。

## 从 Git 地址安装

准备好 Winc 0.4.0 或更高版本、Git、Node.js ≥ 22.22.2 和 npm。请确保 Winc 能在 PATH 中找到它们。

1. 进入 **设置 → 插件 → 添加插件 → 从 Git 地址安装**，粘贴下面的地址并安装。

   ```text
   https://github.com/Hi99s/winc-vue3-service.git
   ```

2. 在「已安装」中开启 **Vue 3 + TypeScript**，核对来源和进程权限。仅安装插件不会自动运行 npm。
3. 打开本机 Vue 项目，在 Winc 命令面板搜索 **一键安装语言工具**，选择 **Vue 3 · 一键安装语言工具** 并确认。终端显示「四项工具已就绪」后重启 Winc。
4. 打开项目里的 `.vue` 文件，按提示允许启动语言服务。输入 `v3ts` 选择组件片段，或按下文验证悬停提示。

**一键安装的范围**包括 `@vue/language-server@3.4.5`、`typescript-language-server@6.1.0`、`typescript@5.9.3` 和 `vue-tsc@3.4.5`。命令使用当前 Node.js 的 npm 全局目录，不修改项目依赖或锁文件。四个工具版本和入口均匹配时跳过安装。否则将统一安装上述版本，可能升级或降级全局工具，影响其他编辑器。项目本身的 Vue 和业务依赖仍需按项目说明安装。

- 1.2.0 起，第 3 步还会将 `index.js`（补全过滤器）和 `vue-adapter.cjs` 写入 npm 全局目录的 `winc-vue3-completion-filter/`。从旧版本升级时也需执行一次。希望保留现有工具版本时，可在插件目录执行 `node setup.cjs --filter-only` 后重启 Winc。项目内兼容的 TypeScript 和 vue-tsc 优先。
- 若使用 nvm，切换 Node.js 版本后可能需要重新运行安装命令。若提示 PATH 缺少目录，请按终端提示添加该目录并重启 Winc。全局目录不可写时，请改用当前用户有写权限的 npm 前缀。
- Git 安装后可在 Winc 的插件页检查更新。更新后如被停用，请核对权限并重新开启。ZIP 用户也可通过「选择 ZIP 压缩包」安装，然后执行上面的第 2 至 4 步。
- 使用 WSL 或远程项目时，在项目所在主机安装语言工具。需要手动安装时，可在目标主机执行以下等效命令。

```sh
npm install -g --ignore-scripts @vue/language-server@3.4.5 typescript-language-server@6.1.0 typescript@5.9.3 vue-tsc@3.4.5
```

**已有官方 JavaScript 插件的用户**请在「设置 → 语言服务器」核对 Vue 使用 `vue-language-server`，TypeScript 使用 `typescript-language-server`。两个插件均可声明这组服务。手填的服务器命令优先，如需本插件管理服务，请清除相应的手动覆盖并检查来源。若仍由官方插件接管，可保留它并使用这里的片段和命令，或临时停用它来确认来源。停用会影响其提供的其他 JS 功能。本插件也为普通 TS、TSX 和 JS 文件注册 TypeScript 服务。

### Windows 从 1.0.0 升级

如果出现「在本机登录环境的 PATH 中未找到 vue-language-server.exe」，请更新到 1.0.1 或更高版本 并重新开启插件。Windows 版明确调用 npm 生成的 `vue-language-server.cmd` 和 `typescript-language-server.cmd`。在终端执行 `where.exe vue-language-server.cmd` 和 `where.exe typescript-language-server.cmd`，两者都有结果时无需重装。切换过 nvm 版本时请确认当前版本下仍有这两个程序，然后重启 Winc。

Vue 配套的 TS 服务使用 `tsserver.useSyntaxServer = "never"`，首次悬停等待完整语义分析，避免索引期间仅显示 `import useRouter` 或临时的 `any`。大型项目首次加载可能较慢。请确保导入路径有引号，如 `import { ref } from 'vue'`。

## Vue 模板与悬停

1.2.0 沿用 Vue 官方服务提供组件、属性、事件、指令和自动导入。输入组件名前缀时，适配层过滤 TS 返回的来自 `vue` 的小写 API 自动导入候选，保留内置组件和脚本中的 API。选择带来源路径的组件候选可同时写入导入。未导入组件的候选取决于项目配置和官方服务索引。

在 HTML 模板中悬停默认导入的 `.vue` 组件，可查看从 `$props` 读取的类型、事件参数和属性注释。组件说明取自子组件 `script setup` 第一条独立 `defineProps()` 语句前的 JSDoc。支持 PascalCase 与短横线标签、普通属性、`:` 和 `@` 简写。内置的七条常用指令提供中文提示。表达式和函数的参数文档继续由 TypeScript 提供。全局组件、泛型函数组件、其他模板语言及无法取得 Vue 虚拟文件时沿用原有提示。

适配层运行在配套 tsserver 内，依赖 Vue 3.4.5 的虚拟文件接口。复用增量模板树，按 TypeScript Program 和源文件缓存组件信息，项目更新后重新读取类型。在进入补全、悬停、解析候选和遍历大列表时检查 tsserver 取消信号。实际能否中断请求取决于客户端和服务器的转发。

## 自动导入

1.1.2 起，在 Vue 文件中接受类型补全（例如 `ref<EquListParams>()` 中的 `EquListParams`）会保留 TypeScript 生成的类型导入，普通值补全也会保留导入。仅过滤与已有 Vue 组件默认值导入重名的组件默认类型导入。直接粘贴完整代码不会触发补全。升级后请重新运行 `node setup.cjs --filter-only` 并重启 Winc。已有代码、显式快速修复、其他插件和普通 TS 文件不受此过滤器处理。若未生效，请确认使用的是本插件的 Vue 配套服务，并在当前 Node.js 环境重新安装过滤器。

## 快速验证

在项目的 `src/App.vue` 中尝试以下代码，注意保留原有内容或另建测试组件。

```vue
<script setup lang="ts">
import { ref } from 'vue'

const user = ref({ name: '小明' })
</script>

<template>
  <span>{{ user.name.toUpperCase() }}</span>
</template>
```

- 在模板中输入 `user.`，检查补全列表是否有 `name`。悬停在 `name` 上应看到 `string`。
- 将 `toUpperCase()` 换成 `toFixed()`，应看到字符串类型错误。改回后检查错误是否消失。
- 在命令面板运行 **Vue 3 · 检查项目类型**。命令会先保存所有已命名文档，再从项目根目录运行 `vue-tsc --noEmit`（优先项目版本，缺失时使用全局版本），优先检查 `tsconfig.app.json`，其次是 `tsconfig.json`。只检查选中配置包含的文件。仅有项目引用的根配置请使用项目自己的构建检查脚本。

在应用的 tsconfig 中确保 `include` 覆盖 Vue 文件。以下片段按需合并，保留项目已有的路径别名、引用和其他选项。

```json
{
  "compilerOptions": { "strict": true },
  "vueCompilerOptions": { "strictTemplates": true },
  "include": ["src/**/*.ts", "src/**/*.tsx", "src/**/*.vue"]
}
```

## 代码片段

在 Vue 文件中输入前缀，从补全列表选中片段。用 Tab 和 Shift+Tab 切换占位符。片段中的 `ref`、`computed` 和 `watch` 需自行从 `vue` 导入。

| 前缀 | 插入内容 |
| --- | --- |
| `v3ts` | 依次插入 template、script setup lang="ts"、style scoped |
| `vprops` | 带类型的 defineProps |
| `vemits` | 具名元组事件声明，适用于 Vue 3.3+ |
| `vmodel` | defineModel，适用于 Vue 3.4+ |
| `vref` | 泛型 ref |
| `vcomputed` | 计算属性 |
| `vwatch` | 监听器 |
| `vfor` | 带 key 的列表渲染 |

## 性能与排错

- 利用 Winc 的 companion 机制，让 Vue 和 TS 文档在同一项目根目录共用支持 Vue 的 TypeScript 服务。插件没有额外的常驻代理，也不会在每次保存时启动 vue-tsc。首次打开需要建立项目索引。
- 大仓库可单独打开应用子目录，缩小 tsconfig 的包含范围，避免扫描生成文件。项目需声明 `vue` 依赖。
- 只有语法高亮时，在 Windows 终端用 `where.exe vue-language-server` 和 `where.exe typescript-language-server` 检查 PATH。在 WSL 或远程项目中，语言服务器需安装在项目所在主机。手动检查命令仅在本机项目验证。
- 找不到 tsserver.js 时，在应用目录执行 `node -p "require.resolve('typescript/lib/tsserver.js')"`。本方案需要带 tsserver.js 的 TypeScript，无法用原生 `tsc --lsp` 替代。若项目必须使用其他版本，请先验证兼容性。
- 功能范围取决于 Winc 的 LSP 客户端。未移植 VS Code 专属面板或命令，也未捆绑格式化工具。

## 发布到 GitHub

保留根目录的 `plugin.json`，将 `setup.cjs`、`completion-filter.cjs`、`vue-adapter.cjs`、`typecheck.cjs`、`snippets/vue.json` 和 README 一并提交到可通过 HTTPS 克隆的仓库默认分支。发布新版本时同步更新清单和 npm 版本。无需上传 node_modules、ZIP 或创建 GitHub Release。Fork 后请将上方安装地址改为自己的仓库地址。

## 从源码构建和测试

在仓库根目录执行，确保 Winc 已加入 PATH。仅打包无需安装测试依赖。

```sh
npm run check
npm run build
```

生成的 `winc-vue3-service.zip` 只包含插件清单、片段、安装脚本、服务适配层、补全过滤器、类型检查脚本和本说明。开发时也可以用「添加插件 → 加载开发插件」选择仓库根目录。

```sh
npm ci
npm test
```

集成测试使用真实语言服务器和模拟 Winc 转发行为的 LSP 客户端，验证 Vue 文档符号、TS 项目识别、模板补全、悬停、跨文件定义、重命名、未保存修改的诊断和 vue-tsc。测试打印启动至首次悬停耗时和 11 次重复悬停的中位数。小型样例的结果不代表大型项目或 Winc 界面延迟。

## 参考

[Winc 语言服务器与 companion 配置](https://niox1337.github.io/winc-plugin-docs/zh/docs/contributions/language-servers/) · [插件安装](https://niox1337.github.io/winc-plugin-docs/zh/docs/usage/install/) · [Vue 与 TypeScript](https://cn.vuejs.org/guide/typescript/overview.html) · [Vue Language Tools](https://github.com/vuejs/language-tools)
