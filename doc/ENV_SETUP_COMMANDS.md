# 完整环境配置指令

## 1. 进入项目

```bash
cd /home/zzzt/Public/project/zvtmen
```

## 2. 检查基础环境

```bash
node -v                 # 建议 20+
npm -v                  # 检查 npm
docker --version        # 检查 Docker
docker compose version  # 检查 Compose v2
```

## 3. 安装 Docker 依赖

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl gnupg
```

## 4. 清理冲突组件

```bash
sudo apt-get remove -y docker.io docker-doc docker-compose docker-compose-v2 podman-docker containerd runc || true
```

## 5. 配置 Docker apt 源

```bash
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://mirrors.tuna.tsinghua.edu.cn/docker-ce/linux/ubuntu/gpg | sudo tee /etc/apt/keyrings/docker.asc >/dev/null
sudo chmod a+r /etc/apt/keyrings/docker.asc
```

```bash
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://mirrors.tuna.tsinghua.edu.cn/docker-ce/linux/ubuntu $(. /etc/os-release && echo "${UBUNTU_CODENAME:-$VERSION_CODENAME}") stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
```

## 6. 安装 Docker Engine

```bash
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

## 7. 修复并启动 Docker

```bash
chmod +x scripts/fix-docker-daemon.sh
./scripts/fix-docker-daemon.sh
```

## 8. 刷新 Docker 用户组

```bash
newgrp docker
```

## 9. 验证 Docker

```bash
docker run hello-world
```

## 10. Docker Hub 超时时使用镜像源

```bash
docker pull dockerproxy.net/library/hello-world:latest
docker tag dockerproxy.net/library/hello-world:latest hello-world:latest
docker run hello-world
```

```bash
docker pull docker.1ms.run/library/mysql:8.0
docker tag docker.1ms.run/library/mysql:8.0 mysql:8.0
```

```bash
docker pull docker.m.daocloud.io/qdrant/qdrant:v1.14.1
docker tag docker.m.daocloud.io/qdrant/qdrant:v1.14.1 qdrant/qdrant:v1.14.1
```

## 11. 安装项目依赖

```bash
npm install
```

## 12. 配置环境变量

```bash
cp -n .env.example .env
```

```bash
sed -i 's#^DATABASE_URL=.*#DATABASE_URL=mysql://root:rootpass@127.0.0.1:3306/nexus_memory#' .env
sed -i 's#^QDRANT_URL=.*#QDRANT_URL=http://127.0.0.1:6333#' .env
sed -i 's#^EMBEDDING_API_KEY=.*#EMBEDDING_API_KEY=sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi#' .env
sed -i 's#^EMBEDDING_BASE_URL=.*#EMBEDDING_BASE_URL=https://api.siliconflow.cn/v1#' .env
sed -i 's#^RERANK_API_KEY=.*#RERANK_API_KEY=sk-miqabcxoumqltegfgqpyflqhfnpdtvydwbwvwxjevojieqfi#' .env
sed -i 's#^RERANK_BASE_URL=.*#RERANK_BASE_URL=https://api.siliconflow.cn/v1#' .env
```

## 13. 启动 MySQL 和 Qdrant

```bash
docker compose up -d
```

## 14. 检查容器状态

```bash
docker compose ps
```

## 15. 初始化数据库表

```bash
npm run db:push
```

## 16. 静态检查与构建

```bash
npm run check
npm test
npm run build
```
