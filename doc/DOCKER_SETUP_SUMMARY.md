# Docker 配置实施总结

## 当前结论

Docker Engine 与 Docker Compose v2 已配置成功：

```text
Docker version 29.4.3
Docker Compose version v5.1.3
```

`docker.service` 已启动：

```text
docker.service - Docker Application Container Engine
Active: active (running)
```

`docker run hello-world` 已执行成功：

```text
Hello from Docker!
This message shows that your installation appears to be working correctly.
```

本项目基础设施也已启动成功：

```text
nexus-mysql    mysql:8.0               Up (healthy)
nexus-qdrant   qdrant/qdrant:v1.14.1   Up (healthy)
```

Qdrant 健康检查通过：

```text
healthz check passed
```

MySQL schema 初始化已成功：

```text
npm run db:push
[✓] Changes applied
```

## 问题定位

最初失败分两层：

1. Docker daemon 启动失败：

```text
failed to load listeners: no sockets found via socket activation
```

2. `/run/docker.sock` 仍然指向 Podman：

```text
/run/docker.sock -> /run/podman/podman.sock
```

这说明之前 Podman 的 Docker 兼容 socket 残留，导致 Docker 官方 daemon 的 socket activation 无法正常接管 `/run/docker.sock`。

daemon 修复后，`docker run hello-world` 又遇到 Docker Hub 网络超时：

```text
registry-1.docker.io ... i/o timeout
```

最终采用“修复 Docker socket + 使用可访问镜像源预拉取并 tag”的方案。

## 实施步骤

### 1. 修复 Docker daemon

项目新增了脚本：

```bash
./scripts/fix-docker-daemon.sh
```

脚本执行内容：

```bash
sudo systemctl daemon-reload
sudo systemctl reset-failed docker.service docker.socket
sudo systemctl stop docker.service docker.socket
sudo rm -f /run/docker.sock
sudo systemctl start docker.socket
sudo systemctl start docker.service
sudo usermod -aG docker "$USER"
docker info
docker run hello-world
```

其中 daemon 修复成功，`docker.service` 与 `docker.socket` 均进入 running 状态。

### 2. 处理当前 shell 的 docker 组权限

当前登录 shell 还没刷新 group membership，因此普通 `docker info` 可能会报：

```text
permission denied while trying to connect to the docker API
```

可执行：

```bash
newgrp docker
```

也可以重新登录一次系统。自动化执行时使用：

```bash
sg docker -c 'docker info'
```

### 3. 解决 Docker Hub 超时

实测当前网络访问 Docker Hub 会超时：

```bash
curl -I https://registry-1.docker.io/v2/
```

可访问的镜像源：

```text
dockerproxy.net
docker.1ms.run
docker.m.daocloud.io
```

`hello-world` 实际成功命令：

```bash
sg docker -c 'docker pull dockerproxy.net/library/hello-world:latest'
sg docker -c 'docker tag dockerproxy.net/library/hello-world:latest hello-world:latest'
sg docker -c 'docker run hello-world'
```

输出：

```text
Hello from Docker!
This message shows that your installation appears to be working correctly.
```

### 4. 预拉取项目依赖镜像

为了让 `docker compose up -d` 不依赖 Docker Hub，已预拉取并标记项目需要的镜像：

```bash
sg docker -c 'docker pull docker.1ms.run/library/mysql:8.0'
sg docker -c 'docker tag docker.1ms.run/library/mysql:8.0 mysql:8.0'

sg docker -c 'docker pull docker.m.daocloud.io/qdrant/qdrant:v1.14.1'
sg docker -c 'docker tag docker.m.daocloud.io/qdrant/qdrant:v1.14.1 qdrant/qdrant:v1.14.1'
```

当前本地镜像：

```text
hello-world:latest
mysql:8.0
qdrant/qdrant:v1.14.1
```

### 5. 启动项目基础设施

执行：

```bash
sg docker -c 'npm run infra:up'
```

验证：

```bash
sg docker -c 'docker compose ps'
curl http://127.0.0.1:6333/healthz
```

结果：

```text
nexus-mysql    Up (healthy)
nexus-qdrant   Up (healthy)
healthz check passed
```

Qdrant 镜像内没有 `wget`，原 healthcheck 会误报 unhealthy。已将 `docker-compose.yml` 的 Qdrant healthcheck 改为检查容器内 `6333` 监听端口：

```yaml
healthcheck:
  test: ["CMD-SHELL", "cat /proc/net/tcp /proc/net/tcp6 | grep -i ':18BD' >/dev/null"]
```

## 后续使用方式

如果当前终端还没刷新 docker 组权限，先执行：

```bash
newgrp docker
```

之后可以直接运行：

```bash
docker run hello-world
npm run infra:up
docker compose ps
```

如果不想刷新 shell，可以继续用：

```bash
sg docker -c 'docker run hello-world'
sg docker -c 'npm run infra:up'
```

## 下一步启动 NexusMemory

基础设施已启动后，继续：

```bash
npm run db:push
npm run dev
```

另开终端执行全链路验证：

```bash
npm run verify:fullchain
```

如果还没刷新 docker 组权限，Docker 相关命令使用 `sg docker -c '...'` 包裹即可。
