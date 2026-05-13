# 本机 Qdrant/MySQL 配置与启用指南

本文档用于解决当前本机没有启动 Qdrant/MySQL，且可能还没有 Docker 的情况。按顺序执行后，可以启动 NexusMemory 所需基础设施，并跑通 `test/data` 全链路验证。

## 1. 检查当前环境

在项目根目录执行：

```bash
node -v
npm -v
docker --version
docker compose version
```

预期：
- Node.js 建议 `20+`
- npm 可正常输出版本
- `docker` 与 `docker compose` 都能输出版本

如果 `docker: command not found`，先执行第 2 节安装 Docker。

## 2. 安装 Docker

### Ubuntu / Debian / WSL Ubuntu

优先按 Docker 官方 Ubuntu 文档安装 Docker Engine 与 Compose plugin：

```bash
# 1) 清理可能冲突的旧包
for pkg in docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc; do
  sudo apt-get remove -y "$pkg" || true
done

# 2) 安装基础依赖
sudo apt-get update
sudo apt-get install -y ca-certificates curl

# 3) 添加 Docker 官方 GPG key
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# 4) 添加 Docker apt 源
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# 5) 安装 Docker Engine + Compose plugin
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

允许当前用户不加 `sudo` 使用 Docker：

```bash
sudo usermod -aG docker "$USER"
newgrp docker
```

验证：

```bash
docker run hello-world
docker compose version
```

### Windows

推荐安装 Docker Desktop，并启用 WSL 2 backend。

步骤：
1. 安装/启用 WSL 2。
2. 安装 Docker Desktop for Windows。
3. Docker Desktop 设置中启用 WSL Integration，并选择你的 Ubuntu 发行版。
4. 在 WSL Ubuntu 终端里执行：

```bash
docker --version
docker compose version
```

### macOS

安装 Docker Desktop for Mac，启动 Docker Desktop 后执行：

```bash
docker --version
docker compose version
```

官方入口：
- Ubuntu Docker Engine: https://docs.docker.com/installation/ubuntulinux/
- Docker Desktop Windows: https://docs.docker.com/desktop/setup/install/windows-install/
- Docker Desktop macOS: https://docs.docker.com/installation/mac/
- Docker Compose: https://docs.docker.com/compose/install/

## 3. 启动 MySQL 与 Qdrant

项目已内置 `docker-compose.yml`，包含：
- MySQL 8.0：`127.0.0.1:3306`
- Qdrant：`127.0.0.1:6333`

启动：

```bash
npm run infra:up
```

查看状态：

```bash
docker compose ps
```

健康检查：

```bash
curl http://127.0.0.1:6333/healthz
```

预期返回：

```json
{"status":"ok"}
```

如果 MySQL 还在初始化，等 20-60 秒后再看：

```bash
docker compose logs -f mysql
```

## 4. 配置 `.env`

如果还没有 `.env`：

```bash
cp .env.example .env
```

确认 `.env` 至少包含以下配置：

```env
DATABASE_URL=mysql://root:rootpass@127.0.0.1:3306/nexus_memory

QDRANT_URL=http://127.0.0.1:6333
QDRANT_API_KEY=

EMBEDDING_API_KEY=sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi
EMBEDDING_BASE_URL=https://api.siliconflow.cn/v1
RERANK_API_KEY=sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi
RERANK_BASE_URL=https://api.siliconflow.cn/v1

LLM_API_KEY=
LLM_BASE_URL=
LLM_MODEL=gpt-4o-mini
```

说明：
- `LLM_API_KEY` 可为空；为空时写入记忆会使用本地启发式提炼，不影响 embedding、检索和 rerank。
- embedding 模型默认是 `BAAI/bge-m3`，向量维度为 `1024`。
- rerank 模型默认是 `BAAI/bge-reranker-v2-m3`。

## 5. 初始化 MySQL 表结构

确认基础设施已启动后执行：

```bash
npm run db:push
```

该命令会创建：
- `agent_memories`
- `memory_evolution_log`

如果这里报 `ECONNREFUSED 127.0.0.1:3306`，说明 MySQL 没启动或还没 ready。先执行：

```bash
docker compose ps
docker compose logs mysql --tail=100
```

## 6. 启动 Web/tRPC 服务

```bash
npm run dev
```

启动后访问：

```text
http://127.0.0.1:3000
```

如果需要从同一局域网的其他电脑访问，不要用 `npm run dev`，改用：

```bash
npm run dev:lan
```

启动日志应出现类似：

```text
Local:   http://localhost:3000/
Network: http://172.16.52.153:3000/
```

其他电脑访问：

```text
http://172.16.52.153:3000/
```

如果其他电脑仍然打不开，按顺序检查：

```bash
# 1. 确认服务监听在 0.0.0.0:3000 或 172.16.52.153:3000，而不是只监听 127.0.0.1:3000
ss -ltnp | grep ':3000'

# 2. 确认本机 IP
ip -4 addr show | grep 'inet '

# 3. 检查防火墙
sudo ufw status

# 4. 如 UFW 开启，放行 3000 端口
sudo ufw allow 3000/tcp
```

`npm run dev` 默认只适合本机访问；`npm run dev:lan` 会把开发服务暴露到局域网。局域网内其他设备能访问你的前端和 tRPC 接口，所以只在可信网络中使用。

快速检查 tRPC：

```bash
curl "http://127.0.0.1:3000/api/trpc/ping?input=%7B%7D"
curl "http://127.0.0.1:3000/api/trpc/memory.getConfig?input=%7B%7D"
```

`memory.getConfig` 里应看到：

```json
"embedding":{"provider":"siliconflow","model":"BAAI/bge-m3","dimensions":1024}
```

## 7. 用 `test/data` 跑全链路验证

保持 `npm run dev` 正在运行，另开一个终端执行：

```bash
npm run verify:fullchain
```

验证脚本会做这些事情：
- 初始化 Qdrant collection
- 读取 `test/data/*.md`
- 写入 4 条测试记忆
- 执行分层检索与 rerank
- 检查统计、日志、衰减
- 检查 MySQL 与 Qdrant 对照表一致性
- 验证 MCP STDIO 与 MCP SSE

成功时最后会输出：

```text
[verify] FULLCHAIN PASSED
```

如果只想先验证 tRPC 主链路，不跑 MCP：

```bash
VERIFY_MCP=0 npm run verify:fullchain
```

## 8. MCP 启用方式

### STDIO

适合本地 Agent/Claude/OpenClaw 接入：

```bash
npx tsx api/mcp/stdio.ts
```

构建后：

```bash
npm run build
npm run start:mcp:stdio
```

### SSE

适合远程/HTTP 接入：

```bash
npx tsx api/mcp/sse.ts
```

默认端点：

```text
GET  http://127.0.0.1:3001/mcp/sse
POST http://127.0.0.1:3001/mcp/message?sessionId=...
```

构建后：

```bash
npm run build
npm run start:mcp:sse
```

## 9. 常见问题

### `docker: command not found`

Docker 未安装或当前 shell 找不到 Docker。按第 2 节安装后重新打开终端。

### `permission denied while trying to connect to the Docker daemon`

当前用户不在 `docker` 组：

```bash
sudo usermod -aG docker "$USER"
newgrp docker
```

### `Cannot connect to the Docker daemon`

Docker 服务没启动：

```bash
sudo systemctl status docker
sudo systemctl start docker
```

Windows/macOS 需要确认 Docker Desktop 已启动。

### `docker.service` 启动失败：`no sockets found via socket activation`

如果 `journalctl -xeu docker.service` 里看到：

```text
failed to load listeners: no sockets found via socket activation
```

说明 Docker 已安装，但 `docker.socket` 状态异常。若 `/run/docker.sock` 仍指向 Podman：

```bash
ls -l /run/docker.sock
# /run/docker.sock -> /run/podman/podman.sock
```

可以直接执行项目内修复脚本：

```bash
./scripts/fix-docker-daemon.sh
```

脚本会重置 Docker unit、删除残留 Podman socket 链接、重启 Docker，并执行 `docker run hello-world`。

也可以手动重置并重启 socket：

```bash
sudo systemctl daemon-reload
sudo systemctl reset-failed docker.service docker.socket
sudo systemctl stop docker.service docker.socket
sudo rm -f /run/docker.sock
sudo systemctl start docker.socket
sudo systemctl start docker.service
systemctl status docker.service --no-pager -l
```

如果仍失败，可以让 Docker service 不依赖 socket activation：

```bash
sudo mkdir -p /etc/systemd/system/docker.service.d
printf '%s\n' \
  '[Service]' \
  'ExecStart=' \
  'ExecStart=/usr/bin/dockerd --containerd=/run/containerd/containerd.sock' | \
  sudo tee /etc/systemd/system/docker.service.d/override.conf

sudo systemctl daemon-reload
sudo systemctl reset-failed docker.service docker.socket
sudo systemctl restart docker.service
systemctl status docker.service --no-pager -l
```

启动后验证：

```bash
docker info
docker compose version
```

### `Qdrant ECONNREFUSED 127.0.0.1:6333`

Qdrant 未启动：

```bash
docker compose ps
docker compose logs qdrant --tail=100
npm run infra:up
```

### `MySQL ECONNREFUSED 127.0.0.1:3306`

MySQL 未启动或初始化未完成：

```bash
docker compose ps
docker compose logs mysql --tail=100
```

### `Qdrant collection vector size mismatch`

说明历史 collection 用了旧 embedding 维度。开发环境可以清空基础设施数据后重建：

```bash
docker compose down -v
npm run infra:up
npm run db:push
```

注意：`down -v` 会删除本机 MySQL/Qdrant 数据卷。

### SiliconFlow embedding/rerank 报 401/403

检查：

```bash
grep -E "EMBEDDING_|RERANK_" .env
```

确认 key、baseURL、模型名：

```env
EMBEDDING_BASE_URL=https://api.siliconflow.cn/v1
RERANK_BASE_URL=https://api.siliconflow.cn/v1
```

## 10. 一键执行顺序

首次启动：

```bash
npm install
npm run infra:up
npm run db:push
npm run dev
```

另开终端验证：

```bash
npm run verify:fullchain
```

日常重启：

```bash
npm run infra:up
npm run dev
```

停止基础设施：

```bash
npm run infra:down
```
