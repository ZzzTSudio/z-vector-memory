# Codex App 远程连接配置

> 来源：OpenAI 官方文档 — https://developers.openai.com/codex/remote-connections

## 功能说明

SSH 远程连接目前处于 **alpha** 阶段。远程连接让 Codex 能够与位于另一台 SSH 可访问机器上的项目协同工作。适用于代码库、凭据、服务或构建环境在远程主机上的场景。

## 启用 Alpha 功能

在 `~/.codex/config.toml` 的 `[features]` 表中设置：

```toml
[features]
remote_connections = true
```

重启 Codex App 后生效。

> **替代方案**：如果 Connections 菜单仍未出现，可以使用 Beta 版 AppCast：`https://persistent.oaistatic.com/codex-app-beta/appcast.xml`，在 Beta 版中添加 SSH 连接后，切回稳定版仍可继续使用。

## 设置步骤（Codex App）

### 1. 配置 SSH Config

在 `~/.ssh/config` 中添加主机别名（Codex 通过读取 SSH config 自动发现主机）：

```
Host devbox
    HostName devbox.example.com
    User you
    IdentityFile ~/.ssh/id_ed25519
```

**注意**：Codex 只读取具体的主机别名，忽略仅含通配符（pattern-only）的配置。

### 2. 测试 SSH 连接

在运行 Codex App 的机器上确认 SSH 能正常连接：

```bash
ssh devbox
```

### 3. 在远程主机上安装并认证 Codex

确保远程主机上 `codex` 命令已在登录 shell 的 PATH 中。Codex 通过 SSH 在远程端启动 app server，使用的是远程用户的 login shell。

### 4. 在 App 中添加连接

- 打开 Codex App → **Settings > Connections**
- 添加或启用 SSH 主机
- 选择远程项目文件夹

之后远程项目线程会在远程主机上执行命令、读取文件和写入更改。

## 认证与网络安全

### SSH 端口转发

使用 SSH 端口转发配合本地主机的 WebSocket 监听器。不要将未经认证的 app-server 监听器暴露在共享或公共网络上。

### 远程网络访问

如果需要访问当前网络外的远程机器，**优先使用 VPN 或 Mesh 网络工具（如 Tailscale）**，而不是直接将 app server 暴露到互联网。

## 常见问题与注意事项

### 远程 Codex CLI 版本
保持远程主机上的 Codex CLI 版本更新。v0.121.0 及以上版本对恢复连接更稳定。

### Shell 初始化文件
Codex 通过远程用户的 login interactive shell 启动。如果 `~/.bashrc` 中有 `exec zsh -l` 之类的操作，可能导致 WebSocket 连接失败（ECONNRESET / 1006）。

建议用以下方式安全切换 shell：

```bash
if [ -x "$(command -v zsh)" ] && [ -z "${BASH_EXECUTION_STRING:-}" ]; then
    exec zsh -l
fi
```

### 安全原则
- 使用受信任的密钥
- 最小权限账户
- 不要暴露未经认证的公共监听器

## 参考链接

- [Codex App Settings](https://developers.openai.com/codex/app/settings)
- [Command line options](https://developers.openai.com/codex/cli/reference)
- [Authentication](https://developers.openai.com/codex/auth)
