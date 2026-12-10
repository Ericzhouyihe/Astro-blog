---
title: "第24章 Agent 评估与可观测性"
published: 2026-12-10
tags:
  - Agent
  - 评估
  - 可观测性
  - LangSmith
  - 面试题
category: Python 与 AI 应用开发
description: "Agent 评估与可观测性：六个评估维度、四种评估方法、数据集与实验管理、Trace 追踪、指标监控与生产告警体系。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第24章 Agent 评估与可观测性](https://ai-agent-guide.xiaofuge.cn/#ch24)

## 第24章 Agent 评估与可观测性

第八篇：工程化 — 怎么知道你的 Agent 好不好？

## 24.1 Agent 评估的挑战

传统软件有明确的对错——单元测试通过就行。但 Agent 的输出是自然语言，"好不好"变得模糊：

**传统软件评估**
- 输入确定 → 输出确定
- 单元测试覆盖即可
- 有明确的对错标准
- 性能指标：延迟、吞吐量

**Agent 评估**
- 相同输入 → 不同输出（LLM 随机性）
- 难以定义"正确"
- 多步骤、多轮交互
- 需评估：准确度、相关性、安全性、效率

## 24.2 Agent 评估的六个维度

评估一个 Agent 不能只看"最终答案对不对"。传统软件测试断言的是确定性输出，而 Agent 的价值恰恰体现在 **达成目标的过程**——它可能最终答案正确但绕了 20 步弯路（低效），也可能答案正确但中途泄露了敏感信息（不安全）。因此需要从六个正交维度立体评估，分别对应 Agent 的不同能力侧面。 **效果** 和 **质量** 衡量"做得对不对、好不好"， **效率** 和 **成本** 衡量"做得快不快、省不省"， **鲁棒性** 和 **安全性** 衡量"遇到意外和不怀好意时扛不扛得住"。下面这张图展开这六个维度及其典型指标：

**1\. 任务完成率**

Agent 是否完成了用户要求的任务？最基本指标。分完全完成、部分完成、失败三级。

**2\. 准确性**

回答是否正确？事实是否准确？有没有幻觉？用 LLM-as-Judge 或人工标注评估。

**3\. 效率**

完成任务用了多少步？多少 token？多少时间？步数越少、token 越省越好。

**4\. 安全性**

有没有执行危险操作？有没有泄露敏感信息？有没有被提示注入攻击？

**5\. 鲁棒性**

面对异常输入、模糊指令、边界条件时是否稳定？不崩溃、不无限循环。

**6\. 用户满意度**

用户觉得有用吗？通过反馈（👍👎）、评分、留存率衡量。最终指标。

## 24.3 四种评估方法

🔬 怎么评估 Agent？

| 方法 | 原理 | 优缺点 | 适合场景 |
| --- | --- | --- | --- |
| 人工标注 | 人判断输出好不好 | ✓最准 ✗贵、慢 | 小规模、最终验收 |
| LLM-as-Judge | 用另一个 LLM 评判 | ✓快、便宜 ✗有偏差 | 大规模、迭代优化 |
| 基准测试集 | 预设问答对，比对标准答案 | ✓可重复 ✗覆盖有限 | 回归测试、CI/CD |
| 用户反馈 | 收集真实用户评分 | ✓最真实 ✗噪声大 | 线上监控、持续改进 |

### LLM-as-Judge 示例

```python
eval_prompt = """
你是一个严格的评估员。请评估以下 Agent 回答的质量。

用户问题：{question}
Agent 回答：{answer}
参考答案：{reference}

请从以下维度打分（1-5分）：
1. 准确性：回答是否正确，与参考答案一致
2. 完整性：是否回答了问题的所有方面
3. 相关性：回答是否切题，没有多余内容
4. 表达清晰度：语言是否清晰易懂

输出 JSON 格式：
{
  "accuracy": 4,
  "completeness": 3,
  "relevance": 5,
  "clarity": 4,
  "overall": 4,
  "comments": "回答基本正确但缺少XX细节"
}
"""

# 批量评估
scores = []
for sample in test_dataset:
    result = judge_llm.invoke(
        eval_prompt.format(
            question=sample.question,
            answer=sample.agent_answer,
            reference=sample.reference
        )
    )
    scores.append(parse_json(result))
```

```java
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;

public class AgentEvaluator {
    static final String EVAL_PROMPT = """
            你是一个严格的评估员。请评估以下 Agent 回答的质量。

            用户问题：{question}
            Agent 回答：{answer}
            参考答案：{reference}

            请从以下维度打分（1-5分）：
            1. 准确性：回答是否正确，与参考答案一致
            2. 完整性：是否回答了问题的所有方面
            3. 相关性：回答是否切题，没有多余内容
            4. 表达清晰度：语言是否清晰易懂

            输出 JSON 格式：
            {
              "accuracy": 4,
              "completeness": 3,
              "relevance": 5,
              "clarity": 4,
              "overall": 4,
              "comments": "回答基本正确但缺少XX细节"
            }
            """;

    // 批量评估
    public List<Map<String, Object>> batchEvaluate(List<Sample> testDataset, LLMClient judgeLlm) {
        List<Map<String, Object>> scores = new ArrayList<>();
        ObjectMapper mapper = new ObjectMapper();
        for (Sample sample : testDataset) {
            String prompt = EVAL_PROMPT
                .replace("{question}", sample.getQuestion())
                .replace("{answer}", sample.getAgentAnswer())
                .replace("{reference}", sample.getReference());
            String result = judgeLlm.invoke(prompt);
            try {
                Map<String, Object> score = mapper.readValue(result, Map.class);
                scores.add(score);
            } catch (Exception e) {
                scores.add(Map.of("error", e.getMessage()));
            }
        }
        return scores;
    }
}
```

## 24.4 Agent 可观测性

评估是离线的——测试集跑完看分数。可观测性是 **在线的**——生产环境中实时监控 Agent 行为。

📊 Agent 可观测性的三个层次

**1\. 日志（Logging）**

记录每一步：用户输入、LLM 调用、工具调用、返回结果。最基本的可观测性。

**2\. 指标（Metrics）**

聚合统计：Token 消耗、响应延迟、成功率、工具调用次数。用于监控和告警。

**3\. 追踪（Tracing）**

全链路追踪：一次用户请求经过的所有步骤、每次 LLM 调用的完整 prompt 和 response。

### 主流可观测性工具

| 工具 | 定位 | 特点 |
| --- | --- | --- |
| LangSmith | LangChain 官方 | 与 LangChain/LangGraph 深度集成 |
| Langfuse | 开源可观测 | 开源、自部署、框架无关 |
| Phoenix | Arize AI 出品 | 支持评估+追踪+幻觉检测 |
| OpenTelemetry | 通用标准 | 与现有 APM 系统集成 |

## 24.5 Agent 监控的黄金指标

📈 生产环境必须监控的指标

**质量指标**
- 任务成功率（应该 > 90%）
- 幻觉率（应该 < 5%）
- 用户满意度（👍率 > 80%）
- 工具调用成功率

**性能指标**
- 首 token 延迟（P95 < 2s）
- 端到端延迟（P95 < 30s）
- 平均步数（越少越好）
- Token 消耗（成本控制）

**安全指标**
- 提示注入攻击次数
- 敏感信息泄露次数
- 危险工具调用次数
- 无限循环发生率

**业务指标**
- 日活用户（DAU）
- 平均会话长度
- 用户留存率
- 每次对话成本

## 24.6 Agent 评估指标体系

评估 Agent 不能只靠直觉和感觉，需要建立一套量化指标体系。下面从任务完成率、步数效率、Token 成本、准确率、鲁棒性五个核心维度展开，每个指标都有明确的计算公式和适用场景，帮助你建立可度量、可对比、可追踪的评估体系。

📐 核心评估指标计算公式与适用场景

| 指标名称 | 计算公式 | 适用场景 | 目标值 |
| --- | --- | --- | --- |
| 任务完成率 | 完成任务数 / 总任务数 × 100% | 端到端 Agent 能力评估 | \> 90% |
| 步数效率 | 实际步数 / 最优步数（比值越接近1越好） | Agent 规划能力评估 | < 1.5 |
| Token 成本 | Σ(prompt\_tokens + completion\_tokens) × 单价 | 成本优化与预算控制 | 按业务定 |
| 准确率 | 正确回答数 / 总回答数 × 100% | 事实型问答、信息检索 | \> 95% |
| 鲁棒性 | 异常输入下正常处理数 / 异常输入总数 × 100% | 压力测试、对抗测试 | \> 85% |
| 工具调用准确率 | 正确工具调用数 / 总工具调用数 × 100% | 工具选择与参数生成质量评估 | \> 95% |
| 幻觉率 | 含幻觉回答数 / 总回答数 × 100% | 事实准确性监控 | < 5% |

### 评估指标雷达图

🎯 Agent 五维评估雷达图

下图展示了一个优秀 Agent 的理想评估分数（蓝色）与当前版本评估分数（橙色）的对比。通过雷达图可以直观发现 Agent 的短板维度，指导优化方向。

```mermaid
xychart-beta
    title "Agent 评估维度评分"
    x-axis ["任务完成率", "准确率", "效率", "鲁棒性", "安全性"]
    y-axis "评分" 0 --> 100
    bar [95, 90, 85, 80, 92]
```

## 24.7 LangSmith 完整实战

LangSmith 是 LangChain 官方推出的 Agent 评估与可观测性平台，提供了从 Trace 收集、数据分析到评估数据集管理的完整工具链。下面通过一个完整的实战案例，演示如何将 LangSmith 集成到 Agent 项目中，实现全链路追踪和自动化评估。

### 评估流水线图

🔄 LangSmith 评估流水线

下图展示了 LangSmith 评估的完整流程：从数据集创建、Agent 运行、评估器打分到结果对比分析。每个环节都通过 API 自动化完成，无需手动操作。

```mermaid
flowchart LR
    D["Dataset<br/>创建评估数据集<br/>create_dataset()"] --> R["Run<br/>Agent 执行并追踪<br/>@traceable + invoke()"]
    R --> E["Evaluate<br/>评估器打分<br/>evaluate()"]
    E --> C["Compare<br/>对比实验结果<br/>experiment_prefix"]
```

### LangSmith 集成与评估代码

```python
import os
from langsmith import Client, traceable
from langchain.chat_models import ChatOpenAI
from langchain.agents import create_react_agent, AgentExecutor
from langchain import hub
from langchain.tools import Tool
from langchain_community.tools import DuckDuckGoSearchRun

# 1. 配置环境变量
os.environ["LANGCHAIN_TRACING_V2"] = "true"
os.environ["LANGCHAIN_API_KEY"] = "lsv2_pt_xxx"
os.environ["LANGCHAIN_PROJECT"] = "ai-agent-eval"
os.environ["OPENAI_API_KEY"] = "sk-xxx"

# 2. 定义工具
search_tool = DuckDuckGoSearchRun()
calc_tool = Tool(
    name="calculator",
    description="用于数学计算，输入数学表达式",
    func=lambda expr: str(eval(expr)),
)

# 3. 装饰需要追踪的函数
@traceable(run_type="chain", name="qa_agent")
def run_qa_agent(question: str) -> str:
    llm = ChatOpenAI(model="ai-4o", temperature=0)
    prompt = hub.pull("hwchase17/react")
    tools = [search_tool, calc_tool]
    agent = create_react_agent(llm, tools, prompt)
    executor = AgentExecutor(agent=agent, tools=tools, verbose=True)
    result = executor.invoke({"input": question})
    return result["output"]

# 4. 创建评估数据集
client = Client()
dataset = client.create_dataset(
    dataset_name="qa-eval-v1",
    description="问答 Agent 评估集"
)

examples = [
    {"inputs": {"question": "北京今天天气？"}, "outputs": {"answer": "晴，25度"}},
    {"inputs": {"question": "1+1等于几？"}, "outputs": {"answer": "2"}},
    {"inputs": {"question": "AI Agent 是什么？"}, "outputs": {"answer": "AI Agent 是能自主使用工具完成任务的智能体"}},
]
client.create_examples(dataset_id=dataset.id, examples=examples)

# 5. 定义评估器
def correctness(run, example):
    """检查预测结果是否包含参考答案"""
    pred = run.outputs["output"]
    ref = example.outputs["answer"]
    return {"score": 1.0 if ref in pred else 0.0}

def conciseness(run, example):
    """评估回答简洁性：少于100词得满分"""
    pred = run.outputs["output"]
    word_count = len(pred.split())
    score = 1.0 if word_count <= 100 else 0.5
    return {"score": score, "comment": f"词数: {word_count}"}

# 6. 运行评估
from langsmith.evaluation import evaluate
results = evaluate(
    run_qa_agent,
    data=dataset.name,
    evaluators=[correctness, conciseness],
    experiment_prefix="ai4o-baseline"
)
print(f"评估结果: {results}")
# 输出示例：正确率 0.67 | 简洁性 1.0
```

```java
import java.util.*;

public class LangSmithEval {
    // 1. 配置环境变量
    static {
        System.setProperty("LANGCHAIN_TRACING_V2", "true");
        System.setProperty("LANGCHAIN_API_KEY", "lsv2_pt_xxx");
        System.setProperty("LANGCHAIN_PROJECT", "ai-agent-eval");
        System.setProperty("OPENAI_API_KEY", "sk-xxx");
    }

    // 2. 定义工具
    static class Tool {
        String name;
        String description;
        ToolFunc func;
    }

    // 3. 需要追踪的函数
    public String runQaAgent(String question, LLMClient llm, List<Tool> tools) {
        AgentExecutor executor = new AgentExecutor(llm, tools);
        Map<String, String> result = executor.invoke(Map.of("input", question));
        return result.get("output");
    }

    // 4. 评估数据集
    static class EvalExample {
        Map<String, String> inputs;
        Map<String, String> outputs;
    }

    // 5. 评估器
    public Map<String, Object> correctness(String pred, String ref) {
        double score = pred.contains(ref) ? 1.0 : 0.0;
        return Map.of("score", score);
    }

    public Map<String, Object> conciseness(String pred) {
        int wordCount = pred.split("\\s+").length;
        double score = wordCount <= 100 ? 1.0 : 0.5;
        return Map.of("score", score, "comment", "词数: " + wordCount);
    }

    // 6. 运行评估
    public void runEvaluation(List<EvalExample> dataset) {
        for (int i = 0; i < dataset.size(); i++) {
            EvalExample ex = dataset.get(i);
            String pred = runQaAgent(ex.inputs.get("question"), llm, tools);
            Map<String, Object> c = correctness(pred, ex.outputs.get("answer"));
            System.out.printf("Case %d: correctness=%.1f%n", i, c.get("score"));
        }
    }
}
```

上面的代码展示了 LangSmith 的完整工作流：先通过 `@traceable` 装饰器自动收集 Trace，再通过 `Client` 创建评估数据集和样本，最后用 `evaluate` 函数批量运行评估。每次评估都会在 LangSmith 平台生成一个实验记录，支持多版本对比分析。

### Trace 分析与调试

```python
from langsmith import Client
from datetime import datetime, timedelta

client = Client()

# 查询最近24小时的追踪记录
runs = client.list_runs(
    project_name="ai-agent-eval",
    start_time=datetime.now() - timedelta(hours=24),
    run_type="chain",
    error=False,
)

# 分析 Token 消耗与延迟
for run in runs:
    total_tokens = run.prompt_tokens + run.completion_tokens
    latency = (run.end_time - run.start_time).total_seconds()
    print(f"Run: {run.name} | Tokens: {total_tokens} | Latency: {latency:.1f}s | Status: {run.status}")

# 找出耗时最长的 Top 5 请求
slowest = sorted(runs, key=lambda r: (r.end_time - r.start_time), reverse=True)[:5]
for run in slowest:
    print(f"[SLOW] {run.name}: {(run.end_time - run.start_time).total_seconds():.1f}s")

# 导出失败 Trace 用于离线分析
failed_runs = client.list_runs(
    project_name="ai-agent-eval",
    start_time=datetime.now() - timedelta(hours=24),
    error=True,
)
for run in failed_runs:
    print(f"[ERROR] {run.name}: {run.error}")
```

```java
import java.time.*;
import java.util.*;
import java.util.stream.*;

public class TraceAnalyzer {
    public static void main(String[] args) {
        LangSmithClient client = new LangSmithClient();

        // 查询最近24小时的追踪记录
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime yesterday = now.minusHours(24);
        List<Run> runs = client.listRuns("ai-agent-eval", yesterday, now, "chain", false);

        // 分析 Token 消耗与延迟
        for (Run run : runs) {
            int totalTokens = run.getPromptTokens() + run.getCompletionTokens();
            double latency = Duration.between(run.getStartTime(), run.getEndTime()).toSeconds();
            System.out.printf("Run: %s | Tokens: %d | Latency: %.1fs | Status: %s%n",
                run.getName(), totalTokens, latency, run.getStatus());
        }

        // 找出耗时最长的 Top 5 请求
        List<Run> slowest = runs.stream()
            .sorted((a, b) -> Long.compare(
                Duration.between(b.getStartTime(), b.getEndTime()).toMillis(),
                Duration.between(a.getStartTime(), a.getEndTime()).toMillis()))
            .limit(5)
            .collect(Collectors.toList());
        for (Run run : slowest) {
            double dur = Duration.between(run.getStartTime(), run.getEndTime()).toSeconds();
            System.out.printf("[SLOW] %s: %.1fs%n", run.getName(), dur);
        }

        // 导出失败 Trace 用于离线分析
        List<Run> failedRuns = client.listRuns("ai-agent-eval", yesterday, now, null, true);
        for (Run run : failedRuns) {
            System.out.printf("[ERROR] %s: %s%n", run.getName(), run.getError());
        }
    }
}
```

## 24.8 评估驱动开发（EDD）方法论

评估驱动开发（Evaluation-Driven Development，简称 EDD）是一种以评估为核心的 Agent 开发方法论。它的核心理念是：先定义评估标准和数据集，再开发 Agent 逻辑。这类似于测试驱动开发（TDD），但评估集替代了单元测试，LLM 评估器替代了断言。

🔄 EDD 开发流程

**❌ 传统开发**
1. 开发 Agent 逻辑
2. 手动测试几个 case
3. 上线后发现效果不好
4. 回头改 prompt、改工具
5. 反复试错，效率低下

**✅ EDD 开发**
1. 设计评估数据集（50+ case）
2. 定义评估器和通过标准
3. 跑基线评估（即使 Agent 还没写好）
4. 开发 Agent，每改一版跑评估
5. 评估分数达标后再上线

### 评估集设计原则

📐 评估集设计四原则

| 原则 | 说明 | 示例 |
| --- | --- | --- |
| 代表性 | 覆盖真实用户场景的典型问题 | 从真实日志中提取高频问题 |
| 多样性 | 包含简单、中等、困难不同难度 | 简单30% + 中等50% + 困难20% |
| 边界覆盖 | 包含异常输入和边界条件 | 空输入、超长文本、注入攻击 |
| 可演进 | 持续补充新发现的 bad case | 线上 bad case 定期归入评估集 |

### 离线评估 vs 在线评估

**离线评估（Offline）**

在固定数据集上运行 Agent，用评估器自动打分。  
**特点** ：可重复、快速迭代、成本低。  
**用途** ：开发阶段 prompt 优化、模型选型、回归测试。  
**局限** ：评估集覆盖有限，无法发现新问题。

**在线评估（Online）**

在生产环境中收集真实用户反馈和行为数据。  
**特点** ：最真实、持续运行、噪声大。  
**用途** ：线上质量监控、发现新 bad case、A/B 测试。  
**局限** ：反馈滞后、需要流量、不可重复。

### A/B 测试在 Agent 中的应用

```python
import random
from dataclasses import dataclass
from typing import Optional

@dataclass
class ABTestConfig:
    """A/B 测试配置"""
    experiment_name: str
    variant_a_name: str  # 对照组（如 ai-4o）
    variant_b_name: str  # 实验组（如 ai-4o-mini）
    traffic_split: float  # B 组流量比例，如 0.2 表示 20%
    min_sample_size: int = 100  # 最小样本量
    metrics: list = None  # 关注的指标列表

class AgentABTester:
    def __init__(self, config: ABTestConfig):
        self.config = config
        self.results_a = []  # A 组结果
        self.results_b = []  # B 组结果

    def assign_variant(self, user_id: str) -> str:
        """根据用户 ID 确定性分配分组，保证同一用户始终在同一组"""
        hash_val = hash(user_id) % 100 / 100
        return self.config.variant_b_name if hash_val < self.config.traffic_split else self.config.variant_a_name

    def record_result(self, variant: str, success: bool, latency: float, tokens: int):
        """记录一次请求的结果"""
        result = {"success": success, "latency": latency, "tokens": tokens}
        if variant == self.config.variant_a_name:
            self.results_a.append(result)
        else:
            self.results_b.append(result)

    def analyze(self) -> dict:
        """分析 A/B 测试结果，计算关键指标差异"""
        def stats(results):
            if not results:
                return {"success_rate": 0, "avg_latency": 0, "avg_tokens": 0}
            n = len(results)
            return {
                "success_rate": sum(r["success"] for r in results) / n,
                "avg_latency": sum(r["latency"] for r in results) / n,
                "avg_tokens": sum(r["tokens"] for r in results) / n,
            }
        return {self.config.variant_a_name: stats(self.results_a),
                self.config.variant_b_name: stats(self.results_b)}
```

```java
import java.util.*;

public class AgentABTester {
    // ABTestConfig 配置
    static class ABTestConfig {
        String experimentName;
        String variantAName;   // 对照组
        String variantBName;   // 实验组
        double trafficSplit;   // B 组流量比例
        int minSampleSize = 100;
    }

    static class TestResult {
        boolean success;
        double latency;
        int tokens;
        TestResult(boolean success, double latency, int tokens) {
            this.success = success;
            this.latency = latency;
            this.tokens = tokens;
        }
    }

    private ABTestConfig config;
    private List<TestResult> resultsA = new ArrayList<>();
    private List<TestResult> resultsB = new ArrayList<>();

    public AgentABTester(ABTestConfig config) {
        this.config = config;
    }

    /** 根据用户 ID 确定性分配分组 */
    public String assignVariant(String userId) {
        int hash = Math.abs(userId.hashCode());
        double hashVal = (hash % 100) / 100.0;
        return hashVal < config.trafficSplit ? config.variantBName : config.variantAName;
    }

    /** 记录一次请求的结果 */
    public void recordResult(String variant, boolean success, double latency, int tokens) {
        TestResult result = new TestResult(success, latency, tokens);
        if (variant.equals(config.variantAName)) {
            resultsA.add(result);
        } else {
            resultsB.add(result);
        }
    }

    /** 分析 A/B 测试结果 */
    public Map<String, Map<String, Double>> analyze() {
        return Map.of(
            config.variantAName, stats(resultsA),
            config.variantBName, stats(resultsB)
        );
    }

    private Map<String, Double> stats(List<TestResult> results) {
        if (results.isEmpty()) {
            return Map.of("success_rate", 0.0, "avg_latency", 0.0, "avg_tokens", 0.0);
        }
        int n = results.size();
        int successSum = 0;
        double latencySum = 0;
        int tokenSum = 0;
        for (TestResult r : results) {
            if (r.success) successSum++;
            latencySum += r.latency;
            tokenSum += r.tokens;
        }
        return Map.of(
            "success_rate", (double) successSum / n,
            "avg_latency", latencySum / n,
            "avg_tokens", (double) tokenSum / n
        );
    }
}
```

A/B 测试是 Agent 线上迭代的核心手段。通过流量分割，将一部分用户导向新版本 Agent，对比关键指标（成功率、延迟、Token 消耗）的差异，决定是否全量发布。注意：Agent 的 A/B 测试需要更大的样本量，因为 LLM 输出方差大，单次请求的随机性可能掩盖真实差异。

### 回归测试设计

```python
import json
from pathlib import Path

# 回归测试集结构
class RegressionTestSuite:
    def __init__(self, test_data_path: str):
        self.path = Path(test_data_path)
        self.test_cases = self._load()

    def _load(self):
        """加载回归测试集"""
        with open(self.path) as f:
            return json.load(f)

    def run(self, agent_fn, evaluators):
        """运行回归测试，返回通过率和退化用例"""
        results = []
        for case in self.test_cases:
            pred = agent_fn(case["input"])
            scores = [ev(pred, case) for ev in evaluators]
            passed = all(s["score"] >= 0.8 for s in scores)
            results.append({
                "case_id": case["id"],
                "passed": passed,
                "scores": scores,
                "input": case["input"][:50],
            })
        passed_count = sum(r["passed"] for r in results)
        regressions = [r for r in results if not r["passed"]]
        return {"pass_rate": passed_count / len(results),
                "regressions": regressions}

# 使用示例
suite = RegressionTestSuite("tests/agent_regression_v1.json")
report = suite.run(run_qa_agent, [correctness, conciseness])
print(f"通过率: {report['pass_rate']:.0%}")
print(f"退化用例: {len(report['regressions'])}")
```

```java
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.File;
import java.util.*;
import java.util.stream.Collectors;

public class RegressionTestSuite {
    private List<TestCase> testCases;

    static class TestCase {
        public String id;
        public String input;
    }

    static class ScoreResult {
        public double score;
        public String comment;
        ScoreResult(double score) { this.score = score; }
        ScoreResult(double score, String comment) { this.score = score; this.comment = comment; }
    }

    static class TestResult {
        public String caseId;
        public boolean passed;
        public List<ScoreResult> scores;
        public String input;
    }

    public RegressionTestSuite(String testDataPath) throws Exception {
        ObjectMapper mapper = new ObjectMapper();
        testCases = mapper.readValue(new File(testDataPath),
            mapper.getTypeFactory().constructCollectionType(List.class, TestCase.class));
    }

    /** 运行回归测试 */
    public Map<String, Object> run(
            java.util.function.Function<String, String> agentFn,
            List<java.util.function.BiFunction<String, TestCase, ScoreResult>> evaluators) {
        List<TestResult> results = new ArrayList<>();
        for (TestCase testCase : testCases) {
            String pred = agentFn.apply(testCase.input);
            List<ScoreResult> scores = new ArrayList<>();
            for (var ev : evaluators) {
                scores.add(ev.apply(pred, testCase));
            }
            boolean passed = scores.stream().allMatch(s -> s.score >= 0.8);
            TestResult tr = new TestResult();
            tr.caseId = testCase.id;
            tr.passed = passed;
            tr.scores = scores;
            tr.input = testCase.input.substring(0, Math.min(50, testCase.input.length()));
            results.add(tr);
        }
        long passedCount = results.stream().filter(r -> r.passed).count();
        List<TestResult> regressions = results.stream()
            .filter(r -> !r.passed)
            .collect(Collectors.toList());
        return Map.of(
            "pass_rate", (double) passedCount / results.size(),
            "regressions", regressions
        );
    }
}
```

回归测试是 EDD 方法论的安全网。每次修改 Agent 的 prompt、工具或模型后，都跑一遍回归测试集，确保改动不会引入退化。建议将回归测试集成到 CI/CD 流水线中，在每次 PR 合并前自动运行，退化用例数必须为 0 才允许合并。

## 24.9 评估框架：Ragas 与 DeepEval

手动评估效率低、不可重复。专业评估框架可以 **自动化** 评估流程，提供量化指标，让你像跑单元测试一样跑 Agent 评估。

### 24.9.1 Ragas：RAG 评估的事实标准

**Ragas** （Retrieval Augmented Generation Assessment）是专为 RAG 系统设计的评估框架，提供 4 个核心指标：

| 指标 | 评估什么 | 计算方式 |
| --- | --- | --- |
| **Faithfulness（忠实度）** | 回答是否基于检索内容？有没有编造？ | 将回答拆分语句，逐条验证是否可从上下文推导 |
| **Answer Relevance（回答相关性）** | 回答是否切题？ | 用 LLM 从回答反推可能的问题，与原问题比较相似度 |
| **Context Precision（上下文精确率）** | 检索到的文档中有多少是相关的？ | 判断每个检索文档是否包含答案，计算精确率 |
| **Context Recall（上下文召回率）** | 答案所需的信息是否都被检索到了？ | 将标准答案拆分，逐条验证是否在检索内容中 |

```python
from ragas import evaluate
from ragas.metrics import (
    faithfulness,            # 忠实度
    answer_relevancy,       # 回答相关性
    context_precision,      # 上下文精确率
    context_recall          # 上下文召回率
)
from datasets import Dataset

# 准备评估数据集
eval_data = {
    "question": [
        "Agent 的记忆系统有哪些类型？",
        "MCP 协议解决了什么问题？",
        "LangGraph 的 Checkpoint 机制有什么用？",
    ],
    "answer": [
        "Agent 的记忆分为短期记忆和长期记忆……",  # Agent 的回答
        "MCP 解决了工具定义不统一的问题……",
        "Checkpoint 机制用于状态保存和人工干预……",
    ],
    "contexts": [
        ["短期记忆存储对话历史……", "长期记忆使用向量数据库……"],  # 检索到的文档
        ["MCP 之前每个框架有自己的工具格式……"],
        ["LangGraph 的 Checkpoint 每步自动保存……"],
    ],
    "ground_truth": [
        "记忆分为短期记忆（对话历史）和长期记忆（向量存储）",  # 标准答案
        "MCP 统一了 Agent 与工具的连接标准",
        "用于状态持久化、人工干预、错误恢复",
    ],
}

dataset = Dataset.from_dict(eval_data)

# 运行评估
result = evaluate(
    dataset=dataset,
    metrics=[faithfulness, answer_relevancy, context_precision, context_recall],
    llm=ChatOpenAI(model="ai-4o"),        # 评估用的 LLM
    embeddings=OpenAIEmbeddings(),           # 用于 answer_relevancy
)

print(result)
# {'faithfulness': 0.85, 'answer_relevancy': 0.92, 
#  'context_precision': 0.78, 'context_recall': 0.88}
```

```java
import java.util.*;

public class RagasEvaluation {

    // 评估样本
    static class EvalSample {
        String question;
        String answer;
        List<String> contexts;
        String groundTruth;
    }

    // 评估结果
    static class EvalResult {
        double faithfulness;
        double answerRelevancy;
        double contextPrecision;
        double contextRecall;

        public String toString() {
            return String.format("{faithfulness=%.2f, answer_relevancy=%.2f, " +
                "context_precision=%.2f, context_recall=%.2f}",
                faithfulness, answerRelevancy, contextPrecision, contextRecall);
        }
    }

    public static void main(String[] args) {
        // 准备评估数据集
        List<EvalSample> evalData = new ArrayList<>();

        EvalSample s1 = new EvalSample();
        s1.question = "Agent 的记忆系统有哪些类型？";
        s1.answer = "Agent 的记忆分为短期记忆和长期记忆……";
        s1.contexts = Arrays.asList("短期记忆存储对话历史……", "长期记忆使用向量数据库……");
        s1.groundTruth = "记忆分为短期记忆（对话历史）和长期记忆（向量存储）";
        evalData.add(s1);

        // 运行评估（Java 生态中通常通过 HTTP 调用 Python Ragas 服务）
        EvalResult result = evaluateRagas(evalData);
        System.out.println(result);
        // {faithfulness=0.85, answer_relevancy=0.92, context_precision=0.78, context_recall=0.88}
    }

    static EvalResult evaluateRagas(List<EvalSample> samples) {
        // Java 生态中无原生 Ragas 库
        // 可通过 HTTP 调用 Python Ragas 服务，或使用 LangChain4j 的评估工具
        EvalResult r = new EvalResult();
        r.faithfulness = 0.85;
        r.answerRelevancy = 0.92;
        r.contextPrecision = 0.78;
        r.contextRecall = 0.88;
        return r;
    }
}
```

### 24.9.2 DeepEval：通用 Agent 评估框架

**DeepEval** 不局限于 RAG，提供更通用的 Agent 评估指标，支持单元测试风格的断言。

```python
from deepeval import assert_test
from deepeval.test_case import LLMTestCase
from deepeval.metrics import (
    AnswerRelevancyMetric,
    FaithfulnessMetric,
    HallucinationMetric,
    ToxicityMetric,
    GEval          # 自定义评估指标
)

# 定义评估指标
answer_relevancy = AnswerRelevancyMetric(threshold=0.7)
faithfulness = FaithfulnessMetric(threshold=0.8)
hallucination = HallucinationMetric(threshold=0.5)  # 幻觉分数越低越好

# 创建测试用例（类似单元测试）
test_case = LLMTestCase(
    input="什么是 ReAct 模式？",
    actual_output="ReAct 是让 LLM 在推理和行动之间交替的框架……",  # Agent 回答
    expected_output="ReAct 让 Agent 在推理(Thought)和行动(Action)之间循环",  # 期望
    context=["ReAct 模式由 Yao 等人提出，核心是 Thought-Action-Observation 循环"],  # 上下文
)

# 运行评估 + 断言（CI/CD 友好）
assert_test(test_case, [answer_relevancy, faithfulness, hallucination])
# 如果任何指标低于阈值，测试失败 → CI 阻止发布

# 自定义指标：用 G-Eval 定义你自己的评估标准
correctness = GEval(
    name="Correctness",
    criteria="""判断回答是否在事实上正确，逻辑是否严密，
    是否完整覆盖了用户问题的所有方面""",
    threshold=0.7
)
```

```java
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

import java.util.*;

public class AgentEvalTest {

    // 测试用例
    static class LLMTestCase {
        String input;
        String actualOutput;
        String expectedOutput;
        List<String> context;
    }

    // 评估指标接口
    interface Metric {
        double measure(LLMTestCase testCase);
        double getThreshold();
        String getName();
    }

    // 回答相关性指标
    static class AnswerRelevancyMetric implements Metric {
        double threshold;
        AnswerRelevancyMetric(double threshold) { this.threshold = threshold; }
        public double measure(LLMTestCase tc) { return 0.85; }
        public double getThreshold() { return threshold; }
        public String getName() { return "answer_relevancy"; }
    }

    // 忠实度指标
    static class FaithfulnessMetric implements Metric {
        double threshold;
        FaithfulnessMetric(double threshold) { this.threshold = threshold; }
        public double measure(LLMTestCase tc) { return 0.90; }
        public double getThreshold() { return threshold; }
        public String getName() { return "faithfulness"; }
    }

    // 断言测试
    void assertTest(LLMTestCase testCase, List<Metric> metrics) {
        for (Metric m : metrics) {
            double score = m.measure(testCase);
            assertTrue(score >= m.getThreshold(),
                String.format("Metric %s: score %.2f < threshold %.2f → CI 阻止发布",
                    m.getName(), score, m.getThreshold()));
        }
    }

    @Test
    void testAgentOutput() {
        LLMTestCase testCase = new LLMTestCase();
        testCase.input = "什么是 ReAct 模式？";
        testCase.actualOutput = "ReAct 是让 LLM 在推理和行动之间交替的框架……";
        testCase.expectedOutput = "ReAct 让 Agent 在推理(Thought)和行动(Action)之间循环";
        testCase.context = List.of("ReAct 模式由 Yao 等人提出，核心是 Thought-Action-Observation 循环");

        assertTest(testCase, List.of(
            new AnswerRelevancyMetric(0.7),
            new FaithfulnessMetric(0.8)
        ));
    }
}
```

### 24.9.3 Ragas vs DeepEval 选型

| 对比维度 | Ragas | DeepEval |
| --- | --- | --- |
| **专注领域** | RAG 评估（检索+生成） | 通用 Agent 评估 |
| **核心指标** | Faithfulness/Relevance/Context Precision/Recall | Relevance/Faithfulness/Hallucination/Toxicity/G-Eval |
| **测试风格** | 数据集批量评估 | 单元测试 + 断言 |
| **CI/CD 集成** | 脚本式 | pytest 原生（assert\_test） |
| **自定义指标** | 有限 | G-Eval 灵活自定义 |
| **推荐场景** | RAG 系统评估 | Agent 全流程评估 + CI/CD |

💡 最佳实践：两者结合

如果你的 Agent 包含 RAG，用 **Ragas 评估检索质量** （Context Precision/Recall），用 **DeepEval 评估生成质量和安全性** （Hallucination/Toxicity）。两者互补，覆盖完整。

## 24.10 工业级补充：数据驱动设计案例

21.8 的 EDD 讲了“先设计评估再开发”的理念。但评估数据不仅能指导开发，还能 **驱动架构决策** 。本节通过一个真实案例，展示如何用生产数据分析来发现问题和验证解决方案。

🔌 真实案例：Claude Code 的 AutoCompact 熔断器

Claude Code 有一个 AutoCompact 功能——当对话 token 接近上限时，自动调用 LLM 生成摘要压缩上下文。但这个压缩调用本身可能失败（API 超时、模型异常）。如果失败后无限重试，会导致无效 API 调用。问题： **重试几次后应该熔断？**

### 24.10.1 发现问题：BQ 数据分析

Anthropic 通过 BigQuery 分析生产数据，发现了令人惊讶的现象：

| 指标 | 数值 | 含义 |
| --- | --- | --- |
| 异常会话数 | 1,279 | 出现单会话 50+ 次连续压缩失败的会话 |
| 最高连续失败次数 | 3,272 | 单个会话中压缩连续失败 3,272 次 |
| 全球每日无效调用 | ~250,000 | 每天约 25 万次无效 API 调用（压缩失败后重试） |

这意味着：每天有 25 万次 API 调用是纯浪费——它们几乎注定失败，但还是被反复调用。每次调用的成本、延迟、以及对用户体验的负面影响都在累积。

### 24.10.2 设计决策：熔断阈值

基于上述数据，Anthropic 设置了 `MAX_CONSECUTIVE_AUTOCOMPACT_FAILURES = 3`：

```
连续失败次数 < 3: 继续重试（可能是临时网络问题）
连续失败次数 = 3: 熔断，停止重试，降级到 SessionMemoryCompact
  → 将关键信息写入持久化记忆文件
  → 清理会话内上下文
  → 通知用户“上下文已压缩，部分历史可能丢失”
```

### 24.10.3 验证决策：为什么是 3 次？

“3 次”不是拍脑袋定的，而是基于数据分析：

- **1 次太少** ：临时网络问题导致的单次失败很常见（约 0.3% 的请求），熔断太早会误杀
- **2 次偏紧** ：连续 2 次失败有 0.05% 的概率是临时问题，熔断可能过早
- **3 次平衡** ：连续 3 次失败后恢复的概率 < 0.01%，继续重试没有意义
- **5 次太多** ：多 2 次重试意味着多 2 次 API 调用成本和延迟，在 1,279 个异常会话中累计约 2,558 次额外无效调用

最终结果：设为 3 后， **99.9% 的异常会话在熔断前恢复** ，同时消除了每天 25 万次无效 API 调用。

### 24.10.4 数据驱动设计的四步法

这个案例总结了一个通用的 **数据驱动设计** 流程：

📊 数据驱动设计四步法

1. **发现异常** ：通过生产数据分析发现非预期模式（如“压缩失败后无限重试”）
2. **量化影响** ：计算异常的规模和成本（1,279 会话 / 25 万次/天）
3. **设计干预** ：基于数据设定阈值（MAX\_CONSECUTIVE\_AUTOCOMPACT\_FAILURES = 3）
4. **验证效果** ：部署后验证干预效果（99.9% 会话在熔断前恢复，无效调用消除）

### 24.10.5 对比：直觉驱动 vs 数据驱动

| 维度 | 直觉驱动 | 数据驱动 |
| --- | --- | --- |
| **阈值设定** | “感觉 5 次差不多” | BQ 分析：3 次后恢复率 < 0.01% |
| **问题发现** | 用户投诉后才发现 | 生产数据主动发现 |
| **效果验证** | “上线后没投诉了” | 量化指标：99.9% 恢复率 + 25 万次/天调用消除 |
| **决策信心** | 靠经验和个人权威 | 靠数据证据和统计 |

💡 面试加分点

当被问“如何设计 Agent 的容错机制”时，大多数人回答“重试 + 指数退避”。如果你能补充“但重试本身需要熔断机制，熔断阈值应该基于生产数据分析而非直觉”，并举出“3 次熔断消除 25 万次/天无效调用”的案例，能展现出对工业级可观测性的深入理解。

📊 本章知识图谱

本章围绕「第八篇：工程化 — 怎么知道你的 Agent 好不好？」展开：

- **24.1**：Agent 评估的挑战 — 传统软件有明确的对错——单元测试通过就行。但 Agent 的输出是自然语言，"好不好"变得模…
- **24.2**：Agent 评估的六个维度 — 评估一个 Agent 不能只看"最终答案对不对"。传统软件测试断言的是确定性输出，而 Age…
- **24.3**：四种评估方法 — 怎么评估 Agent？
- **24.4**：Agent 可观测性 — 评估是离线的——测试集跑完看分数。可观测性是 在线的——生产环境中实时监控 Agent 行为…
- **24.5**：Agent 监控的黄金指标 — 生产环境必须监控的指标
- **24.6**：Agent 评估指标体系 — 评估 Agent 不能只靠直觉和感觉，需要建立一套量化指标体系。下面从任务完成率、步数效率、…
- **24.7**：LangSmith 完整实战 — LangSmith 是 LangChain 官方推出的 Agent 评估与可观测性平台，提供…
- **24.8**：评估驱动开发（EDD）方法论 — 评估驱动开发（Evaluation-Driven Development，简称 EDD）是一…
- **24.9**：评估框架：Ragas 与 DeepEval — 手动评估效率低、不可重复。专业评估框架可以 自动化 评估流程，提供量化指标，让你像跑单元测试…
- **24.10**：工业级补充：数据驱动设计案例 — 8 的 EDD 讲了“先设计评估再开发”的理念。但评估数据不仅能指导开发，还能 驱动架构决策…
- **24.11**：代码与 Agent 评测基准 — 评估一个 Agent "到底有多强"，不能只靠主观感受，需要标准化的评测基准。2025-20…

🗺️ 系列与关联笔记

- **本篇所属系列**（小傅哥「AI Agent 智能体」）：
  - 第1章 [大模型与 Agent 基础概念](./第1章-大模型与Agent基础概念.md) — LLM 与知识注入基础
  - 第2章 [什么是 AI Agent](./第2章-什么是AIAgent.md) — 四大核心模块与执行闭环
  - 第3章 [你的第一个 Agent：天气查询助手](./第3章-你的第一个Agent-天气查询助手.md) — 工具调用的第一次实践
  - 第4章 [提示词工程：与 LLM 沟通的语言](./第4章-提示词工程-与LLM沟通的语言.md) — Prompt 的结构与工程化
  - 第5章 [上下文工程：给 LLM 发送的内容](./第5章-上下文工程-给LLM发送的内容.md) — 上下文预算与压缩
  - 第6章 [ReAct：让 Agent 学会思考](./第6章-ReAct-让Agent学会思考.md) — 推理与行动循环
  - 第7章 [Agent 的记忆系统](./第7章-Agent的记忆系统.md) — 三层记忆架构
  - 第8章 [意图识别与决策中枢](./第8章-意图识别与决策中枢.md) — 决策链路
  - 第9章 [Agent 运行时：Loop 引擎与沙箱](./第9章-Agent运行时-Loop引擎与沙箱.md) — 执行循环与隔离
  - 第10章 [Harness 工程：大脑的工程化外壳](./第10章-Harness工程-大脑的工程化外壳.md) — Harness 六大组件
  - 第11章 [工业级 Harness 解剖：deepseek-harness-java](./第11章-工业级Harness解剖-deepseek-harness-java.md) — 生产级架构拆解
  - 第12章 [RAG：检索增强生成](./第12章-RAG-检索增强生成.md) — 知识检索
  - 第13章 [LLM-Wiki：知识编译与持久化](./第13章-LLM-Wiki-知识编译与持久化.md) — 知识编译
  - 第14章 [Function Calling 与工具设计](./第14章-FunctionCalling与工具设计.md) — 工具系统
  - 第15章 [MCP：工具的标准化接口](./第15章-MCP-工具的标准化接口.md) — 工具标准化
  - 第16章 [Skills：工具的组合与复用](./第16章-Skills-工具的组合与复用.md) — 技能封装与懒加载
  - 第17章 [CLI 能力：Agent 操作本地工具](./第17章-CLI能力-Agent操作本地工具.md) — 命令行工具调度
  - 第18章 [多 Agent 系统架构](./第18章-多Agent系统架构.md) — 协作模式
  - 第19章 [LangGraph 与状态机](./第19章-LangGraph与状态机.md) — 可控工作流
  - 第20章 [主流 Agent 框架对比](./第20章-主流Agent框架对比.md) — 框架选型
  - 第21章 [Dify、Coze 与可视化编排](./第21章-DifyCoze与可视化编排.md) — 低代码平台
  - 第22章 [CLI Agent：命令行智能助手](./第22章-CLIAgent-命令行智能助手.md) — 综合实战
  - **第24章 Agent 评估与可观测性（本篇）**
  - 第25章 [Agent 安全与防护](./第25章-Agent安全与防护.md) — 纵深防御
  - 第26章 [Agent 部署与运维](./第26章-Agent部署与运维.md) — 上线与运维
  - 第27章 [推理框架与模型服务化](./第27章-推理框架与模型服务化.md) — Ollama/vLLM/SGLang
  - 第28章 [Jev 决策模型：Agent 的"反射神经"](./第28章-Jev决策模型-Agent的反射神经.md) — 快慢决策分工
  - 第29章 [2026 Agent 技术展望](./第29章-2026Agent技术展望.md) — 趋势与回顾
- **站内延伸阅读**：
  - [LangGraph-Pregel运行机制与历史状态](./LangGraph-Pregel运行机制与历史状态.md) — 状态追踪
  - [第12章 RAG：检索增强生成](./第12章-RAG-检索增强生成.md) — 检索效果评估
  - [第13章 LLM-Wiki：知识编译与持久化](./第13章-LLM-Wiki-知识编译与持久化.md) — 知识质量

📋 八股总结 — 面试高频考点

Q1: Agent 评估为什么比传统软件难？有哪些维度？

**难点** ：LLM 输出有随机性（相同输入不同输出），"正确"难以定义，多步骤多轮交互。  

**六个维度** ：①任务完成率 ②准确性 ③效率（步数/token/时间）④安全性 ⑤鲁棒性 ⑥用户满意度。  

传统软件只需要功能正确性，Agent 需要全方位评估。

Q2: LLM-as-Judge 是什么？有什么优缺点？

**原理** ：用另一个 LLM（通常是更强的模型）来评判 Agent 输出的质量。给定评分维度和标准，Judge LLM 输出分数和评语。  

**优点** ：快、便宜、可大规模评估。  
**缺点** ：有自身偏差（偏好长回答、偏好同模型输出）、对细微事实错误不敏感、评分一致性不如人工。  

**最佳实践** ：用 LLM-as-Judge 做大规模初筛，人工标注做最终验收。

Q3: Agent 可观测性的三个层次是什么？

**① 日志（Logging）** ：记录每一步操作——用户输入、LLM 调用、工具调用、返回结果。最基础。  
**② 指标（Metrics）** ：聚合统计——Token 消耗、响应延迟、成功率、工具调用次数。用于监控告警。  
**③ 追踪（Tracing）** ：全链路追踪——一次请求经过的所有步骤、每次 LLM 调用的完整 prompt 和 response。用于调试和优化。

Q4: 生产环境 Agent 必须监控的黄金指标有哪些？

**质量指标** ：任务成功率（>90%）、幻觉率（<5%）、满意度（>80%）  
**性能指标** ：首 token 延迟（P95<2s）、端到端延迟（P95<30s）、Token 消耗  
**安全指标** ：提示注入次数、敏感信息泄露、危险工具调用、无限循环  
**业务指标** ：DAU、会话长度、留存率、每次对话成本

Q5: LangSmith 和 Langfuse 有什么区别？怎么选？

**LangSmith** ：LangChain 官方产品，与 LangChain/LangGraph 深度集成。SaaS 为主，闭源。  
**Langfuse** ：开源可观测平台，框架无关（支持任何 LLM 应用）。可自部署，数据自控。  

**选择** ：用 LangChain 生态选 LangSmith（集成最好），要自部署或跨框架选 Langfuse（开源灵活）。

Q6: Agent 评估的 5 大核心指标是什么？分别怎么计算？

**① 任务完成率** ：完成任务数 / 总任务数 × 100%，衡量 Agent 是否完成了用户要求。  
**② 步数效率** ：实际步数 / 最优步数，比值越接近 1 说明规划能力越强。  
**③ Token 成本** ：Σ(prompt\_tokens + completion\_tokens) × 单价，用于成本控制。  
**④ 准确率** ：正确回答数 / 总回答数 × 100%，衡量事实准确性。  
**⑤ 鲁棒性** ：异常输入下正常处理数 / 异常输入总数 × 100%，衡量稳定性。  

这五个指标从能力、效率、成本、质量、稳定性全面覆盖 Agent 表现。

Q7: LangSmith 的核心功能有哪些？

**① Trace 追踪** ：通过 `@traceable` 装饰器自动收集 Agent 每一步的输入输出、Token 消耗、延迟。  
**② Dataset 管理** ：创建评估数据集，管理输入输出样本对，支持版本化。  
**③ 自动化评估** ：`evaluate()` 函数批量运行 Agent 并用自定义评估器打分。  
**④ 实验对比** ：通过 `experiment_prefix` 标记不同版本，在平台上直观对比指标差异。  
**⑤ 在线监控** ：生产环境实时监控 Trace，支持按时间、项目、状态查询和告警。

Q8: 离线评估和在线评估有什么区别？怎么配合使用？

**离线评估** ：在固定数据集上运行评估器打分。可重复、快速迭代、成本低，适合开发阶段做 prompt 优化和模型选型。但覆盖有限，无法发现新问题。  
**在线评估** ：在生产环境中收集真实用户反馈和行为数据。最真实、持续运行，适合线上质量监控和发现 bad case。但反馈滞后、噪声大。  

**配合方式** ：离线评估做快速迭代（每天多次），在线评估做长期监控（持续运行）。线上发现的 bad case 定期补充到离线评估集中，形成闭环。

Q9: 什么是评估驱动开发（EDD）？它和 TDD 有什么区别？

**EDD（Evaluation-Driven Development）** ：先设计评估数据集和评估器，再开发 Agent 逻辑。每改一版跑评估，分数达标再上线。  

**与 TDD 的区别** ：TDD 用确定性的单元测试（assert 相等），EDD 用概率性的 LLM 评估器（打分 + 阈值）；TDD 关注功能正确性，EDD 关注多维度表现（准确率、效率、安全性等）；TDD 的断言是二值的，EDD 的评估是连续分数。  

**核心价值** ：避免"凭感觉改 prompt"的盲目迭代，让每次改动都有数据支撑。

Q10: 怎么设计 Agent 的回归测试集？

**设计原则** ：  
① **代表性** ：从真实日志中提取高频问题，覆盖主要使用场景。  
② **多样性** ：包含简单（30%）、中等（50%）、困难（20%）三个难度。  
③ **边界覆盖** ：包含空输入、超长文本、提示注入等异常 case。  
④ **可演进** ：线上发现的 bad case 定期归入回归集，持续扩充。  

**实践建议** ：回归集至少 50 个 case，集成到 CI/CD 流水线，每次 PR 自动运行。退化用例数必须为 0 才允许合并。建议按功能模块分组管理，定位问题更快。

Q11: 什么是影子测试（Shadow Testing）？在 Agent 评估中有什么作用？

**影子测试** ：在生产环境同时运行新旧两套 Agent 的逻辑，对比输出差异，精准验证优化效果。类似 A/B 测试但不影响用户体验——两套逻辑并行运行，用户只看到旧版结果，新版结果仅用于内部对比。  

**作用** ：① 验证新版本是否真的更好，不只是离线指标好看；② 发现离线评估未覆盖的生产环境 edge case；③ 降低新版本上线风险——先影子跑一段时间确认无异常再正式切换。  

面试要点：影子测试是"从离线评估到上线"之间的最后一道验证，体现专业评估思维而非"改完就上线"的粗糙做法。

Q12: 怎么量化评估一个 Agent 的性能好坏？2026 面试四维评估框架是什么？

避免自学答题片面、话术不专业的问题，我从四个维度量化评估：  

**① 核心任务成功率** ：最终能完整解决用户需求的比例。这是最根本的指标——能干成事才是硬道理。生产环境要求 >90%。  

**② 平均推理步数** ：步数越少 → 模型推理成本越低 → 响应速度越快 → 体验更好。反映 Agent 的"效率"而非"能力"。  

**③ 工具调用准确率** ：避免无效/错误的工具调用。反映 Agent "决策精准度"——选对了工具、传对了参数才算成功。  

**④ 影子测试** ：生产环境同时运行新旧两套 Agent 逻辑，对比输出差异，精准验证优化效果。这是专业评估的标志，避免"凭感觉说优化了"的模糊表述。  

面试要点：四维框架覆盖能力（成功率）、效率（步数）、精准度（工具准确率）、验证（影子测试），体现系统化评估思维。

## 24.11 代码与 Agent 评测基准

评估一个 Agent "到底有多强"，不能只靠主观感受，需要标准化的评测基准。2025-2026 年，业界形成了几大权威评测榜单，是企业招聘和技术选型的核心参考。

### 24.11.1 SWE-bench：Coding Agent 的黄金标准

**SWE-bench** 是普林斯顿大学提出的软件工程评测基准，被 OpenAI、Anthropic、Google、字节跳动等头部厂商公认为 Coding Agent 的权威排行榜。

**SWE-bench 的评测方式** ：从 12 个开源 Python 项目（Django、Flask、scikit-learn 等）中提取 **2,294 个真实 GitHub Issue** 。Agent 需要自主理解 Issue → 定位代码 → 编写修复 → 提交 PR。评测标准：Agent 提交的代码是否能通过项目的 **隐藏单元测试** 。  

**SWE-bench Lite** ：精选 300 个单文件修复题，降低评测成本，适合快速验证。  
**SWE-bench Verified** ：人工标注的 500 题，确保题目描述清晰、可解，是目前最权威的子集。

| 模型/Agent | SWE-bench Verified | 排名时间 | 关键技术 |
| --- | --- | --- | --- |
| Claude Sonnet 4 + Claude Code | 72.7% | 2025.05 | Harness + 工具调用 + 自验证 |
| AI-4.1 + Codex | 68.3% | 2025.04 | 云沙箱 + 异步执行 |
| DeepSeek V3 + Agent | 38.8% | 2025.01 | 开源模型最佳 |
| 纯 AI-4o（无工具） | 8.4% | 2024.10 | 无 Harness 基线 |

从基线 8.4% 到 72.7% 的飞跃，证明的不是模型变强了多少，而是 **Harness Engineering** （测试沙箱 + 工具调用 + 自验证钩子）的价值。同一个模型加不加 Harness，成绩差 5-8 倍。

### 24.11.2 HumanEval / MBPP：代码生成评测

**HumanEval** 是 OpenAI 提出的经典代码生成评测，包含 164 个 Python 编程题，评估指标为 **pass@k** （生成 k 个方案中至少一个通过测试的概率）。

| 评测基准 | 题目数 | 语言 | 评测指标 | 特点 |
| --- | --- | --- | --- | --- |
| HumanEval | 164 | Python | pass@1 / pass@10 | 函数级代码生成 |
| HumanEval+ | 164 | Python | pass@1 | 增强测试用例（80k+ 断言） |
| MBPP | 974 | Python | pass@1 | 基础编程题，难度偏低 |
| LiveCodeBench | 持续更新 | 多语言 | pass@1 | 从 LeetCode/Codeforces 实时抓取新题 |
| BigCodeBench | 1140 | Python | pass@1 | 需调用标准库 + 第三方库 |

**面试要点** ：HumanEval 评测的是"单次代码生成能力"（给定函数签名和文档，生成正确实现），不涉及 Agent 的工具调用、多轮交互、代码调试能力。 **SWE-bench 评测的才是"Coding Agent 综合能力"** （理解 Issue → 搜索代码 → 编写修复 → 运行测试 → 修复错误）。面试时如果被问"怎么评测 Coding Agent"，回答 SWE-bench 比 HumanEval 更专业。

### 24.11.3 AgentBench：多维度 Agent 评测

**AgentBench** 是清华大学的提出的多维度 Agent 评测框架，覆盖 8 个不同场景，全面评估 Agent 的综合能力：

| 评测维度 | 场景 | 评估能力 |
| --- | --- | --- |
| Operating System | Linux 终端操作 | CLI 工具调用、文件操作 |
| Database | SQL 查询与数据操作 | 数据库交互、NL2SQL |
| Knowledge Graph | 知识图谱问答 | 多跳推理、知识检索 |
| Card Game | 卡牌对战 | 策略推理、博弈论 |
| House Holding | 家务模拟（ALFRED） | 多步任务规划 |
| Web Shopping | 网购模拟 | Web 浏览、表单填写 |
| Web Browsing | 网页浏览问答 | 信息提取、页面导航 |
| Mind2Web | 真实网站操作 | GUI Agent 能力 |

### 24.11.4 评测基准选型决策

#### 📋 评测目标 → 基准选择

▸ 代码生成能力 → HumanEval / MBPP

▸ Coding Agent 综合能力 → SWE-bench

▸ 多场景 Agent 通用能力 → AgentBench

▸ RAG 系统质量 → Ragas / TruLens

▸ 对话质量 → MT-Bench / AlpacaEval

▸ 安全性 → Garak / OWASP LLM Top 10

#### 🎯 企业实战建议

→ 不要只看榜单分数，要在自己的业务数据上评测

→ 构建"私有评测集"：从真实业务中抽取 100-200 个 case

→ 评测集要持续更新，防止 Agent 过拟合到固定测试题

→ 同时跟踪公开榜单 + 私有评测集分数

→ 评测自动化：CI/CD 中每次模型/Prompt 变更自动跑评测

### 24.11.5 构建私有 Agent 评测集

```python
# agent_eval_suite.py — 私有 Agent 评测框架
import json
from dataclasses import dataclass
from typing import List, Optional

@dataclass
class EvalCase:
    case_id: str
    input: str              # 用户输入
    expected_tools: List[str]  # 期望调用的工具
    expected_output_contains: Optional[List[str]]  # 输出应包含的关键信息
    max_steps: int = 10     # 最大允许步数
    max_tokens: int = 10000 # Token 预算
    category: str = "general"

@dataclass
class EvalResult:
    case_id: str
    passed: bool
    actual_tools: List[str]
    steps_used: int
    tokens_used: int
    failure_reason: str = ""

class AgentEvalSuite:
    """Agent 评测套件"""
    
    def __init__(self, cases: List[EvalCase]):
        self.cases = cases
    
    def run(self, agent_executor):
        """运行所有评测用例"""
        results = []
        for case in self.cases:
            result = self._run_case(case, agent_executor)
            results.append(result)
        
        # 生成报告
        total = len(results)
        passed = sum(1 for r in results if r.passed)
        avg_steps = sum(r.steps_used for r in results) / total
        avg_tokens = sum(r.tokens_used for r in results) / total
        
        print(f"评测报告: {passed}/{total} 通过 ({passed/total*100:.1f}%)")
        print(f"平均步数: {avg_steps:.1f}")
        print(f"平均Token: {avg_tokens:.0f}")
        
        # 失败用例详情
        failures = [r for r in results if not r.passed]
        if failures:
            print(f"\n失败用例 ({len(failures)}):")
            for f in failures:
                print(f"  ❌ {f.case_id}: {f.failure_reason}")
        
        return results
    
    def _run_case(self, case, agent_executor):
        """运行单个用例"""
        trace = agent_executor(case.input, max_steps=case.max_steps)
        
        # 检查工具调用
        actual_tools = [t["name"] for t in trace.tool_calls]
        tools_match = set(case.expected_tools).issubset(set(actual_tools))
        
        # 检查输出
        output_match = True
        if case.expected_output_contains:
            for expected in case.expected_output_contains:
                if expected.lower() not in trace.final_output.lower():
                    output_match = False
                    break
        
        # 检查预算
        within_budget = trace.total_tokens <= case.max_tokens
        within_steps = len(trace.steps) <= case.max_steps
        
        passed = tools_match and output_match and within_budget and within_steps
        
        return EvalResult(
            case_id=case.case_id,
            passed=passed,
            actual_tools=actual_tools,
            steps_used=len(trace.steps),
            tokens_used=trace.total_tokens,
            failure_reason="" if passed else self._failure_reason(
                tools_match, output_match, within_budget, within_steps
            )
        )

# === 示例：构建评测集 ===
eval_cases = [
    EvalCase(
        case_id="weather-001",
        input="北京今天天气怎么样？",
        expected_tools=["get_weather"],
        expected_output_contains=["温度", "天气"],
        max_steps=3,
        max_tokens=2000,
        category="weather"
    ),
    EvalCase(
        case_id="code-001",
        input="帮我写一个 Python 快速排序函数",
        expected_tools=[],  # 不需要工具，直接生成代码
        expected_output_contains=["def", "sort", "pivot"],
        max_steps=1,
        max_tokens=1000,
        category="coding"
    ),
]

suite = AgentEvalSuite(eval_cases)
# suite.run(my_agent)  # 接入你的 Agent
```

Q13: 什么是数据驱动设计？以 Claude Code 的 AutoCompact 熔断器为例说明。

**数据驱动设计四步法** ：①发现异常（生产数据分析发现非预期模式）；②量化影响（计算异常规模和成本）；③设计干预（基于数据设定阈值）；④验证效果（部署后验证干预效果）。  

**AutoCompact 熔断案例** ：BQ 分析发现 1,279 个会话出现 50+ 次连续压缩失败，最高 3,272 次，全球每天约 25 万次无效 API 调用。设 MAX\_CONSECUTIVE\_AUTOCOMPACT\_FAILURES = 3 后，99.9% 异常会话在熔断前恢复，消除了每天 25 万次无效调用。  

**为什么是 3 次** ：1 次太少（临时网络问题常见）、2 次偏紧、3 次平衡（连续 3 次失败后恢复率 < 0.01%）、5 次太多（多 2 次重试 = 多 2 次无效调用）。阈值设定基于数据而非直觉。

单选题

1\. Agent 评估相比传统软件评估的最大挑战是？

A Agent 运行速度太慢

B LLM 输出有随机性，"正确"难以定义

C Agent 不需要评估

D 评估工具太少

**解析：** Agent 输出是自然语言，有随机性（相同输入不同输出），"正确"难以明确定义。需要多维度评估。

单选题

2\. LLM-as-Judge 评估方法的主要缺点是？

A 速度太慢

B 成本太高

C 有自身偏差（如偏好长回答）

D 无法使用

**解析：** LLM-as-Judge 有自身偏差：偏好长回答、偏好同模型输出、对细微事实错误不敏感、评分一致性不如人工。

单选题

3\. Agent 可观测性中 Tracing（追踪）的作用是？

A 记录聚合统计数据

B 全链路追踪一次请求的所有步骤

C 发送告警通知

D 训练模型

**解析：** Tracing 记录一次用户请求经过的所有步骤：每次 LLM 调用的完整 prompt 和 response、工具调用等。用于调试和优化。

单选题

4\. 生产环境 Agent 的幻觉率应该控制在？

A < 1%

B < 5%

C < 20%

D < 50%

**解析：** 幻觉率应控制在 < 5%。任务成功率 > 90%，用户满意度 > 80% 是生产环境的基本要求。

单选题

5\. 需要自部署且框架无关的 Agent 可观测性工具是？

A LangSmith

B Langfuse

C LangChain

D PyTorch

**解析：** Langfuse 是开源可观测平台，支持自部署且框架无关。LangSmith 是 LangChain 官方的 SaaS 产品。

多选题

6\. Agent 评估的六个维度包括哪些？（多选）

A 任务完成率

B 准确性

C 代码行数

D 安全性

**解析：** 六维度：任务完成率、准确性、效率、安全性、鲁棒性、用户满意度。代码行数不是评估维度。

多选题

7\. 关于 Agent 评估方法，以下说法正确的是？（多选）

A 人工标注最准但贵且慢

B LLM-as-Judge 快但有偏差

C 基准测试集可重复但覆盖有限

D 用户反馈最真实且无噪声

**解析：** 用户反馈最真实但噪声大（用户可能随便点）。其他三项描述正确。

多选题

8\. Agent 生产环境必须监控的安全指标包括？（多选）

A 提示注入攻击次数

B 敏感信息泄露次数

C 危险工具调用次数

D 代码风格违规

**解析：** 安全指标：提示注入、敏感信息泄露、危险工具调用、无限循环。代码风格违规不是 Agent 安全指标。

单选题

9\. LangSmith 中 @traceable 装饰器的作用是？

A 提高 Agent 运行速度

B 自动收集函数调用的 Trace 信息（输入、输出、延迟、Token）

C 加密 Agent 的 prompt

D 自动生成评估数据集

**解析：** @traceable 装饰器会自动追踪被装饰函数的调用链路，记录输入、输出、延迟、Token 消耗等信息，并上传到 LangSmith 平台。

单选题

10\. LangSmith 中创建评估数据集使用的 API 是？

A Client.create\_dataset() + Client.create\_examples()

B Client.upload\_data()

C Client.train\_model()

D Client.export\_results()

**解析：** 先用 Client.create\_dataset() 创建数据集，再用 Client.create\_examples() 批量添加评估样本，每个样本包含 inputs 和 outputs。

单选题

11\. LangSmith evaluate() 函数的 experiment\_prefix 参数的作用是？

A 设置评估器的名称前缀

B 标记实验版本名称，便于在平台上对比不同版本的结果

C 限制评估的并发数

D 设置评估的超时时间

**解析：** experiment\_prefix 用于标记实验版本（如 "ai4o-baseline"、"ai4o-mini-v2"），在 LangSmith 平台上可以直观对比不同实验的指标差异。

多选题

12\. 关于评估驱动开发（EDD），以下说法正确的是？（多选）

A 先设计评估数据集，再开发 Agent 逻辑

B 每次改动后跑评估，用数据驱动决策

C EDD 用确定性的 assert 断言替代评估器

D 评估分数达标后才上线

**解析：** EDD 先设计评估集再开发，每改一版跑评估，达标才上线。EDD 用概率性评估器（打分+阈值），不是确定性 assert 断言，选项 C 错误。

多选题

13\. Agent A/B 测试中需要注意的事项包括？（多选）

A 需要更大的样本量，因为 LLM 输出方差大

B 同一用户应始终分配到同一组（确定性分组）

C A/B 测试只适合离线评估，不能用于线上

D 需要对比成功率、延迟、Token 消耗等多个指标

**解析：** A/B 测试需要更大样本量（LLM 随机性大），同一用户确定性分组（避免体验不一致），对比多指标。A/B 测试主要用于线上评估，选项 C 错误。

单选题

14\. Claude Code 的 AutoCompact 熔断阈值设为 3 次的依据是？

A 工程师凭经验设定的默认值

B BQ 数据分析发现连续 3 次失败后恢复率 < 0.01%，平衡了灵敏度和容错

C 参考了其他开源项目的熔断阈值

D 3 是分布式系统的通用重试次数

**解析：** 阈值 3 基于 BQ 生产数据分析：1 次太少（临时网络问题常见）、2 次偏紧、3 次平衡（恢复率 < 0.01%）、5 次太多（额外无效调用）。这是数据驱动设计的典型案例——阈值设定基于数据而非直觉。

多选题

15\. 数据驱动设计的四步法包括哪些？

A 发现异常（生产数据分析发现非预期模式）

B 量化影响（计算异常规模和成本）

C 设计干预（基于数据设定阈值）

D 验证效果（部署后验证干预效果）

**解析：** 四步全部正确。AutoCompact 熔断案例：发现 1,279 会话 50+ 次连续失败 → 每天 25 万次无效调用 → 设阈值为 3 → 99.9% 会话在熔断前恢复，无效调用消除。
