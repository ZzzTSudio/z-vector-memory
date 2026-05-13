# 启用与验证指令

## 1. 进入项目

```bash
cd /home/zzzt/Public/project/zvtmen
```

## 2. 启动基础设施

```bash
docker compose up -d       # 启动 MySQL + Qdrant
docker compose ps          # 查看 healthy 状态
```

## 3. Docker 无权限时

```bash
newgrp docker              # 刷新用户组
```

```bash
sg docker -c 'docker compose up -d'
sg docker -c 'docker compose ps'
```

## 4. 检查 MySQL

```bash
docker exec nexus-mysql mysql -uroot -prootpass nexus_memory -e "SHOW TABLES;"
```

```bash
docker exec nexus-mysql mysql -uroot -prootpass nexus_memory -e "SELECT COUNT(*) AS agent_memories FROM agent_memories;"
```

## 5. 检查 Qdrant

```bash
curl http://127.0.0.1:6333/healthz
```

```bash
curl http://127.0.0.1:6333/collections
```

## 6. 同步数据库表

```bash
npm run db:push
```

## 7. 本机启动项目

```bash
npm run dev
```

```text
http://127.0.0.1:3000/
```

## 8. 局域网启动项目

```bash
npm run dev:lan
```

```text
http://172.16.52.153:3000/
```

## 9. 验证 tRPC

```bash
curl "http://127.0.0.1:3000/api/trpc/memory.getConfig?batch=1&input=%7B%220%22%3A%7B%22json%22%3A%7B%7D%7D%7D"
```

## 10. 验证 test/data 全链路

```bash
VERIFY_MCP=0 npm run verify:fullchain
```

## 11. 验证完整链路

```bash
npm run verify:fullchain
```

## 12. 启动 MCP STDIO

```bash
npm run build
npm run start:mcp:stdio
```

## 13. 启动 MCP SSE

```bash
npm run build
npm run start:mcp:sse
```

```text
http://127.0.0.1:3001/mcp/sse
```

## 14. 查看日志

```bash
docker compose logs -f mysql
```

```bash
docker compose logs -f qdrant
```

## 15. 停止项目

```bash
Ctrl+C                      # 停止 npm run dev 或 npm run dev:lan
```

## 16. 停止基础设施

```bash
docker compose down         # 停止容器，保留数据
```

## 17. 清空基础设施数据

```bash
docker compose down -v      # 停止容器并删除 MySQL/Qdrant 数据
```

