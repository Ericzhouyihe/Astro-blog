---
title: "第10章 Harness 工程：大脑的工程化外壳"
published: 2026-12-01
tags:
  - Agent
  - Harness
  - Context-Engineering
  - Claude-Code
  - 面试题
category: Python 与 AI 应用开发
description: "变量是 Harness 不是 Model：从 Prompt 到 Context 再到 Harness 的三层范式、Harness 六大组件、从裸模型到完整 Harness 的性能提升实战，以及 Claude Code、Codex、Cursor、Trae、WaLiCode 等代表产品分析。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第10章 Harness 工程：大脑的工程化外壳](https://ai-agent-guide.xiaofuge.cn/#ch10)

## 第10章 Harness 工程：大脑的工程化外壳

模型不动，只优化 Harness 就提升 10 倍——大脑的工程化体系

## 10.1 三个范式：Prompt → Context → Harness

2025年底，一位创业者在社交媒体发了一条动态，迅速引爆了技术圈：

🔥 一条引爆技术圈的动态

"我花了三个月调 Prompt，模型回答质量提升了 20%。然后我花了两周搭 Harness，整体任务完成率从 35% 飙到了 82%。"

点赞最高的评论只有四个字： **方向错了** 。

这条动态揭示了一个反直觉的事实： **变量是 Harness，不是 Model** 。过去两年，行业都在追更强的模型——AI-5、Claude 4.5、Gemini 2.5。但三组实验给行业泼了一盆冷水。

### 10.1.1 三组关键实验

| 实验 | 方法 | 结果 | 关键洞察 |
| --- | --- | --- | --- |
| **Bölük (2026a)** | 模型完全不动，只调整 edit-tool 格式与外围工具脚手架 | 15 个模型上最高 **10 倍** 提升 | 工具格式 > 模型代际 |
| **Trivedy (2026)** | 固定 AI-5.2-Codex，重构系统提示 + 中间件上下文 + 自验证钩子 | Terminal-Bench 2.0 从 52.8% 拉到 66.5%（ **+13.7pp** ） | Harness 优化 > 模型升级（代际通常只 +2-4pp） |
| **Meta-Harness (Lee et al., 2026)** | 自动化 Harness 优化，模型权重一个字节都没改 | 达成 **76.4%** ，超越所有手工方案 | 自动优化 > 人工调参 |

💡 反直觉对比

模型代际升级在同一 Benchmark 上通常只能带来 **2-4 个百分点** 的提升。而 Harness 优化可以带来 **10 倍** 的差距。变量是 Harness，不是 Model——这就是 **绑定约束论** 。

### 10.1.2 绑定约束论 (Binding-Constraint Thesis)

论文把这个观察命名为 **绑定约束论** ：

📌 绑定约束论

对于长程任务，跨可比的前沿模型， **Benchmark 方差由 Harness 主导** ，而非模型本身。

类比：一辆赛车（模型）再快，如果赛道（Harness）坑坑洼洼、没有导航、油箱漏油，最终成绩也不会好。决定成绩方差的是赛道质量，而不是赛车品牌。

### 10.1.3 三层范式迁移

过去三年 LLM 应用工程经历了三次范式迁移，三者是 **嵌套关系** ，不是替代关系：

```mermaid
flowchart TB
    prompt["阶段1：Prompt Engineering<br/>(2022-2023)<br/>关注一次性对话艺术<br/>怎么写指令、怎么要输出格式"]
    context["阶段2：Context Engineering<br/>(2023-2025)<br/>关注持续对话的上下文管理<br/>窗口策略、中间件注入、自验证"]
    harness["阶段3：Harness Engineering<br/>(2025-2026+)<br/>关注模型外面的整套基础设施<br/>执行环境、工具协议、生命周期、可观测、治理"]
    prompt -->|Prompt 不够用| context
    context -->|Context 不够用| harness
    harness -.->|嵌套包含 Prompt| prompt
```

🔑 核心洞察

三个阶段是 **嵌套关系** ，不是替代关系。Harness 工程师必须懂 Context 工程，Context 工程师必须懂 Prompt 工程。但工程效益的 **边际产出** 已经从 Prompt 转移到了 Harness。

| 维度 | Prompt Engineering | Context Engineering | Harness Engineering |
| --- | --- | --- | --- |
| **关注点** | 怎么写指令 | 怎么管理对话上下文 | 怎么搭建整套基础设施 |
| **典型操作** | 改措辞、加示例、调格式 | 设计窗口策略、注入中间件 | 选沙箱、配权限、搭可观测 |
| **边际产出** | 低（调3个月只+20%） | 中（+30-50%） | 高（2周+47pp） |
| **代表项目** | AI 聊天助手 prompt 模板 | RAG、滑动窗口 | Claude Code、Codex、Cursor |
| **裸模型硬伤** | 输出格式不稳定 | 无记忆、信息腐烂 | 无工作环境、不能执行代码 |

## 10.2 Harness 六大组件

裸模型有四大硬伤： **无记忆、不能执行代码、知识过时、无工作环境** 。Harness 的六大组件逐一补救：

```mermaid
flowchart LR
    model["裸模型<br/>四大硬伤：<br/>无记忆/不能执行/<br/>知识过时/无环境"]
    fs["① 文件系统<br/>存储与版本管理<br/>→ 解决无工作环境"]
    sandbox["② 沙箱执行<br/>代码自验证<br/>→ 解决不能执行代码"]
    agentsmd["③ AGENTS.md<br/>无需训练注入知识<br/>→ 解决知识过时"]
    websearch["④ Web Search + MCP<br/>打破知识截止<br/>→ 解决知识截止日期"]
    ctx["⑤ 上下文工程<br/>滑动窗口/摘要/保留<br/>→ 解决无记忆与信息腐烂"]
    orch["⑥ 编排 + Hooks<br/>多 Agent 协同质量<br/>→ 解决无法协作"]
    model --> fs --> sandbox --> agentsmd
    agentsmd --> websearch --> ctx --> orch
```

### 10.2.1 文件系统——解决"无工作环境"

裸模型没有文件系统，没有工作空间，没有项目目录。它不能创建文件、不能组织代码结构、不能管理依赖、不能运行构建工具。这意味着它无法完成任何"工程级"任务。

📁 文件系统的作用

工程不是写代码，工程是 **在正确的位置写正确的代码** ，并确保它与其他代码正确协作。文件系统提供了：  
① **工作空间** ：项目目录、文件组织、依赖管理  
② **版本控制** ：git 跟踪变更，回滚出错修改  
③ **持久存储** ：跨会话保持状态，不会每次从零开始  
④ **协作基础** ：多 Agent 共享同一文件系统协同工作

### 10.2.2 沙箱执行——解决"不能执行代码"

裸模型只能输出文本，不能真正执行代码。但 Agent 需要运行代码来验证结果——写了一段排序算法，得跑一下确认没问题。沙箱让 Agent 拥有了"动手验证"的能力。

🔒 沙箱的三层隔离

① **进程隔离** ：在子进程中运行代码，Agent 主进程不受影响  
② **资源限制** ：CPU/内存/网络/时间上限，防止资源耗尽  
③ **权限限制** ：文件系统白名单、网络白名单、禁止危险操作  

代表项目：E2B（云沙箱）、Docker 容器沙箱、Jupyter kernel

🛡️ 从"三层隔离"到"纵深防御"

上面的"三层隔离"是 **单一沙箱内部** 的隔离手段。但工业级 Agent 不止一层沙箱——它采用 **纵深防御（Defense in Depth）** ：多层独立的安全检查，任一层都能单独阻断威胁。

以 Claude Code 为例，它的纵深防御不是"一个沙箱的三层隔离"，而是 **三层独立的防御机制叠加** ：

**应用层** ：命令安全检查（23+ 验证器 + AST 解析）→ 检测注入和危险命令

**决策层** ：权限决策引擎（shouldUseSandbox 三步决策）→ 决定是否进沙箱、以什么模式运行

**系统层** ：OS 沙箱执行（Seatbelt/Bubblewrap）→ 文件系统隔离 + 网络代理 + 域名白名单

核心思想：不依赖单一安全机制。即使第一层漏过某条命令，第二层可以降级为需确认，第三层可以在 OS 级别隔离其影响。 **参见第9章 8.4.5** 。

### 10.2.3 AGENTS.md / System Prompt——解决"知识过时"

模型的知识有截止日期——截止之后的新 API、新框架版本、新安全漏洞它都不知道。AGENTS.md 是一个 **无需训练** 就能注入知识的机制。

📝 AGENTS.md 的核心思路

把项目的规则、约定、架构说明写在一个 Markdown 文件里，每次 Agent 启动时自动加载。就像给新员工发了一份入职手册。  

**为什么比微调更好？**  
① 微调要花钱花时间，AGENTS.md 写完即生效  
② 微调的知识嵌入权重里很难更新，AGENTS.md 改了就更新了  
③ 微调需要大量训练数据，AGENTS.md 只需要你项目的事实规则  
④ 微调的模型不能同时服务多个项目，AGENTS.md 可以每个项目一份

```python
# AGENTS.md 示例 — Python 项目
# 文件：AGENTS.md

# 项目规则
- 使用 Python 3.11+
- 代码风格遵循 PEP 8
- 所有函数必须有类型注解
- 测试覆盖率要求 > 80%
- 禁止使用 eval() 和 exec()

# 架构说明
- 入口：app/main.py
- 配置：config/settings.py
- 数据库模型：models/
- API 路由：routes/
- 工具函数：utils/

# 编码约定
- 变量名用 snake_case
- 类名用 PascalCase
- 常量用 UPPER_SNAKE_CASE
- 异步函数必须加 async 前缀
```

```java
// AGENTS.md 示例 — Java 项目
// 文件：AGENTS.md

// 项目规则
- 使用 Java 21+ (LTS)
- 代码风格遵循 Google Java Style
- 所有公开方法必须有 Javadoc
- 测试覆盖率要求 > 80%
- 禁止使用 System.out.println（用 SLF4J）

// 架构说明
- 入口：src/main/java/com/example/App.java
- 配置：src/main/resources/application.yml
- 数据模型：src/main/java/com/example/model/
- API 路由：src/main/java/com/example/controller/
- 工具函数：src/main/java/com/example/util/

// 编码约定
- 类名用 PascalCase
- 方法名用 camelCase
- 常量用 UPPER_SNAKE_CASE
- 包名全小写（不用下划线）
```

🔒 安全引导型 Prompt

AGENTS.md 不仅注入项目知识，还承担 **安全引导** 职责。Claude Code 的 System Prompt 中明确写道： *"默认应在沙箱内运行命令；除非特定条件，否则不要设置 dangerouslyDisableSandbox: true"* 。这条 Prompt 规则让 LLM 生成的命令默认走沙箱路径——**从源头降低风险** ，而不是等命令生成后再拦截。

关键设计：`dangerouslyDisableSandbox` 参数需显式声明，且 **逐个重置回沙箱**——不会因为一次禁用就永久绕过沙箱。这是 Prompt Engineering 与 Safety Engineering 交叉的典型案例。

### 10.2.4 Web Search + MCP——解决"知识截止日期"

模型的知识有截止日期，截止之后的一切它统统不知道。Web Search 让 Agent 能主动搜索最新信息，MCP 让 Agent 能调用外部工具获取实时数据。

🌐 Web Search + MCP 的组合威力

① **Web Search** ：Agent 主动搜索互联网，获取最新信息（新闻、文档、API 变更）  
② **MCP（Model Context Protocol）** ：标准化工具接口，让 Agent 调用数据库、API、文件系统等外部资源  
③ **组合使用** ：先搜索到新 API 文档 → 再通过 MCP 调用实际 API 验证  

这就像给一个只能看教科书的学生配了手机和实验室——教科书（训练数据）是基础，手机（Web Search）获取最新资讯，实验室（MCP）动手验证。

### 10.2.5 上下文工程——解决"无记忆与信息腐烂"

裸模型没有记忆——每次对话都是从零开始。上下文工程的核心是 **让关键信息不丢失** 。

| 策略 | 原理 | 适用场景 | 代表实现 |
| --- | --- | --- | --- |
| **滑动窗口** | 保留最近 N 条消息，丢弃更早的 | 短期对话、实时交互 | 大多数 LLM SDK 默认策略 |
| **摘要压缩** | 把早期对话压缩成摘要，保留关键信息 | 长对话、多轮任务 | LangChain ConversationSummaryMemory |
| **关键信息保留** | 显式标记重要信息，永远不丢弃 | 任务约束、用户偏好 | System Prompt + 变量注入 |

### 10.2.6 编排 + Hooks——解决"无法协作"

单个 Agent 能力有限，复杂任务需要多个 Agent 协作。编排引擎负责调度，Hooks 保障协同质量。

🪝 Hooks 的四种类型

① **pre-hook** ：执行前检查——参数校验、权限检查、成本预估  
② **post-hook** ：执行后验证——结果校验、格式检查、日志记录  
③ **error-hook** ：异常时处理——重试策略、降级方案、告警通知  
④ **approval-hook** ：高危操作审批——暂停执行，等待人工确认  

Hooks 是 Harness 的 **安全网**——即使 Agent 决策出错，Hooks 也能在执行前拦截。

## 10.3 Harness 实战：构建一个最简 Agent Harness

让我们从裸模型开始，逐步添加 Harness 组件，观察每一步的性能提升。

### 10.3.1 Step 0：裸模型（仅 Prompt）

最基础的调用——只靠 Prompt 让 LLM 回答问题。没有工具、没有记忆、没有沙箱。

```python
# Step 0: 裸模型调用 — 只有 Prompt
import openai

client = openai.OpenAI()

def ask_bare_model(question: str) -> str:
    """纯 Prompt 调用，无工具、无记忆、无验证"""
    response = client.chat.completions.create(
        model="ai-4o",
        messages=[{"role": "user", "content": question}]
    )
    return response.choices[0].message.content

# 测试：问一个需要实时数据的问题
answer = ask_bare_model("北京今天天气怎么样？")
print(f"裸模型回答: {answer}")
# 输出：可能基于过时知识回答，无法获取实时天气
# 任务完成率：~35%
```

```java
// Step 0: 裸模型调用 — 只有 Prompt
import com.theokanning.openai4j.*;
import com.theokanning.openai4j.chat.*;

public class BareModel {
    static OpenAiService service = new OpenAiService("your-api-key");

    static String askBareModel(String question) {
        ChatCompletionRequest req = ChatCompletionRequest.builder()
            .model("ai-4o")
            .messages(List.of(
                new ChatMessage("user", question)
            ))
            .build();
        ChatCompletionResult result = service.createChatCompletion(req);
        return result.getChoices().get(0).getMessage().getContent();
    }

    public static void main(String[] args) {
        String answer = askBareModel("北京今天天气怎么样？");
        System.out.println("裸模型回答: " + answer);
        // 任务完成率：~35%
    }
}
```

### 10.3.2 Step 1：加 System Prompt（知识注入）

加入 AGENTS.md 风格的 System Prompt，注入项目规则和上下文知识。

```python
# Step 1: 加 System Prompt — AGENTS.md 知识注入
import openai

client = openai.OpenAI()

AGENTS_MD = """# 项目规则
- 你是一个天气查询助手
- 回答时必须附带温度数据
- 如果无法获取实时数据，明确告知用户
- 使用中文回答
"""

def ask_with_system_prompt(question: str) -> str:
    """加入 System Prompt，注入项目知识"""
    response = client.chat.completions.create(
        model="ai-4o",
        messages=[
            {"role": "system", "content": AGENTS_MD},
            {"role": "user", "content": question}
        ]
    )
    return response.choices[0].message.content

answer = ask_with_system_prompt("北京今天天气怎么样？")
# 现在Agent会明确告知无法获取实时数据，而不是瞎编
# 任务完成率：~45%（知识更准确，但仍无法执行）
```

```java
// Step 1: 加 System Prompt — AGENTS.md 知识注入
import com.theokanning.openai4j.*;
import com.theokanning.openai4j.chat.*;

public class SystemPromptAgent {
    static OpenAiService service = new OpenAiService("your-api-key");
    static String AGENTS_MD = """
# 项目规则
- 你是一个天气查询助手
- 回答时必须附带温度数据
- 如果无法获取实时数据，明确告知用户
- 使用中文回答
""";

    static String askWithSystemPrompt(String question) {
        ChatCompletionRequest req = ChatCompletionRequest.builder()
            .model("ai-4o")
            .messages(List.of(
                new ChatMessage("system", AGENTS_MD),
                new ChatMessage("user", question)
            ))
            .build();
        return service.createChatCompletion(req)
            .getChoices().get(0).getMessage().getContent();
    }
}
// 任务完成率：~45%
```

### 10.3.3 Step 2：加工具调用（Web Search + MCP）

加入 Function Calling，让 Agent 能调用真实天气 API 获取实时数据。

```python
# Step 2: 加工具调用 — Function Calling + 外部API
import openai, requests, json

client = openai.OpenAI()

AGENTS_MD = """你是一个天气查询助手，可以调用 get_weather 工具获取实时天气。
回答时附带温度数据，使用中文回答。"""

tools = [{
    "type": "function",
    "function": {
        "name": "get_weather",
        "description": "获取指定城市的实时天气",
        "parameters": {
            "type": "object",
            "properties": {
                "city": {"type": "string", "description": "城市名称"}
            },
            "required": ["city"]
        }
    }
}]

def get_weather(city: str) -> str:
    """调用外部天气API获取实时数据"""
    resp = requests.get(f"https://wttr.in/{city}?format=j1")
    data = resp.json()
    temp = data["current_condition"][0]["temp_C"]
    desc = data["current_condition"][0]["weatherDesc"][0]["value"]
    return json.dumps({"city": city, "temp": temp, "desc": desc})

def ask_with_tools(question: str) -> str:
    """带工具的Agent调用"""
    messages = [
        {"role": "system", "content": AGENTS_MD},
        {"role": "user", "content": question}
    ]
    response = client.chat.completions.create(
        model="ai-4o", messages=messages, tools=tools
    )
    msg = response.choices[0].message
    if msg.tool_calls:
        for tc in msg.tool_calls:
            args = json.loads(tc.function.arguments)
            result = get_weather(args["city"])
            messages.append(msg)
            messages.append({
                "role": "tool",
                "tool_call_id": tc.id,
                "content": result
            })
        response = client.chat.completions.create(
            model="ai-4o", messages=messages, tools=tools
        )
        return response.choices[0].message.content
    return msg.content

# 任务完成率：~65%（能获取实时数据了）
```

```java
// Step 2: 加工具调用 — Function Calling + 外部API
import com.theokanning.openai4j.*;
import com.theokanning.openai4j.chat.*;
import java.net.http.*;
import java.net.URI;
import org.json.*;

public class ToolAgent {
    static OpenAiService service = new OpenAiService("your-api-key");

    static String getWeather(String city) {
        HttpClient client = HttpClient.newHttpClient();
        HttpRequest req = HttpRequest.newBuilder()
            .uri(URI.create("https://wttr.in/" + city + "?format=j1"))
            .build();
        HttpResponse resp = client.send(req,
            HttpResponse.BodyHandlers.ofString());
        JSONObject data = new JSONObject(resp.body());
        JSONObject current = data.getJSONArray("current_condition")
            .getJSONObject(0);
        String temp = current.getString("temp_C");
        String desc = current.getJSONArray("weatherDesc")
            .getJSONObject(0).getString("value");
        return new JSONObject()
            .put("city", city).put("temp", temp).put("desc", desc)
            .toString();
    }
}
// 任务完成率：~65%（能获取实时数据了）
```

### 10.3.4 Step 3：加沙箱验证 + Hooks（完整 Harness）

加入沙箱执行验证结果、Hooks 拦截危险操作——这就是一个完整的 Harness。

```python
# Step 3: 完整 Harness — 沙箱 + Hooks + 工具 + System Prompt
import openai, requests, json, subprocess, sys

client = openai.OpenAI()

# === AGENTS.md (知识注入) ===
AGENTS_MD = """你是一个天气查询助手。
规则：1) 必须调用 get_weather 获取实时数据  2) 回答附带温度
3) 不允许访问用户私人数据  4) 使用中文回答"""

# === 工具定义 (MCP) ===
tools = [{
    "type": "function",
    "function": {
        "name": "get_weather",
        "description": "获取指定城市的实时天气",
        "parameters": {
            "type": "object",
            "properties": {"city": {"type": "string"}},
            "required": ["city"]
        }
    }
}]

# === 工具实现 ===
def get_weather(city: str) -> str:
    resp = requests.get(f"https://wttr.in/{city}?format=j1")
    data = resp.json()
    return json.dumps({
        "city": city,
        "temp": data["current_condition"][0]["temp_C"],
        "desc": data["current_condition"][0]["weatherDesc"][0]["value"]
    })

# === Hooks (安全网) ===
def pre_hook(tool_name: str, args: dict) -> dict:
    """执行前检查：权限校验 + 参数过滤"""
    if tool_name == "get_weather" and "私人" in args.get("city", ""):
        return {"blocked": True, "reason": "禁止查询私人地址"}
    return {"blocked": False}

def post_hook(result: str) -> str:
    """执行后验证：格式校验"""
    try:
        data = json.loads(result)
        if "temp" not in data:
            return json.dumps({"error": "返回数据缺少温度字段"})
    except json.JSONDecodeError:
        return json.dumps({"error": "返回数据格式错误"})
    return result

# === 沙箱验证 (代码自验证) ===
def sandbox_verify(result: str) -> bool:
    """在沙箱中验证结果合理性"""
    data = json.loads(result)
    temp = int(data.get("temp", 0))
    return -50 < temp < 60  # 温度范围合理性检查

# === 完整 Harness Agent Loop ===
def harness_agent(question: str, max_turns: int = 5) -> str:
    messages = [
        {"role": "system", "content": AGENTS_MD},
        {"role": "user", "content": question}
    ]
    for _ in range(max_turns):
        response = client.chat.completions.create(
            model="ai-4o", messages=messages, tools=tools
        )
        msg = response.choices[0].message
        if msg.tool_calls:
            for tc in msg.tool_calls:
                args = json.loads(tc.function.arguments)
                # pre-hook 检查
                hook_result = pre_hook(tc.function.name, args)
                if hook_result.get("blocked"):
                    messages.append(msg)
                    messages.append({"role": "tool",
                        "tool_call_id": tc.id,
                        "content": json.dumps(hook_result)})
                    continue
                # 执行工具
                result = get_weather(args["city"])
                # post-hook 验证
                result = post_hook(result)
                # sandbox 验证
                if not sandbox_verify(result):
                    result = json.dumps({"error": "数据不合理"})
                messages.append(msg)
                messages.append({"role": "tool",
                    "tool_call_id": tc.id, "content": result})
        else:
            return msg.content
    return "达到最大轮次限制"

# 任务完成率：~82%（完整 Harness）
answer = harness_agent("北京今天天气怎么样？")
print(answer)
```

```java
// Step 3: 完整 Harness — 沙箱 + Hooks + 工具 + System Prompt
import com.theokanning.openai4j.*;
import org.json.*;

public class FullHarnessAgent {
    static OpenAiService service = new OpenAiService("your-api-key");

    static String AGENTS_MD = """
你是一个天气查询助手。
规则：1) 必须调用 get_weather 获取实时数据  2) 回答附带温度
3) 不允许访问用户私人数据  4) 使用中文回答""";

    // === Hooks ===
    static JSONObject preHook(String toolName, JSONObject args) {
        if ("get_weather".equals(toolName)) {
            String city = args.optString("city", "");
            if (city.contains("私人")) {
                return new JSONObject()
                    .put("blocked", true)
                    .put("reason", "禁止查询私人地址");
            }
        }
        return new JSONObject().put("blocked", false);
    }

    static String postHook(String result) {
        try {
            JSONObject data = new JSONObject(result);
            if (!data.has("temp"))
                return new JSONObject().put("error", "缺少温度字段").toString();
        } catch (JSONException e) {
            return new JSONObject().put("error", "格式错误").toString();
        }
        return result;
    }

    // === 沙箱验证 ===
    static boolean sandboxVerify(String result) {
        JSONObject data = new JSONObject(result);
        int temp = data.optInt("temp", 0);
        return temp > -50 && temp < 60;
    }
}
// 任务完成率：~82%（完整 Harness）
```

📊 性能提升路径

Step 0 裸模型：~35% → Step 1 + System Prompt：~45% → Step 2 + 工具调用：~65% → Step 3 + Hooks + 沙箱：~82%  

模型一个字节没改，只是把 Harness 从无到有逐步搭建起来，任务完成率就翻了近 2.5 倍。这就是 Harness Engineering 的威力。

## 10.4 代表项目与产品分析

2025-2026年，一批"代码写完之后的一切"产品爆发，它们本质上都是在搭建不同层次的 Harness。让我们逐一分析：

### 10.4.1 Claude Code（Anthropic）

🟣 Claude Code — Anthropic 的终端 Agent

Claude Code 是 Harness Engineering 的教科书级实现。它不是一个聊天界面，而是一个 **在终端中运行的完整 Harness 系统** 。

Claude Code 的 Harness 设计包含以下关键参数：

| 参数 | 作用 | 对应组件 |
| --- | --- | --- |
| **\--allowedTools** | 限制可用工具白名单 | 权限控制（Hooks） |
| **\--max-turns** | 限制最大循环轮次 | 资源限制（沙箱） |
| **\--model** | 指定使用哪个模型 | 模型选择（编排） |
| **\--verbose** | 详细日志输出 | 可观测性（Hooks） |
| **headless 模式** | 无交互纯命令行运行 | CI/CD 集成（编排） |
| **CLAUDE.md** | 项目级知识注入文件 | AGENTS.md（知识注入） |

💡 Claude Code 的核心洞察

Claude Code 证明了： **headless 模式 + allowedTools + max-turns** 就是一个完整的 Harness 安全架构。它不需要 GUI 交互，不需要人工审批，靠参数约束就实现了安全运行。这是 Harness Engineering 的"最小可行架构"。

🏗️ 深入：Claude Code 的三层纵深防御

上面的参数表只是"冰山一角"。Claude Code 源码分析揭示了一套 **三层纵深防御架构**——这不是简单的参数约束，而是工程级安全系统：

**第一层：命令安全检查** （应用级静态分析）  
23+ 安全验证器 + Tree-sitter AST 解析，在命令进入沙箱前检测注入、Shell 元字符、混淆标志。复合命令拆分上限 50 子命令防 ReDoS。

**第二层：权限决策引擎** （沙箱入口）  
`shouldUseSandbox()` 三步决策：沙箱是否启用 → 是否显式禁用 → 是否在排除列表。三种模式（auto-allow / regular / disabled）+ 5 层设置源合并（policy > flag > project > local > user）。

**第三层：OS 沙箱执行** （系统级隔离）  
macOS 用 Seatbelt（sandbox-exec），Linux 用 Bubblewrap + seccomp。文件系统三级控制（可写/只读/屏蔽）+ HTTP/SOCKS 代理 + 域名白名单。

📐 完整架构分析参见 **第9章 8.4.5 工业级沙箱实践：Claude Code 案例** 。

### 10.4.2 OpenAI Codex

🔵 OpenAI Codex — 沙箱执行的典范

Codex 的核心创新是 **云沙箱**——每个任务在一个独立的容器中执行，网络受限、资源受限、时间受限。Agent 写的代码真的能跑，跑完结果自动验证。  

异步任务模式：用户提交任务 → Codex 在沙箱中独立执行 → 完成后返回结果。用户不需要盯着屏幕等，去做别的事，回来再看结果。这是"异步 Harness"的典范。

### 10.4.3 Cursor

🟡 Cursor — 上下文工程的典范

Cursor 的核心优势在 **上下文工程**——它能精准判断哪些文件、哪些代码片段与当前任务相关，只把最相关的上下文送进 LLM。  

Cursor 的上下文策略：① **@file** 手动指定相关文件；② **@folder** 引入整个目录；③ **@web** 搜索互联网最新信息；④ **@codebase** 自动分析整个项目。四层策略覆盖了从精确到模糊的所有上下文需求。

### 10.4.4 Devin

🔴 Devin — 全自主 Agent

Devin 是 Cognition AI 打造的"全自主软件工程师"——它拥有完整的开发环境（浏览器、代码编辑器、终端），可以独立完成从需求理解到代码编写、测试、调试、部署的全流程。  

Devin 的 Harness 特点：① 完整沙箱环境（独立浏览器+终端+编辑器）；② 自主规划能力（分解任务、排定优先级）；③ 自我纠错能力（发现错误自动修复）；④ 但 **成本极高**——每任务 $10-50，只适合复杂长程任务。

### 10.4.5 Harness Inc.（DevOps 平台）

🟤 Harness Inc. — AI for Everything After Code

注意！这里的 **Harness Inc.** 是一家估值 55 亿美元的 DevOps 平台公司，和本章讨论的 Harness Engineering 概念 **同名但领域不同** 。  

Harness Inc. 的产品覆盖代码写完之后的一切——CI/CD、安全测试编排（STO）、云成本管理（CCM）、Feature Flags、混沌工程。核心差异化是 **AIDA（AI Development Assistant）** ，贯穿整个软件交付生命周期的 AI 助手。  

两者的联系：Harness Inc. 是 DevOps 领域的 Harness 工程——为"代码交付"这个任务搭建完整基础设施；本章讨论的是 AI Agent 领域的 Harness 工程——为"Agent 执行任务"搭建完整基础设施。 **思路一致，领域不同** 。

### 10.4.6 Trae（字节跳动）— 国内最火 AI IDE

🟢 Trae — 字节跳动的 AI 原生 IDE

Trae 是字节跳动 2025 年推出的 AI 原生 IDE，基于 VS Code 二次开发， **国内市场份额增长最快** 的 AI IDE 产品。与 Cursor 不同，Trae 针对中国开发者做了深度优化。

**Trae 的核心差异化：**

- **中文原生支持** ：UI 全中文、中文意图识别准确率高、国内文档/博客覆盖率好
- **多模型免费策略** ：内置 Claude 3.5 Sonnet、AI-4o、DeepSeek 等模型，新用户免费额度充足
- **Builder 模式** ：类似 Cursor 的 Composer，支持多文件编辑、项目级代码生成
- **Chat 模式** ：对话式编程，支持 @file、@codebase、@web 等上下文引用
- **免费使用** ：对标 Cursor $20/月的订阅，Trae 目前免费，对国内开发者吸引力极大

**Trae vs Cursor 对比** ：  
• **语言适配** ：Trae 中文优化 > Cursor 英文原生  
• **模型选择** ：Trae 多模型切换 = Cursor 多模型  
• **价格** ：Trae 免费 > Cursor $20/月  
• **生态** ：Cursor 插件生态 > Trae（基于 VS Code 兼容插件）  
• **上下文工程** ：Cursor @codebase > Trae Builder 模式（Cursor 更精准）

### 10.4.7 WaLiCode — 小傅哥的开源 AI IDE

🟠 WaLiCode — [walicode.xiaofuge.cn](https://walicode.xiaofuge.cn/)

WaLiCode 是一款 **非常强的 AI IDE 工具** ，由知名技术博主小傅哥（付政委）开发，基于 Tauri 2 + React 19 + Rust 技术栈。与商业 IDE 不同，WaLiCode 有自己独特的优势——**SSH DevOps 模式** 和 **全栈开源架构** 。

**WaLiCode 的核心优势：**

- **SSH DevOps 模式** ：支持通过 SSH 直接连接远程服务器执行命令、管理文件、部署应用。这是绝大多数 AI IDE 不具备的能力，对于运维场景和远程开发至关重要
- **多协议适配层** ：同时支持 Anthropic、OpenAI、Ollama、Responses API 四种协议，模型切换零成本
- **五层权限递进** ：Bash AST 分析 → 规则引擎 → AI 安全审判 → 用户审批 → 熔断器，企业级安全保障
- **子代理系统** ：Explore（探索）、Verification（验证）、General（通用）三类型子代理，复杂任务自动分解
- **工具懒加载** ：核心工具 + SSH 工具 + 调试工具 + 部署工具分类加载，启动快、内存省
- **Rust 后端** ：用 Rust 实现的 SSH 客户端（russh）、LSP 轻量实现、AST 符号解析，性能高、内存安全
- **全开源** ：前端 React + 后端 Rust 全部开源，可私有化部署、可定制扩展

**WaLiCode 独特价值** ：  
WaLiCode 最大的差异化是 **SSH DevOps 能力**——你可以让 Agent 通过 SSH 连到生产服务器，执行诊断命令、查看日志、重启服务、部署应用。这在企业运维场景中极为重要，而 Claude Code、Cursor、Trae 等产品都不具备这一能力。  

此外，WaLiCode 的 **多协议适配层** 让企业在 OpenAI/Anthropic/Ollama 之间切换零成本，配合国产模型（DeepSeek/Qwen/GLM）可实现完全自主可控的 AI 编程环境。

### 10.4.8 Manus — 通用 Agent 的破圈者

🟣 Manus — 2026 年初爆火的通用 Agent

Manus 是 2026 年初由中国团队发布的 **通用 AI Agent** ，上线 48 小时内邀请码被炒到数千元，引发全网讨论。与 Coding Agent 不同，Manus 定位是 **"数字员工"**——能处理报表分析、市场调研、旅行规划、PPT 制作等各类白领工作。

**Manus 的 Harness 设计特点：**

- **虚拟机沙箱** ：每个任务在独立虚拟机中执行，配备浏览器 + 终端 + 文件系统 + Python 环境
- **异步执行** ：用户提交任务后可关闭浏览器，Manus 在云端自主完成，完成后通知用户
- **多模态输出** ：可生成 Excel、PPT、PDF、网页等各种格式的工作成果
- **自主规划** ：Agent 自主分解任务、上网搜索、编写代码、生成报告，全程无需人工干预
- **可复现性** ：每个任务的执行过程完全记录，可回放、可分享、可复用

### 10.4.9 Windsurf（Codeium）— 企业级 AI IDE

🔷 Windsurf — Codeium 的企业级 AI IDE

Windsurf 是 Codeium 推出的 AI IDE，核心特点是 **Flow 模式**——Agent 不仅写代码，还理解你的开发意图，主动建议下一步操作。适合企业级团队协作场景。

**Windsurf 核心特点：**

- **Cascade 功能** ：类似 Cursor 的 Composer，支持多文件编辑和项目级重构
- **企业安全** ：SOC 2 Type II 合规，代码不上传云端，支持私有化部署
- **多模型支持** ：Claude、AI、自研 Codeium 模型可切换
- **上下文理解** ：自动索引项目代码，精准定位相关文件

### 10.4.10 Cline — VSCode Agent 插件

🟡 Cline — VSCode 中的自主 Agent 插件

Cline 是一个 **开源的 VSCode 插件** ，将 VSCode 变成 Agent 工作环境。它的核心价值是 **零成本门槛**——不需要换 IDE，在现有 VSCode 中即可获得 Agent 能力。

**Cline 核心特点：**

- **开源免费** ：MIT 协议，社区活跃，可自行扩展
- **终端集成** ：Agent 可直接在 VSCode 终端中执行命令
- **文件编辑** ：支持多文件创建、编辑、Diff 预览
- **多模型** ：支持 OpenAI、Anthropic、Ollama、OpenRouter 等
- **MCP 支持** ：可连接 MCP Server 扩展工具能力

### 10.4.11 代表项目对比

| 项目 | 核心 Harness 组件 | 交互模式 | 适用场景 | 成本 |
| --- | --- | --- | --- | --- |
| **Claude Code** | 参数约束 + 文件系统 + CLAUDE.md | 终端 CLI / headless | 代码编写、调试、重构 | 按 Token 计费 |
| **Codex** | 云沙箱 + 异步任务 + 自验证 | 异步提交+查看 | 独立编码任务、CI/CD | 按任务计费 |
| **Cursor** | 上下文工程 + 编辑器集成 | IDE 内交互 | 日常开发辅助 | 订阅制 |
| **Devin** | 全沙箱 + 自主规划 + 自纠错 | 任务提交+监控 | 复杂长程任务 | $10-50/任务 |
| **Harness Inc.** | CI/CD + 安全 + 成本 + Feature Flags | 平台 Dashboard | 企业软件交付 | 企业订阅 |
| **Trae** | Builder 模式 + 多模型 + 中文优化 | IDE 内交互 | 国内开发、中文编程 | 免费 |
| **WaLiCode** | SSH DevOps + 多协议适配 + 五层权限 + 子代理 | IDE + SSH 远程 | 运维 Agent、远程开发、私有化 | 开源免费 |
| **Manus** | 虚拟机沙箱 + 异步执行 + 多模态输出 | 任务提交+通知 | 通用白领任务 | 按任务计费 |
| **Windsurf** | Cascade + 企业安全 + 上下文索引 | IDE 内交互 | 企业团队协作 | 订阅制 |
| **Cline** | VSCode 插件 + 终端集成 + MCP | VSCode 内交互 | 零成本 Agent 入门 | 开源免费 |

## 10.5 Harness 设计陷阱与最佳实践

Harness 不是"越多越好"，过度约束和约束不足都会出问题。

### 10.5.1 三大设计陷阱

陷阱 1：过度约束 — 限制太多 Agent 无法完成任务

想象一个被层层束缚的人——手脚都被绳子绑着，虽然绝对安全，但什么也干不了。  

典型症状：① Agent 总是说"我没有权限执行这个操作"；② max-turns 设得太低，复杂任务还没做完就被强制终止；③ 工具白名单太窄，连最基本的文件读写都不允许。  

**解法** ：按任务复杂度分级授权。简单任务严格约束，复杂任务适度放开。Claude Code 的 --allowedTools 就是这种思路——你可以精确控制哪些工具可用。

陷阱 2：约束不足 — 不加限制 Agent 可能做危险操作

想象一个没有任何交通规则的城市——虽然出行自由，但车祸频发。  

典型症状：① Agent 删除了重要文件；② Agent 泄露了 API Key；③ Agent 无限循环消耗大量 Token；④ Agent 执行了 rm -rf / 这样的危险命令。  

**解法** ：至少要有三层防护——工具白名单（声明式权限）、运行时拦截（动态检查参数）、审计日志（事后追溯）。详见第24章 Agent 安全与防护。

陷阱 3：组件缺失 — 缺了关键组件导致系统性失败

六大组件缺了任何一个，都会导致特定类型的失败：  

① **缺文件系统** → Agent 无法持久化工作成果，每次从零开始  
② **缺沙箱** → Agent 不能验证代码结果，只能"纸上谈兵"  
③ **缺 AGENTS.md** → Agent 不知道项目规则，按旧知识行事  
④ **缺 Web Search** → Agent 无法获取最新信息，回答过时  
⑤ **缺上下文工程** → Agent 长对话时丢失关键信息  
⑥ **缺 Hooks** → Agent 协作时无法互相检查质量

### 10.5.2 Harness 设计最佳实践清单

| 原则 | 具体做法 | 避免的问题 |
| --- | --- | --- |
| **最小权限** | 工具白名单只列必需工具，高危操作需审批 | 误操作、数据泄露 |
| **最大轮次限制** | 设置 max-turns（一般 10-20），防止无限循环 | Token 耗尽、死循环 |
| **沙箱隔离** | 代码执行在沙箱中，资源受限、网络受限 | 恶意代码、资源耗尽 |
| **知识注入** | AGENTS.md 写明项目规则、架构说明、编码约定 | 知识过时、违反约定 |
| **上下文管理** | 滑动窗口 + 摘要压缩 + 关键信息保留 | 信息腐烂、忘记约束 |
| **可观测性** | 全链路日志：每步输入/输出/耗时/Token | 无法调试、无法回溯 |
| **自验证** | 工具执行结果在沙箱中自动验证合理性 | 幻觉、错误结果 |
| **渐进授权** | 简单任务严约束，复杂任务宽约束 | 过度约束无法完成任务 |

✅ 一句话总结

Harness 的设计目标不是"绝对安全"（那是过度约束），而是 **"安全边界内的最大自主性"**——让 Agent 在安全范围内尽量自由地完成任务。就像高速公路——有护栏（安全边界），但车可以自由开到 120km/h（最大自主性）。

📊 本章知识图谱

围绕"变量是 Harness，不是 Model"的一条工程化主线：

- **10.1** ：Prompt → Context → Harness 三层范式与绑定约束论（ *认知* ）
- **10.2** ：Harness 六大组件及其解决的裸模型硬伤（ *组件* ）
- **10.3** ：从裸模型到完整 Harness 的性能提升实战（ *实践* ）
- **10.4** ：Claude Code、Codex、Cursor、Trae、WaLiCode 等代表产品分析（ *案例* ）
- **10.5** ：三大设计陷阱与最佳实践清单（ *设计* ）

🗺️ 系列与关联笔记

- **本篇所属系列**（小傅哥「AI Agent 智能体」）：
  - 第1章 [大模型与 Agent 基础概念](./第1章-大模型与Agent基础概念.md) — 模型能力与 Token 基础
  - 第2章 [什么是 AI Agent](./第2章-什么是AIAgent.md) — 感知-决策-行动-观察闭环
  - 第3章 [你的第一个 Agent：天气查询助手](./第3章-你的第一个Agent-天气查询助手.md) — 最简 Harness 雏形
  - 第4章 [提示词工程：与 LLM 沟通的语言](./第4章-提示词工程-与LLM沟通的语言.md) — 三层范式中的 Prompt 层
  - 第5章 [上下文工程：给 LLM 发送的内容](./第5章-上下文工程-给LLM发送的内容.md) — 三层范式中的 Context 层
  - 第6章 [ReAct：让 Agent 学会思考](./第6章-ReAct-让Agent学会思考.md) — Agent 循环与工具调用
  - 第7章 [Agent 的记忆系统](./第7章-Agent的记忆系统.md) — 上下文工程的前置知识
  - 第8章 [意图识别与决策中枢](./第8章-意图识别与决策中枢.md) — 决策链路
  - 第9章 [Agent 运行时：Loop 引擎与沙箱](./第9章-Agent运行时-Loop引擎与沙箱.md) — 上一章，沙箱与 Runtime 基础
  - **第10章 Harness 工程：大脑的工程化外壳（本篇）**
  - 第11章 [工业级 Harness 解剖：deepseek-harness-java](./第11章-工业级Harness解剖-deepseek-harness-java.md) — 下一章，真实工程解剖
- **站内延伸阅读**：
  - 状态机编排执行流程 → [LangGraph 入门](./LangGraph-入门.md)
  - Agent 安全与防护 → [第9章 Agent 运行时：Loop 引擎与沙箱](./第9章-Agent运行时-Loop引擎与沙箱.md)
  - 多 Agent 协作的真实工程案例 → [人只在三处介入：用多 Agent 重建研发流程](./人只在三处介入-用多Agent重建研发流程.md)

📋 八股总结 — 面试高频考点

Q1: 什么是 Harness Engineering？和 Prompt Engineering 有什么区别？

**Harness Engineering** ：为 AI Agent 搭建模型之外的整套基础设施——文件系统、沙箱、知识注入、工具协议、上下文管理、编排 Hooks。核心观点是"变量是 Harness，不是 Model"。  

**与 Prompt Engineering 的区别** ：Prompt Engineering 关注怎么写指令（一次性对话艺术），Harness Engineering 关注怎么搭基础设施（让 Agent 能真正干活）。两者是 **嵌套关系** 而非替代——Harness 包含 Context，Context 包含 Prompt，但边际产出已从 Prompt 转移到 Harness。  

面试要点：不要说"取代 Prompt"，要说"嵌套包含 Prompt，但工程效益的边际产出已转移"。

Q2: 绑定约束论是什么？有哪些实验证据？

**绑定约束论** ：对于长程任务，跨可比的前沿模型，Benchmark 方差由 Harness 主导，而非模型本身。类比：赛车再快，赛道坑坑洼洼成绩也不会好。  

**三组实验证据** ：  
① Bölük (2026a)：模型不动，只调 edit-tool 格式与脚手架 → 最高 10 倍提升  
② Trivedy (2026)：固定 AI-5.2，重构系统提示 + 中间件 + 自验证 → +13.7pp  
③ Meta-Harness (Lee et al., 2026)：自动化 Harness 优化 → 76.4%，超越所有手工方案，模型权重一个字节没改  

面试要点：对比数据——模型代际升级通常只 +2-4pp，Harness 优化可以 +10pp 以上甚至 10 倍差距。变量是 Harness，不是 Model。

Q3: Harness 六大组件分别解决什么问题？

① **文件系统** → 解决"无工作环境"：Agent 不能只在空中编代码，必须有项目目录、文件组织、版本控制  
② **沙箱执行** → 解决"不能执行代码"：Agent 写了代码得能跑，跑完能验证结果对不对  
③ **AGENTS.md** → 解决"知识过时"：无需训练就能注入项目规则、架构说明、编码约定  
④ **Web Search + MCP** → 解决"知识截止日期"：Agent 能搜索最新信息、调用实时 API  
⑤ **上下文工程** → 解决"无记忆与信息腐烂"：滑动窗口 + 摘要压缩 + 关键信息保留  
⑥ **编排 + Hooks** → 解决"无法协作"：多 Agent 调度 + 执行前后检查（pre/post/error/approval hooks）

Q4: 为什么 AGENTS.md 比训练微调更适合 Agent 知识注入？

四个优势：  
① **即写即生效** ：微调要花钱花时间训练，AGENTS.md 写完立刻生效  
② **随时可更新** ：微调的知识嵌入权重里很难修改，AGENTS.md 改了文件就更新了  
③ **无需训练数据** ：微调需要大量训练样本，AGENTS.md 只需要你项目的事实规则  
④ **多项目并行** ：微调的模型不能同时服务多个项目（知识混在一起），AGENTS.md 可以每个项目一份  

面试要点：AGENTS.md 解决的是 **知识时效性** 问题，不是知识深度问题。对于需要深度专业知识的场景，微调仍然有用——两者互补，不是互斥。

Q5: 上下文工程的三大策略是什么？

① **滑动窗口** ：保留最近 N 条消息，丢弃更早的。简单粗暴但有效，适合短期对话。大多数 LLM SDK 的默认策略。  
② **摘要压缩** ：把早期对话压缩成摘要，保留关键信息但大幅减少 Token。适合长对话、多轮任务。LangChain 的 ConversationSummaryMemory 就是这种实现。  
③ **关键信息保留** ：显式标记重要信息（任务约束、用户偏好、安全规则），永远不丢弃。通过 System Prompt + 变量注入实现。  

面试要点：三种策略 **组合使用** 效果最好——滑动窗口管近期、摘要管远期、关键信息永不丢。单独用任何一种都有缺陷。

Q6: Claude Code 的 Harness 设计思路是什么？

Claude Code 是 Harness Engineering 的 **教科书级实现** ，核心参数体现完整的安全架构：  

① **\--allowedTools** ：工具白名单，限制可用工具 → 权限控制  
② **\--max-turns** ：最大循环轮次限制 → 资源限制  
③ **\--model** ：指定使用哪个模型 → 模型选择  
④ **\--verbose** ：详细日志 → 可观测性  
⑤ **headless 模式** ：无交互纯命令行 → CI/CD 集成  
⑥ **CLAUDE.md** ：项目级知识注入 → AGENTS.md  

面试要点：Claude Code 证明了"headless + allowedTools + max-turns"就是最小可行 Harness 安全架构。不需要 GUI 交互，不需要人工审批，靠参数约束就实现了安全运行。  

**深入** ：参数只是冰山一角，源码分析揭示了三层纵深防御架构——命令安全检查（23+ 验证器）→ 权限决策引擎（shouldUseSandbox 三步决策 + 5 层设置源合并）→ OS 沙箱执行（Seatbelt/Bubblewrap + seccomp）。详见 **第9章 8.4.5** 。

Q7: 设计一个安全的 Agent Harness 架构需要考虑什么？

核心原则： **安全边界内的最大自主性**——不是"绝对安全"（那是过度约束），而是让 Agent 在安全范围内尽量自由地完成任务。  

必须考虑的七个要素：  
① **最小权限** ：工具白名单只列必需工具，高危操作需审批  
② **最大轮次限制** ：max-turns 防止无限循环和 Token 耗尽  
③ **沙箱隔离** ：代码执行在沙箱中，资源受限、网络受限  
④ **知识注入** ：AGENTS.md 写明项目规则和编码约定  
⑤ **上下文管理** ：滑动窗口 + 摘要 + 关键信息保留  
⑥ **可观测性** ：全链路日志，每步记录输入/输出/耗时/Token  
⑦ **渐进授权** ：简单任务严约束，复杂任务宽约束

Q8: Harness Engineering 的未来方向是什么？

三个方向：  
① **自动化 Harness 优化** ：Meta-Harness 论文证明了自动优化超越人工调参。未来会有"Harness 优化器"——像编译器优化代码一样自动优化 Agent 的 Harness 配置。  
② **Harness 标准化** ：MCP 已经在标准化工具接口，未来 AGENTS.md、沙箱配置、Hooks 定义都会有统一标准，就像 Docker 标准化了容器格式。  
③ **Harness 即产品** ：Claude Code、Codex、Cursor 这些产品本质上是在卖 Harness。未来会有更多"Harness as a Service"——用户选模型，平台提供 Harness。  

面试要点：类比"编译器优化"——Harness Engineering 正在从手工调参走向自动化优化，就像 C 编译器从手工优化走向 -O3 自动优化一样。

单选题

1\. 绑定约束论的核心观点是什么？

A 模型代际升级是提升Agent性能的唯一路径

B Benchmark方差由Harness主导，而非模型本身

C Prompt Engineering已经完全被Context Engineering取代

D 训练微调比AGENTS.md更高效

**解析：** 绑定约束论指出：对于长程任务，跨可比的前沿模型，Benchmark方差由Harness主导，而非模型本身。模型代际通常只+2-4pp，而Harness优化可以+10pp以上。

单选题

2\. Harness三大范式的迁移顺序是？

A Harness → Context → Prompt

B Context → Prompt → Harness

C Prompt → Context → Harness

D Prompt → Harness → Context

**解析：** 范式迁移顺序是 Prompt Engineering(2022-2023) → Context Engineering(2023-2025) → Harness Engineering(2025-2026+)。三者是嵌套关系，不是替代关系。

单选题

3\. Claude Code中用于限制Agent最大循环轮次的参数是？

A --allowedTools

B --max-turns

C --model

D --verbose

**解析：** --max-turns 限制最大循环轮次，防止Agent无限循环消耗Token。--allowedTools限制可用工具白名单，--model指定模型，--verbose输出详细日志。

多选题

4\. Harness六大组件中，哪些直接解决Agent"无法获取实时信息"的问题？（多选）

A AGENTS.md / System Prompt

B Web Search + MCP

C 沙箱执行

D 文件系统

**解析：** AGENTS.md解决知识过时（注入项目规则），Web Search+MCP解决知识截止日期（搜索最新信息+调用实时API）。沙箱解决不能执行代码，文件系统解决无工作环境。

单选题

5\. Bölük (2026a) 实验的核心发现是什么？

A 微调模型比裸模型好10倍

B 模型不动，只调整edit-tool格式与外围脚手架，最高10倍提升

C Prompt优化比Harness优化更有效

D 更大的模型一定比小模型好

**解析：** Bölük实验：模型完全不动，只调整edit-tool格式与外围工具脚手架，在15个模型上最高获得10倍提升。证明工具格式的影响力远超模型代际差异。

多选题

6\. 上下文工程的三大策略包括哪些？（多选）

A 滑动窗口（保留最近N条消息）

B 摘要压缩（把早期对话压缩成摘要）

C 关键信息保留（显式标记重要信息永不丢弃）

D 全量存储（保存所有历史消息不做压缩）

**解析：** 上下文工程三大策略：滑动窗口管近期、摘要压缩管远期、关键信息保留永不丢。全量存储会导致Token超限，不是可行策略。

单选题

7\. Claude Code 的三层纵深防御架构中，第一层“命令安全检查”的作用是？

A 在 OS 级别隔离命令执行环境

B 在命令进入沙箱前检测注入、Shell 元字符、危险路径

C 决定命令是否需要用户确认

D 记录所有命令执行日志

**解析：** 第一层是应用级静态分析：23+ 安全验证器 + Tree-sitter AST 解析，在命令进入沙箱前检测注入和危险命令。第二层是权限决策引擎，第三层是 OS 沙箱执行。

多选题

8\. Claude Code 权限决策引擎的三种模式是？（多选）

A auto-allow（沙箱内自动放行）

B regular（需常规校验/用户确认）

C disabled（不使用沙箱）

D force-kill（强制终止命令）

**解析：** 三种模式：auto-allow（沙箱内自动放行，逃逸回退 regular）、regular（需常规校验）、disabled（不使用沙箱）。另有 failIfUnavailable 硬失败模式。force-kill 不存在。
