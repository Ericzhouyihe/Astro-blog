---
title: "第26章 Agent 部署与运维"
published: 2026-12-10
tags:
  - Agent
  - 部署
  - 运维
  - CI-CD
  - 监控
  - 灰度
  - 面试题
category: Python 与 AI 应用开发
description: "Agent 部署与运维：生产级部署架构、K8s 多副本与滚动更新、CI/CD 流水线、灰度发布策略、指标监控、告警与 Trace 观测。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第26章 Agent 部署与运维](https://ai-agent-guide.xiaofuge.cn/#ch26)

## 第26章 Agent 部署与运维

从 Demo 到生产——部署、监控、灰度、CI/CD 全流程

## 26.1 Demo 能跑 ≠ 生产能用

在 Jupyter Notebook 里跑通一个 Agent Demo 只需要 30 分钟。但把它放到生产环境，面对真实用户、真实流量、真实故障，需要解决完全不同的问题。

这个鸿沟比想象中大得多。Demo 阶段的 Agent 跑在开发者的笔记本上：一个用户、一次请求、出错就重来。生产环境的 Agent 则要同时面对几百个并发会话，每个会话可能持续几十轮工具调用，任何一轮 LLM API 抖动、超时或限流都会传导到用户体验。更棘手的是，Agent 的"故障"往往是 **软性** 的——服务没挂，但回答质量下降了、步数失控了、Token 费用暴涨了。传统 Web 服务的"进程存活 = 健康"判断在 Agent 上完全不成立。

从 Demo 到生产，本质上是补上六块短板： **并发能力** （从单进程到多实例负载均衡）、 **故障韧性** （从崩溃重启到重试/降级/熔断）、 **可观测性** （从 print 调试到全链路 Trace）、 **发布安全** （从停机更新到灰度发布）、 **成本控制** （从不管不顾到预算告警）、 **安全合规** （从 Key 硬编码到密钥托管）。下面这张对照表概括了两者的差距：

🧪 Demo 级 Agent

- 单进程、单用户、无并发
- API Key 硬编码在代码里
- 没有日志，出了问题靠 print
- LLM 报错就直接崩溃
- 无限流、无重试、无超时
- 更新代码需要停机

🏭 生产级 Agent

- 多实例、负载均衡、高可用
- 密钥管理（Vault / KMS）
- 全链路日志 + 可观测性
- 优雅降级 + 自动重试 + 超时控制
- 限流 + 熔断 + 步数控制
- 蓝绿部署 / 灰度发布 / 滚动更新

## 26.2 生产级 Agent 部署架构

生产级 Agent 不是"一个会调 LLM 的 Web 服务"那么简单。它需要把 **不稳定的 LLM 调用** 和 **稳定的业务服务** 解耦，用一层代理（Proxy）来吸收 LLM 侧的抖动。这样无论底层模型是 OpenAI、Anthropic 还是国产模型，业务层都不需要感知。

下面这套五层架构经过大量生产验证，核心设计原则是： **无状态、可替换、可观测** 。无状态意味着 Agent Service 不保存会话，会话上下文放在 Redis，这样任何实例都能处理任何请求，配合负载均衡实现水平扩展。可替换意味着 LLM Proxy 屏蔽了具体模型，换模型只需改 Proxy 配置。可观测意味着每一层都埋点，Trace ID 贯穿全链路。

🏗️ 推荐架构：API Gateway + Agent Service + LLM Proxy

🌐

**API Gateway (Nginx / Kong)**

SSL 终止、限流、认证、请求路由

🤖

**Agent Service (多实例)**

Python/Java 服务，处理 Agent 逻辑，无状态可水平扩展

🔗

**LLM Proxy (自建网关)**

多模型路由、Key 轮换、缓存、降级、成本统计

💾

**数据层**

Redis（会话/缓存）+ PostgreSQL（持久化）+ 向量数据库（RAG）

📊

**监控层**

Prometheus（指标）+ Grafana（大屏）+ LangSmith/Langfuse（Trace）

### Dockerfile 模板

```
FROM python:3.11-slim

# 时区
ENV TZ=Asia/Shanghai
RUN ln -snf /usr/share/zoneinfo/$TZ /etc/localtime && echo $TZ > /etc/timezone

# 安装依赖
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 复制代码
COPY . .

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --retries=3 \
  CMD curl -f http://localhost:8080/health || exit 1

# 启动
EXPOSE 8080
CMD ["gunicorn", "--bind", "0.0.0.0:8080", "--workers", "4", \
     "--timeout", "120", "--access-logfile", "-", "app:app"]
```

### Docker Compose 部署

```
version: '3.8'

services:
  agent-app:
    build: .
    container_name: agent-app
    restart: on-failure:3       # 最多重启 3 次
    ports:
      - "8080:8080"
    environment:
      - REDIS_URL=redis://redis:6379
      - DB_URL=postgresql://user:pass@postgres:5432/agent
      - LLM_API_KEY=${LLM_API_KEY}   # 从 .env 读取
      - ENV=production
    depends_on:
      redis:
        condition: service_healthy
      postgres:
        condition: service_healthy
    deploy:
      resources:
        limits:
          memory: 2G
          cpus: '2.0'
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"

  redis:
    image: redis:7-alpine
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]

  postgres:
    image: postgres:16
    environment:
      POSTGRES_DB: agent
      POSTGRES_USER: user
      POSTGRES_PASSWORD: pass
    healthcheck:
      test: ["CMD", "pg_isready"]
```

## 26.3 CI/CD：持续集成与持续部署

Agent 的 CI/CD 与传统软件不同，需要额外关注 **Prompt 版本管理** 和 **评估回归** 。

传统软件的变更主要体现在代码上，代码变了行为才变，所以单元测试 + 集成测试就能守住质量底线。但 Agent 的行为由 **代码 + Prompt + 模型版本** 三者共同决定——你可能一行代码没改，只是优化了一句 System Prompt，或者上游模型悄悄升级了小版本，Agent 的回答质量就可能退化。而单元测试断言的是确定性输出，对 Agent 的非确定性文本输出几乎无能为力。

因此 Agent 的 CI/CD 流水线必须在"单元测试"和"部署"之间插入一个关键环节： **评估回归（Evaluation-Driven Deployment, EDD）** 。做法是维护一个覆盖核心场景的评估数据集（几十到几百条带标准答案的用例），每次提交都跑一遍，用 LLM-as-Judge 或规则打分。分数低于阈值（如 0.85）就阻断发布。这把"Prompt 改动"提升到了和"代码改动"同等的严肃级别。同时，Prompt 应该像代码一样进版本库、做 Diff 审查，而不是散落在工程师的本地文件里。

📝

**代码提交**

→

🧪

**单元测试**

→

📊

**评估回归**

→

🐳

**构建镜像**

→

🚀

**灰度发布**

→

📈

**全量上线**

🔑 Agent CI/CD 的特殊环节：评估回归

传统 CI 只跑单元测试（assert x == y）。Agent CI 需要额外跑 **评估数据集** （EDD），确保 Prompt 修改没有导致回答质量下降。如果评估分数低于阈值，CI 自动阻止发布。

```
name: Agent CI/CD

on:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      
      # 1. 单元测试
      - name: Run Unit Tests
        run: |
          pip install -r requirements.txt
          pytest tests/ --cov=app --cov-report=xml
      
      # 2. Agent 评估回归（关键！）
      - name: Run Evaluation Regression
        env:
          LLM_API_KEY: ${{ secrets.LLM_API_KEY }}
        run: |
          python -m eval.run_eval \
            --dataset eval/datasets/prod.json \
            --threshold 0.85 \
            --report eval/report.json
          # 如果评估分数 < 0.85，CI 失败，阻止发布
      
      # 3. 构建 Docker 镜像
      - name: Build Docker Image
        run: |
          docker build -t my-agent:${{ github.sha }} .
          docker tag my-agent:${{ github.sha }} my-agent:latest
      
      # 4. 灰度部署（10% 流量）
      - name: Deploy Canary
        run: |
          ./scripts/deploy.sh --canary --image my-agent:${{ github.sha }}
      
      # 5. 等待观察 5 分钟
      - name: Canary Observation
        run: sleep 300
      
      # 6. 检查灰度指标，决定全量 or 回滚
      - name: Promote or Rollback
        run: |
          METRICS=$(./scripts/check_canary.sh)
          if [ "$METRICS" = "healthy" ]; then
            ./scripts/deploy.sh --full --image my-agent:${{ github.sha }}
          else
            ./scripts/rollback.sh
            exit 1
          fi
```

## 26.4 灰度发布策略

Agent 的输出有随机性，新版本可能有未知问题。灰度发布让你 **先给一小部分用户用新版本** ，观察指标正常后再全量。

为什么 Agent 尤其需要灰度？因为它的缺陷很难在测试环境穷尽。一个修改过的 Prompt 在 100 条测试用例上表现完美，但面对线上千奇百怪的真实输入，可能会触发意想不到的失败模式：步数失控、工具调用参数错误、或是陷入某个推理死胡同。如果直接全量发布，所有用户同时受影响；而灰度发布把"爆炸半径"控制在 5-10% 的用户内，配合快速回滚，把损失降到最低。

对 Agent 来说，灰度观察的指标除了常规的错误率和延迟，还必须包括 **Agent 特有指标** ：任务成功率、平均步数、Token 消耗均值、以及抽样的回答质量评分。只有这些指标都不劣于旧版本，才值得放量。下面四种策略覆盖了从轻量到严格的灰度需求：

| 策略 | 方式 | 适合场景 |
| --- | --- | --- |
| **蓝绿部署** | 两套环境，一键切换 | 快速回滚、停机时间零 |
| **金丝雀发布** | 新版先承接 5%-10% 流量 | Agent 版本升级 |
| **A/B 测试** | 按用户分组，对比指标 | Prompt 效果对比 |
| **影子发布** | 新版处理真实请求但不返回结果 | 验证新 Agent 无副作用 |

### 金丝雀发布实现

```
# 10% 流量到新版本，90% 到旧版本
upstream agent_v1 {
    server agent-v1:8080;
}

upstream agent_v2 {
    server agent-v2:8080;
}

# 按用户 ID 哈希分配，同一用户始终命中同一版本
split_clients "${remote_addr}${http_user_id}" $agent_backend {
    10%  agent_v2;      # 10% 用户走新版本
    *    agent_v1;      # 90% 用户走旧版本
}

server {
    listen 80;
    
    location /api/agent {
        proxy_pass http://$agent_backend;
        proxy_set_header X-Canary $agent_backend;
        add_header X-Agent-Version $agent_backend;
    }
    
    # 紧急回滚：把 10% 改成 0%
}
```

## 26.5 监控与告警体系

生产环境必须做到 **5 分钟发现、5 分钟定位、5 分钟恢复** 。没有监控的 Agent 就像闭眼开车。

Agent 监控比传统服务复杂，因为故障是多层次的：进程可能活着但回答全错（质量故障）、延迟正常但 Token 消耗暴涨（成本故障）、成功率 100% 但用户疯狂点踩（体验故障）。所以监控不能只盯着 CPU 和 HTTP 状态码，必须下沉到 Agent 的业务语义层。

实践中要回答三个问题： **服务是否可用** （系统层/应用层）、 **Agent 是否聪明** （Agent 层成功率与质量）、 **账单是否失控** （LLM 层成本）。每一层都要设定明确的告警阈值并配好通知渠道，阈值太松会漏报、太紧会告警疲劳，通常按历史数据的 P95 上浮 20% 来定。下面这张表给出五层监控的具体指标和工具选型：

| 监控层 | 指标 | 工具 | 告警阈值 |
| --- | --- | --- | --- |
| **系统层** | CPU/内存/磁盘/网络 | Prometheus + Node Exporter | CPU > 80% |
| **应用层** | QPS/延迟/错误率 | Prometheus + Grafana | P99 > 10s |
| **Agent层** | 成功率/步数/Token消耗 | LangSmith / Langfuse | 成功率 < 85% |
| **LLM层** | API延迟/配额/费用 | 自定义 LLM Proxy | 费用 > 预算 80% |
| **业务层** | 用户满意度/投诉率 | 反馈系统 | 差评率 > 5% |

```python
from prometheus_client import Counter, Histogram, Gauge

# Agent 指标定义
agent_requests = Counter(
    'agent_requests_total', 
    'Total agent requests',
    ['chapter', 'status']  # 标签：章节、状态(success/fail)
)

agent_latency = Histogram(
    'agent_latency_seconds',
    'Agent response latency',
    ['chapter'],
    buckets=[0.5, 1, 2, 5, 10, 30, 60, 120]  # 延迟分桶
)

agent_tokens = Counter(
    'agent_tokens_total',
    'Total tokens consumed',
    ['model', 'type']  # 模型、类型(input/output)
)

agent_steps = Histogram(
    'agent_steps_count',
    'Number of steps per request',
    buckets=[1, 3, 5, 10, 15, 20]
)

# 在 Agent 执行流程中埋点
def handle_request(user_input, chapter):
    start = time.time()
    try:
        result = agent.invoke(user_input)
        agent_requests.labels(chapter=chapter, status='success').inc()
        return result
    except Exception as e:
        agent_requests.labels(chapter=chapter, status='fail').inc()
        raise
    finally:
        agent_latency.labels(chapter=chapter).observe(time.time() - start)
```

```java
import io.prometheus.client.*;
import java.time.Instant;
import java.time.Duration;

public class AgentMetrics {

    // Agent 指标定义
    static final Counter agentRequests = Counter.build()
        .name("agent_requests_total")
        .help("Total agent requests")
        .labelNames("chapter", "status")
        .register();

    static final Histogram agentLatency = Histogram.build()
        .name("agent_latency_seconds")
        .help("Agent response latency")
        .labelNames("chapter")
        .buckets(0.5, 1, 2, 5, 10, 30, 60, 120)
        .register();

    static final Counter agentTokens = Counter.build()
        .name("agent_tokens_total")
        .help("Total tokens consumed")
        .labelNames("model", "type")
        .register();

    static final Histogram agentSteps = Histogram.build()
        .name("agent_steps_count")
        .help("Number of steps per request")
        .buckets(1, 3, 5, 10, 15, 20)
        .register();

    // 在 Agent 执行流程中埋点
    public Object handleRequest(String userInput, String chapter) {
        long start = System.currentTimeMillis();
        try {
            Object result = agent.invoke(userInput);
            agentRequests.labels(chapter, "success").inc();
            return result;
        } catch (Exception e) {
            agentRequests.labels(chapter, "fail").inc();
            throw e;
        } finally {
            double elapsed = (System.currentTimeMillis() - start) / 1000.0;
            agentLatency.labels(chapter).observe(elapsed);
        }
    }
}
```

## 26.6 成本优化策略

Agent 的最大成本是 **LLM API 调用费用** 。一个不加优化的 Agent，月账单可能从 $100 飙到 $10,000。

💰 五大成本优化策略

**1\. 模型分级路由**

简单问题用 mini 模型（$0.15/M），复杂问题才用旗舰模型（$5/M）。80% 问题用 mini 解决，成本降 5-10 倍。

**2\. 语义缓存**

用向量相似度判断"是否问过类似问题"，命中缓存直接返回，不再调用 LLM。命中率 20-40%。

**3\. Prompt 压缩**

精简 System Prompt，去掉不必要的示例和说明。每省 1000 Token = 每次省 $0.01-0.05。

**4\. 步数控制**

限制 Agent 最大步数（如 10 步），避免无限循环烧 Token。每多一步 = 一次完整 LLM 调用。

**5\. 批量处理**

多个独立任务合并为一次 LLM 调用（batch）。OpenAI Batch API 半价，适合非实时场景。

```python
def route_model(query: str, has_tools: bool) -> str:
    """根据问题复杂度选择模型"""
    
    # 简单问答 → mini 模型（便宜 30 倍）
    if not has_tools and len(query) < 100:
        return "ai-4o-mini"
    
    # 需要工具调用 → 标准模型
    if has_tools and not is_complex_task(query):
        return "ai-4o"
    
    # 复杂推理 → 旗舰模型
    return "claude-3.5-sonnet"

# 成本对比（每百万 Token）：
# ai-4o-mini:  $0.15  ← 80% 请求用这个
# ai-4o:       $2.50  ← 15% 请求用这个
# claude-3.5:   $3.00  ← 5% 请求用这个
# 
# 不分级：100% 用 ai-4o = $2.50/M
# 分级后：80%×$0.15 + 15%×$2.50 + 5%×$3.00 = $0.57/M
# 节省 77%！
```

```java
public class ModelRouter {

    /** 根据问题复杂度选择模型 */
    public static String routeModel(String query, boolean hasTools) {
        // 简单问答 → mini 模型（便宜 30 倍）
        if (!hasTools && query.length() < 100) {
            return "ai-4o-mini";
        }

        // 需要工具调用 → 标准模型
        if (hasTools && !isComplexTask(query)) {
            return "ai-4o";
        }

        // 复杂推理 → 旗舰模型
        return "claude-3.5-sonnet";
    }

    // 成本对比（每百万 Token）：
    // ai-4o-mini:  $0.15  ← 80% 请求用这个
    // ai-4o:       $2.50  ← 15% 请求用这个
    // claude-3.5:   $3.00  ← 5% 请求用这个
    //
    // 不分级：100% 用 ai-4o = $2.50/M
    // 分级后：80%×$0.15 + 15%×$2.50 + 5%×$3.00 = $0.57/M
    // 节省 77%！
}
```

```python
import numpy as np

class SemanticCache:
    """基于向量相似度的缓存"""
    
    def __init__(self, threshold=0.95):
        self.cache = {}  # {query_vector: response}
        self.threshold = threshold  # 相似度阈值
    
    def get(self, query: str) -> str | None:
        query_vec = embeddings.embed_query(query)
        
        for cached_vec, response in self.cache.items():
            similarity = cosine_similarity(query_vec, cached_vec)
            if similarity > self.threshold:
                return response  # 缓存命中
        
        return None  # 未命中
    
    def set(self, query: str, response: str):
        vec = embeddings.embed_query(query)
        self.cache[vec] = response

# 使用
cache = SemanticCache(threshold=0.95)

def chat(query):
    # 先查缓存
    cached = cache.get(query)
    if cached:
        return cached  # 命中，不调用 LLM
    
    # 未命中，调用 LLM
    response = llm.invoke(query)
    cache.set(query, response)
    return response
```

```java
import java.util.*;

public class SemanticCache {
    /** 基于向量相似度的缓存 */
    private Map<List<Float>, String> cache = new HashMap<>();
    private double threshold;
    private EmbeddingsClient embeddings;

    public SemanticCache(double threshold, EmbeddingsClient embeddings) {
        this.threshold = threshold;
        this.embeddings = embeddings;
    }

    /** 查询缓存 */
    public Optional<String> get(String query) {
        List<Float> queryVec = embeddings.embedQuery(query);

        for (Map.Entry<List<Float>, String> entry : cache.entrySet()) {
            double similarity = cosineSimilarity(queryVec, entry.getKey());
            if (similarity > threshold) {
                return Optional.of(entry.getValue()); // 缓存命中
            }
        }
        return Optional.empty(); // 未命中
    }

    /** 设置缓存 */
    public void set(String query, String response) {
        List<Float> vec = embeddings.embedQuery(query);
        cache.put(vec, response);
    }

    private double cosineSimilarity(List<Float> a, List<Float> b) {
        double dot = 0, normA = 0, normB = 0;
        for (int i = 0; i < a.size(); i++) {
            dot += a.get(i) * b.get(i);
            normA += a.get(i) * a.get(i);
            normB += b.get(i) * b.get(i);
        }
        return dot / (Math.sqrt(normA) * Math.sqrt(normB));
    }
}
```

📊 本章知识图谱

本章围绕「从 Demo 到生产——部署、监控、灰度、CI/CD 全流程」展开：

- **26.1**：Demo 能跑 ≠ 生产能用 — 在 Jupyter Notebook 里跑通一个 Agent Demo 只需要 30 分钟。…
- **26.2**：生产级 Agent 部署架构 — 生产级 Agent 不是"一个会调 LLM 的 Web 服务"那么简单。它需要把 不稳定的 …
- **26.3**：CI/CD：持续集成与持续部署 — Agent 的 CI/CD 与传统软件不同，需要额外关注 Prompt 版本管理 和 评估回…
- **26.4**：灰度发布策略 — Agent 的输出有随机性，新版本可能有未知问题。灰度发布让你 先给一小部分用户用新版本 ，…
- **26.5**：监控与告警体系 — 生产环境必须做到 5 分钟发现、5 分钟定位、5 分钟恢复 。没有监控的 Agent 就像闭…
- **26.6**：成本优化策略 — Agent 的最大成本是 LLM API 调用费用 。一个不加优化的 Agent，月账单可能…
- **26.7**：Kubernetes 部署：企业级容器编排 — 当 Agent 服务从单机 Docker 走向多实例、多环境时，Kubernetes（K8s…
- **26.8**：企业级部署 Checklist — 以下是从 Demo 到生产环境的完整检查清单，每一条都必须打勾才能上线：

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
  - 第24章 [Agent 评估与可观测性](./第24章-Agent评估与可观测性.md) — 评估与监控
  - 第25章 [Agent 安全与防护](./第25章-Agent安全与防护.md) — 纵深防御
  - **第26章 Agent 部署与运维（本篇）**
  - 第27章 [推理框架与模型服务化](./第27章-推理框架与模型服务化.md) — Ollama/vLLM/SGLang
  - 第28章 [Jev 决策模型：Agent 的"反射神经"](./第28章-Jev决策模型-Agent的反射神经.md) — 快慢决策分工
  - 第29章 [2026 Agent 技术展望](./第29章-2026Agent技术展望.md) — 趋势与回顾
- **站内延伸阅读**：
  - [Docker-常用工具配置](./Docker-常用工具配置.md) — 容器与部署
  - [第9章 Agent 运行时：Loop 引擎与沙箱](./第9章-Agent运行时-Loop引擎与沙箱.md) — 运行时基础
  - [第11章 工业级 Harness 解剖：deepseek-harness-java](./第11章-工业级Harness解剖-deepseek-harness-java.md) — 生产级架构

📋 八股总结 — 面试高频考点

Q1: Demo 级 Agent 和生产级 Agent 的区别是什么？

Demo 关注功能跑通：单进程、无并发、无监控、无重试。生产级关注可靠运行：多实例高可用、限流熔断、全链路监控、优雅降级、灰度发布、成本控制。 **面试关键** ：能说出 Demo 的 5 个缺陷和对应的生产级解决方案（密钥管理、日志监控、错误重试、超时控制、资源限制）。

Q2: Agent 的 CI/CD 和传统软件有什么不同？

最大的区别是 **评估回归** 。传统 CI 跑单元测试（assert），Agent CI 额外要跑评估数据集（EDD），确保 Prompt 修改没有导致回答质量下降。如果评估分数低于阈值（如 0.85），CI 自动阻止发布。这是因为 Agent 输出有随机性，代码逻辑没变但 Prompt 变了可能导致行为退化。

Q3: 什么是金丝雀发布？Agent 为什么需要它？

金丝雀发布：新版本先承接 5-10% 流量，观察指标正常后再全量。Agent 需要它因为：① LLM 输出有随机性，测试集无法覆盖所有情况；② Prompt 微调可能有副作用；③ 新工具可能有未知的失败模式。金丝雀发布让问题影响范围最小化，发现问题可以快速回滚。

Q4: Agent 的监控体系应该包含哪些层面？

五层监控：① **系统层** （CPU/内存/磁盘）；② **应用层** （QPS/延迟/错误率）；③ **Agent层** （成功率/步数/Token消耗，用 LangSmith/Langfuse）；④ **LLM层** （API延迟/配额/费用）；⑤ **业务层** （用户满意度/投诉率）。每层设定告警阈值，实现 5 分钟发现-定位-恢复。

Q5: 如何优化 Agent 的 LLM API 成本？

① **模型分级路由** ：80% 简单问题用 mini 模型（$0.15/M），复杂问题才用旗舰模型，成本降 5-10 倍；② **语义缓存** ：相似问题命中缓存直接返回，命中率 20-40%；③ **Prompt 压缩** ：精简 System Prompt；④ **步数控制** ：限制最大步数防止烧 Token；⑤ **批量处理** ：非实时任务用 Batch API（半价）。

## 26.7 Kubernetes 部署：企业级容器编排

当 Agent 服务从单机 Docker 走向多实例、多环境时，Kubernetes（K8s）成为企业级部署的标配。K8s 提供了 **自动扩缩容、自愈、滚动更新、服务发现** 等生产级能力，是 Agent 从"能跑"到"能扛流量"的关键基础设施。

### 26.7.1 Agent 的 K8s 部署模板

```yaml
# agent-deployment.yaml — Agent 服务部署
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ai-agent-service
  namespace: production
  labels:
    app: ai-agent
    tier: backend
spec:
  replicas: 3                    # 3 副本保证高可用
  selector:
    matchLabels:
      app: ai-agent
  strategy:
    type: RollingUpdate          # 滚动更新
    rollingUpdate:
      maxSurge: 1                # 滚动更新时最多多出 1 个 Pod
      maxUnavailable: 0          # 滚动更新时不允许减少可用 Pod
  template:
    metadata:
      labels:
        app: ai-agent
    spec:
      containers:
      - name: agent
        image: registry.cn-beijing.aliyuncs.com/myorg/ai-agent:v1.2.0
        ports:
        - containerPort: 8080
        env:
        - name: LLM_API_KEY
          valueFrom:
            secretKeyRef:
              name: llm-secrets
              key: api-key
        - name: REDIS_URL
          value: "redis://redis-cluster:6379"
        - name: MAX_CONCURRENT_AGENTS
          value: "50"
        resources:
          requests:              # 资源请求（调度依据）
            cpu: "500m"
            memory: "1Gi"
          limits:                # 资源上限（防失控）
            cpu: "2000m"
            memory: "4Gi"
        livenessProbe:           # 存活探针：挂了自动重启
          httpGet:
            path: /health
            port: 8080
          initialDelaySeconds: 30
          periodSeconds: 10
        readinessProbe:          # 就绪探针：没准备好不接流量
          httpGet:
            path: /ready
            port: 8080
          initialDelaySeconds: 10
          periodSeconds: 5
---
# HPA — 自动扩缩容
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: ai-agent-hpa
  namespace: production
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: ai-agent-service
  minReplicas: 3
  maxReplicas: 20               # 最多扩到 20 个 Pod
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70   # CPU 超 70% 自动扩容
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

```python
# Python 部署脚本 — 通过 kubectl 管理 Agent 集群
import subprocess
import yaml

def deploy_agent_cluster():
    """一键部署 Agent 集群到 K8s"""
    # 1. 应用部署配置
    subprocess.run([
        "kubectl", "apply", "-f", "agent-deployment.yaml"
    ], check=True)
    
    # 2. 等待 Pod 就绪
    subprocess.run([
        "kubectl", "rollout", "status",
        "deployment/ai-agent-service",
        "-n", "production",
        "--timeout=300s"
    ], check=True)
    
    # 3. 验证服务可用
    result = subprocess.run([
        "kubectl", "get", "pods", "-n", "production",
        "-l", "app=ai-agent",
        "-o", "jsonpath={.items[*].status.phase}"
    ], capture_output=True, text=True)
    
    phases = result.stdout.split()
    ready_count = sum(1 for p in phases if p == "Running")
    print(f"✅ {ready_count}/{len(phases)} Pods Running")
    
    if ready_count < 3:
        raise Exception("❌ 可用 Pod 不足 3 个，部署失败")
    
    print("🎉 Agent 集群部署完成！")

deploy_agent_cluster()
# 输出：
# deployment.apps/ai-agent-service created
# horizontalpodautoscaler.autoscaling/ai-agent-hpa created
# ✅ 3/3 Pods Running
# 🎉 Agent 集群部署完成！
```

### 26.7.2 Agent 专属 K8s 配置要点

#### ❌ 普通Web服务的K8s配置

▸ 固定 2 副本，无需弹性扩缩

▸ 请求/响应毫秒级，无长连接

▸ CPU 密集型，内存固定

▸ 健康检查：HTTP 200 即可

▸ 无状态，Pod 可随意重启

#### ✅ Agent 服务的K8s配置

▸ HPA 弹性扩缩（Agent 调用耗时不确定）

▸ SSE 长连接，需要 sticky session

▸ 内存波动大（上下文 + 记忆检索）

▸ 就绪探针需检查 LLM API 连通性

▸ 有状态（会话上下文），需 graceful shutdown

**Agent 优雅关闭（Graceful Shutdown）** ：K8s 删除 Pod 时默认给 30 秒宽限期。但 Agent 可能正在执行一个 5 分钟的工具调用。解决方案：① 设置 `terminationGracePeriodSeconds: 300`（5分钟）；② 在 `preStop` 钩子中通知 Agent "正在关闭，请完成当前任务"；③ 配合就绪探针摘除流量，新请求不再进来。

### 26.7.3 Prometheus + Grafana 监控体系

Prometheus 负责指标采集，Grafana 负责可视化，二者组合是云原生监控的事实标准。下面这张架构图展示了 Agent 服务的完整监控数据流：

📊 Agent 监控体系架构

```mermaid
flowchart LR
    SVC["Agent 服务<br/>多实例（K8s）"] --> M["/metrics 端点"]
    M --> P["Prometheus<br/>定时拉取指标"]
    P --> G["Grafana<br/>可视化大屏"]
    P --> AL["Alertmanager<br/>阈值告警"]
    AL --> N["通知渠道<br/>飞书 / 钉钉 / 邮件"]
    SVC --> T["Langfuse / LangSmith<br/>Agent Trace（独立链路）"]
```

Agent 服务需要暴露以下自定义指标：

```python
# agent_metrics.py — Agent 自定义 Prometheus 指标
from prometheus_client import Counter, Histogram, Gauge, generate_latest

# === Agent 核心指标 ===

# 1. Agent 执行总次数（按状态分）
agent_requests = Counter(
    'agent_requests_total',
    'Total agent requests',
    ['status', 'agent_type']  # status: success/fail/timeout
)

# 2. Agent 执行耗时分布
agent_duration = Histogram(
    'agent_duration_seconds',
    'Agent execution duration',
    ['agent_type'],
    buckets=[0.5, 1, 2, 5, 10, 30, 60, 120, 300]  # 秒
)

# 3. 当前活跃 Agent 数量
active_agents = Gauge(
    'active_agents',
    'Currently running agents'
)

# 4. LLM API 调用次数与耗时
llm_api_calls = Counter(
    'llm_api_calls_total',
    'LLM API calls',
    ['provider', 'model', 'status']
)

# 5. Token 消耗总量
token_consumption = Counter(
    'agent_tokens_total',
    'Token consumption',
    ['type', 'model']  # type: input/output
)

# 6. 工具调用次数（按工具名分）
tool_calls = Counter(
    'agent_tool_calls_total',
    'Tool calls by agent',
    ['tool_name', 'status']
)

# === 使用示例 ===
import time

def run_agent(task):
    active_agents.inc()  # 活跃数 +1
    start = time.time()
    try:
        result = execute_agent(task)
        agent_requests.labels(status='success', agent_type=task.type).inc()
        agent_duration.labels(agent_type=task.type).observe(time.time() - start)
        return result
    except TimeoutError:
        agent_requests.labels(status='timeout', agent_type=task.type).inc()
        raise
    except Exception as e:
        agent_requests.labels(status='fail', agent_type=task.type).inc()
        raise
    finally:
        active_agents.dec()  # 活跃数 -1
```

对应的 Grafana 告警规则：

```yaml
# alerting-rules.yml — Prometheus 告警规则
groups:
- name: agent-alerts
  rules:
  # Agent 成功率低于 95%
  - alert: AgentHighErrorRate
    expr: |
      sum(rate(agent_requests_total{status="fail"}[5m])) /
      sum(rate(agent_requests_total[5m])) > 0.05
    for: 5m
    labels:
      severity: critical
    annotations:
      summary: "Agent 错误率超过 5%"
      description: "最近 5 分钟 Agent 失败率: {{ $value | humanizePercentage }}"
  
  # Agent P95 响应时间超过 30 秒
  - alert: AgentSlowResponse
    expr: |
      histogram_quantile(0.95, 
        sum(rate(agent_duration_seconds_bucket[5m])) by (le)
      ) > 30
    for: 10m
    labels:
      severity: warning
    annotations:
      summary: "Agent P95 响应时间超过 30 秒"
  
  # Token 消耗速率异常（可能是死循环）
  - alert: TokenConsumptionSpike
    expr: |
      rate(agent_tokens_total[5m]) > 100000
    for: 5m
    labels:
      severity: critical
    annotations:
      summary: "Token 消耗速率异常，可能存在 Agent 死循环"
```

### 26.7.4 SLA 保障体系

企业级 Agent 服务需要明确的 SLA（Service Level Agreement）承诺。Agent 的 SLA 与传统 Web 服务不同，需要同时保证 **可用性** 和 **质量** 两个维度。

| SLA 指标 | 目标值 | 测量方式 | 保障手段 |
| --- | --- | --- | --- |
| 服务可用性 | 99.9%（月级） | HTTP 200 响应率 | 多副本 + 自动故障转移 |
| 响应延迟 P95 | < 30 秒 | 从请求到首个 Token | 模型分级路由 + 缓存 |
| 任务成功率 | \> 92% | Agent 完成任务且用户满意 | 评估驱动开发 + 回归测试 |
| Token 成本/请求 | < $0.05 | 平均每请求 Token 费用 | 上下文压缩 + 模型路由 |
| 故障恢复时间 | < 5 分钟 | 从故障到恢复 | K8s 自愈 + 告警 + Runbook |

**SLA 计算公式** ：  
月度可用性 = (总分钟数 - 不可用分钟数) / 总分钟数 × 100%  
99.9% = 每月最多停机 **43.2 分钟** 。Agent 服务因 LLM API 依赖第三方，建议在 SLA 中明确"LLM API 不可用不计入停机时间"。

## 26.8 企业级部署 Checklist

以下是从 Demo 到生产环境的完整检查清单，每一条都必须打勾才能上线：

#### 🏗️ 基础设施

- ☐ K8s 部署模板（Deployment + HPA + Service）
- ☐ 多副本部署（至少 3 副本，跨可用区分布）
- ☐ 配置中心（Secret 管理 API Key，不硬编码）
- ☐ 私有镜像仓库（不依赖 Docker Hub）

#### 📊 监控告警

- ☐ Prometheus 指标采集（自定义 Agent 指标）
- ☐ Grafana 可视化面板（QPS/延迟/成功率/Token消耗）
- ☐ 告警规则（错误率/P95延迟/Token异常）
- ☐ 日志聚合（ELK/Loki，支持 Trace ID 追踪）

#### 🔒 安全合规

- ☐ API Key 通过 Secret 注入，不进镜像
- ☐ HTTPS 全链路加密
- ☐ 审计日志（谁在什么时候调用了什么 Agent）
- ☐ 数据脱敏（用户 PII 不入 LLM）

#### 🔄 发布运维

- ☐ CI/CD 流水线（代码提交→测试→构建→部署）
- ☐ 灰度发布（金丝雀 10%→50%→100%）
- ☐ 回滚机制（一键回滚到上一版本）
- ☐ Runbook（常见故障的处理手册）

#### 💰 成本控制

- ☐ 模型分级路由（简单任务用 mini 模型）
- ☐ 语义缓存（命中率监控）
- ☐ Token 预算告警（日/月级别）
- ☐ 步数限制（防死循环烧钱）

单选题

1\. Agent CI/CD 相比传统软件 CI/CD 最大的区别是？

A 需要构建 Docker 镜像

B 需要跑评估回归（EDD），确保 Prompt 修改没有降低回答质量

C 需要单元测试

D 需要代码审查

**解析：** Agent CI/CD 额外需要评估回归（EDD），用评估数据集验证回答质量。代码逻辑没变但 Prompt 变了可能导致行为退化，传统的 assert 测试无法覆盖。

单选题

2\. 金丝雀发布的策略是？

A 一次性全量切换到新版本

B 新版本先承接 5-10% 流量，观察指标正常后再全量

C 两套环境同时运行，手动切换

D 新版本处理请求但不返回结果给用户

**解析：** 金丝雀发布：新版先承接小比例流量（5-10%），观察指标正常后逐步扩大到全量。问题影响范围最小化，发现异常可快速回滚。

多选题

3\. 生产级 Agent 监控体系应该包含哪些层面？（多选）

A 系统层（CPU/内存/磁盘）

B 应用层（QPS/延迟/错误率）

C Agent层（成功率/步数/Token消耗）

D 代码注释覆盖率

**解析：** 五层监控：系统层、应用层、Agent层、LLM层、业务层。代码注释覆盖率不是运维监控指标。

单选题

4\. 模型分级路由如何降低成本？

A 所有请求都用最便宜的模型

B 80% 简单问题用 mini 模型，复杂问题才用旗舰模型，成本降 5-10 倍

C 不使用 LLM，改用规则引擎

D 只在夜间调用 LLM API

**解析：** 分级路由：简单问题用 mini（$0.15/M），复杂问题用旗舰（$5/M）。80% 请求用 mini，综合成本可降 5-10 倍。

单选题

5\. 语义缓存的作用是？

A 缓存 LLM 模型参数，加快推理

B 用向量相似度判断"是否问过类似问题"，命中则直接返回不调 LLM

C 压缩 Prompt 减少 Token

D 缓存工具调用结果

**解析：** 语义缓存：将用户问题的向量化后比对，相似度超过阈值（如 0.95）则返回缓存的回答，不再调用 LLM。命中率 20-40%，直接省掉对应的 API 费用。

多选题

6\. Agent 的成本优化策略包括？（多选）

A 模型分级路由（简单问题用 mini）

B 语义缓存（相似问题不重复调 LLM）

C 步数控制（限制最大步数防烧 Token）

D 增加 LLM 参数量

**解析：** 模型分级、语义缓存、步数控制都是有效成本优化策略。增加 LLM 参数量反而增加成本。

单选题

7\. Docker Compose 中 restart: on-failure:3 的含义是？

A 容器每天重启 3 次

B 容器失败时自动重启，最多重试 3 次

C 运行 3 个容器副本

D 容器 3 秒后自动重启

**解析：** on-failure:3 表示容器因错误退出时自动重启，最多重试 3 次。超过 3 次不再重启，防止无限重启循环。
