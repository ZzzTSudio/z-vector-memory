# OpenClaw 使用说明：创建子 Agent 与配置联网搜索

## 一、创建子 Agent

### 1. 创建 Agent 工作区
```shell
openclaw agents add <id名字> --workspace /home/zzzt/.openclaw/workspace_<id名字>
```

### 2. 运行 Agent 交互
```shell
openclaw agent --agent <id名字> --message "你好，做个自我介绍"
```

---

## 二、配置联网搜索

### 1. 安装 Web Search 插件
```shell
NODE_OPTIONS="--dns-result-order=ipv4first" openclaw plugins install @ollama/openclaw-web-search
```

### 2. 登录 Ollama
```shell
ollama signin
```

### 3. 重启 Gateway 使配置生效
```shell
openclaw gateway restart
```

### 4. 检查插件状态
```shell
openclaw plugins inspect openclaw-web-search
```
