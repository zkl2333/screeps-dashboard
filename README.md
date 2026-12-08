# Screeps Dashboard

单容器 + Node 24 原生 `node:sqlite` 的 Screeps 统一观测、通知与调试指挥台（一期）。对 Screeps 上游保持严格只读（HTTP 仅允许 `GET`，WebSocket 仅订阅只读 `console` / `cpu` 频道）。

## 一期核心能力

- **单库统一存储（SQLite WAL）**：同库保存 `room_snapshots`、`outbox_events`、`console_logs`、`shard_heartbeats`、`notification_deliveries`、`mute_rules` 与 `metrics_points`（7 天明细 + 过期归档清理），零外部时序库。
- **实时快通道 + 兜底对账**：
  - 主通道走 Screeps WebSocket `user:<id>/console` + `user:<id>/cpu`（0 次 Memory HTTP 配额）；
  - 解析游戏内 `[HM_OUTBOX_V1]{...}` 协议行与控制台异常堆栈，发现 `(shard, seq)` 断号或 WS 断线超 5 分钟时触发防抖补拉；
  - 正常态 `GET /api/user/memory?path=hivemind.outbox` 仅每 30 分钟巡检 1 次（每天约 144 次，仅占 1,440 次配额的 10%）。
- **分片心跳看门狗**：融合 WS 帧与 `/api/game/time` 推进判定分片失联与恢复，防重复刷屏。
- **可插拔通知路由与 Bark 秒级推送**：
  - `critical`（P0）：立即推送，Bark `level=timeSensitive`（可配 `critical`），分组 `Screeps-紧急`，穿透普通静音；
  - `warning`（P1）：立即推送 + 15 分钟同类 `(shard, room, dedupe_key)` 合并冷却，分组 `Screeps-警告`；
  - `info` / `audit`：默认仅入库在告警中心查看，不打扰手机。
- **统一指挥台 Web UI**：总览（分片心跳条 + 紧急告警横幅 + 实时 CPU 曲线 + 房间表）、告警与发件箱中心（筛选/标已读/临时静音/投递审计）、实时控制台与报错台（SSE 实时流）、系统状态与配额观测页。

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

复制 `.env.example` 为 `.env` 并填写可选 Bark 凭据（也可通过只读挂载 `/run/secrets/notifier.yml` 注入）：

```bash
cp .env.example .env
docker compose up -d --build
```

打开 <http://localhost:3100>。

凭据以只读 volume 挂载到 `/run/secrets/screeps.yml`；SQLite 数据保存在 `dashboard-data` volume。容器以非 root 用户运行，根文件系统只读，并启用 `no-new-privileges`。

## 本地开发

```bash
npm install
npm test
npm run build
npm start
```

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
| `WS_ENABLED` | `true` | 是否开启 Screeps WebSocket 实时订阅 |
| `WATCH_SHARDS` | 自动发现 | 逗号分隔的看门狗监控分片列表 |
| `OUTBOX_POLL_INTERVAL_MS` | `1800000` | Memory 发件箱兜底对账周期（默认 30 分钟） |
| `OUTBOX_DEGRADED_POLL_INTERVAL_MS` | `300000` | WS 断线降级轮询周期（默认 5 分钟） |
| `OUTBOX_MIN_BACKFILL_INTERVAL_MS` | `300000` | seq 断号按需补拉最小间隔（默认 5 分钟） |
| `WATCHDOG_STALL_MS` | `300000` | 分片心跳中断告警阈值（默认 5 分钟） |
| `BARK_BASE_URL` | `https://api.day.app` | Bark 服务地址 |
| `BARK_DEVICE_KEY` | 空 | Bark 设备 Key（可逗号分隔多个，或用 `BARK_KEYS_FILE` 注入） |
| `BARK_ENDPOINT` | 空 | 完整 Bark URL（含 Key，可替代 `BARK_BASE_URL` + `BARK_DEVICE_KEY`） |
| `BARK_CRITICAL_LEVEL` | `timeSensitive` | P0 Bark 级别（`timeSensitive` 或 `critical`） |
| `DASHBOARD_PUBLIC_URL` | 空 | Bark 通知点击跳转指挥台的基准地址 |
| `NOTIFY_DRY_RUN` | `false` | 设为 `true` 时仅入库演练、不外推 Bark |
| `LEADERBOARD_ENABLED` | `true` | 是否开启「竞速排行」定时采集 |
| `LEADERBOARD_INTERVAL_MS` | `600000` | 竞速排行采样周期（默认 10 分钟） |
| `LEADERBOARD_WATCH_PLAYERS` | 空 | 正式服额外关注的玩家用户名（逗号分隔，最多 10 人） |

## 本地双实例启动（正式服 + 赛季服）

同一套代码可通过独立进程与独立 SQLite 数据库同时观测正式服与赛季服；侧栏与顶栏会自动显示「正式服 / 赛季服」徽标，竞速排行也会自动切换对应榜单模式与速率单位：

```bash
# 终端 1：正式服（默认端口 3100）
PORT=3100 DATABASE_PATH=data/main.sqlite SCREEPS_SERVER=main npm start

# 终端 2：赛季服（独立端口 3101 与独立库）
PORT=3101 DATABASE_PATH=data/season.sqlite SCREEPS_SERVER=season SCREEPS_SHARD=shardSeason npm start
```

## 安全边界

- `ScreepsApiClient` 在代码层强制仅允许 `GET` 请求；WebSocket 仅订阅只读频道。
- 浏览器 API 永远不返回 Screeps Token、Bark Key 或完整推送 URL；审计表与状态接口仅保留 `***xxxx` 脱敏标识。
- `POST /api/alerts/:id/ack`、`POST/DELETE /api/mutes`、`POST /api/notifications/test` 仅操作本地 SQLite 或本地 Bark 测试推送，绝不向 Screeps 上游发起写请求。

## License

MIT
