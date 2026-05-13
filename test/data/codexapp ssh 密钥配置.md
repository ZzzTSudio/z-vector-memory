# Codex App 的 SSH 密钥配置

## Windows（PowerShell）生成密钥

```powershell
mkdir $HOME\.ssh -Force
ssh-keygen -t ed25519 -f $HOME\.ssh\id_ed25519 -C "codex-windows"
Get-Content $HOME\.ssh\id_ed25519.pub
```

## 编辑 SSH Config

编辑 `C:\Users\Administrator\.ssh\config`（没有就新建），添加：

```
Host srv-184-ubuntu24
 HostName 172.16.52.184
 User fanvil
 IdentityFile ~/.ssh/id_ed25519
 IdentitiesOnly yes
```

## 测试连接（只允许公钥）

```powershell
ssh -o PreferredAuthentications=publickey -o PasswordAuthentication=no srv-184-ubuntu24
```

## Ubuntu 184（fanvil 用户）— 添加公钥

```bash
mkdir -p ~/.ssh
chmod 700 ~/.ssh
echo '把你的id_ed25519.pub整行粘贴到这里' >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
chown -R fanvil:fanvil ~/.ssh
chmod 755 ~
```

## 可选校验

```bash
ssh-keygen -lf ~/.ssh/authorized_keys
```

查看是否包含本机公钥指纹。
