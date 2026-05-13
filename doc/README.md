# NexusMemory

Agent 智能分层记忆管理系统。基于 Qdrant 向量数据库 + MySQL 关系映射，支持记忆评分驱动的分层检索（深层/中层/浅层）、LLM 自动提炼核心内容、记忆合并扩展，并通过 MCP (Model Context Protocol) 协议暴露为标准化服务，可直接接入 OpenClaw 等 Agent 框架。

---

## 技术架构

```
                    +------------------+
                    |   MCP Client     |
                    | (OpenClaw/Claude)|
                    +--------+---------+
                             |
            +----------------+---------------+
            | stdio          | SSE (HTTP)   |
    +-------v------+  +------v--------------+
    | MCP Server   |  | api/mcp/sse.ts     |
    | (built-in)   |  | :3001              |
    +-------+------+  +------+--------------+
            |                |
            +--------+-------+
                     |
    +----------------v------------------------+
    |           Hono Web Server              |
    |  +-----------+  +------------------+   |
    |  | tRPC API  |  | MCP SSE Endpoint |   |
    |  | /api/trpc |  | /mcp/sse         |   |
    |  +-----------+  +------------------+   |
    +-----------------+----------------------+
                      |
        +-------------+------------+
        |                          |
   +----v------+           +-------v------+
   |  Qdrant   |           |    MySQL     |
   | 向量数据库 |           |   关系映射    |
   | (RAG检索) |           | (完整原文)    |
   +-----------+           +--------------+
        ^
        |
   +----v------------------+
   | OpenAI / SiliconFlow  |
   | (Embedding + LLM)     |
   +------------------------+
```

## 目录结构

```
.
├── api/                          # 后端服务
│   ├── boot.ts                   # Hono 主入口 (tRPC + MCP SSE)
│   ├── config/                   # 核心配置文件
│   │   ├── memory.ts             # 记忆系统全部配置 (embedding/rerank/阈值/评分)
│   │   └── index.ts
│   ├── context.ts                # tRPC 上下文
│   ├── lib/                      # 服务层
│   │   ├── embedding.ts          # Embedding 服务 (多提供商支持)
│   │   ├── env.ts                # 环境变量
│   │   ├── memory.ts             # 核心记忆业务逻辑
│   │   ├── openai.ts             # LLM 服务 (提炼/扩展/合并判断)
│   │   ├── qdrant.ts             # Qdrant 向量数据库操作
│   │   ├── rerank.ts             # Rerank 重排序服务
│   │   ├── vite.ts               # Vite 静态文件服务
│   │   └── http.ts               # HTTP 工具
│   ├── middleware.ts             # tRPC 中间件
│   ├── mcp/                      # MCP 协议实现
│   │   ├── server.ts             # MCP Server (9个Tools)
│   │   ├── stdio.ts              # STDIO Transport 启动器
│   │   └── sse.ts                # SSE Transport 启动器
│   ├── queries/
│   │   └── connection.ts         # MySQL 连接 (Drizzle)
│   ├── routers/                  # tRPC 路由
│   │   ├── memory.ts             # 记忆 CRUD / 检索 / 配置
│   │   └── table.ts              # 数据对照表 API
│   └── router.ts                 # 路由注册中心
│
├── contracts/                    # 前后端共享类型
├── db/                           # 数据库
│   ├── schema.ts                 # Drizzle 表定义 (2张表)
│   ├── relations.ts              # 表关系
│   └── migrations/               # 迁移文件
│
├── src/                          # 前端 (React 19 + TypeScript)
│   ├── components/               # 组件
│   │   ├── ui/                   # shadcn/ui 基础组件
│   │   ├── memory/               # 业务组件
│   │   │   ├── ActivityRadar.tsx
│   │   │   ├── AgentSelector.tsx
│   │   │   ├── MemoryNebula.tsx
│   │   │   └── StatsCards.tsx
│   │   └── Navbar.tsx            # 导航栏
│   ├── pages/                    # 页面
│   │   ├── Home.tsx              # 全景视图 (Dashboard)
│   │   ├── Ingest.tsx            # 记忆录入与提炼
│   │   ├── Search.tsx            # 记忆检索与回溯 (含阈值设置)
│   │   ├── Evolution.tsx         # 进化控制台
│   │   └── Table.tsx             # 数据对照表
│   ├── lib/
│   │   ├── date.ts               # 日期格式化
│   │   └── utils.ts              # 工具函数
│   ├── providers/
│   │   └── trpc.tsx              # tRPC 客户端 Provider
│   ├── App.tsx                   # 路由定义
│   └── main.tsx                  # 入口
│
├── .env                          # 环境变量
├── drizzle.config.ts             # Drizzle ORM 配置
├── package.json
├── tsconfig.json                 # TypeScript 主配置
├── tsconfig.server.json          # 服务端 TypeScript 配置
├── vite.config.ts                # Vite 配置
└── docker-compose.yml            # 基础设施 (Qdrant + MySQL)
```

---

## 从零开始本地跑通

如果本机还没有 Docker，或 Qdrant/MySQL 没有启动，请先按 [本机 Qdrant/MySQL 配置与启用指南](./LOCAL_INFRA_SETUP.md) 操作。

### 前置条件

- **Node.js 20+**
- **Docker & Docker Compose**（用于 Qdrant 和 MySQL）
- **SiliconFlow Key**（Embedding + Rerank）

### 第一步：克隆项目并安装依赖

```bash
git clone <your-repo-url> nexus-memory
cd nexus-memory
npm install
```

### 第二步：启动基础设施（Qdrant + MySQL）

项目已内置 `docker-compose.yml`，直接执行：

```bash
npm run infra:up
```

启动后确认服务正常：

```bash
# Qdrant 健康检查
curl http://localhost:6333/healthz
# 预期返回: {"status":"ok"}

# MySQL 容器健康状态
docker compose ps
```

### 第三步：配置环境变量

```bash
# 复制环境变量模板
cp .env.example .env
```

编辑 `.env` 文件，填写以下关键配置（Embedding/Rerank 使用同一密钥时，填同一个值即可）：

```env
# ─── 数据库 ─────────────────────────
DATABASE_URL=mysql://root:rootpass@127.0.0.1:3306/nexus_memory

# ─── Qdrant 向量数据库 ──────────────
QDRANT_URL=http://127.0.0.1:6333
QDRANT_API_KEY=

# ─── Embedding / Rerank (SiliconFlow) ────────
EMBEDDING_API_KEY=sk-your-siliconflow-key
EMBEDDING_BASE_URL=https://api.siliconflow.cn/v1
RERANK_API_KEY=sk-your-siliconflow-key
RERANK_BASE_URL=https://api.siliconflow.cn/v1

# ─── LLM（可选，未配置会使用启发式提炼）──────
LLM_API_KEY=
LLM_BASE_URL=
LLM_MODEL=gpt-4o-mini

# ─── 兼容变量（可选） ─────────────────
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1

# ─── 业务可选 ─────────────────────────
APP_ID=
APP_SECRET=
```

### 第四步：初始化数据库

```bash
# 推送 schema 到 MySQL (创建 agent_memories 和 memory_evolution_log 表)
npm run db:push
```

### 第五步：启动项目

#### 方式 A：Web 界面 + tRPC API（开发模式）

```bash
npm run dev
```

打开浏览器访问 `http://localhost:3000`，你将看到浅色主题的 Dashboard 界面。

#### 方式 B：MCP STDIO 模式（接入 OpenClaw / Claude Desktop）

```bash
npx tsx api/mcp/stdio.ts
```

此模式下通过标准输入输出通信，适合本地 Agent 框架接入。

#### 方式 C：MCP SSE 模式（远程接入 / 分布式系统）

```bash
npx tsx api/mcp/sse.ts
```

服务监听 `3001` 端口：
- SSE 端点：`http://localhost:3001/mcp/sse`
- 消息端点：`http://localhost:3001/mcp/message?sessionId=xxx`

### 第六步：全链路验证（test/data）

默认验证脚本会读取 `test/data/*.md`，并依次验证：
1. `memory.init`
2. `memory.write`（写入 4 份数据）
3. `memory.search`
4. `memory.stats`
5. `memory.logs`
6. `memory.decay`
7. `table.list`（断言 `syncStats.mismatch=0` 且 `syncStats.missing=0`）

```bash
# 需要先启动 dev 服务（http://127.0.0.1:3000）
npm run verify:fullchain
```

---

## 配置系统

所有核心参数集中在 `api/config/memory.ts`，支持运行时热更新：

```typescript
// Embedding 模型
embedding: {
  provider: "siliconflow",      // openai | local | siliconflow | jina
  model: "BAAI/bge-m3",
  dimensions: 1024,
}

// Rerank 模型
rerank: {
  enabled: true,                // 一键开关
  provider: "siliconflow",      // cohere | openai | siliconflow | jina
  model: "BAAI/bge-reranker-v2-m3",
}

// 分层检索阈值
retrieval: {
  layers: {
    deep:    { ratio: 4/7, threshold: 0.30 },
    middle:  { ratio: 2/7, threshold: 0.25 },
    shallow: { ratio: 1/7, threshold: 0.20 },
  }
}

// 评分规则
scoring: {
  deepThreshold: 75,    // >=75 为深层
  middleThreshold: 40,  // >=40 为中层
  recallBoost: 5,       // 每次召回 +5
  mergeBoost: 8,        // 合并 +8
  decayPerDay: 2,       // 每天未用 -2
}
```

**前端实时调节**：在「记忆检索」页面点击齿轮图标，可直接拖动滑块修改各层阈值（深层/中层/浅层），并提供了「默认」「严格」「宽松」三个快速预设。

---

## MCP 接入 OpenClaw

在 OpenClaw 的 `openclaw.yaml` 中配置 MCP 插件：

### STDIO 模式（推荐本地开发）

```yaml
plugins:
  nexus-memory:
    type: mcp
    transport: stdio
    command: npx
    args:
      - tsx
      - /absolute/path/to/nexus-memory/api/mcp/stdio.ts
    env:
      DATABASE_URL: mysql://root:rootpass@127.0.0.1:3306/nexus_memory
      QDRANT_URL: http://127.0.0.1:6333
      EMBEDDING_API_KEY: sk-your-key
      EMBEDDING_BASE_URL: https://api.siliconflow.cn/v1
      RERANK_API_KEY: sk-your-key
      RERANK_BASE_URL: https://api.siliconflow.cn/v1
    autoRetain: true
    autoRecall: true
```

### SSE 模式（远程/生产环境）

```yaml
plugins:
  nexus-memory:
    type: mcp
    transport: sse
    url: http://localhost:3001/mcp/sse
    autoRetain: true
    autoRecall: true
```

配置后，OpenClaw 会自动发现并调用以下 9 个 MCP Tools：

| Tool | 功能 | 典型使用 |
|------|------|---------|
| `memory_write` | 写入记忆（自动提炼+Embedding） | Agent 记住用户偏好 |
| `memory_search` | 分层检索（支持自定义阈值） | Agent 回忆相关信息 |
| `memory_get` | 获取记忆详情（含完整原文） | 溯源完整上下文 |
| `memory_list` | 列出指定层级记忆 | 查看全部深层记忆 |
| `memory_delete` | 删除记忆 | 清理过期数据 |
| `memory_decay` | 执行记忆衰减 | 定期维护任务 |
| `memory_stats` | 获取统计信息 | 监控记忆健康度 |
| `memory_get_config` | 读取系统配置 | 查看当前阈值 |
| `memory_patch_config` | 热更新配置 | 运行时调节阈值 |

---

## 核心机制说明

### 记忆写入流程

```
原始文本
    ↓
LLM 提炼核心内容 (gpt-4o-mini)
    ↓
Embedding 向量化 (BAAI/bge-m3)
    ↓
Qdrant 中搜索相似向量 (>0.88 则合并)
    ↓
存入 MySQL (核心内容 + 完整原文 + ID映射)
存入 Qdrant (向量 + agent_id/memory_cat/memory_coef)
```

### 分层检索流程

```
查询语句 → Embedding
    ↓
深层: 配额4个 → 取回 → threshold过滤 → 保留达标的，缺口转给中层
中层: 配额2个 + 深层缺口 → 取回 → threshold过滤 → 缺口转给浅层
浅层: 配额1个 + 所有缺口 → 取回 → threshold过滤
    ↓
Rerank 精排 (BAAI/bge-reranker-v2-m3)
    ↓
返回结果 (核心内容 + 完整原文)
    ↓
召回记忆评分 +5 (可能触发层级晋升)
```

### 数据对照表

MySQL 和 Qdrant 的数据通过 `qdrant_id` 字段关联：

```
MySQL agent_memories.id ──→ Qdrant Point.payload.memory_mysql_id
MySQL agent_memories.qdrant_id ──→ Qdrant Point.id
```

「数据对照」页面可查看每张记忆的同步状态：已同步 / 不匹配 / 缺失。

---

## 企业级优化建议

### 1) 稳定性方案
- 启动前配置体检：打印 provider/model/baseURL/vector dim，关键项缺失直接 fail fast。
- 外部依赖熔断与降级：Embedding/Rerank/LLM 超时后回退到上游分数或启发式提炼。
- 健康检查与重试：MySQL/Qdrant API 增加 retry/backoff，并统一错误码映射。

### 2) 性能方案
- 写入链路支持批量 embedding 与限流并发控制，减少高峰期 API 抖动。
- 检索链路加入热点查询缓存（query+agent 维度）和 rerank 候选池裁剪。
- Qdrant 参数调优（segment/index）并引入慢查询日志抽样。

### 3) 治理方案
- 密钥分层：Embedding/Rerank/LLM 独立密钥与轮换策略。
- tRPC/MCP 增加鉴权中间件与审计日志（tool 调用、调用者、耗时、结果状态）。
- 环境分层：dev/staging/prod 统一配置模板与发布门禁（check/test/build/verify）。

---

## License

MIT
