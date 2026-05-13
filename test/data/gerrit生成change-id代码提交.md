# Gerrit 生成 Change-Id 与代码提交

## 一、安装 commit-msg 钩子（自动生成 Change-Id）

在项目目录下执行：

```bash
curl -o .git/hooks/commit-msg http://172.16.1.28:8081/tools/hooks/commit-msg
chmod u+x .git/hooks/commit-msg
```

> 每次 clone 项目后都需要重新安装一次钩子（钩子不会随仓库提交）。

## 二、提交代码

```bash
# 1. 添加暂存
git add .

# 2. 提交（钩子会自动生成 Change-Id 并写入 Commit message 末尾）
git commit

# 3. 推送至 Gerrit 审查
git push origin HEAD:refs/for/<分支名>
```

## 三、提交后报 missing Change-Id 的修复

若提交后提示 `ERROR: missing Change-Id in commit message footer`：

```bash
# 先安装钩子（见步骤一）
# 然后对最近一次提交追加 Change-Id
git commit --amend
```

保存退出后钩子会自动补上 Change-Id，重新 push 即可。

## 附：Change-Id 说明

- Change-Id 是 **Gerrit** 的概念，格式如 `Ic8aaa0728a43936cd4c6e1ed590e01ba8f0fbf5b`（以大写字母 I 开头）
- 用于将多次 Git 提交关联到同一次代码审查任务
- 放在 Commit message 的最后一行（Footer）
- `git commit --amend` 修改提交时 Change-Id 保持不变，Gerrit 识别为同一次审查的迭代更新
