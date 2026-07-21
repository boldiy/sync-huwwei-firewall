# sync-huawei-firewall

自动获取本机公网 IP，并同步更新到华为云 VPC 安全组规则。支持单次同步与定时监控。

> 仓库地址：[boldiy/sync-huwwei-firewall](https://github.com/boldiy/sync-huwwei-firewall)

## 功能

- 查询华为云项目列表、安全组及规则
- 按规则 ID / 旧 IP 替换安全组白名单 IP
- 自动获取当前公网 IP 并同步到指定规则
- 定时监控（默认每 5 分钟）：IP 变化时自动更新华为云

## 环境要求

- Node.js 14+
- 华为云账号 AK / SK，以及目标区域的项目 ID

## 快速开始

```bash
git clone https://github.com/boldiy/sync-huwwei-firewall.git
cd sync-huwwei-firewall
npm install
cp .env.example .env
```

编辑 `.env`：

```env
HUAWEICLOUD_SDK_AK=你的AK
HUAWEICLOUD_SDK_SK=你的SK
HUAWEICLOUD_REGION=cn-east-2
HUAWEICLOUD_PROJECT_ID=你的项目ID
HUAWEICLOUD_SYNC_RULE_ID=要同步的安全组规则ID
HUAWEICLOUD_SYNC_INTERVAL_MINUTES=5
```

### 获取项目 ID

```bash
npm run list-projects
```

将对应区域的项目 ID 填入 `.env` 的 `HUAWEICLOUD_PROJECT_ID`。

### 查看可替换的 IP 规则

```bash
npm run list-ip-rules
# 或指定安全组名称
node update-remote-ip.js --list boldiy
```

把目标规则的 ID 填入 `HUAWEICLOUD_SYNC_RULE_ID`。

## 常用命令

| 命令 | 说明 |
|------|------|
| `npm start` | 列出当前区域安全组及规则 |
| `npm run list-projects` | 列出可访问的项目 / 区域 |
| `npm run list-ip-rules` | 列出可替换的 IP 白名单规则（含规则 ID） |
| `npm run sync-my-ip` | 单次：取当前公网 IP 并同步到规则 |
| `npm run watch-my-ip` | 守护：每 N 分钟检查，有变化才同步 |
| `npm run update-ip -- --list [安全组名]` | 同 list-ip-rules |
| `npm run update-ip -- --id <规则ID> <新IP>` | 按规则 ID 改 IP |
| `npm run update-ip -- --id <规则ID> --my-ip` | 按规则 ID 改为当前公网 IP |

## 定时同步

保持进程运行：

```bash
npm run watch-my-ip
```

行为说明：

1. 启动时立即检查一次
2. 之后按 `HUAWEICLOUD_SYNC_INTERVAL_MINUTES`（默认 5）轮询
3. 仅当公网 IP 变化时才调用华为云 API
4. 因华为云规则是「删旧建新」，同步成功后会自动把新规则 ID 写回 `.env`

可用 `pm2` 等工具托管：

```bash
pm2 start watch-my-ip.js --name sync-huawei-ip
```

## 项目结构

```
├── index.js              # 查询安全组列表
├── list-projects.js      # 查询项目列表
├── update-remote-ip.js   # 按规则 ID / IP 替换规则
├── sync-my-ip.js         # 单次同步公网 IP
├── watch-my-ip.js        # 定时监控同步
├── lib/
│   ├── client.js         # 华为云 VPC 客户端
│   ├── public-ip.js      # 获取公网 IP
│   └── env-file.js       # 更新 .env 中的规则 ID
├── .env.example          # 配置模板（可提交）
└── .env                  # 本地密钥（勿提交）
```

## 安全说明

- **不要**将 `.env` 提交到 Git（已在 `.gitignore` 中排除）
- AK / SK 属于敏感凭证，泄露后请立即在华为云控制台轮换
- 仓库中仅提供 `.env.example` 作为配置模板

## License

MIT
