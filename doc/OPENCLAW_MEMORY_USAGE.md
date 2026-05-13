# NexusMemory 调度与使用说明：以 OpenClaw 为例

## 1. 系统角色

NexusMemory 是独立记忆服务。

OpenClaw 是 Agent 调度方。

MySQL 保存记忆元数据、原文、分数、日志。

Qdrant 保存向量，用于语义检索。

SiliconFlow embedding 负责把文本转向量。

SiliconFlow rerank 负责对检索结果二次排序。

```text
OpenClaw Agent
  |
  | MCP Tools
  v
NexusMemory MCP Server
  |
  +--> MySQL: 记忆表、日志表
  |
  +--> Qdrant: 向量 collection
  |
  +--> SiliconFlow: embedding + rerank
```

## 2. 启动顺序

```bash
cd /home/zzzt/Public/project/zvtmen
```

```bash
docker compose up -d
```

```bash
docker compose ps
```

```bash
npm run db:push
```

STDIO 模式：

```bash
npm run build
npm run start:mcp:stdio
```

SSE 模式：

```bash
npm run build
npm run start:mcp:sse
```

开发模式：

```bash
npx tsx api/mcp/stdio.ts
```

```bash
npx tsx api/mcp/sse.ts
```

## 3. OpenClaw 接入方式

### 3.1 STDIO 本地接入

适合 OpenClaw 和 NexusMemory 在同一台机器。

```yaml
plugins:
  nexus-memory:
    type: mcp
    transport: stdio
    command: npx
    args:
      - tsx
      - /home/zzzt/Public/project/zvtmen/api/mcp/stdio.ts
    env:
      DATABASE_URL: mysql://root:rootpass@127.0.0.1:3306/nexus_memory
      QDRANT_URL: http://127.0.0.1:6333
      QDRANT_API_KEY: ""
      EMBEDDING_API_KEY: sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi
      EMBEDDING_BASE_URL: https://api.siliconflow.cn/v1
      RERANK_API_KEY: sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi
      RERANK_BASE_URL: https://api.siliconflow.cn/v1
    autoRetain: true
    autoRecall: true
```

### 3.2 SSE 远程接入

适合 OpenClaw 和 NexusMemory 不在同一进程，或需要远程访问。

先启动服务：

```bash
npm run start:mcp:sse
```

OpenClaw 配置：

```yaml
plugins:
  nexus-memory:
    type: mcp
    transport: sse
    url: http://172.16.52.153:3001/mcp/sse
    autoRetain: true
    autoRecall: true
```

如果只在本机使用：

```yaml
plugins:
  nexus-memory:
    type: mcp
    transport: sse
    url: http://127.0.0.1:3001/mcp/sse
    autoRetain: true
    autoRecall: true
```

## 4. OpenClaw 调度策略

### 4.1 会话开始

OpenClaw 应先根据当前任务生成检索 query。

调用：

```text
memory_search
```

建议 query 由这几类信息组成：

```text
用户当前问题
项目名称
相关文件/模块名
关键报错
用户偏好
```

示例：

```json
{
  "agent_id": "openclaw:zvtmen:dev",
  "query": "用户在 zvtmen 项目中配置 Docker MySQL Qdrant 并验证 NexusMemory 全链路",
  "limit": 7
}
```

### 4.2 任务执行中

当 Agent 遇到需要长期记住的信息时调用：

```text
memory_write
```

适合写入：

```text
用户明确偏好
项目固定路径
环境配置结论
已验证通过的命令
接口调用方式
长期有效的排障结论
业务规则
账号无关的工程约定
```

不建议写入：

```text
一次性临时输出
完整密钥明文
短期猜测
未验证结论
大量日志原文
与项目无关闲聊
```

示例：

```json
{
  "agent_id": "openclaw:zvtmen:dev",
  "content": "zvtmen 项目本机启动顺序：docker compose up -d 启动 MySQL/Qdrant，npm run db:push 同步表结构，npm run dev:lan 允许局域网访问 172.16.52.153:3000。",
  "initial_weight": 80
}
```

### 4.3 生成回答前

OpenClaw 应再次根据最终问题调用：

```text
memory_search
```

用途：

```text
补充历史上下文
确认用户偏好
确认项目配置
避免重复排查
```

### 4.4 任务完成后

OpenClaw 应把最终稳定结论写入记忆。

调用：

```text
memory_write
```

示例：

```json
{
  "agent_id": "openclaw:zvtmen:dev",
  "content": "Docker 已在 zzzt-RuiTian-100IRH 上配置成功。Docker CE 29.4.3，Compose v5.1.3。MySQL 容器 nexus-mysql 暴露 3306，Qdrant 容器 nexus-qdrant 暴露 6333/6334。test/data 全链路验证通过，Qdrant collection 为 agent_memories。",
  "initial_weight": 90
}
```

### 4.5 定期维护

OpenClaw 可按天或按任务批次调用：

```text
memory_decay
```

建议频率：

```text
个人开发：每天 1 次
团队环境：每 12 小时 1 次
高频 Agent：每 100 次任务后 1 次
```

示例：

```json
{
  "agent_id": "openclaw:zvtmen:dev"
}
```

## 5. agent_id 设计

推荐格式：

```text
openclaw:<project>:<scope>
```

示例：

```text
openclaw:zvtmen:dev
openclaw:zvtmen:prod
openclaw:zvtmen:docker
openclaw:zvtmen:mcp
```

不要把不同项目共用同一个 `agent_id`。

不要把测试环境和生产环境共用同一个 `agent_id`。

## 6. 工具清单

### 6.1 memory_write

用途：

```text
写入新记忆
自动提炼核心内容
生成 embedding
写入 MySQL
写入 Qdrant
自动合并相似记忆
```

参数：

```json
{
  "agent_id": "openclaw:zvtmen:dev",
  "content": "需要长期记住的内容",
  "initial_weight": 70
}
```

权重建议：

```text
90-100: 强规则、长期稳定结论、关键环境配置
70-89: 项目经验、常用流程、已验证排障方案
40-69: 普通上下文、阶段性结论
0-39: 低价值、短期信息
```

### 6.2 memory_search

用途：

```text
按语义召回记忆
按 deep/middle/shallow 分层检索
使用 rerank 二次排序
返回最相关上下文
```

参数：

```json
{
  "agent_id": "openclaw:zvtmen:dev",
  "query": "如何启动 Docker MySQL Qdrant 并验证全链路",
  "limit": 7
}
```

可选阈值：

```json
{
  "agent_id": "openclaw:zvtmen:dev",
  "query": "Docker 端口访问失败",
  "limit": 10,
  "deep_threshold": 0.3,
  "middle_threshold": 0.25,
  "shallow_threshold": 0.2
}
```

### 6.3 memory_get

用途：

```text
根据 memory_id 获取完整原文
用于溯源
用于确认检索结果细节
```

参数：

```json
{
  "memory_id": 1
}
```

### 6.4 memory_list

用途：

```text
列出某个 agent_id 下的记忆
可按 deep/middle/shallow 筛选
```

参数：

```json
{
  "agent_id": "openclaw:zvtmen:dev",
  "category": "deep",
  "limit": 50
}
```

### 6.5 memory_delete

用途：

```text
删除错误记忆
同时删除 MySQL 和 Qdrant 记录
```

参数：

```json
{
  "memory_id": 1
}
```

### 6.6 memory_decay

用途：

```text
执行记忆衰减
长期未召回的记忆降低分数
可能从 deep 降到 middle 或 shallow
```

参数：

```json
{
  "agent_id": "openclaw:zvtmen:dev"
}
```

### 6.7 memory_stats

用途：

```text
查看记忆数量
查看 deep/middle/shallow 分布
查看平均分
```

参数：

```json
{
  "agent_id": "openclaw:zvtmen:dev"
}
```

### 6.8 memory_get_config

用途：

```text
查看 embedding 模型
查看 rerank 状态
查看检索阈值
查看评分规则
```

参数：

```json
{}
```

### 6.9 memory_patch_config

用途：

```text
运行时调整检索阈值
运行时开关 rerank
无需重启服务
```

参数：

```json
{
  "deep_threshold": 0.3,
  "middle_threshold": 0.25,
  "shallow_threshold": 0.2,
  "rerank_enabled": true
}
```

## 7. 推荐 OpenClaw 系统提示词

```text
你已接入 NexusMemory MCP 记忆系统。

每次开始处理用户任务时，先根据用户问题、项目名、文件名、错误信息调用 memory_search。

如果检索结果和当前任务相关，把结果作为上下文参考；如果不相关，不要强行使用。

当用户明确表达长期偏好、项目固定配置、稳定排障结论、已验证命令、业务规则时，调用 memory_write 写入。

不要写入一次性日志、未验证猜测、完整密钥明文、无关闲聊。

任务结束时，如产生稳定结论，调用 memory_write 保存摘要。

同一项目使用固定 agent_id：openclaw:zvtmen:dev。
```

## 8. 推荐调用流程

### 8.1 用户提问

```text
用户：为什么其他电脑打不开 http://172.16.52.153:3000？
```

### 8.2 OpenClaw 检索

```json
{
  "tool": "memory_search",
  "arguments": {
    "agent_id": "openclaw:zvtmen:dev",
    "query": "其他电脑无法访问 172.16.52.153:3000 Vite dev server 局域网 host 0.0.0.0",
    "limit": 7
  }
}
```

### 8.3 OpenClaw 执行任务

```text
检查 ss -ltnp
检查 vite.config.ts
确认 npm run dev 只本机访问
新增 npm run dev:lan
验证 0.0.0.0:3000
```

### 8.4 OpenClaw 写入结论

```json
{
  "tool": "memory_write",
  "arguments": {
    "agent_id": "openclaw:zvtmen:dev",
    "content": "zvtmen 项目如需局域网访问 Vite 服务，使用 npm run dev:lan，即 vite --host 0.0.0.0。npm run dev 默认只适合本机访问。访问地址为 http://172.16.52.153:3000/。",
    "initial_weight": 85
  }
}
```

## 9. 分层策略

当前默认分层：

```text
deep:    高价值、长期稳定、优先召回
middle:  普通项目经验、常用流程
shallow: 临时上下文、低价值信息
```

评分来源：

```text
initial_weight
检索召回次数
相似记忆合并
时间衰减
```

写入后系统根据分数自动归类：

```text
deep
middle
shallow
```

## 10. 检索结果使用原则

OpenClaw 应优先使用：

```text
rerank 分更高的结果
deep 层结果
与当前项目 agent_id 匹配的结果
最近验证过的结果
包含命令和具体路径的结果
```

OpenClaw 应谨慎使用：

```text
低 similarity 结果
过旧结果
shallow 层结果
和当前用户问题只弱相关的结果
```

## 11. 验证 MCP 是否可用

基础设施：

```bash
docker compose ps
curl http://127.0.0.1:6333/healthz
docker exec nexus-mysql mysql -uroot -prootpass nexus_memory -e "SHOW TABLES;"
```

完整验证：

```bash
npm run verify:fullchain
```

只验证 Web/tRPC 主链路：

```bash
VERIFY_MCP=0 npm run verify:fullchain
```

## 12. 常见调度问题

### 12.1 检索不到结果

```bash
curl http://127.0.0.1:6333/collections
```

```bash
docker exec nexus-mysql mysql -uroot -prootpass nexus_memory -e "SELECT COUNT(*) FROM agent_memories;"
```

检查：

```text
agent_id 是否一致
是否已经写入记忆
Qdrant collection 是否存在
embedding key 是否有效
query 是否过短
threshold 是否过高
```

### 12.2 写入失败

检查：

```bash
docker compose ps
```

```bash
cat .env | grep -E 'DATABASE_URL|QDRANT_URL|EMBEDDING|RERANK'
```

### 12.3 OpenClaw 无法连接 SSE

检查：

```bash
ss -ltnp | grep ':3001'
```

```bash
curl -i http://127.0.0.1:3001/mcp/sse
```

局域网访问时：

```bash
sudo ufw allow 3001/tcp
```

### 12.4 OpenClaw 调用了错误 agent_id

检查记忆分布：

```bash
docker exec nexus-mysql mysql -uroot -prootpass nexus_memory -e "SELECT agent_id, COUNT(*) FROM agent_memories GROUP BY agent_id;"
```

## 13. 建议的最小可用配置

```yaml
plugins:
  nexus-memory:
    type: mcp
    transport: stdio
    command: npx
    args:
      - tsx
      - /home/zzzt/Public/project/zvtmen/api/mcp/stdio.ts
    env:
      DATABASE_URL: mysql://root:rootpass@127.0.0.1:3306/nexus_memory
      QDRANT_URL: http://127.0.0.1:6333
      EMBEDDING_API_KEY: sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi
      EMBEDDING_BASE_URL: https://api.siliconflow.cn/v1
      RERANK_API_KEY: sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi
      RERANK_BASE_URL: https://api.siliconflow.cn/v1
```

