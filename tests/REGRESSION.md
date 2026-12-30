# 第二阶段编辑器回归

环境为 Windows，VS Code 1.151.1 的隔离扩展宿主加载 Vue (Official) 3.4.5。Winc 新实例将仓库 node_modules/.bin 放到本进程 PATH 首位，确认 tsserver 的插件搜索目录指向仓库。未覆盖全局工具。Winc 界面观察来自开发过程，最后删除了额外的候选生成逻辑，最终版本另跑服务协议回归。

| 样例 | VS Code 扩展宿主 | Winc 界面观察 | 最终服务测试 |
| --- | --- | --- | --- |
| ProfileCard | 标签候选出现两次，悬停为 import ProfileCard | 悬停显示组件说明、属性与事件 | 标签补全、组件文档、类型通过 |
| display-name | 普通和绑定属性，类型 string，含注释 | 属性类型和注释可见 | 属性补全、注释通过 |
| @save | 事件候选，参数 id 为 number | 事件类型含 id 和 undefined | 事件补全、参数通过 |
| v-if | 有候选，悬停为空 | 中文悬停可见，输入 v-s 时原型重复列出 v-show、v-slot | 移除额外指令来源，验证官方候选 |
| persist | 签名、说明、@param | 三项可见 | 参数说明通过 |
| 未导入 ProfileCard | Auto.vue 标签位置有候选，未验证接受后的编辑 | 在 p 后输入 r，选带路径的候选，标签变为 profile-card，并插入默认导入 | 对 Profi 前缀解析官方候选，核对导入语句和插入位置 |

组件、属性、事件和指令候选由 Vue 官方服务返回。Winc 同时接收 TS 服务结果。在 TS 侧再生成同名候选会重复，因此删除了原型中的项目扫描和候选复制。官方服务本身也可能返回同名候选。最终版尚未逐项复测 Winc 的列表顺序、去重和键盘接受行为。Auto.vue 中的 title 用于验证替换后的诊断，ProfileCard 要求 display-name，导入后仍需改属性。

## 性能与正确性

- 小样例两次完整安装测试并行运行期间，启动至首次模板成员悬停分别约 2.08 秒、7.75 秒，每次 11 次重复请求的中位数为 2 毫秒、8 毫秒。计时包含服务启动与初始化，未计入编辑器绘制。没有大型项目的 CPU、内存或优化前后对照数据。
- 服务测试用增量编辑把子组件 displayName 从 string 改为 number，不保存，确认父组件悬停立即更新。单元测试模拟已取消的令牌，确认不会调用下游补全和悬停。未测量编辑器的实际取消率。

## 复测

在仓库执行 npm ci 和 npm test。设置 WINC_TEST_INSTALL=1 可额外运行隔离 npm 前缀安装和离线复用。VS Code 探针需要可用的 Vue (Official) 和内置 TypeScript 扩展，以下 PowerShell 命令使用独立用户数据。若测试工作区未受信任，请先检查样例和扩展是否可以运行。

```powershell
$env:WINC_PROBE_OUTPUT = Join-Path $env:TEMP 'winc-vue-result.json'
code --verbose --user-data-dir "$env:TEMP\winc-vue-test" --extensionDevelopmentPath="$PWD\tests\vscode" --extensionTestsPath="$PWD\tests\vscode\index.js" "$PWD\tests\fixture"
```

探针调用 VS Code 的补全及悬停提供器，等待语义结果就绪。额外验证候选解析的一次运行停在悬停请求，已给探针加上 60 秒超时。自动导入实际编辑由 Winc 和服务测试覆盖。Winc 复测可在 npm test 后运行以下命令，在 Editor.vue 第十行依次悬停表中各项。

```powershell
$env:Path = "$PWD\node_modules\.bin;" + $env:Path
winc -n "$PWD\tests\fixture" "$PWD\tests\fixture\Editor.vue:10:5"
```
