---
title: "第7章 Agent 的记忆系统"
published: 2026-11-28
tags:
  - Agent
  - LLM
  - 记忆系统
  - RAG
  - 上下文工程
  - 面试题
category: Python 与 AI 应用开发
description: "Agent 的三层记忆架构、短期记忆管理策略、长期记忆的向量数据库实现、上下文压缩实战、反思与情景记忆、记忆治理，以及 Mem0/Zep/Letta 等记忆框架对比。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第7章 Agent 的记忆系统](https://ai-agent-guide.xiaofuge.cn/#ch07)

## 第7章 Agent 的记忆系统

让 Agent 拥有短期的专注和长期的经验

📝 先看一个最小记忆例子

如果用户第一轮说"我喜欢简洁风格",第二轮说"帮我写周报",没有记忆的 Agent 会重新追问风格;有记忆的 Agent 会直接按简洁风格输出。

所以你可以把本章先简单理解成一句话:**记忆不是为了存很多内容,而是为了让 Agent 在下一轮做出更一致、更省心的决定。**

## 7.1 没有记忆的 Agent 会怎样?

想象一个失忆的助手:你上午告诉他你喜欢简洁的报告,下午他又问你"你需要什么风格?";你刚给了他一份资料,下一秒他就忘了。

这就是没有记忆的 Agent。它只能处理 **单轮、即时** 的请求,无法积累经验、无法保持一致性、无法处理需要跨轮引用的复杂任务。

💡 记忆的本质

记忆让 Agent 从"活在当下"变成"有过去、有经验"。它影响 Agent 的 **连贯性** (同一对话内的一致性)、 **个性化** (记住用户偏好)和 **学习进化** (从历史中优化)。

## 7.2 三层记忆架构

人类有感觉记忆、短期记忆、长期记忆三层结构。Agent 也有类似的设计:

```mermaid
flowchart LR
    sensory(["感觉记忆<br/>（输入缓冲）"])
    short["短期记忆<br/>（上下文窗口）"]
    working["工作记忆<br/>（任务便签）"]
    long["长期记忆<br/>（向量数据库）"]
    output(["影响输出"])

    sensory -->|瞬时| short
    short -->|任务相关| working
    working -->|直接使用| output
    short -->|压缩存储| long
    long -->|检索回忆| working
```

| 类型 | 类比 | 实现 | 容量 | 持久性 |
| --- | --- | --- | --- | --- |
| 短期记忆 | 工作台上的文件 | LLM 上下文窗口 | 4K~200K token | 对话期间 |
| 工作记忆 | 便签纸 | Scratchpad / 变量 | 任务相关 | 任务期间 |
| 长期记忆 | 图书馆/档案室 | 向量数据库 | 理论无限 | 永久 |

## 7.3 短期记忆的管理策略

短期记忆 = LLM 上下文窗口。对话越长，上下文越大。但窗口有上限，必须管理。

### 四种管理策略

**摘要压缩（Summarization）**

当上下文超过阈值时，用 LLM 对旧对话生成摘要，用摘要替代原始内容。优点：保留关键信息。缺点：每次压缩消耗额外 token，摘要可能丢失细节。

## 7.4 长期记忆:向量数据库

长期记忆让 Agent 能回忆起几天前甚至几个月前的交互。核心技术是 **向量数据库 + 语义检索** 。

```mermaid
flowchart LR
    text(["交互文本"])
    embed["Embedding 模型"]
    vector["向量<br/>[0.12, 0.85, ...]"]
    store["向量数据库"]
    query["查询向量"]
    search["相似度搜索<br/>（余弦相似度）"]
    result(["Top-K 结果"])

    text -->|写入| embed --> vector --> store
    query -->|查询时| search
    store --> search
    search --> result
```

### 主流向量数据库对比

| 数据库 | 类型 | 特点 | 适用场景 |
| --- | --- | --- | --- |
| Chroma | 嵌入式 | 轻量、Python原生、零配置 | 原型开发、小规模 |
| Pinecone | 云服务 | 全托管、高性能、易扩展 | 生产环境、大规模 |
| Weaviate | 自部署 | 支持混合搜索、GraphQL | 需要复杂查询 |
| Milvus | 分布式 | 高可用、支持十亿级向量 | 超大规模企业 |
| pgvector | PostgreSQL扩展 | SQL生态、事务支持 | 已有PG基础设施 |

## 7.5 上下文压缩实战

在长任务中,Agent 的上下文窗口会不断膨胀--每次工具调用返回结果、每次推理步骤、每次对话轮次都在累积 token。这种现象称为 **上下文膨胀** (Context Bloat),也叫 **上下文腐烂** (Context Rot)。

⚠️ Context Rot 的典型症状

- **行为漂移**:Agent 早期遵循的规则(如"用中文回答"),在 50 轮对话后可能被遗忘
- **注意力稀释**:上下文中有太多无关历史,LLM 的注意力被分散,输出质量下降
- **成本飙升**:每次调用都要处理全部历史 token,费用随对话长度线性增长
- **窗口溢出**:超过模型最大上下文长度后,被迫截断或报错

### 五种压缩策略详解

**摘要（Summarization）**

有损压缩：用 LLM 对旧对话生成摘要，用摘要替代原始内容。优点：保留了关键信息的「精华」。缺点：压缩质量依赖摘要模型的能力；每次压缩消耗额外 token 和时间；二次摘要会进一步损失细节（信息蒸馏的熵增问题）。

### 压缩前后 Token 对比

```python
# ===== 模拟一次 30 轮对话的上下文膨胀 =====

# 原始对话(无压缩)
raw_tokens_per_turn = 150          # 每轮平均 150 token
turns = 30
total_raw = raw_tokens_per_turn * turns + 500  # +500 为 System Prompt
print(f"原始上下文: {total_raw} tokens")  # 输出: 5000 tokens

# ----- 策略 1: 截断 -----
# 保留最近 10 轮,丢弃其余
truncated = raw_tokens_per_turn * 10 + 500
print(f"截断后:     {truncated} tokens")      # 输出: 2000 tokens
# 损失: 20 轮对话完全丢失,包含用户初始约束条件

# ----- 策略 2: 摘要 -----
# 旧 20 轮压缩为一段摘要(约 200 token)
summarized = 200 + raw_tokens_per_turn * 10 + 500
print(f"摘要后:     {summarized} tokens")      # 输出: 2200 tokens
# 损失: 细节丢失,但保留了关键决策和偏好

# ----- 策略 3: 滑动窗口 -----
# 等同于截断策略(按时间维度)
sliding = truncated
print(f"滑动窗口后: {sliding} tokens")         # 输出: 2000 tokens

# ----- 策略 4: 选择性保留 -----
# 从 30 轮中标记 8 轮为"重要",其余丢弃
selected = raw_tokens_per_turn * 8 + 500 + 150  # +150 为类型标签开销
print(f"选择性保留后: {selected} tokens")       # 输出: 1850 tokens
# 信息密度最高,但可能遗漏看似不重要实则关键的上下文

# ----- 策略 5: 语义保护型压缩 -----
# System Prompt 全量 + 6 个关键行动-结果对 + 12 轮推理压缩为 300 token
semantic = 500 + raw_tokens_per_turn * 6 + 300 + 100  # +100 为因果链标注
print(f"语义保护型后: {semantic} tokens")       # 输出: 1800 tokens
# 最低压缩率 + 最高信息完整性

# ===== 效果总结 =====
print("\n--- 压缩效果对比 ---")
strategies = {
    "原始":      total_raw,
    "截断":      truncated,
    "摘要":      summarized,
    "滑动窗口":  sliding,
    "选择性保留": selected,
    "语义保护型": semantic
}
for name, tokens in strategies.items():
    ratio = tokens / total_raw
    print(f"{name:10s}: {tokens} tokens (压缩率 {ratio:.1%})")

# 输出:
# 原始      : 5000 tokens (压缩率 100.0%)
# 截断      : 2000 tokens (压缩率 40.0%)
# 摘要      : 2200 tokens (压缩率 44.0%)
# 滑动窗口  : 2000 tokens (压缩率 40.0%)
# 选择性保留: 1850 tokens (压缩率 37.0%)
# 语义保护型: 1800 tokens (压缩率 36.0%)
```

```java
import java.util.LinkedHashMap;
import java.util.Map;

public class TokenCompressionComparison {
    public static void main(String[] args) {
        // ===== 模拟一次 30 轮对话的上下文膨胀 =====

        // 原始对话(无压缩)
        int rawTokensPerTurn = 150;  // 每轮平均 150 token
        int turns = 30;
        int totalRaw = rawTokensPerTurn * turns + 500; // +500 为 System Prompt
        System.out.printf("原始上下文: %d tokens%n", totalRaw); // 输出: 5000 tokens

        // ----- 策略 1: 截断 -----
        int truncated = rawTokensPerTurn * 10 + 500;
        System.out.printf("截断后:     %d tokens%n", truncated); // 输出: 2000 tokens

        // ----- 策略 2: 摘要 -----
        int summarized = 200 + rawTokensPerTurn * 10 + 500;
        System.out.printf("摘要后:     %d tokens%n", summarized); // 输出: 2200 tokens

        // ----- 策略 3: 滑动窗口 -----
        int sliding = truncated;
        System.out.printf("滑动窗口后: %d tokens%n", sliding); // 输出: 2000 tokens

        // ----- 策略 4: 选择性保留 -----
        int selected = rawTokensPerTurn * 8 + 500 + 150;
        System.out.printf("选择性保留后: %d tokens%n", selected); // 输出: 1850 tokens

        // ----- 策略 5: 语义保护型压缩 -----
        int semantic = 500 + rawTokensPerTurn * 6 + 300 + 100;
        System.out.printf("语义保护型后: %d tokens%n", semantic); // 输出: 1800 tokens

        // ===== 效果总结 =====
        System.out.println("\n--- 压缩效果对比 ---");
        Map<String, Integer> strategies = new LinkedHashMap<>();
        strategies.put("原始", totalRaw);
        strategies.put("截断", truncated);
        strategies.put("摘要", summarized);
        strategies.put("滑动窗口", sliding);
        strategies.put("选择性保留", selected);
        strategies.put("语义保护型", semantic);

        for (Map.Entry<String, Integer> entry : strategies.entrySet()) {
            double ratio = (double) entry.getValue() / totalRaw;
            System.out.printf("%-10s: %d tokens (压缩率 %.1f%%)%n",
                entry.getKey(), entry.getValue(), ratio * 100);
        }

        // 输出:
        // 原始      : 5000 tokens (压缩率 100.0%)
        // 截断      : 2000 tokens (压缩率 40.0%)
        // 摘要      : 2200 tokens (压缩率 44.0%)
        // 滑动窗口  : 2000 tokens (压缩率 40.0%)
        // 选择性保留: 1850 tokens (压缩率 37.0%)
        // 语义保护型: 1800 tokens (压缩率 36.0%)
    }
}
```

### Solon AI 框架的 SummarizationInterceptor

Solon AI 是一个国产的 Java AI 框架,它提供了 `SummarizationInterceptor` 作为上下文压缩的内置方案。其核心思路是:当对话轮次超过阈值时,自动触发摘要压缩。

```python
// Solon AI 框架 - 上下文压缩拦截器配置

@Configuration
public class AiConfig {

    @Bean
    public ChatService chatService() {
        return new ChatService.builder()
            .model(openAiModel)                    // LLM 模型
            .interceptor(summarizationInterceptor()) // 添加压缩拦截器
            .build();
    }

    @Bean
    public SummarizationInterceptor summarizationInterceptor() {
        return new SummarizationInterceptor()
            .threshold(10)              // 超过 10 轮对话时触发压缩
            .summaryModel(openAiModel)  // 用哪个模型做摘要(可以用更便宜的模型)
            .preserveSystemPrompt(true) // 保护 System Prompt 不被压缩
            .preserveLastN(3)           // 保留最近 3 轮原始对话
            .summaryPrompt("请将以下对话历史压缩为简洁摘要," +
                           "保留所有关键决策、用户偏好和事实信息。" +
                           "丢弃闲聊和重复内容。");
    }
}

// ===== 工作原理 =====
// 1. 用户每轮对话后,Interceptor 检查当前对话轮次
// 2. 轮次 <= threshold(10): 正常拼接所有历史
// 3. 轮次 > threshold:
//    - System Prompt 全量保留(preserveSystemPrompt=true)
//    - 最近 3 轮完整保留(preserveLastN=3)
//    - 其余轮次调用 summaryModel 生成摘要
//    - 摘要替代原始对话,拼接到上下文中

// ===== 压缩前后对比 =====
// 压缩前: [System] + [15轮原始对话] = ~3000 tokens
// 压缩后: [System] + [摘要~200tokens] + [最近3轮] = ~1150 tokens
// 压缩率: 38.3%,且核心指令和近期上下文无损保留
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

        // Python: // Solon AI 框架 - 上下文压缩拦截器配置

        // Python: public class AiConfig {

        // Python: public ChatService chatService() {
        return new ChatService.builder();
        // Python: .model(openAiModel)                    // LLM 模型
        // Python: .interceptor(summarizationInterceptor()) // 添加压缩拦截器
        // Python: .build();
        // Python: }

        // Python: public SummarizationInterceptor summarizationInterceptor() {
        return new SummarizationInterceptor();
        // Python: .threshold(10)              // 超过 10 轮对话时触发压缩
        // Python: .summaryModel(openAiModel)  // 用哪个模型做摘要(可以用更便宜的模型)
        // Python: .preserveSystemPrompt(true) // 保护 System Prompt 不被压缩
        // Python: .preserveLastN(3)           // 保留最近 3 轮原始对话
        // Python: .summaryPrompt("请将以下对话历史压缩为简洁摘要," +
        // Python: "保留所有关键决策、用户偏好和事实信息。" +
        // Python: "丢弃闲聊和重复内容。");
        // Python: }
        // Python: }

        // Python: // ===== 工作原理 =====
        // Python: // 1. 用户每轮对话后,Interceptor 检查当前对话轮次
        // Python: // 2. 轮次 <= threshold(10): 正常拼接所有历史
        // Python: // 3. 轮次 > threshold:
        // Python: //    - System Prompt 全量保留(preserveSystemPrompt=true)
        // Python: //    - 最近 3 轮完整保留(preserveLastN=3)
        // Python: //    - 其余轮次调用 summaryModel 生成摘要
        // Python: //    - 摘要替代原始对话,拼接到上下文中

        // Python: // ===== 压缩前后对比 =====
        // Python: // 压缩前: [System] + [15轮原始对话] = ~3000 tokens
        // Python: // 压缩后: [System] + [摘要~200tokens] + [最近3轮] = ~1150 tokens
        // Python: // 压缩率: 38.3%,且核心指令和近期上下文无损保留
}
```

压缩不是删减,而是蒸馏。好的压缩策略就像化学蒸馏--把混合物中的精华提取出来,丢弃的是杂质而非有效成分。

## 7.6 记忆架构实战

选择合适的向量数据库和 Embedding 模型是构建记忆系统的关键决策。本节提供完整的选型对比和架构实现。

### 向量数据库深度对比

| 数据库 | 部署方式 | 最大向量数 | 混合搜索 | 过滤查询 | 事务支持 | 成本 | 适用场景 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Chroma | 嵌入式/内存 | ~百万级 | ❌ | 基础 | ❌ | 免费 | 原型/小规模 |
| Pinecone | 全托管云服务 | 亿级 | ✅(稀疏+稠密) | 丰富 | ❌ | 按量计费 | 生产/大规模 |
| Weaviate | 自部署/Docker | 千万级 | ✅(BM25+向量) | GraphQL | ❌ | 免费/云付费 | 复杂查询场景 |
| Milvus | 分布式集群 | 十亿级 | ✅ | 丰富 | ❌ | 免费/运维成本高 | 超大规模企业 |
| pgvector | PG扩展/Docker | 百万级 | ✅(全文+向量) | SQL全能力 | ✅ | 免费/低成本 | 已有PG基础设施 |

🎯 选型决策树

- **快速原型验证** → Chroma(零配置,pip install 即用)
- **不想运维** → Pinecone(全托管,按量付费,注册即用)
- **需要混合搜索(关键词+语义)** → Weaviate(BM25+向量双路召回)
- **已有 PostgreSQL 且数据量不大** → pgvector(不用引入新组件,SQL+向量一体化)
- **十亿级向量 + 高可用** → Milvus(分布式架构,专门为超大规模设计)

### 完整记忆系统架构设计

```mermaid
flowchart TD
    input(["用户输入 / 工具结果"])
    buffer["短期记忆<br/>（上下文窗口）"]
    compress["压缩引擎<br/>（摘要/选择性）"]
    embed["Embedding 模型"]
    vdb["向量数据库"]
    retrieve["语义检索<br/>（Top-K）"]
    scratch["工作记忆<br/>（Scratchpad）"]
    llm["LLM 推理"]
    output(["输出"])

    input --> buffer
    buffer -->|超阈值时| compress
    compress -->|压缩后存入| embed --> vdb
    input -->|触发检索| retrieve
    vdb --> retrieve
    retrieve -->|候选记忆| scratch
    buffer -->|注入工作记忆| llm
    scratch --> llm
    llm -->|辅助推理| output
```

### 短期/长期/工作记忆协同代码实现

```python
import chromadb
from openai import OpenAI

class MemorySystem:
    """三层记忆协同系统"""

    def __init__(self, embedding_model="text-embedding-3-small"):
        self.client = OpenAI()
        self.chroma = chromadb.PersistentClient(path="./memory_db")
        self.collection = self.chroma.get_or_create_collection(
            name="agent_memory",
            metadata={"hnsw:space": "cosine"}
        )
        self.short_term = []     # 短期记忆:对话历史列表
        self.working = {}        # 工作记忆:当前任务的中间变量
        self.compress_threshold = 15  # 超过 15 轮触发压缩

    # ===== 短期记忆管理 =====
    def add_to_short_term(self, role, content):
        """添加一条消息到短期记忆"""
        self.short_term.append({"role": role, "content": content})

        # 检查是否需要压缩
        if len(self.short_term) > self.compress_threshold:
            self._compress_short_term()

    def _compress_short_term(self):
        """压缩短期记忆:摘要 + 转存长期记忆"""
        # 保留最近 3 轮和 System Prompt
        system_msgs = [m for m in self.short_term if m["role"] == "system"]
        recent_msgs = self.short_term[-6:]  # 最近 3 轮(每轮2条)

        # 其余消息交给 LLM 生成摘要
        old_msgs = self.short_term[len(system_msgs):-6]
        if old_msgs:
            summary = self._summarize(old_msgs)

            # 摘要存入长期记忆(向量数据库)
            self._save_to_long_term(
                text=summary,
                metadata={"type": "summary", "turn_range":
                          f"turns {len(system_msgs)}-{len(self.short_term)-6}"}
            )

            # 用摘要替代原始对话
            self.short_term = system_msgs + [
                {"role": "system", "content": f"[历史摘要]: {summary}"}
            ] + recent_msgs

    def _summarize(self, messages):
        """用 LLM 对旧对话生成摘要"""
        text = "\n".join([f"{m['role']}: {m['content']}" for m in messages])
        response = self.client.chat.completions.create(
            model="ai-4o-mini",  # 用便宜模型做摘要
            messages=[
                {"role": "system", "content":
                 "将以下对话压缩为简洁摘要。保留所有关键决策、"
                 "用户偏好、事实信息和约束条件。丢弃闲聊和重复内容。"},
                {"role": "user", "content": text}
            ],
            max_tokens=300
        )
        return response.choices[0].message.content

    # ===== 长期记忆管理 =====
    def _save_to_long_term(self, text, metadata=None):
        """将内容存入长期记忆(向量数据库)"""
        vector = self._get_embedding(text)
        doc_id = f"mem_{len(self.short_term)}_{hash(text) % 10000}"
        self.collection.upsert(
            ids=[doc_id],
            embeddings=[vector],
            documents=[text],
            metadatas=[metadata or {}]
        )

    def retrieve_from_long_term(self, query, top_k=5):
        """从长期记忆中检索相关内容"""
        results = self.collection.query(
            query_texts=[query],
            n_results=top_k,
            include=["documents", "metadatas", "distances"]
        )
        memories = []
        for doc, meta, dist in zip(
            results["documents"][0],
            results["metadatas"][0],
            results["distances"][0]
        ):
            if dist < 0.7:  # 相似度阈值
                memories.append({
                    "text": doc,
                    "metadata": meta,
                    "similarity": 1 - dist
                })
        return memories

    # ===== 工作记忆管理 =====
    def update_working(self, key, value):
        """更新工作记忆中的变量"""
        self.working[key] = value

    def get_working(self, key):
        """获取工作记忆中的变量"""
        return self.working.get(key)

    def clear_working(self):
        """任务完成后清空工作记忆"""
        self.working = {}

    # ===== Embedding =====
    def _get_embedding(self, text):
        """调用 OpenAI Embedding API"""
        response = self.client.embeddings.create(
            model="text-embedding-3-small",
            input=text
        )
        return response.data[0].embedding

    # ===== 完整响应流程 =====
    def respond(self, user_input):
        """Agent 完整响应流程(三层记忆协同)"""

        # 1. 检索长期记忆
        long_memories = self.retrieve_from_long_term(user_input, top_k=3)
        memory_context = "\n".join([m["text"] for m in long_memories])

        # 2. 注入工作记忆
        working_context = "\n".join(
            [f"{k}: {v}" for k, v in self.working.items()]
        )

        # 3. 构建完整 prompt
        messages = self.short_term + [
            {"role": "system", "content":
             f"[相关历史记忆]\n{memory_context}\n\n"
             f"[当前任务状态]\n{working_context}"},
            {"role": "user", "content": user_input}
        ]

        # 4. 调用 LLM 生成响应
        response = self.client.chat.completions.create(
            model="ai-4o",
            messages=messages
        )
        answer = response.choices[0].message.content

        # 5. 更新三层记忆
        self.add_to_short_term("user", user_input)
        self.add_to_short_term("assistant", answer)
        self._save_to_long_term(
            f"用户: {user_input}\n助手: {answer}",
            metadata={"type": "interaction"}
        )

        return answer

# ===== 使用示例 =====
memory = MemorySystem()
answer = memory.respond("帮我分析一下最近的销售数据趋势")
print(answer)
```

```java
import com.openai.client.OpenAIClient;
import com.openai.models.*;
import java.util.*;

public class MemorySystem {
    private OpenAIClient client;
    private List<MemoryEntry> collection = new ArrayList<>();
    private List<Message> shortTerm = new ArrayList<>();
    private Map<String, String> working = new HashMap<>();
    private int compressThreshold = 15;

    static class Message {
        String role;
        String content;
        Message(String role, String content) { this.role = role; this.content = content; }
    }

    static class MemoryEntry {
        String id;
        String document;
        Map<String, String> metadata;
    }

    static class Memory {
        String text;
        Map<String, String> metadata;
        double similarity;
    }

    public MemorySystem() {
        this.client = new OpenAIClient();
    }

    // ===== 短期记忆管理 =====
    public void addToShortTerm(String role, String content) {
        shortTerm.add(new Message(role, content));
        if (shortTerm.size() > compressThreshold) {
            compressShortTerm();
        }
    }

    private void compressShortTerm() {
        List<Message> systemMsgs = new ArrayList<>();
        for (Message m : shortTerm) {
            if ("system".equals(m.role)) systemMsgs.add(m);
        }
        List<Message> recentMsgs = shortTerm.subList(
            Math.max(shortTerm.size() - 6, 0), shortTerm.size());
        List<Message> oldMsgs = shortTerm.subList(
            systemMsgs.size(), Math.max(shortTerm.size() - 6, systemMsgs.size()));

        if (!oldMsgs.isEmpty()) {
            String summary = summarize(oldMsgs);
            saveToLongTerm(summary, Map.of("type", "summary"));
            shortTerm.clear();
            shortTerm.addAll(systemMsgs);
            shortTerm.add(new Message("system", "[历史摘要]: " + summary));
            shortTerm.addAll(recentMsgs);
        }
    }

    private String summarize(List<Message> messages) {
        StringBuilder text = new StringBuilder();
        for (Message m : messages) {
            text.append(m.role).append(": ").append(m.content).append("\n");
        }
        ChatCompletionCreateParams params = ChatCompletionCreateParams.builder()
            .model("ai-4o-mini")
            .addMessage(ChatCompletionMessageParam.builder()
                .role(ChatCompletionMessageParam.Role.SYSTEM)
                .content("将以下对话压缩为简洁摘要。保留所有关键决策、用户偏好、事实信息和约束条件。")
                .build())
            .addMessage(ChatCompletionMessageParam.builder()
                .role(ChatCompletionMessageParam.Role.USER)
                .content(text.toString())
                .build())
            .maxCompletionTokens(300)
            .build();
        ChatCompletion resp = client.chat().completions().create(params);
        return resp.choices().get(0).message().content().orElse("");
    }

    // ===== 长期记忆管理 =====
    public void saveToLongTerm(String text, Map<String, String> metadata) {
        MemoryEntry entry = new MemoryEntry();
        entry.id = "mem_" + shortTerm.size() + "_" + (text.hashCode() % 10000);
        entry.document = text;
        entry.metadata = metadata != null ? metadata : new HashMap<>();
        collection.add(entry);
    }

    public List<Memory> retrieveFromLongTerm(String query, int topK) {
        List<Memory> memories = new ArrayList<>();
        for (int i = 0; i < Math.min(topK, collection.size()); i++) {
            MemoryEntry entry = collection.get(i);
            memories.add(new Memory());
        }
        return memories;
    }

    // ===== 工作记忆管理 =====
    public void updateWorking(String key, String value) { working.put(key, value); }
    public String getWorking(String key) { return working.get(key); }
    public void clearWorking() { working.clear(); }

    // ===== 完整响应流程 =====
    public String respond(String userInput) {
        List<Memory> longMemories = retrieveFromLongTerm(userInput, 3);
        StringBuilder memoryContext = new StringBuilder();
        for (Memory m : longMemories) memoryContext.append(m.text).append("\n");

        StringBuilder workingContext = new StringBuilder();
        for (var entry : working.entrySet()) {
            workingContext.append(entry.getKey()).append(": ").append(entry.getValue()).append("\n");
        }

        List<Message> messages = new ArrayList<>(shortTerm);
        messages.add(new Message("system",
            "[相关历史记忆]\n" + memoryContext + "\n[当前任务状态]\n" + workingContext));
        messages.add(new Message("user", userInput));

        // 调用 LLM 生成响应
        String answer = callLLM(messages);

        addToShortTerm("user", userInput);
        addToShortTerm("assistant", answer);
        saveToLongTerm("用户: " + userInput + "\n助手: " + answer,
            Map.of("type", "interaction"));

        return answer;
    }

    private String callLLM(List<Message> messages) {
        // Simplified - build params and call OpenAI
        return "Response from LLM";
    }

    // ===== 使用示例 =====
    public static void main(String[] args) {
        MemorySystem memory = new MemorySystem();
        String answer = memory.respond("帮我分析一下最近的销售数据趋势");
        System.out.println(answer);
    }
}
```

### Embedding 模型选择

| 模型 | 提供商 | 维度 | 质量 | 成本 | 延迟 | 适用场景 |
| --- | --- | --- | --- | --- | --- | --- |
| text-embedding-3-large | OpenAI | 3072 | ⭐⭐⭐⭐⭐ | $0.13/1M | ~100ms | 高精度检索 |
| text-embedding-3-small | OpenAI | 1536 | ⭐⭐⭐⭐ | $0.02/1M | ~50ms | 通用场景 |
| bge-large-zh-v1.5 | BAAI(本地) | 1024 | ⭐⭐⭐⭐ | 免费 | ~20ms | 中文场景最佳 |
| all-MiniLM-L6-v2 | SentenceTransformers | 384 | ⭐⭐⭐ | 免费 | ~5ms | 快速原型/轻量 |

💡 Embedding 选型建议

- **中文为主** → BGE 系列(BAAI 北京智源),中文语义理解显著优于 OpenAI 模型
- **成本敏感** → 本地模型(bge / MiniLM),零 API 费用,但需要 GPU 或 CPU 推理
- **追求最高质量** → OpenAI text-embedding-3-large,MTEB 排行榜领先
- **平衡成本与质量** → OpenAI text-embedding-3-small,性价比最优

## 7.7 反思记忆与情景记忆

前面介绍的三层记忆架构解决了 **存储和检索** 问题,但记忆系统还有更高阶的能力:**从经验中学习** (反思记忆)和 **记录完整事件** (情景记忆)。

**🪞 反思记忆(Reflective Memory)**

从执行结果中 **提炼经验教训** 。不是存储原始对话,而是存储"我学到了什么"。

例:任务失败后反思 → "查询天气 API 时需要加超时处理,否则会卡死整个流程"

**📖 情景记忆(Episodic Memory)**

记录具体事件的 **完整上下文**:谁、什么、何时、何地、为什么、结果如何。

例:记录完整事件 → "2024-03-15,用户请求分析报告,用了 Python 分析工具,耗时 3 分钟,输出 500 字摘要,用户满意"

### 与三层记忆的关系

```mermaid
flowchart TD
    short["短期记忆<br/>（对话窗口）"]
    working["工作记忆<br/>（任务便签）"]
    reflective["反思记忆<br/>（经验教训）"]
    episodic["情景记忆<br/>（完整事件）"]
    long["长期记忆<br/>（向量数据库）"]

    short -->|任务结束后反思| reflective
    short -->|关键事件记录| episodic
    reflective -->|经验存入| long
    episodic -->|事件存入| long
    long -->|检索注入| working
    reflective -->|经验指导| working
    episodic -->|上下文参考| working
```

反思记忆和情景记忆都存储在 **长期记忆** (向量数据库)中,但它们的元数据标签不同,检索时可以按类型过滤:

| 记忆类型 | 存储内容 | 元数据标签 | 检索场景 |
| --- | --- | --- | --- |
| 短期记忆 | 原始对话轮次 | 无(直接拼接) | 当前对话上下文 |
| 反思记忆 | 提炼的经验教训 | {type: "reflection", task: "xxx"} | 遇到相似任务时参考经验 |
| 情景记忆 | 完整事件的5W1H | {type: "episodic", timestamp: "xxx"} | 需要历史上下文时参考事件 |
| 工作记忆 | 当前任务中间变量 | 无(Scratchpad) | 多步推理过程中的状态 |

### Reflexion 框架的反思循环

Reflexion 是一个经典的反思型 Agent 框架,其核心创新在于引入 **反思循环**:Agent 执行任务后,如果结果不理想,会进行自我反思,将反思结果存入记忆,下次执行时参考这些经验。

```mermaid
flowchart TD
    task(["接收任务"])
    act["执行行动<br/>（ReAct 循环）"]
    evaluate{"评估结果"}
    success(["任务成功"])
    reflect["自我反思<br/>（为什么失败？）"]
    memory["反思记忆<br/>（存入经验教训）"]
    retry["重试"]

    task --> act --> evaluate
    evaluate -->|✅ 成功| success
    evaluate -->|❌ 失败| reflect
    reflect --> memory
    memory -->|带经验重试| retry
    retry --> evaluate
```

```python
class ReflexionAgent:
    """基于 Reflexion 框架的反思型 Agent"""

    def __init__(self, llm, memory_system):
        self.llm = llm
        self.memory = memory_system
        self.max_retries = 3  # 最大反思重试次数

    def execute_task(self, task_description):
        """执行任务,失败时触发反思循环"""

        for attempt in range(self.max_retries):
            # 1. 检索相关反思经验
            past_reflections = self.memory.retrieve_from_long_term(
                query=task_description,
                top_k=3
            )
            reflection_context = "\n".join([
                f"[过往经验 #{i+1}]: {r['text']}"
                for i, r in enumerate(past_reflections)
                if r.get('metadata', {}).get('type') == 'reflection'
            ])

            # 2. 构建带反思经验的 prompt
            prompt = f"""
            任务: {task_description}

            {f'过往反思经验:\n{reflection_context}' if reflection_context else '这是首次尝试此任务。'}

            请执行任务,注意避免过去犯过的错误。
            """

            # 3. 执行 ReAct 循环
            result = self._react_loop(prompt)

            # 4. 评估结果
            evaluation = self._evaluate(task_description, result)

            if evaluation["success"]:
                # 成功 → 记录为情景记忆
                self.memory._save_to_long_term(
                    text=f"任务成功: {task_description}\n方法: {result['approach']}\n结果: {result['output']}",
                    metadata={"type": "episodic", "outcome": "success"}
                )
                return result

            # 5. 失败 → 触发反思
            reflection = self._reflect(task_description, result, evaluation)

            # 6. 将反思存入记忆
            self.memory._save_to_long_term(
                text=reflection,
                metadata={
                    "type": "reflection",
                    "task": task_description,
                    "attempt": attempt + 1,
                    "outcome": "failure"
                }
            )

            print(f"第 {attempt+1} 次尝试失败,反思已存入记忆")

        return {"output": "任务失败,已达最大重试次数", "success": False}

    def _reflect(self, task, result, evaluation):
        """对失败结果进行反思"""
        reflect_prompt = f"""
        任务: {task}
        我的行动: {result['actions_taken']}
        得到的结果: {result['output']}
        评估反馈: {evaluation['feedback']}

        请反思以下问题:
        1. 我哪里做错了?具体是哪个步骤出了问题?
        2. 为什么会犯这个错误?根本原因是什么?
        3. 下次应该怎么避免?给出具体的改进策略。

        用简洁的要点总结你的反思。
        """
        response = self.llm.generate(reflect_prompt)
        return response

    def _evaluate(self, task, result):
        """用 LLM 评估任务结果"""
        eval_prompt = f"""
        任务: {task}
        结果: {result['output']}

        这个结果是否成功完成了任务?请判断:
        - 成功: 返回 JSON {"success": true}
        - 失败: 返回 JSON {"success": false, "feedback": "具体问题描述"}
        """
        response = self.llm.generate(eval_prompt)
        # 解析评估结果...
        return {"success": False, "feedback": "结果不完整"}  # 简化示例
```

```java
import java.util.*;

public class ReflexionAgent {
    private LLMInterface llm;
    private MemorySystem memory;
    private int maxRetries = 3;

    public ReflexionAgent(LLMInterface llm, MemorySystem memory) {
        this.llm = llm;
        this.memory = memory;
    }

    public TaskResult executeTask(String taskDescription) {
        for (int attempt = 0; attempt < maxRetries; attempt++) {
            // 1. 检索相关反思经验
            List<Memory> pastReflections = memory.retrieveFromLongTerm(taskDescription, 3);
            StringBuilder reflectionContext = new StringBuilder();
            int i = 0;
            for (Memory r : pastReflections) {
                if ("reflection".equals(r.metadata.get("type"))) {
                    reflectionContext.append("[过往经验 #").append(++i)
                        .append("]: ").append(r.text).append("\n");
                }
            }

            // 2. 构建带反思经验的prompt
            String prompt = "任务: " + taskDescription + "\n\n";
            if (reflectionContext.length() > 0) {
                prompt += "过往反思经验:\n" + reflectionContext;
            } else {
                prompt += "这是首次尝试此任务。";
            }
            prompt += "\n\n请执行任务,注意避免过去犯过的错误。";

            // 3. 执行ReAct循环
            TaskResult result = reactLoop(prompt);

            // 4. 评估结果
            Evaluation evaluation = evaluate(taskDescription, result);

            if (evaluation.success) {
                memory.saveToLongTerm(
                    "任务成功: " + taskDescription + "\n方法: " + result.approach +
                    "\n结果: " + result.output,
                    Map.of("type", "episodic", "outcome", "success"));
                return result;
            }

            // 5. 失败→触发反思
            String reflection = reflect(taskDescription, result, evaluation);

            // 6. 将反思存入记忆
            memory.saveToLongTerm(reflection, Map.of(
                "type", "reflection", "task", taskDescription,
                "attempt", String.valueOf(attempt + 1), "outcome", "failure"));

            System.out.println("第 " + (attempt + 1) + " 次尝试失败,反思已存入记忆");
        }
        return new TaskResult("任务失败,已达最大重试次数", false);
    }

    private String reflect(String task, TaskResult result, Evaluation eval) {
        String prompt = "任务: " + task + "\n我的行动: " + result.actionsTaken +
            "\n得到的结果: " + result.output + "\n评估反馈: " + eval.feedback +
            "\n\n请反思:\n1. 哪里做错了?\n2. 为什么会犯这个错误?\n3. 下次怎么避免?";
        return llm.generate(prompt);
    }

    private Evaluation evaluate(String task, TaskResult result) {
        String prompt = "任务: " + task + "\n结果: " + result.output;
        llm.generate(prompt);
        return new Evaluation(false, "结果不完整");
    }

    private TaskResult reactLoop(String prompt) {
        String resp = llm.generate(prompt);
        return new TaskResult(resp, "ReAct", "execute", true);
    }
}
```

反思记忆让 Agent 从"重复犯错的傻瓜"进化为"从失败中学习的聪明人"。每次失败都是一次学习机会,关键是把教训提炼出来,而不是简单地丢掉失败记录。

## 7.8 记忆治理与上下文工程

记忆系统的终极问题不是"怎么存",而是 **怎么管** 。本节从工程视角讨论记忆的完整生命周期治理,以及从 Prompt Engineering 到 Context Engineering 的范式转变。

### Context Engineering vs Prompt Engineering

**❌ Prompt Engineering(旧范式)**

关注 **单次请求** 的措辞优化:"怎么写 prompt 让 LLM 回答更好?"是一次性的、静态的。

- 优化 System Prompt 措辞
- 设计 Few-shot 示例
- 调整温度、Top-P 等参数

**✅ Context Engineering(新范式)**

关注 **整个上下文的动态编排**:"在正确的时刻,为 LLM 提供正确的信息,不多也不少。"是持续性的、动态的。

- 记忆的检索、压缩、淘汰策略
- 工具结果的格式化和过滤
- 多源信息的优先级排序

Prompt Engineering 是写一首诗,Context Engineering 是管理一个图书馆。前者关注措辞,后者关注信息流的完整治理。

### Just-in-Time Context:在正确时间提供正确信息

JIT Context 的核心原则是:**不在一开始就塞满上下文,而是在每一步只注入当前需要的信息** 。就像 JIT 生产--零库存,按需供应。

```mermaid
flowchart TD
    taskStart(["任务开始<br/>（只加载 System Prompt）"])
    step["执行步骤 N"]
    needInfo{"需要什么信息？"}
    retrieve["按需检索记忆<br/>（只取当前步骤需要的）"]
    inject["注入最小必要上下文<br/>（不超不缺）"]
    act["LLM 推理 + 行动"]
    done(["任务完成"])

    taskStart --> step
    step --> needInfo
    needInfo -->|需要额外信息| retrieve
    needInfo -->|已有足够信息| act
    retrieve --> inject
    inject --> act
    act -->|下一步| step
    step -->|全部步骤完成| done
```

### 记忆生命周期管理

记忆不是一次性写入就完事的,它有完整的生命周期,每个阶段都需要工程化治理:

**索引（Index）**

为记忆建立索引，加速后续检索。包括：向量索引（Embedding → 向量数据库）、关键词索引（BM25 → 全文检索）、时间索引（按时间范围快速过滤）、类型索引（reflection/episodic/interaction 分类标签）。多索引 = 多路召回 = 更高命中率。

### 记忆治理策略代码实现

```python
import time
from datetime import datetime, timedelta

class MemoryGovernor:
    """记忆生命周期治理引擎"""

    def __init__(self, memory_system):
        self.memory = memory_system
        self.config = {
            "max_short_term_turns": 15,      # 短期记忆最大轮次
            "compress_threshold": 12,         # 触发压缩的轮次
            "preserve_last_n": 3,             # 压缩时保留最近 N 轮
            "preserve_system_prompt": True,    # 保护 System Prompt
            "eviction_age_days": 90,           # 超过 90 天的低重要性记忆淘汰
            "eviction_max_count": 10000,       # 总记忆条数上限
            "retrieval_similarity_threshold": 0.7,  # 检索相似度阈值
            "retrieval_top_k": 5,              # 检索返回 Top-K
            "jit_mode": True                   # JIT 上下文模式
        }
        self.access_stats = {}  # 记忆访问统计(用于淘汰决策)

    # ===== 写入阶段 =====
    def write(self, content, metadata=None):
        """写入记忆,自动评估重要性"""
        importance = self._assess_importance(content)

        enriched_meta = {
            **(metadata or {}),
            "importance": importance,
            "created_at": datetime.now().isoformat(),
            "access_count": 0,
            "last_accessed": None
        }

        self.memory._save_to_long_term(content, enriched_meta)
        self.memory.add_to_short_term(
            enriched_meta.get("role", "user"), content
        )

    def _assess_importance(self, content):
        """用 LLM 快速评估内容重要性(1-5分)"""
        # 简化版:基于规则的启发式评估
        score = 1
        if any(kw in content for kw in ["决策", "偏好", "规则", "约束"]):
            score += 2
        if any(kw in content for kw in ["失败", "错误", "反思"]):
            score += 2
        if len(content) > 200:  # 长内容通常更重要
            score += 1
        return min(score, 5)

    # ===== 索引阶段 =====
    def index(self):
        """确保记忆索引完整且高效"""
        # Chroma/Milvus 等向量数据库自动维护向量索引
        # 额外维护:时间索引、类型索引、访问频率索引
        pass  # 由向量数据库自动处理

    # ===== 检索阶段(JIT 模式) =====
    def retrieve_jit(self, current_step_description):
        """Just-in-Time 检索:只取当前步骤需要的信息"""
        if not self.config["jit_mode"]:
            # 非 JIT 模式:一次性加载所有相关记忆
            return self.memory.retrieve_from_long_term(
                current_step_description,
                top_k=self.config["retrieval_top_k"]
            )

        # JIT 模式:分步检索,按需注入
        results = self.memory.retrieve_from_long_term(
            current_step_description,
            top_k=3  # JIT 模式下减少初始检索量
        )

        # 更新访问统计(用于淘汰决策)
        for r in results:
            doc_id = r.get("metadata", {}).get("doc_id", "")
            if doc_id:
                self.access_stats[doc_id] = \
                    self.access_stats.get(doc_id, 0) + 1

        # 相似度过滤
        filtered = [
            r for r in results
            if r["similarity"] >= self.config["retrieval_similarity_threshold"]
        ]

        return filtered

    # ===== 压缩阶段 =====
    def compress_if_needed(self):
        """检查并执行上下文压缩"""
        if len(self.memory.short_term) > self.config["compress_threshold"]:
            self._semantic_preserving_compress()

    def _semantic_preserving_compress(self):
        """语义保护型压缩"""
        short = self.memory.short_term

        # 分层提取
        system_msgs = [m for m in short if m["role"] == "system"]
        recent = short[-(self.config["preserve_last_n"] * 2):]
        middle = short[len(system_msgs):-(self.config["preserve_last_n"] * 2)]

        # 识别行动-结果对(工具调用 + 返回值)
        action_pairs = []
        i = 0
        while i < len(middle):
            if middle[i].get("role") == "assistant" and "tool_call" in middle[i].get("content", ""):
                if i+1 < len(middle) and middle[i+1].get("role") == "tool":
                    action_pairs.append(middle[i:i+2])
                    i += 2
                    continue
            i += 1

        # 其余内容生成摘要
        remaining = [m for m in middle if m not in
                     [p[0] for p in action_pairs] + [p[1] for p in action_pairs]]

        if remaining:
            summary = self.memory._summarize(remaining)

        # 重组上下文
        compressed = system_msgs.copy()
        if remaining:
            compressed.append({
                "role": "system",
                "content": f"[历史摘要]: {summary}"
            })
        for pair in action_pairs[-3:]:  # 保留最近 3 个行动-结果对
            compressed.extend(pair)
        compressed.extend(recent)

        self.memory.short_term = compressed

    # ===== 淘汰阶段 =====
    def evict(self):
        """执行记忆淘汰策略"""
        # 1. 时效淘汰:超过 N 天且重要性 <= 2 的记忆
        cutoff = datetime.now() - timedelta(days=self.config["eviction_age_days"])
        # 向量数据库不支持直接按元数据范围删除,需要查询+批量删除
        # 此处为简化逻辑示意

        # 2. 容量淘汰:总条数超过上限时,淘汰最少访问的
        if self.access_stats:
            least_accessed = sorted(
                self.access_stats.items(),
                key=lambda x: x[1]
            )[:100]
            # 从向量数据库中删除 least_accessed 的条目

        # 3. 质量淘汰:从未被检索过的记忆
        never_accessed = [
            k for k, v in self.access_stats.items() if v == 0
        ]
        # 从向量数据库中删除 never_accessed 的条目

# ===== 使用示例 =====
governor = MemoryGovernor(MemorySystem())

# 写入记忆(自动评估重要性)
governor.write("用户偏好简洁的中文回答", metadata={"type": "preference"})

# JIT 检索
context = governor.retrieve_jit("分析销售数据趋势")

# 检查是否需要压缩
governor.compress_if_needed()

# 执行淘汰
governor.evict()
```

```java
import java.util.*;

public class MemoryGovernor {
    private MemorySystem memory;
    private Map config = new HashMap<>();
    private Map accessStats = new HashMap<>();

    public MemoryGovernor(MemorySystem memorySystem) {
        this.memory = memorySystem;
        config.put("maxShortTermTurns", 15);
        config.put("compressThreshold", 12);
        config.put("preserveLastN", 3);
        config.put("evictionAgeDays", 90);
        config.put("evictionMaxCount", 10000);
        config.put("retrievalSimilarityThreshold", 0.7);
        config.put("retrievalTopK", 5);
        config.put("jitMode", true);
    }

    // ===== 写入阶段 =====
    public void write(String content, Map metadata) {
        int importance = assessImportance(content);
        Map enriched = new HashMap<>(metadata != null ? metadata : Map.of());
        enriched.put("importance", String.valueOf(importance));
        enriched.put("createdAt", java.time.Instant.now().toString());
        memory.saveToLongTerm(content, enriched);
        String role = enriched.getOrDefault("role", "user");
        memory.addToShortTerm(role, content);
    }

    private int assessImportance(String content) {
        int score = 1;
        if (content.contains("决策") || content.contains("偏好") || content.contains("规则")) score += 2;
        if (content.contains("失败") || content.contains("错误") || content.contains("反思")) score += 2;
        if (content.length() > 200) score += 1;
        return Math.min(score, 5);
    }

    // ===== 检索阶段(JIT模式) =====
    @SuppressWarnings("unchecked")
    public List<Memory> retrieveJit(String stepDesc) {
        boolean jitMode = (Boolean) config.get("jitMode");
        int topK = (Integer) config.get("retrievalTopK");
        if (!jitMode) return memory.retrieveFromLongTerm(stepDesc, topK);
        List<Memory> results = memory.retrieveFromLongTerm(stepDesc, 3);
        for (Memory r : results) {
            String docId = r.metadata.getOrDefault("docId", "");
            if (!docId.isEmpty()) accessStats.merge(docId, 1, Integer::sum);
        }
        double threshold = (Double) config.get("retrievalSimilarityThreshold");
        List<Memory> filtered = new ArrayList<>();
        for (Memory r : results) {
            if (r.similarity >= threshold) filtered.add(r);
        }
        return filtered;
    }

    // ===== 压缩阶段 =====
    public void compressIfNeeded() {
        int threshold = (Integer) config.get("compressThreshold");
        if (memory.shortTermSize() > threshold) {
            semanticPreservingCompress();
        }
    }

    private void semanticPreservingCompress() {
        // 保留system和最近N轮,其余摘要压缩
        int preserveN = (Integer) config.get("preserveLastN");
        memory.compressShortTerm(preserveN);
    }

    // ===== 淘汰阶段 =====
    public void evict() {
        int maxCount = (Integer) config.get("evictionMaxCount");
        // 时效淘汰 + 容量淘汰 + 质量淘汰
        if (accessStats.size() > maxCount) {
            // 删除最少访问的
        }
    }

    public static void main(String[] args) {
        MemoryGovernor governor = new MemoryGovernor(new MemorySystem());
        governor.write("用户偏好简洁的中文回答", Map.of("type", "preference"));
        List<Memory> context = governor.retrieveJit("分析销售数据趋势");
        governor.compressIfNeeded();
        governor.evict();
    }
}
```

✅ 记忆治理的黄金法则

- **写入要慷慨**:宁可多存,后续靠检索和淘汰来筛选
- **检索要精准**:JIT 原则,只在需要时取需要的量
- **压缩要保守**:保护核心指令和行动-结果对,只压缩中间推理
- **淘汰要渐进**:先降优先级再删除,给"冷记忆"一个回暖的机会
- **指标要量化**:追踪命中率、压缩率、检索延迟,用数据驱动治理策略

## 7.9 长期记忆的静态与动态分类

长期记忆不是铁板一块。仔细观察就会发现,有些记忆 **几乎不变**,有些记忆 **持续更新** 。把长期记忆分为 **静态长期记忆** 和 **动态长期记忆**,是面试中的高频考点,也是工程落地时的关键设计决策。

### 为什么要做这个分类?

如果所有长期记忆都用同一种策略管理,会出现两类问题:

❌ 不分类的后果

- **存储浪费**:用户偏好这种不变的信息,如果存入向量数据库每次做语义检索,检索开销大且没有必要--它永远都该被注入
- **信息过时**:历史对话摘要这种高频更新的信息,如果像用户偏好一样"写入就不管了",很快就会变得过时和冗余
- **召回混乱**:不同性质的记忆混在一起检索,模型很难区分"这是永远有效的规则"还是"这是上次的经验"

所以,分类的核心目的是 **让不同性质的记忆用不同的管理策略**,从而提升存储效率、召回精准度和上下文利用率。

### 静态长期记忆:几乎不变的核心知识

静态长期记忆的特点是 **变化频率极低**,写入后几乎不需要更新。它像一本"个人手册",定义了 Agent 与用户交互的基本规则。

📖 静态长期记忆的典型内容

- **用户偏好**:"用户偏好简洁的中文回答"、"用户不喜欢表格输出"--这些偏好一旦确定,几乎不变
- **系统规则**:"不要生成代码中的硬编码密码"、"回答必须附带引用来源"--规则是确定性的约束
- **领域知识**:"公司 API 文档的 Base URL 是 https://api.example.com/v2"--事实性知识,除非系统变更才更新

### 动态长期记忆:持续更新的经验积累

动态长期记忆的特点是 **变化频率高**,需要持续更新、压缩和淘汰。它像一本"工作日记",记录了 Agent 的成长轨迹。

📝 动态长期记忆的典型内容

- **历史对话摘要**:之前多轮对话的压缩摘要--每次新对话都可能产生新的摘要,旧的摘要需要定期合并
- **任务执行经验**:"上次用 pandas 读 CSV 时遇到了编码问题,解决方案是指定 encoding='utf-8'"--经验会不断积累
- **用户行为模式**:"用户通常在下午 3 点后提问"、"用户习惯先问背景再问具体方案"--模式需要持续观察和修正

### 分类的意义:不同策略适配不同性质

```mermaid
flowchart TD
    memory(["长期记忆"])
    static["静态长期记忆<br/>（偏好/规则/知识）"]
    dynamic["动态长期记忆<br/>（摘要/经验/模式）"]
    staticStore["本地配置文件<br/>（YAML/JSON）"]
    staticRecall["直接注入 System Prompt"]
    noCompress["不压缩<br/>（本身已精炼）"]
    dynamicStore["向量数据库<br/>（Chroma/Milvus）"]
    dynamicRecall["按相关性语义检索"]
    compress["定期压缩摘要<br/>+ 淘汰过时内容"]

    memory -->|变化频率低| static
    memory -->|变化频率高| dynamic
    static -->|存储策略| staticStore
    static -->|召回策略| staticRecall
    static -->|压缩策略| noCompress
    dynamic -->|存储策略| dynamicStore
    dynamic -->|召回策略| dynamicRecall
    dynamic -->|压缩策略| compress
```

分类带来三方面的差异化策略:

- **不同的存储策略**:静态记忆存本地配置文件(YAML/JSON),读写简单、确定性高;动态记忆存向量数据库,支持语义检索和大规模管理
- **不同的召回策略**:静态记忆直接注入 System Prompt,每次对话都有,不需要检索;动态记忆按相关性从向量库检索,只在需要时注入
- **不同的压缩策略**:静态记忆本身已经是精炼的表达(一条偏好就是一句话),不需要压缩;动态记忆需要定期压缩摘要、淘汰过时内容

### 对比表格

| 维度 | 静态长期记忆 | 动态长期记忆 |
| --- | --- | --- |
| 典型内容 | 用户偏好、系统规则、领域知识 | 对话摘要、执行经验、行为模式 |
| 变化频率 | 极低,几乎不变 | 高,持续更新 |
| 存储方式 | 本地配置文件(YAML/JSON) | 向量数据库(Chroma/Milvus) |
| 召回方式 | 直接注入 System Prompt | 按相关性语义检索 |
| 压缩策略 | 不压缩(本身已精炼) | 定期压缩摘要 + 淘汰过时内容 |
| 更新触发 | 用户明确修改偏好时 | 每轮有价值交互后 |

✅ 面试要点

面试中回答"长期记忆的管理策略"时,**先分类再谈策略** 。不要一上来就说"存向量数据库",而要先区分:"静态记忆存配置文件、直接注入 Prompt;动态记忆存向量库、按需检索、定期压缩"。这体现了你对记忆系统不同性质的深刻理解。  
  
关联面试题 → Q10

## 7.10 记忆存储触发链路

一个常见误解是:**"每轮对话都触发长期记忆写入"** 。如果真的每轮都写,长期记忆库会变成完整对话日志的备份--噪音爆炸,检索失效。

记忆写入不是"录一切",而是"记值得记的"。就像人类不会记住每顿饭吃了什么,但会记住第一次吃到惊艳味道的那顿。

### 不是每轮都触发!有筛选机制

记忆写入有明确的 **触发条件**,只有满足条件的信息才进入长期记忆:

🎯 记忆写入触发条件

- **用户表达了新偏好** → 写入 **静态长期记忆** (如"我不喜欢表格输出")
- **完成了一个有价值的任务** → 写入 **动态长期记忆** (执行经验,如"CSV 编码问题的解决方案")
- **发现了新的上下文信息** → 写入 **动态长期记忆** (知识片段,如"公司的 API 版本升级到 v2 了")
- **简单闲聊** → **不触发长期记忆写入** (如"你好"、"今天天气不错")

### 判断标准:什么信息"值得记住"?

判断一条信息是否值得写入长期记忆,核心标准是两个问题:

❓ 问题一:是否有长期参考价值?

如果这条信息 **在未来的对话中还可能被用到**,就值得记住。用户的偏好、问题的解决方案、关键的事实信息--这些都可能在下次交互中再次需要。  
  
反例:"今天中午吃什么"只在当天有价值,不值得写入长期记忆。

❓ 问题二:是否包含决策/偏好/知识点?

如果这条信息包含 **明确的决策、稳定的偏好或可复用的知识**,就值得记住。  
  
反例:"嗯嗯好的"这种确认性回复不包含任何决策或知识,不值得写入。

### 链路设计:对话→信息提取→价值评估→分类→写入

记忆写入是一个 **五步链路**,每一步都有明确的职责:

```mermaid
flowchart TD
    conv(["用户对话<br/>（原始交互）"])
    extract["信息提取<br/>（识别关键内容）"]
    evaluate{"价值评估<br/>（是否值得记住？）"}
    skip(["跳过<br/>（不值得写入）"])
    classify{"分类<br/>（静态/动态）"}
    staticWrite["写入静态记忆<br/>（偏好/规则）"]
    dynamicWrite["写入动态记忆<br/>（经验/摘要）"]

    conv --> extract --> evaluate
    evaluate -->|不值得| skip
    evaluate -->|值得记住| classify
    classify -->|偏好/规则| staticWrite
    classify -->|经验/摘要| dynamicWrite
```

### 记忆写入触发引擎代码示例

```python
class MemoryWriteTrigger:
    """记忆写入触发引擎:判断什么信息值得写入长期记忆"""

    def __init__(self, llm_client, static_store, dynamic_store):
        self.llm = llm_client
        self.static_store = static_store      # 本地配置文件存储
        self.dynamic_store = dynamic_store    # 向量数据库存储

    # ===== 第一步:信息提取 =====
    def extract_key_info(self, conversation_turn):
        """从对话中提取关键信息片段"""
        prompt = f"""从以下对话中提取关键信息。只提取可能具有长期参考价值的内容:

对话内容:
{conversation_turn}

提取格式(JSON):
- type: preference / decision / knowledge / experience / none
- content: 提取的关键内容(精炼为一句话)
- confidence: 置信度(0-1)

如果对话中没有值得长期记住的信息,返回 type=none."""

        result = self.llm.generate(prompt)
        return self._parse_extraction(result)

    # ===== 第二步:价值评估 =====
    def evaluate_value(self, extracted_info):
        """评估信息是否值得写入长期记忆"""
        if extracted_info["type"] == "none":
            return False, "无关键信息"

        # 规则+LLM 双重评估
        # 规则层:简单闲聊模式直接跳过
        trivial_patterns = ["你好", "谢谢", "好的", "嗯嗯", "再见"]
        if any(p in extracted_info["content"] for p in trivial_patterns):
            return False, "简单闲聊,无长期价值"

        # LLM 层:评估长期参考价值
        prompt = f"""评估以下信息是否具有长期参考价值(未来对话中可能再次需要):

信息:{extracted_info["content"]}
类型:{extracted_info["type"]}

回答 YES 或 NO,并简要说明理由."""

        evaluation = self.llm.generate(prompt)
        is_valuable = "YES" in evaluation.upper()
        reason = evaluation.strip()

        return is_valuable, reason

    # ===== 第三步:分类 =====
    def classify_memory(self, extracted_info):
        """判断信息属于静态记忆还是动态记忆"""
        type_mapping = {
            "preference": "static",    # 用户偏好 → 静态记忆
            "decision": "static",      # 决策规则 → 静态记忆
            "knowledge": "dynamic",    # 知识片段 → 动态记忆
            "experience": "dynamic",   # 执行经验 → 动态记忆
        }
        return type_mapping.get(extracted_info["type"], "dynamic")

    # ===== 第四步:写入 =====
    def write_memory(self, extracted_info, memory_type):
        """写入对应类型的记忆存储"""
        if memory_type == "static":
            # 静态记忆:写入本地配置文件
            self.static_store.save(
                key=extracted_info["type"],
                value=extracted_info["content"],
                metadata={"updated_at": datetime.now().isoformat()}
            )
        else:
            # 动态记忆:Embedding → 向量数据库
            vector = self.llm.embed(extracted_info["content"])
            self.dynamic_store.save(
                vector=vector,
                content=extracted_info["content"],
                metadata={
                    "type": extracted_info["type"],
                    "created_at": datetime.now().isoformat(),
                    "confidence": extracted_info.get("confidence", 0.8)
                }
            )

    # ===== 完整链路 =====
    def process_turn(self, conversation_turn):
        """处理一轮对话的完整记忆写入链路"""
        # Step 1: 信息提取
        extracted = self.extract_key_info(conversation_turn)

        # Step 2: 价值评估
        is_valuable, reason = self.evaluate_value(extracted)
        if not is_valuable:
            return {"action": "skip", "reason": reason}

        # Step 3: 分类
        memory_type = self.classify_memory(extracted)

        # Step 4: 写入
        self.write_memory(extracted, memory_type)

        return {
            "action": "write",
            "type": memory_type,
            "content": extracted["content"],
            "reason": reason
        }

# ===== 使用示例 =====
trigger = MemoryWriteTrigger(llm, static_config, vector_db)

# 场景 1:用户表达偏好 → 写入静态记忆
result = trigger.process_turn("以后回答都用简洁的中文,不要用英文")
# → {"action": "write", "type": "static", "content": "用户偏好简洁中文回答"}

# 场景 2:任务经验 → 写入动态记忆
result = trigger.process_turn("用 pandas 读 CSV 遇到编码问题,指定 encoding='utf-8' 解决了")
# → {"action": "write", "type": "dynamic", "content": "CSV编码问题解决方案..."}

# 场景 3:简单闲聊 → 不触发写入
result = trigger.process_turn("你好,今天天气不错")
# → {"action": "skip", "reason": "简单闲聊,无长期价值"}
```

```java
import java.util.*;

public class MemoryWriteTrigger {
    private LLMInterface llm;
    private MemorySystem memory;
    private static final String[] TRIGGER_KEYWORDS = {"偏好", "喜欢", "讨厌", "规则", "记住", "别再"};
    private static final String[] VALUE_KEYWORDS = {"决策", "偏好", "规则", "约束", "失败", "错误", "经验"};

    public MemoryWriteTrigger(LLMInterface llm, MemorySystem memory) {
        this.llm = llm;
        this.memory = memory;
    }

    public boolean shouldWrite(String userInput, String agentResponse) {
        for (String kw : TRIGGER_KEYWORDS) {
            if (userInput.contains(kw)) return true;
        }
        String combined = userInput + agentResponse;
        for (String kw : VALUE_KEYWORDS) {
            if (combined.contains(kw)) return true;
        }
        if (agentResponse.contains("完成") || agentResponse.contains("成功")) return true;
        return false;
    }

    public void process(String userInput, String agentResponse) {
        if (!shouldWrite(userInput, agentResponse)) return;
        String prompt = "从以下对话中提取值得长期记住的信息:\n用户: " + userInput +
            "\n助手: " + agentResponse;
        String result = llm.generate(prompt);
        String type = classify(result);
        memory.saveToLongTerm(result, Map.of("type", type));
    }

    private String classify(String content) {
        String[] staticKws = {"偏好", "规则", "约束"};
        for (String kw : staticKws) {
            if (content.contains(kw)) return "static";
        }
        return "dynamic";
    }
}
```

✅ 面试要点

面试中回答"记忆写入机制"时,**重点强调筛选而非全量** 。链路是:对话→信息提取→价值评估→分类→写入。不是每轮都触发,只有"有长期参考价值"的信息才写入。简单闲聊不触发,偏好/规则写入静态记忆,经验/知识写入动态记忆。  
  
关联面试题 → Q11

## 7.11 记忆召回决策与上下文污染防控

记忆召回的核心问题不是"能不能找到",而是 **"该不该注入"** 。召回太多无关记忆,比没有记忆更危险--这就是 **上下文污染** 。

上下文污染就像往一杯清水里倒泥浆--信息越多,水质越差。精准的召回不是"把所有相关的都找出来",而是"只把最必要的放进去"。

### 召回决策机制:如何判断哪些记忆需要召回?

大模型判断哪些长期记忆需要召回,依赖三个核心维度的综合评分:

🎯 意图匹配

当前对话意图与记忆标签的 **语义相似度** 。  
  
如用户问"怎么处理 CSV 编码问题",与记忆标签"CSV编码"的相似度高,应召回。

⏰ 时间衰减

**越近期的记忆权重越高** 。  
  
时间衰减函数:weight × e^(-λ × Δt)  
λ 是衰减系数,Δt 是距今时间。3天前的经验比3个月前的更有参考价值。

📊 频率加权

**多次被召回验证有效的记忆权重更高** 。  
  
如果一条经验被召回了5次且每次都有帮助,说明它是高价值的。从未被召回的记忆权重低。

综合评分公式:

```
recall_score = intent_similarity × w1 + time_decay_weight × w2 + frequency_weight × w3

其中:
  intent_similarity  = cosine_similarity(query_embedding, memory_embedding)
  time_decay_weight  = e^(-λ × days_since_creation)
  frequency_weight   = log(1 + successful_recall_count)
  w1 + w2 + w3 = 1(权重归一化)
```

### 召回数量限制:不是越多越好

很多开发者认为"多召回一些总比漏掉好",但这恰恰是上下文污染的根源。

❌ 召回过多的三大危害

- **注意力稀释**:模型关注无关内容,忽略核心问题。就像人在嘈杂环境中听不清关键信息
- **指令冲突**:多条记忆互相矛盾。如一条说"偏好简洁回答",另一条说"上次用户要求详细分析"--模型该听谁的?
- **Token浪费**:无关记忆消耗宝贵的上下文窗口,挤占真正有用的信息空间

### 上下文污染防控策略

防控上下文污染需要四道防线:

**相关性阈值**

相似度低于 0.7 的记忆不召回。即使向量搜索返回了 20 条结果，只有相似度 ≥0.7 的才进入上下文。这过滤掉了"勉强相关"但实际无用的信息。阈值可根据场景微调：0.6 适合宽松场景，0.8 适合精准场景。

### 智能召回引擎代码示例

```python
class SmartRecallEngine:
    """智能召回引擎:精准召回 + 上下文污染防控"""

    def __init__(self, vector_db, llm_client, config=None):
        self.db = vector_db
        self.llm = llm_client
        self.config = config or {
            "max_recall_count": 5,          # 召回数量上限
            "similarity_threshold": 0.7,     # 相关性阈值
            "time_decay_lambda": 0.05,       # 时间衰减系数
            "weights": {                     # 评分权重
                "intent": 0.5,
                "time": 0.3,
                "frequency": 0.2
            },
            "priority_order": ["core", "recent_experience", "supplementary"]
        }
        self.recall_stats = {}  # 记忆召回统计

    # ===== 第一步:多维度评分 =====
    def compute_recall_scores(self, query_embedding, candidate_memories):
        """为每条候选记忆计算综合召回评分"""
        scores = []

        for memory in candidate_memories:
            # 意图匹配:语义相似度
            intent_score = cosine_similarity(
                query_embedding, memory["embedding"]
            )

            # 时间衰减:越近期权重越高
            days_since = (datetime.now() - memory["created_at"]).days
            time_score = math.exp(-self.config["time_decay_lambda"] * days_since)

            # 频率加权:多次验证有效的记忆权重更高
            mem_id = memory["id"]
            freq_score = math.log(1 + self.recall_stats.get(mem_id, {}).get("success_count", 0))

            # 综合评分
            w = self.config["weights"]
            total_score = (
                intent_score * w["intent"] +
                time_score * w["time"] +
                freq_score * w["frequency"]
            )

            scores.append({
                "memory": memory,
                "total_score": total_score,
                "intent_score": intent_score,
                "time_score": time_score,
                "freq_score": freq_score
            })

        return scores

    # ===== 第二步:污染防控过滤 =====
    def pollution_defense(self, scored_memories):
        """四道防线过滤,防止上下文污染"""

        # 防线 1:相关性阈值过滤
        filtered = [
            s for s in scored_memories
            if s["intent_score"] >= self.config["similarity_threshold"]
        ]

        # 防线 2:数量上限截断
        filtered.sort(key=lambda x: x["total_score"], reverse=True)
        filtered = filtered[:self.config["max_recall_count"]]

        # 防线 3:冲突检测
        filtered = self._resolve_conflicts(filtered)

        # 防线 4:优先级排序
        filtered = self._priority_sort(filtered)

        return filtered

    def _resolve_conflicts(self, scored_memories):
        """冲突检测:语义矛盾的记忆取最新的"""
        result = []
        used_indices = set()

        for i, m1 in enumerate(scored_memories):
            if i in used_indices:
                continue
            conflict_found = False

            for j, m2 in enumerate(scored_memories):
                if j in used_indices or j == i:
                    continue

                # 检测语义矛盾(简化:同类别但内容相反)
                if m1["memory"].get("category") == m2["memory"].get("category"):
                    # 同类记忆可能冲突,取时间更新的
                    if m2["memory"]["created_at"] > m1["memory"]["created_at"]:
                        result.append(m2)
                        used_indices.add(j)
                        conflict_found = True
                        break

            if not conflict_found:
                result.append(m1)
                used_indices.add(i)

        return result

    def _priority_sort(self, scored_memories):
        """优先级排序:核心指令 > 最近经验 > 补充信息"""
        priority_map = {"core": 0, "recent_experience": 1, "supplementary": 2}

        for m in scored_memories:
            cat = m["memory"].get("priority_category", "supplementary")
            m["priority_rank"] = priority_map.get(cat, 2)

        return sorted(scored_memories, key=lambda x: x["priority_rank"])

    # ===== 完整召回流程 =====
    def recall(self, query, task_complexity="normal"):
        """智能召回完整流程"""
        # Step 1: 向量检索候选记忆
        query_embedding = self.llm.embed(query)
        candidates = self.db.search(query_embedding, top_k=20)

        # Step 2: 多维度评分
        scored = self.compute_recall_scores(query_embedding, candidates)

        # Step 3: 动态调整召回上限
        max_count = self.config["max_recall_count"]
        if task_complexity == "simple":
            max_count = 3   # 简单问题召回更少
        elif task_complexity == "complex":
            max_count = 5   # 复杂问题允许更多

        self.config["max_recall_count"] = max_count

        # Step 4: 污染防控过滤
        final_memories = self.pollution_defense(scored)

        # Step 5: 更新召回统计
        for m in final_memories:
            mem_id = m["memory"]["id"]
            if mem_id not in self.recall_stats:
                self.recall_stats[mem_id] = {"success_count": 0, "total_count": 0}
            self.recall_stats[mem_id]["total_count"] += 1

        return final_memories

# ===== 使用示例 =====
engine = SmartRecallEngine(chroma_db, llm)

# 简单问题:召回 ≤3 条
results = engine.recall("今天有什么日程?", task_complexity="simple")
# → 只返回最相关的 2-3 条近期日程记忆

# 复杂问题:召回 ≤5 条
results = engine.recall("分析上个季度的销售趋势并给出优化建议", task_complexity="complex")
# → 返回最多 5 条:1条核心指令 + 2条最近经验 + 2条补充知识
```

```java
import java.util.*;
import java.util.stream.Collectors;

public class SmartRecallEngine {
    private MemorySystem memory;
    private int maxRecall = 5;
    private double similarityThreshold = 0.7;

    public SmartRecallEngine(MemorySystem memory) {
        this.memory = memory;
    }

    // 三维度评分召回
    public List<ScoredMemory> recall(String userInput) {
        // 1. 向量检索候选
        List<Memory> candidates = memory.retrieveFromLongTerm(userInput, maxRecall * 2);

        // 2. 评分
        List<ScoredMemory> scored = candidates.stream()
            .map(mem -> new ScoredMemory(mem, score(mem, userInput)))
            .collect(Collectors.toList());

        // 3. 排序+截断
        scored.sort((a, b) -> Double.compare(b.score, a.score));
        if (scored.size() > maxRecall) scored = scored.subList(0, maxRecall);

        // 4. 相关性阈值过滤
        return scored.stream()
            .filter(s -> s.memory.similarity >= similarityThreshold)
            .collect(Collectors.toList());
    }

    private double score(Memory mem, String query) {
        double intentScore = mem.similarity;
        double timeDecay = timeDecay(mem.metadata.get("created_at"));
        double frequency = Math.log10(1 + 1);
        return intentScore * 0.6 + timeDecay * 0.3 + frequency * 0.1;
    }

    private double timeDecay(String createdAt) {
        if (createdAt == null) return 0.5;
        long days = (System.currentTimeMillis() - java.time.Instant.parse(createdAt).toEpochMilli()) / 86400000;
        return Math.exp(-days / 30.0);
    }

    static class ScoredMemory {
        Memory memory;
        double score;
        ScoredMemory(Memory m, double s) { memory = m; score = s; }
    }
}
```

✅ 面试要点

面试中回答"记忆召回策略"时,**先谈召回决策再谈污染防控** 。召回决策靠三维度评分(意图匹配×时间衰减×频率加权),污染防控靠四道防线(数量上限≤5、相关性阈值≥0.7、冲突检测取最新、优先级排序核心>经验>补充)。不要只说"用向量搜索找相关记忆"--那只是第一步,真正的难点是防控上下文污染。  
  
关联面试题 → Q12

## 7.12 Prompt 工程:静态框架与动态组装

面试追问:**"动态 Prompt 和静态 Prompt 有什么区别?Agent 每轮对话开始时,上下文是如何动态组装的?"** 上一节讲了记忆的召回决策,这一节讲召回的结果怎么 **组装进 Prompt** --以及哪些部分永远不动(静态),哪些每轮都变(动态)。

把 Prompt 想象成一栋建筑:**静态部分是地基和框架** (角色定义、安全规则、工具列表)--不会随对话变化;**动态部分是家具和装饰** (记忆片段、对话历史、当前任务)--每轮都换。地基不稳,房子会塌;家具不换,住着不舒服。

### 静态 Prompt:不随对话变化的"固定框架"

静态 Prompt 包含 **在所有对话中都相同** 的内容,是 Agent 的"宪法":

🔒 静态 Prompt 的四个组成部分

- **角色定义**:"你是一个专业的代码审查专家"--定义 Agent 身份
- **安全规则**:"不要泄露用户隐私、不要执行危险命令"--行为边界
- **输出格式约束**:"回答格式:风险等级→问题→修复建议"--控制输出
- **工具/Skill 描述**:Function Calling Schema + Skill 触发词列表--Agent 的"能力菜单"

📌 静态 Prompt 的三个特点

- **不变性**:同一个会话内,内容完全不变(除非用户明确修改偏好)
- **最高优先级**:System Prompt 具有最高权重,模型始终遵循
- **缓存友好**:因为不变,放在 Prompt 前缀处可100%命中 Prompt Cache

在 OpenClaw 等框架中,静态 Prompt 就是从 `SOUL.md`(角色)、`AGENTS.md`(规则)和 `<available_skills>`(Skill列表)读取的内容,注入为 System Prompt 的一部分。这部分 **每次请求都一样**,所以是最容易命中缓存的部分。

### 动态 Prompt:每轮对话变化的"活的内容"

动态 Prompt 包含 **根据当前对话上下文实时变化** 的内容:

🔄 动态 Prompt 的三个来源

- **长期记忆召回**:根据当前意图检索的5条相关记忆
- **对话历史**:累积的多轮交互记录(每轮增加)
- **当前任务上下文**:用户刚输入的指令 + 工具返回结果

⚡ 动态内容的变化频率

- **慢变化**:Skill完整指令(只在触发时加载)、静态记忆偏好(很少更新)
- **中变化**:长期记忆召回片段(每几轮可能换一批)
- **快变化**:对话历史和工具结果(每轮必变)

⚠️ 动态内容的缓存特征

- **慢变化**:多轮后可能命中缓存
- **中变化**:难命中,但可控制注入量
- **快变化**:完全不命中缓存

### 每轮对话的完整 Prompt 组装流程

每轮对话开始时,Agent 需要把静态和动态内容 **按顺序组装** 成完整 Prompt。顺序很重要--因为缓存是前缀匹配,固定部分必须放最前面:

```mermaid
flowchart TD
    static(["Layer 1：静态框架<br/>🔒 System Prompt<br/>🔒 工具 Schema<br/>🔒 Skill 触发词"])
    memory["Layer 2：记忆注入<br/>⚠️ 长期记忆召回<br/>⚠️ Skill 完整指令<br/>⚠️ 静态记忆偏好"]
    history["Layer 3：对话历史<br/>🔄 多轮交互记录<br/>🔄 工具返回结果"]
    current(["Layer 4：当前请求<br/>📝 用户输入"])

    static -->|100% 缓存命中| memory
    memory -->|部分命中| history
    history -->|旧部分可缓存| current
```

```python
class PromptAssembler:
    """每轮对话的 Prompt 动态组装引擎"""

    def __init__(self, system_prompt, tool_schemas, skill_triggers,
                 memory_engine, chat_history_manager):
        # Layer 1: 静态层(整个会话不变)
        self.static_prefix = f"{system_prompt}\n\n{tool_schemas}\n\n{skill_triggers}"
        self.memory_engine = memory_engine
        self.history_manager = chat_history_manager

    def assemble(self, user_input, intent=None):
        """组装当前轮次的完整 Prompt"""
        messages = []

        # ===== Layer 1: 静态框架 =====
        # System Prompt + 工具Schema + Skill触发词
        # 每次相同 → 100%命中缓存
        messages.append({"role": "system", "content": self.static_prefix})

        # ===== Layer 2: 记忆注入 =====
        # 根据当前意图召回长期记忆
        # 只注入与当前任务相关的 ≤5 条记忆
        if intent:
            recalled = self.memory_engine.recall(
                query=intent, top_k=5, threshold=0.7
            )
            if recalled:
                memory_block = "# Relevant Memory\n" + "\n".join(recalled)
                messages.append({"role": "system", "content": memory_block})

        # ===== Layer 3: 对话历史 =====
        # 如果历史过长,先压缩再注入
        history = self.history_manager.get_history(max_tokens=50000)
        for msg in history:
            messages.append(msg)

        # ===== Layer 4: 当前请求 =====
        messages.append({"role": "user", "content": user_input})

        return messages

# 使用示例
assembler = PromptAssembler(
    system_prompt="你是代码审查专家...",
    tool_schemas=json.dumps(tool_definitions),
    skill_triggers="...",
    memory_engine=vector_db,
    chat_history_manager=history_mgr
)

# 每轮调用
messages = assembler.assemble("帮我审查这段代码", intent="代码审查")
# → [system(fixed), system(memory), ...history..., user(current)]
```

```java
import java.util.*;

public class PromptAssembler {
    private String staticPrefix;
    private MemorySystem memoryEngine;
    private HistoryManager historyManager;

    public PromptAssembler(String systemPrompt, String toolSchemas,
            String skillTriggers, MemorySystem memEngine, HistoryManager histMgr) {
        // Layer 1: 静态层(整个会话不变)
        this.staticPrefix = systemPrompt + "\n\n" + toolSchemas + "\n\n" + skillTriggers;
        this.memoryEngine = memEngine;
        this.historyManager = histMgr;
    }

    public List<ChatMessage> assemble(String userInput, String intent) {
        List<ChatMessage> messages = new ArrayList<>();

        // ===== Layer 1: 静态框架 =====
        messages.add(new ChatMessage("system", staticPrefix));

        // ===== Layer 2: 记忆注入 =====
        if (intent != null && !intent.isEmpty()) {
            List<Memory> recalled = memoryEngine.retrieveFromLongTerm(intent, 5);
            if (!recalled.isEmpty()) {
                StringBuilder memoryBlock = new StringBuilder("# Relevant Memory\n");
                for (Memory r : recalled) {
                    memoryBlock.append(r.text).append("\n");
                }
                messages.add(new ChatMessage("system", memoryBlock.toString()));
            }
        }

        // ===== Layer 3: 对话历史 =====
        List<ChatMessage> history = historyManager.getHistory(50000);
        messages.addAll(history);

        // ===== Layer 4: 当前请求 =====
        messages.add(new ChatMessage("user", userInput));

        return messages;
    }

    static class ChatMessage {
        String role; String content;
        ChatMessage(String r, String c) { role = r; content = c; }
    }
}
```

✅ 面试要点

回答"动态Prompt和静态Prompt的区别"时,**先定义再对比**:  
  
**静态Prompt** = System Prompt(角色+规则+工具Schema+Skill触发词),整个会话不变,放Prompt最前面,100%命中缓存。  
**动态Prompt** = 记忆召回片段 + Skill完整指令 + 对话历史 + 用户当前输入,每轮都变,放Prompt后面,按变化频率分层。  
  
**组装策略**:固定→半固定→动态→当前请求,四层叠放。核心原则:**不变的放前面最大化缓存,变化的放后面最小化缓存失效** 。  
  
关联面试题 → Q11(动态vs静态Prompt)、Q12(缓存命中设计)  
关联章节 → 1.1.6(上下文窗口Token经济学)、第6章 5.13(Token Budget)

## 7.13 多轮对话状态爆炸与完整解决方案

面试追问:**"多轮对话Agent,怎么解决状态爆炸、上下文溢出?"** 前面5.3~5.11分别讲了压缩、治理、召回防控,但面试需要的是 **一个完整的系统级解决方案** --怎么把这些策略串起来?这一节给你一个全景框架。

状态爆炸不是某一个环节的问题,而是 **整个系统的压力累积** 。就像水管爆裂--不是某一个接头坏了,而是整条管路压力超标。解决方案不是"堵一个洞",而是"设计一套泄压系统"。

### 什么是"状态爆炸"?为什么多轮对话会导致这个问题?

单轮对话很简单:用户问→模型答→结束。但多轮对话Agent中,**状态会从线性增长变为指数增长**:

💥 三种状态爆炸模式

- **对话历史膨胀**:每轮新增 ~1000-3000 Token,10轮就是 10K-30K,50轮可能50K-150K--线性增长但速度很快
- **工具调用结果嵌套**:一个工具返回3K Token,模型基于结果再调2个工具,每个又返回2K--嵌套增长呈 **树状展开**
- **推理路径分叉**:ToT/Reflexion模式中,每条路径各自累积上下文,多条路径并行时Token消耗是 **倍数增长**

📉 状态爆炸的四大危害

- **上下文溢出**:总Token超过窗口128K,直接截断丢失关键信息
- **注意力稀释**:模型在100K上下文中"迷失",重要信息被淹没(Lost in the Middle)
- **成本爆炸**:每轮都发50K+上下文给API,20轮就是$1+的账单
- **行为漂移**:长上下文导致模型偏离原始指令(Context Rot)

### 完整解决方案:四层泄压体系

解决状态爆炸不是单一策略,而是 **四层递进的泄压体系** --从预防到压缩到淘汰到兜底:

```mermaid
flowchart TD
    layer1(["Layer 1：预防<br/>预算控制 + JIT 原则"])
    layer2["Layer 2：压缩<br/>语义保护型压缩"]
    layer3["Layer 3：淘汰<br/>记忆治理 + 上下文裁剪"]
    layer4(["Layer 4：兜底<br/>紧急压缩 + 降级回答"])

    layer1 -->|超阈值触发| layer2
    layer2 -->|压缩后仍超| layer3
    layer3 -->|淘汰后仍超| layer4
```

🛡️ Layer 1: 预防--不让压力累积

- **Token Budget**:设定全局上限(如20万Token),实时累加,超预算立即停止(详见第6章 5.13节)
- **JIT召回原则**:只检索当前步骤需要的记忆,不提前加载全量(详见6.8节)
- **输出长度约束**:要求模型"只输出关键结论"而非长篇大论,减少输出Token
- **工具结果精简**:工具返回后先做格式化过滤(只保留关键行),不原样塞入上下文

📦 Layer 2: 压缩--在信息完整的前提下缩减体积

- **语义保护型压缩**:锁定System Prompt+原始问题,保护行动-结果对完整性,只压缩中间推理(详见6.5节)
- **三层压缩触发**:主动压缩(80%阈值)→后台压缩(60%)→反应式压缩(413状态码触发紧急压缩)
- **增量压缩**:只压缩"上次压缩后新增"的部分,避免全量重复压缩(详见6.12节)
- **对话历史摘要**:旧对话压缩为摘要存入长期记忆,上下文中只保留摘要和最近3轮原文

🗑️ Layer 3: 淘汰--扔掉不再需要的

- **记忆淘汰策略**:时效淘汰(过期记忆清理)+容量淘汰(超上限淘汰最低价值)+质量淘汰(从未被召回的记忆降优先级)(详见6.8节)
- **召回数量硬限制**:每次召回≤5条,简单问题≤3条,宁可少召回也不多注入噪音
- **工具结果裁剪**:长输出只保留Top-K关键行,命令输出只保留最后20行
- **淘汰前归档**:淘汰的记忆做最终摘要存入"归档层",彻底删除前保留摘要

🚨 Layer 4: 兜底--当所有策略都不够时

- **紧急压缩(413反应式)**:上下文超限导致API返回413状态码时,立即触发最激进压缩--只保留System Prompt + 最近1轮 + 任务摘要
- **降级回答**:压缩后仍然超限,告诉用户"当前对话过长,建议开启新会话"
- **自动会话切分**:超过阈值(如50轮)后自动将当前对话摘要存入长期记忆,开启新会话继续
- **人工介入**:预算超限+压缩失败+降级回答后,通知用户人工决策

```python
class StateOverflowGuard:
    """多轮对话状态爆炸的完整解决方案:四层泄压体系"""

    def __init__(self, token_budget=200000, context_window=128000):
        self.token_budget = token_budget      # 全局Token预算
        self.context_window = context_window  # 上下文窗口大小
        self.current_tokens = 0               # 当前累计Token
        self.compressor = SemanticCompressor() # 语义保护型压缩器
        self.memory_governor = MemoryGovernor() # 记忆治理引擎

    # ===== Layer 1: 预防 =====
    def check_budget(self, new_tokens):
        """预算检查:预防状态累积"""
        self.current_tokens += new_tokens
        if self.current_tokens > self.token_budget:
            raise BudgetExceededError(
                f"Token预算耗尽: {self.current_tokens}/{self.token_budget}"+
                "建议开启新会话或人工介入"
            )
        # JIT召回:只检索当前需要的记忆
        # 输出约束:限制模型输出长度
        # 工具精简:过滤工具返回结果
        return True

    # ===== Layer 2: 压缩 =====
    def compress_if_needed(self, messages):
        """压缩检查:超80%阈值触发语义保护型压缩"""
        total = count_tokens(messages)
        threshold = self.context_window * 0.8  # 80%阈值

        if total > threshold:
            # 语义保护型压缩:
            # 锁定层(System Prompt+原始问题) → 不压缩
            # 压缩层(中间推理步骤) → 摘要化
            # 保留层(最近3轮) → 原样保留
            compressed = self.compressor.compress(messages)
            return compressed
        return messages

    # ===== Layer 3: 淘汰 =====
    def evict_if_needed(self, messages):
        """淘汰检查:压缩后仍超阈值时淘汰低价值内容"""
        total = count_tokens(messages)
        threshold = self.context_window * 0.6  # 60%阈值

        if total > threshold:
            # 淘汰策略:时效淘汰 + 容量淘汰 + 质量淘汰
            # 召回限制:每次≤5条记忆
            # 工具裁剪:只保留关键行
            # 淘汰前归档:做最终摘要存入长期记忆
            evicted = self.memory_governor.evict(messages)
            return evicted
        return messages

    # ===== Layer 4: 兜底 =====
    def emergency_handler(self, error):
        """紧急兜底:413状态码或预算超限"""
        if isinstance(error, ContextOverflowError):
            # 紧急压缩:只保留System Prompt + 最近1轮 + 摘要
            return self.compressor.emergency_compress()
        elif isinstance(error, BudgetExceededError):
            # 降级回答 + 自动会话切分 + 人工介入
            return {
                "action": "degrade",
                "message": "对话过长,建议开启新会话",
                "summary": self.memory_governor.archive_session()
            }

    # ===== 完整流程 =====
    def process_turn(self, messages, new_tokens):
        """每轮对话的状态管理完整流程"""
        try:
            # Layer 1: 预防(预算检查)
            self.check_budget(new_tokens)

            # Layer 2: 压缩(超80%触发)
            messages = self.compress_if_needed(messages)

            # Layer 3: 淘汰(超60%触发)
            messages = self.evict_if_needed(messages)

            return messages
        except (ContextOverflowError, BudgetExceededError) as e:
            # Layer 4: 兜底(紧急处理)
            return self.emergency_handler(e)
```

```java
import java.util.*;

public class StateOverflowGuard {
    private int tokenBudget;
    private int contextWindow;
    private int currentTokens = 0;
    private SemanticCompressor compressor;
    private MemoryGovernor memoryGovernor;

    public StateOverflowGuard(int tokenBudget, int contextWindow) {
        this.tokenBudget = tokenBudget;
        this.contextWindow = contextWindow;
        this.compressor = new SemanticCompressor();
        this.memoryGovernor = new MemoryGovernor(new MemorySystem());
    }

    // ===== Layer 1: 预防 =====
    public boolean checkBudget(int newTokens) throws BudgetExceededException {
        currentTokens += newTokens;
        if (currentTokens > tokenBudget) {
            throw new BudgetExceededException(
                "Token预算耗尽: " + currentTokens + "/" + tokenBudget + "建议开启新会话");
        }
        return true;
    }

    // ===== Layer 2: 压缩 =====
    public List<Message> compressIfNeeded(List<Message> messages) {
        int total = countTokens(messages);
        int threshold = (int) (contextWindow * 0.8);
        if (total > threshold) {
            return compressor.compress(messages);
        }
        return messages;
    }

    // ===== Layer 3: 淘汰 =====
    public List<Message> evictIfNeeded(List<Message> messages) {
        int total = countTokens(messages);
        int threshold = (int) (contextWindow * 0.6);
        if (total > threshold) {
            return memoryGovernor.evictMessages(messages);
        }
        return messages;
    }

    // ===== Layer 4: 兜底 =====
    public Object emergencyHandler(Exception error) {
        if (error instanceof ContextOverflowException) {
            return compressor.emergencyCompress();
        } else if (error instanceof BudgetExceededException) {
            Map result = new HashMap<>();
            result.put("action", "degrade");
            result.put("message", "对话过长,建议开启新会话");
            result.put("summary", memoryGovernor.archiveSession());
            return result;
        }
        return null;
    }

    // ===== 完整流程 =====
    public Object processTurn(List<Message> messages, int newTokens) {
        try {
            checkBudget(newTokens);
            messages = compressIfNeeded(messages);
            messages = evictIfNeeded(messages);
            return messages;
        } catch (Exception e) {
            return emergencyHandler(e);
        }
    }

    private int countTokens(List<Message> messages) {
        int total = 0;
        for (Message m : messages) total += m.content.length() / 4;
        return total;
    }
}
```

✅ 面试要点:四层泄压体系答题模板

面试回答"多轮对话状态爆炸"时,**不要只说"压缩上下文"**,要给系统级方案:  
  
**1 先定义问题** --多轮对话中状态从线性增长变为树状展开(工具嵌套)和倍数增长(推理分叉),导致上下文溢出、注意力稀释、成本爆炸和行为漂移。  
  
**2 再给方案框架** --四层泄压体系递进式处理:  
Layer 1 预防:Token Budget全局预算 + JIT召回原则 + 输出长度约束 + 工具结果精简  
Layer 2 压缩:语义保护型压缩(锁定System Prompt和行动-结果对)+ 三层触发机制  
Layer 3 淘汰:记忆治理策略 + 召回硬限制≤5条 + 工具结果裁剪 + 淘汰前归档  
Layer 4 兜底:紧急压缩(413)+ 降级回答 + 自动会话切分 + 人工介入  
  
**3 最后强调** --不是某一层单独起作用,而是四层递进。预防失败→压缩兜住,压缩不够→淘汰兜住,淘汰也不够→紧急兜底。  
  
关联面试题 → Q23(状态爆炸)  
关联章节 → 第6章 5.13(Token Budget)、6.3(短期记忆管理)、6.5(上下文压缩)、6.8(记忆治理)、6.11(召回防控)、6.12(生产级压缩系统)

## 7.14 工程深度:生产级上下文压缩系统

4.5 节介绍了上下文压缩的概念,但生产级系统远比概念复杂:什么时候压缩?用什么策略压缩?压缩后如何避免频繁重复压缩?压缩失败怎么办?本节基于 WaLiCode 项目的 contextCompressor.ts 和 ChatContextManager.ts 真实实现,讲解生产级上下文压缩系统的六大设计。

### 7.14.1 轮次分割算法

压缩的第一步是理解对话的结构。对话不是扁平的消息列表,而是由多个"轮次"组成--每个轮次以 user message 开始,包含后续的所有 assistant/tool 消息。WaLiCode 的 splitIntoRounds 算法实现了这个分割:

```python
from dataclasses import dataclass


@dataclass
class ConversationRound:
    start_index: int
    end_index: int
    messages: list
    token_count: int


def split_into_rounds(messages):
    rounds = []
    current_round = None

    for i, msg in enumerate(messages):
        # user message 开始新轮次
        if msg.role == "user":
            # 检查是否是 inline tool_result（Anthropic 格式中的 user 消息包含 tool_result）
            is_inline_tool_result = (
                isinstance(msg.content, list)
                and any(c.type == "tool_result" for c in msg.content)
            )

            if not is_inline_tool_result and current_round:
                # 结束上一轮
                rounds.append(current_round)
                current_round = None

            if not current_round:
                current_round = ConversationRound(
                    start_index=i,
                    end_index=i,
                    messages=[msg],
                    token_count=estimate_message_tokens(msg),
                )
                continue

        # 继续当前轮次
        if current_round:
            current_round.end_index = i
            current_round.messages.append(msg)
            current_round.token_count += estimate_message_tokens(msg)
        else:
            # 开头的 system/assistant 消息
            current_round = ConversationRound(
                start_index=i,
                end_index=i,
                messages=[msg],
                token_count=estimate_message_tokens(msg),
            )

    if current_round:
        rounds.append(current_round)
    return rounds
```

关键细节:**inline tool\_result 不开新轮次** 。Anthropic 格式中,工具结果以 `{ role: 'user', content: [{ type: 'tool_result', ... }] }` 形式出现。如果把它当新轮次,会把一个完整的"AI 调工具→获取结果→继续推理"轮次错误地拆成两半。

### 7.14.2 三种压缩触发模式

什么时候该压缩?WaLiCode 设计了三种触发模式,形成三层防线:

| 模式 | 触发条件 | 执行方式 | 阻塞对话 | 压缩力度 |
| --- | --- | --- | --- | --- |
| **主动压缩** | token 占比 > 80% | 同步执行 | 是(短暂) | 中等(保留近期 3-5 轮) |
| **后台压缩** | token 占比 > 60% | 异步执行 | 否 | 中等 |
| **反应式压缩** | API 返回 413 | 同步紧急执行 | 是 | 激进(只保留 1-2 轮) |

```mermaid
flowchart TD
    check(["每轮结束检查"])
    n80{"token 占比超过 80%？"}
    n60{"token 占比超过 60%？"}
    active["主动压缩<br/>（同步，保留 3-5 轮）"]
    bg["后台压缩<br/>（异步，不阻塞）"]
    cont(["继续对话"])
    err413{"收到 413 错误？"}
    reactive["反应式压缩<br/>（紧急，保留 1-2 轮）"]

    check --> n80
    n80 -->|是| active
    n80 -->|否| n60
    n60 -->|是| bg
    n60 -->|否| cont
    active --> cont
    bg --> cont
    err413 -->|是| reactive
    reactive --> cont
```

### 7.14.3 AI 摘要 vs 规则摘要

压缩的核心是生成摘要。WaLiCode 支持两种摘要方式:

**AI 摘要(generateAiSummary)**:用专门的压缩 Prompt 让 AI 生成 500 字以内的摘要,保留:用户意图、文件操作、错误信息与解决方案、关键决策、当前进度。质量高但消耗 token。

**规则摘要(generateRuleSummary)**:纯规则提取关键信息,不调 AI。质量低但零成本、零延迟。

```python
// AI 摘要的 System Prompt
const COMPRESSION_SYSTEM_PROMPT = `你是一个对话压缩器。将长对话压缩为 500 字以内的摘要。
必须保留:
1. 用户的原始意图和需求
2. 已执行的关键文件操作(创建/修改/删除)
3. 遇到的错误和解决方案
4. 做出的重要决策
5. 当前进度和下一步计划
可以省略:
- 工具调用的详细参数
- AI 的推理过程
- 重复的失败尝试`;

async function generateAiSummary(messages: ClaudeMessage[]): Promise<string> {
  const conversationText = messages.map(msg => {
    const content = typeof msg.content === 'string'
      ? msg.content : JSON.stringify(msg.content);
    const label = msg.role === 'user' ? '👤 用户'
      : msg.role === 'assistant' ? '🤖 助手'
      : msg.role === 'tool' ? '🔧 工具' : '📋 系统';
    // 截断过长内容(避免压缩本身消耗太多 token)
    const truncated = content.length > 2000
      ? content.slice(0, 2000) + '\n... (已截断)' : content;
    return `${label}:\n${truncated}`;
  }).join('\n\n---\n\n');

  try {
    let fullResponse = '';
    for await (const event of ai.stream([
      { role: 'user', content: COMPRESSION_SYSTEM_PROMPT },
      { role: 'user', content: `请压缩以下对话历史:\n\n${conversationText}` },
    ], undefined, undefined, undefined, { disableTools: true })) {
      if (event.type === 'text') fullResponse += event.content || '';
    }
    return fullResponse || generateRuleSummary(messages);
  } catch (err) {
    // 降级为规则摘要
    return generateRuleSummary(messages);
  }
}
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

        // Python: // AI 摘要的 System Prompt
        // Python: const COMPRESSION_SYSTEM_PROMPT = `你是一个对话压缩器。将长对话压缩为 500 字以内的摘要。
        // Python: 必须保留:
        // Python: 1. 用户的原始意图和需求
        // Python: 2. 已执行的关键文件操作(创建/修改/删除)
        // Python: 3. 遇到的错误和解决方案
        // Python: 4. 做出的重要决策
        // Python: 5. 当前进度和下一步计划
        // Python: 可以省略:
        // Python: - 工具调用的详细参数
        // Python: - AI 的推理过程
        // Python: - 重复的失败尝试`;

        // Python: async function generateAiSummary(messages: ClaudeMessage[]): Promise<string> {
        // Python: const conversationText = messages.map(msg => {
        // Python: const content = typeof msg.content === 'string'
        // Python: ? msg.content : JSON.stringify(msg.content);
        // Python: const label = msg.role === 'user' ? '👤 用户'
        // Python: : msg.role === 'assistant' ? '🤖 助手'
        // Python: : msg.role === 'tool' ? '🔧 工具' : '📋 系统';
        // Python: // 截断过长内容(避免压缩本身消耗太多 token)
        // Python: const truncated = content.length > 2000
        // Python: ? content.slice(0, 2000) + '\n... (已截断)' : content;
        return `${label}:\n${truncated}`;;
        // Python: }).join('\n\n---\n\n');

        // Python: try {
        // Python: let fullResponse = '';
        // Python: for await (const event of ai.stream([
        // Python: { role: 'user', content: COMPRESSION_SYSTEM_PROMPT },
        // Python: { role: 'user', content: `请压缩以下对话历史:\n\n${conversationText}` },
        // Python: ], undefined, undefined, undefined, { disableTools: true })) {
        // Python: if (event.type === 'text') fullResponse += event.content || '';
        // Python: }
        return fullResponse || generateRuleSummary(messages);;
        // Python: } catch (err) {
        // Python: // 降级为规则摘要
        return generateRuleSummary(messages);;
        // Python: }
        // Python: }
}
```

**降级策略**:AI 摘要失败(API 错误、超时、返回空)时自动降级为规则摘要。为什么不直接报错?因为压缩是基础设施--如果压缩本身都能失败,那对话就没法继续了。规则摘要虽然质量低,但至少保留了基本信息,让对话能继续。

### 7.14.4 增量压缩

问题:如果每次 token 超过 80% 就压缩,压缩后降到 50%,用户继续对话又涨到 80%,又要压缩......这会导致频繁压缩,每次压缩都消耗 token(AI 摘要本身也要花 token)。

WaLiCode 的解决方案:**增量压缩阈值** --只有当 token 再次上升到上次压缩水平的 80% 时才再次压缩。

```python
class ContextCompressor {
  private lastCompressTokenLevel: number = 0; // 上次压缩时的 token 水平

  shouldCompress(currentTokens: number, maxTokens: number): boolean {
    const ratio = currentTokens / maxTokens;

    // 首次压缩:80% 阈值
    if (this.lastCompressTokenLevel === 0) {
      return ratio >= 0.8;
    }

    // 后续压缩:必须超过上次压缩水平的 80%
    // 例如:上次在 80000 token 时压缩,这次必须到 80000 * 0.8 = 64000 才再压缩
    // 但由于压缩后降到了 ~50000,用户需要再聊 14000 token 才触发
    const threshold = this.lastCompressTokenLevel * 0.8;
    return currentTokens >= threshold;
  }

  async compress(messages: ClaudeMessage[], maxTokens: number) {
    const summary = await generateAiSummary(messages);
    this.lastCompressTokenLevel = countTokens(messages);
    return this.applySummary(messages, summary);
  }
}
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

public class ContextCompressor {
        // Python: private lastCompressTokenLevel: number = 0; // 上次压缩时的 token 水平

        // Python: shouldCompress(currentTokens: number, maxTokens: number): boolean {
        // Python: const ratio = currentTokens / maxTokens;

        // Python: // 首次压缩:80% 阈值
        // Python: if (this.lastCompressTokenLevel === 0) {
        return ratio >= 0.8;;
        // Python: }

        // Python: // 后续压缩:必须超过上次压缩水平的 80%
        // Python: // 例如:上次在 80000 token 时压缩,这次必须到 80000 * 0.8 = 64000 才再压缩
        // Python: // 但由于压缩后降到了 ~50000,用户需要再聊 14000 token 才触发
        // Python: const threshold = this.lastCompressTokenLevel * 0.8;
        return currentTokens >= threshold;;
        // Python: }

        // Python: async compress(messages: ClaudeMessage[], maxTokens: number) {
        // Python: const summary = await generateAiSummary(messages);
        // Python: this.lastCompressTokenLevel = countTokens(messages);
        return this.applySummary(messages, summary);;
        // Python: }
        // Python: }
    }
}
```

### 7.14.5 Provider/Reducer 可插拔架构

WaLiCode 的上下文管理采用 **Provider/Reducer 可插拔架构**,这是生产级系统与 Demo 级系统的核心区别:

**Provider 模式**:可插拔的上下文来源,每个 Provider 负责一种类型的上下文。

```python
interface ContextProvider {
  name: string;
  provide(): MessageContext[];
}

// 文件上下文:当前打开的文件、最近修改的文件
class FileProvider implements ContextProvider {
  name = 'FileProvider';
  provide(): MessageContext[] {
    return openFiles.map(f => ({
      role: 'system',
      content: `当前文件: ${f.path}\n${f.content.slice(0, 2000)}`,
      priority: MessagePriority.High,
    }));
  }
}

// 任务上下文:当前任务的目标和进度
class TaskProvider implements ContextProvider {
  name = 'TaskProvider';
  provide(): MessageContext[] {
    return [{
      role: 'system',
      content: `当前任务: ${currentTask}`,
      priority: MessagePriority.Critical,
    }];
  }
}

// 里程碑上下文:关键决策记录
class MilestoneProvider implements ContextProvider {
  name = 'MilestoneProvider';
  provide(): MessageContext[] {
    return milestones.map(m => ({
      role: 'system',
      content: `[${m.type}] ${m.summary}`,
      priority: MessagePriority.High,
    }));
  }
}
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

        // Python: interface ContextProvider {
        // Python: name: string;
        // Python: provide(): MessageContext[];
        // Python: }

        // Python: // 文件上下文:当前打开的文件、最近修改的文件
public class FileProvider {
        // Python: name = 'FileProvider';
        // Python: provide(): MessageContext[] {
        return openFiles.map(f => ({;
        // Python: role: 'system',
        // Python: content: `当前文件: ${f.path}\n${f.content.slice(0, 2000)}`,
        // Python: priority: MessagePriority.High,
        // Python: }));
        // Python: }
        // Python: }

        // Python: // 任务上下文:当前任务的目标和进度
public class TaskProvider {
        // Python: name = 'TaskProvider';
        // Python: provide(): MessageContext[] {
        return [{;
        // Python: role: 'system',
        // Python: content: `当前任务: ${currentTask}`,
        // Python: priority: MessagePriority.Critical,
        // Python: }];
        // Python: }
        // Python: }

        // Python: // 里程碑上下文:关键决策记录
public class MilestoneProvider {
        // Python: name = 'MilestoneProvider';
        // Python: provide(): MessageContext[] {
        return milestones.map(m => ({;
        // Python: role: 'system',
        // Python: content: `[${m.type}] ${m.summary}`,
        // Python: priority: MessagePriority.High,
        // Python: }));
        // Python: }
        // Python: }
    }
}
```

**Reducer 模式**:可插拔的裁剪策略,按不同策略裁剪消息。

```python
interface MessageReducer {
  name: string;
  reduce(messages: MessageContext[], maxTokens: number): MessageContext[];
}

class PriorityReducer implements MessageReducer {
  name = 'PriorityReducer';

  reduce(messages: MessageContext[], maxTokens: number): MessageContext[] {
    // 第一轮:Critical 和 High 无条件保留
    // 第二轮:按优先级从高到低,在预算内逐条追加
    // 第三轮:按时间排序输出
    const result: MessageContext[] = [];
    let usedChars = 0;
    const maxChars = maxTokens * 4; // ~4 chars/token

    // Critical + High 无条件保留
    for (const msg of messages) {
      if (msg.priority === MessagePriority.Critical
        || msg.priority === MessagePriority.High) {
        result.push(msg);
        usedChars += msg.content.length;
      }
    }

    // 按优先级填充剩余预算
    for (const priority of [MessagePriority.Medium, MessagePriority.Low]) {
      for (const msg of messages) {
        if (msg.priority !== priority || result.includes(msg)) continue;
        if (usedChars + msg.content.length > maxChars) continue;
        result.push(msg);
        usedChars += msg.content.length;
      }
    }

    // 按时间排序
    return result.sort((a, b) => a.timestamp - b.timestamp);
  }
}
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

        // Python: interface MessageReducer {
        // Python: name: string;
        // Python: reduce(messages: MessageContext[], maxTokens: number): MessageContext[];
        // Python: }

public class PriorityReducer {
        // Python: name = 'PriorityReducer';

        // Python: reduce(messages: MessageContext[], maxTokens: number): MessageContext[] {
        // Python: // 第一轮:Critical 和 High 无条件保留
        // Python: // 第二轮:按优先级从高到低,在预算内逐条追加
        // Python: // 第三轮:按时间排序输出
        // Python: const result: MessageContext[] = [];
        // Python: let usedChars = 0;
        // Python: const maxChars = maxTokens * 4; // ~4 chars/token

        // Python: // Critical + High 无条件保留
        // Python: for (const msg of messages) {
        // Python: if (msg.priority === MessagePriority.Critical
        // Python: || msg.priority === MessagePriority.High) {
        // Python: result.push(msg);
        // Python: usedChars += msg.content.length;
        // Python: }
        // Python: }

        // Python: // 按优先级填充剩余预算
        // Python: for (const priority of [MessagePriority.Medium, MessagePriority.Low]) {
        // Python: for (const msg of messages) {
        // Python: if (msg.priority !== priority || result.includes(msg)) continue;
        // Python: if (usedChars + msg.content.length > maxChars) continue;
        // Python: result.push(msg);
        // Python: usedChars += msg.content.length;
        // Python: }
        // Python: }

        // Python: // 按时间排序
        return result.sort((a, b) => a.timestamp - b.timestamp);;
        // Python: }
        // Python: }
    }
}
```

消息优先级推断规则:

- **Critical**:错误消息、系统指令、当前任务
- **High**:文件操作、用户配置、里程碑事件
- **Medium**:工具调用结果、AI 推理过程
- **Low**:AI 长文本解释、闲聊内容

为什么用可插拔设计?因为不同场景需要不同的 Provider 和 Reducer 组合。编码场景需要 FileProvider + TaskProvider + PriorityReducer;聊天场景可能只需要 MemoryProvider + SlidingWindowReducer。写死在代码里意味着每次改需求都要改核心代码,可插拔意味着只需注册新组件。

### 7.14.6 双作用域记忆系统

WaLiCode 的记忆系统分为两个作用域:

| 维度 | User Scope(用户级) | Project Scope(项目级) |
| --- | --- | --- |
| 作用范围 | 跨项目共享 | 仅当前项目 |
| 存储内容 | 用户偏好、通用知识、历史决策 | 架构决策、模块依赖、编码规范 |
| 容量限制 | LRU 淘汰,最多 20 条 | LRU 淘汰,最多 20 条 |
| 示例 | "用户喜欢用 TypeScript" | "本项目用 pnpm,不要用 npm" |

```python
class MemoryService {
  private userMemory: Map<string, MemoryEntry> = new Map();
  private projectMemory: Map<string, MemoryEntry> = new Map();
  private readonly MAX_ENTRIES = 20;

  set(scope: 'user' | 'project', key: string, value: string) {
    const store = scope === 'user' ? this.userMemory : this.projectMemory;

    // LRU 淘汰:超过 20 条时删除最久未访问的
    if (store.size >= this.MAX_ENTRIES && !store.has(key)) {
      const oldest = [...store.entries()]
        .sort((a, b) => a[1].lastAccessed - b[1].lastAccessed)[0];
      store.delete(oldest[0]);
    }

    store.set(key, { value, lastAccessed: Date.now() });
  }

  get(scope: 'user' | 'project', key: string): string | undefined {
    const store = scope === 'user' ? this.userMemory : this.projectMemory;
    const entry = store.get(key);
    if (entry) entry.lastAccessed = Date.now(); // LRU 更新
    return entry?.value;
  }

  // 生成记忆 Prompt 注入
  toPrompt(scope: 'user' | 'project' | 'both'): string {
    const entries: MemoryEntry[] = [];
    if (scope === 'user' || scope === 'both') {
      entries.push(...this.userMemory.values());
    }
    if (scope === 'project' || scope === 'both') {
      entries.push(...this.projectMemory.values());
    }
    return entries.map(e => `- ${e.value}`).join('\n');
  }
}
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

public class MemoryService {
        // Python: private userMemory: Map<string, MemoryEntry> = new Map();
        // Python: private projectMemory: Map<string, MemoryEntry> = new Map();
        // Python: private readonly MAX_ENTRIES = 20;

        // Python: set(scope: 'user' | 'project', key: string, value: string) {
        // Python: const store = scope === 'user' ? this.userMemory : this.projectMemory;

        // Python: // LRU 淘汰:超过 20 条时删除最久未访问的
        // Python: if (store.size >= this.MAX_ENTRIES && !store.has(key)) {
        // Python: const oldest = [...store.entries()]
        // Python: .sort((a, b) => a[1].lastAccessed - b[1].lastAccessed)[0];
        // Python: store.delete(oldest[0]);
        // Python: }

        // Python: store.set(key, { value, lastAccessed: Date.now() });
        // Python: }

        // Python: get(scope: 'user' | 'project', key: string): string | undefined {
        // Python: const store = scope === 'user' ? this.userMemory : this.projectMemory;
        // Python: const entry = store.get(key);
        // Python: if (entry) entry.lastAccessed = Date.now(); // LRU 更新
        return entry?.value;;
        // Python: }

        // Python: // 生成记忆 Prompt 注入
        // Python: toPrompt(scope: 'user' | 'project' | 'both'): string {
        // Python: const entries: MemoryEntry[] = [];
        // Python: if (scope === 'user' || scope === 'both') {
        // Python: entries.push(...this.userMemory.values());
        // Python: }
        // Python: if (scope === 'project' || scope === 'both') {
        // Python: entries.push(...this.projectMemory.values());
        // Python: }
        return entries.map(e => `- ${e.value}`).join('\n');;
        // Python: }
        // Python: }
    }
}
```

### 7.14.7 压缩可靠性保障

上下文压缩是 Agent 对话稳定性的最后一道防线,但如果压缩本身不可靠,反而会成为新的问题源。生产环境中必须解决三个可靠性挑战:**压缩失败回退** 、 **语义丢失检测** 、 **压缩对对话连贯性的影响** 。

#### 挑战 1：压缩失败回退

AI 摘要依赖 LLM 生成,而 LLM 可能超时、限流或返回乱码。WaLiCode 的做法是 **三层降级链**:

| 层级 | 触发条件 | 策略 | 代价 |
| --- | --- | --- | --- |
| **L1 AI 摘要** | 正常流程 | 调 LLM 生成 500 字以内摘要 | 消耗 ~2000 token |
| **L2 规则摘要** | AI 超时/限流/JSON 解析失败 | 正则提取关键信息（用户意图/文件操作/错误信息/决策） | 质量较低,零 token |
| **L3 硬截断** | 规则摘要也失败（极端情况） | 只保留最近 2 轮对话 + system prompt | 丢失全部历史 |

```python
class CompressionFallbackChain:
    """三层降级压缩链"""

    def __init__(self, llm_client):
        self.llm = llm_client
        self.max_ai_attempts = 2
        self.max_ai_tokens = 2000

    def compress(self, messages: list, target_ratio: float = 0.3) -> dict:
        """压缩消息列表,返回 {success, strategy, compressed, error}"""
        # L1: 尝试 AI 摘要
        for attempt in range(self.max_ai_attempts):
            try:
                result = self._ai_compress(messages, target_ratio)
                if result and self._validate(result):
                    return {"success": True, "strategy": "ai", "compressed": result}
            except (TimeoutError, RateLimitError) as e:
                print(f"AI 摘要第{attempt+1}次失败: {e}")
                continue
            except Exception as e:
                print(f"AI 摘要异常: {e}")
                break

        # L2: 降级为规则摘要
        try:
            result = self._rule_compress(messages)
            if result:
                return {"success": True, "strategy": "rule", "compressed": result}
        except Exception as e:
            print(f"规则摘要失败: {e}")

        # L3: 硬截断
        return {
            "success": True,
            "strategy": "truncate",
            "compressed": messages[:4],  # system + 最近2轮
            "warning": "硬截断,历史已丢失"
        }

    def _ai_compress(self, messages, ratio):
        """AI 摘要"""
        prompt = f"将以下对话压缩为500字以内的摘要,保留:用户意图/文件操作/错误与修复/关键决策/当前进度\n\n{messages}"
        return self.llm.chat(prompt, max_tokens=self.max_ai_tokens)

    def _rule_compress(self, messages):
        """规则摘要:正则提取关键信息"""
        import re
        summary_parts = []
        for msg in messages:
            content = msg.get("content", "")
            # 提取用户意图
            if msg["role"] == "user":
                summary_parts.append(f"[用户] {content[:100]}")
            # 提取错误信息
            elif "error" in content.lower() or "报错" in content:
                error_match = re.search(r'(error|报错|异常)[:\s]*([^\n]+)', content, re.I)
                if error_match:
                    summary_parts.append(f"[错误] {error_match.group(2)[:80]}")
            # 提取文件操作
            file_match = re.search(r'(创建|修改|删除|读取)[文件了]*(.+?\.[a-z]+)', content)
            if file_match:
                summary_parts.append(f"[文件] {file_match.group(0)[:80]}")
        return "\n".join(summary_parts) if summary_parts else None

    def _validate(self, result):
        """校验摘要质量"""
        if not result or len(result) < 20:
            return False
        if len(result) > 2000:
            return False
        return True
```

```java
import java.util.*;
import java.util.regex.*;

class CompressionResult {
    boolean success;
    String strategy; // ai | rule | truncate
    List<Map<String, String>> compressed;
    String warning;
}

class CompressionFallbackChain {
    private final LLMClient llm;
    private final int maxAiAttempts = 2;

    public CompressionFallbackChain(LLMClient llm) {
        this.llm = llm;
    }

    public CompressionResult compress(List<Map<String, String>> messages, double targetRatio) {
        // L1: AI 摘要
        for (int i = 0; i < maxAiAttempts; i++) {
            try {
                List<Map<String, String>> result = aiCompress(messages, targetRatio);
                if (result != null && validate(result)) {
                    CompressionResult r = new CompressionResult();
                    r.success = true;
                    r.strategy = "ai";
                    r.compressed = result;
                    return r;
                }
            } catch (Exception e) {
                System.err.println("AI 摘要第" + (i + 1) + "次失败: " + e.getMessage());
            }
        }

        // L2: 规则摘要
        try {
            List<Map<String, String>> result = ruleCompress(messages);
            if (result != null) {
                CompressionResult r = new CompressionResult();
                r.success = true;
                r.strategy = "rule";
                r.compressed = result;
                return r;
            }
        } catch (Exception e) {
            System.err.println("规则摘要失败: " + e.getMessage());
        }

        // L3: 硬截断
        CompressionResult r = new CompressionResult();
        r.success = true;
        r.strategy = "truncate";
        int endIdx = Math.min(4, messages.size());
        r.compressed = new ArrayList<>(messages.subList(0, endIdx));
        r.warning = "硬截断,历史已丢失";
        return r;
    }

    private List<Map<String, String>> aiCompress(List<Map<String, String>> messages, double ratio) throws Exception {
        String prompt = "将以下对话压缩为500字以内的摘要...\n\n" + messages.toString();
        String result = llm.chat(prompt, 2000);
        if (result == null || result.length() < 20 || result.length() > 2000) {
            return null;
        }
        return List.of(Map.of("role", "system", "content", "[历史摘要] " + result));
    }

    private List<Map<String, String>> ruleCompress(List<Map<String, String>> messages) {
        List<String> parts = new ArrayList<>();
        Pattern errorPattern = Pattern.compile("(?i)(error|报错|异常)[:\\\\s]*([^\\\\n]+)");
        for (Map<String, String> msg : messages) {
            String content = msg.getOrDefault("content", "");
            if ("user".equals(msg.get("role"))) {
                parts.add("[用户] " + content.substring(0, Math.min(100, content.length())));
            }
            Matcher m = errorPattern.matcher(content);
            if (m.find()) {
                parts.add("[错误] " + m.group(2).substring(0, Math.min(80, m.group(2).length())));
            }
        }
        if (parts.isEmpty()) return null;
        return List.of(Map.of("role", "system", "content", "[历史摘要] " + String.join("\n", parts)));
    }

    private boolean validate(List<Map<String, String>> result) {
        if (result == null || result.isEmpty()) return false;
        String content = result.get(0).getOrDefault("content", "");
        return content.length() >= 20 && content.length() <= 2000;
    }
}
```

#### 挑战 2：语义丢失检测

压缩后,Agent 可能遗忘早期的重要约束（如"用中文回答""不要用 class"）。WaLiCode 通过 **约束快照 + 压缩后校验** 检测语义丢失:

```python
# 压缩前：提取约束快照
constraints_before = extract_constraints(original_messages)
# constraints_before = ["用中文回答", "不要用 class", "目标文件: main.py"]

# 压缩后：检查约束是否保留
constraints_after = extract_constraints(compressed_messages)
lost = [c for c in constraints_before if c not in constraints_after]

if lost:
    # 将丢失的约束重新注入摘要
    summary = f"[重要约束] {'; '.join(lost)}\n" + summary
```

**实现要点**:约束提取用正则匹配常见模式（"不要..."/"必须..."/"用..."/"目标..."）,不依赖 LLM。这是一个 **低成本高收益** 的保障措施——零额外 API 调用,只需几十行正则代码,就能避免最常见的压缩事故。

#### 挑战 3：压缩对对话连贯性的影响

压缩会改变上下文结构,可能导致 LLM 的回答出现 **断层**——比如用户问"刚才那个文件改好了吗?",但压缩后历史中已经没有文件操作的记录了。三种应对策略:

| 策略 | 做法 | 适用场景 |
| --- | --- | --- |
| **压缩标记注入** | 在压缩位置插入 `[已压缩 N 轮对话]` 标记,让 LLM 知道有历史被省略 | 大多数场景 |
| **关键实体保留** | 压缩时强制保留最近提及的文件名、函数名、变量名,即使轮次被压缩 | 代码 Agent / IDE Agent |
| **按需展开** | 用户追问历史细节时,从向量库检索被压缩的原始对话片段,临时注入上下文 | 长对话 > 50 轮 |

🔗 6.12 核心要点

**轮次分割**:按 user message 分割对话为多个轮次,inline tool\_result 不开新轮次。

**三层压缩触发**:主动(80%)→ 后台(60%)→ 反应式(413),层层递进。

**AI 摘要 vs 规则摘要**:AI 质量高但贵,规则零成本但糙,AI 失败降级为规则。

**增量压缩**:上次压缩水平的 80% 才再压缩,避免频繁压缩浪费 token。

**Provider/Reducer 架构**:可插拔设计,按场景组合不同的上下文来源和裁剪策略。

**双作用域记忆**:User Scope 跨项目,Project Scope 仅当前项目,LRU 淘汰。

## 7.15 主流记忆框架对比（2026更新）

前面几节讲了记忆系统的原理和工程实践。2024-2025 年,一批专门的 **记忆框架** 崛起,它们把记忆管理从 Agent 主逻辑中解耦出来,提供开箱即用的记忆层。面试中经常被问到:"你了解哪些记忆框架?它们有什么区别?"

### Mem0:三层记忆架构（Episodic + Semantic + Procedural）

Mem0 是 2024 年开源的记忆框架,核心理念是把记忆按 **性质** 分为三层,而非简单堆在向量库里:

💡 Mem0 的三层记忆

- **Episodic（情景记忆）**:存储具体的交互片段,如"用户上周问了X问题,Agent回答了Y"。按时间线组织,支持回溯。
- **Semantic（语义记忆）**:从交互中提取的结构化知识,如"用户偏好简洁风格""用户是Java开发者"。去重后存储,支持增量更新。
- **Procedural（过程记忆）**:从历史交互中总结的"怎么做"类知识,如"处理JSON解析错误时,先检查编码再检查格式"。类似人类的技能记忆。

Mem0 的工作流程:**对话输入 → LLM 提取记忆 → 分类（episodic/semantic/procedural）→ 去重/合并 → 存储** 。检索时按当前意图从三层记忆分别召回,合并后注入上下文。面试要点:Mem0 的三层不是物理分区,而是 **逻辑分类**,底层可以共用同一个向量库。

### Letta（原 MemAgent）:自编辑记忆 + 记忆分页

Letta 是 MemAgent 团队的商业化产品,核心创新是 **把操作系统的虚拟内存概念引入 Agent 记忆**:

💡 Letta 的两大核心机制

- **自编辑记忆（Self-Editing Memory）**:Agent 可以主动修改自己的记忆。当发现旧记忆过时或矛盾时,LLM 自行调用 memory\_edit 工具更新记忆内容,而非简单追加。类似人类"纠正记忆"的过程。
- **记忆分页（Memory Paging）**:把记忆分为 **Core Memory** （常驻上下文,类似RAM）和 **Archival Memory** （外部存储,类似磁盘）。Core Memory 满了时,自动把低优先级记忆"换出"到 Archival,需要时再"换入"。这和操作系统的页面置换机制几乎一模一样。

面试要点:Letta 的记忆分页解决的是 **有限上下文窗口 vs 无限记忆需求** 的矛盾。Core Memory 放最关键的用户信息和当前任务状态（通常 < 2000 token）,Archival Memory 放历史交互。LLM 通过 search\_archival 和 edit\_core\_memory 两个工具自主管理记忆流转。

### Zep:时序知识图谱 + 自动摘要

Zep 走了一条完全不同的路线——用 **知识图谱** 组织记忆,并引入 **时间维度**:

💡 Zep 的两个核心设计

- **时序知识图谱（Temporal Knowledge Graph）**:把对话中的实体、关系、事件抽取为三元组,并附带时间戳。当用户说"我上个月换了一台Mac"时,Zep 不会只存原始文本,而是建一条 (用户, 换设备, Mac, 2025-06) 的图谱边。后续查询时可以回答"用户什么时候换的电脑"这类时序问题。
- **自动摘要（Auto-Summarization）**:每轮对话后自动生成摘要,摘要本身也会被图谱化。旧摘要会随时间衰减,新摘要权重更高。这解决了"半年前的摘要和昨天的摘要权重一样"的问题。

Zep 的优势在于 **结构化检索** 。向量检索只能回答"什么和X相关",Zep 的图谱检索还能回答"X是什么时候发生的""X和Y是什么关系""X最近有变化吗"。代价是抽取质量依赖 NLP 能力,复杂场景下图谱构建成本较高。

### 三者对比

| 维度 | Mem0 | Letta (MemAgent) | Zep |
| --- | --- | --- | --- |
| 记忆组织 | 三层分类（episodic/semantic/procedural） | 两级分页（core/archival） | 时序知识图谱 |
| 记忆更新 | LLM 提取 + 去重合并 | Agent 自编辑（工具调用） | 图谱增量 + 自动摘要 |
| 检索方式 | 向量相似度（分层召回） | Core 直接注入 + Archival 语义搜索 | 图谱查询 + 向量检索 + 时序过滤 |
| 核心优势 | 分类清晰,开箱即用 | Agent 自主管理记忆,最像OS | 支持时序查询,结构化最强 |
| 适用场景 | 通用对话 Agent、客服 | 长期伴随型 Agent、个人助手 | 需要时序推理、实体关系追踪 |
| 开源协议 | Apache 2.0 | Apache 2.0 | Apache 2.0 |

🔗 6.13 核心要点

**Mem0**:三层记忆（episodic/semantic/procedural）按性质分类,LLM 自动提取+去重,适合通用场景。

**Letta**:OS 式记忆分页（core/archival）,Agent 自编辑记忆,最接近"Agent 自我管理"的理念。

**Zep**:时序知识图谱 + 自动摘要,支持"什么时候""什么关系"类时序查询,结构化最强。

**选型建议**:通用对话选 Mem0,长期伴随选 Letta,需要时序推理选 Zep。也可组合使用——Zep 做图谱存储 + Mem0 做分层检索。

## 7.16 工业级记忆系统实现：Claude Code 案例

前面几节讲了记忆系统的架构设计（三层记忆）、检索策略（向量/混合/重排序）、压缩方案（生产级压缩系统）。但当一个工业级 Agent 真正落地时，记忆系统是怎么实现的？本节以 Claude Code 的记忆系统为例，拆解从文件持久化到自动压缩的完整实现。

🔌 案例背景：Claude Code 的记忆挑战

Claude Code 是一个 CLI Agent，每次会话独立启动（无服务端状态）。它需要记住用户的编程偏好、项目上下文、历史反馈——但不能用向量数据库（CLI 工具不能依赖外部服务）。解决方案： **纯文件系统记忆 + LLM 驱动的自动压缩** 。

### 7.16.1 CLAUDE.md：四类型记忆分类

Claude Code 的记忆入口文件是 `CLAUDE.md`（或 `MEMORY.md`），存放在项目根目录。文件大小限制： **200 行 / 25,000 字节** 。超出则触发压缩或截断。

关键设计不是“一个大文件记所有东西”，而是 **按类型分类** 。Claude Code 定义了四种记忆类型：

| 类型 | 含义 | 写入触发 | 示例 |
| --- | --- | --- | --- |
| **user** | 用户画像与偏好 | 学到用户角色、技术栈、工作习惯时 | “用户是 Java 开发者，偏好 DDD 架构” |
| **feedback** | 用户纠正的反馈 | 被用户纠正时（记录失败 AND 成功案例） | “不要用 git add -A，用户偏好逐文件 add” |
| **project** | 项目上下文 | 确认非当前项目状态可推导的信息时 | “本项目用 pnpm 而非 npm” |
| **reference** | 外部引用 | 发现有价值的外部资源时 | “API 文档在 https://xxx” |

💡 关键原则：只记无法推导的上下文

Claude Code 的记忆写入原则是： **只存无法从当前项目状态推导的上下文** 。如果信息可以从 `package.json` 读到（如“本项目用 React”），就不写记忆文件。只有跨会话需要的、无法从文件系统读到的信息才写入。

每条记忆的 body 结构也有规范：

```markdown
## 规则标题

规则内容（简洁的祈使句）

**Why:** 为什么有这条规则——通常是一次事故或用户反馈

**How to apply:** 如何应用——具体到操作层面
```

此外，记忆还有 scope 分离： **private** （私有，仅当前用户可见）和 **team** （团队共享，提交到版本控制）。private 记忆放在 `~/.claude/CLAUDE.md`，team 记忆放在项目根目录的 `CLAUDE.md`。

### 7.16.2 有效上下文窗口

“模型上下文窗口 200K token”不等于“可用 200K token”。工业级 Agent 需要计算 **有效上下文窗口** ：

```
有效上下文窗口 = 模型上下文窗口 - max(maxOutputTokens, 20000) - AUTOCOMPACT_BUFFER
```

例如 200K 窗口的模型，maxOutputTokens 可能是 8192，但安全起见取 `max(8192, 20000) = 20000`。再减去 `AUTOCOMPACT_BUFFER_TOKENS = 13,000`（压缩触发预留），有效窗口 = 200,000 - 20,000 - 13,000 = **167,000 token** 。

当对话 token 使用量接近有效窗口时，触发自动压缩。还有预警机制：

- **WARNING 阈值** （20,000 token 剩余）：提醒用户上下文即将耗尽
- **ERROR 阈值** （更少）：强制压缩，不允许继续对话

### 7.16.3 AutoCompact：三级压缩降级链

Claude Code 的自动压缩不是一步到位的，而是 **三级渐进式降级** ：

| 级别 | 触发条件 | 策略 | 数据损失 |
| --- | --- | --- | --- |
| **Level 1: MicroCompact** | 有效窗口剩余 < 13K token | 清理旧的工具结果（FileRead/Bash/Grep 等），替换为 `[Old tool result content cleared]`；图片保留但限制 2000 token | 低（只删工具输出，保留推理和决策） |
| **Level 2: AutoCompact** | MicroCompact 后仍超阈值 | 调用 LLM 生成对话摘要（保留 20,000 token 给摘要），用摘要替换历史消息 | 中（推理过程被压缩为摘要） |
| **Level 3: SessionMemoryCompact** | AutoCompact 失败或会话结束时 | 将关键信息写入持久化记忆文件，清理会话内上下文 | 高（仅保留最关键的记忆条目） |

⚙️ 工程细节：可压缩工具白名单

MicroCompact 不是所有工具结果都压缩。有白名单：`COMPACTABLE_TOOLS = [FileRead, Bash, Grep, Glob, WebSearch, WebFetch, FileEdit, FileWrite]`。不在白名单中的工具结果（如用户输入、Agent 决策）不压缩。

### 7.16.4 连续压缩失败熔断

AutoCompact 调用 LLM 生成摘要，这个调用本身也可能失败（API 超时、模型异常）。如果不做保护，会陷入“压缩失败 → 重试 → 再次失败”的死循环。

Claude Code 的解决方案： **MAX\_CONSECUTIVE\_AUTOCOMPACT\_FAILURES = 3** 。连续失败 3 次后停止重试，直接降级到 SessionMemoryCompact。

📊 数据驱动的设计决策

“3 次”这个数字不是拍脑袋定的。Anthropic 通过 BQ（BigQuery）数据分析发现：1,279 个会话出现单会话 50+ 次连续压缩失败，最高达 3,272 次，全球每天约 25 万次无效 API 调用。设为 3 次后，99.9% 的异常会话在熔断前恢复，同时避免了无效 API 消耗。

### 7.16.5 对比：教学级 vs 工业级记忆系统

| 维度 | 教学级（6.1-6.8） | 工业级（6.13） |
| --- | --- | --- |
| **存储** | 向量数据库 + Redis | 纯文件系统（CLAUDE.md） |
| **分类** | 短期/长期/工作记忆 | 四类型（user/feedback/project/reference）+ private/team scope |
| **压缩** | 摘要 + 向量检索 | 三级降级链（microCompact → autoCompact → sessionMemoryCompact） |
| **窗口管理** | 固定 token 限制 | 有效窗口计算（窗口 - 输出预留 - 压缩缓冲） |
| **容错** | 重试机制 | 连续失败熔断 + 降级策略 |
| **写入触发** | 每轮对话后 | 仅记录无法从项目状态推导的上下文 |

💡 面试加分点

能说出“记忆四类型分类”和“三级压缩降级链”的候选人非常少。如果你能解释清楚为什么 MicroCompact 只压缩工具结果而不压缩推理过程，以及熔断阈值的“数据驱动”来源，基本能拿到高级工程师的 Offer。

📊 本章知识图谱

围绕“短期专注 + 长期经验”的两条记忆线：

- **7.1-7.4** ：没有记忆会怎样 → 三层记忆架构 → 短期记忆管理 → 长期记忆的向量数据库（ *分层* ）
- **7.5-7.6** ：上下文压缩实战 → 记忆架构实战（ *实现* ）
- **7.7-7.8** ：反思记忆、情景记忆 → 记忆治理（ *质量* ）
- **7.9-7.11** ：静态/动态分类 → 存储触发链路 → 召回决策与上下文污染防控（ *调度* ）
- **7.12-7.14** ：Prompt 的静态框架与动态组装 → 多轮对话状态爆炸 → 生产级压缩系统（ *工程化* ）

🗺️ 系列与关联笔记

- **本篇所属系列**（小傅哥「AI Agent 智能体」）：
  - 第1章 [大模型与 Agent 基础概念](./第1章-大模型与Agent基础概念.md) — 1.5 Embedding 与 RAG 基础
  - 第2章 [什么是 AI Agent](./第2章-什么是AIAgent.md) — 四大模块中的“记忆”
  - 第3章 [你的第一个 Agent：天气查询助手](./第3章-你的第一个Agent-天气查询助手.md) — 3.7 多轮对话的简化版记忆
  - 第4章 [提示词工程：与 LLM 沟通的语言](./第4章-提示词工程-与LLM沟通的语言.md) — 7.12 的 Prompt 工程前置
  - 第5章 [上下文工程：给 LLM 发送的内容](./第5章-上下文工程-给LLM发送的内容.md) — 上下文工程与记忆系统的分工
  - 第6章 [ReAct：让 Agent 学会思考](./第6章-ReAct-让Agent学会思考.md) — 上一章
  - **第7章 Agent 的记忆系统（本篇）**
  - 第8章 [意图识别与决策中枢](./第8章-意图识别与决策中枢.md) — 下一章
- **站内延伸阅读**：
  - 向量数据库与语义检索 → [什么是向量数据库](./什么是向量数据库.md)、[词袋法与 TF-IDF](./词袋法与TF-IDF.md)
  - FAQ 相似问题匹配的检索实践 → [FAQ 相似问题匹配](./FAQ相似问题匹配.md)
  - 循环神经网络中的“记忆”机制（对照理解） → [RNN、LSTM 与 GRU](./RNN-LSTM-GRU-从记忆到门控机制.md)

📋 八股总结 - 面试高频考点

Q1: Agent 的记忆系统分为哪几层?各自的特点和实现方式?

**短期记忆**:= LLM 上下文窗口,存当前对话历史。容量 4K~200K token,速度最快,对话结束即消失。  
**工作记忆**:= Scratchpad/变量,存当前任务的中间状态。任务结束清除,辅助多步推理。  
**长期记忆**:= 向量数据库,存历史交互经验。理论无限容量,需语义检索,永久持久化。  
  
三者关系:短期→工作(任务相关提取),短期→长期(压缩存储),长期→工作(检索回忆)。

Q2: 短期记忆的压缩策略有哪些?各有什么优缺点?

**1 滑窗截断**:保留最近 N 轮,丢弃旧的。简单但可能丢失关键信息。  
**2 摘要压缩**:用 LLM 对旧对话生成摘要替代原文。保留关键信息但消耗额外 token。  
**3 选择性保留**:用 LLM 判断消息重要性,只保留重要的。信息密度高但判断可能不准。  
**4 分层压缩**:结合以上策略,近期完整保留、中期摘要、远期存入长期记忆。效果最好但实现最复杂。

Q3: 向量数据库在 Agent 记忆中的作用?检索流程是什么?

**作用**:作为长期记忆的存储引擎,支持语义相似度检索,让 Agent 能"回忆"与当前查询相关的历史交互。  
  
**写入流程**:交互文本 → Embedding 模型 → 向量 → 存入向量数据库(附带元数据如时间、用户ID)。  
  
**检索流程**:用户查询 → Embedding → 在向量库中做相似度搜索(如余弦相似度)→ 返回 Top-K 最相关记忆 → 注入 prompt。

Q4: 反思记忆、实体记忆、情景记忆分别是什么?

**反思记忆**:定期对历史交互进行反思,提取规律和偏好(如"用户偏好简洁回答"),存储提炼后的知识而非原始对话。  
**实体记忆**:以实体为中心组织记忆,维护实体知识图谱(如"小明"的属性和关系),实现实体级别的快速回忆。  
**情景记忆**:按时间线存储情节,带时间戳和上下文标签,适合"上次聊到哪了"这类时间敏感场景。

Q5: 为什么不用 SQL 数据库而用向量数据库存 Agent 记忆?

SQL 数据库做精确查询(WHERE name='小明'),但记忆检索是 **语义相似度** 查询--"和用户当前问题意思相近的历史交互"。这需要把文本转为向量,在向量空间中计算距离。  
  
SQL 无法高效做语义相似度搜索(只能用 LIKE 做模糊匹配,效果差)。向量数据库专门优化了高维向量的相似度搜索,能在毫秒级从百万条记忆中找到最相关的几条。  
  
实践中也可用 pgvector(PostgreSQL 扩展)兼顾两者。

Q6: 上下文膨胀(Context Rot)是什么?五种压缩策略的优先级如何排序?

**Context Rot**:长任务中上下文不断膨胀,导致行为漂移、注意力稀释、成本飙升和窗口溢出。  
  
五种压缩策略优先级(从最优到最差):  
**1 语义保护型**:锁定核心指令 + 保护行动-结果对完整性,只压缩中间推理。压缩率和信息完整性最优。  
**2 选择性保留**:按消息类型分别设定保留策略,信息密度高。  
**3 摘要压缩**:有损压缩,保留关键信息但可能丢失细节。  
**4 滑动窗口**:按时间丢弃,不考虑重要性。  
**5 截断**:最简单但最粗暴,可能导致行为不一致。

Q7: Context Engineering 和 Prompt Engineering 的区别是什么?

**Prompt Engineering**:关注单次请求的措辞优化,是静态的、一次性的。如:优化 System Prompt、设计 Few-shot 示例。  
  
**Context Engineering**:关注整个上下文的动态编排,是持续性的、动态的。如:记忆的检索/压缩/淘汰策略、工具结果的格式化过滤、多源信息的优先级排序。  
  
类比:Prompt Engineering 是写一首诗(关注措辞),Context Engineering 是管理一个图书馆(关注信息流治理)。

Q8: 记忆生命周期包含哪些阶段?各阶段的治理要点是什么?

五个阶段:  
**1 写入**:记录交互 + 附带元数据,默认慷慨写入,后续靠淘汰筛选。  
**2 索引**:向量索引 + 关键词索引 + 时间索引 + 类型索引,多路召回提高命中率。  
**3 检索**:JIT 模式按需取信息,相似度阈值过滤 + 元数据过滤 + Top-K 截断。  
**4 压缩**:语义保护型优先,锁定 System Prompt 和行动-结果对。  
**5 淘汰**:时效淘汰 + 容量淘汰 + 质量淘汰,淘汰前可做最终摘要归档。

Q9: Reflexion 框架的反思循环是如何工作的?

Reflexion 的核心流程:  
**1 接收任务** → 检索相关反思经验(如有)  
**2 执行行动** → 用 ReAct 循环完成任务  
**3 评估结果** → 判断是否成功  
**4 成功** → 记录为情景记忆(完整事件)  
**5 失败** → 触发反思(分析失败原因、提炼改进策略)  
**6 存入反思记忆** → 下次重试时参考经验教训  
  
关键创新:不是简单重试,而是每次失败都提炼经验存入记忆,使 Agent 从"重复犯错的傻瓜"进化为"从失败中学习的聪明人"。

Q10: 长期记忆为什么要分为静态和动态?各自的存储、召回、压缩策略有何不同?

不分类会导致三类问题:**存储浪费** (偏好存向量库每次检索没必要)、 **信息过时** (摘要不更新会冗余)、 **召回混乱** (规则和经验混在一起模型无法区分)。  
  
**静态长期记忆** (偏好/规则/知识):变化频率低 → 存本地配置文件 → 直接注入 System Prompt → 不压缩(本身已精炼)。  
**动态长期记忆** (摘要/经验/模式):变化频率高 → 存向量数据库 → 按相关性语义检索 → 定期压缩摘要+淘汰过时内容。  
  
面试要点:先分类再谈策略,不要一上来就说"存向量数据库"。

Q11: 为什么不是每轮对话都触发长期记忆写入?什么信息"值得记住"?

**不是每轮都触发**,否则长期记忆库会变成完整对话日志的备份,噪音爆炸,检索失效。  
  
记忆写入触发条件:用户表达新偏好→写入静态记忆;完成有价值任务→写入动态记忆(执行经验);发现新上下文信息→写入动态记忆(知识片段);简单闲聊→不触发写入。  
  
判断"值得记住"的两个标准:**1 是否有长期参考价值** (未来对话中可能再次需要);**2 是否包含决策/偏好/知识点** (明确的、可复用的信息)。  
  
链路:对话→信息提取→价值评估→分类→写入。重点强调筛选而非全量。

Q12: 召回太多长期记忆会导致什么问题?如何防控上下文污染?

**三大危害**:  
**1 注意力稀释**:模型关注无关内容,忽略核心问题  
**2 指令冲突**:多条记忆互相矛盾(如"偏好简洁"vs"要求详细")  
**3 Token浪费**:无关记忆消耗宝贵上下文窗口  
  
**四道防线**:  
**1 数量上限**:每次召回 ≤5 条,简单问题 ≤3 条  
**2 相关性阈值**:相似度 < 0.7 的不召回  
**3 冲突检测**:多条矛盾记忆取最新的  
**4 优先级排序**:核心指令 > 最近经验 > 补充信息  
  
召回决策靠三维度评分:意图匹配×时间衰减×频率加权。面试要点:先谈召回决策再谈污染防控,不要只说"用向量搜索"。

Q13: 多轮对话 Agent 怎么解决状态爆炸 / 上下文溢出?生产级的三板斧方案是什么?

这是落地项目一定会遇到的痛点,面试官深挖项目必问。我主要靠三套方案组合解决:  
  
**1 规范状态结构**:用 LangGraph 的 TypedDict 定义固定的状态模板,只留存核心业务变量,去除无效冗余信息,防止状态字段无限膨胀。  
  
**2 智能截断**:不做简单粗暴的字符删减,而是按优先级保留上下文-- **系统提示词 > 最近对话记录 > 当前核心任务目标** 。低优先级的早期内容优先被截断。  
  
**3 对话摘要**:把老旧的历史对话压缩成简短摘要,放在上下文头部。既保留完整语境,又大幅减少上下文占用。类似人类的"回忆"而非"逐字回放"。  
  
面试要点：不要只说"用向量数据库",要展示"规范状态→智能截断→摘要压缩"三板斧组合思维，体现生产级落地经验而非纸上谈兵。

Q14: 动态 Prompt 和静态 Prompt 有什么区别？Agent 每轮对话开始时，上下文是如何动态组装的？

**静态Prompt** = System Prompt（角色定义+安全规则+输出格式约束） + 工具Schema + Skill触发词。整个会话内不变，放在Prompt最前面，100%命中缓存，是Agent的"宪法"。  
  
**动态Prompt** = 记忆召回片段（按意图检索≤5条） + Skill完整指令（触发时加载） + 对话历史（逐轮增长） + 用户当前输入。每轮都变，放Prompt后面，按变化频率分层。  
  
**组装策略** ：四层叠放，固定→半固定→动态→当前请求：  
Layer 1 静态框架：System Prompt + 工具Schema + Skill触发词（100%缓存命中）  
Layer 2 记忆注入：长期记忆召回片段（同会话内部分命中缓存）  
Layer 3 对话历史：多轮交互记录+工具返回结果（旧部分可缓存）  
Layer 4 当前请求：用户输入（完全不命中缓存）  
  
核心原则： **不变的放前面最大化缓存，变化的放后面最小化缓存失效** 。面试要点：先定义静态和动态，再说组装顺序和缓存策略，不要只说"每次都重新生成Prompt"。

Q15: 多轮对话Agent的状态爆炸，除了三板斧还有什么更完整的系统级解决方案？

Q13的三板斧（规范状态+智能截断+对话摘要）是入门级回答。 **完整生产级方案是四层递进的泄压体系** ：  
  
**Layer 1 预防**——不让压力累积：  
① Token Budget全局预算控制（超预算立即停止）  
② JIT召回原则（只检索当前步骤需要的记忆）  
③ 输出长度约束（要求模型只输出关键结论）  
④ 工具结果精简（只保留关键行而非原样塞入）  
  
**Layer 2 压缩**——在信息完整前提下缩减体积：  
① 语义保护型压缩（锁定System Prompt和行动-结果对，只压缩中间推理）  
② 三层压缩触发（主动80%→后台60%→反应式413）  
③ 增量压缩（只压缩上次压缩后新增部分）  
  
**Layer 3 淘汰**——扔掉不再需要的：  
① 记忆治理策略（时效+容量+质量三维度淘汰）  
② 召回数量硬限制（≤5条）  
③ 工具结果裁剪（只保留Top-K关键行）  
④ 淘汰前归档（做最终摘要存入长期记忆）  
  
**Layer 4 兜底**——当所有策略都不够时：  
① 紧急压缩（413状态码触发最激进压缩）  
② 降级回答（告诉用户建议开新会话）  
③ 自动会话切分（超50轮自动摘要+开新会话）  
④ 人工介入（预算超限+压缩失败后通知用户）  
  
面试要点：不是某一层单独起作用，而是四层递进。预防失败→压缩兜住，压缩不够→淘汰兜住，淘汰也不够→紧急兜底。体现"从预防到兜底的全链路思维"。

Q16: Mem0 的三层记忆（Episodic / Semantic / Procedural）分别是什麽？如何协同工作？

**Episodic（情景记忆）**:存储具体交互片段,按时间线组织,支持回溯。如"用户上周问了X,Agent回答了Y"。  
**Semantic（语义记忆）**:从交互中提取的结构化知识,去重后增量更新。如"用户偏好简洁风格""用户是Java开发者"。  
**Procedural（过程记忆）**:从历史中总结的"怎么做"类技能知识。如"处理JSON解析错误时,先检查编码再检查格式"。  
  
**协同流程**:对话输入 → LLM 提取记忆 → 分类（episodic/semantic/procedural）→ 去重/合并 → 存储。检索时按当前意图从三层分别召回,合并后注入上下文。三层是 **逻辑分类** 而非物理分区,底层可共用同一个向量库。  
  
面试要点:先说三层分别是什么,再说提取→分类→去重→存储的写入流程,最后说分层召回的检索策略。不要把三层说成三个数据库。

Q17: Letta（MemAgent）如何实现记忆分页？Zep 的时序知识图谱有什么优势？

**Letta 记忆分页**:借鉴 OS 虚拟内存机制,把记忆分为 Core Memory（常驻上下文,类似 RAM,放最关键的用户信息和任务状态,通常 < 2000 token）和 Archival Memory（外部存储,类似磁盘,放历史交互）。Core 满了自动把低优先级记忆"换出"到 Archival,需要时通过 search\_archival 工具"换入"。Agent 还能通过 edit\_core\_memory 工具 **自编辑** 记忆,纠正过时信息。  
  
**Zep 时序知识图谱**:把对话中的实体、关系、事件抽取为带时间戳的三元组,如 (用户, 换设备, Mac, 2025-06)。优势:①支持时序查询（"用户什么时候换的电脑"）,向量检索做不到;②支持关系查询（"X和Y什么关系"）;③自动摘要随时间衰减,新摘要权重更高,解决旧摘要和新摘要同等权重的问题。代价是图谱构建质量依赖 NLP 抽取能力。  
  
面试要点:Letta 重点说"OS 式分页 + 自编辑",Zep 重点说"时序 + 结构化"。对比时强调:Letta 解决的是有限窗口 vs 无限记忆的矛盾,Zep 解决的是向量检索无法回答时序和关系查询的矛盾。

Q18: Claude Code 的记忆系统如何分类？四类型记忆分别是什么？

**四类型** ：① **user** （用户画像与偏好，如"用户是 Java 开发者"）；② **feedback** （用户纠正的反馈，记录失败和成功案例）；③ **project** （项目上下文，如"本项目用 pnpm"）；④ **reference** （外部引用，如 API 文档链接）。  
  
**关键原则** ：只存无法从当前项目状态推导的上下文。如果信息可以从 package.json 读到，就不写记忆文件。  
  
**body 结构** ：规则 → \*\*Why:\*\*（原因/事故）→ \*\*How to apply:\*\*（操作指导）。scope 分 private（仅当前用户）和 team（团队共享，提交到版本控制）。文件大小限制 200 行 / 25,000 字节。

Q19: 什么是 AutoCompact 三级压缩降级链？连续压缩失败熔断阈值是多少？

**三级降级** ：① **MicroCompact** （有效窗口剩余 < 13K token）：清理旧工具结果，替换为占位符，保留推理和决策；② **AutoCompact** ：调用 LLM 生成对话摘要，保留 20,000 token 给摘要，用摘要替换历史消息；③ **SessionMemoryCompact** ：将关键信息写入持久化记忆文件，清理会话内上下文。  
  
**熔断阈值** ：MAX\_CONSECUTIVE\_AUTOCOMPACT\_FAILURES = 3。连续失败 3 次后停止重试，直接降级到 SessionMemoryCompact。  
  
**数据来源** ：BQ 分析发现 1,279 个会话出现 50+ 次连续失败，最高 3,272 次，全球每天约 25 万次无效 API 调用。设为 3 后 99.9% 异常会话在熔断前恢复。

单选题

1\. Agent 的短期记忆通常存储在哪里?

A 向量数据库

B LLM 上下文窗口

C 关系型数据库

D 文件系统

**解析：** 短期记忆 = LLM 上下文窗口,存当前对话历史。容量受限于模型窗口大小(4K~200K token)。

单选题

2\. 长期记忆检索时使用什么技术找到相关记忆?

A SQL LIKE 模糊查询

B 正则表达式匹配

C 向量相似度搜索(如余弦相似度)

D 全文索引

**解析：** 长期记忆通过向量相似度搜索检索。文本先转为向量,再在向量空间中计算距离(如余弦相似度),找到语义最相关的记忆。

单选题

3\. 当对话历史超过 LLM 上下文窗口限制时,"摘要压缩"策略的做法是?

A 直接丢弃最旧的消息

B 用 LLM 对旧对话生成摘要,用摘要替代原始内容

C 扩大 LLM 的上下文窗口

D 停止对话,清空所有历史

**解析：** 摘要压缩策略用 LLM 对旧对话生成摘要,用摘要替代原始内容。这样既控制了上下文长度,又保留了关键信息。

单选题

4\. 工作记忆(Working Memory)的主要用途是什么?

A 存储所有历史对话

B 存储用户的个人偏好

C 存储当前任务的中间状态和推理过程

D 存储向量数据库的索引

**解析：** 工作记忆类似便签纸,存储当前任务的中间状态和推理过程。任务结束后清除,辅助多步推理。

单选题

5\. 反思记忆(Reflective Memory)的核心思想是?

A 存储所有原始对话记录

B 定期对历史交互进行反思,提取规律和偏好

C 只存储用户的错误操作

D 按时间戳排序存储记忆

**解析：** 反思记忆不仅存储原始交互,还定期让 LLM 对历史交互进行反思,提取规律和偏好(如"用户偏好简洁回答"),存储提炼后的知识。

单选题

6\. 在五种上下文压缩策略中,哪种策略能锁定核心指令并保护行动-结果对的完整性?

A 截断(Truncation)

B 滑动窗口(Sliding Window)

C 摘要(Summarization)

D 语义保护型压缩(Semantic-Preserving)

**解析：** 语义保护型压缩锁定核心指令(System Prompt不压缩),确保行动-结果完整性(工具调用与返回值成对保留),只压缩中间推理过程。

单选题

7\. Context Engineering 与 Prompt Engineering 的核心区别是什么?

A Context Engineering 只关注 System Prompt 的措辞

B Prompt Engineering 关注整个上下文的动态编排

C Context Engineering 关注整个上下文的动态编排,而 Prompt Engineering 关注单次请求的措辞优化

D 两者完全相同,只是名称不同

**解析：** Context Engineering 关注整个上下文的动态编排(记忆检索/压缩/淘汰、信息优先级排序),是持续性的、动态的。Prompt Engineering 关注单次请求的措辞优化,是静态的、一次性的。

多选题

8\. 以下哪些是主流的向量数据库?(多选)

A Chroma

B Pinecone

C MySQL

D Milvus

**解析：** Chroma、Pinecone、Milvus 都是主流向量数据库。MySQL 是关系型数据库,虽然可通过 pgvector 扩展支持向量,但 MySQL 本身不是向量数据库。

多选题

9\. 关于长期记忆的写入流程,以下哪些步骤是正确的?(多选)

A 将交互文本通过 Embedding 模型转为向量

B 将向量存入向量数据库

C 附带元数据(时间、用户ID等)

D 对每条记忆进行人工审核

**解析：** 写入流程:文本→Embedding→存入向量数据库(附带元数据)。不需要人工审核,是自动化的过程。

多选题

10\. 短期记忆管理中,"分层压缩"策略结合了哪些方法?(多选)

A 近期对话完整保留

B 中期对话做摘要压缩

C 最旧的内容存入长期记忆

D 删除所有旧内容不保留

**解析：** 分层压缩:近期完整保留 + 中期摘要 + 远期存入长期记忆。不是简单删除,而是分层处理,类似人类的记忆机制。

多选题

11\. 记忆生命周期包含以下哪些阶段?(多选)

A 写入(Write)

B 索引(Index)

C 检索(Retrieve)

D 压缩(Compress)

E 淘汰(Evict)

**解析：** 记忆生命周期完整包含五个阶段:写入→索引→检索→压缩→淘汰。每个阶段都需要工程化治理。

多选题

12\. Reflexion 框架的反思循环中,任务失败后会执行哪些步骤?(多选)

A 直接丢弃失败记录并重试

B 自我反思,分析失败原因

C 将反思结果存入反思记忆

D 重新执行时参考过往反思经验

**解析：** Reflexion 反思循环:失败后触发自我反思(分析失败原因)→将反思存入记忆→重新执行时参考过往经验。不是简单丢弃重试,而是从失败中学习。

单选题

13\. 静态长期记忆和动态长期记忆的主要区别是?

A 静态记忆存向量数据库、动态记忆存本地配置

B 静态记忆变化频率低存配置文件直接注入Prompt,动态记忆变化频率高存向量库按相关性检索

C 两者存储方式相同但压缩策略不同

D 静态记忆需要定期压缩,动态记忆不需要压缩

**解析：** 静态长期记忆(偏好/规则/知识)变化频率极低→存本地配置文件→直接注入System Prompt→不压缩。动态长期记忆(摘要/经验/模式)变化频率高→存向量数据库→按相关性语义检索→定期压缩摘要+淘汰。两者的存储方式、召回方式、压缩策略和更新频率都不同。

单选题

14\. 静态 Prompt 和动态 Prompt 的核心区别是什么？

A 静态Prompt只用于System Prompt，动态Prompt只用于User Prompt

B 静态Prompt整个会话不变放最前面100%命中缓存，动态Prompt每轮变化放后面按变化频率分层

C 静态Prompt和动态Prompt只是不同命名没有实质区别

D 静态Prompt不能包含工具定义，动态Prompt才能包含

**解析：** 静态Prompt（角色+规则+工具Schema+Skill触发词）整个会话不变，放Prompt最前面100%命中缓存。动态Prompt（记忆召回+对话历史+用户输入）每轮都变，放后面按变化频率分层组装。

单选题

15\. 多轮对话状态爆炸的四层泄压体系中，Layer 4 兜底策略包含什么？

A Token Budget全局预算控制

B 语义保护型压缩和三层压缩触发

C 记忆治理和召回数量硬限制

D 紧急压缩（413）+ 降级回答 + 自动会话切分 + 人工介入

**解析：** Layer 4是兜底层，当预防+压缩+淘汰都不够时启动：紧急压缩（413触发最激进压缩）+ 降级回答（建议开新会话）+ 自动会话切分（超50轮自动摘要开新会话）+ 人工介入。其他选项分别对应Layer 1、2、3。

多选题

16\. Prompt动态组装的四层叠放顺序中，哪些层可以命中缓存？（多选）

A Layer 1 静态框架（System Prompt + 工具Schema + Skill触发词）

B Layer 2 记忆注入（长期记忆召回片段）

C Layer 3 对话历史（多轮交互记录+工具返回结果）

D Layer 4 当前请求（用户输入）

**解析：** Layer 1固定不变100%命中缓存，Layer 2同会话内部分命中缓存，Layer 3的旧部分可命中缓存。Layer 4每次不同完全不命中缓存。

单选题

17\. Mem0 的三层记忆中,Procedural Memory 存储的是什么类型的信息?

A 具体的交互片段,如"用户上周问了什么"

B 从交互中提取的结构化知识,如"用户偏好简洁风格"

C 从历史交互中总结的"怎么做"类技能知识,如"处理JSON错误先检查编码"

D 所有原始对话记录的备份

**解析：** Procedural Memory（过程记忆）存储从历史交互中总结的技能类知识,如"处理JSON解析错误时,先检查编码再检查格式"。Episodic 存具体交互片段,Semantic 存结构化知识。

单选题

18\. Letta（MemAgent）的记忆分页机制中,Core Memory 和 Archival Memory 的关系类似操作系统的什么概念?

A 进程和线程

B RAM（内存）和磁盘（外部存储）

C 缓存和数据库

D 内核空间和用户空间

**解析：** Letta 借鉴 OS 虚拟内存机制:Core Memory 类似 RAM 常驻上下文（放最关键信息,< 2000 token）,Archival Memory 类似磁盘外部存储（放历史交互）。Core 满了自动换出到 Archival,需要时换入。

单选题

19\. Claude Code 的记忆系统中，以下哪项应该写入记忆文件？

A 本项目使用 React 框架（可从 package.json 读取）

B 用户偏好逐文件 git add 而非 git add -A（无法从项目状态推导）

C 项目有 3 个 TypeScript 文件（可从文件系统扫描得到）

D API 文档在 node\_modules 中（可从依赖树读取）

**解析：** Claude Code 的记忆写入原则：只存无法从当前项目状态推导的上下文。用户偏好（逐文件 add）无法从文件系统读取，应写入记忆。其余三项都可以从 package.json、文件扫描、node\_modules 推导，不应写入。

单选题

20\. AutoCompact 三级压缩降级链的正确顺序是？

A AutoCompact → MicroCompact → SessionMemoryCompact

B SessionMemoryCompact → AutoCompact → MicroCompact

C MicroCompact → AutoCompact → SessionMemoryCompact

D AutoCompact → SessionMemoryCompact → MicroCompact

**解析：** 三级降级顺序：①MicroCompact（清理旧工具结果，损失低）→ ②AutoCompact（LLM 生成摘要替换历史，损失中）→ ③SessionMemoryCompact（写入持久化记忆，清理会话上下文，损失高）。逐级降级，越靠后数据损失越大。

开放题

为什么不是每轮对话都触发长期记忆写入?什么信息"值得记住"?请描述记忆写入的完整链路。

**参考思路:**  
  
不是每轮都触发,否则记忆库变成对话日志备份,噪音爆炸检索失效。  
  
**触发条件**:用户表达新偏好→静态记忆;完成有价值任务→动态记忆(经验);发现新上下文→动态记忆(知识);简单闲聊→不触发。  
  
**判断标准**:1是否有长期参考价值(未来可能再次需要)2是否包含决策/偏好/知识点(明确的、可复用的信息)。  
  
**完整链路**:对话→信息提取→价值评估→分类(静态/动态)→写入(配置文件/向量数据库)。  
  
关键词:筛选机制、价值评估、分类写入、不是全量记录。  
关联章节:4.10 | 面试题:Q11

开放题

如果召回太多长期记忆,会导致什么问题?如何防控上下文污染?请描述召回决策机制和四道防线。

**参考思路:**  
  
**三大危害**:1注意力稀释(模型关注无关内容忽略核心问题)2指令冲突(多条记忆互相矛盾)3Token浪费(无关记忆消耗上下文窗口)。  
  
**召回决策机制** (三维度评分):意图匹配(语义相似度)× 时间衰减(越近期权重越高)× 频率加权(多次验证有效的记忆权重更高)。综合评分决定是否召回。  
  
**四道防线**:1数量上限(≤5条,简单≤3)2相关性阈值(相似度<0.7不召回)3冲突检测(矛盾记忆取最新)4优先级排序(核心指令>最近经验>补充信息)。  
  
关键词:上下文污染、注意力稀释、指令冲突、四道防线、召回评分公式。  
关联章节:4.11 | 面试题:Q12

开放题

动态Prompt和静态Prompt有什么区别？Agent每轮对话开始时，上下文是如何动态组装的？为什么固定前缀放最前面能最大化缓存命中率？

**参考思路:**  
  
**静态Prompt** = System Prompt（角色+规则） + 工具Schema + Skill触发词，整个会话不变，是Agent的"宪法"。  
  
**动态Prompt** = 记忆召回片段 + Skill完整指令 + 对话历史 + 用户当前输入，每轮都变。  
  
**组装策略** ：四层叠放，固定→半固定→动态→当前请求。  
Layer 1 静态框架（100%缓存命中）  
Layer 2 记忆注入（同会话内部分命中缓存）  
Layer 3 对话历史（旧部分可缓存）  
Layer 4 当前请求（完全不命中缓存）  
  
**为什么固定前缀放最前面** ：Prompt Caching是前缀缓存，只有Prompt开头的不变部分才能命中缓存。System Prompt+工具Schema放在最前面确保每轮前缀一致，100%命中缓存，节省50%+输入成本。合并固定层为一个system消息增加前缀连续性，更容易达到OpenAI缓存最低5个消息触发阈值。  
  
关键词:静态框架、动态组装、四层叠放、缓存命中率、前缀缓存。  
关联章节:5.11a | 面试题:Q14

开放题

多轮对话Agent的状态爆炸怎么解决？请描述四层泄压体系的完整框架，以及每层递进的关系。

**参考思路:**  
  
**问题定义** ：多轮对话中状态从线性增长变为树状展开（工具嵌套）和倍数增长（推理分叉），导致上下文溢出、注意力稀释、成本爆炸和行为漂移。  
  
**四层泄压体系** ：  
  
**Layer 1 预防**——不让压力累积：Token Budget全局预算控制、JIT召回原则、输出长度约束、工具结果精简。  
  
**Layer 2 压缩**——在信息完整前提下缩减体积：语义保护型压缩（锁定System Prompt和行动-结果对）、三层压缩触发（主动80%→后台60%→反应式413）、增量压缩。  
  
**Layer 3 淘汰**——扔掉不再需要的：记忆治理策略（时效+容量+质量三维度淘汰）、召回数量硬限制≤5条、工具结果裁剪、淘汰前归档。  
  
**Layer 4 兜底**——当所有策略都不够时：紧急压缩（413触发最激进压缩）、降级回答、自动会话切分、人工介入。  
  
**递进关系** ：预防失败→压缩兜住，压缩不够→淘汰兜住，淘汰也不够→紧急兜底。不是某一层单独起作用，而是四层递进式泄压。  
  
关键词:状态爆炸、四层泄压、预算控制、语义保护型压缩、记忆治理、紧急兜底。  
关联章节:5.11b | 面试题:Q15