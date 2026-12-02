# dsh-fs-search-timeout

[![npm](https://img.shields.io/npm/v/dsh-fs-search-timeout.svg)](https://www.npmjs.com/package/dsh-fs-search-timeout)
[![release](https://github.com/Steven-Qiang/dsh-fs-search-timeout/actions/workflows/release.yml/badge.svg)](https://github.com/Steven-Qiang/dsh-fs-search-timeout/actions/workflows/release.yml)
[![license](https://img.shields.io/npm/l/dsh-fs-search-timeout.svg)](LICENSE)

[English](README.md) | **简体中文**

DeepSeek Harness 插件：给 `glob` / `grep` 加一道**用户设定的时间上限**。搜索超过上限当场取消，
并把一条「下次先收窄条件」的错误交给模型，而不是等内置的 30 秒上限跑完、只拿到一句没有指向的
`tool call timed out after 30000ms`。

要解决的就是这件事：模型从多仓根目录（`node_modules` / `dist` / `vendor` 一大堆）递归搜，
每次都跑到超时，白等一轮。

## 装上以后模型看到什么

超时那一刻，工具结果被替换成（英文，便于模型照做）：

```
Error: grep exceeded its 8000ms budget and was cancelled before it finished.
This call — path: ~/code/monorepo; pattern: foo; include: *.ts
Retrying it unchanged will time out again. Narrow the call first:
- set `path` to ONE project or one subdirectory — not a workspace root that holds several repositories
- add `include` (for example "*.go" or "*.{ts,vue}") and tighten `pattern`
- resolve symbols and call chains from a code index instead of scanning text
```

`error.info` 是 `{ name: 'SearchTimeoutError', code: 'SEARCH_TIMEOUT' }`，其它插件可以按 code 分支。

## 配置

所有字段都可省略，默认值由 schema 补。

```yaml
- id: fs-search-timeout
  name: 'dsh-fs-search-timeout'
  config:
    enabled: true        # 是否限制搜索时间
    timeoutMs: 8000      # 共用预算（毫秒）
    perToolTimeoutMs: {} # 按工具覆盖，如 { glob: 3000 }；0 或不填表示跟随 timeoutMs
    tools: [glob, grep]  # 管哪几个工具
    notice: ''           # 换成自己的提示语，留空用内置那段
```

预算要**小于** `@deepseek-ai/dsh-tool-fs-search` 自带的 `timeoutMs`（默认 30000），否则会先撞上内置
`timeout-policy` 的通用报错，拿不到这里的提示。

### 在界面里改

本插件带配置页。打开 **Plugins**，选 `dsh-fs-search-timeout`，在 `fs-search-timeout` 那一行点
**Configure**：`glob` / `grep` 是复选框，其它工具填名字回车变成可删标签。下面的预算区每个受管工具一个
开关——打开才给它单独预算，关着就跟随共用预算。保存走宿主设置服务，下一次工具调用就生效，不用重载
或重启。

`cordis.patch.yml` 里填的是基础层；界面保存的值作为该行的 profile 覆盖，优先级更高。

## 机制

在 `tools/execute` 上挂一层：换掉 `exec.signal` 为带 deadline 的派生 signal，`next()` 返回后在
`finally` 里把调用方原来的 signal 换回去，`tools/post-execute` 看不到我们的 signal。

- 到时 → `abort` 派生 signal；`glob` / `grep` 把 signal 交给子进程层，ripgrep 进程树被杀，工具
  正常收敛，结果是上面那条错误。
- 调用方自己取消（用户停轮次、父调用）→ 派生 signal 一起 abort，但**不**改写成搜索超时，保留
  工具原本的结果。

## 安装

在 DSH 里打开 **Plugins → Add plugin**，填下面任意一种：

| 你手里有什么 | 填什么 |
| --- | --- |
| npm 包 | `dsh-fs-search-timeout` |
| GitHub 仓库 | `https://github.com/Steven-Qiang/dsh-fs-search-timeout` |
| 本地 checkout | 该目录的绝对路径 |

有插件管理工具的 agent 走同一条安装：

```
plugin_manager action: install_bundle target: dsh-fs-search-timeout
```

依赖 DSH 自带的 `glob` / `grep`（`@deepseek-ai/dsh-tool-fs-search`）与 `tools/execute` 事件；缺任一项
插件就没有可包的工具。

改完代码或配置，重载即可，不用重启：

```
plugin_manager action: set_plugin target: include:fs-search-timeout enabled: false
plugin_manager action: set_plugin target: include:fs-search-timeout enabled: true
```

卸载：`plugin_manager action: remove_bundle target: dsh-fs-search-timeout`。

## 已知边界

- **协作式中断**：靠 `exec.signal` 通知，工具必须响应。`glob` / `grep` 响应（子进程层杀进程树），
  换别的工具得自己确认。工具不理 signal 时，只能等它自己结束。
- **只管 `tools` 里列出的工具**：默认 `glob`、`grep`。shell 里的 `rg` / `Get-ChildItem -Recurse`
  不在此列（那是 `dsh-pwsh-guard` 一类 shell 守卫的活）。
- **不改内置的 30 秒上限**：那是 `tool-fs-search` 自己的 `timeoutMs`，本插件只在更早的时间点先中断。
- **没有通用配置表单**：当前 DSH 有配置表单机制，但随包客户端不渲染 `autoGenerate` 页面，所以本插件
  自己在 `plugins.row.config` 注册配置页。部署里没有设置服务（`@deepseek-ai/dsh-settings`）时，页面
  会显示不可用。
- 目录全量遍历的成本仍在：插件只保证**超时后不再等**，不保证搜索变快。

## 开发

```
npm test
```

先用 tsdown 构建，再跑 10 条断言：到时取消、按时放行、未配置工具不管、调用方取消不误判、工具自身
抛错不吞、禁用时放行、配置归一化（默认值 / 按工具预算 / volatile 引用 / 非法值）、自定义提示语、结果形态。

## 参与

提交信息走 [Conventional Commits](https://www.conventionalcommits.org/)，版本号由发布流水线按提交类型
生成，`package.json` 里的 `version` 不手改。问题与补丁都欢迎。

## 许可

MIT
