# Screeps Dashboard

通用、只读、自托管的 Screeps Web 看板。通过官方 Screeps HTTP API 获取账号、Shard、房间对象与官方统计，不依赖特定 Bot 或 Memory schema。

## MVP 功能

- 账号 GCL、Power、Credits、Shard 和游戏 Tick
- 自动发现所有 Shard 的自有房间
- RCL、升级进度、能量、Creep、工地、敌对单位、Spawn 状态
- Storage / Terminal 资源汇总
- 官方 8 分钟房间统计
- 任意公开房间查询
- SQLite 本地历史采样与储备能量趋势图
- 服务端持有 Token，浏览器永远不会收到凭据
- API 客户端在代码层强制只允许 GET

## Docker Compose

准备 SS3 凭据文件 `.screeps.yml`：

```yaml
servers:
  main:
    host: screeps.com
    protocol: https
    port: 443
    path: /
    token: "YOUR_AUTH_TOKEN"
configs:
  default:
    defaultShard: shard2
```

启动：

```bash
docker compose up -d --build
```

打开 <http://localhost:3100>。

凭据以只读 volume 挂载到 `/run/secrets/screeps.yml`；SQLite 数据保存在 `dashboard-data` volume。容器以非 root 用户运行，根文件系统只读，并启用 `no-new-privileges`。

## 本地开发

```bash
npm install
npm test
npm start
```

默认读取项目根目录 `.screeps.yml`，监听 <http://localhost:3100>。

## 环境变量

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `3100` | HTTP 端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `SCREEPS_CONFIG_PATH` | `./.screeps.yml` | SS3 凭据路径 |
| `SCREEPS_SERVER` | `main` | `servers` 配置名 |
| `SCREEPS_PROFILE` | `default` | `configs` 配置名 |
| `SCREEPS_SHARD` | profile 的 `defaultShard` | 默认查询 Shard |
| `DATABASE_PATH` | `data/dashboard.sqlite` | SQLite 文件路径 |

## 安全边界

- 后端只实现 GET 请求，拒绝 POST/PUT/PATCH/DELETE。
- 不提供 Console、Memory 写入、Intent、市场操作或代码上传接口。
- `.screeps.yml`、数据库和日志均被 Git/Docker build context 排除。
- 建议使用仅包含所需读取权限的 Screeps Auth Token，并定期轮换。
- 若将服务暴露到公网，请在反向代理层增加 HTTPS 和身份认证；MVP 本身默认面向可信局域网。

## 技术栈

- React 19 + Vite
- Tailwind CSS 4
- shadcn/ui 风格的本地组件：Radix UI、CVA、Lucide
- Recharts
- Node.js 24（原生 HTTP、Fetch、`node:sqlite`）
- SQLite
- Docker / Docker Compose

## 前端结构

```text
frontend/
├── components/
│   ├── ui/             # shadcn 基础组件
│   ├── rooms-table.jsx
│   ├── room-detail.jsx
│   ├── history-chart.jsx
│   └── ...
├── hooks/              # 数据读取 hooks
├── lib/                # API、格式化与样式工具
├── pages/              # 页面组合层
├── app.jsx
└── main.jsx
```

## License

MIT
