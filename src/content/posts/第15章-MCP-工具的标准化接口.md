---
title: "第15章 MCP：工具的标准化接口"
published: 2026-12-10
tags:
  - Agent
  - MCP
  - JSON-RPC
  - 协议
  - 工具
  - 面试题
category: Python 与 AI 应用开发
description: "MCP 的完整解剖：为什么需要 MCP、Client/Host/Server 架构、JSON-RPC 2.0 与传输层演进、协议握手、Tools/Resources/Prompts 三大能力、认证授权与生态治理。"
url: "https://ai-agent-guide.xiaofuge.cn/"
---
> 引用自：小傅哥「AI Agent 智能体」 · [第15章 MCP：工具的标准化接口](https://ai-agent-guide.xiaofuge.cn/#ch15)

## 第15章 MCP：工具的标准化接口

Model Context Protocol — Agent 的 USB-C 接口

## 15.1 为什么需要 MCP？

在 MCP 出现前，每个 Agent 框架有自己的工具定义方式。LangChain 用 @tool 装饰器，AutoGen 用 register\_function，CrewAI 用 BaseTool 类……工具开发者要为每个框架写一遍适配代码。

**问题：** N 个 Agent 框架 × M 个工具 = N×M 个适配代码。重复劳动、维护噩梦。

**MCP（Model Context Protocol）** 是 Anthropic 在 2024 年提出的开放标准，目标是统一 Agent 与外部工具/数据的连接方式。

MCP 就像 Agent 世界的 USB-C 接口——一个标准协议，所有工具都按这个标准提供，所有 Agent 都按这个标准调用。N×M 变成 N+M。

**解决：** 工具开发者只需实现一次 MCP Server，所有支持 MCP 的 Agent 框架都能用。N×M 变成 N+M。

## 15.2 MCP 架构

```mermaid
flowchart LR
    n_agent["MCP Client<br/>(Agent/LLM应用)"]
    n_proto["MCP 协议层<br/>(JSON-RPC 2.0)"]
    n_server1["MCP Server 1"]
    n_server2["MCP Server 2"]
    n_server3["MCP Server 3"]
    n_server4["MCP Server 4"]
    n_agent --> n_proto
    n_proto --> n_server1
    n_proto --> n_server2
    n_proto --> n_server3
    n_proto --> n_server4
```

📐 MCP 的三个核心概念

**Tools（工具）**

可被 LLM 调用的函数。如搜索、查询数据库、发邮件。类似 Function Calling，但标准化了。

**Resources（资源）**

可被 LLM 读取的数据。如文件内容、数据库记录、API 返回。是只读的上下文。

**Prompts（提示模板）**

预定义的 Prompt 模板。Server 提供专业提示，Client 直接使用。标准化知识传递。

## 15.3 MCP 的通信机制

MCP 基于 **JSON-RPC 2.0** 协议，支持三种传输方式：

**stdio（标准输入输出）**

MCP Server 作为子进程运行，通过标准输入输出通信。  

**适合** ：本地工具、同机部署  
**优点** ：简单、零网络开销  
**缺点** ：不能跨机器

**SSE（Server-Sent Events）— 即将废弃**

通过 HTTP + SSE 双向通信。Client 发 POST，Server 通过 SSE 控道推送响应。  

**适合** ：远程工具（旧方案）  
**优点** ：跨机器  
**缺点** ：需维持长连接、断线不可恢复  
⚠ 已被 Streamable HTTP 替代

**Streamable HTTP✨ 推荐**

2025-03-26 新增。以普通 HTTP 为基础，可选升级 SSE 流式响应。  

**适合** ：远程工具、云服务、Serverless  
**优点** ：无需长连接、断线可恢复、兼容基础设施  
**缺点** ：无（取代 SSE 的所有优势）

### MCP 消息格式

```
// ===== Client → Server: 调用工具 =====
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "search_web",
    "arguments": {
      "query": "LangGraph tutorial"
    }
  }
}

// ===== Server → Client: 返回结果 =====
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "找到 10 条相关结果..."
      }
    ]
  }
}

// ===== Server → Client: 推送通知 =====
{
  "jsonrpc": "2.0",
  "method": "notifications/progress",
  "params": {
    "progress": 50,
    "message": "已搜索 50%"
  }
}
```

### Streamable HTTP：为什么 SSE 被取代？

2025 年 3 月 26 日，MCP 协议引入了 **Streamable HTTP** 传输方式，替代原有的 HTTP+SSE。这不是一个全新的协议——它是 SSE 的 **渐进式升级** ，在保留流式响应优势的同时，解决了 SSE 的三个硬伤：

❌ SSE 的三个硬伤

**① 断线不可恢复** ：SSE 连接中断后，无法从断点继续，只能重建连接，之前的上下文丢失。

**② 服务端必须维持长连接** ：服务器必须一直保持稳定的 SSE 长连接，否则通信就中断。这对 Serverless 和弹性扩缩容场景是灾难。

**③ 服务器只能通过 SSE 通道发送** ：服务端无法在已有请求之外主动推送消息，通信是"单向被动响应"。

```mermaid
flowchart LR
    n_old["HTTP+SSE（旧）"]
    n_fix1["断线不可恢复<br/>→ 可恢复"]
    n_fix2["必须长连接<br/>→ 无状态可选"]
    n_fix3["只能/Sse发送<br/>→灵活推送"]
    n_new["Streamable HTTP（新）"]
    n_old --> n_fix1
    n_fix1 --> n_fix2
    n_fix2 --> n_fix3
    n_fix3 --> n_new
```

Streamable HTTP 的核心设计理念：

- **以普通 HTTP 为基础** ：客户端用 POST/GET 发请求，和调用普通 REST API 一样
- **可选升级为 SSE 流** ：当需要流式响应时（如进度通知、长耗时工具），服务器 **可选** 地将响应升级为 SSE 流——但不强制
- **统一端点** ：不再需要单独的 `/sse` 端点，一切通过 `/mcp`（或 `/message`) 端点处理
- **会话 ID 可选** ：服务器可以选择分配 `Mcp-Session-Id` 来维护状态，也可以完全无状态运行

| 维度 | stdio | SSE（旧） | Streamable HTTP（新 ✨） |
| --- | --- | --- | --- |
| 连接模型 | 子进程长连接 | HTTP+SSE 双通道长连接 | **普通 HTTP + 可选 SSE 流** |
| 端点 | stdin/stdout | /sse + /message 两个端点 | **单一 /mcp 端点** |
| 断线恢复 | N/A（本地） | ❌ 不支持 | **✅ 通过 Session-Id 恢复** |
| 服务端状态 | 有状态 | 必须有状态（长连接） | **可选：无状态 or 有状态** |
| Serverless 友好 | ❌ | ❌（长连接不适合） | **✅ 无状态模式天然适配** |
| 中间件兼容 | ❌ | 部分 | **✅ 纯 HTTP，CDN/WAF/API Gateway 全兼容** |
| 向后兼容 | N/A | — | **✅ 是 SSE 的渐进升级** |

### Streamable HTTP 的三种运行模式

Streamable HTTP 不是"要么流式要么非流式"的二元选择，它支持 **三种运行模式** ，覆盖从最简单到最复杂的所有场景：

**① 无状态**

不分配 Session-Id。每个请求独立处理。  

**适合** ：简单工具服务（如查天气）  
**运行** ：Client POST → Server 直接返回 JSON 结果  
**部署** ：完美适配 Serverless / 容器弹性扩缩

**② 无状态 + 流式**

不分配 Session-Id，但响应升级为 SSE 流。  

**适合** ：需要进度反馈的工具  
**运行** ：Client POST → Server 返回 SSE 流 → 发送进度通知 → 发送最终结果 → 关闭流  
**部署** ：仍然适配 Serverless

**③ 有状态**

分配 Session-Id，维护会话上下文。  

**适合** ：需要多轮交互的复杂工具  
**运行** ：Client POST → Server 返回 Session-Id → 后续请求携带该 Id  
**部署** ：通过 Redis 等中间件实现会话路由，支持水平扩展

```json
// ===== 1. Client 发起工具调用 =====
POST /mcp
Content-Type: application/json
Accept: text/event-stream  // 声明接受 SSE 流式响应

{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": {
    "name": "analyze_code",
    "arguments": { "file": "main.py" }
  }
}

// ===== 2. Server 返回 SSE 流（响应头声明） =====
HTTP/1.1 200 OK
Content-Type: text/event-stream  // 响应升级为 SSE

// ===== 3. SSE 流中逐步推送 =====
data: {"jsonrpc":"2.0","method":"notifications/progress","params":{"progress":30,"message":"正在分析代码结构..."}}

data: {"jsonrpc":"2.0","method":"notifications/progress","params":{"progress":70,"message":"正在检查安全漏洞..."}}

// ===== 4. 最终结果 =====
data: {"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"分析完成：发现3个潜在问题"}]}}

// ===== 5. Server 关闭 SSE 流 =====
（流结束，HTTP 连接关闭）
```

#### 💡 为什么不用 WebSocket？

MCP 官方曾认真评估过 WebSocket，但最终选择了 Streamable HTTP，原因有三：

- **无状态 RPC 场景** ：如果每次调用都依赖 WebSocket 长连接，无状态服务就失去了意义——Streamable HTTP 让简单工具只需一次 HTTP POST 就搞定
- **浏览器限制** ：WebSocket 无法像普通 HTTP 一样附加 Authorization 等请求头，且只有 GET 请求可升级为 WebSocket，POST 需要额外两步
- **兼容性简洁** ：避免在 MCP 规范中引入 WebSocket 可选支持，减少客户端与服务器间的兼容性组合爆炸

官方态度： *如果将来实践中发现 SSE 确实不够理想，会重新评估 WebSocket* 。但目前 Streamable HTTP 已经足够好用。

## 15.4 编写一个 MCP Server

```python
from mcp import Server, Tool
from mcp.types import TextContent

server = Server("my-tools-server")

# 注册工具
@server.tool()
def search_web(query: str) -> list[TextContent]:
    """搜索互联网获取信息
    
    Args:
        query: 搜索关键词
    """
    results = web_search(query)
    return [TextContent(type="text", text=str(results))]

@server.tool()
def get_weather(city: str, unit: str = "celsius") -> list[TextContent]:
    """获取城市天气
    
    Args:
        city: 城市名
        unit: 温度单位 (celsius/fahrenheit)
    """
    temp = weather_api(city, unit)
    return [TextContent(type="text", text=f"{city}: {temp}°")]

# 注册资源
@server.resource("file://{path}")
def read_file(path: str) -> str:
    """读取本地文件"""
    with open(path) as f:
        return f.read()

# 启动 Server
if __name__ == "__main__":
    server.run(transport="stdio")  # stdio 模式
```

```java
import io.modelcontextprotocol.server.McpServer;
import io.modelcontextprotocol.server.McpServerFeatures;
import io.modelcontextprotocol.server.transport.StdioServerTransport;
import io.modelcontextprotocol.spec.McpSchema.*;

import java.util.*;

public class MyToolsServer {
    public static void main(String[] args) {
        // 注册工具
        var toolSpec1 = new Tool("search_web", "搜索互联网获取信息",
            Map.of("type", "object",
                   "properties", Map.of("query", Map.of("type", "string")),
                   "required", List.of("query")));

        var toolSpec2 = new Tool("get_weather", "获取城市天气",
            Map.of("type", "object",
                   "properties", Map.of(
                       "city", Map.of("type", "string"),
                       "unit", Map.of("type", "string")),
                   "required", List.of("city")));

        var server = McpServer.createServer()
            .withTool(toolSpec1, (exchange, req) -> {
                String query = (String) req.get("query");
                String results = webSearch(query);
                return new CallToolResult(List.of(
                    new Content("text", results)));
            })
            .withTool(toolSpec2, (exchange, req) -> {
                String city = (String) req.get("city");
                String unit = (String) req.getOrDefault("unit", "celsius");
                int temp = weatherApi(city, unit);
                return new CallToolResult(List.of(
                    new Content("text", city + ": " + temp + "°")));
            })
            .build();

        // 启动 Server (stdio模式)
        server.run(new StdioServerTransport());
    }

    static String webSearch(String query) { return "搜索结果..."; }
    static int weatherApi(String city, String unit) { return 25; }
}
```

**关键点** ：这个 MCP Server 可以被任何支持 MCP 的 Agent 使用——Claude Desktop、Cursor、LangChain、OpenClaw 等。写一次，到处用。

## 15.5 MCP 生态现状

🌐 谁在支持 MCP？

| 角色 | 支持者 | 状态 |
| --- | --- | --- |
| Client（消费方） | Claude Desktop, Cursor, Windsurf, Cline | ✅ 已支持 |
| Server（提供方） | GitHub, Slack, Google Drive, PostgreSQL... | ✅ 100+ 官方/社区 Server |
| 框架集成 | LangChain, Spring AI, ADK, OpenClaw | ✅ 原生支持 |
| 标准化 | Anthropic 主导，开放规范 | 📜 开放标准 |

## 15.6 MCP 客户端完整实现

上一节我们写了一个最简版的 MCP Server，但要让 Agent 真正使用 MCP Server 的能力，还需要一个完整的 MCP 客户端来发起连接、发现能力、调用工具。本节展示如何使用官方 `mcp` Python 库编写一个功能完整的 MCP 客户端，覆盖工具调用、资源读取和提示词获取三大场景。

**客户端核心流程** ：创建连接 → 初始化会话 → 列出能力 → 调用工具/读取资源/获取提示词 → 处理结果。每一步都是异步操作，需要使用 `async/await` 语法。

```python
import asyncio
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

async def main():
    # 1. 配置 Server 启动参数
    server_params = StdioServerParameters(
        command="python",
        args=["mcp_server.py"],
        env=None
    )
    
    # 2. 建立 stdio 连接并创建会话
    async with stdio_client(server_params) as (read, write):
        async with ClientSession(read, write) as session:
            # 3. 初始化握手（必须）
            await session.initialize()
            
            # 4. 列出可用工具
            tools = await session.list_tools()
            print("可用工具:", [tool.name for tool in tools.tools])
            
            # 5. 列出可用资源
            resources = await session.list_resources()
            print("可用资源:", [res.uri for res in resources.resources])
            
            # 6. 调用工具
            result = await session.call_tool(
                "search_web",
                arguments={"query": "AI Agent MCP protocol", "max_results": 5}
            )
            print("搜索结果:", result.content)
            
            # 7. 读取资源
            content = await session.read_resource("file:///docs/api.md")
            print("资源内容:", content.contents[0].text[:200])
            
            # 8. 获取提示词模板
            prompt = await session.get_prompt(
                "code_review",
                arguments={"language": "python", "code": "def add(a,b): return a+b"}
            )
            print("提示词:", prompt.messages[0].content.text)

asyncio.run(main())
```

```java
import io.modelcontextprotocol.client.McpClient;
import io.modelcontextprotocol.client.transport.StdioClientTransport;
import io.modelcontextprotocol.spec.McpSchema.*;

import java.util.*;

public class McpClientExample {
    public static void main(String[] args) {
        // 1. 配置Server启动参数
        var transport = new StdioClientTransport.Builder()
            .command("python")
            .args("mcp_server.py")
            .build();

        // 2. 建立连接并创建会话
        var client = McpClient.create(transport)
            .clientInfo(new ClientInfo("my-agent", "1.0.0"))
            .build();

        // 3. 初始化握手
        client.initialize();

        // 4. 列出可用工具
        ListToolsResult tools = client.listTools();
        System.out.println("可用工具: " +
            tools.tools().stream().map(t -> t.name()).toList());

        // 5. 列出可用资源
        ListResourcesResult resources = client.listResources();
        System.out.println("可用资源: " +
            resources.resources().stream().map(r -> r.uri()).toList());

        // 6. 调用工具
        CallToolResult result = client.callTool(
            new CallToolRequest("search_web",
                Map.of("query", "AI Agent MCP protocol", "max_results", 5)));
        System.out.println("搜索结果: " + result.content());

        // 7. 读取资源
        ReadResourceResult content = client.readResource("file:///docs/api.md");
        System.out.println("资源内容: " +
            content.contents().get(0).text().substring(0, 200));

        // 8. 获取提示词模板
        GetPromptResult prompt = client.getPrompt(
            new GetPromptRequest("code_review",
                Map.of("language", "python", "code", "def add(a,b): return a+b")));
        System.out.println("提示词: " +
            prompt.messages().get(0).content().text());

        client.close();
    }
}
```

这段代码完整展示了 MCP 客户端的生命周期：通过 `StdioServerParameters` 指定 Server 的启动命令和参数，`stdio_client` 建立 stdio 传输通道，`ClientSession` 管理协议层会话。`session.initialize()` 完成能力协商握手，之后即可自由调用 `list_tools`、`call_tool`、`read_resource`、`get_prompt` 等方法。

**注意** ：`session.initialize()` 是必须的第一步，它会完成 JSON-RPC 握手和能力协商。跳过这一步直接调用工具会报错。客户端和服务器端必须使用相同的传输方式（stdio、SSE 或 Streamable HTTP）。

## 15.7 MCP Server 完整实现

6.4 节展示了一个最简版的 Server，但生产级的 MCP Server 需要同时实现资源（Resources）、工具（Tools）和提示词（Prompts）三类能力，并正确处理生命周期。本节展示一个完整的天气数据 MCP Server，包含资源定义、工具注册和错误处理。

```python
import asyncio
from mcp.server import Server, NotificationOptions
from mcp.server.models import InitializationOptions
import mcp.server.stdio
import mcp.types as types

app = Server("weather-data-server")

# ===== 资源：只读数据 =====
@app.list_resources()
async def handle_list_resources() -> list[types.Resource]:
    return [
        types.Resource(
            uri="weather://forecast/beijing",
            name="北京天气预报",
            description="北京未来7天天气",
            mimeType="application/json"
        ),
        types.Resource(
            uri="weather://forecast/shanghai",
            name="上海天气预报",
            description="上海未来7天天气",
            mimeType="application/json"
        )
    ]

@app.read_resource()
async def handle_read_resource(uri: str) -> str:
    if uri == "weather://forecast/beijing":
        return '{"city":"北京","temp":25,"weather":"晴"}'
    elif uri == "weather://forecast/shanghai":
        return '{"city":"上海","temp":28,"weather":"多云"}'
    raise ValueError(f"未知资源: {uri}")

# ===== 工具：可调用的函数 =====
@app.list_tools()
async def handle_list_tools() -> list[types.Tool]:
    return [
        types.Tool(
            name="get_weather",
            description="获取指定城市的实时天气",
            inputSchema={
                "type": "object",
                "properties": {
                    "city": {"type": "string", "description": "城市名称"}
                },
                "required": ["city"]
            }
        )
    ]

@app.call_tool()
async def handle_call_tool(name: str, arguments: dict) -> list[types.TextContent]:
    if name == "get_weather":
        city = arguments.get("city", "北京")
        return [types.TextContent(
            type="text",
            text=f"{{'city':'{city}','temp':25,'humidity':60}}"
        )]
    raise ValueError(f"未知工具: {name}")

# ===== 启动 Server =====
async def main():
    async with mcp.server.stdio.stdio_server() as (read_stream, write_stream):
        await app.run(
            read_stream,
            write_stream,
            InitializationOptions(
                server_name="weather-data-server",
                server_version="1.0.0",
                capabilities=app.get_capabilities(
                    notification_options=NotificationOptions(),
                    experimental_capabilities={}
                )
            )
        )

asyncio.run(main())
```

```java
import io.modelcontextprotocol.server.McpServer;
import io.modelcontextprotocol.server.McpServerFeatures.*;
import io.modelcontextprotocol.server.transport.StdioServerTransport;
import io.modelcontextprotocol.spec.McpSchema.*;

import java.util.*;

public class WeatherDataServer {
    public static void main(String[] args) {
        // ===== 资源:只读数据 =====
        var resourceSpec1 = new ResourceSpec(
            "weather://forecast/beijing", "北京天气预报",
            "北京未来7天天气", "application/json");
        var resourceSpec2 = new ResourceSpec(
            "weather://forecast/shanghai", "上海天气预报",
            "上海未来7天天气", "application/json");

        // ===== 工具:可调用的函数 =====
        var toolSpec = new ToolSpec("get_weather", "获取指定城市的实时天气",
            Map.of("type", "object",
                   "properties", Map.of("city",
                       Map.of("type", "string", "description", "城市名称")),
                   "required", List.of("city")));

        var server = McpServer.createServer()
            .withResource(resourceSpec1, (exchange, uri) -> {
                if ("weather://forecast/beijing".equals(uri)) {
                    return new ReadResourceResult(
                        List.of(new ResourceContent(uri, "{\"city\":\"北京\",\"temp\":25,\"weather\":\"晴\"}", "application/json")));
                } else if ("weather://forecast/shanghai".equals(uri)) {
                    return new ReadResourceResult(
                        List.of(new ResourceContent(uri, "{\"city\":\"上海\",\"temp\":28,\"weather\":\"多云\"}", "application/json")));
                }
                throw new IllegalArgumentException("未知资源: " + uri);
            })
            .withResource(resourceSpec2, (exchange, uri) -> {
                // Same handler logic
                return new ReadResourceResult(List.of());
            })
            .withTool(toolSpec, (exchange, request) -> {
                String city = (String) request.getOrDefault("city", "北京");
                return new CallToolResult(List.of(
                    new Content("text",
                        "{\"city\":\"" + city + "\",\"temp\":25,\"humidity\":60}")));
            })
            .build();

        // ===== 启动Server =====
        server.run(new StdioServerTransport());
    }
}
```

这个 Server 实现了 MCP 的三大核心能力： **Resources** 通过 `@app.list_resources()` 和 `@app.read_resource()` 暴露天气数据； **Tools** 通过 `@app.list_tools()` 和 `@app.call_tool()` 提供天气查询函数； **InitializationOptions** 声明服务器能力和版本信息，供客户端在握手阶段读取。

**架构要点** ：Server 使用装饰器模式注册处理器，每个处理器对应一个 JSON-RPC 方法。`app.run()` 启动事件循环后，所有通信通过 stdio 流自动完成。Client 不需要知道 Server 内部实现，只需通过标准协议调用即可。

## 15.8 MCP 协议深度解析

理解 MCP 不能只停留在 API 使用层面，还需要深入协议底层。本节从 JSON-RPC 2.0 报文格式、能力协商流程、协议栈分层架构三个维度，带你彻底理解 MCP 的通信本质。

### JSON-RPC 2.0 报文结构

MCP 选择 JSON-RPC 2.0 作为底层协议，因为它轻量、无状态、支持双向通信。每条消息都是一个 JSON 对象，包含 `jsonrpc` 版本号、`id`（请求标识）、`method`（方法名）和 `params`（参数）。服务端可以通过 `notifications/*` 方法主动推送通知，不需要客户端轮询。

```json
// ===== 1. Client → Server: 初始化请求 =====
{
  "jsonrpc": "2.0",
  "id": 0,
  "method": "initialize",
  "params": {
    "protocolVersion": "2024-11-05",
    "capabilities": {
      "roots": { "listChanged": true },
      "sampling": {}
    },
    "clientInfo": { "name": "my-agent", "version": "1.0.0" }
  }
}

// ===== 2. Server → Client: 返回能力 =====
{
  "jsonrpc": "2.0",
  "id": 0,
  "result": {
    "protocolVersion": "2024-11-05",
    "capabilities": {
      "tools": { "listChanged": true },
      "resources": { "subscribe": true, "listChanged": true },
      "prompts": { "listChanged": true }
    },
    "serverInfo": { "name": "weather-server", "version": "1.0.0" }
  }
}

// ===== 3. Client → Server: 确认初始化完成 =====
{
  "jsonrpc": "2.0",
  "method": "notifications/initialized"
}

// ===== 4. Client → Server: 列出工具 =====
{ "jsonrpc": "2.0", "id": 1, "method": "tools/list" }

// ===== 5. Server → Client: 返回工具列表 =====
{
  "jsonrpc": "2.0",
  "id": 1,
  "result": {
    "tools": [{
      "name": "get_weather",
      "description": "获取城市天气",
      "inputSchema": { "type": "object", "properties": { "city": { "type": "string" } } }
    }]
  }
}
```

### 能力协商（Capabilities Negotiation）

能力协商是 MCP 握手的核心环节。Client 和 Server 在 `initialize` 阶段各自声明自己支持的能力集合，双方取交集后确定可用功能。这意味着 Client 可以声明支持 `roots`（文件系统根目录）和 `sampling`（让 Server 请求 LLM 推理），Server 可以声明支持 `tools`、`resources`、`prompts` 中的一项或多项。协商完成后，双方只使用对方支持的能力，避免调用不存在的功能导致错误。

📊 MCP vs Function Calling vs OpenAPI 对比

| 维度 | MCP | Function Calling | OpenAPI |
| --- | --- | --- | --- |
| 设计目标 | Agent 与工具/数据连接 | LLM 调用外部函数 | REST API 描述规范 |
| 通信协议 | JSON-RPC 2.0 | LLM 厂商自定义 | HTTP/HTTPS |
| 运行方式 | 独立 Server 进程 | 框架内嵌函数 | 独立 HTTP 服务 |
| 能力发现 | 运行时动态发现 | 编译时静态注册 | 静态文档/Swagger UI |
| 支持能力类型 | Tools + Resources + Prompts | 仅函数调用 | HTTP 端点 |
| 双向通信 | ✅ 支持（通知/采样） | ❌ 单向调用 | ❌ 请求-响应 |
| 跨框架复用 | ✅ 写一次到处用 | ❌ 每框架重写 | ⚠️ 需手动适配 |

### MCP 协议栈分层架构

MCP 协议采用分层设计，每一层职责清晰：传输层负责字节流的收发，协议层负责 JSON-RPC 消息的序列化与路由，能力层负责 Tools/Resources/Prompts 的具体语义处理。这种分层设计使得 MCP 可以在不改变上层逻辑的前提下，灵活替换传输方式（stdio → SSE → Streamable HTTP）。

```mermaid
flowchart TB
    subgraph APP["应用层 Application Layer"]
        A["Agent / LLM<br/>决策调用、结果处理"]
    end
    subgraph CAP["能力层 Capability Layer"]
        B["Tools · Resources · Prompts<br/>三大能力的语义处理"]
    end
    subgraph PRO["协议层 Protocol Layer"]
        C["JSON-RPC 2.0<br/>消息序列化、请求路由、能力协商"]
    end
    subgraph TRA["传输层 Transport Layer"]
        D["stdio · SSE · Streamable HTTP<br/>字节流收发"]
    end
    A --> B --> C --> D
```

### MCP 协议握手流程

下图动态展示了 MCP 客户端与服务器之间从建立连接到调用工具的完整握手流程。整个过程严格遵循 JSON-RPC 2.0 规范，每个步骤都有明确的请求和响应格式。

```mermaid
sequenceDiagram
    participant C as MCP Client
    participant S as MCP Server
    C->>S: ① initialize（协议版本 + 客户端能力）
    S->>C: ② result（服务器能力 + 版本信息）
    C->>S: ③ notifications/initialized（确认）
    Note over C,S: 握手完成，进入调用阶段
    C->>S: ④ tools/list
    C->>S: ⑤ tools/call（实际调用）
```

**握手三阶段** ： **初始化阶段** （① ②）—— Client 发送 `initialize` 请求，携带自己支持的协议版本和能力；Server 返回自己支持的能力集合。 **确认阶段** （③）—— Client 发送 `notifications/initialized` 通知，表示握手完成。 **调用阶段** （④ ⑤）—— 双方开始正常的方法调用，如 `tools/list`、`tools/call`、`resources/read` 等。

## 15.9 MCP Gateway 与路由

当 Agent 需要同时连接多个 MCP Server 时，直接管理每个连接会变得复杂：不同 Server 的健康状态、版本兼容、负载分布都需要逐一处理。 **MCP Gateway** 正是为了解决这个问题而诞生的——它作为统一入口，代理所有 MCP Server 的连接和调度。

MCP Gateway 就像 Agent 世界中的 API Gateway——一个入口管所有后端，路由、鉴权、限流、负载均衡一站搞定。

### Gateway 的核心职责

**统一接入**

Agent 只需连接 Gateway 一个端点，Gateway 代理转发到所有后端 MCP Server。连接数从 N 降到 1。

**智能路由**

根据工具类型、服务优先级、负载情况选择最优 Server。避免单点过载，提升响应速度。

**安全管控**

集中鉴权、限流、审计日志。Agent 不直连后端 Server，安全边界统一收口到 Gateway。

### Gateway 架构流程图

```mermaid
flowchart LR
    n_agent["MCP Client<br/>(Agent)"]
    n_gateway["MCP Gateway<br/>(统一入口)"]
    n_router["路由引擎（策略选择）"]
    n_auth["安全管控（鉴权/限流）"]
    n_server1["MCP Server 1"]
    n_server2["MCP Server 2"]
    n_server3["MCP Server 3"]
    n_server4["MCP Server 4"]
    n_agent --> n_gateway
    n_gateway --> n_router
    n_gateway --> n_auth
    n_router --> n_server1
    n_router --> n_server2
    n_router --> n_server3
    n_router --> n_server4
```

### 三种路由策略

| 策略 | 原理 | 适用场景 | 示例 |
| --- | --- | --- | --- |
| 按工具类型路由 | 根据工具名称/类别，将请求分发到对应专长的 Server | 工具职责明确、分类清晰 | search\_\* → 搜索Server；db\_\* → 数据库Server |
| 按服务优先级路由 | 配置 Server 优先级列表，优先使用高优先级 Server，降级到低优先级 | 有主备关系的 Server 集群 | 优先官方Server → 降级到社区Server |
| 按负载均衡路由 | 根据各 Server 的当前负载、响应时间动态选择最空闲的 Server | 同质 Server 多实例部署 | 3个相同DB Server，轮询/最少连接分配 |

### 配置 MCP Gateway

```
# mcp-gateway-config.yaml
gateway:
  name: "my-agent-gateway"
  listen: "0.0.0.0:8080"     # Gateway 监听地址
  
  # 路由策略配置
  routing:
    strategy: "tool-type"     # tool-type | priority | load-balance
    
    # 按工具类型路由规则
    tool_type_rules:
      - pattern: "search_*"
        servers: ["search-server-primary", "search-server-backup"]
      - pattern: "db_*"
        servers: ["postgres-server", "mysql-server"]
      - pattern: "file_*"
        servers: ["filesystem-server"]
      - pattern: "*"
        servers: ["general-server"]  # 默认兜底
    
    # 按优先级路由（tool-type 匹配多Server时）
    priority_rules:
      search_server_primary: 1   # 最高优先级
      search_server_backup: 2    # 降级备选
      postgres_server: 1
      mysql_server: 2
    
    # 负载均衡配置（相同Server多实例时）
    load_balance:
      algorithm: "least-connections"  # round-robin | least-connections | weighted
      health_check_interval: 30       # 健康检查间隔（秒）
      retry_count: 2                  # 失败重试次数
  
  # 后端 MCP Server 列表
  servers:
    - name: "search-server-primary"
      transport: "sse"
      url: "http://search-server:3001/mcp"
      timeout: 5000
    - name: "search-server-backup"
      transport: "sse"
      url: "http://search-server-backup:3001/mcp"
      timeout: 5000
    - name: "postgres-server"
      transport: "stdio"
      command: "python"
      args: ["postgres_mcp_server.py"]
    - name: "filesystem-server"
      transport: "stdio"
      command: "npx"
      args: ["-y", "@anthropic/mcp-server-filesystem", "/home/user/docs"]
    - name: "general-server"
      transport: "sse"
      url: "http://general-server:3002/mcp"
      timeout: 10000
```

**关键设计** ：Gateway 配置支持三种路由策略可组合使用——先按工具类型分流到对应 Server 组，再在组内按优先级或负载均衡选择具体实例。健康检查确保自动剔除不可用 Server，重试机制保障请求成功率。

## 15.10 MCP 市场与 Skills 生态

MCP 不仅仅是技术协议，它催生了一个完整的 **工具生态系统** 。截至 2025-2026 年，MCP Server 的月下载量已突破 **9700 万至 1.1 亿** 次，Skills（技能包）生态超过 **8.5 万个** 。这意味着 MCP 正在从技术标准走向产业生态——就像 USB-C 不只是接口规格，更催生了整个配件市场。

**数据亮点** ：MCP 月下载量 9700 万-1.1 亿 | Skills 生态超 8.5 万个 | 主要平台 SkillsMP（40万+ skills）、Skills.sh、ClawHub、LobeHub Skills。

### 三大架构角色

MCP 生态中，Agent、Skills、MCP Server 三者形成清晰的分工体系：

🏗️ Agent × Skills × MCP 三大架构角色

**Agent 决策中枢**

Agent 是大脑——负责理解用户意图、规划任务步骤、选择合适的 Skills 和 MCP Server 执行。类似公司的 CEO，决策但不亲手执行。

**Skills 专业技能库**

Skills 是专业能力包——封装了特定领域的知识、流程和工具调用组合。如「PDF处理技能」「邮件技能」「数据分析技能」。类似公司的专业团队。

**MCP 标准化接口**

MCP Server 是标准化工具接口——提供具体的原子能力（搜索、读写、计算）。Skills 组合多个 MCP Server 的原子能力完成复杂任务。类似公司的基础设施部门。

**层级关系** ：Agent 调用 Skills → Skills 组合 MCP Server → MCP Server 执行原子操作。三层分工清晰：决策层、编排层、执行层。这与传统软件架构中的 Controller → Service → DAO 分层逻辑一致。

### 主要 Skills 市场平台

| 平台 | Skills 数量 | 特色 | 定位 |
| --- | --- | --- | --- |
| SkillsMP | 40 万+ | 品类最全，覆盖办公、开发、数据分析等全场景 | 综合型 Skills 超市 |
| Skills.sh | 数万+ | 开发者友好，CLI 一键安装，强调可复用性 | 开发者工具集市 |
| ClawHub | 数万+ | OpenClaw 官方市场，与 OpenClaw Agent 深度集成 | Agent 原生 Skills 市场 |
| LobeHub Skills | 数千+ | 开源社区驱动，与 LobeChat 深度整合 | 开源 Skills 社区 |

### 市场生态流程图

MCP Skills 市场的运作遵循一个清晰的三方流转模型：开发者上架 → 平台审核 → Agent 安装使用。这个流程与传统 App Store 模式有相似之处，但本质区别在于 Skills 是 **能力包** 而非独立应用。

```mermaid
flowchart TD
    n_dev["开发者<br/>(Skills/MCP Server)"]
    n_submit["上架提交<br/>(代码+文档+配置)"]
    n_review["平台审核（安全+质量+兼容）"]
    n_reject["审核拒绝（不合规/低质量）"]
    n_publish["上架发布（Skills 市场）"]
    n_agent["Agent"]
    n_feedback["使用反馈（评分+改进）"]
    n_dev --> n_submit
    n_submit --> n_review
    n_review -->|不合格| n_reject
    n_review -->|合格| n_publish
    n_publish --> n_agent
    n_agent --> n_feedback
    n_feedback --> n_dev
```

### 与传统 App Store 模式的对比

| 维度 | App Store 模式 | Skills 市场模式 |
| --- | --- | --- |
| 交付物 | 独立应用（完整UI+逻辑+数据） | 能力包（知识+流程+工具组合） |
| 运行方式 | 独立进程，用户直接操作 | Agent 内嵌调用，用户间接使用 |
| 组合性 | 应用间组合困难（沙箱隔离） | Skills 可自由组合编排（共享Agent上下文） |
| 接口标准 | 平台SDK（iOS SDK/Android SDK） | MCP 协议（跨平台统一标准） |
| 审核重点 | 隐私合规、内容安全、用户体验 | 权限边界、数据安全、MCP 兼容性 |
| 商业模式 | 付费下载/订阅/广告 | 开源免费/企业定制/API调用计费 |

**本质区别** ：App Store 卖的是 **产品**——用户直接使用的完整应用；Skills 市场卖的是 **能力**——Agent 组合使用的专业技能包。前者面向终端用户，后者面向 Agent（代理用户）。这意味着 Skills 市场更注重 **可组合性** 和 **标准化接口** ，而非独立的用户体验。

## 15.11 MCP 安全与权限管理

MCP Server 拥有强大的能力——读取文件、访问数据库、调用 API、发送邮件。这些能力如果不受管控，可能成为安全漏洞的入口。 **MCP 安全与权限管理** 的核心目标是：在赋予 Agent 能力的同时，划定明确的安全边界，确保每一次工具调用都在可控范围内。

**风险警示** ：一个没有权限管控的 MCP Server 就像一扇没有锁的门。恶意 Prompt 可以通过 Agent 间接调用 MCP Server 删除文件、泄露数据、执行危险操作。权限管理不是可选的，是必须的。

### MCP Server 的权限边界

每个 MCP Server 应声明自己的权限边界——它能做什么、不能做什么、在什么条件下可以做。这通过 Server 的 `capabilities` 声明和 `permissions` 配置来实现。

🔒 四类权限边界

| 权限类型 | 含义 | 示例 |
| --- | --- | --- |
| 作用域限制（Scope） | 限定工具可操作的数据范围 | 文件Server只能访问 /home/user/docs 目录 |
| 操作类型限制（Action） | 限定工具可执行的操作类型 | 数据库Server只允许SELECT，禁止DROP/DELETE |
| 调用频率限制（Rate Limit） | 限定工具的调用频率上限 | 邮件Server每分钟最多发送5封 |
| 敏感操作标记（Sensitive） | 标记需要二次确认的危险操作 | 删除文件、转账、发布内容需人工确认 |

### OAuth 2.0 认证集成

当 MCP Server 需要访问第三方服务（如 GitHub、Google Drive、Slack）时，OAuth 2.0 是标准的认证授权机制。MCP 协议规范在 2025 年的更新中正式加入了 OAuth 2.0 支持——Client 与 Server 之间的握手可以包含 OAuth 认证流程。

```mermaid
flowchart LR
    n_client["MCP Client<br/>(Agent)"]
    n_gateway_auth["OAuth 授权服务器<br/>(Authorization Server)"]
    n_server["MCP Server<br/>(资源服务器)"]
    n_user["用户<br/>(授权确认)"]
    n_token["Access Token<br/>(访问令牌)"]
    n_resource["受保护资源"]
    n_client -->|1.请求授权| n_gateway_auth
    n_gateway_auth -->|2.用户登录确认| n_user
    n_user -->|3.授权同意| n_gateway_auth
    n_gateway_auth -->|4.颁发Token| n_token
    n_token -->|5.返回Token| n_client
    n_client -->|6.携带Token调用| n_server
    n_server -->|7.用Token访问资源| n_resource
```

```
# OAuth 2.0 配置示例（MCP Server 端）
oauth:
  enabled: true
  provider: "github"                    # 认证提供方
  
  # GitHub OAuth 配置
  github:
    client_id: "Ov23li1234567890"
    client_secret: "${GITHUB_CLIENT_SECRET}"  # 从环境变量读取
    authorization_url: "https://github.com/login/oauth/authorize"
    token_url: "https://github.com/login/oauth/access_token"
    scopes:
      - "repo"           # 仓库读写权限
      - "read:org"       # 组织信息读取
      - "user:email"     # 用户邮箱读取
  
  # Token 生命周期管理
  token:
    refresh_enabled: true               # 支持刷新Token
    expiry: 3600                         # Token有效期（秒）
    refresh_expiry: 86400                # 刷新Token有效期
  
  # 权限映射：OAuth Scope → MCP 工具权限
  scope_mapping:
    "repo":
      - "tools/repo_read"
      - "tools/repo_write"
    "read:org":
      - "tools/org_list"
      - "tools/org_member_read"
    "user:email":
      - "tools/user_info"
```

### 工具调用审计日志

审计日志是 MCP 安全的重要保障——每一次工具调用都应被完整记录，包括调用者、时间、工具名、参数、返回结果。这不仅用于事后追溯，还能发现异常调用模式（如频繁调用敏感工具、参数包含可疑内容）。

```
# 审计日志配置
audit:
  enabled: true
  storage: "postgresql"             # postgresql | elasticsearch | file
  retention_days: 90                # 日志保留天数
  
  # 记录粒度
  log_level: "full"                 # minimal | standard | full
  # minimal: 仅记录工具名和调用时间
  # standard: 记录工具名、参数摘要、返回状态
  # full: 记录完整参数、完整返回、耗时、调用链
  
  # 敏感字段脱敏
  sanitization:
    fields: ["password", "token", "secret", "api_key", "credit_card"]
    strategy: "mask"                # mask | hash | remove
    mask_pattern: "***REDACTED***"

# ===== 审计日志条目格式 =====
{
  "audit_id": "aud-20250701-001",
  "timestamp": "2025-07-01T10:30:00.000Z",
  "client_info": {
    "agent_name": "my-assistant",
    "session_id": "sess-abc123",
    "user_id": "user-001"
  },
  "tool_call": {
    "server_name": "github-mcp-server",
    "tool_name": "create_issue",
    "arguments": {
      "repo": "org/main-project",
      "title": "Bug: login page crashes",
      "body": "When clicking login button..."
    },
    "result_status": "success",
    "result_summary": "Created issue #1234"
  },
  "security": {
    "oauth_scope_used": ["repo"],
    "sensitive_flag": false,
    "human_confirmed": false,
    "rate_limit_remaining": 48
  },
  "performance": {
    "latency_ms": 234,
    "retry_count": 0
  }
}
```

### 敏感操作的二次确认机制

某些 MCP 工具的操作后果是不可逆的——删除文件、转账、发布内容、修改数据库。这些操作需要 **二次确认机制** ：Agent 调用工具时，Gateway 或 Server 拦截请求，暂停执行，向用户发送确认请求，只有用户明确同意后才继续执行。

```mermaid
flowchart TD
    n_agent["Agent<br/>(发起调用)"]
    n_gateway["Gateway/Server<br/>(拦截判断)"]
    n_normal["普通操作（直接执行）"]
    n_confirm["二次确认（暂停→通知用户）"]
    n_user_approve["用户确认（同意执行）"]
    n_user_reject["用户拒绝（取消操作）"]
    n_execute["执行操作（返回结果）"]
    n_agent --> n_gateway
    n_gateway -->|非敏感| n_normal
    n_gateway -->|敏感操作| n_confirm
    n_confirm --> n_user_approve
    n_confirm --> n_user_reject
    n_user_approve --> n_execute
```

```
# 敏感操作二次确认配置
confirmation:
  enabled: true
  
  # 需要二次确认的工具列表
  sensitive_tools:
    - name: "file_delete"
      level: "critical"            # critical | high | medium
      message: "即将删除文件，此操作不可恢复。是否确认？"
      timeout: 300                  # 确认超时（秒），超时自动取消
      require_explicit: true        # 需要用户明确输入"确认"而非默认同意
    
    - name: "db_drop_table"
      level: "critical"
      message: "即将删除数据库表，所有数据将丢失。是否确认？"
      timeout: 300
      require_explicit: true
    
    - name: "send_email"
      level: "high"
      message: "即将发送邮件到 {{recipients}}，是否确认？"
      timeout: 60
    
    - name: "git_push"
      level: "medium"
      message: "即将推送到 {{remote}}/{{branch}}，是否确认？"
      timeout: 30
    
    - name: "payment_transfer"
      level: "critical"
      message: "即将转账 {{amount}} 元至 {{account}}，是否确认？"
      timeout: 300
      require_explicit: true
    
  # 通知渠道配置
  notification:
    channels: ["web_push", "email", "sms"]
    # critical级别: web_push + email + sms 全渠道通知
    # high级别: web_push + email
    # medium级别: web_push
    critical_channels: ["web_push", "email", "sms"]
    high_channels: ["web_push", "email"]
    medium_channels: ["web_push"]
```

**安全三原则** ： **① 最小权限原则**——每个 MCP Server 只申请它必需的权限，不多给一个。 **② 默认拒绝原则**——未经明确授权的操作默认拒绝，而非默认允许。 **③ 可审计原则**——每一次调用都有日志，每一次异常都可追溯。这三条原则构成了 MCP 安全的基石。

#### 🔗 关于 CLI 工具与 MCP 的关系

除了 Function Calling 和 MCP，Agent 还有第三种手脚——**CLI 工具** （git、docker、kubectl 等）。CLI vs MCP vs Function Calling 的对比、注册系统、懒加载策略等详细内容，请参见 **第15章「CLI 能力：Agent 操作本地工具」** ，那里有更完整的讲解。

📊 本章知识图谱

本章围绕「Model Context Protocol — Agent 的 USB-C 接口」展开：

- **15.1**：为什么需要 MCP？ — 在 MCP 出现前，每个 Agent 框架有自己的工具定义方式。LangChain 用 @t…
- **15.2**：MCP 架构 — MCP 的三个核心概念
- **15.3**：MCP 的通信机制 — MCP 基于 JSON-RPC 2.0 协议，支持三种传输方式：
- **15.4**：编写一个 MCP Server
- **15.5**：MCP 生态现状 — 谁在支持 MCP？
- **15.6**：MCP 客户端完整实现 — 上一节我们写了一个最简版的 MCP Server，但要让 Agent 真正使用 MCP Se…
- **15.7**：MCP Server 完整实现 — 4 节展示了一个最简版的 Server，但生产级的 MCP Server 需要同时实现资源（…
- **15.8**：MCP 协议深度解析 — 理解 MCP 不能只停留在 API 使用层面，还需要深入协议底层。本节从 JSON-RPC …
- **15.9**：MCP Gateway 与路由 — 当 Agent 需要同时连接多个 MCP Server 时，直接管理每个连接会变得复杂：不同…
- **15.10**：MCP 市场与 Skills 生态 — MCP 不仅仅是技术协议，它催生了一个完整的 工具生态系统 。截至 2025-2026 年，…
- **15.11**：MCP 安全与权限管理 — MCP Server 拥有强大的能力——读取文件、访问数据库、调用 API、发送邮件。这些能…
- **15.12**：工业级补充：MCP 与 Prompt 缓存冲突 — MCP 的动态性是它的优势——服务器可以随时连接/断开。但这带来一个工程问题： MCP 指令…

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
  - **第15章 MCP：工具的标准化接口（本篇）**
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
  - [第14章 Function Calling 与工具设计](./第14章-FunctionCalling与工具设计.md) — 工具调用基础
  - [LangChain-核心概念](./LangChain-核心概念.md) — 链式抽象与工具生态
  - [第16章 Skills：工具的组合与复用](./第16章-Skills-工具的组合与复用.md) — 工具复用

📋 八股总结 — 面试高频考点

Q1: MCP 解决了什么问题？

**问题** ：N 个 Agent 框架 × M 个工具 = N×M 个适配代码。每个框架有自己的工具定义方式，工具开发者要为每个框架写适配。  

**解决** ：MCP 提供统一标准协议。工具开发者只需实现一次 MCP Server，所有支持 MCP 的 Agent 都能用。N×M 变成 N+M。  

**类比** ：USB-C 接口——一个标准，所有设备通用。

Q2: MCP 的三个核心概念是什么？

**① Tools（工具）** ：可被 LLM 调用的函数。如搜索、查询数据库。类似标准化的 Function Calling。  
**② Resources（资源）** ：可被 LLM 读取的只读数据。如文件内容、数据库记录。  
**③ Prompts（提示模板）** ：预定义的 Prompt 模板。Server 提供专业提示，Client 直接使用。

Q3: MCP 的三种传输方式是什么？各有什么特点？

**① stdio（标准输入输出）** ：Server 作为子进程运行。  
\- 优点：简单、零网络开销  
\- 缺点：不能跨机器  
\- 适合：本地工具  

**② SSE（Server-Sent Events）⚠ 即将废弃** ：HTTP + SSE 双通道长连接。  
\- 优点：跨机器  
\- 缺点：必须维持长连接、断线不可恢复  
\- 适合：远程工具（旧方案）  

**③ Streamable HTTP ✨ 推荐** ：2025-03-26 新增，替代 SSE。  
\- 优点：无需长连接、断线可恢复、Serverless 友好、纯 HTTP 兼容基础设施  
\- 缺点：无 - 适合：远程工具、云服务、Serverless 部署

Q4: MCP 和 Function Calling 有什么区别？

**Function Calling** ：LLM 厂商定义的调用格式。每个框架要自己实现工具注册和执行。工具与框架耦合。  
**MCP** ：跨框架的标准协议。工具作为独立 Server 运行，通过 JSON-RPC 通信。工具与框架解耦。  

**关系** ：MCP 不是替代 Function Calling，而是标准化了工具的暴露方式。Agent 内部仍然可以用 Function Calling，但工具来源可以是任何 MCP Server。

Q5: 谁在支持 MCP？它的发展前景如何？

**Client 端** ：Claude Desktop、Cursor、Windsurf、Cline 等已支持。  
**Server 端** ：100+ 官方/社区 Server，覆盖 GitHub、Slack、Google Drive、PostgreSQL 等常用服务。  
**框架集成** ：LangChain、Spring AI、Google ADK、OpenClaw 等原生支持。  

MCP 正在成为 Agent 工具生态的事实标准。Anthropic 主导但开放，类似 HTTP 之于 Web。

Q6: MCP 协议的核心设计理念是什么？

MCP 的核心设计理念是 **「M×N 问题转化为 M+N」** 。在 MCP 出现前，M 个 Agent 框架和 N 个工具之间需要写 M×N 份适配代码。MCP 通过定义一个标准协议层，让工具开发者只写一次 Server，Agent 框架只实现一次 Client，就能互相通信。这借鉴了 USB-C 的设计哲学——统一接口、即插即用、解耦生产者和消费者。

Q7: MCP 客户端如何发现服务器的可用能力？

通过 **能力协商（Capabilities Negotiation）** 机制。在 `initialize` 握手阶段，Client 发送自己的能力声明（如 `roots`、`sampling`），Server 返回自己的能力声明（如 `tools`、`resources`、`prompts`）。握手完成后，Client 通过 `tools/list`、`resources/list`、`prompts/list` 方法动态发现具体可用的工具、资源和提示词。整个过程是运行时动态发现的，不需要提前硬编码。

Q8: MCP Server 提供哪三类能力？它们有什么区别？

**① Tools（工具）** ：可被 LLM 主动调用的函数，有输入参数和返回值。如搜索、发邮件、查询数据库。是「动词」，执行操作。  
**② Resources（资源）** ：可被 LLM 读取的只读数据，通过 URI 标识。如文件内容、数据库记录、配置信息。是「名词」，提供上下文。  
**③ Prompts（提示模板）** ：预定义的 Prompt 模板，接受参数生成完整提示。如代码审查模板、SQL 优化模板。是「模板」，标准化知识传递。  

简单记忆：Tools 做事，Resources 读数据，Prompts 给模板。

Q9: MCP 和 Function Calling 的本质区别是什么？

**Function Calling** 是 LLM 厂商定义的函数调用格式，工具与 Agent 框架紧耦合——每个框架要自己实现工具注册、Schema 定义和执行逻辑，工具不能跨框架复用。  
**MCP** 是跨框架的开放标准协议，工具作为独立进程运行，通过 JSON-RPC 通信，与 Agent 框架完全解耦。MCP 还支持双向通信（Server 可主动推送通知）和运行时能力发现，这些是 Function Calling 不具备的。  

**关系** ：MCP 不替代 Function Calling，而是标准化了工具的暴露方式。Agent 内部仍可用 Function Calling 调度，但工具来源可以是任何 MCP Server。

Q10: MCP 的传输层有哪些实现？各自适用什么场景？

**① stdio（标准输入输出）** ：Server 作为 Client 的子进程运行，通过 stdin/stdout 通信。零网络开销、最简单，适合本地工具（文件系统、本地数据库）。  
**② SSE（Server-Sent Events）** ：基于 HTTP + SSE 的双向通信。Client 发 HTTP POST 请求，Server 通过 SSE 流推送响应。支持跨机器，适合远程工具和云服务。  
**③ 可扩展传输** ：MCP 的分层设计允许未来增加 WebSocket、gRPC 等传输方式，不影响上层协议逻辑。传输层可插拔是 MCP 架构的重要优势。

Q11: MCP Gateway 解决了什么问题？它的三种路由策略是什么？

**问题** ：当 Agent 同时连接多个 MCP Server 时，直接管理每个连接复杂度高——健康状态、版本兼容、负载分布都要逐一处理。  

**MCP Gateway** ：统一入口管理所有 MCP Server。Agent 只需连接 Gateway 一个端点，Gateway 代理转发、智能路由、安全管控。  

**三种路由策略** ：  
① **按工具类型路由** ：根据工具名称/类别分发到对应专长的 Server。如 search\_\* → 搜索Server。  
② **按服务优先级路由** ：优先使用高优先级 Server，故障时降级到低优先级。如官方Server → 社区Server。  
③ **按负载均衡路由** ：根据各 Server 当前负载动态选择最空闲实例。如轮询、最少连接数分配。

Q12: MCP Skills 市场与传统 App Store 有什么本质区别？

**App Store 卖的是产品**——用户直接使用的完整应用，独立进程运行，应用间组合困难（沙箱隔离），审核关注隐私合规和用户体验。  

**Skills 市场卖的是能力**——Agent 组合使用的专业技能包，内嵌于 Agent 调用，Skills 可自由组合编排（共享 Agent 上下文），审核关注权限边界和 MCP 兼容性。  

**本质区别** ：前者面向终端用户（直接交互），后者面向 Agent（代理用户间接使用）。Skills 市场更注重 **可组合性** 和 **标准化接口** ，而非独立的用户体验。截至 2025-2026 年，MCP 月下载量超 9700 万-1.1 亿，Skills 生态超 8.5 万个。

Q13: MCP 安全管理的三原则是什么？敏感操作为什么要二次确认？

**安全三原则** ：  
① **最小权限原则**——每个 MCP Server 只申请必需权限，不多给一个。  
② **默认拒绝原则**——未经明确授权的操作默认拒绝，而非默认允许。  
③ **可审计原则**——每一次调用都有日志，每一次异常都可追溯。  

**敏感操作二次确认** 的原因：  
\- 某些操作后果不可逆（删除文件、转账、发布内容），一旦执行无法撤销。  
\- 恶意 Prompt 可能通过 Agent 间接调用 MCP Server 执行危险操作（Prompt Injection 风险）。  
\- 二次确认机制让用户在执行前有机会审查和拒绝，是 Agent 代理执行的安全护栏。  
\- 不同敏感级别（critical/high/medium）对应不同的通知渠道和确认要求。

## 15.12 工业级补充：MCP 与 Prompt 缓存冲突

MCP 的动态性是它的优势——服务器可以随时连接/断开。但这带来一个工程问题： **MCP 指令每轮都可能变化，会破坏 Prompt 缓存** 。

🔌 真实案例：Claude Code 的缓存困境

Claude Code 的 System Prompt 中有一节 `getMcpInstructions()`，它遍历所有已连接的 MCP 服务器，生成 `## {server_name}\n{instructions}` 块。问题：用户每轮可能连接或断开 MCP 服务器，导致这节内容变化。如果用普通方式注入，整个 prompt prefix 从变化点开始全部 cache miss。

### 15.12.1 问题分析：缓存 bust 的代价

LLM API 提供商（如 Anthropic）支持 prompt cache——如果两次请求的 prompt prefix 相同，第二次可以复用缓存的 KV（Key-Value）计算结果，减少延迟和成本。

```
请求 1: [静态区][半静态区][MCP指令 A][B][C] → cache miss（首次）
请求 2: [静态区][半静态区][MCP指令 A][B][C] → cache hit ✅（prefix 相同）
请求 3: [静态区][半静态区][MCP指令 A][B]    → cache miss ❌（C 断开，变化点在 B 之后）
请求 4: [静态区][半静态区][MCP指令 A][B][D] → cache miss ❌（D 连接，变化点在 B 之后）
```

如果 MCP 指令有 1000 token，每次 cache miss 意味着额外的 1000 token 计算（约 0.003 美元/次）。在高频调用下（每天 10 万次），每天额外成本约 300 美元。

### 15.12.2 解决方案 1：DANGEROUS\_uncachedSystemPromptSection

Claude Code 用 `DANGEROUS_uncachedSystemPromptSection()` 包装 MCP 指令。效果：

- MCP 指令放在 System Prompt 的 **最后** （动态区），让前面的静态区和半静态区仍然命中缓存
- 函数名带 `DANGEROUS` 是提醒开发者：这节内容会破坏缓存，谨慎使用
- 实际损失从“整个 prompt cache miss”降低为“只有 MCP 指令部分 cache miss”

### 15.12.3 解决方案 2：Agent List 附件注入

更高级的优化：不仅是 MCP 指令，Agent 列表（可用的子代理名称、描述、能力）也是动态的。如果放在工具描述（tool schema）中，每次变化都会导致 **工具 schema 缓存 bust** 。

💾 附件注入方案

将 Agent 列表从工具描述中移出，改为通过 **附件消息** （attachment message）注入：

- 工具 schema 保持不变 → 工具 schema 缓存不受影响
- Agent 列表作为单独的消息块注入 → 变化只影响该消息的缓存
- **收益** ：Agent 列表占 fleet cache\_creation tokens 的 ~10.2%，改为附件注入后这部分缓存不再每轮 bust

### 15.12.4 MCP 缓存设计最佳实践

| 策略 | 做法 | 缓存影响 |
| --- | --- | --- |
| **排序稳定** | MCP 服务器按 name 字母序排列 | 避免顺序变化导致的缓存 bust |
| **指令精简** | MCP instructions 只包含必要信息，不包含示例 | 减少动态区 token 量 |
| **放最后** | MCP 指令放 System Prompt 最末尾 | 最大化前面静态区的缓存命中 |
| **附件注入** | 动态列表用附件消息而非工具描述 | 避免工具 schema 缓存 bust |

💡 面试加分点

当被问“MCP 在生产环境有什么挑战”时，大多数人回答安全或性能。如果你能说出 **缓存冲突**——MCP 的动态性破坏 prompt cache、以及 DANGEROUS\_uncachedSystemPromptSection 和附件注入两种解决方案——能展现出对工业级 MCP 部署的深入理解。

Q14: MCP 与 Prompt 缓存存在什么冲突？如何缓解？

**冲突** ：MCP 服务器可随时连接/断开，导致 MCP instructions 每轮可能变化。如果用普通方式注入 System Prompt，变化点之后的所有内容 cache miss。1000 token 的缓存 miss 意味着额外延迟和成本。  

**缓解方案 1** ：用 DANGEROUS\_uncachedSystemPromptSection() 包装 MCP 指令，放在 System Prompt 最末尾。前面的静态区和半静态区仍然命中缓存。函数名带 DANGEROUS 提醒开发者缓存影响。  

**缓解方案 2** ：Agent 列表从工具描述中移出，改为附件消息注入。避免工具 schema 每轮变化导致缓存 bust。实测节省 ~10.2% cache\_creation tokens。

Q15: MCP 缓存设计的最佳实践有哪些？

四项最佳实践：① **排序稳定**——MCP 服务器按 name 字母序排列，避免顺序变化导致缓存 bust；② **指令精简**——MCP instructions 只包含必要信息，不包含示例，减少动态区 token 量；③ **放最后**——MCP 指令放 System Prompt 最末尾，最大化前面静态区的缓存命中；④ **附件注入**——动态列表用附件消息而非工具描述，避免工具 schema 缓存 bust。

单选题

1\. MCP 解决的核心问题是？

A LLM 推理速度慢

B N个框架×M个工具的适配爆炸问题

C Agent 内存不足

D 模型训练成本高

**解析：** MCP 统一了 Agent 与工具的连接方式。工具只需实现一次 MCP Server，所有支持 MCP 的 Agent 都能用。N×M 变成 N+M。

单选题

2\. MCP 基于什么通信协议？

A HTTP REST

B gRPC

C JSON-RPC 2.0

D WebSocket

**解析：** MCP 基于 JSON-RPC 2.0 协议，支持三种传输方式：stdio、SSE（即将废弃）和 Streamable HTTP（2025-03-26 新增，推荐）。

单选题

3\. MCP 的三个核心概念不包括以下哪个？

A Tools（工具）

B Resources（资源）

C Prompts（提示模板）

D Gradients（梯度）

**解析：** MCP 三大核心概念：Tools、Resources、Prompts。Gradients 是深度学习概念。

单选题

4\. MCP 的 stdio 传输方式适合什么场景？

A 跨机器通信

B 本地工具同机部署

C 高并发云服务

D 移动端应用

**解析：** stdio 传输：Server 作为子进程运行，通过标准输入输出通信。简单、零网络开销，适合本地工具。

单选题

5\. MCP 和 Function Calling 的关系是？

A MCP 替代了 Function Calling

B Function Calling 替代了 MCP

C MCP 标准化了工具暴露方式，Agent 内部仍可用 Function Calling

D 两者完全无关

**解析：** MCP 不替代 Function Calling，而是标准化工具的暴露方式。Agent 内部仍然可以用 Function Calling 调用工具。

多选题

6\. 以下哪些支持 MCP？（多选）

A Claude Desktop

B Cursor

C LangChain

D Windows 记事本

**解析：** Claude Desktop、Cursor、LangChain 都支持 MCP。Windows 记事本与 MCP 无关。

多选题

7\. 关于 MCP 的 Resources（资源），以下说法正确的是？（多选）

A Resources 是只读的上下文数据

B 可以包含文件内容

C Resources 可以被 LLM 直接修改

D 可以包含数据库记录

**解析：** Resources 是只读的上下文数据，不能被 LLM 修改。可以包含文件内容、数据库记录等。

多选题

8\. 编写 MCP Server 后，哪些 Agent 框架可以直接使用它？（多选）

A 支持 MCP 的任何框架

B LangChain（已集成 MCP）

C Spring AI（已集成 MCP）

D Google ADK（已集成 MCP）

**解析：** MCP 是跨框架标准。只要框架支持 MCP 协议，就能直接使用任何 MCP Server。这就是 N+M 的好处。

单选题

9\. MCP 协议的底层通信协议是 JSON-RPC 2.0，以下哪个是 JSON-RPC 2.0 的必填字段？

A jsonrpc（协议版本）

B id（请求标识）

C method（方法名）

D params（参数对象）

**解析：** JSON-RPC 2.0 规定每条消息必须包含 "jsonrpc" 字段且值为 "2.0"。id 仅用于请求（通知不需要），method 和 params 在响应消息中不出现。

单选题

10\. 在使用 mcp Python 库编写客户端时，以下哪个步骤必须最先执行？

A session.call\_tool()

B session.list\_tools()

C session.initialize()

D session.read\_resource()

**解析：** session.initialize() 是握手的第一步，完成协议版本协商和能力声明。跳过此步直接调用其他方法会报错，因为服务器还不知道客户端支持哪些能力。

多选题

11\. 关于 MCP 的 stdio 传输方式，以下说法正确的是？（多选）

A Server 作为 Client 的子进程运行

B 通过 stdin/stdout 进行通信

C 支持跨机器调用

D 零网络开销，适合本地工具

**解析：** stdio 传输中 Server 是子进程，通过标准输入输出通信，零网络开销，但不支持跨机器。跨机器需要使用 SSE 传输。

多选题

12\. 关于 MCP 的 Streamable HTTP 传输方式，以下说法正确的是？（多选）

A 以普通 HTTP 为基础，可选升级为 SSE 流式响应

B 支持无状态服务器，适配 Serverless 部署

C 断线可通过 Session-Id 恢复连接

D 必须维持长连接，不适合弹性扩缩容

**解析：** Streamable HTTP 以普通 HTTP 为基础，服务器可选升级为 SSE 流。支持无状态和有状态两种模式，断线可通过 Session-Id 恢复。它不需要维持长连接——这正是它取代 SSE 的核心优势。

多选题

13\. MCP Server 的三类能力中，以下描述正确的是？（多选）

A Tools 是可被 LLM 调用的函数，有输入参数和返回值

B Resources 是只读数据，通过 URI 标识

C Prompts 是预定义的提示模板，接受参数生成完整提示

D Resources 可以被 LLM 直接修改和写入

**解析：** Tools 是可调用的函数，Resources 是只读数据（不能被 LLM 修改），Prompts 是提示模板。Resources 的只读特性是其与 Tools 的关键区别——Resources 提供上下文，Tools 执行操作。

单选题

14\. MCP Gateway 的核心价值是什么？

A 替代所有 MCP Server 的功能

B 提供统一入口管理多个 MCP Server，实现路由、鉴权、限流

C 让 Agent 直接连接更多 MCP Server

D 加速 MCP 协议的传输速度

**解析：** MCP Gateway 作为统一入口，Agent 只需连接 Gateway 一个端点，Gateway 代理转发到所有后端 MCP Server。它提供路由策略、安全管控、负载均衡等能力，而非替代 Server 功能或加速传输。

单选题

15\. MCP Skills 市场与传统 App Store 的本质区别是什么？

A Skills 市场的应用数量更多

B Skills 市场面向 Agent 提供可组合的能力包，而非面向用户提供独立应用

C Skills 市场不需要审核

D App Store 的应用也可以被 Agent 调用

**解析：** App Store 卖的是产品——用户直接使用的完整应用；Skills 市场卖的是能力——Agent 组合使用的专业技能包。前者面向终端用户，后者面向 Agent（代理用户）。Skills 更注重可组合性和标准化接口。

多选题

16\. MCP Gateway 支持的路由策略有哪些？（多选）

A 按工具类型路由：根据工具名称/类别分发到对应专长的 Server

B 按服务优先级路由：优先使用高优先级 Server，故障时降级

C 按负载均衡路由：根据各 Server 当前负载动态选择最空闲实例

D 按用户等级路由：VIP用户优先使用高端 Server

**解析：** MCP Gateway 支持三种路由策略：按工具类型、按服务优先级、按负载均衡。按用户等级路由不是 MCP Gateway 的标准策略。三种策略可以组合使用——先按工具类型分流，再在组内按优先级或负载均衡选择。

多选题

17\. 关于 MCP 安全管理，以下说法正确的是？（多选）

A 最小权限原则：每个 MCP Server 只申请必需权限

B 默认拒绝原则：未经明确授权的操作默认拒绝

C 可审计原则：每一次调用都有日志，异常可追溯

D MCP Server 不需要任何权限管控，Agent 天然安全

**解析：** MCP 安全三原则是：最小权限、默认拒绝、可审计。没有权限管控的 MCP Server 存在安全风险——恶意 Prompt 可以通过 Agent 间接调用 MCP Server 执行危险操作。权限管理是必须的，而非可选的。

单选题

18\. MCP 与 Prompt 缓存冲突的根本原因是？

A MCP 服务器响应速度太慢

B MCP 服务器可随时连接/断开，导致指令每轮可能变化，破坏 prompt prefix 缓存

C MCP 协议与 HTTP 不兼容

D MCP 服务器的 token 数量超过了模型限制

**解析：** MCP 的动态性是根本原因——服务器连接/断开导致 MCP instructions 每轮可能变化，变化点之后的所有 prompt 内容 cache miss。解决方案是将 MCP 指令放 System Prompt 最末尾（DANGEROUS\_uncachedSystemPromptSection），让前面的静态区仍命中缓存。

多选题

19\. 缓解 MCP 缓存冲突的最佳实践包括哪些？

A MCP 服务器按 name 字母序排列（排序稳定）

B MCP instructions 只包含必要信息，不含示例（指令精简）

C MCP 指令放 System Prompt 最末尾（放最后）

D 动态 Agent 列表用附件消息注入而非工具描述（附件注入）

**解析：** 四项全部正确。排序稳定避免顺序变化导致缓存 bust；指令精简减少动态区 token 量；放最后最大化前面静态区的缓存命中；附件注入避免工具 schema 缓存 bust（实测节省 ~10.2% cache tokens）。
