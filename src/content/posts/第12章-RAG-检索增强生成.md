---
title: "第12章 RAG：检索增强生成"
published: 2026-12-01
tags:
  - Agent
  - RAG
  - 向量数据库
  - Embedding
  - GraphRAG
  - HNSW
  - 面试题
category: Python 与 AI 应用开发
description: "从向量检索到生产级 RAG：五阶段完整流程、混合检索与重排序、Query 改写/HyDE/父子分块、Agentic RAG 与 GraphRAG、tree-sitter 代码分块、HNSW 索引、Token 预算管理、SQLite 嵌入式方案、MCP 集成与 Deep Research。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第12章 RAG：检索增强生成](https://ai-agent-guide.xiaofuge.cn/#ch12)

## 第12章 RAG：检索增强生成

第三篇：Agent 的知识 — 让 Agent 拥有"外挂知识库"——从向量检索到生产级 RAG

## 12.1 为什么 Agent 需要 RAG？

大模型有两个硬伤： **知识截止日期** （训练数据有时效性）和 **领域知识不足** （通用模型不懂你的业务）。微调可以解决一部分，但成本高、周期长、更新慢。 **RAG（Retrieval-Augmented Generation，检索增强生成）** 提供了更灵活的方案： **先检索，再生成** 。

💡 RAG 的核心思想

不是把知识"塞进"模型参数，而是在生成回答前， **先从外部知识库检索相关文档** ，把检索到的内容作为上下文喂给 LLM。模型只需要"阅读理解"，不需要"死记硬背"。

🔴 纯 LLM（无 RAG）

- 知识截止到训练日期，不知道最新信息
- 企业内部文档一概不知
- 容易产生幻觉（编造事实）
- 无法引用信息来源
- 更新知识需要重新训练或微调

🟢 LLM + RAG

- 知识实时更新，随时新增文档
- 接入企业内部知识库（Wiki/文档/工单）
- 基于检索到的真实内容回答，减少幻觉
- 可以引用来源文档，可追溯
- 无需重新训练，成本极低

### RAG vs 微调：什么时候用什么？

| 对比维度 | RAG | 微调 |
| --- | --- | --- |
| **知识更新** | 实时，加文档即可 | 需要重新微调 |
| **适合场景** | 事实性问答、文档检索 | 风格/格式/推理模式定制 |
| **成本** | 低（向量数据库 + 检索） | 高（GPU 训练） |
| **延迟** | 多一次检索（+200-500ms） | 无额外延迟 |
| **幻觉控制** | ✅ 强（基于检索内容） | ⚠️ 弱（仍可能编造） |
| **最佳实践** | **RAG + 微调结合**：微调改善风格，RAG 提供知识 | — |

## 12.2 RAG 的完整流程

RAG 不是简单的"搜索 + 拼接"，一个生产级 RAG 系统包含 **五个阶段** ：

```mermaid
flowchart LR
    doc["1. 文档处理<br/>加载/分块/清洗"]
    embed["2. 向量化<br/>Embedding 编码"]
    store["3. 存储<br/>向量数据库"]
    retrieve["4. 检索<br/>相似度搜索"]
    generate["5. 生成<br/>LLM 回答"]
    doc --> embed --> store --> retrieve --> generate
```

### 阶段一：文档处理（Chunking）

文档不能整篇丢给模型——上下文窗口有限，检索精度也不够。需要将长文档 **分块（Chunking）** 。

```python
from langchain.text_splitter import RecursiveCharacterTextSplitter

# 递归字符分割器：按优先级依次尝试分隔符
splitter = RecursiveCharacterTextSplitter(
    chunk_size=512,        # 每块最大 512 字符
    chunk_overlap=64,      # 块间重叠 64 字符（保持上下文连贯）
    separators=["\n\n", "\n", "。", "！", "？", "，", " ", ""],
    keep_separator=True
)

chunks = splitter.split_text(long_document)

print(f"文档被分为 {len(chunks)} 块")
# chunk_size 太大 → 检索不精确、浪费 Token
# chunk_size 太小 → 上下文断裂、语义不完整
# 经验值：512-1024 字符，overlap 10-15%
```

```java
import java.util.*;

public class TextSplitter {

    // 递归字符分割器：按优先级依次尝试分隔符
    public static List<String> splitText(String text, int chunkSize, int chunkOverlap, List<String> separators) {
        List<String> chunks = new ArrayList<>();
        while (text.length() > chunkSize) {
            int end = chunkSize;
            for (String sep : separators) {
                int idx = text.substring(0, end).lastIndexOf(sep);
                if (idx > 0) {
                    end = idx + sep.length();
                    break;
                }
            }
            chunks.add(text.substring(0, end));
            int start = Math.max(0, end - chunkOverlap);
            text = text.substring(start);
        }
        if (!text.isEmpty()) {
            chunks.add(text);
        }
        return chunks;
    }

    public static void main(String[] args) {
        List<String> separators = Arrays.asList("\n\n", "\n", "。", "！", "？", "，", " ", "");
        List<String> chunks = splitText(longDocument, 512, 64, separators);
        System.out.println("文档被分为 " + chunks.size() + " 块");
        // chunk_size 太大 → 检索不精确、浪费 Token
        // chunk_size 太小 → 上下文断裂、语义不完整
        // 经验值：512-1024 字符，overlap 10-15%
    }
}
```

⚠️ 分块策略选择

**固定大小分块**
- 简单快速，适合大多数场景
- 可能在句子中间截断

**语义分块**
- 按段落/标题/语义边界分块
- 检索质量更高，但实现复杂

### 阶段二：向量化（Embedding）

把文本块转成 **向量** （高维浮点数组），使语义相近的文本在向量空间中距离也近。

```python
from langchain_openai import OpenAIEmbeddings

# 选择 Embedding 模型
embeddings = OpenAIEmbeddings(model="text-embedding-3-small")

# 单文本向量化
vector = embeddings.embed_query("什么是 RAG？")
# 返回 1536 维浮点数组，如 [0.012, -0.034, 0.056, ...]

# 批量向量化（生产环境推荐批量操作）
texts = [chunk for chunk in chunks]
vectors = embeddings.embed_documents(texts)
```

```java
import dev.langchain4j.model.openai.OpenAiEmbeddingModel;
import dev.langchain4j.data.embedding.Embedding;
import java.util.*;

public class EmbeddingExample {
    public static void main(String[] args) {
        // 选择 Embedding 模型
        OpenAiEmbeddingModel embeddings = OpenAiEmbeddingModel.builder()
            .apiKey(System.getenv("OPENAI_API_KEY"))
            .modelName("text-embedding-3-small")
            .build();

        // 单文本向量化
        Embedding vector = embeddings.embed("什么是 RAG？").content();
        // 返回 1536 维浮点数组，如 [0.012, -0.034, 0.056, ...]
        System.out.println("向量维度: " + vector.vector().length);

        // 批量向量化（生产环境推荐批量操作）
        List<Embedding> vectors = embeddings.embedAll(chunks).content();
        System.out.println("批量向量化 " + vectors.size() + " 条文本");
    }
}
```

| Embedding 模型 | 维度 | 特点 | 适合场景 |
| --- | --- | --- | --- |
| **text-embedding-3-small** | 1536 | OpenAI，性价比高 | 通用英文/中文 |
| **text-embedding-3-large** | 3072 | 精度更高，成本翻倍 | 高精度检索 |
| **bge-large-zh-v1.5** | 1024 | 开源，中文最强 | 中文场景/私有部署 |
| **jina-embeddings-v3** | 1024 | 开源，多语言 | 多语言混合 |

### 阶段三：向量数据库存储

向量数据库专门存储和检索高维向量，支持 **近似最近邻搜索（ANN）** ，比暴力遍历快几个数量级。

| 向量数据库 | 类型 | 特点 | 适合场景 |
| --- | --- | --- | --- |
| **Chroma** | 嵌入式 | 零配置，Python 原生 | 原型/小项目 |
| **Pinecone** | 云服务 | 全托管，弹性扩展 | 生产环境/无运维 |
| **Weaviate** | 自部署 | GraphQL API，混合检索 | 企业自建 |
| **Milvus** | 自部署 | 亿级向量，分布式 | 大规模生产 |
| **pgvector** | PostgreSQL 插件 | SQL 查询，事务支持 | 已有 PG 的项目 |

```python
import chromadb

# 创建客户端（数据持久化到磁盘）
client = chromadb.PersistentClient(path="./vector_db")

# 创建集合（相当于数据库表）
collection = client.get_or_create_collection(
    name="knowledge_base",
    metadata={"hnsw:space": "cosine"}  # 使用余弦相似度
)

# 写入向量
collection.add(
    documents=chunks,                    # 原始文本
    embeddings=vectors,                  # 向量
    metadatas=[{"source": "doc1"} for _ in chunks],  # 元数据
    ids=[f"chunk_{i}" for i in range(len(chunks))]   # 唯一 ID
)
```

```java
import dev.langchain4j.store.embedding.chroma.ChromaEmbeddingStore;
import dev.langchain4j.data.embedding.Embedding;
import dev.langchain4j.data.segment.TextSegment;
import dev.langchain4j.data.segment.Metadata;
import java.util.*;

public class VectorStoreExample {
    public static void main(String[] args) {
        // 创建客户端（数据持久化到磁盘）
        ChromaEmbeddingStore store = ChromaEmbeddingStore.builder()
            .baseUrl("http://localhost:8000")
            .collectionName("knowledge_base")
            // 使用余弦相似度
            .build();

        // 写入向量
        List<String> ids = new ArrayList<>();
        List<TextSegment> segments = new ArrayList<>();
        List<Embedding> embeddings = new ArrayList<>();

        for (int i = 0; i < chunks.size(); i++) {
            Metadata metadata = Metadata.from("source", "doc1");
            segments.add(TextSegment.from(chunks.get(i), metadata));
            embeddings.add(embeddingsList.get(i));
            ids.add("chunk_" + i);  // 唯一 ID
        }

        store.addAll(ids, embeddings, segments);
        System.out.println("写入 " + ids.size() + " 条向量");
    }
}
```

## 12.3 检索策略：不只是相似度搜索

最简单的 RAG 只做 **向量相似度搜索** ，但生产级 RAG 需要更复杂的检索策略。

### 12.3.1 基础：向量相似度搜索

```python
# 用户问题 → 向量 → 搜索最相似的文档块
query = "Agent 的记忆系统有哪些类型？"
query_vector = embeddings.embed_query(query)

results = collection.query(
    query_embeddings=[query_vector],
    n_results=5,              # 返回 Top-5 最相似
    include=["documents", "distances", "metadatas"]
)

# results['documents'][0] → ["记忆分为短期记忆和长期记忆...", ...]
# results['distances'][0] → [0.12, 0.34, 0.45, ...] 越小越相似
```

**三种相似度度量** ：

| 度量 | 公式 | 特点 | 适合 |
| --- | --- | --- | --- |
| **余弦相似度** | cos(A,B) = A·B / (\|A\|\|B\|) | 只看方向，不看大小 | 文本检索（最常用） |
| **欧氏距离** | d = √Σ(Ai-Bi)² | 看绝对距离 | 图像检索 |
| **内积** | IP = A·B | 考虑向量大小 | 归一化后的向量 |

### 12.3.2 进阶：混合检索（BM25 + 向量）

纯向量检索的弱点： **关键词匹配能力差** 。比如搜"AI-4o"，向量检索可能返回"AI-4"的内容（语义相似但不是同一个模型）。 **BM25** （关键词检索）正好互补。

```python
from langchain.retrievers import EnsembleRetriever
from langchain_community.retrievers import BM25Retriever
from langchain_community.vectorstores import Chroma

# 1. 向量检索器（语义匹配）
vector_retriever = Chroma(
    collection_name="knowledge_base",
    embedding_function=embeddings
).as_retriever(search_kwargs={"k": 10})

# 2. BM25 检索器（关键词匹配）
bm25_retriever = BM25Retriever.from_documents(chunks)
bm25_retriever.k = 10

# 3. 混合检索器（加权融合）
ensemble_retriever = EnsembleRetriever(
    retrievers=[bm25_retriever, vector_retriever],
    weights=[0.4, 0.6]  # BM25 占 40%，向量占 60%
)

# 混合检索效果最好：语义匹配 + 关键词精准匹配
docs = ensemble_retriever.get_relevant_documents("AI-4o 的多模态能力")
```

```java
import dev.langchain4j.store.embedding.EmbeddingStore;
import dev.langchain4j.store.embedding.EmbeddingMatch;
import dev.langchain4j.data.embedding.Embedding;
import dev.langchain4j.data.segment.TextSegment;
import java.util.*;
import java.util.stream.Collectors;

public class HybridRetriever {

    // 1. 向量检索（语义匹配）
    public List<TextSegment> vectorSearch(String query, int topK) {
        Embedding queryEmbedding = embeddingModel.embed(query).content();
        List<EmbeddingMatch<TextSegment>> matches = embeddingStore
            .findRelevant(queryEmbedding, topK)
            .matches();
        return matches.stream()
            .map(EmbeddingMatch::embedded)
            .collect(Collectors.toList());
    }

    // 2. BM25 关键词检索（简化版）
    public List<TextSegment> bm25Search(String query, int topK) {
        String[] queryTerms = query.split("\\s+");
        Map<TextSegment, Double> scores = new HashMap<>();
        for (TextSegment doc : allDocs) {
            double score = 0.0;
            for (String term : queryTerms) {
                if (doc.text().contains(term)) {
                    score += 1.0;
                }
            }
            scores.put(doc, score);
        }
        return scores.entrySet().stream()
            .sorted(Map.Entry.<TextSegment, Double>comparingByValue().reversed())
            .limit(topK)
            .map(Map.Entry::getKey)
            .collect(Collectors.toList());
    }

    // 3. 混合检索：BM25 + 向量 加权融合
    public List<TextSegment> hybridSearch(String query, int topK) {
        List<TextSegment> bm25Results = bm25Search(query, topK);
        List<TextSegment> vectorResults = vectorSearch(query, topK);

        // 加权融合：BM25 占 40%，向量占 60%
        Map<TextSegment, Double> merged = new LinkedHashMap<>();
        for (int i = 0; i < bm25Results.size(); i++) {
            merged.merge(bm25Results.get(i), (topK - i) * 0.4, Double::sum);
        }
        for (int i = 0; i < vectorResults.size(); i++) {
            merged.merge(vectorResults.get(i), (topK - i) * 0.6, Double::sum);
        }

        return merged.entrySet().stream()
            .sorted(Map.Entry.<TextSegment, Double>comparingByValue().reversed())
            .limit(5)
            .map(Map.Entry::getKey)
            .collect(Collectors.toList());
    }
}
```

### 12.3.3 进阶：重排序（Reranker）

向量检索速度快但精度有限，返回 Top-20 中可能有噪声。 **重排序模型** 对这 20 条结果做精细打分，选出最相关的 Top-5。

📊 两阶段检索：快召回 + 精排序

1. **召回阶段** ：向量检索快速从百万文档中召回 Top-50（毫秒级）
2. **重排阶段** ：Cross-Encoder 模型对 50 条逐一精细打分，选 Top-5（百毫秒级）

Cross-Encoder 比 Bi-Encoder（向量检索）精度高，但速度慢 100 倍，所以只用在小规模候选集上。

```python
from langchain.retrievers import ContextualCompressionRetriever
from langchain_cohere import CohereRerank

# 重排序模型
reranker = CohereRerank(top_n=5)  # 从候选集中选 Top-5

# 压缩检索器：先向量检索召回 → 再重排序
compression_retriever = ContextualCompressionRetriever(
    base_compressor=reranker,
    base_retriever=vector_retriever  # 先召回 Top-20
)

# 最终结果：精度远超纯向量检索
docs = compression_retriever.get_relevant_documents("Agent 如何管理长期记忆？")
```

```java
import dev.langchain4j.rag.content.retriever.EmbeddingStoreContentRetriever;
import dev.langchain4j.http.okhttp.OkHttpApiBuilder;
import dev.langchain4j.data.segment.TextSegment;
import okhttp3.*;
import com.fasterxml.jackson.databind.*;
import java.util.*;
import java.util.stream.Collectors;

public class RerankExample {

    // 调用 Cohere Rerank API 对候选文档重排序
    public List<String> rerank(String query, List<String> candidates, int topN) throws Exception {
        OkHttpClient client = new OkHttpClient();
        ObjectMapper mapper = new ObjectMapper();

        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("query", query);
        requestBody.put("documents", candidates);
        requestBody.put("top_n", topN);

        RequestBody body = RequestBody.create(
            mapper.writeValueAsString(requestBody),
            MediaType.parse("application/json")
        );

        Request request = new Request.Builder()
            .url("https://api.cohere.ai/v1/rerank")
            .post(body)
            .addHeader("Authorization", "Bearer " + System.getenv("COHERE_API_KEY"))
            .build();

        Response response = client.newCall(request).execute();
        JsonNode root = mapper.readTree(response.body().string());

        List<String> reranked = new ArrayList<>();
        for (JsonNode item : root.path("results")) {
            int index = item.path("index").asInt();
            reranked.add(candidates.get(index));
        }
        return reranked;
    }

    public static void main(String[] args) throws Exception {
        RerankExample reranker = new RerankExample();

        // 先向量检索召回 Top-20
        List<String> candidates = vectorSearch("Agent 如何管理长期记忆？", 20);
        // 重排序选 Top-5
        List<String> reranked = reranker.rerank("Agent 如何管理长期记忆？", candidates, 5);
        System.out.println("重排序结果: " + reranked);
    }
}
```

## 12.4 RAG 高级优化技巧

### 12.4.1 Query 改写

用户提问往往模糊或口语化，直接检索效果差。先用 LLM **改写 Query** ，提升检索质量。

```python
from langchain_openai import ChatOpenAI

llm = ChatOpenAI(model="ai-4o-mini")

# 改写策略
rewrite_prompt = """你是一个搜索查询优化器。将用户的口语化问题改写为更适合检索的查询。

用户问题：{question}

改写要求：
1. 提取核心关键词
2. 补充可能的同义词
3. 生成 3 个不同角度的查询

输出格式：JSON 数组，如 ["query1", "query2", "query3"]
"""

# 原始问题："Agent 怎么记住东西的？"
# 改写后：["Agent 记忆系统架构", "Agent 短期记忆 长期记忆", "LLM memory management"]

# 多查询并行检索，结果合并去重 → 召回率大幅提升
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

    // from langchain_openai import ChatOpenAI

        // Python: llm = ChatOpenAI(model="ai-4o-mini")

    // 改写策略
        // Python: rewrite_prompt = """你是一个搜索查询优化器。将用户的口语化问题改写为更适合检索的查询。

        // Python: 用户问题：{question}

        // Python: 改写要求：
        // Python: 1. 提取核心关键词
        // Python: 2. 补充可能的同义词
        // Python: 3. 生成 3 个不同角度的查询

        // Python: 输出格式：JSON 数组，如 ["query1", "query2", "query3"]

    // 原始问题："Agent 怎么记住东西的？"
    // 改写后：["Agent 记忆系统架构", "Agent 短期记忆 长期记忆", "LLM memory management"]

    // 多查询并行检索，结果合并去重 → 召回率大幅提升
}
```

### 12.4.2 HyDE（假设性文档嵌入）

有时候用户的问题太短，向量化后语义信息不足。 **HyDE** 的思路是：先让 LLM 生成一个"假回答"，用假回答去检索，再用检索结果生成真回答。

🔄 HyDE 流程

**用户问题** ："RAG 怎么做？" →  
**LLM 生成假回答** ："RAG 是检索增强生成技术，通过先检索相关文档再生成回答……" →  
**用假回答向量检索** （假回答比短问题语义更丰富）→  
**用检索结果生成真回答**

### 12.4.3 父子分块（Parent-Child Chunking）

检索时用 **小块** （精确匹配），生成时用 **大块** （上下文完整）。

```
# 大块（Parent Chunk）：512 字符 → 存储、生成时使用
# 小块（Child Chunk）：128 字符 → 检索时使用

# 流程：
# 1. 文档先分成 512 字符的大块
# 2. 每个大块再细分为 128 字符的小块
# 3. 小块做 Embedding 并存储，但保留 parent_id
# 4. 检索时匹配小块 → 找到对应的大块 → 用大块作为上下文

# 优势：检索精度高（小块精确），上下文完整（大块信息丰富）
```

## 12.5 Agent + RAG：让 Agent 自主决定何时检索

最简单的 RAG 是"每次提问都检索"，但有些问题不需要检索（如"你好"、"1+1=?"）。把 RAG 包装成 Agent 的一个 **工具** ，让 Agent 自主决定何时检索。

```python
from langchain.tools import Tool
from langchain.agents import create_react_agent, AgentExecutor

def rag_search(query: str) -> str:
    """检索知识库并返回相关文档"""
    # 1. Query 改写
    rewritten = llm.invoke(rewrite_prompt.format(question=query))
    
    # 2. 多查询并行检索
    all_docs = []
    for q in parse_queries(rewritten):
        docs = ensemble_retriever.get_relevant_documents(q)
        all_docs.extend(docs)
    
    # 3. 去重 + 重排序
    unique_docs = deduplicate(all_docs)
    ranked_docs = reranker.compress_documents(unique_docs, query)
    
    # 4. 返回拼接的上下文
    return "\n\n".join([doc.page_content for doc in ranked_docs[:5]])

# 将 RAG 注册为 Agent 工具
tools = [
    Tool(
        name="knowledge_search",
        description="搜索内部知识库，获取产品文档、技术文档、FAQ等信息。当需要查找具体信息时使用。",
        func=rag_search
    ),
    # ... 其他工具
]

# Agent 自主决定何时检索
agent = create_react_agent(llm, tools, prompt)
executor = AgentExecutor(agent=agent, tools=tools, verbose=True)

# 用户："你好" → Agent 不检索，直接回答
# 用户："我们的 API 限流策略是什么？" → Agent 调用 knowledge_search
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

    // from langchain.tools import Tool
    // from langchain.agents import create_react_agent, AgentExecutor

        // Python: def rag_search(query: str) -> str:
    // 1. Query 改写
        // Python: rewritten = llm.invoke(rewrite_prompt.format(question=query))

    // 2. 多查询并行检索
        // Python: all_docs = []
        for (var q : parse_queries(rewritten)) {
        // Python: docs = ensemble_retriever.get_relevant_documents(q)
        // Python: all_docs.extend(docs)

    // 3. 去重 + 重排序
        // Python: unique_docs = deduplicate(all_docs)
        // Python: ranked_docs = reranker.compress_documents(unique_docs, query)

    // 4. 返回拼接的上下文
        return "\n\n".join([doc.page_content for doc in ranked_docs[:5]]);

    // 将 RAG 注册为 Agent 工具
        // Python: tools = [
        // Python: Tool(
        // Python: name="knowledge_search",
        // Python: description="搜索内部知识库，获取产品文档、技术文档、FAQ等信息。当需要查找具体信息时使用。",
        // Python: func=rag_search
        // Python: ),
    // ... 其他工具
        // Python: ]

    // Agent 自主决定何时检索
        // Python: agent = create_react_agent(llm, tools, prompt)
        // Python: executor = AgentExecutor(agent=agent, tools=tools, verbose=True)

    // 用户："你好" → Agent 不检索，直接回答
    // 用户："我们的 API 限流策略是什么？" → Agent 调用 knowledge_search
}
```

✅ Agent + RAG 的优势

- **智能路由** ：简单问题不检索，省 Token、降延迟
- **多轮检索** ：复杂问题可以多次检索不同关键词
- **结果验证** ：Agent 可以判断检索结果是否相关，不相关则换关键词重搜
- **引用来源** ：Agent 可以在回答中标注"根据 \[文档名\]..."

## 12.6 生产级 RAG 架构

🏭 企业级 RAG 系统架构

**数据接入层**

文档加载器（PDF/Word/HTML/Confluence）→ 文档清洗 → 元数据提取

**索引层**

分块 → 向量化 → 写入向量数据库（增量更新、版本管理）

**检索层**

Query 改写 → 混合检索（BM25 + 向量）→ 重排序 → 上下文组装

**生成层**

Prompt 模板 → LLM 生成 → 回答后处理（去幻觉、加引用）

**评估层**

检索准确率、回答忠实度、用户反馈 → 持续优化

## 12.7 GraphRAG：知识图谱增强检索

传统向量 RAG 有一个致命弱点： **只能检索局部相似片段，无法回答全局性问题** 。比如"整个系统架构包含哪些模块？"这样的问题需要跨文档、跨段落的全局视角。 **GraphRAG** 通过构建知识图谱，让 RAG 具备"关联推理"的能力。

💡 GraphRAG 的核心思想

不只是把文档切成块存向量库，而是先从文档中 **抽取实体和关系** ，构建一张知识图谱。检索时不是做向量相似度搜索，而是在图上进行 **子图检索和图遍历** ，找到与问题相关的实体及其关联信息。

### 12.7.1 GraphRAG 的四步流程

```mermaid
flowchart LR
    extract["1. 实体抽取<br/>LLM 识别实体"]
    relate["2. 关系构建<br/>实体间连边"]
    sub["3. 子图检索<br/>定位相关子图"]
    traverse["4. 图遍历生成<br/>沿边扩展上下文"]
    extract --> relate --> sub --> traverse
```

```python
from llama_index.core import KnowledgeGraphIndex
from llama_index.core.graph_stores import SimpleGraphStore
from llama_index.llms.openai import OpenAI

# 1. 实体抽取 + 关系构建（LLM 自动完成）
llm = OpenAI(model="ai-4o-mini")

# KnowledgeGraphIndex 自动从文档中抽取实体和关系
kg_index = KnowledgeGraphIndex.from_documents(
    documents,
    llm=llm,
    max_triplets_per_chunk=5,  # 每个块最多抽取 5 个三元组
    include_embeddings=True     # 同时生成实体嵌入
)

# 抽取的三元组示例：
# ("RAG", "属于", "检索增强生成技术")
# ("向量数据库", "用于", "RAG")
# ("Agent", "调用", "RAG")

# 2. 子图检索：从问题实体出发，沿关系边遍历
query_engine = kg_index.as_query_engine(
    include_text=True,     # 同时返回原文片段
    similarity_top_k=5,    # 返回 Top-5 相关子图
    graph_depth=2          # 图遍历深度 2 跳
)

# 3. 生成回答时，上下文 = 子图结构 + 原文片段
response = query_engine.query("Agent 和 RAG 是什么关系？")
# → 沿 "Agent" → "调用" → "RAG" → "属于" → "检索增强生成技术" 遍历
# → 上下文包含完整关系链，而非孤立的文本块
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

    // from llama_index.core import KnowledgeGraphIndex
    // from llama_index.core.graph_stores import SimpleGraphStore
    // from llama_index.llms.openai import OpenAI

    // 1. 实体抽取 + 关系构建（LLM 自动完成）
        // Python: llm = OpenAI(model="ai-4o-mini")

    // KnowledgeGraphIndex 自动从文档中抽取实体和关系
        // Python: kg_index = KnowledgeGraphIndex.from_documents(
        // Python: documents,
        // Python: llm=llm,
        // Python: max_triplets_per_chunk=5,  # 每个块最多抽取 5 个三元组
        // Python: include_embeddings=True     # 同时生成实体嵌入
        // Python: )

    // 抽取的三元组示例：
    // ("RAG", "属于", "检索增强生成技术")
    // ("向量数据库", "用于", "RAG")
    // ("Agent", "调用", "RAG")

    // 2. 子图检索：从问题实体出发，沿关系边遍历
        // Python: query_engine = kg_index.as_query_engine(
        // Python: include_text=True,     # 同时返回原文片段
        // Python: similarity_top_k=5,    # 返回 Top-5 相关子图
        // Python: graph_depth=2          # 图遍历深度 2 跳
        // Python: )

    // 3. 生成回答时，上下文 = 子图结构 + 原文片段
        // Python: response = query_engine.query("Agent 和 RAG 是什么关系？")
    // → 沿 "Agent" → "调用" → "RAG" → "属于" → "检索增强生成技术" 遍历
    // → 上下文包含完整关系链，而非孤立的文本块
}
```

### 12.7.2 GraphRAG vs 向量 RAG：什么时候用什么？

| 对比维度 | 向量 RAG | GraphRAG |
| --- | --- | --- |
| **检索方式** | 语义相似度搜索 | 实体关系图遍历 |
| **擅长问题** | 事实性问答（"X 是什么？"） | 关联性问答（"X 和 Y 什么关系？"） |
| **全局视角** | ❌ 只看局部相似片段 | ✅ 跨文档关联推理 |
| **多跳推理** | ❌ 最多 1 跳（检索到的片段） | ✅ 多跳图遍历（A→B→C→D） |
| **构建成本** | 低（分块 + Embedding） | 高（LLM 抽取实体关系） |
| **更新成本** | 低（增量加向量） | 中（需更新图谱边） |
| **延迟** | 毫秒级 | 百毫秒~秒级 |
| **最佳实践** | **混合使用**：向量 RAG 做日常问答，GraphRAG 做复杂关联分析 | — |

⚠️ GraphRAG 的代价

- **构建成本高** ：需要用 LLM 从每篇文档中抽取实体和关系，Token 消耗大
- **维护复杂** ：文档更新时需要同步更新图谱结构，比加向量复杂得多
- **实体歧义** ："苹果"是公司还是水果？需要实体消歧（Entity Disambiguation）
- **不适合简单问答** ：杀鸡用牛刀，"RAG 是什么"用向量检索就够了

✅ GraphRAG 的黄金场景

- **多跳推理问答** ："A 公司的 CEO 毕业于哪所大学？" → 需要跨文档追溯
- **关系分析** ："这个故障影响了哪些下游服务？" → 微服务依赖图
- **全局摘要** ："整个系统架构包含哪些模块？" → 需要全局视角
- **因果追溯** ："为什么这个指标下降了？" → 因果链路遍历

## 12.8 Agentic RAG：Agent 驱动的自适应检索

传统 RAG 是一个 **固定流水线** ：用户提问 → 检索 → 拼接上下文 → LLM 生成。无论问题难易，流程都一样。但这不合理——有些问题不需要检索，有些需要检索多次，有些需要先检索再反思再检索。 **Agentic RAG** 把 Agent 引入检索循环，让 Agent 动态决策 **是否检索、检索几次、何时停止** 。

💡 Agentic RAG 的核心思想

不再是一条固定的"检索→生成"流水线，而是让 Agent 作为 **检索编排者** ，根据问题难度动态决定检索策略：简单问题直接回答，复杂问题多轮检索+反思，检索不充分则换角度重搜，直到信息充分才生成最终回答。

### 12.8.1 传统 RAG vs Agentic RAG

🔴 传统 RAG Pipeline

- 固定流程：Query → Retrieve → Generate
- 每次提问都检索，不管是否需要
- 只检索一次，不管结果够不够
- 检索结果直接拼接，不做质量判断
- 无法根据结果调整检索策略

🟢 Agentic RAG

- 动态流程：Agent 自主决策每一步
- 判断是否需要检索（简单问题跳过）
- 支持多轮检索，直到信息充分
- 每次检索后反思：结果是否相关？
- 可以改写 Query 换角度重新检索

### 12.8.2 Agentic RAG 的核心循环

```mermaid
flowchart TB
    ask(["用户提问"])
    judge{"Agent 判断：需要检索吗？"}
    search["执行检索<br/>Query 改写 + 混合检索 + 重排序"]
    reflect["反思：信息充分吗？"]
    answer(["生成回答 + 引用来源"])
    ask --> judge
    judge -->|不需要| answer
    judge -->|需要| search
    search --> reflect
    reflect -->|不充分，改写重检| search
    reflect -->|充分| answer
```

```python
from langgraph.graph import StateGraph, END
from typing import TypedDict, List

class RAGState(TypedDict):
    question: str
    retrieved_docs: List[str]
    answer: str
    reflection: str       # 反思结果
    search_count: int     # 检索次数
    sufficient: bool      # 信息是否充分

def decide_to_search(state: RAGState) -> str:
    """Agent 决策：是否需要检索"""
    question = state["question"]
    # 简单问题不检索（如打招呼、算术题）
    if is_simple_question(question):
        return "generate_direct"
    # 已有文档是否充分？
    if state.get("sufficient", False):
        return "generate"
    # 最多检索 3 轮，防止死循环
    if state.get("search_count", 0) >= 3:
        return "generate"
    return "search"

def search(state: RAGState) -> RAGState:
    """执行检索：Query 改写 + 混合检索 + 重排序"""
    question = state["question"]
    count = state.get("search_count", 0)
    
    # 第 2 轮起，根据反思结果改写 Query
    if count > 0:
        question = llm_rewrite_query(question, state.get("reflection", ""))
    
    docs = hybrid_search(question, top_k=10)
    ranked_docs = reranker.rerank(docs, question, top_n=5)
    
    state["retrieved_docs"] = state.get("retrieved_docs", []) + ranked_docs
    state["search_count"] = count + 1
    return state

def reflect(state: RAGState) -> RAGState:
    """反思：检索结果是否足以回答问题？"""
    prompt = f"""问题：{state['question']}
已有文档：{state['retrieved_docs']}
判断：当前文档是否足以完整回答问题？
如果不足，指出缺少什么信息。"""
    result = llm.invoke(prompt)
    state["reflection"] = result
    state["sufficient"] = "信息充分" in result
    return state

def generate(state: RAGState) -> RAGState:
    """生成最终回答"""
    context = "\n\n".join(state["retrieved_docs"])
    state["answer"] = llm.invoke(f"基于以下信息回答问题：\n{context}\n\n问题：{state['question']}")
    return state

# 构建工作流图
workflow = StateGraph(RAGState)
workflow.add_node("decide", decide_to_search)
workflow.add_node("search", search)
workflow.add_node("reflect", reflect)
workflow.add_node("generate", generate)

workflow.set_entry_point("decide")
workflow.add_conditional_edges("decide", decide_to_search, {
    "search": "search",
    "generate": "generate",
    "generate_direct": "generate"
})
workflow.add_edge("search", "reflect")
workflow.add_conditional_edges("reflect", lambda s: "search" if not s["sufficient"] and s["search_count"] < 3 else "generate")
workflow.add_edge("generate", END)

agent_rag = workflow.compile()

# 用户："你好" → decide 判断简单问题 → 直接生成
# 用户："我们系统的限流策略和降级策略分别是什么？" →
#   第1轮检索限流策略 → 反思：缺少降级策略 →
#   第2轮检索降级策略 → 反思：信息充分 → 生成完整回答
```

```java
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;
import java.io.*;

    // from langgraph.graph import StateGraph, END
    // from typing import TypedDict, List

public class RAGState {
        // Python: question: str
        // Python: retrieved_docs: List[str]
        // Python: answer: str
        // Python: reflection: str       # 反思结果
        // Python: search_count: int     # 检索次数
        // Python: sufficient: bool      # 信息是否充分

        // Python: def decide_to_search(state: RAGState) -> str:
        // Python: question = state["question"]
    // 简单问题不检索（如打招呼、算术题）
        if (is_simple_question(question)) {
        return "generate_direct";
    // 已有文档是否充分？
        if (state.get("sufficient", false)) {
        return "generate";
    // 最多检索 3 轮，防止死循环
        if (state.get("search_count", 0) >= 3) {
        return "generate";
        return "search";

        // Python: def search(state: RAGState) -> RAGState:
        // Python: question = state["question"]
        // Python: count = state.get("search_count", 0)

    // 第 2 轮起，根据反思结果改写 Query
        if (count > 0) {
        // Python: question = llm_rewrite_query(question, state.get("reflection", ""))

        // Python: docs = hybrid_search(question, top_k=10)
        // Python: ranked_docs = reranker.rerank(docs, question, top_n=5)

        // Python: state["retrieved_docs"] = state.get("retrieved_docs", []) + ranked_docs
        // Python: state["search_count"] = count + 1
        return state;

        // Python: def reflect(state: RAGState) -> RAGState:
        // Python: prompt = f"""问题：{state['question']}
        // Python: 已有文档：{state['retrieved_docs']}
        // Python: 判断：当前文档是否足以完整回答问题？
        // Python: 如果不足，指出缺少什么信息。"""
        // Python: result = llm.invoke(prompt)
        // Python: state["reflection"] = result
        // Python: state["sufficient"] = "信息充分" in result
        return state;

        // Python: def generate(state: RAGState) -> RAGState:
        // Python: context = "\n\n".join(state["retrieved_docs"])
        // Python: state["answer"] = llm.invoke(f"基于以下信息回答问题：\n{context}\n\n问题：{state['question']}")
        return state;

    // 构建工作流图
        // Python: workflow = StateGraph(RAGState)
        // Python: workflow.add_node("decide", decide_to_search)
        // Python: workflow.add_node("search", search)
        // Python: workflow.add_node("reflect", reflect)
        // Python: workflow.add_node("generate", generate)

        // Python: workflow.set_entry_point("decide")
        // Python: workflow.add_conditional_edges("decide", decide_to_search, {
        // Python: "search": "search",
        // Python: "generate": "generate",
        // Python: "generate_direct": "generate"
        // Python: })
        // Python: workflow.add_edge("search", "reflect")
        // Python: workflow.add_conditional_edges("reflect", lambda s: "search" if not s["sufficient"] and s["search_count"] < 3 else "generate")
        // Python: workflow.add_edge("generate", END)

        // Python: agent_rag = workflow.compile()

    // 用户："你好" → decide 判断简单问题 → 直接生成
    // 用户："我们系统的限流策略和降级策略分别是什么？" →
    // 第1轮检索限流策略 → 反思：缺少降级策略 →
    // 第2轮检索降级策略 → 反思：信息充分 → 生成完整回答
    }
}
```

### 12.8.3 Agentic RAG 什么时候触发检索？

这是面试高频追问点。Agent 通过以下信号判断是否触发检索：

| 触发信号 | 说明 | 示例 |
| --- | --- | --- |
| **问题类型判断** | 事实性问题 → 检索；闲聊/算术 → 跳过 | "今天天气" → 检索；"1+1" → 跳过 |
| **知识边界检测** | 问题涉及模型训练截止后的信息 → 检索 | "2025年新发布模型" → 检索 |
| **领域关键词匹配** | 问题包含企业专有名词 → 检索内部知识库 | "我们的SLA策略" → 检索 |
| **反思触发再检索** | 已有文档不足以回答 → 改写Query重搜 | 第1轮只有限流，缺降级 → 第2轮搜降级 |
| **用户显式要求** | 用户要求查证或引用来源 → 检索 | "帮我查一下文档" → 检索 |

📊 Agentic RAG 的关键设计：防止死循环

- **最大检索次数限制** ：通常设 3 轮，超过则用已有信息生成（宁可答案不完美，也不能死循环）
- **反思质量评估** ：反思模型判断信息充分性，避免无意义的重复检索
- **Query 改写递进** ：每轮检索改写 Query，避免相同查询返回相同结果
- **成本控制** ：每轮检索消耗 Token，Agent 需要在质量和成本间权衡

🔥 2026 面试视角：Agentic RAG vs 传统 RAG

**传统 RAG** 是"流水线工人"——固定流程，不管实际情况。  
**Agentic RAG** 是"调研员"——先判断要不要查资料，查了一轮发现不够再查，查到够为止。  

**核心区别** ：Agentic RAG 引入了 **决策环节（是否检索）** + **反思环节（够不够）** + **迭代能力（换角度重搜）** ，这是从"工具"升级为 **智能体** 的关键。

## 12.9 代码知识库：tree-sitter 符号感知分块

前面的章节讲的都是 **文本 RAG**——把文档切成固定大小的块。但如果你要建一个 **代码知识库** ，比如把整个项目的源码放进去让 AI 回答"`handle_messages 函数是干什么的`"，固定大小分块会出大问题。

⚠️ 痛点：函数被从中间截断

假设 `chunk_size=500`，一个 80 行的函数会被切成 2-3 个块。检索时可能只返回第 2 个块——没有函数签名、没有参数定义，AI 根本看不懂这段代码在做什么。  

**更糟的是** ：块里可能混着两个半截函数，前半截是 `fn handle_messages` 的结尾，后半截是 `fn handle_connections` 的开头，语义完全混乱。

### 12.9.1 tree-sitter 是什么？

**tree-sitter** 是一个增量解析库，能将源码解析为 **AST（抽象语法树）** 。它的核心能力是：给你一段代码，告诉你哪个字节范围是一个函数定义、哪个是类定义、哪个是方法。

🔧 tree-sitter 的核心能力

- **增量解析** ：代码修改时只重新解析变化的部分，适合编辑器实时场景
- **多语言支持** ：支持 TS/TSX/JS/Python/Rust/Go/Java 等 40+ 语言
- **AST 节点类型** ：function\_declaration、class\_declaration、method\_definition 等，精确到符号级别
- **错误恢复** ：代码有语法错误也能解析出有效部分，不会直接崩溃

### 12.9.2 符号感知分块

核心思路： **不按字符切，按 AST 符号边界切** 。每个 chunk 是一个完整的符号（函数/类/方法/结构体/接口/枚举），并附带元数据：

| 元数据字段 | 说明 | 示例 |
| --- | --- | --- |
| `symbol_name` | 符号名称 | `handle_messages` |
| `symbol_kind` | 符号类型 | `function` / `class` / `method` |
| `line_start` | 起始行号 | `42` |
| `line_end` | 结束行号 | `120` |
| `signature` | 函数签名 | `fn handle_messages(msg: Message) -> Result` |
| `docstring` | 文档注释 | `/// Process incoming messages and route to handlers` |

- **固定大小分块**：按固定字符数切分，函数容易被截断——检索到 chunk 2 完全看不懂。
- **符号感知分块**：按 AST 符号边界切分，每个 chunk 是完整的函数/类/方法并附带元数据——可按符号类型过滤检索。

### 12.9.3 代码实现：提取符号边界

```python
from tree_sitter import Parser, Language

# 加载语言（需要预编译 .so 文件）
lang = Language("build/my-languages.so", "python")
parser = Parser()
parser.set_language(lang)

# 符号类型映射：不同语言的 AST 节点名称不同
SYMBOL_KINDS = {
    'python': {
        'function_definition': 'function',
        'class_definition': 'class',
    },
    'rust': {
        'function_item': 'function',
        'struct_item': 'struct',
        'enum_item': 'enum',
        'impl_item': 'impl',
        'trait_item': 'trait',
    },
    'typescript': {
        'function_declaration': 'function',
        'class_declaration': 'class',
        'method_definition': 'method',
        'interface_declaration': 'interface',
        'enum_declaration': 'enum',
    },
}

# 提取符号边界的核心函数
def extract_symbols(source_code: str, language: str) -> list:
    """从源码中提取所有顶层符号（函数/类/方法等）
    返回: [{symbol_name, symbol_kind, line_start, line_end, signature, content}, ...]
    """
    tree = parser.parse(source_code.encode())
    symbols = []
    kinds = SYMBOL_KINDS.get(language, {})
    
    def walk(node):
        # 匹配符号类型
        if node.type in kinds:
            symbol = {
                'symbol_name': get_symbol_name(node, source_code),
                'symbol_kind': kinds[node.type],
                'line_start': node.start_point[0],
                'line_end': node.end_point[0],
                'content': source_code[node.start_byte:node.end_byte],
                'signature': get_signature(node, source_code),
                'docstring': get_docstring(node, source_code),
            }
            symbols.append(symbol)
        # 递归子节点
        for child in node.children:
            walk(child)
    
    walk(tree.root_node)
    return symbols

# 分块：每个符号一个 chunk
def split_code_by_symbols(source_code: str, language: str) -> list:
    symbols = extract_symbols(source_code, language)
    chunks = []
    for sym in symbols:
        chunks.append({
            'content': sym['content'],
            'metadata': {
                'symbol_name': sym['symbol_name'],
                'symbol_kind': sym['symbol_kind'],
                'line_start': sym['line_start'],
                'line_end': sym['line_end'],
                'signature': sym['signature'],
                'docstring': sym['docstring'],
            }
        })
    return chunks

# 使用示例
source = open("handler.py").read()
chunks = split_code_by_symbols(source, "python")
for chunk in chunks:
    print(f"{chunk['metadata']['symbol_kind']}: {chunk['metadata']['symbol_name']} "
          f"(L{chunk['metadata']['line_start']}-{chunk['metadata']['line_end']})")
# 输出:
# function: handle_messages (L42-L120)
# class: MessageRouter (L122-L200)
# function: route_text (L202-L215)
```

```java
import org.treesitter.TreeSitterPython;
import org.treesitter.Parser;
import org.treesitter.TSTree;
import org.treesitter.TSNode;

import java.util.ArrayList;
import java.util.List;

// 符号类型映射
Map pythonKinds = Map.of(
    "function_definition", "function",
    "class_definition",    "class"
);

// 提取符号边界
List extractSymbols(String sourceCode, String language) {
    Parser parser = new Parser();
    parser.setLanguage(new TreeSitterPython());
    TSTree tree = parser.parseString(null, sourceCode);
    
    List symbols = new ArrayList<>();
    walk(tree.getRootNode(), sourceCode, pythonKinds, symbols);
    return symbols;
}

void walk(TSNode node, String source, Map kinds, List symbols) {
    String kind = kinds.get(node.getType());
    if (kind != null) {
        symbols.add(new Symbol(
            getSymbolName(node, source),
            kind,
            node.getStartPoint().getRow(),
            node.getEndPoint().getRow(),
            source.substring(node.getStartByte(), node.getEndByte())
        ));
    }
    for (int i = 0; i < node.getChildCount(); i++) {
        walk(node.getChild(i), source, kinds, symbols);
    }
}

// 符号感知分块
List splitCodeBySymbols(String sourceCode, String language) {
    List symbols = extractSymbols(sourceCode, language);
    List chunks = new ArrayList<>();
    for (Symbol sym : symbols) {
        chunks.add(new Chunk(
            sym.content,
            Map.of(
                "symbol_name", sym.symbolName,
                "symbol_kind", sym.symbolKind,
                "line_start",  sym.lineStart,
                "line_end",    sym.lineEnd
            )
        ));
    }
    return chunks;
}
```

🔍 符号过滤检索

分块时带了 `symbol_kind` 元数据，检索时就能做 **符号过滤** ：  
用户搜 "`handle_messages 函数`"，先 `hybrid_search` 得到结果，再 `filter_by_symbol(results, "function")` 只返回函数定义，过滤掉注释、import、变量声明等噪声。  

这是代码 RAG 和文本 RAG 的核心区别——**分块策略** 决定检索质量， **检索过滤** 决定结果精度。

## 12.10 HNSW 索引：让向量搜索从 O(n) 到 O(log n)

上一节讲了向量检索，但有一个问题被跳过了： **10 万个向量，怎么搜索？**

⚠️ 痛点：线性扫描的代价

最简单的做法： **遍历所有向量，逐一计算余弦相似度，取 Top-K** 。10 万个向量就要算 10 万次余弦距离。每次计算涉及 1536 维浮点数（OpenAI text-embedding-3-small），单次搜索可能需要数百毫秒。  

这在生产环境完全不可接受。

### 12.10.1 HNSW 原理：分层小世界图

**HNSW（Hierarchical Navigable Small World）** 是目前最流行的近似最近邻搜索（ANN）算法。核心思想： **构建多层图结构，上层稀疏（高速公路），下层稠密（城市道路），搜索时从上层快速定位区域，再在下层精细搜索** 。

```mermaid
flowchart LR
    l2["Layer 2（稀疏）<br/>高速公路：快速定位区域"]
    l1["Layer 1（中等）<br/>省道：缩小范围"]
    l0["Layer 0（稠密）<br/>城市道路：精细搜索"]
    topk(["返回 Top-K<br/>相似度最高的 K 个向量"])
    l2 -->|贪心搜索到本层最近| l1
    l1 -->|下降一层| l0
    l0 -->|优先级队列维护候选| topk
```

### 12.10.2 搜索过程

HNSW 搜索使用 **贪心最佳优先搜索 + 优先级队列** ：

📊 HNSW 搜索算法步骤

1. **从顶层入口节点开始** ，计算当前节点与查询向量的距离
2. **贪心搜索** ：检查邻居节点，如果有比当前更近的，移动过去
3. **本层没有更近的了** ：下降到下一层，以上层结果为入口
4. **到底层（Layer 0）** ：精细搜索，用优先级队列维护 Top-K 候选
5. **返回 Top-K** ：优先级队列中相似度最高的 K 个向量

**余弦距离** 公式：`distance = 1 - cosine_similarity`。距离越小越相似。

### 12.10.3 纯手写 vs 外部向量数据库

大多数 RAG 教程直接用 Chroma/Pinecone/Milvus，但生产中很多场景不想引入新依赖。WaLiAPI 的做法是 **纯 Rust 手写 HNSW** ，用 `bincode` 序列化到本地文件，零外部依赖。

| 方案 | 搜索复杂度 | 构建时间 | 内存占用 | 适合规模 |
| --- | --- | --- | --- | --- |
| **线性扫描** | O(n) | 无需构建 | 仅向量数据 | \<1万 |
| **HNSW（手写）** | O(log n) | 中等 | 向量 + 图结构 | 1万-100万 |
| **IVF（聚类）** | O(n/cluster) | 需训练 | 向量 + 倒排 | 100万-1亿 |
| **Milvus/Qdrant** | O(log n) | 自动 | 完整服务 | 1亿+ |

### 12.10.4 代码实现：HNSW 搜索核心

```python
import heapq
import numpy as np

class HnswIndex:
    """简化版 HNSW 索引"""
    def __init__(self, dim: int, max_layers: int = 16):
        self.dim = dim
        self.max_layers = max_layers
        self.nodes = []          # 所有向量
        self.graphs = []         # 每层的图结构 {node_id: [neighbor_ids]}
        self.entry_point = None  # 入口节点
    
    def insert(self, vector: list):
        """插入一个向量，构建多层图"""
        node_id = len(self.nodes)
        self.nodes.append(np.array(vector))
        
        # 随机选择最高层（指数分布，越高层概率越低）
        level = int(-np.log(np.random.random()) * 1.5)
        
        # 从顶层到 level 层，每层都插入节点
        for layer in range(min(level + 1, self.max_layers)):
            if layer >= len(self.graphs):
                self.graphs.append({})
            self.graphs[layer][node_id] = []
            
            # 连接到同层的近邻节点
            if len(self.nodes) > 1:
                neighbors = self._search_layer(vector, layer, ef=10)
                self.graphs[layer][node_id] = neighbors[:5]
        
        if self.entry_point is None:
            self.entry_point = node_id
    
    def search(self, query: list, top_k: int = 5) -> list:
        """搜索 Top-K 最相似向量"""
        if self.entry_point is None:
            return []
        
        # 从顶层贪心搜索到底层
        current = self.entry_point
        for layer in range(len(self.graphs) - 1, 0, -1):
            current = self._greedy_search(query, current, layer)
        
        # 底层精细搜索
        candidates = self._search_layer(query, 0, ef=top_k * 4)
        
        # 按距离排序返回 Top-K
        distances = [(node_id, self._distance(query, self.nodes[node_id]))
                     for node_id in candidates]
        distances.sort(key=lambda x: x[1])
        return distances[:top_k]
    
    def _greedy_search(self, query, entry, layer):
        """贪心搜索：不断移动到更近的邻居"""
        current = entry
        current_dist = self._distance(query, self.nodes[current])
        while True:
            improved = False
            for neighbor in self.graphs[layer].get(current, []):
                dist = self._distance(query, self.nodes[neighbor])
                if dist < current_dist:
                    current = neighbor
                    current_dist = dist
                    improved = True
            if not improved:
                break
        return current
    
    def _search_layer(self, query, layer, ef=10):
        """在某层搜索 ef 个候选"""
        if not self.graphs[layer]:
            return []
        visited = set()
        candidates = []
        entry = self.entry_point if layer == len(self.graphs) - 1 else 0
        heapq.heappush(candidates, (self._distance(query, self.nodes[entry]), entry))
        visited.add(entry)
        results = []
        while candidates:
            dist, node = heapq.heappop(candidates)
            results.append(node)
            if len(results) >= ef:
                break
            for neighbor in self.graphs[layer].get(node, []):
                if neighbor not in visited:
                    visited.add(neighbor)
                    heapq.heappush(candidates,
                        (self._distance(query, self.nodes[neighbor]), neighbor))
        return results
    
    def _distance(self, a, b):
        """余弦距离 = 1 - 余弦相似度"""
        return 1 - np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))
    
    def save(self, path: str):
        """序列化到文件"""
        import pickle
        with open(path, 'wb') as f:\n            pickle.dump({\n                'dim': self.dim,
                'nodes': self.nodes,
                'graphs': self.graphs,
                'entry_point': self.entry_point,
            }, f)
    
    @classmethod
    def load(cls, path: str):
        """从文件反序列化"""
        import pickle
        with open(path, 'rb') as f:\n            data = pickle.load(f)\n        idx = cls(data['dim'])\n        idx.nodes = data['nodes']\n        idx.graphs = data['graphs']\n        idx.entry_point = data['entry_point']
        return idx

# 使用示例
index = HnswIndex(dim=1536)
for vec in embeddings:
    index.insert(vec)
results = index.search(query_vec, top_k=5)
# results = [(node_id, distance), ...]
# 10万向量：线性扫描 ~200ms，HNSW ~2ms
```

```java
import java.util.*;

public class HnswIndex {
    private int dim;
    private List nodes = new ArrayList<>();
    private List>> graphs = new ArrayList<>();
    private int entryPoint = -1;
    
    public HnswIndex(int dim) { this.dim = dim; }
    
    public void insert(double[] vector) {
        int nodeId = nodes.size();
        nodes.add(vector);
        int level = (int)(-Math.log(Math.random()) * 1.5);
        
        for (int layer = 0; layer <= level; layer++) {
            if (layer >= graphs.size()) graphs.add(new HashMap<>());
            graphs.get(layer).put(nodeId, new ArrayList<>());
            if (nodes.size() > 1) {
                List neighbors = searchLayer(vector, layer, 10);
                graphs.get(layer).put(nodeId, neighbors.subList(0, Math.min(5, neighbors.size())));
            }
        }
        if (entryPoint == -1) entryPoint = nodeId;
    }
    
    public List> search(double[] query, int topK) {
        if (entryPoint == -1) return Collections.emptyList();
        int current = entryPoint;
        for (int layer = graphs.size() - 1; layer > 0; layer--) {
            current = greedySearch(query, current, layer);
        }
        List candidates = searchLayer(query, 0, topK * 4);
        List> results = new ArrayList<>();
        for (int id : candidates) {
            results.add(Map.entry(id, distance(query, nodes.get(id))));
        }
        results.sort(Map.Entry.comparingByValue());
        return results.subList(0, Math.min(topK, results.size()));
    }
    
    private double distance(double[] a, double[] b) {
        double dot = 0, normA = 0, normB = 0;
        for (int i = 0; i < a.length; i++) {
            dot += a[i] * b[i]; normA += a[i] * a[i]; normB += b[i] * b[i];
        }
        return 1 - dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }
}
```

🔥 面试视角：HNSW 的空间换时间

10 万向量线性扫描 O(n) = 10 万次距离计算 ≈ 200ms。  
HNSW O(log n) ≈ 17 次距离计算 ≈ 2ms。 **快了 100 倍** 。  
代价是构建图需要额外内存（每个节点存邻居指针），但搜索速度提升远超内存代价。  

**面试要点** ：HNSW 是用空间换时间——构建图需要额外内存，但搜索从 O(n) 降到 O(log n)。

## 12.11 Token 预算管理：上下文超限怎么办

RAG 检索到 20 个相关 chunk，加上对话历史，拼进 Prompt 后超过了模型的上下文窗口——这是个非常常见的生产问题。

⚠️ 痛点：Prompt 超长被拒

AI-4o 上下文窗口 128K Token，AI-3.5 只有 16K。如果检索结果 + 历史 + 问题总共 180K Token，API 直接报错 `context_length_exceeded`。  

更隐蔽的问题：即使没超限，超长 Prompt 也会导致 **注意力稀释**——模型可能忽略中间位置的关键上下文（Lost in the Middle 问题）。

### 12.11.1 Token 估算

不同字符的 Token 消耗不同，可以简单估算：

| 字符类型 | 估算规则 | 示例 |
| --- | --- | --- |
| ASCII（英文/代码） | ~4 字符 / Token | `function handle_messages` ≈ 6 tokens |
| CJK（中文/日文） | ~2 字符 / Token | `处理消息函数` ≈ 3 tokens |
| 混合内容 | 取加权平均 | 中英混排 ≈ 3 字符 / Token |

### 12.11.2 三级降级策略

核心原则：`context_limit = model_limit × 0.7`（留 30% 给 Response）。

```mermaid
flowchart LR
    l0["Level 0：全量发送<br/>estimated_tokens &lt; context_limit"]
    l1["Level 1：裁剪上下文<br/>移除低分 chunk，保留高分 chunk + 完整历史"]
    l2["Level 2：裁剪历史<br/>只保留最近 2 条历史 + 高分 chunk"]
    l3["Level 3：紧急模式<br/>无历史，仅 top-3 chunk + 简化 prompt"]
    l0 -->|超限| l1
    l1 -->|仍超限| l2
    l2 -->|仍超限| l3
```

### 12.11.3 代码实现：Token 估算 + 逐级降级

```python
# Token 估算：ASCII ~4字符/token，CJK ~2字符/token
def estimate_tokens(text: str) -> int:
    ascii_chars = sum(1 for c in text if ord(c) < 128)
    cjk_chars = len(text) - ascii_chars
    return (ascii_chars // 4) + (cjk_chars // 2)

# 模型上下文窗口限制
MODEL_LIMITS = {
    "ai-4o": 128_000,
    "ai-4o-mini": 128_000,
    "ai-3.5-turbo": 16_000,
    "claude-3.5-sonnet": 200_000,
    "deepseek-chat": 64_000,
}

def get_model_context_limit(model: str) -> int:
    for key, limit in MODEL_LIMITS.items():
        if key in model.lower():
            return limit
    return 16_000  # 默认 16K

# 三级降级策略
def build_prompt_with_fallback(
    results: list,          # 检索结果 [(score, content), ...]
    query: str,
    history: list,          # 对话历史 [(role, content), ...]
    model: str,
) -> str:
    model_limit = get_model_context_limit(model)
    context_limit = int(model_limit * 0.7)  # 30% 留给 response
    
    # Level 0: 全量发送
    context = "\n---\n".join([r[1] for r in results])
    prompt = f"## 知识库内容\n{context}\n\n## 对话历史\n"
    for role, content in history:
        prompt += f"{role}: {content}\n"
    prompt += f"\n## 问题\n{query}"
    
    if estimate_tokens(prompt) <= context_limit:
        return prompt  # Level 0: 直接返回
    
    # Level 1: 裁剪上下文（移除低分 chunk）
    sorted_results = sorted(results, key=lambda x: x[0], reverse=True)
    trimmed_context = "\n---\n".join([r[1] for r in sorted_results[:5]])
    prompt_l1 = f"## 知识库内容\n{trimmed_context}\n\n## 对话历史\n"
    for role, content in history:
        prompt_l1 += f"{role}: {content}\n"
    prompt_l1 += f"\n## 问题\n{query}"
    
    if estimate_tokens(prompt_l1) <= context_limit:
        return prompt_l1  # Level 1: 裁剪上下文
    
    # Level 2: 裁剪历史（只保留最近 2 条）
    recent_history = history[-2:] if len(history) > 2 else history
    prompt_l2 = f"## 知识库内容\n{trimmed_context}\n\n## 对话历史\n"
    for role, content in recent_history:
        prompt_l2 += f"{role}: {content}\n"
    prompt_l2 += f"\n## 问题\n{query}"
    
    if estimate_tokens(prompt_l2) <= context_limit:
        return prompt_l2  # Level 2: 裁剪历史
    
    # Level 3: 紧急模式（无历史，top-3 chunk，简化 prompt）
    top3 = "\n".join([r[1] for r in sorted_results[:3]])
    return f"基于以下信息回答：\n{top3}\n\n问题：{query}"

# 使用示例
prompt = build_prompt_with_fallback(
    results=[(0.95, chunk1), (0.87, chunk2), ...],
    query="如何配置渠道重试",
    history=[("user", "之前问的"), ("assistant", "之前答的")],
    model="ai-4o",
)
```

```java
import java.util.*;

public class TokenBudget {
    // Token 估算
    public static int estimateTokens(String text) {
        int ascii = 0;
        for (char c : text.toCharArray()) if (c < 128) ascii++;
        int cjk = text.length() - ascii;
        return ascii / 4 + cjk / 2;
    }
    
    // 三级降级
    public static String buildPromptWithFallback(
        List results, String query,
        List history, String model) {
        
        int contextLimit = (int)(getModelLimit(model) * 0.7);
        results.sort((a, b) -> Double.compare(b.score, a.score));
        
        // Level 0
        String fullContext = results.stream()
            .map(r -> r.content)
            .reduce((a, b) -> a + "\n---\n" + b)
            .orElse("");
        String prompt = fullContext + "\n\n" + query;
        if (estimateTokens(prompt) <= contextLimit) return prompt;
        
        // Level 1: top-5
        String top5 = results.stream().limit(5)
            .map(r -> r.content)
            .reduce((a, b) -> a + "\n---\n" + b)
            .orElse("");
        prompt = top5 + "\n\n" + query;
        if (estimateTokens(prompt) <= contextLimit) return prompt;
        
        // Level 3: 紧急模式
        String top3 = results.stream().limit(3)
            .map(r -> r.content)
            .reduce((a, b) -> a + "\n" + b)
            .orElse("");
        return "基于以下信息回答：\n" + top3 + "\n\n问题：" + query;
    }
    
    private static int getModelLimit(String model) {
        if (model.contains("ai-4o")) return 128000;
        if (model.contains("claude")) return 200000;
        return 16000;
    }
}
```

📊 模型上下文窗口映射表

`AI-4o` = 128K | `Claude 3.5 Sonnet` = 200K | `AI-3.5` = 16K | `DeepSeek` = 64K  
context\_limit = model\_limit × 0.7（30% 留给 Response）

🔥 面试视角：降级不是截断

降级策略的核心不是"粗暴截断"，而是 **优先级裁剪** ：  
① 先裁低分 chunk（保高分的）→ ② 再裁老历史（保最近的）→ ③ 最后才紧急模式  

**面试要点** ：降级不是"截断"，而是"优先级裁剪"——保高分 chunk、保最近历史。

## 12.12 从零构建 RAG：不依赖外部向量数据库

大多数 RAG 教程第一步就是 `pip install chromadb` 或注册 Pinecone。但生产中很多场景不想引入新依赖——桌面应用、私有部署、小团队工具。

⚠️ 痛点：引入向量数据库的代价

- **部署复杂度** ：Milvus 需要 etcd + MinIO + S3，Qdrant 需要 Docker，Pinecone 需要云账号
- **运维成本** ：多一个组件就多一个故障点、多一个监控指标
- **桌面应用不现实** ：你不可能让用户装一个 Milvus 来运行你的桌面 App

### 12.12.1 嵌入式方案：SQLite 三件套

WaLiAPI 的做法： **SQLite 存数据 + BLOB 存向量 + 手写 HNSW + FTS5 全文索引** ，一个 `.db` 文件搞定。

```mermaid
flowchart TB
    kbs["kb_knowledge_bases<br/>知识库元数据"]
    docs["kb_documents<br/>文档记录 + content_hash"]
    chunks["kb_chunks<br/>分块 + BLOB 向量"]
    tasks["kb_tasks<br/>异步处理任务"]
    convs["kb_conversations<br/>对话历史"]
    sources["kb_sources<br/>来源导入记录"]
    embed["Embedding 渠道复用<br/>复用 LLM 网关的渠道调度"]
    sqlite["一个 SQLite .db 文件"]
    hnsw["HNSW 索引文件（.bin）<br/>bincode 序列化，内存映射加载"]
    fts5["FTS5 虚拟表<br/>SQLite 内置，BM25 排序"]
    kbs --> sqlite
    docs --> sqlite
    chunks --> sqlite
    tasks --> sqlite
    convs --> sqlite
    sources --> sqlite
    embed --> sqlite
    sqlite --> hnsw
    sqlite --> fts5
```

### 12.12.2 Embedding 渠道复用

如果你已经有一个 LLM API 网关（如 WaLiAPI），它已经有完善的渠道调度、重试、多渠道 fallback。 **为什么不直接复用？**

🔧 复用网关的 Embedding 调度

**不需要额外配置 API Key** ，直接复用用户已有的渠道设置：  
1\. 获取启用的渠道列表 → 2. 选择支持 embedding 模型的渠道 → 3. 逐个尝试，失败自动 fallback  

这意味着： **零额外 API Key、零额外配置、零额外服务** 。用户只要配好 LLM 渠道，知识库就能自动复用。

### 12.12.3 对比：外部向量数据库 vs 嵌入式方案

| 维度 | 外部向量数据库<br>(Milvus/Qdrant/Pinecone) | 嵌入式方案<br>(SQLite + BLOB + HNSW + FTS5) |
| --- | --- | --- |
| **依赖** | 独立服务 + Docker | 零外部依赖，一个.db 文件 |
| **部署** | 需部署 Milvus/Qdrant 服务 | 无需额外部署 |
| **运维** | 独立监控、备份、扩容 | 随主应用一起备份 |
| **适合规模** | 百万-亿级向量 | 万-百万级向量 |
| **成本** | 服务器/云费用 | 零额外成本 |
| **适合场景** | 大规模企业检索 | 桌面应用、小团队、私有部署 |

### 12.12.4 代码实现：SQLite BLOB 存向量

```python
import sqlite3
import struct
import numpy as np

# 将向量编码为 BLOB（二进制存储，比 JSON 省 75% 空间）
def encode_embedding(embedding: list[float]) -> bytes:
    return struct.pack(f'{len(embedding)}f', *embedding)

# 从 BLOB 解码向量
def decode_embedding(blob: bytes, dim: int) -> np.ndarray:
    return np.array(struct.unpack(f'{dim}f', blob), dtype=np.float32)

# 存储向量到 SQLite
conn = sqlite3.connect("knowledge.db")
cur = conn.cursor()

# 创建带 BLOB 向量列的表
cur.execute("""
    CREATE TABLE IF NOT EXISTS kb_chunks (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        embedding BLOB,           -- 向量二进制存储
        embedding_dim INTEGER,    -- 向量维度
        metadata TEXT DEFAULT '{}'
    )
""")

# 插入一个 chunk（向量存为 BLOB）
embedding = [0.1, 0.2, 0.3, ...]  # 1536 维
cur.execute(
    "INSERT INTO kb_chunks (id, content, embedding, embedding_dim) VALUES (?, ?, ?, ?)",
    ("chunk_001", "函数内容...", encode_embedding(embedding), len(embedding))
)
conn.commit()

# 线性搜索（无索引时的 fallback）
def vector_search(query_embedding: list[float], top_k: int = 5) -> list:
    chunks = cur.execute("SELECT id, content, embedding, embedding_dim FROM kb_chunks").fetchall()
    results = []
    for chunk_id, content, blob, dim in chunks:
        if dim != len(query_embedding):
            continue
        emb = decode_embedding(blob, dim)
        score = np.dot(query_embedding, emb) / (
            np.linalg.norm(query_embedding) * np.linalg.norm(emb)
        )
        results.append((chunk_id, content, float(score)))
    results.sort(key=lambda x: x[2], reverse=True)
    return results[:top_k]

# FTS5 全文搜索
cur.execute("""
    CREATE VIRTUAL TABLE IF NOT EXISTS kb_chunks_fts 
    USING fts5(chunk_id, content, symbol_name)
""")

def fts5_search(query: str, top_k: int = 5) -> list:
    results = cur.execute(
        "SELECT chunk_id, content, bm25(kb_chunks_fts) as rank "
        "FROM kb_chunks_fts WHERE kb_chunks_fts MATCH ? ORDER BY rank LIMIT ?",
        (query, top_k)
    ).fetchall()
    return results

# 混合检索：向量 0.7 + FTS5 0.3
def hybrid_search(query: str, query_embedding: list[float], top_k: int = 5) -> list:
    vec_results = {r[0]: r[2] * 0.7 for r in vector_search(query_embedding, top_k * 2)}
    fts_results = {r[0]: abs(r[2]) * 0.3 for r in fts5_search(query, top_k * 2)}
    merged = {}
    for chunk_id, score in vec_results.items():
        merged[chunk_id] = merged.get(chunk_id, 0) + score
    for chunk_id, score in fts_results.items():
        merged[chunk_id] = merged.get(chunk_id, 0) + score
    return sorted(merged.items(), key=lambda x: x[1], reverse=True)[:top_k]
```

```java
import java.sql.*;
import java.nio.ByteBuffer;
import java.util.*;

public class SQLiteVectorStore {
    private Connection conn;
    
    // 向量编码
    public static byte[] encodeEmbedding(float[] emb) {
        ByteBuffer buf = ByteBuffer.allocate(emb.length * 4);
        for (float v : emb) buf.putFloat(v);
        return buf.array();
    }
    
    // 向量解码
    public static float[] decodeEmbedding(byte[] blob, int dim) {
        ByteBuffer buf = ByteBuffer.wrap(blob);
        float[] emb = new float[dim];
        for (int i = 0; i < dim; i++) emb[i] = buf.getFloat();
        return emb;
    }
    
    // 余弦相似度
    public static double cosineSim(float[] a, float[] b) {
        double dot = 0, normA = 0, normB = 0;
        for (int i = 0; i < a.length; i++) {
            dot += a[i] * b[i]; normA += a[i] * a[i]; normB += b[i] * b[i];
        }
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }
    
    // 线性搜索
    public List vectorSearch(float[] queryEmb, int topK) throws SQLException {
        var stmt = conn.prepareStatement(
            "SELECT id, content, embedding, embedding_dim FROM kb_chunks");
        var rs = stmt.executeQuery();
        List results = new ArrayList<>();
        while (rs.next()) {
            int dim = rs.getInt("embedding_dim");
            if (dim != queryEmb.length) continue;
            float[] emb = decodeEmbedding(rs.getBytes("embedding"), dim);
            results.add(new SearchResult(
                rs.getString("id"), rs.getString("content"),
                cosineSim(queryEmb, emb)));
        }
        results.sort((a, b) -> Double.compare(b.score, a.score));
        return results.subList(0, Math.min(topK, results.size()));
    }
}
```

## 12.13 MCP + RAG：让任何 AI Agent 使用你的知识库

知识库建好了，但问题来了： **Claude Desktop 用不了、Cursor 用不了、Copilot 用不了**——每个 AI 工具各自为战，知识库成了孤岛。

⚠️ 痛点：知识库孤岛

你花了一周建好知识库，上传了所有项目文档，RAG 问答也跑通了。然后：  
• 用 Claude Desktop？连不上你的知识库。  
• 用 Cursor？得自己写插件。  
• 用 Copilot？没有知识库接口。  
• 自研 Agent？从头对接一遍。  

每个工具都要单独对接， **N 个工具 = N 套对接代码** 。

### 12.13.1 MCP 是什么？

**MCP（Model Context Protocol）** 是 Anthropic 推出的开放协议，标准化 AI 模型与外部工具的交互方式。你可以理解为： **USB-C 接口之于充电器，MCP 之于 AI 工具** 。

```mermaid
flowchart TB
    kb(["知识库（RAG）"])
    mcp["MCP Server<br/>JSON-RPC + SSE<br/>13 个工具"]
    claude["Claude Desktop"]
    cursor["Cursor"]
    copilot["Copilot"]
    custom["自研 Agent"]
    kb --> mcp
    mcp --> claude
    mcp --> cursor
    mcp --> copilot
    mcp --> custom
```

### 12.13.2 暴露 13 个 MCP 工具

| 分类 | 工具名 | 说明 |
| --- | --- | --- |
| **检索问答** | `search` | 语义搜索知识库 |
| | `ask` | RAG 问答（检索 + 生成） |
| | `list_knowledge_bases` | 列出所有知识库 |
| **文档管理** | `read_document` | 读取文档内容 |
| | `upload_document` | 上传文档 |
| | `delete_document` | 删除文档 |
| | `list_documents` | 列出知识库的文档 |
| **知识库管理** | `create_kb` | 创建知识库 |
| | `update_kb` | 更新知识库配置 |
| | `delete_kb` | 删除知识库 |
| | `get_kb_stats` | 获取知识库统计 |
| | `build_index` | 构建 HNSW 索引 |
| **来源导入** | `import_source` | 从 Git/URL/本地目录导入 |

### 12.13.3 instructions 注入

Agent 首次连接 MCP Server 时，自动注入系统提示，引导 Agent 优先使用 `ask` / `search`：

```
你已连接到知识库 MCP 服务。

**优先使用以下工具：**
- ask: 直接提问，系统会自动检索+生成回答
- search: 语义搜索知识库内容

**反模式提醒：**
- ❌ 不要用 read_document 读取整个文档再自己分析
- ❌ 不要用 list_documents 遍历所有文档
- ✅ 直接用 ask 提问，让系统检索最相关内容

**支持的文件格式：** md, txt, pdf, docx, code (rs/py/ts/js/go/java)
```

### 12.13.4 代码实现：MCP 工具定义

```python
# MCP 工具定义（JSON-RPC 2.0 格式）
MCP_TOOLS = [
    {
        "name": "search",
        "description": "语义搜索知识库，返回最相关的文档片段",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "搜索查询"},
                "kb_id": {"type": "string", "description": "知识库 ID（可选，不填则搜索所有）"},
                "top_k": {"type": "integer", "default": 5},
            },
            "required": ["query"],
        },
    },
    {
        "name": "ask",
        "description": "基于知识库内容回答问题（RAG 问答）",
        "inputSchema": {
            "type": "object",
            "properties": {
                "question": {"type": "string", "description": "问题"},
                "kb_id": {"type": "string"},
                "model": {"type": "string", "default": "ai-4o"},
                "history": {"type": "array", "items": {"type": "object"}},
            },
            "required": ["question"],
        },
    },
    {
        "name": "build_index",
        "description": "为知识库构建 HNSW 向量索引",
        "inputSchema": {
            "type": "object",
            "properties": {
                "kb_id": {"type": "string", "description": "知识库 ID"},
            },
            "required": ["kb_id"],
        },
    },
    # ... 共 13 个工具
]

# 处理 MCP 请求
async def handle_mcp_request(method: str, params: dict) -> dict:
    if method == "tools/call":
        tool_name = params["name"]
        arguments = params["arguments"]
        
        if tool_name == "search":
            results = await retriever.search_all(
                pool, await embed([arguments["query"]]),
                arguments.get("top_k", 5), mcp_only=True
            )
            return {"content": [{"type": "text", "text": json.dumps(results)}]}
        
        elif tool_name == "ask":
            answer = await rag.ask(
                pool, arguments.get("kb_id", ""),
                arguments["question"],
                embedding_model, arguments.get("model", "ai-4o"),
                top_k=5, mcp_only=True,
                history=arguments.get("history", []),
            )
            return {"content": [{"type": "text", "text": answer.answer}]}
        
        elif tool_name == "build_index":
            await retriever.build_index(pool, arguments["kb_id"], progress_cb)
            return {"content": [{"type": "text", "text": "索引构建完成"}]}
    
    elif method == "tools/list":
        return {"tools": MCP_TOOLS}
```

```java
import com.fasterxml.jackson.databind.*;
import java.util.*;

// MCP 工具定义
List> mcpTools = List.of(
    Map.of(
        "name", "search",
        "description", "语义搜索知识库",
        "inputSchema", Map.of(
            "type", "object",
            "properties", Map.of("query", Map.of("type", "string")),
            "required", List.of("query")
        )
    ),
    Map.of(
        "name", "ask",
        "description", "RAG 问答",
        "inputSchema", Map.of(
            "type", "object",
            "properties", Map.of("question", Map.of("type", "string")),
            "required", List.of("question")
        )
    )
    // ... 共 13 个工具
);

// 处理 MCP 请求
Map handleMcpRequest(String method, Map params) {
    if ("tools/list".equals(method)) {
        return Map.of("tools", mcpTools);
    }
    if ("tools/call".equals(method)) {
        String toolName = (String) params.get("name");
        Map args = (Map) params.get("arguments");
        switch (toolName) {
            case "search":
                return Map.of("content", searchAll((String) args.get("query")));
            case "ask":
                return Map.of("content", ragAsk((String) args.get("question")));
        }
    }
    return Map.of();
}
```

🔥 面试视角：MCP 解决了什么问题？

**MCP 解决的是"工具调用标准化"问题** 。没有 MCP，每个 AI 工具都要单独对接知识库；有了 MCP，知识库只需要实现一次 MCP 协议，所有支持 MCP 的 Agent 都能直接使用。  
**RAG + MCP = 知识库即服务**——一个知识库，同时服务 Claude Desktop、Cursor、Copilot 和自研 Agent。

## 12.14 Deep Research：多轮迭代检索-分析-综合

Agentic RAG 解决了"检索结果够不够"的问题，但面对 **研究性问题**——"分析我们系统所有模块的技术选型和设计权衡"——单轮检索+反思还是不够。

⚠️ 痛点：复杂研究性问题

用户问"`分析我们系统所有模块的技术选型和设计权衡`"，这需要：  
• 第 1 轮：检索架构概览  
• 第 2 轮：检索每个模块的技术选型  
• 第 3 轮：检索每个模块的设计权衡  
• 第 4 轮：检索已知问题和改进方向  
• 最后：综合所有发现，生成研究报告  

Agentic RAG 的反思循环最多 3 轮，且侧重"信息够不够"而非"信息全不全"。

### 12.14.1 Deep Research 流程

```mermaid
flowchart TB
    question(["用户问题"])
    round1["第 1 轮检索<br/>检索架构概览 / 模块列表"]
    analyze1["分析发现<br/>识别 6 个模块，每个需深入"]
    follow1["生成追问<br/>模块 A 技术选型？模块 B 设计权衡？"]
    round2["第 2 轮检索<br/>检索模块详情 / 技术选型理由"]
    analyze2["分析发现<br/>3 个设计权衡，改进方向未覆盖"]
    follow2["生成追问<br/>已知问题？改进方向？"]
    roundN["第 N 轮检索"]
    report(["综合报告<br/>技术选型 + 设计权衡 + 改进方向"])
    question --> round1 --> analyze1 --> follow1 -->|追问| round2
    round2 --> analyze2 --> follow2 -->|追问| roundN
    roundN -->|信息充分| report
    follow2 -->|无需再检| report
```

### 12.14.2 Deep Research vs Agentic RAG

| 维度 | Agentic RAG | Deep Research |
| --- | --- | --- |
| **核心循环** | 检索 → 反思 → 再检索 | 检索 → 分析 → 追问 → 再检索 → 综合 |
| **侧重** | 信息够不够 | 信息全不全 |
| **思维模式** | 答题思维 | 调研思维 |
| **输出** | 简短回答 | 综合报告 |
| **典型场景** | "限流策略和降级策略分别是什么？" | "分析所有模块的技术选型和设计权衡" |
| **迭代次数** | 通常 ≤ 3 轮 | 通常 3-10 轮 |

### 12.14.3 代码实现：Deep Research 核心循环

```python
async def deep_research(
    question: str,
    kb_id: str,
    max_rounds: int = 5,
) -> str:
    """多轮迭代检索-分析-综合"""
    all_findings = []      # 所有发现
    all_sources = []       # 所有引用来源
    
    current_query = question
    
    for round_num in range(max_rounds):
        # 1. 检索
        results = await hybrid_search(current_query, kb_id, top_k=10)
        if not results:
            break
        
        all_sources.extend(results)
        
        # 2. 分析：LLM 分析当前检索结果，提取发现 + 生成追问
        analysis_prompt = f"""
        原始问题：{question}
        当前检索结果：{format_results(results)}
        已有发现：{all_findings}
        
        请分析：
        1. 从当前检索结果中提取了哪些新发现？
        2. 还缺少什么信息？生成下一步检索查询。
        3. 如果信息已充分，回复"信息充分"。
        """
        analysis = await llm.invoke(analysis_prompt)
        
        if "信息充分" in analysis:
            break
        
        # 3. 提取发现
        findings = extract_findings(analysis)
        all_findings.extend(findings)
        
        # 4. 生成追问
        current_query = extract_next_query(analysis)
    
    # 5. 综合报告
    synthesis_prompt = f"""
    原始问题：{question}
    所有发现：{all_findings}
    所有来源：{all_sources}
    
    请综合以上信息，生成一份完整的研究报告。
    """
    report = await llm.invoke(synthesis_prompt)
    return report

# 使用示例
report = await deep_research(
    "分析 WaLiAPI 所有模块的技术选型和设计权衡",
    kb_id="waliapi-docs",
    max_rounds=5,
)
print(report)  # 输出综合研究报告
```

```java
import java.util.*;

public String deepResearch(String question, String kbId, int maxRounds) {
    List allFindings = new ArrayList<>();
    String currentQuery = question;
    
    for (int round = 0; round < maxRounds; round++) {
        // 1. 检索
        List results = hybridSearch(currentQuery, kbId, 10);
        if (results.isEmpty()) break;
        
        // 2. 分析
        String analysis = llm.invoke(String.format(
            "原始问题: %s\n已有发现: %s\n提取发现或回复信息充分",
            question, String.join("\n", allFindings)
        ));
        
        if (analysis.contains("信息充分")) break;
        
        // 3. 提取发现 + 生成追问
        allFindings.add(extractFindings(analysis));
        currentQuery = extractNextQuery(analysis);
    }
    
    // 4. 综合报告
    return llm.invoke(String.format(
        "原始问题: %s\n所有发现: %s\n生成综合研究报告",
        question, String.join("\n", allFindings)
    ));
}
```

🔥 面试视角：Deep Research vs Agentic RAG

**Agentic RAG** 是"答题思维"——检索→反思够不够→不够再搜→够了就答。  
**Deep Research** 是"调研思维"——检索→分析发现了什么→追问还缺什么→再搜→最后综合成报告。  

核心区别： **Agentic RAG 侧重"信息够不够"（宽度），Deep Research 侧重"信息全不全"（深度）** 。

📊 本章知识图谱

围绕"让 Agent 拥有外挂知识库"的一条完整链路：

- **12.1-12.2** ：为什么需要 RAG → 文档处理、向量化、存储、检索、生成五阶段（ *基础* ）
- **12.3** ：向量检索 → 混合检索 → 重排序的三级检索策略（ *检索* ）
- **12.4-12.5** ：Query 改写、HyDE、父子分块与 Agent + RAG（ *优化* ）
- **12.6-12.8** ：生产级 RAG 架构、GraphRAG、Agentic RAG（ *架构* ）
- **12.9-12.10** ：tree-sitter 代码分块与 HNSW 索引（ *工程* ）
- **12.11-12.12** ：Token 预算管理与 SQLite 嵌入式方案（ *落地* ）
- **12.13-12.14** ：MCP 集成与 Deep Research（ *服务化* ）

🗺️ 系列与关联笔记

- **本篇所属系列**（小傅哥「AI Agent 智能体」）：
  - 第1章 [大模型与 Agent 基础概念](./第1章-大模型与Agent基础概念.md) — Embedding 与 RAG 基础
  - 第2章 [什么是 AI Agent](./第2章-什么是AIAgent.md) — Agent 的知识获取方式
  - 第3章 [你的第一个 Agent：天气查询助手](./第3章-你的第一个Agent-天气查询助手.md) — 工具调用的最简形态
  - 第4章 [提示词工程：与 LLM 沟通的语言](./第4章-提示词工程-与LLM沟通的语言.md) — 检索结果的上下文组装
  - 第5章 [上下文工程：给 LLM 发送的内容](./第5章-上下文工程-给LLM发送的内容.md) — Token 预算与裁剪
  - 第6章 [ReAct：让 Agent 学会思考](./第6章-ReAct-让Agent学会思考.md) — Agentic RAG 的推理基础
  - 第7章 [Agent 的记忆系统](./第7章-Agent的记忆系统.md) — 长期记忆与向量检索
  - 第8章 [意图识别与决策中枢](./第8章-意图识别与决策中枢.md) — 何时触发检索的决策
  - 第9章 [Agent 运行时：Loop 引擎与沙箱](./第9章-Agent运行时-Loop引擎与沙箱.md) — 检索工具的运行环境
  - 第10章 [Harness 工程：大脑的工程化外壳](./第10章-Harness工程-大脑的工程化外壳.md) — Web Search + MCP 组件
  - 第11章 [工业级 Harness 解剖：deepseek-harness-java](./第11章-工业级Harness解剖-deepseek-harness-java.md) — 上一章
  - **第12章 RAG：检索增强生成（本篇）**
  - 第13章 [LLM-Wiki：知识编译与持久化](./第13章-LLM-Wiki-知识编译与持久化.md) — 下一章，另一种知识获取方式
- **站内延伸阅读**：
  - 向量数据库与语义检索 → [什么是向量数据库](./什么是向量数据库.md)、[词袋法与 TF-IDF](./词袋法与TF-IDF.md)
  - FAQ 相似问题匹配的检索实践 → [FAQ 相似问题匹配](./FAQ相似问题匹配.md)
  - LangGraph 编排 RAG 工作流 → [LangGraph 入门](./LangGraph-入门.md)
  - 结构化输出与结果解析 → [LLM 调用结果解析](./LLM调用结果解析.md)

📋 八股总结 — 面试高频考点

Q1: RAG 的原理是什么？和微调有什么区别？

**RAG 原理** ：在生成回答前，先从外部知识库检索相关文档，将检索结果作为上下文喂给 LLM 生成回答。  

**与微调的区别** ：RAG 是"外挂知识库"，不改模型参数，知识实时更新，成本低；微调是"内化知识"，修改模型参数，适合定制风格/格式，成本高。最佳实践是两者结合：微调改善输出风格，RAG 提供最新知识。

Q2: 向量数据库和传统数据库有什么区别？

传统数据库做精确匹配（WHERE id=123），向量数据库做 **相似度搜索** （找到最接近的 K 个向量）。向量数据库使用 ANN（近似最近邻）算法索引，如 HNSW、IVF，能在百万级向量中毫秒返回结果。主流方案：Chroma（原型）、Pinecone（云托管）、Milvus（大规模自部署）、pgvector（PostgreSQL 插件）。

Q3: 什么是混合检索？为什么要做重排序？

**混合检索** ：BM25（关键词匹配）+ 向量检索（语义匹配）加权融合。BM25 擅长精确关键词（如"AI-4o"），向量擅长语义（如"大语言模型"）。  

**重排序** ：向量检索召回快但精度有限，用 Cross-Encoder 对候选集逐一精细打分。两阶段：先快召回 Top-50（毫秒级），再精排序 Top-5（百毫秒级），兼顾速度和精度。

Q4: RAG 系统如何评估？

从两个阶段评估：  
**检索质量** ：召回率（相关文档是否被检索到）、精确率（检索结果中有多少相关）、MRR（平均倒数排名）。  
**生成质量** ：忠实度（回答是否基于检索内容，有没有幻觉）、相关性（回答是否切题）、完整性（是否覆盖了用户问题的所有方面）。可用 Ragas 框架自动化评估。

Q5: 如何解决 RAG 检索不到相关文档的问题？

① **Query 改写** ：用 LLM 改写用户问题，生成多个角度的查询并行检索；  
② **HyDE** ：先让 LLM 生成假回答，用假回答去检索（语义更丰富）；  
③ **调整分块策略** ：chunk\_size 太大不精确，太小语义不完整，尝试 512-1024；  
④ **混合检索** ：加入 BM25 关键词检索，弥补向量检索关键词匹配弱的缺陷；  
⑤ **增加召回量** ：先召回 Top-20，再用 Reranker 精选 Top-5。

Q6: RAG 检索出的内容相互冲突，Agent 该怎么取舍？

企业知识库文档版本多、来源杂，冲突是常态。三种策略：  

**① 元数据加权排序** ：根据文档的发布时间、权威等级赋予不同权重，优先采信 **高权威 + 最新** 的内容。时间维度和权威维度双重保障。  

**② 多智能体辩论（Multi-Agent Debate）** ：让不同 Agent 分别对应冲突的文档内容，相互对比论证，梳理出矛盾点，筛选出逻辑最通顺的答案。用"辩论"机制替代"单点裁决"。  

**③ 强制溯源** ：要求 Agent 输出答案必须附带检索来源，方便用户最终校验核对。把最终裁决权交给人类。  

面试要点：不能只说"取最新的"，要展示元数据加权+多Agent辩论+溯源三重保障的组合思维。

Q7: 企业 RAG 怎么解决权限隔离问题？会不会泄露涉密数据？

这是企业落地 RAG 的硬性安全要求，面试高频追问。我的解决方案是 **RAG权限对齐** ：  

**存入阶段** ：在向量数据库存入数据时，给每一条向量绑定对应的访问控制权限元数据（如部门、角色、保密等级）。  

**检索阶段** ：用户发起检索请求时，系统自动带入当前用户的身份权限做过滤。  

**关键点** ：不是在"结果返回后"做过滤（可能已泄露敏感信息到上下文），而是 **在向量检索的源头就完成数据隔离** 。从根本上杜绝普通用户查到高管敏感数据的问题。  

面试要点：强调"源头过滤"而非"事后过滤"，体现对数据安全闭环的理解。

Q8: 面对新闻/股价等实时更新知识库，RAG 怎么适配？

实时性是 RAG 落地的关键挑战。三种机制：  

**① 动态路由 Agent** ：先判断用户问题是否需要实时数据。需要实时 → 优先调用搜索/实时 API，不检索静态向量库；不需要 → 正常走向量库检索。类似"先思考再行动"的智能分发。  

**② 流式增量更新** ：通过消息队列监听知识库的实时变动，动态新增/更新向量数据，不用全量重构。增量更新效率高。  

**③ 缓存失效机制** ：给高频问题设置缓存时效，元数据更新后立刻清空旧缓存，保存答案的时效性，避免返回过期信息。  

面试要点：三机制覆盖"判断要不要实时"（路由）、"怎么更新"（增量）、"怎么保证不过期"（缓存失效），体现全链路思维。

Q9: 怎么系统提升 RAG 问答准确率？三层体系是什么？

这是最综合的一道题，需要展示"从解析到检索到生成全链路"的完整体系思维：  

**第一层：深度解析层——解决文档拆分错乱**  
传统按字符切分会打断表格/标题/正文的关联。我用 **布局感知解析模型** ，把文档识别成标题、正文、表格、列表等完整模块， **按标题层级切块** ，保证每一段内容语义完整不会断裂。核心思路：先理解文档结构，再按结构切。  

**第二层：检索增强层——多阶段精准检索**  
① **向量检索 + BM25 关键词检索混合模式** ：兼顾语义匹配和专有名词匹配。单一向量检索会丢掉精确关键词匹配能力。  
② **重排序模型对初筛内容精排** ：这是提升准确率 **性价比最高** 的操作。初筛粗选 → 精排精选，二次提纯。  
③ **扩展 Query 生成多个同义问题并行检索** ：解决用户提问太简短、信息不全的问题。一个问题变成多个角度同时检索。  

**第三层：生成校验层——实现自我纠错**  
答案生成前，Agent 做两次自检：  
**第一检** ：判断检索内容是否足够回答问题 → 不足就重新检索。  
**第二检** ：核对答案内容是否全部来自检索结果 → 杜绝无依据的幻觉输出。  

面试要点：三层体系覆盖解析（输入端）、检索（中间端）、生成（输出端），体现全链路精度提升而非单点优化。

Q10: GraphRAG 和向量 RAG 的区别是什么？各自适合什么场景？

**核心区别在检索方式** ：向量 RAG 做语义相似度搜索，检索的是"像"的文本块；GraphRAG 从文档中抽取实体和关系构建知识图谱，检索时做图遍历，找到的是"有关联"的信息。  

**向量 RAG 擅长** ：事实性问答（"RAG 是什么？"），单点查询，毫秒级响应，构建成本低。  
**GraphRAG 擅长** ：多跳推理（"A 公司 CEO 毕业于哪所大学？"需要跨文档追溯），关系分析（"这个故障影响哪些下游服务？"），全局摘要，跨文档关联。  

**GraphRAG 的代价** ：构建成本高（LLM 抽取实体关系消耗大量 Token），维护复杂（文档更新需同步更新图谱），有实体歧义问题（"苹果"是公司还是水果）。  

**最佳实践** ：混合使用。向量 RAG 做日常问答（90% 场景），GraphRAG 做复杂关联分析（10% 场景）。面试要点是展示"不是 GraphRAG 替代向量 RAG，而是互补"的思维。

Q11: Agentic RAG 什么时候触发检索？和传统 RAG pipeline 有什么本质区别？

**本质区别** ：传统 RAG 是固定流水线（Query → Retrieve → Generate），每次提问都检索且只检索一次；Agentic RAG 引入 Agent 做动态决策，具备三个传统 RAG 没有的能力：  

**① 决策能力（是否检索）** ：Agent 判断问题类型——简单问题（"你好"、"1+1"）直接回答不检索，事实性问题才触发检索。触发信号包括：问题类型判断、知识边界检测（超出训练数据）、领域关键词匹配、用户显式要求。  

**② 反思能力（够不够）** ：每轮检索后，Agent 评估已有文档是否足以完整回答问题。不足则指出缺什么，触发再检索。  

**③ 迭代能力（换角度重搜）** ：根据反思结果改写 Query，换角度重新检索。比如第 1 轮搜"限流策略"，反思发现还缺"降级策略"，第 2 轮改搜"降级策略"。  

**防止死循环** ：设最大检索次数（通常 3 轮），超过则用已有信息生成。面试要点：强调"决策+反思+迭代"三重能力，这是从"工具"升级为"智能体"的关键。

Q12: 什么是 tree-sitter 符号感知分块？为什么代码 RAG 需要它？

传统按字符切分会截断函数/类，检索到的代码片段不完整——函数签名丢了、参数定义丢了，AI 根本看不懂。  

**tree-sitter** 构建 AST，按符号边界（函数/类/方法/结构体）切分，每个 chunk 带 `symbol_name`/`symbol_kind`/`line_start`/`line_end` 元数据。检索时可以按符号类型过滤： **先 hybrid\_search 再 filter\_by\_symbol(results, "function")** ，只返回函数定义，过滤掉注释和 import。  

支持 7 种语言：TS/TSX/JS/Python/Rust/Go/Java。面试要点：代码 RAG 和文本 RAG 的核心区别在于 **"分块策略"和"检索过滤"**——不是按字符切，是按 AST 符号切；不是盲目返回，是按符号类型过滤。

Q13: HNSW 索引的原理是什么？为什么不直接用线性扫描？

**HNSW（分层小世界图）** ：上层稀疏（高速公路），下层稠密（城市道路），搜索时从上层快速定位区域，再在下层精细搜索。使用贪心最佳优先搜索 + 优先级队列。  

**性能对比** ：10 万向量线性扫描 O(n) = 10 万次距离计算 ≈ 200ms；HNSW O(log n) ≈ 17 次距离计算 ≈ 2ms。 **快了 100 倍** 。  

余弦距离 = 1 - cosine\_similarity。纯手写 HNSW + bincode 序列化到本地文件，不依赖外部向量数据库。  

面试要点：HNSW 是 **用空间换时间**——构建图需要额外内存（每个节点存邻居指针），但搜索从 O(n) 降到 O(log n)，代价远小于收益。

Q14: RAG 系统中 Token 超限怎么办？降级策略怎么设计？

**Token 估算** ：ASCII ~4 字符/token，CJK ~2 字符/token。`context_limit = model_limit × 0.7`（30% 留给 Response）。  

**三级降级** ：  
Level 1 裁低分 chunk（保留高分 + 完整历史）→ Level 2 裁历史只留最近 2 条（保留高分 chunk）→ Level 3 紧急模式（无历史，top-3 chunk，简化 prompt）。  

面试要点：降级不是"截断"，而是 **"优先级裁剪"**——保高分 chunk（检索质量优先）、保最近历史（对话连贯性优先），不是简单砍掉尾部。

Q15: 如何在不引入外部向量数据库的情况下实现 RAG？

**SQLite 三件套** ：SQLite 存数据 + BLOB 存向量（二进制序列化，比 JSON 省 75% 空间）+ 手写 HNSW 索引 + FTS5 全文索引。一个 `.db` 文件搞定存储 + 向量 + 全文检索，零外部依赖。  

**Embedding 复用** ：如果已有 LLM API 网关，复用其渠道调度做向量化，零额外 API Key、零额外配置。  

适合中小规模知识库（万级 chunk），大规模仍需 Milvus/Qdrant。面试要点：不是"用什么向量数据库"，而是 **"根据场景选择合适的方案"**——嵌入式方案适合桌面应用、小团队、私有部署。

Q16: MCP 如何让 AI Agent 使用知识库？

**MCP（Model Context Protocol）** 暴露 search/ask/build\_index 等 13 个工具，任何 Agent 通过 JSON-RPC 调用。instructions 注入引导 Agent 优先用 ask/search，避免反模式（用 read\_document 遍历整个文档）。  

**一个知识库同时服务 Claude Desktop、Cursor、Copilot 和自研 Agent**——不需要为每个工具单独对接。  

面试要点：MCP 解决的是 **"工具调用标准化"问题** ，就像 USB-C 之于充电器。RAG + MCP = **知识库即服务** 。

Q17: Deep Research 和 Agentic RAG 有什么区别？

**Agentic RAG** ：检索 → 反思 → 再检索，侧重"信息够不够"，输出简短回答，通常 ≤ 3 轮。是 **"答题思维"** 。  

**Deep Research** ：检索 → 分析 → 追问 → 再检索 → 综合，侧重"信息全不全"，输出综合报告，通常 3-10 轮。是 **"调研思维"** 。  

典型场景对比："限流策略和降级策略分别是什么？"用 Agentic RAG；"分析所有模块的技术选型和设计权衡"用 Deep Research。  

面试要点：Agentic RAG 侧重 **宽度** （够不够），Deep Research 侧重 **深度** （全不全）。不是替代关系，是互补关系。

单选题

1\. RAG 的核心思想是什么？

A 把知识微调进模型参数

B 在生成回答前先从外部知识库检索相关文档，作为上下文喂给 LLM

C 用更大的模型来提升回答质量

D 把所有文档都放进 Prompt

**解析：** RAG = Retrieval-Augmented Generation，先检索再生成。不改模型参数，知识实时更新。

单选题

2\. 向量数据库检索使用什么算法？

A B-Tree 索引

B 哈希索引

C 近似最近邻搜索（ANN）

D 全文倒排索引

**解析：** 向量数据库使用 ANN（Approximate Nearest Neighbor）算法，如 HNSW、IVF，在百万级向量中毫秒返回结果。

多选题

3\. 以下哪些是 RAG 相比纯 LLM 的优势？（多选）

A 知识可以实时更新

B 回答可以引用来源

C 完全消除幻觉

D 无需重新训练模型

**解析：** RAG 减少幻觉但不能完全消除。其他三项都是 RAG 的优势。

单选题

4\. 混合检索（BM25 + 向量检索）的优势是？

A 运行速度更快

B 同时具备关键词精准匹配和语义匹配能力

C 减少 Token 消耗

D 不需要 Embedding 模型

**解析：** BM25 擅长精确关键词匹配（如"AI-4o"），向量检索擅长语义匹配。混合检索取两者之长。

单选题

5\. 重排序（Reranker）的作用是？

A 加快检索速度

B 对召回的候选集做精细打分，提高检索精度

C 减少向量维度

D 压缩文档大小

**解析：** 两阶段检索：先快召回 Top-50，再用 Cross-Encoder 精排 Top-5。Reranker 精度高但慢，只用于小规模候选集。

多选题

6\. RAG 高级优化技巧包括？（多选）

A Query 改写（生成多个角度的查询）

B HyDE（用假回答去检索）

C 父子分块（小块检索、大块生成）

D 增加 LLM 参数量

**解析：** Query改写、HyDE、父子分块都是 RAG 优化技巧。增加 LLM 参数量与 RAG 优化无关。

单选题

7\. 在 Agent + RAG 架构中，Agent 的作用是？

A 替代 LLM 生成回答

B 自主决定何时检索、检索什么、是否需要重新检索

C 替代向量数据库存储文档

D 提高 Embedding 速度

**解析：** Agent 将 RAG 作为工具使用，自主判断：简单问题不检索，复杂问题多轮检索，检索结果不相关则换关键词重搜。

单选题

8\. 文档分块时 chunk\_overlap 的作用是？

A 减少存储空间

B 保持块间上下文连贯，避免在句子中间截断丢失语义

C 加快检索速度

D 提高 Embedding 质量

**解析：** chunk\_overlap 让相邻块有重叠部分，保持上下文连贯。经验值是 chunk\_size 的 10-15%。

单选题

9\. GraphRAG 相比向量 RAG 的核心优势是什么？

A 检索速度更快

B 支持多跳推理和跨文档关联分析

C 构建成本更低

D 不需要 LLM 参与

**解析：** GraphRAG 通过知识图谱的实体关系遍历，支持多跳推理（A→B→C→D）和跨文档关联分析，这是向量 RAG 做不到的。但 GraphRAG 构建成本更高、速度更慢。

单选题

10\. Agentic RAG 中，Agent 什么时候决定不检索？

A 问题包含关键词时

B 简单问题如闲聊或算术题，或已有文档信息充分时

C 每次提问都不检索

D 用户没有明确要求时

**解析：** Agent 通过问题类型判断（闲聊/算术跳过）、知识边界检测、信息充分性评估来决定是否检索。简单问题直接回答，已有文档充分也不再检索。

多选题

11\. Agentic RAG 防止死循环的关键设计包括哪些？（多选）

A 最大检索次数限制（通常 3 轮）

B 每轮检索后反思评估信息充分性

C 每轮改写 Query 避免重复结果

D 使用更大的 LLM 模型

**解析：** 防止死循环三要素：最大检索次数限制（硬兜底）、反思评估（避免无意义重复）、Query 改写递进（避免相同查询返回相同结果）。使用更大模型与防死循环无关。

单选题

12\. 以下哪个场景最适合用 GraphRAG 而非向量 RAG？

A "RAG 是什么？"——事实性问答

B "我们系统中 A 服务的故障影响了哪些下游服务？"——关系分析

C "今天天气怎么样？"——实时查询

D "帮我总结这篇文章"——单文档摘要

**解析：** 关系分析需要遍历服务依赖图（A→B→C），是 GraphRAG 的黄金场景。事实性问答、实时查询、单文档摘要用向量 RAG 即可。

单选题

13\. tree-sitter 符号感知分块的核心优势是什么？

A 分块速度更快

B 按函数/类/方法边界切分，检索返回完整代码结构而非截断片段

C 减少向量维度

D 不需要 Embedding 模型

**解析：** tree-sitter 构建 AST 按符号边界切分，每个 chunk 带 symbol\_name/symbol\_kind 元数据，检索时可以按符号类型过滤。

单选题

14\. HNSW 索引的搜索复杂度是？

A O(n)

B O(n²)

C O(log n)

D O(1)

**解析：** HNSW 通过分层小世界图实现近似最近邻搜索，搜索复杂度从线性扫描的 O(n) 降到 O(log n)。

单选题

15\. RAG 系统中 Token 降级策略的 Level 2 是什么？

A 移除所有上下文

B 移除低分 chunk，保留高分 chunk 和完整历史

C 只保留最近 2 条历史，保留高分 chunk

D 无历史、top-3 chunk、简化 prompt

**解析：** Level 1 裁低分 chunk，Level 2 裁历史只留最近 2 条，Level 3 紧急模式无历史 top-3。

多选题

16\. 以下哪些是"不依赖外部向量数据库"实现 RAG 的关键组件？（多选）

A SQLite BLOB 存储向量

B 手写 HNSW 索引

C FTS5 全文索引

D Redis 缓存

**解析：** SQLite BLOB + HNSW + FTS5 三件套可以实现零外部依赖的 RAG。Redis 缓存不是必需组件。

单选题

17\. MCP 协议在 RAG 中的作用是？

A 替代向量数据库

B 将 RAG 能力标准化暴露给任何 AI Agent 调用

C 加快 Embedding 速度

D 替代 LLM 生成回答

**解析：** MCP 把 search/ask 等工具标准化暴露，Claude Desktop/Cursor/自研 Agent 都能通过 JSON-RPC 调用同一个知识库。

单选题

18\. Deep Research 和 Agentic RAG 的核心区别是？

A Deep Research 不需要检索

B Deep Research 侧重多轮信息收集和综合报告，Agentic RAG 侧重反思和再检索

C Deep Research 只用一次检索

D Agentic RAG 不支持多轮对话

**解析：** Agentic RAG 是"检索→反思→再检索"的答题思维；Deep Research 是"检索→分析→追问→综合"的调研思维。
