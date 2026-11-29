---
title: 第2章 什么是 AI Agent
published: 2026-11-28
tags:
  - Agent
  - LLM
  - 意图识别
  - 任务规划
  - 大模型应用
category: Python 与 AI 应用开发
description: 从 ChatBot 到 Agent 的范式跃迁：四大核心模块、感知-决策-行动-观察闭环、8 步执行链路、意图识别与任务分类、执行调度，以及操作可逆性与授权范围。
url: https://ai-agent-guide.xiaofuge.cn/
---
> 引用自：小傅哥「AI Agent 智能体」 · [什么是 AI Agent](https://ai-agent-guide.xiaofuge.cn/)

从 ChatBot 到 Agent，AI 应用的范式跃迁

## 2.1 一个问题引入

如果我问你： **AI 聊天助手 是 AI Agent 吗？**

答案是：不是。AI 聊天助手 是一个出色的 **ChatBot（聊天机器人）** ，它能理解你的问题并生成回答。但它不会主动帮你查航班、订外卖、写代码到文件里。

而 AI Agent 可以。

这个区别看似微小，实则是 AI 应用的一次 **范式跃迁** 。ChatBot 时代的 AI 是一个"顾问"——你问它答，答案再好也需要你自己去执行。Agent 时代的 AI 是一个"员工"——你交代目标，它自己规划步骤、调用工具、交付结果。从"给你建议"到"替你完成"，中间隔着的是 **与真实世界交互的能力** 。理解这条分界线，是理解整本书的钥匙。

"ChatBot 回答问题，Agent 解决问题。"

## 2.2 ChatBot vs Agent：核心区别

我们先通过一个动画来看两者的区别。同样的任务： **"帮我查一下明天北京的天气"**

注意两者的本质差异不在"回答得好不好"，而在 **闭环是否完整** 。ChatBot 的闭环止步于"生成文本"——它能告诉你该去查天气，但查的动作要你来做。Agent 的闭环延伸到了"改变外部状态"——它真的调用了天气 API、拿到了数据、甚至可以进一步帮你设提醒。这个"感知→决策→行动→观察"的循环，就是 Agent 区别于一切对话式 AI 的根本特征。

ChatBot

用户：明天北京天气怎么样？

ChatBot：我无法实时查询天气，但你可以...

用户：那帮我订个提醒？

ChatBot：抱歉，我没有这个能力。

→ 只能对话，不能行动

Agent

用户：明天北京天气怎么样？

Agent：\[思考\] 需要调用天气API

Agent：\[工具调用\] weather\_api("北京", "2026-07-02")

Agent：\[观察\] 明天北京晴，28°C

→ 明天北京晴，最高28°C。需要我设个提醒吗？

看到了吗？ChatBot 只能"说"，Agent 能"做"。这个"做"的能力，来自于 Agent 独有的四个核心模块。

## 2.3 AI Agent 的四大核心模块

一个完整的 AI Agent 由四个核心模块组成，缺一不可：

🧠 Agent 四模块

**1\. LLM（大脑）**

负责理解、推理、决策。是 Agent 的"智力引擎"。

**2\. 记忆（Memory）**

短期记忆（对话上下文）+ 长期记忆（向量数据库）。长期记忆的存储与检索依赖 Embedding 与向量检索，可参考 [什么是向量数据库](./什么是向量数据库.md) 与 [词袋法与 TF-IDF](./词袋法与TF-IDF.md)。

**3\. 规划（Planning）**

将复杂任务拆解为子任务，制定执行计划。

**4\. 工具（Tools）**

调用外部 API、数据库、代码执行器等，实现"行动"。

```mermaid
flowchart TD
    input(["用户输入"])
    llm["LLM 理解"]
    plan["规划拆解"]
    memory["记忆检索"]
    tool["调用工具"]
    output(["返回结果"])

    input --> llm
    llm -->|需要行动| plan
    llm -->|直接回答| output
    plan --> memory
    memory --> tool
    tool --> output
```

## 2.4 Agent 是怎么工作的？

我们来看 Agent 完成一个任务的完整流程。以"帮我分析一下最近的房价趋势"为例：**感知（Perceive）**——Agent 通过 LLM 理解用户意图，随后依次进入决策、规划、行动与观察。

## 2.5 Agent 的核心闭环

上面的五个步骤可以抽象为一个经典闭环： **感知 → 决策 → 行动 → 反馈** 。这个闭环是所有 Agent 的基础运行模式。

这个闭环并非凭空而来，它源自控制论中的 OODA 循环（Observe-Orient-Decide-Act）。关键在于 **"反馈回到感知"这条虚线**——它让 Agent 从"一次性执行"变成"持续修正"。没有这条回边，Agent 就是一个单向流水线，遇到意外就会卡死；有了它，Agent 能在每次行动后观察结果、调整下一步，从而具备容错和自适应能力。这正是 Agent 能处理开放性任务的原因。

```mermaid
flowchart LR
    perceive(["感知"])
    decide["决策"]
    act["行动"]
    feedback["反馈"]

    perceive --> decide --> act --> feedback
    feedback -.->|循环| perceive
```

这个闭环不断循环，让 Agent 能够处理多步骤、多轮交互的复杂任务。后续章节讲的 [ReAct 模式](./ReAct-详解.md)、反思机制，都是在这个闭环基础上的演进。

## 2.6 操作可逆性与授权范围

Agent 闭环中“行动”这一步，在教学中往往被简化为“调用工具”。但工业级 Agent 必须回答一个问题： **哪些操作可以自由执行，哪些需要用户确认？**

🔌 真实案例：Claude Code 的操作分级

Claude Code（Anthropic 的 CLI Agent）将所有操作按 **可逆性** 分为三级，决定了是否需要用户确认。

| 级别 | 定义 | 执行策略 | 示例 |
| --- | --- | --- | --- |
| **可逆操作** | 可以通过撤销、回滚或自动修复恢复的操作 | ✅ 自由执行，不需确认 | 读文件、搜索代码、运行测试、创建临时文件 |
| **不可逆操作** | 无法撤销或恢复代价极高的操作 | ⚠️ 需用户确认后执行 | 删除文件、Git push、发送邮件、修改配置文件 |
| **危险操作** | 影响系统安全或造成不可控后果的操作 | 🚫 始终需要确认，且不能跳过 | `rm -rf /`、`git push --force`、修改 `settings.json` |

### 授权范围原则

比可逆性分级更重要的是 **授权范围原则** 。Claude Code 有一条核心规则：

📜 单次授权 ≠ 全局授权

用户批准“删除 `dist/` 目录”不意味着批准“删除任意目录”。每次不可逆操作都需要独立确认。授权的范围仅限于用户明确指定的操作对象和操作类型。

这条原则防止了 **授权蔓延** ：用户一旦批准了一次操作，Agent 不能以此为依据自动执行同类操作。

### 为什么可逆性比安全性更重要？

传统的安全模型按“危险等级”分级（低危/中危/高危）。但 Agent 场景下， **可逆性** 是更实用的判断标准：

- 运行测试是“安全的”但也“可逆”（失败了重跑即可），所以自由执行
- 修改文件是“中危的”但如果有 Git 可以回滚，仍可归为“可逆”
- 发送邮件是“安全的”（不损坏系统）但 **不可逆** （发出去收不回来），所以需要确认

💡 面试加分点

当被问“Agent 如何安全地执行操作”时，能说出 **可逆性分级** 而非简单的“危险等级分类”，并解释“单次授权 ≠ 全局授权”原则，能展现出对工业级 Agent 设计的深入理解。

## 2.7 Agent vs ChatBot vs Copilot

面试中经常被问到这三者的区别，我们用一张表总结：

三者代表了 AI 应用自主性的三个层级。ChatBot 是 **被动应答** ，Copilot 是 **人机协作** （AI 给建议、人来执行），Agent 是 **自主执行** （AI 定计划、AI 去落地）。越往后，AI 的自主性越强、人的参与度越低，但对系统的可靠性和安全性要求也越高。理解这个光谱，能帮你在面试中精准定位产品形态。

| 维度 | ChatBot | Copilot | Agent |
| --- | --- | --- | --- |
| 核心能力 | 对话回答 | 辅助完成 | 自主完成 |
| 自主性 | 无 | 低（需人引导） | 高（自主规划） |
| 工具使用 | ✗ | 有限 | ✓ 完整 |
| 记忆能力 | 短期 | 短期 | 短期+长期 |
| 典型产品 | AI 聊天助手 | GitHub Copilot | Devin, AutoAgent |

## 2.8 从用户输入到输出的完整链路

面试最高频的问题之一： **整个 Agent 从用户发出消息到完成任务，中间经历了哪些步骤？** 很多面试官会要求你从接收消息开始，一步一步讲清楚每一步做了什么、为什么需要、哪些模块负责。本节把这条链路彻底拆透。

"能画出完整链路图，面试基本稳了。"

### 🔗 完整 8 步链路

一条完整的 Agent 执行链路，从用户输入到最终输出，包含 8 个核心步骤：

```mermaid
flowchart LR
    step1(["Step 1<br/>用户输入接收"])
    step2["Step 2<br/>意图识别"]
    step3["Step 3<br/>任务分类"]
    step4["Step 4<br/>任务拆解"]
    step5["Step 5<br/>执行调度"]
    step6["Step 6<br/>工具调用"]
    step7["Step 7<br/>结果整合"]
    step8(["Step 8<br/>输出返回"])

    step1 --> step2 --> step3
    step3 -->|复杂任务| step4 --> step5
    step3 -->|简单任务| step5
    step5 -->|需要工具| step6
    step5 -->|纯推理| step7
    step6 --> step7
    step7 --> step8
    step5 -.->|迭代循环| step2
```

注意： **Step 5 → Step 2** 的回边表示 Agent 在执行调度后，可能发现需要重新理解意图（比如工具返回了新信息），进入迭代循环。这正是 Agent 与 ChatBot 的核心差异——Agent 不是一条直线，而是可以 **循环迭代** 的。

📌 每一步详细说明

**Step 1: 用户输入接收**

做什么：接收用户的原始消息（文本、图片、语音等），进行预处理（格式化、清洗噪声）。为什么需要：这是 Agent 与外部世界的接口，所有后续步骤都基于此输入。负责模块：输入处理模块 + 消息队列。

**Step 2: 意图识别**

做什么：理解用户想做什么——是简单问答？是代码修改？还是复杂的多步任务？为什么需要：不同的意图决定不同的执行路径。负责模块：LLM（语义理解）+ 规则引擎（关键词匹配）。

**Step 3: 任务分类**

做什么：判断任务类型和复杂度等级（简单问答 / 代码解释 / 代码修改 / 复杂开发）。为什么需要：复杂度决定是否需要拆解，类型决定调用哪些工具。负责模块：分类器（LLM 推理或规则引擎）。

**Step 4: 任务拆解**

做什么：将复杂任务分解为有序的子任务序列，并确定依赖关系和执行顺序。为什么需要：LLM 单次调用无法完成复杂目标，必须拆成可执行的小步骤。负责模块：规划模块（Planning）——详见 2.3 节。

**Step 5: 执行调度**

做什么：决定先做什么后做什么，何时调用模型推理、何时调用外部工具。为什么需要：资源有限，执行顺序影响效率和结果质量。负责模块：调度器（Scheduler）——详见 2.9 节。

**Step 6: 工具调用**

做什么：通过 Function Calling / MCP 协议调用外部工具（搜索引擎、数据库、代码执行器、API 等）。为什么需要：LLM 本身无法查天气、执行代码、读写文件，必须借助工具。负责模块：工具模块（Tools）+ Function Calling 接口。

**Step 7: 结果整合**

做什么：收集各子步骤的输出（模型推理结果 + 工具返回数据），整合为逻辑连贯的完整答案。为什么需要：多步执行的结果是碎片化的，必须缝合才能形成有意义的回复。负责模块：LLM（结果合成）+ 记忆模块（中间结果缓存）。

**Step 8: 输出返回**

做什么：格式化最终结果（文本、表格、代码块、图表等），返回给用户。同时将本次交互存入记忆。为什么需要：用户体验取决于输出质量；记忆存入为下次交互提供上下文。负责模块：格式化引擎 + 记忆写入模块。

来看一段模拟完整链路执行的代码：

```python
# 模拟 Agent 完整执行链路

class AgentChain:
    def __init__(self):
        self.llm = LLMEngine()       # Step 2/5/7 的核心引擎
        self.memory = MemoryStore()   # 记忆模块
        self.tools = ToolRegistry()   # Step 6 的工具集
        self.classifier = TaskClassifier()  # Step 3 分类器
        self.planner = TaskPlanner()        # Step 4 规划器

    def run(self, user_input):
        # Step 1: 用户输入接收
        raw_msg = InputHandler.receive(user_input)
        print(f"[Step1] 收到原始消息: {raw_msg}")

        # Step 2: 意图识别
        intent = self.llm.identify_intent(raw_msg)
        print(f"[Step2] 意图识别结果: {intent}")  # e.g. "数据分析"

        # Step 3: 任务分类
        task_type, complexity = self.classifier.classify(intent)
        print(f"[Step3] 任务类型={task_type}, 复杂度={complexity}")

        # Step 4: 任务拆解（仅复杂任务）
        if complexity == "complex":
            sub_tasks = self.planner.decompose(raw_msg, intent)
            print(f"[Step4] 拆解为 {len(sub_tasks)} 个子任务")
        else:
            sub_tasks = [raw_msg]  # 简单任务无需拆解
            print(f"[Step4] 简单任务，无需拆解")

        # Step 5: 执行调度
        schedule = self.llm.schedule(sub_tasks, self.tools.available_tools())
        print(f"[Step5] 调度计划: {schedule}")

        results = []
        for task in schedule:
            # Step 6: 工具调用（需要时）
            if task.need_tool:
                tool_result = self.tools.call(task.tool_name, task.tool_args)
                print(f"[Step6] 工具 {task.tool_name} 返回: {tool_result}")
                results.append(tool_result)
            else:
                # 纯模型推理
                model_result = self.llm.reason(task.prompt)
                print(f"[Step5→推理] 模型推理结果: {model_result}")
                results.append(model_result)

        # Step 7: 结果整合
        final_answer = self.llm.synthesize(results, original_intent=intent)
        print(f"[Step7] 整合完成: {final_answer}")

        # Step 8: 输出返回
        formatted = OutputFormatter.format(final_answer)
        self.memory.save_interaction(raw_msg, intent, formatted)
        print(f"[Step8] 输出返回给用户")
        return formatted

# 执行示例
agent = AgentChain()
result = agent.run("帮我分析最近北京房价趋势")
# [Step1] 收到原始消息: 帮我分析最近北京房价趋势
# [Step2] 意图识别结果: 数据分析
# [Step3] 任务类型=complex, 复杂度=complex
# [Step4] 拆解为 3 个子任务
# [Step5] 调度计划: [search_housing_data → analyze_trend → generate_report]
# [Step6] 工具 search_api 返回: {...房价数据...}
# [Step5→推理] 模型推理结果: 一线城市环比下降2%
# [Step7] 整合完成: 北京房价分析报告
# [Step8] 输出返回给用户
```

```java
// 模拟 Agent 完整执行链路

public class AgentChain {
    private LLMEngine llm = new LLMEngine();           // Step 2/5/7 的核心引擎
    private MemoryStore memory = new MemoryStore();     // 记忆模块
    private ToolRegistry tools = new ToolRegistry();    // Step 6 的工具集
    private TaskClassifier classifier = new TaskClassifier(); // Step 3 分类器
    private TaskPlanner planner = new TaskPlanner();         // Step 4 规划器

    public String run(String userInput) {
        // Step 1: 用户输入接收
        String rawMsg = InputHandler.receive(userInput);
        System.out.println("[Step1] 收到原始消息: " + rawMsg);

        // Step 2: 意图识别
        Intent intent = llm.identifyIntent(rawMsg);
        System.out.println("[Step2] 意图识别结果: " + intent);

        // Step 3: 任务分类
        ClassifyResult result = classifier.classify(intent);
        System.out.printf("[Step3] 任务类型=%s, 复杂度=%s%n", result.taskType, result.complexity);

        // Step 4: 任务拆解
        List<String> subTasks;
        if ("complex".equals(result.complexity)) {
            subTasks = planner.decompose(rawMsg, intent);
            System.out.printf("[Step4] 拆解为 %d 个子任务%n", subTasks.size());
        } else {
            subTasks = List.of(rawMsg);
            System.out.println("[Step4] 简单任务，无需拆解");
        }

        // Step 5: 执行调度
        List<Task> schedule = llm.schedule(subTasks, tools.availableTools());
        System.out.println("[Step5] 调度计划: " + schedule);

        List<Object> results = new ArrayList<>();
        for (Task task : schedule) {
            // Step 6: 工具调用
            if (task.needTool) {
                Object toolResult = tools.call(task.toolName, task.toolArgs);
                System.out.printf("[Step6] 工具 %s 返回: %s%n", task.toolName, toolResult);
                results.add(toolResult);
            } else {
                // 纯模型推理
                Object modelResult = llm.reason(task.prompt);
                System.out.printf("[Step5→推理] 模型推理结果: %s%n", modelResult);
                results.add(modelResult);
            }
        }

        // Step 7: 结果整合
        String finalAnswer = llm.synthesize(results, intent);
        System.out.println("[Step7] 整合完成: " + finalAnswer);

        // Step 8: 输出返回
        String formatted = OutputFormatter.format(finalAnswer);
        memory.saveInteraction(rawMsg, intent, formatted);
        System.out.println("[Step8] 输出返回给用户");
        return formatted;
    }

    public static void main(String[] args) {
        AgentChain agent = new AgentChain();
        String result = agent.run("帮我分析最近北京房价趋势");
    }
}
```

代码中每一步都打印了日志，你可以清楚地看到 **一条消息从进入 Agent 到变成最终输出，走过了哪些节点** 。面试时，能讲出这 8 步并解释每步的作用，就是满分回答。

## 2.9 意图识别与任务分类

Step 2（意图识别）和 Step 3（任务分类）是整条链路的 **分叉点**——Agent 能否走上正确的执行路径，取决于这两步做得好不好。面试中经常追问： **Agent 怎么理解用户意图？怎么判断任务复杂度？**

### 🎯 三种意图识别方法

意图识别的三种方法对比

| 方法 | 原理 | 优点 | 缺点 | 适用场景 |
| --- | --- | --- | --- | --- |
| 关键词匹配 | 匹配预设关键词，如"天气"→查询意图 | 速度快，成本低 | 粗粒度，误判率高 | 简单指令型交互 |
| 语义理解 | 通过 LLM 深层理解用户表达的真实意图 | 精准，能理解隐含意图 | 成本高，延迟大 | 复杂多意图场景 |
| 模式识别 | 基于历史对话模式匹配相似意图 | 利用经验，越用越准 | 依赖数据量，新意图难识别 | 高频重复场景 |

实际工程中， **三者通常组合使用** ：先用关键词匹配快速筛选常见意图，命中后直接走快速路径；没命中则交给 LLM 做语义理解；长期积累的模式数据用于优化匹配规则。这就是 **分层意图识别** 策略。

```python
# 分层意图识别：关键词 → 语义 → 模式

def identify_intent(user_input, context):
    # 第一层：关键词匹配（快路径）
    keyword_intent = match_keywords(user_input)
    if keyword_intent and keyword_intent.confidence > 0.9:
        return keyword_intent  # 高置信度，直接返回

    # 第二层：语义理解（慢路径）
    semantic_intent = llm_understand_intent(user_input, context)
    if semantic_intent.confidence > 0.7:
        # 记录新模式，丰富规则库
        pattern_db.record(user_input, semantic_intent)
        return semantic_intent

    # 第三层：模式识别（兜底）
    pattern_intent = match_patterns(user_input, pattern_db)
    return pattern_intent or semantic_intent

# 示例
print(identify_intent("明天天气咋样", []))
# → Intent(type="查询", sub_type="天气", confidence=0.95)  # 关键词命中

print(identify_intent("我项目里这段代码跑不通，帮我看看", []))
# → Intent(type="代码修改", confidence=0.85)  # 语义理解命中
```

```java
// 分层意图识别：关键词 → 语义 → 模式

public class IntentIdentifier {

    public Intent identifyIntent(String userInput, List<Context> context) {
        // 第一层：关键词匹配（快路径）
        Intent keywordIntent = matchKeywords(userInput);
        if (keywordIntent != null && keywordIntent.getConfidence() > 0.9) {
            return keywordIntent;  // 高置信度，直接返回
        }

        // 第二层：语义理解（慢路径）
        Intent semanticIntent = llmUnderstandIntent(userInput, context);
        if (semanticIntent.getConfidence() > 0.7) {
            // 记录新模式，丰富规则库
            patternDB.record(userInput, semanticIntent);
            return semanticIntent;
        }

        // 第三层：模式识别（兜底）
        Intent patternIntent = matchPatterns(userInput, patternDB);
        return patternIntent != null ? patternIntent : semanticIntent;
    }
}
```

### 📊 任务分类矩阵

意图识别之后，Agent 需要对任务进行分类，决定 **执行策略** 。不同的任务类型对应不同的处理路径：

任务分类矩阵：类型 → 策略 → 路径

| 任务类型 | 典型输入 | 执行策略 | 链路路径 | 复杂度 |
| --- | --- | --- | --- | --- |
| 简单问答 | "Python 的 list 怎么排序？" | 直接回答 | Step 1→2→3→5→7→8 | 低 |
| 代码解释 | "这段代码在做什么？" | 分析 + 输出说明 | Step 1→2→3→5→7→8 | 中 |
| 代码修改 | "把这段代码改成异步版本" | 理解+定位+修改 | Step 1→2→3→4→5→6→7→8 | 中高 |
| 复杂开发 | "帮我搭建一个 REST API 项目" | Step 1→2→3→4→5→6→7→8（多轮循环） | 高 |  |

关键观察： **简单问答可以跳过 Step 4（任务拆解）和 Step 6（工具调用）** ，直接走快速路径。而复杂开发任务必须走完全部 8 步，且 Step 5→2 的迭代循环可能执行多轮。

### 🔀 分类决策流程图

```mermaid
flowchart TD
    input(["用户输入"])
    intent["意图识别"]
    classify["任务分类"]
    simple(["简单问答<br/>→ 直接回答"])
    explain["代码解释<br/>→ 分析 + 说明"]
    modify["代码修改<br/>→ 定位 + 修改"]
    complexTask["复杂开发<br/>→ 拆解 + 多步执行"]

    input --> intent --> classify
    classify -->|简单问答| simple
    classify -->|代码解释| explain
    classify -->|代码修改| modify
    classify -->|复杂开发| complexTask
    explain --> simple
    modify --> simple
    complexTask --> simple
```

```python
# 任务分类器：判断复杂度并选择执行路径

class TaskClassifier:
    # 关键词 → 复杂度的映射规则
    COMPLEXITY_RULES = {
        "简单问答": {
            "keywords": ["是什么", "怎么用", "区别", "概念"],
            "path": "direct_answer",
            "complexity": "low"
        },
        "代码解释": {
            "keywords": ["这段代码", "什么意思", "解释一下"],
            "path": "analyze_explain",
            "complexity": "medium"
        },
        "代码修改": {
            "keywords": ["修改", "改成", "优化", "修复", "重构"],
            "path": "locate_modify",
            "complexity": "medium_high"
        },
        "复杂开发": {
            "keywords": ["搭建", "实现", "开发", "创建项目", "从零开始"],
            "path": "decompose_execute",
            "complexity": "high"
        }
    }

    def classify(self, intent):
        # 规则匹配 + LLM 兜底
        for task_type, rule in self.COMPLEXITY_RULES.items():
            if any(kw in intent.raw_input for kw in rule["keywords"]):
                return task_type, rule["complexity"], rule["path"]

        # 规则未命中，交给 LLM 判断
        llm_result = self.llm_classify(intent)
        return llm_result.type, llm_result.complexity, llm_result.path

# 示例
classifier = TaskClassifier()
print(classifier.classify(Intent(raw_input="Python list 怎么排序？")))
# → ("简单问答", "low", "direct_answer")

print(classifier.classify(Intent(raw_input="帮我搭建一个 REST API")))
# → ("复杂开发", "high", "decompose_execute")
```

```java
// 任务分类器：判断复杂度并选择执行路径

import java.util.*;

public class TaskClassifier {

    private static final Map<String, ComplexityRule> COMPLEXITY_RULES = new HashMap<>();

    static {
        COMPLEXITY_RULES.put("简单问答", new ComplexityRule(
            Arrays.asList("是什么", "怎么用", "区别", "概念"), "direct_answer", "low"));
        COMPLEXITY_RULES.put("代码解释", new ComplexityRule(
            Arrays.asList("这段代码", "什么意思", "解释一下"), "analyze_explain", "medium"));
        COMPLEXITY_RULES.put("代码修改", new ComplexityRule(
            Arrays.asList("修改", "改成", "优化", "修复", "重构"), "locate_modify", "medium_high"));
        COMPLEXITY_RULES.put("复杂开发", new ComplexityRule(
            Arrays.asList("搭建", "实现", "开发", "创建项目", "从零开始"), "decompose_execute", "high"));
    }

    public ClassifyResult classify(Intent intent) {
        // 规则匹配
        for (Map.Entry<String, ComplexityRule> entry : COMPLEXITY_RULES.entrySet()) {
            String taskType = entry.getKey();
            ComplexityRule rule = entry.getValue();
            for (String kw : rule.keywords) {
                if (intent.getRawInput().contains(kw)) {
                    return new ClassifyResult(taskType, rule.complexity, rule.path);
                }
            }
        }
        // 规则未命中，交给 LLM 判断
        return llmClassify(intent);
    }

    static class ComplexityRule {
        List<String> keywords;
        String path;
        String complexity;
        ComplexityRule(List<String> keywords, String path, String complexity) {
            this.keywords = keywords;
            this.path = path;
            this.complexity = complexity;
        }
    }
}
```

## 2.10 执行调度决策

Agent 拿到子任务列表后，下一步是 **执行调度**——决定先做什么后做什么，什么时候该调用模型（推理/理解/生成文本），什么时候该调用工具（搜索/计算/文件操作）。这是 2.7 链路中 Step 5 的核心逻辑。

"调度器的质量，决定了 Agent 是'聪明地做事'还是'笨拙地乱撞'。"

### 🌳 调度决策树

调度决策的核心逻辑可以用一棵决策树描述：

```mermaid
flowchart TD
    task(["当前子任务"])
    q1{"需要外部数据？"}
    callTool["调用工具<br/>（搜索/计算/文件）"]
    q2{"需要逻辑推理？"}
    callModel["调用模型<br/>（理解/推理/生成）"]
    q3{"需要格式化输出？"}
    format["调用模型<br/>（格式化/润色）"]
    q4{"需要验证结果？"}
    verify["工具 + 模型<br/>（交叉验证）"]
    done(["执行完成"])

    task --> q1
    q1 -->|是| callTool
    q1 -->|否| q2
    callTool --> q2
    q2 -->|是| callModel
    q2 -->|否| q3
    callModel --> q3
    q3 -->|是| format
    q3 -->|否| q4
    format --> q4
    q4 -->|是| verify
    q4 -->|否| done
    verify --> done
```

⚡ 模型 vs 工具：何时调用谁？

**调用模型（LLM）**
- 理解用户意图和上下文
- 逻辑推理和因果分析
- 生成文本、代码、创意内容
- 结果整合与格式化
- 判断下一步做什么

**调用工具（Tools）**
- 搜索实时信息（天气、新闻）
- 执行代码（运行、测试）
- 读写文件（磁盘操作）
- 调用外部 API（支付、数据库）
- 数学计算（高精度运算）

一个关键原则： **模型擅长"思考"，工具擅长"行动"** 。调度器的核心职责就是判断当前子任务属于哪一类，把任务分给最合适的执行者。

```python
# 调度器实现：根据任务特征分配执行路径

class Scheduler:
    def __init__(self, llm, tools):
        self.llm = llm
        self.tools = tools

    def dispatch(self, sub_task):
        """根据子任务特征，决定调用模型还是工具"""
        
        # 判断1：是否需要外部数据？
        if sub_task.requires_external_data:
            # 搜索、数据库查询、API调用 → 工具
            tool_name = self._select_tool(sub_task)
            result = self.tools.call(tool_name, sub_task.params)
            print(f"[调度] 工具执行: {tool_name} → {result}")
            return result

        # 判断2：是否需要逻辑推理？
        if sub_task.requires_reasoning:
            # 分析、推理、决策 → 模型
            result = self.llm.reason(sub_task.prompt)
            print(f"[调度] 模型推理: {sub_task.prompt} → {result}")
            return result

        # 判断3：是否需要格式化输出？
        if sub_task.requires_formatting:
            result = self.llm.format(sub_task.raw_output)
            print(f"[调度] 模型格式化 → {result}")
            return result

        # 判断4：是否需要验证结果？
        if sub_task.requires_verification:
            # 交叉验证：先工具获取事实，再模型判断一致性
            tool_result = self.tools.call("verify", sub_task.params)
            model_result = self.llm.reason(
                f"验证以下结果是否合理: {tool_result}"
            )
            print(f"[调度] 交叉验证 → 工具:{tool_result}, 模型:{model_result}")
            return model_result

        # 默认：模型处理
        return self.llm.reason(sub_task.prompt)

    def _select_tool(self, sub_task):
        """根据任务类型选择最合适的工具"""
        tool_map = {
            "search": "search_api",
            "database": "db_query",
            "code_execution": "code_runner",
            "file_operation": "file_handler",
            "calculation": "calculator"
        }
        return tool_map.get(sub_task.tool_type, "general_tool")

# 执行示例
scheduler = Scheduler(LLMEngine(), ToolRegistry())

# 搜索类任务 → 调用工具
scheduler.dispatch(SubTask(type="search", requires_external_data=True))
# [调度] 工具执行: search_api → {"北京房价": ...}

# 推理类任务 → 调用模型
scheduler.dispatch(SubTask(type="analyze", requires_reasoning=True))
# [调度] 模型推理: 分析房价趋势 → 一线城市环比下降2%

# 验证类任务 → 工具+模型
scheduler.dispatch(SubTask(type="verify", requires_verification=True))
# [调度] 交叉验证 → 工具:数据查询结果, 模型:验证通过
```

```java
// 调度器实现：根据任务特征分配执行路径

public class Scheduler {
    private final LLMEngine llm;
    private final ToolRegistry tools;

    public Scheduler(LLMEngine llm, ToolRegistry tools) {
        this.llm = llm;
        this.tools = tools;
    }

    public Object dispatch(SubTask subTask) {
        // 判断1：是否需要外部数据？
        if (subTask.requiresExternalData) {
            String toolName = selectTool(subTask);
            Object result = tools.call(toolName, subTask.params);
            System.out.printf("[调度] 工具执行: %s → %s%n", toolName, result);
            return result;
        }

        // 判断2：是否需要逻辑推理？
        if (subTask.requiresReasoning) {
            Object result = llm.reason(subTask.prompt);
            System.out.printf("[调度] 模型推理: %s → %s%n", subTask.prompt, result);
            return result;
        }

        // 判断3：是否需要格式化输出？
        if (subTask.requiresFormatting) {
            Object result = llm.format(subTask.rawOutput);
            System.out.printf("[调度] 模型格式化 → %s%n", result);
            return result;
        }

        // 判断4：是否需要验证结果？
        if (subTask.requiresVerification) {
            Object toolResult = tools.call("verify", subTask.params);
            Object modelResult = llm.reason("验证以下结果是否合理: " + toolResult);
            System.out.printf("[调度] 交叉验证 → 工具:%s, 模型:%s%n", toolResult, modelResult);
            return modelResult;
        }

        // 默认：模型处理
        return llm.reason(subTask.prompt);
    }

    private String selectTool(SubTask subTask) {
        return switch (subTask.toolType) {
            case "search" -> "search_api";
            case "database" -> "db_query";
            case "code_execution" -> "code_runner";
            case "file_operation" -> "file_handler";
            case "calculation" -> "calculator";
            default -> "general_tool";
        };
    }
}
```

调度器的核心价值在于 **避免无谓的调用** ：如果用户只是问"Python 怎么排序"，不需要调用搜索工具，模型直接回答即可；如果用户问"北京明天天气"，模型无法知道实时数据，必须调用工具。调度器就是在做这个判断。

📊 本章知识图谱

从"是什么"到"怎么跑起来"的一条主线：

- **2.1-2.2** ：ChatBot 与 Agent 的分界线——闭环是否完整（ *认知* ）
- **2.3-2.5** ：四大模块 + 感知→决策→行动→反馈闭环（ *骨架* ）
- **2.6** ：操作可逆性与授权范围——工业级 Agent 的安全底线（ *约束* ）
- **2.7** ：ChatBot / Copilot / Agent 的自主性光谱（ *定位* ）
- **2.8-2.10** ：8 步执行链路 → 意图识别 → 任务分类 → 执行调度（ *运行* ）

🗺️ 系列与关联笔记

- **本篇所属系列**（小傅哥「AI Agent 智能体」）：
  - 第1章 [大模型与 Agent 基础概念](./第1章-大模型与Agent基础概念.md) — Token、Prompt、Embedding、Function Calling 等零件
  - **第2章 什么是 AI Agent（本篇）**
  - 第3章 [你的第一个 Agent：天气查询助手](./第3章-你的第一个Agent-天气查询助手.md) — 把本篇的四模块与闭环写成代码
  - 第4章 [提示词工程：与 LLM 沟通的语言](./第4章-提示词工程-与LLM沟通的语言.md) — Agent 大脑的输入端
- **站内延伸阅读**：
  - 长期记忆的载体 → [什么是向量数据库](./什么是向量数据库.md)
  - 规划与调度的框架实现 → [LangGraph 入门](./LangGraph-入门.md)
  - ReAct 推理循环 → [ReAct 详解：让 Agent 学会思考](./ReAct-详解.md)
  - 多 Agent 协作的真实工程案例 → [人只在三处介入：用多 Agent 重建研发流程](./人只在三处介入-用多Agent重建研发流程.md)

📋 八股总结 — 面试高频考点

Q1: 什么是 AI Agent？它和 ChatBot 的本质区别是什么？

AI Agent 是一种能够 **感知环境、自主规划、使用工具、采取行动** 来完成目标的 AI 系统。  
  
本质区别在于： **自主性** 。ChatBot 只能被动回答问题（输入→输出），Agent 能主动拆解任务、调用工具、多步执行（感知→规划→行动→反馈）。ChatBot 是"嘴"，Agent 是"手+脑"。

Q2: AI Agent 的四大核心模块是什么？分别有什么作用？

**① LLM（大脑）** ：理解意图、推理决策、生成回答  
**② 记忆（Memory）** ：短期记忆保存对话上下文，长期记忆通过向量库存储经验  
**③ 规划（Planning）** ：将复杂目标拆解为可执行的子任务序列  
**④ 工具（Tools）** ：调用外部 API、代码执行器、数据库等，实现"行动"能力  
  
四者协同构成 Agent 的完整能力闭环。缺了 LLM 没有智力，缺了记忆没有连贯性，缺了规划只能做简单任务，缺了工具无法与外部世界交互。

Q3: Agent 的"感知-决策-行动-反馈"闭环是什么意思？

这是 Agent 运行的基本范式：  
**感知** ：接收用户输入或环境变化  
**决策** ：LLM 推理分析，决定下一步做什么  
**行动** ：调用工具执行具体操作  
**反馈** ：观察行动结果，更新状态，决定是否继续循环  
  
这个闭环可以多轮循环，使 Agent 能处理需要多个步骤才能完成的复杂任务。ReAct 模式（第6章）就是这个闭环的经典实现。

Q4: Agent、ChatBot、Copilot 三者的区别？面试怎么答？

**ChatBot** ：被动对话，只能回答，不能行动。如 AI 聊天助手。  
**Copilot** ：辅助人类完成工作，人在主导，AI 是工具。如 GitHub Copilot。  
**Agent** ：自主完成目标，AI 主导，人可监督。能独立规划、决策、执行。  
  
关键区别在于 **自主性程度** ：ChatBot 无自主性，Copilot 低自主性（人主导），Agent 高自主性（AI 主导）。

Q5: 为什么说 2025-2026 年是 Agent 元年？技术条件发生了什么变化？

几个关键条件同时成熟：  
**① LLM 能力跃升** ：AI-4o、Claude 3.5、Gemini 2.0 推理能力大幅提升，足以支撑复杂规划  
**② Function Calling 标准化** ：OpenAI 等原生支持工具调用，不再需要 hack  
**③ MCP 协议** ：工具调用标准化，跨框架复用成为可能  
**④ 框架成熟** ：LangGraph、CrewAI、Google ADK、Spring AI 等生产级框架涌现，可参考 [LangGraph 入门](./LangGraph-入门.md)  
**⑤ 成本下降** ：模型调用成本大幅降低，多轮 Agent 调用经济可行

Q6: 从用户输入到 Agent 输出，完整链路包含哪些步骤？每步的作用是什么？

完整 8 步链路：  
**① 用户输入接收** ：接收原始消息，预处理清洗  
**② 意图识别** ：理解用户想做什么（问答/修改/开发），决定执行路径  
**③ 任务分类** ：判断任务类型和复杂度，决定是否需要拆解  
**④ 任务拆解** ：将复杂任务分解为子任务序列（仅复杂任务需要）  
**⑤ 执行调度** ：决定何时调用模型、何时调用工具，安排执行顺序  
**⑥ 工具调用** ：通过 Function Calling/MCP 调用外部工具获取数据或执行操作  
**⑦ 结果整合** ：收集各步骤输出，缝合为完整答案  
**⑧ 输出返回** ：格式化结果返回用户，同时存入记忆  
  
关键：Step 5→2 的回边表示迭代循环，Agent 不是单程直线，而是可以循环调整的。

Q7: Agent 如何判断一个任务是简单问答还是需要多步执行？判断依据是什么？

通过 **意图识别 + 任务分类** 两步判断：  
  
**意图识别** 有三种方法：关键词匹配（快但粗糙）、语义理解（精准但成本高）、模式识别（利用历史经验）。实际工程中三者组合使用，形成分层识别策略。  
  
**任务分类** 依据四个维度：  
① 是否需要外部数据？（需要 → 至少涉及工具调用）  
② 是否需要多步操作？（需要 → 必须任务拆解）  
③ 输入的复杂度？（单句问答 → 简单，长文+多要求 → 复杂）  
④ 是否有依赖关系？（步骤间有先后依赖 → 复杂调度）  
  
简单问答：跳过拆解和工具调用，直接回答。复杂任务：走完 8 步链路，可能多轮迭代。

Q8: Agent 的调度器如何决定"调用模型"还是"调用工具"？

调度决策的核心原则： **模型擅长思考，工具擅长行动** 。  
  
决策树的四个判断节点：  
① 需要外部数据？→ 调用工具（搜索/数据库/API）  
② 需要逻辑推理？→ 调用模型（理解/分析/生成）  
③ 需要格式化输出？→ 调用模型（润色/排版）  
④ 需要验证结果？→ 工具+模型交叉验证（工具获取事实，模型判断一致性）  
  
实际工程中，调度器还考虑成本和延迟：简单意图先用关键词快速路由（低成本），复杂意图才走完整 LLM 推理链路（高成本但精准）。

Q9: Agent 的操作可逆性分级是什么？为什么可逆性比安全性更实用？

**三级分类** ：可逆操作（读文件、运行测试）自由执行；不可逆操作（删除文件、Git push、发邮件）需用户确认；危险操作（rm -rf /、git push --force）始终需确认且不可跳过。  
  
**可逆性优于安全性** 的原因：运行测试“安全”但可逆，自由执行；修改文件“中危”但有 Git 可回滚，仍可归为可逆；发邮件“安全”但不可逆，需要确认。关键标准是“能否撤销”而非“是否危险”。  
  
**授权范围原则** ：单次授权 ≠ 全局授权。用户批准“删除 dist/”不意味着批准“删除任意目录”。每次不可逆操作需独立确认，防止授权蔓延。

Q10: 什么是“单次授权 ≠ 全局授权”原则？它解决了什么问题？

**原则** ：用户对某一操作的授权仅限于该次执行、该操作对象和该操作类型。不能以此为依据自动执行同类操作。  
  
**解决的问题** ：授权蔓延——Agent 获得一次“删除文件”许可后，开始自动删除其他文件，超出用户预期。  
  
**实现要点** ：①每次不可逆操作前重新请求确认；②确认信息包含具体操作对象（如“删除 dist/build.js”而非“删除文件”）；③危险操作的确认不可“不再提示”。

单选题

1\. AI Agent 与传统 ChatBot 最核心的区别是什么？

A Agent 使用更大的语言模型，回答更准确

B Agent 具备自主规划、决策和使用工具的能力

C Agent 只能回答预设的问题

D Agent 不需要自然语言处理技术

**解析：** 核心区别在于自主性。ChatBot 只能被动回答问题（输入→输出），Agent 能主动拆解任务、调用工具、多步执行（感知→规划→行动→反馈）。模型大小不是本质区别。

单选题

2\. 以下哪个不是 AI Agent 的四大核心模块之一？

A LLM（大语言模型）

B 记忆系统（Memory）

C 规划模块（Planning）

D 语音识别（ASR）

**解析：** AI Agent 的四大核心模块是：LLM（大脑）、记忆（短期+长期）、规划（任务拆解）、工具（调用外部能力）。语音识别是输入方式，不是 Agent 的核心模块。

单选题

3\. Agent 的"感知-决策-行动-反馈"闭环中，"决策"环节主要由哪个模块负责？

A 工具模块（Tools）

B LLM（大语言模型）

C 记忆系统（Memory）

D 外部 API

**解析：** 决策（Decide）主要由 LLM 负责。LLM 接收感知到的信息，结合记忆中的上下文，推理出下一步应该做什么。工具是行动阶段的执行者，记忆是辅助决策的参考。

单选题

4\. 关于 Agent、ChatBot、Copilot 三者的自主性，以下说法正确的是？

A ChatBot 自主性最高，Agent 自主性最低

B 三者自主性相同，只是应用场景不同

C Agent 自主性最高，ChatBot 无自主性，Copilot 居中

D Copilot 自主性最高，因为它能辅助编程

**解析：** 自主性排序：Agent > Copilot > ChatBot。Agent 能自主规划和执行，Copilot 需要人类引导（人主导），ChatBot 完全被动响应。

单选题

5\. 以下哪个产品最符合"AI Agent"的定义？

A AI 聊天助手（网页版聊天）

B GitHub Copilot（代码补全）

C Devin（自主完成开发任务的 AI 工程师）

D Google Translate（机器翻译）

**解析：** Devin 是一个能自主规划、编写代码、调试、部署的 AI 软件工程师，具备完整的 Agent 四模块，属于典型 AI Agent。AI 聊天助手 是 ChatBot，Copilot 是辅助工具，翻译工具不具备自主性。

单选题

6\. Agent 完整链路中，意图识别发生在哪一步？

A Step 1（用户输入接收）

B Step 2（意图识别）

C Step 3（任务分类）

D Step 5（执行调度）

**解析：** 意图识别发生在 Step 2。Step 1 只是接收原始消息，Step 2 才理解用户想做什么。Step 3 是基于意图结果进行任务分类，Step 5 是根据分类结果安排执行顺序。

多选题

7\. 以下哪些是 AI Agent 区别于 ChatBot 的关键特征？（多选）

A 能使用外部工具（API、数据库、代码执行器）

B 能将复杂任务拆解为子任务并规划执行顺序

C 能保存长期记忆，跨会话使用经验

D 能生成更长的文本回复

**解析：** 工具使用、任务规划、长期记忆都是 Agent 的关键特征。"生成更长的文本"只是输出长度差异，不是本质区别——ChatBot 也能生成长文本。

多选题

8\. AI Agent 的记忆系统通常包含哪些类型？（多选）

A 短期记忆（工作记忆/对话上下文）

B 长期记忆（向量数据库存储的经验）

C 遗传记忆（从父Agent继承）

D 情景记忆（具体事件和交互记录）

**解析：** Agent 的记忆系统通常包含：短期记忆（上下文窗口）、长期记忆（向量库）、情景记忆（具体交互记录）。"遗传记忆"是生物概念，不适用于 AI Agent。

多选题

9\. 以下哪些条件促成了 2025-2026 年 AI Agent 的爆发？（多选）

A LLM 推理能力大幅提升，足以支撑复杂规划

B Function Calling 和 MCP 协议标准化了工具调用

C LangGraph、CrewAI 等生产级框架成熟

D 量子计算突破了算力瓶颈

**解析：** Agent 爆发的条件：LLM 能力跃升、工具调用标准化（Function Calling/MCP）、框架成熟（LangGraph/CrewAI/ADK/Spring AI）、成本下降。量子计算与 Agent 爆发无直接关系。

多选题

10\. Agent 的意图识别有哪些方法？（多选）

A 关键词匹配：快速但粗糙，适合简单指令

B 语义理解：通过 LLM 精准理解深层意图

C 模式识别：基于历史对话模式匹配

D 随机猜测：不依赖任何规则，纯靠运气

**解析：** 意图识别的三种方法：关键词匹配（快但粗）、语义理解（精准但贵）、模式识别（利用经验）。"随机猜测"不是意图识别方法，Agent 不靠运气做决策。

多选题

11\. 以下哪些场景应该由调度器决定"调用工具"而非"调用模型"？（多选）

A 查询实时天气数据

B 分析房价趋势的因果关系

C 执行一段测试代码

D 将多个碎片结果整合为完整报告

**解析：** 查询实时天气和执行代码都需要外部操作，属于"调用工具"场景。分析因果和整合报告属于"调用模型"（推理和生成）。调度原则：需要外部数据/执行 → 工具，需要推理/生成 → 模型。

单选题

12\. Agent 的操作可逆性分级中，以下哪个操作属于"不可逆操作"，需要用户确认？

A 读取配置文件

B 运行单元测试

C 发送邮件通知

D 创建临时文件

**解析：** 发送邮件是不可逆操作——发出后无法收回，需要用户确认。读文件和创建临时文件是可逆操作，运行测试也是可逆的（失败了重跑即可）。可逆性分级的关键是"能否撤销"而非"是否危险"。

单选题

13\. “单次授权 ≠ 全局授权”原则的含义是什么？

A 用户每次使用 Agent 都需要重新登录授权

B 用户批准“删除 dist/”不意味着批准“删除任意目录”

C Agent 每次执行任何操作都需要用户确认

D 用户只能授权一次，之后 Agent 不能再执行任何操作

**解析：** 单次授权 ≠ 全局授权意味着每次不可逆操作需要独立确认，授权范围仅限于用户明确指定的操作对象和类型。这防止了授权蔓延——Agent 获得一次许可后不能自动执行同类操作。