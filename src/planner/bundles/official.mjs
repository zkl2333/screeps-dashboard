// Auto-generated standalone planner bundle (official). Do not edit manually.

// ../../screeps-bot/src/utils/system/error-format-policy.ts
var HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};
function escapeHtml(input) {
  return input.replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

// ../../screeps-bot/src/settings.default.ts
var settings = {
  // Relations:
  // If true, any player that is not declared to be your ally will be treated
  // as an enemy, rather than neutral, and actively harrassed.
  treatNonAlliesAsEnemies: false,
  // Visualization:
  // false 表示默认仅异常时展示；控制台设为 true 可切换为全量调试展示。
  visualizeNavMesh: false,
  visualizeRemoteMines: true,
  // false 表示默认仅卡顿/绕障异常时展示轨迹；控制台设为 true 可切换为全量展示。
  visualizeCreepMovement: false,
  visualizeSpawnQueue: true,
  visualizeLabs: true,
  visualizeFactory: true,
  enableCreepSongs: true,
  disableRoomVisuals: false,
  disableMapVisuals: false,
  // Remote mining:
  // The maximum distance for rooms to be mined.
  maxRemoteMineRoomDistance: 3,
  // The maximum path length from a source to a storage. Any more and the source
  // will not be mined.
  maxRemoteMinePathLength: 150,
  // Filter rooms where remote mining is allowed to take place. This needs to be
  // a function that is passed a room name and returns true for allowed rooms.
  remoteMineRoomFilter: null,
  // 防御强的玩家不参与争矿；名单匹配用户名时忽略大小写。
  remoteMineAvoidUsers: ["Robalian"],
  // 是否允许他人有效预约房进入普通外矿候选；明确交接房不受此项限制。
  remoteMineAllowOtherReservations: true,
  // 指定争矿的房间：他人预约时跳过主房库存门槛（主房靠跨镜面输血等外部能量时用），
  // 其余候选条件照旧。按镜面写进 Memory.hivemind.settings，档案里留空。
  remoteMineContestRooms: [],
  // 手动关闭的外矿房名：名单内房间不进候选，在役矿掉列走 draining 软着陆。
  // Memory 按镜面隔离，按镜面写进 Memory.hivemind.settings 即可，无需发布。
  remoteMineDisabledRooms: [],
  // 盟友明确交接给我们的外矿房间。仅豁免「不开采盟友外矿」的排除：
  // 盟友预约未到期时仍可候选，评分与普通外矿一致，不强制开采。
  remoteMineHandoffRooms: [],
  // 多房期外矿分配列表的重算周期。千 tick 量级是换矿迟滞的一部分：
  // 平手候选没机会频繁换椅子，掉列-重开的整轮循环也随之拉长。
  // 单房自举期不走此设置（main.ts 固定短周期）。
  remoteMiningProcessInterval: 1e3,
  // SK 房元素矿开采：默认开启；允许在已采能量的 SK 房加挂矿点，
  // 并按开关允许在干净无主的纯矿 SK 房派驻清剿与采矿闭环。
  enableSkMineralMining: true,
  skMineralAllowMineralOnlyRooms: true,
  skMineralMaxConcurrentRooms: 3,
  skMineralMaxRoomDistance: 2,
  skMineralStockTargets: {
    [RESOURCE_HYDROGEN]: 12e4,
    [RESOURCE_OXYGEN]: 1e5,
    [RESOURCE_CATALYST]: 1e5,
    [RESOURCE_LEMERGIUM]: 8e4,
    [RESOURCE_KEANIUM]: 8e4,
    [RESOURCE_ZYNTHIUM]: 8e4,
    [RESOURCE_UTRIUM]: 6e4
  },
  skMineralStockCeilingMultiplier: 1.5,
  skMineralMinMarketValue: 5,
  // Power mining:
  // Enable power mining in general.
  enablePowerMining: true,
  minRclForPowerMining: 8,
  maxRangeForPowerMining: 5,
  powerMiningCheckInterval: 100,
  // Filter rooms where power mining is allowed to take place. This needs to be
  // a function that is passed a room name and returns true for allowed rooms.
  powerMineRoomFilter: null,
  powerBankMinAmount: POWER_BANK_CAPACITY_MAX / 4,
  powerMineCreepPriority: 3,
  minEnergyForPowerHarvesting: 75e3,
  // Commodities:
  enableDepositMining: true,
  // 工厂压缩(电池/矿棒)排队的产品保底量,库存低于该值才排压缩单。
  // 历史上与 enableDepositMining 共用一个开关,采集关了压缩阈值跟着归零;
  // 现拆开独立控制,采集开关只管 deposit 采集本身。
  factoryCompressionMinProduct: 500,
  maxRangeForDepositMining: 5,
  maxDepositCooldown: 100,
  depositMineRoomFilter: null,
  minEnergyForDepositMining: 2e4,
  minRclForDepositMining: 8,
  // 本 shard 全帝国同时存在的 deposit miner 上限（含活体、孵化中与本 tick 已入队 option）。
  maxDepositMinersGlobal: 4,
  // Power creeps:
  powerCreepUpgradeCheckInterval: 100,
  powerPriorities: [
    PWR_OPERATE_FACTORY,
    PWR_GENERATE_OPS,
    PWR_REGEN_SOURCE,
    PWR_REGEN_MINERAL,
    PWR_OPERATE_STORAGE,
    PWR_OPERATE_SPAWN,
    PWR_OPERATE_TOWER,
    PWR_OPERATE_EXTENSION,
    PWR_OPERATE_LAB,
    PWR_OPERATE_OBSERVER,
    PWR_OPERATE_TERMINAL
  ],
  automaticallyUpgradePowerCreeps: true,
  operatorEachRoom: false,
  prioritizeFactoryLevels: false,
  factoryLevelTargets: [],
  minLevel0FactoryRooms: 2,
  factoryRoomTargets: {},
  factoryTargetShard: "",
  operatorNames: ["Jekyll", "Hyde", "Banner", "Robotnik", "Strange", "Venkman", "Dolittle", "Zhivago", "Crane", "McCoy", "VanHelsing", "Frankenstein", "Scully", "Connors", "Lecter"],
  // Scouting:
  // Interval for running room prioritizing process.
  scoutProcessInterval: 25,
  // Maximum amount of CPU to spend on prioritizing rooms when the process runs.
  maxRoomPrioritizationCpuPerTick: 50,
  maxScoutsPerRoom: 1,
  scoutSpawnPriority: 1,
  roomScoutInterval: 5e3,
  highwayScoutInterval: 1e3,
  // 反应堆房的侦察间隔：归属和连续运行时间变化快，需要更频繁复查。
  reactorScoutInterval: 1e3,
  roomIntelCacheDuration: 500,
  // Remote raider (街溜子):
  // Enable remote raider spawning.
  enableRemoteRaiders: false,
  // Maximum remote raiders per room.
  maxRemoteRaidersPerRoom: 4,
  // Users remote raiders never attack (treated as friendly for harassment only).
  remoteRaiderIgnoreUsers: [],
  // Purge (清剿):
  // 对「有主但零塔且安全」的敌房自动拆除 + 封锁控制器，等 RCL 掉级失主。
  // 正式服/赛季服默认都开；换季等场景可按服在控制台关闭。
  enablePurge: true,
  // Stronghold farming (要塞狙击):
  // 对 5 格内已部署的 1 级小要塞派带 boost 的狙击手磨核心。
  // 依赖四系 boost 库存，缺库存不出兵；季服战利品无市场默认关。
  enableStrongholdFarming: false,
  // Auto loot (主动发现无主高价值战利品自动搬空):
  // 侦测到无主房（含核心已毁的残余要塞）高价值废墟/容器后，自动开搬空单并按需联动清障。
  enableAutoLoot: true,
  // Manual assault (手动进攻):
  // 手动进攻按攻城路径选突破点、站位与推进路线；关掉回到旧的贴墙突破逻辑。
  assaultSiegePlanning: true,
  // 进攻小队按全帝国库存定强化，缺料由房间间调货送到出兵房；关掉回到只看出兵房。
  assaultEmpireBoosts: true,
  // 进攻小队强化最高档（1–3）；3 档默认留给防守与重要目标。
  assaultBoostMaxTier: 2,
  // 自动进攻（仅限 relations.enemies 明确列为敌对玩家的有主房，默认关）。
  enableAutoAssault: false,
  // 跨镜面自动进攻支援：本镜面空闲时，自动经安全传送门增援其他镜面正在自动进攻的目标。
  enableIntershardAutoAssault: true,
  autoAssaultMaxConcurrentSquads: 4,
  autoAssaultMaxSquadsPerSource: 2,
  autoAssaultMaxRange: 15,
  autoAssaultMinScore: 10,
  autoAssaultMaxBreachHits: 3e7,
  autoAssaultMinSourceEnergy: 6e4,
  autoAssaultMinBucket: 3e3,
  // 自动进攻所需的最低账户 credits 保底线（防止持续进攻把 cr 烧穿、影响战时防御采购）。
  autoAssaultMinCredits: 2e9,
  // Defense:
  // 防御孵化（外矿/门口）的能量门槛按 RCL 累加：门槛 = max(下限, RCL × 该系数)。
  // 外矿下限 5000、门口下限 10000 沿用既有闸门语义；破产房不再攒一点能量就押进防守者。
  defenseEnergyPerRcl: 2500,
  // Expansion:
  // Enable automatic expansion when GCL and CPU allow.
  enableAutoExpansion: true,
  // 自动收复失地编排层：自动识别需重建己方房并按安全模式窗口、单主房集中火力与分阶段策略调配援建。
  enableAutoReclaimOrchestrator: true,
  // 跨位面开拓（经传送门向其他 shard 派侦察/开拓/支援）。本地 shard 情报
  // 与 CPU 分配独立控制；单 shard 或限制性 shard 可按需关闭。
  enableIntershardExpansion: true,
  intershardCpuBudget: { baseWeight: 1, emptyShardCpu: 4, caps: {} },
  // 模式值和数值覆写都是加到镜面房数与基础权重上的相对权重加成。
  intershardCpuModes: { eco: 0, war: 1, highWar: 2 },
  intershardCpuReserves: {},
  intershardCpuHeartbeatTtl: 10 * 6e4,
  intershardCpuDeadband: 2,
  intershardExpansionMinWakeCpu: 3,
  intershardExpansionGrace: 48 * 60 * 6e4,
  intershardExpansionEnabledTargets: {},
  // 跨镜面物流：按各镜面公布的资源供需自动开发货单（手动 shipment.send
  // 不受此开关限制）。供需公布始终写入本镜面 InterShardMemory，供其他
  // 镜面决策。
  enableIntershardLogistics: false,
  // 跨镜面运输与套利贸易的路线安全自动开关：核对出发段、双端传送门与对端落地段，
  // 全路受阻时自动暂停开单、孵车与套利买入，恢复后自动重开；显式关闭功能开关时仍以显式配置为准。
  enableIntershardRouteSafetyGate: true,
  // 远端供需公布的最大可用挂钟龄（ms）；公布周期约 100 tick，留足裕量。
  intershardLogisticsMaxDataAge: 9e5,
  // 自动单的单次批量上限（单位数）。
  intershardLogisticsBatchLimit: 5e4,
  // 自动单结单后对（目标镜面, 资源）的冷却时长（ms），防公布延迟内重复补发。
  intershardLogisticsCooldown: 12e5,
  // 货值（能量当量）≥ 该系数 × 净成本（含回收返还折算）才开自动单。
  intershardLogisticsMinValueRatio: 1.5,
  // 自动决策的运行间隔（tick）。
  intershardLogisticsDecisionInterval: 500,
  // 限制性镜面（如 shardX）访问权限：在该镜面已有房、或有 GCL 空位准备
  // 开拓时，剩余权限低于续期提前量（ms）就激活库存 accessKey；没有库存
  // 时按单价上限从市场买 1 个（≤ 0 表示不自动买，只激活手动买入的库存）。
  accessKeyMaxPrice: 0,
  accessKeyRenewBefore: 7 * 24 * 60 * 60 * 1e3,
  // 账户 CPU 解锁：按枚解锁（1 枚 cpuUnlock = 24 小时全量 CPU）剩余时间
  // 低于该值（ms）时自动激活库存；完全未解锁时立即激活；永久解锁时不消耗。
  cpuUnlockRenewBefore: 2 * 60 * 60 * 1e3,
  // 零房 shard 跨 shard 开拓的指定目标：{镜面名: {room, portalRoom?}}。为空时
  // 各零房 shard 自动按最佳房开拓；非空即白名单，只有列出的 shard 开拓且
  // 用指定房和指定传送门房（来源镜面传送门落地的房）。
  intershardExpansionTargets: {},
  // 跨 shard 新房遇袭时，支援小队加派的战斗兵数量。
  intershardSupportBrawlers: 2,
  // Number of ticks we may cache expansion scores.
  expansionScoreCacheDuration: 2e4,
  minOwnedRooms: 1,
  maxOwnedRooms: null,
  // Maximum amount of CPU that may be spent each tick on finding a suitable
  // expansion target.
  maxExpansionCpuPerTick: 30,
  // Expansion scoring:
  expansionScoreBonusHighwayExit: 0,
  expansionMinRoomDistance: 0,
  expansionMaxRoomDistance: 3,
  // 第 11 赛季纯采矿房数量上限；默认关闭，避免误占房。
  season11MaxStripmines: 0,
  // 第 11 赛季要占领的反应堆房名（区域中心房，如 'W5N15'）。
  // 留空（默认）不自动占领任何反应堆，己方反应堆失守也不自动抢回；
  // 填入房名后只有该区块的负责房会派占领者，盟友拥有的也照样占领（用于盟友让渡）。
  // 只管占领，不管补给与挖矿。
  reactorClaimTargetRoom: "",
  // 钍集运房：填入房名后其他自有房的钍持续经 terminal 调拨清往该房，
  // 集运房本身永不外发钍（用于把库存集中交给盟友搬运）。留空走默认的
  // 房间间库存差均衡。
  thoriumCollectionRoom: "",
  // Room planning:
  minCutRampartDistance: 4,
  visualizeRoomPlan: false,
  // Room management:
  // 墙体策略两服共用（部署档案不覆盖）：日常强化、恢复建设、恢复完成和日常维修能源线互不换算。
  // 城墙目标天花板 = 戒备档目标；高危 ×1.5、危急 ×2 都乘在它上面。RCL1–2 不建城墙。
  wallTargetHitsByRcl: {
    0: 1,
    1: 5e3,
    2: 1e4,
    3: 2e4,
    4: 1e5,
    5: 5e5,
    6: 2e6,
    7: 3e6,
    8: 2e7
  },
  // 和平下限：无任何威胁信号时的城墙目标，未列出的 RCL 取天花板。RCL8 以前恒取下限，能量留给
  // 冲级；RCL8 在下限与天花板之间按可用能量线性插值。RCL3–4 取原赛季服目标，RCL5–7 取 RCL4
  // 天花板，RCL8 取 RCL7 天花板（升到 RCL8 不再一次性追加整档投入）。
  wallPeaceBaseHitsByRcl: {
    3: 1e4,
    4: 2e4,
    5: 1e5,
    6: 1e5,
    7: 1e5,
    8: 3e6
  },
  // 能量调制区间（Room.getEffectiveAvailableEnergy 口径）：起点对齐资源水位线普通房的过剩档，
  // 满点 = STORAGE_CAPACITY（仓库装满时墙推到天花板）。
  wallEnergyScaleStart: 2e5,
  wallEnergyScaleFull: 1e6,
  // 敌情 ≥ NORMAL 之后保持戒备档（目标回到天花板）的 tick 数，与 SAFE_MODE_DURATION 同量级。
  wallThreatMemoryTicks: 2e4,
  recoveryInfrastructureRampartHits: 1e4,
  recoveryCompleteRampartHits: 4e4,
  minEnergyForNormalWallRepair: 5e3,
  // 遇袭撤离钍档触发线：本房敌情达到该档位（ENEMY_STRENGTH_* 口径，
  // 2=NORMAL）时只把钍经 terminal 转移到最近的安全己方房（仅赛季服有钍）。
  thoriumEvacuationMinEnemyStrength: 2,
  // Toggles whether certain specialized structures should be built.
  constructLabs: true,
  constructNukers: true,
  constructPowerSpawns: true,
  constructObservers: true,
  constructFactories: true,
  constructRoadsUnderRamparts: true,
  constructDecorativeWalls: true,
  // 蓝图迁移：已建建筑向 RCL 建造蓝图收敛。控制两件事——快填区扩展的
  // 优先位腾挪（配额被顺位靠后的扩展占满、快填工位旁的优先位空着时，
  // 拆一个让出配额）与格子冲突清理（蓝图要建的格子上压着别类错位建筑时
  // 拆掉让位，走撤离闸先搬空再拆）。默认开启；需要紧急停用时控制台执行
  // hivemind.settings.set('blueprintMigration', false)，关闭时只在控制台
  // blueprint() 的迁移预告里报告；link 的腾挪不受此开关控制。
  blueprintMigration: true,
  // Manages energy spending in high level rooms.
  minEnergyToUpgradeAtRCL8: 5e4,
  minEnergyForNuker: 5e4,
  // When enabled, will funnel at least one room to RCL 8 before upgrading
  // further rooms to RCL 7.
  prioritizeFunnelingToRCL8: false,
  // RCL7 冲级时主动给升级者送能：房名 → 停止派送的 Game.time。默认不启用。
  rcl8RushUpgraderFeedUntil: {},
  // The ratio of leftover energy to put into power processing vs. GPL.
  // Must be between 0 and 1.
  powerProcessingEnergyRatio: 0.5,
  // Notify about resources produces in factories via outbox audit.
  notifyFactoryProduction: false,
  // Outbox v1 结构化通知发件箱：快通道 console JSON + Memory 环形兜底箱，
  // 默认仅 P0 critical 事件触发 Game.notify 官方邮箱保底。
  enableOutbox: true,
  notifyEmailCriticalOnly: true,
  // List of user names that may move through our ramparts.
  rampartWhitelistedUsers: [],
  // 盟友关系之外的城墙放行例外：仍在关系上友好，但不触发城墙公开。
  rampartAccessExcludedUsers: [],
  // 停战玩家（须同时在 relations.neutrals）：在中立待遇之上加一层约束——出现、路过、带武器都不开火，
  // 只对在当前房间对我方动过手的单位现场还手（含房外）；不自动搜刮其占有 / 预订房。不影响其他中立玩家。
  ceasefireUsers: [],
  // 非盟友白名单玩家（rampartWhitelistedUsers）单用户在房内允许的访客上限；0 表示不允许从墙外进入。
  // 盟友（relations.allies）不受此上限限制（除非列入 rampartAccessExcludedUsers）。
  maxVisitorsPerUser: 0,
  dismantleUnwantedRamparts: true,
  // 错位 storage/terminal 清仓超过该 tick 数仍未清空时强制拆除止损，
  // 资源进废墟由拾取链回收。
  misplacedClearingTimeout: 1e4,
  // Saves statistics about the time it takes to reach certain milestones.
  // Available in `Memory.roomStats`.
  recordRoomStats: true,
  // Trade:
  enableTradeManagement: true,
  enableCreatingTradeOrders: true,
  allowAllyTerminalTransfers: true,
  // 纯 NPC 商品刷分模式（Season 12 等）：跳过玩家市场买卖，按连通 NPC 买单直出商品拿分。
  npcCommodityScoringMode: false,
  allowBuyingEnergy: false,
  // 保命买能（受袭、待修核弹、极危能量跌破 15k）独立开关；关闭常规买能的高价镜面仍可只开此项救命。
  allowEmergencyEnergyBuy: false,
  allowBuyingPixels: false,
  // 自动把账户里的 pixel 直接卖给市场买单换成 credits。
  allowSellingPixels: false,
  allowSellingPower: true,
  allowSellingOps: true,
  // 总能量低于该值的自有房会从市场买入能源（直接成交或挂买单），加快升级发展。
  energyPurchaseThreshold: 1e5,
  // 能量常规买入单价硬顶与信用背书价格闸门（credits/energy，battery 按 1:5 换算）；0 表示不设上限。
  maxEnergyBuyPrice: 0,
  // 保命紧急买能独立单价硬顶（credits/energy，battery 按 1:5 换算）；0 表示不设上限。
  emergencyMaxEnergyBuyPrice: 0,
  // 能量挂买单的出价下限（credits/energy，battery 按 1:5 换算）；0 表示不设。
  // 本地卖盘枯竭的镜面按行情跟价没人接单，抬到下限吸引远处卖家（运费由卖家付）。
  // 按镜面在 Memory 覆盖，不写进部署档案。
  minEnergyBuyOfferPrice: 0,
  // 作战强化成品的储备线（资源 → 全终端网络存量）：低于此线直接从市场强买补到线，
  // 走防御强买口径（单次 ≤1 万、均价×倍数封顶、受 credits 保底线约束）。空表示不买。
  combatBoostPurchaseReserve: {},
  // 不发门口防御单的自有房（出门即被强邻包围，只守城墙线）。按镜面在 Memory 覆盖。
  doorstepDefenseDisabledRooms: [],
  // 常驻强化 builder 的自有房：不论敌情与安全模式，builder 一律按全档 repair 强化（烧库存叠墙）。按镜面在 Memory 覆盖。
  builderBoostRooms: [],
  // 战略储备线（资源 → 全终端网络存量）：普通卖出、挂卖单、盟友供货、跨镜面外运与套利卖出
  // 都不能把网络总量压到线下；本地生产与战斗消耗不受限。与 combatBoostPurchaseReserve 取较大值。
  inventoryStrategicReserve: {},
  // 驻有 power creep 的房 ops 储备线：低于此线从市场买入（先吃卖单再挂买单）。0 表示不买。
  opsPurchaseReserve: 0,
  // 市场买入活动（吃单、挂单、追价）不可击穿的 credits 保底线：
  // 建单与成交前都保证 credits − 未完结买单负债 ≥ 该值，破线熔断撤单。
  marketCreditReserve: 1e4,
  // 常规能量采购与信用背书低能量底线必须保留的战略 credits 保护线；0 表示沿用 marketCreditReserve。
  routineEnergyCreditReserve: 0,
  // 跨镜面市场套利：有终端的镜面公布本地最高买单，其他镜面低价吃卖单、
  // 经传送门运过去成交买单。公布要求本镜面 CPU 桶充足，买方按间隔低频选单。
  enableMarketArbitrage: false,
  // 买方选单间隔（tick）。
  marketArbitrageInterval: 1e3,
  // 卖方报价公布间隔（tick）。
  marketArbitragePublishInterval: 500,
  // 远端报价的最大可用挂钟龄（ms）。
  marketArbitrageQuoteMaxAge: 72e5,
  // 单批最大买入量（单位数）。
  marketArbitrageMaxAmount: 2500,
  // 单批总利润（credits）与单位利润率下限。
  marketArbitrageMinProfit: 3e5,
  marketArbitrageMinMargin: 0.2,
  // 到岸货卖出时的最低加价率（相对含运费成本）。
  marketArbitrageSellMarkup: 0.05,
  // 每次选单最多比价的资源数（按远端买单货值排序），控制买方 CPU 峰值。
  marketArbitrageCandidateLimit: 15,
  // 套利发货来源房白名单；空表示所有终端房按离传送门直线距离挑。
  // 被地面封锁的镜面只让有护路的枢纽房发货，按镜面在 Memory 覆盖。
  marketArbitrageSourceRooms: [],
  // 寻路避开的房间：看不见敌情也按危险房软禁止（如第三方守卫自家预订外矿的房）。
  // 按镜面在 Memory 覆盖。
  travelAvoidRooms: [],
  // Script hooks:
  onGlobalReset: null,
  onTick: null
};
var settings_default_default = settings;

// ../../screeps-bot/src/config/profiles/official.ts
var OFFICIAL_SHARD_SETTINGS = {
  shard2: {
    enableAutoLoot: true,
    assaultBoostMaxTier: 3,
    remoteMineDisabledRooms: ["E48N32", "E49N31"]
  },
  shard3: {
    enablePurge: false,
    maxOwnedRooms: 2,
    enableDepositMining: false,
    enablePowerMining: false,
    enableAutoExpansion: false,
    enableStrongholdFarming: false,
    enableAutoLoot: false,
    maxRemoteMineRoomDistance: 1
  },
  shardX: {
    // shardX 已具备稳定出口枢纽与市场报价条件，显式开启跨镜面套利（发货仍限定由 E48N32 承担）。
    enableMarketArbitrage: true,
    marketArbitrageSourceRooms: ["E48N32"],
    travelAvoidRooms: ["E47N31"],
    enableIntershardLogistics: false,
    enablePowerMining: false,
    enableStrongholdFarming: false,
    enableAutoLoot: true,
    assaultBoostMaxTier: 3,
    // shardX 市场能量单价长期显著高于安全闸，仅保留继承的 allowEmergencyEnergyBuy 保命买能，关闭常规与信用背书买能。
    allowBuyingEnergy: false
  }
};
function createOfficialProfile() {
  const shardName = typeof Game !== "undefined" ? Game.shard?.name : void 0;
  return {
    target: "official",
    settings: {
      maxOwnedRooms: 12,
      intershardCpuBudget: { baseWeight: 1, emptyShardCpu: 4, caps: { shard3: 20 } },
      intershardCpuReserves: { shard2: "eco", shardX: "war" },
      intershardExpansionEnabledTargets: { shard0: false, shard1: false },
      minOwnedRooms: 4,
      // 墙体目标、和平下限与恢复线两服共用 settings.default.ts，档案不覆盖。
      enablePowerMining: true,
      enableDepositMining: true,
      // 工厂压缩保底量与采集开关已解耦,显式钉住默认值。
      factoryCompressionMinProduct: 500,
      // 多级工厂渐进解锁：优先凑齐 1→2→3 级工厂梯队，并至少保留 2 间 0 级自由工厂（含 RCL7）。
      prioritizeFactoryLevels: true,
      factoryLevelTargets: [1, 2, 3],
      minLevel0FactoryRooms: 2,
      // 要塞狙击：正式服战利品可入市场，默认开（缺 boost 库存时自动不出兵）。
      enableStrongholdFarming: true,
      // 主动侦测无主高价值战利品并联动清障搬空（shard3 在分片覆写中关闭）。
      enableAutoLoot: true,
      // 明确列为 enemies 的玩家房自动评估并下达多队进攻计划（暂关闭）。
      enableAutoAssault: false,
      // 低优先级骚扰敌对玩家外矿（跳过主房与塔阵，只派成熟富余房空闲母巢出车）。
      enableRemoteRaiders: true,
      // 限制性镜面（shardX）访问权限运行时按 Game.shard.access 判定：无权限或
      // 续期窗口内不发起跨镜面开拓；有房或有 GCL 空位时自动激活/买入 accessKey。
      // 单价上限参考近期成交均价（约 12.5 亿~16.5 亿 credits/个，30 天）。
      accessKeyMaxPrice: 15e8,
      // 跨镜面零房开拓走 mission.expand('shardX/room', ...)，跨镜面援建走 mission.aid('shardX/room', ...)，跨镜面驻防走 mission.garrison('shardX/room', ...)；不写进档案。
      // 跨镜面物流自动开单。
      enableIntershardLogistics: true,
      enableTradeManagement: true,
      // 跨镜面市场套利：有终端且传送门直连的镜面互为买卖方。
      enableMarketArbitrage: true,
      prioritizeFunnelingToRCL8: true,
      enableCreatingTradeOrders: true,
      allowBuyingEnergy: true,
      allowEmergencyEnergyBuy: true,
      maxEnergyBuyPrice: 80,
      emergencyMaxEnergyBuyPrice: 300,
      routineEnergyCreditReserve: 1e8,
      // 战备强化覆盖 T1 / T2 / T3：实验室产量不足或低阶现货断档时自动通过吃单+挂单补齐战略储备，避免进攻队被迫全部顶格烧 T3。
      // XKH2O：T3 40C10M 运输工；XLH2O：安全模式/常驻强化建造修墙；XGH2O：升级；其余六系覆盖攻防全梯度。
      combatBoostPurchaseReserve: {
        GO: 3e3,
        GHO2: 3e3,
        XGHO2: 3e3,
        LO: 3e3,
        LHO2: 3e3,
        XLHO2: 3e3,
        ZO: 3e3,
        ZHO2: 3e3,
        XZHO2: 3e3,
        KO: 3e3,
        KHO2: 3e3,
        XKHO2: 3e3,
        ZH: 3e3,
        ZH2O: 3e3,
        XZH2O: 3e3,
        UH: 3e3,
        UH2O: 3e3,
        XUH2O: 3e3,
        XKH2O: 5e3,
        XGH2O: 3e3,
        XLH2O: 3e3
      },
      // power creep 技能靠买 ops 供给（产 OPS 自产量远低于操作仓库/工厂的消耗）。
      opsPurchaseReserve: 5e3,
      // 暂不自动卖出 pixel（各正式分片统一关闭）。
      allowSellingPixels: false,
      // false 表示默认仅异常/受限房展示寻路网格，控制台设 true 可全量展示。
      visualizeNavMesh: false,
      visualizeRemoteMines: true,
      visualizeSpawnQueue: true,
      visualizeLabs: true,
      visualizeFactory: true,
      visualizeRoomPlan: false,
      disableRoomVisuals: false,
      disableMapVisuals: false,
      enableCreepSongs: false,
      // 他人有效预约房以低优先级进入外矿候选（对等争矿）。
      remoteMineAllowOtherReservations: true,
      // 防御强的玩家与约定互不争矿玩家不参与争矿。
      remoteMineAvoidUsers: ["Robalian", "Jasper_185"],
      // 盟友明确交接给我们的外矿房名。默认不采盟友预约房。
      remoteMineHandoffRooms: ["E42N23", "E42N25"],
      // 城墙访问例外：名单内用户的单位一律按禁入处理，城墙不为其开放（与外交关系无关）。
      rampartAccessExcludedUsers: ["giaco"],
      ceasefireUsers: ["kirk"],
      remoteRaiderIgnoreUsers: ["kirk"],
      ...shardName ? OFFICIAL_SHARD_SETTINGS[shardName] : void 0
    },
    relations: {
      allies: ["squisher", "Yachiyo", "TheLastPiece"],
      // 敌对：自有房内连侦察兵等非战斗单位也由塔清掉。
      // giaco：2026-11-17 撕毁停战协议开始进攻，由停战移回敌对。
      enemies: ["giaco", "Digital"],
      // 中立：自有房外不打、不抢地盘，自有房里照常自卫。0xDEADFEED 战斗力强、爱报复，尽量避开。
      neutrals: ["0xDEADFEED", "kirk"]
    }
  };
}

// ../../screeps-bot/src/config/build-target.ts
var SCREEPS_BUILD_TARGETS = ["official", "season11", "season12"];
function resolveBuildTarget(raw) {
  if (!raw || !SCREEPS_BUILD_TARGETS.includes(raw)) {
    throw new Error(`SCREEPS_BUILD_TARGET \u5FC5\u987B\u662F ${SCREEPS_BUILD_TARGETS.join(" \u6216 ")}\uFF0C\u5F53\u524D\u503C\uFF1A${JSON.stringify(raw)}`);
  }
  return raw;
}
function getCurrentBuildTarget() {
  return resolveBuildTarget("official");
}

// ../../screeps-bot/src/config/profile.ts
function getDeploymentProfile(target) {
  const resolved = target ?? getCurrentBuildTarget();
  const profile = createOfficialProfile();
  if (profile.target !== resolved) {
    throw new Error(`\u6784\u5EFA\u76EE\u6807\u4E0D\u5339\u914D\uFF1A\u671F\u671B ${resolved}\uFF0C\u5B9E\u9645 ${profile.target}`);
  }
  return profile;
}

// ../../screeps-bot/src/empire/intershard/intershard-cpu-policy.ts
var CPU_WEIGHT_POLICY_VERSION = 2;
function normalizeCpuBudget(budget, fallback) {
  if (!budget || !Number.isSafeInteger(budget.emptyShardCpu) || budget.emptyShardCpu < 0) return void 0;
  const { baseWeight, emptyShardCpu, caps } = budget;
  return { baseWeight: Number.isFinite(baseWeight) ? baseWeight : fallback.baseWeight, emptyShardCpu, caps: caps ?? fallback.caps };
}
function getStoredCpuSettingsVersion(stored) {
  const version = stored.intershardCpuSettingsVersion ?? 0;
  if (version >= CPU_WEIGHT_POLICY_VERSION) return version;
  const budget = stored.intershardCpuBudget;
  return Number.isFinite(budget?.baseWeight) && !("baseFloor" in budget || "perRoomCpu" in budget) ? CPU_WEIGHT_POLICY_VERSION : version;
}
function resolveStoredCpuSettings(configured, stored) {
  const usesWeightReserves = getStoredCpuSettingsVersion(stored) >= CPU_WEIGHT_POLICY_VERSION;
  const reserves = usesWeightReserves ? stored.intershardCpuReserves : getLegacyCpuReserveModes(stored.intershardCpuReserves);
  return {
    intershardCpuBudget: normalizeCpuBudget(stored.intershardCpuBudget, configured.intershardCpuBudget) ?? configured.intershardCpuBudget,
    intershardCpuReserves: reserves ?? configured.intershardCpuReserves,
    intershardCpuModes: (usesWeightReserves ? stored.intershardCpuModes : void 0) ?? configured.intershardCpuModes
  };
}
function migrateStoredCpuSettingsForWrite(key, stored) {
  if (key !== "intershardCpuBudget" && key !== "intershardCpuModes" && key !== "intershardCpuReserves") return stored;
  if ((stored.intershardCpuSettingsVersion ?? 0) >= CPU_WEIGHT_POLICY_VERSION) return stored;
  const versioned = { ...stored, intershardCpuSettingsVersion: CPU_WEIGHT_POLICY_VERSION };
  if (getStoredCpuSettingsVersion(stored) >= CPU_WEIGHT_POLICY_VERSION) return versioned;
  if (key !== "intershardCpuModes") delete versioned.intershardCpuModes;
  if (key !== "intershardCpuReserves") {
    const reserves = getLegacyCpuReserveModes(stored.intershardCpuReserves);
    if (reserves) versioned.intershardCpuReserves = reserves;
    else delete versioned.intershardCpuReserves;
  }
  return versioned;
}
function getLegacyCpuReserveModes(reserves) {
  if (!reserves) return void 0;
  const entries = Object.entries(reserves);
  if (entries.length === 0) return {};
  const modes = entries.filter(([, reserve]) => typeof reserve === "string");
  return modes.length > 0 ? Object.fromEntries(modes) : void 0;
}

// ../../screeps-bot/src/settings-manager.ts
var SettingsManager = class {
  /**
   * Creates a new SettingsManager instance.
   *
   * Settings values will be loaded from files an memory at this point.
   */
  constructor() {
    this.values = settings_default_default;
    const profileSettings = getDeploymentProfile().settings;
    if (profileSettings) {
      _.each(profileSettings, (value, key) => {
        this.values[key] = value;
      });
    }
    const overrides = Memory.hivemind?.settings;
    if (overrides) {
      const cpuSettings = resolveStoredCpuSettings(this.values, overrides);
      for (const [key, value] of Object.entries(overrides)) {
        if (typeof this.values[key] !== "undefined") this.values[key] = value;
      }
      Object.assign(this.values, cpuSettings);
    }
  }
  /**
   * Gets the value for a setting.
   *
   * @param {string} key
   *   The key for the setting to get.
   *
   * @return {mixed}
   *   The value for this setting.
   */
  get(key) {
    return this.values[key];
  }
  /**
   * Overrides the value for a setting in persistent memory.
   *
   * @param {string} key
   *   The key for the setting to set.
   * @param {string} value
   *   The value for the setting to set.
   */
  set(key, value) {
    if (typeof this.values[key] === "undefined") return;
    if (typeof value === "undefined") return;
    const update = { [key]: value };
    if (key === "intershardCpuBudget") {
      const budget = normalizeCpuBudget(update.intershardCpuBudget, this.values.intershardCpuBudget);
      if (!budget) return;
      update.intershardCpuBudget = budget;
    }
    const overrides = migrateStoredCpuSettingsForWrite(key, Memory.hivemind.settings ?? {});
    Object.assign(overrides, update);
    Memory.hivemind.settings = overrides;
    Object.assign(this.values, update);
  }
  /**
   * Removes memory override for a setting.
   *
   * @param {string} key
   *   The key for the setting to reset.
   */
  reset(key) {
    if (typeof this.values[key] === "undefined") return;
    const overrides = Memory.hivemind.settings;
    if (!overrides) return;
    if (key === "intershardCpuBudget") {
      const version = getStoredCpuSettingsVersion(overrides);
      if (version > (overrides.intershardCpuSettingsVersion ?? 0)) Object.assign(overrides, { intershardCpuSettingsVersion: version });
    }
    delete overrides[key];
  }
};
var settings2 = new SettingsManager();
var settings_manager_default = settings2;

// ../../screeps-bot/src/utils/system/outbox-policy.ts
var OUTBOX_CONSOLE_PREFIX = "[HM_OUTBOX_V1]";
var OUTBOX_SCHEMA_VERSION = 1;
var OUTBOX_MAX_ITEMS = 80;
var OUTBOX_MAX_MESSAGE_LENGTH = 320;
var OUTBOX_MAX_KEY_LENGTH = 120;
var OUTBOX_MAX_MEMORY_BYTES = 16 * 1024;
var OUTBOX_COOLDOWN_RETENTION_TICKS = 2e3;
var OUTBOX_MAX_COOLDOWN_ENTRIES = 200;
var OUTBOX_EMAIL_COOLDOWN_TICKS = 400;
var LEVEL_DEFAULT_COOLDOWNS = {
  critical: 50,
  warning: 150,
  info: 100,
  audit: 20
};
var LEVEL_ALIASES = {
  critical: "critical",
  fatal: "critical",
  p0: "critical",
  warning: "warning",
  warn: "warning",
  p1: "warning",
  info: "info",
  p2: "info",
  audit: "audit"
};
function normalizeOutboxLevel(level, fallback = "info") {
  if (typeof level !== "string") return fallback;
  const normalized = level.trim().toLowerCase();
  return LEVEL_ALIASES[normalized] ?? fallback;
}
function getDefaultOutboxCooldown(level) {
  return LEVEL_DEFAULT_COOLDOWNS[level];
}
function truncateText(text, maxLength) {
  if (text.length <= maxLength) return text;
  if (maxLength <= 3) return text.slice(0, maxLength);
  return text.slice(0, maxLength - 3) + "...";
}
function normalizeMessage(message) {
  return message.trim();
}
function buildAutoDedupKey(level, category, roomName, message) {
  const compact = message.replace(/\s+/g, " ").slice(0, 64);
  return truncateText(`${level}:${category}:${roomName || "global"}:${compact}`, OUTBOX_MAX_KEY_LENGTH);
}
function pruneCooldownMap(map, now, retentionTicks, maxEntries) {
  if (!map) return {};
  const kept = [];
  for (const [k, tick] of Object.entries(map)) {
    if (typeof tick !== "number" || !Number.isFinite(tick)) continue;
    if (now >= tick && now - tick >= retentionTicks) continue;
    kept.push([k, tick]);
  }
  if (kept.length > maxEntries) {
    kept.sort((a, b) => a[1] - b[1]);
    kept.splice(0, kept.length - maxEntries);
  }
  const result = {};
  for (const [k, tick] of kept) {
    result[k] = tick;
  }
  return result;
}
function isWithinCooldown(lastTick, now, cooldownTicks) {
  if (cooldownTicks <= 0 || typeof lastTick !== "number" || !Number.isFinite(lastTick)) return false;
  return now >= lastTick && now - lastTick < cooldownTicks;
}
function appendOutboxEvent(prevMemory, input) {
  const seq = typeof prevMemory?.seq === "number" && Number.isFinite(prevMemory.seq) && prevMemory.seq >= 0 ? Math.floor(prevMemory.seq) : 0;
  const items = Array.isArray(prevMemory?.items) ? [...prevMemory.items] : [];
  const cooldowns = pruneCooldownMap(prevMemory?.cooldowns, input.now, OUTBOX_COOLDOWN_RETENTION_TICKS, OUTBOX_MAX_COOLDOWN_ENTRIES);
  const emailCooldowns = pruneCooldownMap(prevMemory?.emailCooldowns, input.now, OUTBOX_COOLDOWN_RETENTION_TICKS, OUTBOX_MAX_COOLDOWN_ENTRIES);
  const memory = {
    v: OUTBOX_SCHEMA_VERSION,
    seq,
    items,
    cooldowns,
    emailCooldowns
  };
  const rawMessage = normalizeMessage(input.message);
  if (!rawMessage) {
    return { memory, emitted: false, suppressedReason: "empty-message" };
  }
  const level = normalizeOutboxLevel(input.level, "info");
  const category = (input.category || "default").trim() || "default";
  const roomName = input.roomName?.trim() || void 0;
  const msg = truncateText(rawMessage, OUTBOX_MAX_MESSAGE_LENGTH);
  const key = input.key && input.key.trim() ? truncateText(input.key.trim(), OUTBOX_MAX_KEY_LENGTH) : buildAutoDedupKey(level, category, roomName, msg);
  const cooldownTicks = input.cooldownTicks ?? getDefaultOutboxCooldown(level);
  if (isWithinCooldown(cooldowns[key], input.now, cooldownTicks)) {
    return { memory, emitted: false, suppressedReason: "cooldown" };
  }
  const nextSeq = seq + 1;
  const event = {
    id: nextSeq,
    t: input.now,
    sh: input.shard || "unknown",
    lv: level,
    cat: category,
    ...roomName ? { r: roomName } : {},
    k: key,
    msg
  };
  memory.seq = nextSeq;
  if (cooldownTicks > 0) {
    memory.cooldowns[key] = input.now;
    if (Object.keys(memory.cooldowns).length > OUTBOX_MAX_COOLDOWN_ENTRIES) {
      memory.cooldowns = pruneCooldownMap(memory.cooldowns, input.now, OUTBOX_COOLDOWN_RETENTION_TICKS, OUTBOX_MAX_COOLDOWN_ENTRIES);
    }
  }
  memory.items.push(event);
  while (memory.items.length > OUTBOX_MAX_ITEMS) {
    memory.items.shift();
  }
  while (memory.items.length > 1 && JSON.stringify(memory).length > OUTBOX_MAX_MEMORY_BYTES) {
    memory.items.shift();
  }
  return {
    memory,
    emitted: true,
    event
  };
}
function shouldSendFallbackEmail(input) {
  if (input.level !== "critical") return false;
  if (input.enableOutbox === false) return false;
  if (input.notifyEmailCriticalOnly === false) return false;
  if (input.isSimulator) return false;
  const cooldownTicks = input.cooldownTicks ?? OUTBOX_EMAIL_COOLDOWN_TICKS;
  const lastSent = input.emailCooldowns?.[input.key];
  return !isWithinCooldown(lastSent, input.now, cooldownTicks);
}
function recordOutboxEmailCooldown(memory, key, now) {
  memory.emailCooldowns = pruneCooldownMap(memory.emailCooldowns, now, OUTBOX_COOLDOWN_RETENTION_TICKS, OUTBOX_MAX_COOLDOWN_ENTRIES);
  memory.emailCooldowns[key] = now;
}
function formatOutboxConsoleLine(event) {
  const payload = {
    id: event.id,
    t: event.t,
    sh: event.sh,
    lv: event.lv,
    cat: event.cat,
    ...event.r ? { r: event.r } : {},
    k: event.k,
    msg: event.msg
  };
  const json = JSON.stringify(payload).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return OUTBOX_CONSOLE_PREFIX + json;
}
function formatOutboxFallbackEmail(event) {
  const roomTag = event.r ? `[${event.r}]` : "";
  return `[CRITICAL][${event.sh}][${event.cat}]${roomTag} ${event.msg}`;
}

// ../../screeps-bot/src/utils/system/outbox.ts
function getHivemindMemory() {
  if (typeof Memory === "undefined") return void 0;
  if (!Memory.hivemind) {
    Memory.hivemind = {
      process: {},
      maxScoutDistance: 7
    };
  }
  return Memory.hivemind;
}
function emitOutboxEvent(input) {
  const enableOutbox = settings_manager_default?.get?.("enableOutbox") !== false;
  if (!enableOutbox) {
    return { emitted: false, emailSent: false, suppressedReason: "disabled" };
  }
  const now = input.now ?? (typeof Game !== "undefined" ? Game.time : 0);
  const shard = input.shard ?? (typeof Game !== "undefined" && Game.shard ? Game.shard.name : "unknown");
  const isSimulator = typeof Game !== "undefined" && Boolean(Game.rooms && "sim" in Game.rooms);
  const hivemindMemory = getHivemindMemory();
  const prevOutbox = hivemindMemory?.outbox;
  const appended = appendOutboxEvent(prevOutbox, {
    now,
    shard,
    level: input.level,
    category: input.category,
    roomName: input.roomName,
    key: input.key,
    message: input.message,
    cooldownTicks: input.cooldownTicks
  });
  if (hivemindMemory && (appended.emitted || prevOutbox)) {
    hivemindMemory.outbox = appended.memory;
  }
  if (!appended.emitted || !appended.event) {
    return {
      emitted: false,
      emailSent: false,
      suppressedReason: appended.suppressedReason
    };
  }
  console.log(formatOutboxConsoleLine(appended.event));
  let emailSent = false;
  const notifyEmailCriticalOnly = settings_manager_default?.get?.("notifyEmailCriticalOnly") !== false;
  if (shouldSendFallbackEmail({
    level: appended.event.lv,
    key: appended.event.k,
    now,
    emailCooldowns: appended.memory.emailCooldowns,
    cooldownTicks: input.emailCooldownTicks,
    enableOutbox,
    notifyEmailCriticalOnly,
    isSimulator
  })) {
    recordOutboxEmailCooldown(appended.memory, appended.event.k, now);
    if (typeof Game !== "undefined" && typeof Game.notify === "function") {
      Game.notify(formatOutboxFallbackEmail(appended.event), input.emailGroupInterval ?? 0);
      emailSent = true;
    }
  }
  return {
    emitted: true,
    emailSent,
    event: appended.event
  };
}

// ../../screeps-bot/src/utils/system/debug.ts
var channels = {
  default: {
    name: "\u9ED8\u8BA4",
    color: "#dddddd"
  },
  main: {
    name: "\u4E3B\u5FAA\u73AF",
    color: "#ffffff"
  },
  memory: {
    name: "\u5185\u5B58",
    color: "#ff80ff"
  },
  cpu: {
    name: "CPU",
    color: "#ff8080"
  },
  creeps: {
    name: "\u5355\u4F4D",
    color: "#80ff80"
  },
  labs: {
    name: "\u5B9E\u9A8C\u5BA4",
    color: "#8080ff"
  },
  trade: {
    name: "\u4EA4\u6613",
    color: "#80ffff"
  },
  strategy: {
    name: "\u6218\u7565",
    color: "#ffff80"
  },
  "room plan": {
    name: "\u623F\u95F4\u89C4\u5212",
    color: "#dddddd"
  },
  rooms: {
    name: "\u623F\u95F4",
    color: "#dddddd"
  },
  intel: {
    name: "\u60C5\u62A5",
    color: "#dddddd"
  },
  vitality: {
    name: "\u751F\u547D\u4F53\u5F81",
    color: "#ff8080"
  },
  defense: {
    name: "\u9632\u5FA1",
    color: "#ffaa80"
  },
  report: {
    name: "\u6218\u62A5",
    color: "#80ffff"
  }
};
function formatConsoleChannel(channel, fallbackName) {
  const channelNames = channels;
  const translated = channelNames[channel] && channelNames[channel].name || fallbackName.trim();
  const visualLength = Array.from(translated).reduce((total, char) => total + (char.charCodeAt(0) > 127 ? 2 : 1), 0);
  return " ".repeat(Math.max(0, 10 - visualLength)) + translated;
}
var Logger = class {
  formatMessage(args) {
    return escapeHtml(args.map(String).join(" "));
  }
  /**
   * Loggers are used for simple, prettified output to the console.
   * @constructor
   *
   * @param {string} channel
   *   The name of the channel to get a logger for.
   * @param {string|null} roomName
   *   The name of the room to log this message for, or null if logging globally.
   */
  constructor(channel, roomName) {
    this.channel = channel;
    this.channelName = formatConsoleChannel(channel, channel);
    this.color = channels.default.color;
    this.roomName = roomName;
    this.active = true;
    if (channels[this.channel]) {
      this.channelName = formatConsoleChannel(this.channel, channels[this.channel].name);
      if (channels[this.channel].color) {
        this.color = channels[this.channel].color;
      }
    }
    this.prefix = this.getOutputPrefix();
    if (!Memory.logger) {
      Memory.logger = { channelSettings: {} };
    }
    if (Memory.logger.channelSettings[this.channel] && Memory.logger.channelSettings[this.channel].disabled) {
      this.active = false;
    }
  }
  /**
   * Decides whether this logger channel should be displayed.
   *
   * @param {boolean} enabled
   *   True to show this channel in the console.
   */
  setEnabled(enabled) {
    if (!Memory.logger.channelSettings[this.channel]) {
      Memory.logger.channelSettings[this.channel] = {};
    }
    Memory.logger.channelSettings[this.channel].disabled = !enabled;
  }
  /**
   * Enables displaying of this channel.
   */
  enable() {
    this.setEnabled(true);
  }
  /**
   * Disables displaying of this channel.
   */
  disable() {
    this.setEnabled(false);
  }
  /**
   * Determines prefix of lines logged through this channel.
   *
   * @return {string}
   *   Line prefix containing pretty channel name, colors and room name.
   */
  getOutputPrefix() {
    let prefix = '[<font color="' + this.color + '">' + this.channelName + "</font>";
    prefix += "]";
    if (this.roomName) {
      let roomColor = "ffff80";
      if (Game.rooms[this.roomName]) {
        if (!Game.rooms[this.roomName].controller) {
          roomColor = "dddddd";
        } else if (Game.rooms[this.roomName].controller.my) {
          roomColor = "80ff80";
        } else if (Game.rooms[this.roomName].controller.owner) {
          roomColor = "ff8080";
        }
      }
      prefix += '<font color="#' + roomColor + '">[<a href="#!/room/' + Game.shard.name + "/" + this.roomName + '">' + this.roomName + "</a>]</font>";
    } else {
      prefix += "        ";
    }
    return prefix;
  }
  /**
   * Logs a degub line.
   */
  debug(...args) {
    if (!this.active) return;
    const prefix = '<font color="#606060">' + this.prefix;
    console.logUnsafe(prefix + " " + this.formatMessage(args) + "</font>");
  }
  /**
   * Logs a normal line.
   */
  info(...args) {
    if (!this.active) return;
    const prefix = this.prefix;
    console.logUnsafe(prefix + " " + this.formatMessage(args));
  }
  /**
   * Logs an error.
   */
  error(...args) {
    const prefix = '<font color="#ff8080">' + this.prefix;
    console.logUnsafe(prefix + " " + this.formatMessage(args) + "</font>");
  }
  /**
   * 分级发送结构化通知到 Outbox v1（按严重度自动决定是否触发 P0 官方邮箱保底）。
   */
  alert(level, message, options) {
    const normalizedLevel = normalizeOutboxLevel(level, "info");
    if (!this.active && normalizedLevel !== "critical") return;
    if (this.active && typeof console.logUnsafe === "function") {
      console.logUnsafe(this.prefix + " " + this.formatMessage([message]));
    }
    emitOutboxEvent({
      level: normalizedLevel,
      category: this.channel,
      roomName: options?.roomName ?? this.roomName,
      key: options?.key,
      message,
      cooldownTicks: options?.cooldownTicks,
      emailCooldownTicks: options?.emailCooldownTicks,
      emailGroupInterval: options?.emailGroupInterval
    });
  }
  notifyCritical(message, options) {
    this.alert("critical", message, options);
  }
  notifyWarning(message, options) {
    this.alert("warning", message, options);
  }
  notifyInfo(message, options) {
    this.alert("info", message, options);
  }
  notifyAudit(message, options) {
    this.alert("audit", message, options);
  }
  /**
   * Logs a normal line and emits an outbox notification (defaults to 'info'; never calls Game.notify directly).
   */
  notify(...args) {
    if (args.length === 2 && isLoggerNotifyOptions(args[1])) {
      const opts = args[1];
      this.alert(opts.level ?? "info", String(args[0]), opts);
      return;
    }
    this.alert("info", args.map(String).join(" "));
  }
};
function isLoggerNotifyOptions(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  return "level" in value || "key" in value || "cooldownTicks" in value || "emailCooldownTicks" in value || "emailGroupInterval" in value || "roomName" in value;
}
function notifyAtLevel(logger, level, message, options) {
  if (typeof logger.alert === "function") {
    logger.alert(level, message, options);
  } else if (typeof logger.notify === "function") {
    logger.notify(message);
  }
}

// ../../screeps-bot/src/creep/combat-policy.ts
function isListedUser(username, users) {
  if (!username) return false;
  const normalized = username.toLowerCase();
  return users.some((user) => typeof user === "string" && user.toLowerCase() === normalized);
}

// ../../screeps-bot/src/utils/system/account.ts
var ownUserName;
function getUsername() {
  if (ownUserName) return ownUserName;
  if (_.size(Game.spawns) === 0) {
    if (_.size(Game.creeps) === 0) {
      if (_.size(Game.myRooms) === 0) return "@undefined";
      ownUserName = _.sample(Game.myRooms).controller.owner.username;
      return ownUserName;
    }
    ownUserName = _.sample(Game.creeps).owner.username;
    return ownUserName;
  }
  ownUserName = _.sample(Game.spawns).owner.username;
  return ownUserName;
}

// ../../screeps-bot/src/relations-policy.ts
var RELATIONS_ROLES = ["allies", "enemies", "neutrals"];
function normalizeNames(items) {
  if (!items) return [];
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const item of items) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}
function resolveEffectiveRelations(base, patch) {
  const result = {
    allies: [],
    enemies: [],
    neutrals: []
  };
  const baseByRole = {
    allies: normalizeNames(base.allies),
    enemies: normalizeNames(base.enemies),
    neutrals: normalizeNames(base.neutrals)
  };
  const addedSets = {
    allies: new Set(normalizeNames(patch?.added?.allies)),
    enemies: new Set(normalizeNames(patch?.added?.enemies)),
    neutrals: new Set(normalizeNames(patch?.added?.neutrals))
  };
  for (const role of RELATIONS_ROLES) {
    const removed = new Set(normalizeNames(patch?.removed?.[role]));
    const blockedByOtherAdd = /* @__PURE__ */ new Set();
    for (const otherRole of RELATIONS_ROLES) {
      if (otherRole === role) continue;
      for (const user of addedSets[otherRole]) blockedByOtherAdd.add(user);
    }
    const merged = [];
    const seen = /* @__PURE__ */ new Set();
    for (const user of baseByRole[role]) {
      if (removed.has(user) || blockedByOtherAdd.has(user) || seen.has(user)) continue;
      seen.add(user);
      merged.push(user);
    }
    for (const user of addedSets[role]) {
      if (removed.has(user) || seen.has(user)) continue;
      seen.add(user);
      merged.push(user);
    }
    result[role] = merged;
  }
  return result;
}
function mutateRelationsPatch(patch, role, action, username) {
  const added = {
    allies: normalizeNames(patch?.added?.allies),
    enemies: normalizeNames(patch?.added?.enemies),
    neutrals: normalizeNames(patch?.added?.neutrals)
  };
  const removed = {
    allies: normalizeNames(patch?.removed?.allies),
    enemies: normalizeNames(patch?.removed?.enemies),
    neutrals: normalizeNames(patch?.removed?.neutrals)
  };
  const normalizedUser = typeof username === "string" ? username.trim() : "";
  if (!normalizedUser) return { added, removed };
  if (action === "add") {
    removed[role] = removed[role].filter((user) => user !== normalizedUser);
    if (!added[role].includes(normalizedUser)) added[role].push(normalizedUser);
    for (const otherRole of RELATIONS_ROLES) {
      if (otherRole === role) continue;
      added[otherRole] = added[otherRole].filter((user) => user !== normalizedUser);
      if (!removed[otherRole].includes(normalizedUser)) removed[otherRole].push(normalizedUser);
    }
  } else {
    added[role] = added[role].filter((user) => user !== normalizedUser);
    if (!removed[role].includes(normalizedUser)) removed[role].push(normalizedUser);
  }
  return { added, removed };
}
var NPC_USERNAMES = /* @__PURE__ */ new Set(["invader", "source keeper", "screeps"]);
function isEnemyPlayerOwner(input) {
  const owner = typeof input.owner === "string" ? input.owner.trim() : "";
  if (!owner) return false;
  const lower = owner.toLowerCase();
  if (NPC_USERNAMES.has(lower)) return false;
  if (input.ownUsername && input.ownUsername.trim().toLowerCase() === lower) return false;
  if (input.allies.some((user) => user.trim().toLowerCase() === lower)) return false;
  if (input.neutrals.some((user) => user.trim().toLowerCase() === lower)) return false;
  if (input.enemies.some((user) => user.trim().toLowerCase() === lower)) return true;
  return Boolean(input.treatNonAlliesAsEnemies);
}

// ../../screeps-bot/src/relations.ts
var Relations = class {
  /**
   * Relations determine how we act towards other users.
   * @constructor
   */
  constructor() {
    this.allies = [];
    this.enemies = [];
    this.neutrals = [];
    this.reload();
  }
  /** 从部署档案与 Memory.hivemind.relations 重新加载并同步外交名单。 */
  reload() {
    const patch = typeof Memory !== "undefined" ? Memory.hivemind?.relations : void 0;
    const resolved = resolveEffectiveRelations(getDeploymentProfile().relations, patch);
    this.replaceList(this.allies, resolved.allies);
    this.replaceList(this.enemies, resolved.enemies);
    this.replaceList(this.neutrals, resolved.neutrals);
  }
  addAlly(username) {
    return this.updateRelation("allies", "add", username);
  }
  removeAlly(username) {
    return this.updateRelation("allies", "remove", username);
  }
  addEnemy(username) {
    return this.updateRelation("enemies", "add", username);
  }
  removeEnemy(username) {
    return this.updateRelation("enemies", "remove", username);
  }
  addNeutral(username) {
    return this.updateRelation("neutrals", "add", username);
  }
  removeNeutral(username) {
    return this.updateRelation("neutrals", "remove", username);
  }
  reset() {
    if (typeof Memory !== "undefined" && Memory.hivemind) {
      delete Memory.hivemind.relations;
    }
    this.reload();
    return this.status();
  }
  status() {
    return {
      allies: [...this.allies],
      enemies: [...this.enemies],
      neutrals: [...this.neutrals],
      patch: typeof Memory !== "undefined" ? Memory.hivemind?.relations || null : null
    };
  }
  updateRelation(role, action, username) {
    if (typeof Memory !== "undefined") {
      if (!Memory.hivemind) {
        Memory.hivemind = { process: {}, maxScoutDistance: 7 };
      }
      Memory.hivemind.relations = mutateRelationsPatch(Memory.hivemind.relations, role, action, username);
    }
    this.reload();
    return this.status();
  }
  replaceList(target, next) {
    target.splice(0, target.length, ...next);
  }
  /**
   * Checks if a user is considered friendly (self or listed ally).
   *
   * @param {string} username
   *   The name of the user to check.
   *
   * @return {boolean} true if the user is friendly.
   */
  isFriendly(username) {
    if (username === getUsername()) return true;
    return username && this.allies.includes(username);
  }
  /**
   * Checks if a user is considered our enemy.
   *
   * @param {string} username
   *   The name of the user to check.
   *
   * @return {boolean} true if the user is our enemy.
   */
  isEnemy(username) {
    if (settings_manager_default.get("treatNonAlliesAsEnemies")) return !this.isFriendly(username);
    if (this.isNpc(username)) return true;
    return this.enemies.includes(username);
  }
  /** 仅判定可主动强闯/敌对打击的敌对玩家（排除自身、盟友、中立/停战与 NPC）。 */
  isEnemyPlayer(username) {
    return isEnemyPlayerOwner({
      owner: username,
      ownUsername: getUsername(),
      allies: this.allies,
      enemies: this.enemies,
      neutrals: this.neutrals,
      treatNonAlliesAsEnemies: Boolean(settings_manager_default.get("treatNonAlliesAsEnemies"))
    });
  }
  /** 中立玩家：自有房外不主动攻击，自有房内按威胁自卫。 */
  isNeutral(username) {
    return isListedUser(username, this.neutrals);
  }
  /** 停战玩家：中立之上的附加约束（只在其单位动手后现场还手），名单见 settings.ceasefireUsers。 */
  isCeasefire(username) {
    return this.isNeutral(username) && isListedUser(username, settings_manager_default.get("ceasefireUsers"));
  }
  isNpc(username) {
    if (username === "Invader") return true;
    if (username === "Source Keeper") return true;
    if (username === SYSTEM_USERNAME) return true;
    return false;
  }
};

// ../../screeps-bot/src/utils/persistence/stats.ts
var stats = {
  /**
   * Saves a new stat value for long term history tracking.
   *
   * @param {string} key
   *   Identifier this information should be stored under.
   * @param {number} value
   *   Most current value to save.
   */
  recordStat(key, value) {
    if (!Memory.history) {
      Memory.history = {};
    }
    if (!Memory.history[key]) {
      Memory.history[key] = {};
    }
    stats.saveStatValue(Memory.history[key], 1, value);
  },
  /**
   * Recursively saves new data in long term history.
   *
   * @param {object} memory
   *   The object to store history data.
   * @param {number} multiplier
   *   Interval we are currently concerned with.
   * @param {number} value
   *   Value to save.
   */
  saveStatValue(memory, multiplier, value) {
    const increment = 10;
    if (typeof memory[multiplier] === "undefined") {
      memory[multiplier] = {
        currentValues: [],
        previousValues: []
      };
    }
    if (memory[multiplier].currentValues.length >= increment) {
      let avg = _.sum(memory[multiplier].currentValues);
      avg /= memory[multiplier].currentValues.length;
      stats.saveStatValue(memory, multiplier * increment, avg);
      memory[multiplier].previousValues = memory[multiplier].currentValues;
      memory[multiplier].currentValues = [];
    }
    memory[multiplier].currentValues.push(value);
  },
  /**
   * Retrieves long term history data.
   *
   * @param {string} key
   *   Identifier of the information to retreive.
   * @param {number} interval
   *   Interval for which to retreive the data. Needs to be a power of 10.
   *
   * @return {number}
   *   Average value of the given stat during the requested interval.
   */
  getStat(key, interval) {
    if (!Memory.history || !Memory.history[key] || !Memory.history[key][interval]) {
      return null;
    }
    if (Memory.history[key][interval / 10]) {
      const subMemory = Memory.history[key][interval / 10];
      let total = _.sum(subMemory.currentValues);
      let count = subMemory.currentValues.length;
      for (let i = 0; i < 10 - subMemory.currentValues.length; i++) {
        if (typeof subMemory.previousValues === "undefined") break;
        total += subMemory.previousValues?.[9 - i] || 0;
        count++;
      }
      return total / count;
    }
    return _.last(Memory.history[key][interval].currentValues);
  }
};
var stats_default = stats;

// ../../screeps-bot/src/utils/system/global-reset-policy.ts
var RESET_WARMUP_HIGH_UNLOCK_TICK = 3;
var RESET_WARMUP_DEFAULT_MIN_TICK = 4;
var RESET_WARMUP_DEFAULT_MAX_TICK = 11;
var RESET_WARMUP_LOW_MIN_TICK = 12;
var RESET_WARMUP_LOW_MAX_TICK = 20;
var RESET_WARMUP_WINDOW_TICKS = RESET_WARMUP_LOW_MAX_TICK;
var RESET_WARMUP_VISUAL_SUPPRESS_TICKS = 5;
var SEGMENT_RELOAD_MIN_PER_TICK = 1;
var SEGMENT_RELOAD_CPU_CEILING_RATIO = 0.45;
var PROCESS_PRIORITY_ALWAYS_THRESHOLD = 10;
var PROCESS_PRIORITY_HIGH_THRESHOLD = 3;
var PROCESS_PRIORITY_DEFAULT_THRESHOLD = 2;
function hashProcessId(processId) {
  let hash = 2166136261;
  for (let i = 0; i < processId.length; i++) {
    hash ^= processId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function getProcessResetWarmupUnlockTick(processId, priority, essential = false) {
  if (essential || priority >= PROCESS_PRIORITY_ALWAYS_THRESHOLD) return 0;
  if (priority >= PROCESS_PRIORITY_HIGH_THRESHOLD) return RESET_WARMUP_HIGH_UNLOCK_TICK;
  if (priority >= PROCESS_PRIORITY_DEFAULT_THRESHOLD) {
    const span2 = RESET_WARMUP_DEFAULT_MAX_TICK - RESET_WARMUP_DEFAULT_MIN_TICK + 1;
    return RESET_WARMUP_DEFAULT_MIN_TICK + hashProcessId(processId) % span2;
  }
  const span = RESET_WARMUP_LOW_MAX_TICK - RESET_WARMUP_LOW_MIN_TICK + 1;
  return RESET_WARMUP_LOW_MIN_TICK + hashProcessId(processId) % span;
}
function shouldDeferProcessDuringResetWarmup(input) {
  const { processId, priority, essential = false, ticksSinceReset } = input;
  if (ticksSinceReset == null || ticksSinceReset < 0 || ticksSinceReset >= RESET_WARMUP_WINDOW_TICKS) {
    return false;
  }
  return ticksSinceReset < getProcessResetWarmupUnlockTick(processId, priority, essential);
}
function shouldStopSegmentReloadForTick(parsedThisTick, cpuUsed, cpuSpendCeiling) {
  if (parsedThisTick < SEGMENT_RELOAD_MIN_PER_TICK) return false;
  if (cpuSpendCeiling <= 0) return true;
  return cpuUsed >= cpuSpendCeiling * SEGMENT_RELOAD_CPU_CEILING_RATIO;
}
function shouldSuppressVisualsDuringResetWarmup(ticksSinceReset) {
  if (ticksSinceReset == null || ticksSinceReset < 0) return false;
  return ticksSinceReset < RESET_WARMUP_VISUAL_SUPPRESS_TICKS;
}

// ../../screeps-bot/src/utils/system/cpu-pressure.ts
var LOCKED_ACCOUNT_CPU_LIMIT = 100;
var CPU_BUCKET_PRESSURE_THRESHOLDS = {
  pressure: 7e3,
  critical: 2e3
};
function getCpuPressureFromBucket(bucket, thresholds = CPU_BUCKET_PRESSURE_THRESHOLDS) {
  if (bucket < thresholds.critical) return "critical";
  if (bucket < thresholds.pressure) return "pressure";
  return "normal";
}
function getBucketPressureState(bucket, previousState, currentTick) {
  const level = getCpuPressureFromBucket(bucket);
  if (!previousState || previousState.level !== level) return { level, enteredAt: currentTick };
  return previousState;
}
function getCpuBaselineLimit(unlocked, shardLimit) {
  return unlocked ? shardLimit : Math.min(shardLimit, LOCKED_ACCOUNT_CPU_LIMIT);
}
var EMERGENCY_BRAKE_TICK_LIMIT_RATIO = 0.85;
var CPU_TICK_SAFETY_MARGIN = 2;
function getCpuSpendCeiling(tickLimit, tailCpu) {
  return Math.min(tickLimit * EMERGENCY_BRAKE_TICK_LIMIT_RATIO, tickLimit - tailCpu - CPU_TICK_SAFETY_MARGIN);
}
var VISUALS_ENABLE_BUCKET = 3500;
var VISUALS_DISABLE_BUCKET = 2500;
function getNextVisualsGateState(bucket, previousEnabled) {
  if (bucket >= VISUALS_ENABLE_BUCKET) return true;
  if (bucket < VISUALS_DISABLE_BUCKET) return false;
  return previousEnabled;
}
function shouldEnableVisualsForTick(input) {
  const gateOpen = getNextVisualsGateState(input.bucket, input.previousGateOpen);
  if (input.cpuLimit <= 0 || shouldSuppressVisualsDuringResetWarmup(input.ticksSinceReset)) {
    return { gateOpen, enabled: false };
  }
  return { gateOpen, enabled: gateOpen };
}
var CPU_PROCESS_THROTTLE_MULTIPLIERS = {
  pressure: { low: 3, normal: 2, high: 1 },
  critical: { low: 10, normal: 4, high: 2 }
};
var CPU_PRESSURE_BEHAVIOR = {
  normal: {
    roomPrioritizationCpuShare: Infinity,
    upgraderLimit: Infinity,
    scoutLimit: Infinity,
    intelCacheMultiplier: 1,
    hostileCacheDuration: 1,
    allowBackgroundSpawns: true,
    allowPlanning: true
  },
  pressure: {
    roomPrioritizationCpuShare: 0.1,
    upgraderLimit: 3,
    scoutLimit: 1,
    intelCacheMultiplier: 2,
    hostileCacheDuration: 10,
    allowBackgroundSpawns: true,
    allowPlanning: true
  },
  critical: {
    roomPrioritizationCpuShare: 0.05,
    upgraderLimit: 1,
    scoutLimit: 1,
    intelCacheMultiplier: 5,
    hostileCacheDuration: 10,
    allowBackgroundSpawns: false,
    allowPlanning: false
  }
};
function getCpuPressureBehavior(pressure) {
  return CPU_PRESSURE_BEHAVIOR[pressure];
}
function getProcessThrottleMultiplier(pressure, priority) {
  if (pressure === "normal" || priority >= 10) return 1;
  if (pressure === "pressure") return priority <= 1 ? CPU_PROCESS_THROTTLE_MULTIPLIERS.pressure.low : priority <= 2 ? CPU_PROCESS_THROTTLE_MULTIPLIERS.pressure.normal : CPU_PROCESS_THROTTLE_MULTIPLIERS.pressure.high;
  return priority <= 1 ? CPU_PROCESS_THROTTLE_MULTIPLIERS.critical.low : priority <= 2 ? CPU_PROCESS_THROTTLE_MULTIPLIERS.critical.normal : priority <= 3 ? CPU_PROCESS_THROTTLE_MULTIPLIERS.critical.high : 1;
}

// ../../screeps-bot/src/utils/system/cpu.ts
var callTimes = {};
var firstTick = Game.time;
function timeCall(key, callback) {
  const startTime = Game.cpu.getUsed();
  callback();
  const totalTime = Game.cpu.getUsed() - startTime;
  recordCallStats(key, totalTime);
  return totalTime;
}
function recordCallStats(key, totalTime) {
  if (Game.time - firstTick > 1e3) {
    firstTick = Game.time;
    callTimes = {};
  }
  if (!callTimes[key]) callTimes[key] = [];
  callTimes[key].push(totalTime);
}

// ../../screeps-bot/src/hivemind.ts
var PROCESS_PRIORITY_DEFAULT = 2;
var PROCESS_PRIORITY_ALWAYS = 10;
var Hivemind = class {
  constructor() {
    if (!Memory.hivemind) {
      Memory.hivemind = {
        process: {},
        maxScoutDistance: 7
      };
    }
    if (!Memory.rooms) {
      Memory.rooms = {};
    }
    this.memory = Memory.hivemind;
    this.relations = new Relations();
    this.settings = settings_manager_default;
    this.loggers = {};
    this.pendingGlobalReset = false;
    this.resetTick = null;
    this.visualsGateOpen = false;
    this.visualsEnabledThisTick = false;
  }
  setSegmentedMemory(memory) {
    this.segmentMemory = memory;
  }
  /**
   * Check CPU stats for throttling processes this turn.
   */
  onTickStart() {
    this.memory = Memory.hivemind;
    if (this.pendingGlobalReset) {
      this.resetTick = Game.time;
      this.pendingGlobalReset = false;
    }
    this.updateCpuPressure();
    const visualGate = shouldEnableVisualsForTick({
      bucket: Game.cpu.bucket,
      previousGateOpen: this.visualsGateOpen,
      ticksSinceReset: this.getTicksSinceGlobalReset(),
      cpuLimit: getCpuBaselineLimit(Game.cpu.unlocked, Game.cpu.limit)
    });
    this.visualsGateOpen = visualGate.gateOpen;
    this.visualsEnabledThisTick = visualGate.enabled;
    this.parentProcessId = "root";
    this.currentProcess = null;
    this.emergencyBrakeProcessId = null;
    this.gatherCpuStats();
  }
  updateCpuPressure() {
    if (!this.memory.cpuStats) this.memory.cpuStats = {};
    const cpuStats = this.memory.cpuStats;
    cpuStats.pressure = getBucketPressureState(Game.cpu.bucket, cpuStats.pressure, Game.time);
    this.pressure = cpuStats.pressure.level;
  }
  getCpuPressure() {
    return this.pressure || "normal";
  }
  getCpuPressureState() {
    return this.memory.cpuStats?.pressure || { level: "normal", enteredAt: Game.time };
  }
  /**
   * 返回本 tick 在 onTickStart 时锁存的可视化开关，整 tick 恒定以避免半途闪断。
   */
  shouldDrawDebugVisuals() {
    return this.visualsEnabledThisTick;
  }
  /**
   * Tells hivemind that a global reset has occured.
   */
  logGlobalReset() {
    this.hasGlobalReset = true;
    this.pendingGlobalReset = true;
    this.resetTick = null;
  }
  /** 返回距离本次 Global Reset 首 tick 经过的 tick 数；无 reset 记录时返回 null。 */
  getTicksSinceGlobalReset() {
    if (this.resetTick === null) return null;
    return Game.time - this.resetTick;
  }
  /**
   * Gather CPU stats for periodic reports.
   */
  gatherCpuStats() {
    if (!Memory.strategy) return;
    if (!Memory.strategy.reports) return;
    if (!Memory.strategy.reports.data) return;
    if (!Memory.strategy.reports.data.cpu) Memory.strategy.reports.data.cpu = {};
    const memory = Memory.strategy.reports.data.cpu;
    memory.totalTicks = (memory.totalTicks || 0) + 1;
    memory.bucket = (memory.bucket || 0) + Game.cpu.bucket;
    memory.cpu = (memory.cpu || 0) + (stats_default.getStat("cpu_total", 1) || 0);
    memory.cpuTotal = (memory.cpuTotal || 0) + getCpuBaselineLimit(Game.cpu.unlocked, Game.cpu.limit);
    if (this.hasGlobalReset) {
      memory.globalResets = (memory.globalResets || 0) + 1;
      this.hasGlobalReset = false;
    }
  }
  /**
   * Runs a given process.
   *
   * @param {string} id
   *   The id of the process in memory.
   * @param {function} ProcessConstructor
   *   Constructor function of the process to be run.
   * @param {object} options
   *   Options on how to run this process. These will also be passed to the
   *   process itself.
   *   The following keys are always available:
   *   - interval: Set the minimum amount of ticks that should pass between runs
   *     of this process. Use 0 for processes that run multiple times in a single
   *     tick. (Default: 1)
   *   - priority: Use one of the PROCESS_PRIORITY_* constants to determine how
   *     this process should be throttled when cpu resources run low.
   *     (Default: PROCESS_PRIORITY_DEFAULT)
   *   - requireSegments: If true, the process may only run after segment memory
   *     has been fully loaded.
   *   - essential: 必跑环节，不受单 tick 紧急制动与预算预判。
   */
  runProcess(id, ProcessConstructor, options) {
    if (shouldDeferProcessDuringResetWarmup({
      processId: id,
      priority: options?.priority || PROCESS_PRIORITY_DEFAULT,
      essential: Boolean(options?.essential),
      ticksSinceReset: this.getTicksSinceGlobalReset()
    })) {
      return;
    }
    if (!options?.essential && this.pullEmergengyBrake(id)) return;
    if (options && options.requireSegments && !this.segmentMemory.isReady()) return;
    const stats2 = this.initializeProcessStats(id);
    const process = new ProcessConstructor(options);
    if (this.isProcessAllowedToRun(stats2, options) && this.fitsCpuBudget(stats2, options) && process.shouldRun()) {
      const previousProcess = this.currentProcess;
      this.currentProcess = process;
      this.timeProcess(id, stats2, () => {
        process.run();
      });
      this.currentProcess = previousProcess;
    }
  }
  /**
   * Runs and times a function as part of the currently running process.
   *
   * @param {string} id
   *   The id of the process in memory.
   * @param {Function} callback
   *   Function to run as the sub process. Will be called with the current
   *   process as this-argument.
   * @param {boolean} essential
   *   必跑环节（如交通结算），不受单 tick 紧急制动。
   */
  runSubProcess(id, callback, essential = false) {
    if (!essential && this.pullEmergengyBrake(id)) return;
    const stats2 = this.initializeProcessStats(id);
    this.timeProcess(id, stats2, () => callback.call(this.currentProcess));
  }
  /**
   * Decides whether current CPU usage is too high to run any more processes.
   *
   * @param {string} id
   *   The id of the process in memory.
   *
   * @return {boolean}
   *   True if running processes is forbidden.
   */
  pullEmergengyBrake(id) {
    const ceiling = this.getCpuSpendCeiling();
    if (Game.cpu.getUsed() > ceiling) {
      if (!this.emergencyBrakeProcessId) {
        this.emergencyBrakeProcessId = id;
        if (!this.memory.cpuStats) this.memory.cpuStats = {};
        this.memory.cpuStats.emergencyBrakeTicks = (this.memory.cpuStats.emergencyBrakeTicks || 0) + 1;
        this.memory.cpuStats.emergencyBrakeTick = Game.time;
        this.log("cpu").error("Shutting down all other processes before running", id, "-", Game.cpu.getUsed().toPrecision(3), "/", Game.cpu.tickLimit.toPrecision(3), "cpu used! \u5236\u52A8\u7EBF", ceiling.toPrecision(3));
      }
      return true;
    }
    return false;
  }
  /** 本 tick 的紧急制动线（见 getCpuSpendCeiling）。 */
  getCpuSpendCeiling() {
    return getCpuSpendCeiling(Game.cpu.tickLimit, (this.memory ?? Memory.hivemind)?.cpuStats?.tailCpu ?? 0);
  }
  /**
   * creep 限流线：在制动线之下，为 creep 之后仍须执行的交通结算与各房孵化
   * 预留它们的实测开销，creep 吃满预算时这些环节也不会被挤掉。
   */
  getCreepCpuLimit() {
    if (this.creepCpuLimitTick !== Game.time) {
      let reserve = this.memory.process.creeps_trafficManager?.cpu || 0;
      for (const room of Game.myRooms) {
        reserve += this.memory.process[room.name + "_spawns"]?.cpu || 0;
      }
      this.creepCpuLimit = this.getCpuSpendCeiling() - reserve;
      this.creepCpuLimitTick = Game.time;
    }
    return this.creepCpuLimit;
  }
  /**
   * 可推迟的进程（非 ALWAYS）按实测平均单次开销预判：本 tick 剩余预算装不下就
   * 留到以后，避免越线前一刻起跑的重进程把桶透支成负。
   */
  fitsCpuBudget(stats2, options) {
    if (options.essential || (options.priority || PROCESS_PRIORITY_DEFAULT) === PROCESS_PRIORITY_ALWAYS) return true;
    return Game.cpu.getUsed() + (stats2.cpu || 0) <= this.getCpuSpendCeiling();
  }
  /**
   * Runs a callback and records cpu usage in memory.
   *
   * @param {string} id
   *   The id of the process in memory.
   * @param {object} stats
   *   Memory object to record cpu stats in.
   * @param {Function} callback
   *   Function to run while timing.
   */
  timeProcess(id, stats2, callback) {
    const previousRunTime = stats2.lastRun;
    stats2.lastRun = Game.time;
    const cpuUsage = timeCall("process:" + id, () => {
      stats2.parentId = this.parentProcessId;
      this.parentProcessId = id;
      callback();
      this.parentProcessId = stats2.parentId;
    });
    this.memory.process[id].cpu = (this.memory.process[id].cpu || cpuUsage) * 0.99 + cpuUsage * 0.01;
    if (previousRunTime === Game.time) {
      this.memory.process[id].lastCpu += cpuUsage;
    } else {
      this.memory.process[id].lastCpu = cpuUsage;
    }
  }
  /**
   * Makes sure some process stats are taken care of in persistent memory.
   *
   * @param {string} id
   *   The id of the process in memory.
   *
   * @return {object}
   *   Memory object allocated for this process' stats.
   */
  initializeProcessStats(id) {
    if (!this.memory.process[id]) {
      this.memory.process[id] = {
        lastRun: 0
      };
    }
    return this.memory.process[id];
  }
  /**
   * Decides whether a process is allowed to run based on current CPU usage.
   *
   * @param {object} stats
   *   Memory object allocated for this process' stats.
   * @param {object} options
   *   Options on how to run this process.
   *   @see Hivemind.prototype.runProcess()
   *
   * @return {boolean}
   *   Returns true if the process may run this tick.
   */
  isProcessAllowedToRun(stats2, options) {
    const interval = options.interval || 1;
    const priority = options.priority || PROCESS_PRIORITY_DEFAULT;
    if (interval === 0 || priority === PROCESS_PRIORITY_ALWAYS) return true;
    return this.hasIntervalPassed(interval, stats2.lastRun, priority);
  }
  /**
   * Checks if a given interval has passed, throttled by CPU usage.
   *
   * @param {number} interval
   *   Minimum tick interval to wait.
   * @param {number} startTime
   *   Game tick on which the interval started.
   * @param {number} priority
   *   Process priority used to map the current pressure to an interval multiplier.
   *
   * @return {boolean}
   *   True if the interval has passed and we have sufficient cpu resources.
   */
  hasIntervalPassed(interval, startTime, priority = PROCESS_PRIORITY_ALWAYS) {
    if (interval === 0) return Game.time !== startTime;
    if (Game.time - startTime < interval) return false;
    if (Game.time - startTime < interval * this.getThrottleMultiplier(priority)) return false;
    return true;
  }
  /**
   * Returns a multiplier for intervals based on CPU pressure and current Tick usage.
   *
   * @param {number} priority
   *   Process priority used by the pressure policy.
   *
   * @return {number}
   *   Multiplier of at least 1.
   */
  getThrottleMultiplier(priority = PROCESS_PRIORITY_DEFAULT) {
    let throttling = getProcessThrottleMultiplier(this.getCpuPressure(), priority);
    const minThrottle = getCpuBaselineLimit(Game.cpu.unlocked, Game.cpu.limit) / 2;
    const maxThrottle = Game.cpu.tickLimit;
    if (Game.cpu.getUsed() > minThrottle) {
      throttling /= 1 - (Game.cpu.getUsed() - minThrottle) / (maxThrottle - minThrottle);
    }
    return throttling;
  }
  /**
   * Creates or reuses an appropriate logger instance.
   *
   * @param {string} channel
   *   The name of the channel to get a logger for.
   * @param {string|null} roomName
   *   The name of the room to log this message for, or null if logging globally.
   *
   * @return {Logger}
   *   The requested logger instance.
   */
  log(channel, roomName) {
    const category = roomName || "global";
    if (!this.loggers[category]) this.loggers[category] = {};
    if (!this.loggers[category][channel]) this.loggers[category][channel] = new Logger(channel, roomName);
    return this.loggers[category][channel];
  }
  /**
   * Shows a list of processes run in a tick, sorted by CPU usage.
   */
  drawProcessDebug() {
    const processes = _.map(this.memory.process, (data, id) => ({
      id,
      lastRun: data.lastRun,
      lastCpu: data.lastCpu,
      parentId: data.parentId
    }));
    const filtered = _.filter(processes, (data) => data.lastCpu > 0.5);
    const processData = _.groupBy(_.sortByOrder(filtered, ["lastRun", "lastCpu"], ["desc", "desc"]), "parentId");
    const visual = new RoomVisual();
    let lineNumber = 0;
    const drawProcesses = function(parentId, indent) {
      _.each(processData[parentId], (data) => {
        visual.text(String(_.round(data.lastCpu, 2)), 5, lineNumber, { align: "right" });
        visual.text(data.id, 6 + indent, lineNumber, { align: "left" });
        if (data.lastRun !== Game.time) {
          visual.text(Game.time - data.lastRun + " Tick \u524D", 2, lineNumber, { align: "right", color: "#808080" });
        }
        lineNumber++;
        drawProcesses(data.id, indent + 1);
      });
    };
    drawProcesses("root", 0);
  }
};
var hivemind = new Hivemind();
var hivemind_default = hivemind;

// ../../screeps-bot/src/utils/map.ts
function handleMapArea(x, y, callback, range) {
  if (typeof range === "undefined") range = 1;
  for (let dx = -range; dx <= range; dx++) {
    if (x + dx < 0) continue;
    if (x + dx >= 50) continue;
    for (let dy = -range; dy <= range; dy++) {
      if (y + dy < 0) continue;
      if (y + dy >= 50) continue;
      if (callback(x + dx, y + dy) === false) return;
    }
  }
}

// ../../screeps-bot/src/room/planner/matrix-generator.ts
var RoomPlanMatrixGenerator = class {
  generate(roomName) {
    const wallMatrix = new PathFinder.CostMatrix();
    const exitMatrix = new PathFinder.CostMatrix();
    this.terrain = new Room.Terrain(roomName);
    this.prepareDistanceMatrixes(wallMatrix, exitMatrix);
    this.propagateDistanceValues(wallMatrix);
    this.propagateDistanceValues(exitMatrix);
    return [wallMatrix, exitMatrix];
  }
  /**
  	 * 初始化 wall 与 exit 距离矩阵：分别标记墙体及出口相邻信息。
   *
   * @param {PathFinder.CostMatrix} wallMatrix
   *   Matrix that will have a 1 next to every wall tile.
   * @param {PathFinder.CostMatrix} exitMatrix
   *   Matrix that will have a 1 at every exit tile.
   */
  prepareDistanceMatrixes(wallMatrix, exitMatrix) {
    for (let x = 0; x < 50; x++) {
      for (let y = 0; y < 50; y++) {
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) {
          wallMatrix.set(x, y, 255);
          exitMatrix.set(x, y, 255);
          continue;
        }
        if (x === 0 || x === 49 || y === 0 || y === 49) {
          exitMatrix.set(x, y, 1);
        }
        this.markWallAdjacentTiles(wallMatrix, x, y);
      }
    }
  }
  /**
  	 * 若格子邻接墙体，则将其值设为 1。
   *
   * @param {PathFinder.CostMatrix} matrix
   *   The matrix to modify.
   * @param {number} x
   *   x position of the tile in question.
   * @param {number} y
   *   y position of the tile in question.
   */
  markWallAdjacentTiles(matrix, x, y) {
    handleMapArea(x, y, (ax, ay) => {
      if (this.terrain.get(ax, ay) === TERRAIN_MASK_WALL) {
        matrix.set(x, y, 1);
        return false;
      }
      return true;
    });
  }
  /**
  	 * 尝试用到最近值为 1 的距离填充 CostMatrix 中所有 0 值。
   *
   * @param {PathFinder.CostMatrix} matrix
   *   The cost matrix to modify.
   */
  propagateDistanceValues(matrix) {
    let currentDistance = 1;
    let done = false;
    while (!done) {
      done = true;
      for (let x = 0; x < 50; x++) {
        for (let y = 0; y < 50; y++) {
          if (this.markDistanceTiles(matrix, currentDistance, x, y)) done = false;
        }
      }
      currentDistance++;
    }
  }
  /**
   * Sets a tile's value if it is 0 and has a tile value of distance adjacent.
   *
   * @param {PathFinder.CostMatrix} matrix
   *   The matrix to modify.
   * @param {number} distance
   *   Distance value to look for in adjacent tiles.
   * @param {number} x
   *   x position of the tile in question.
   * @param {number} y
   *   y position of the tile in question.
   *
   * @return {boolean}
   *   True if tile value was modified.
   */
  markDistanceTiles(matrix, distance2, x, y) {
    if (matrix.get(x, y) !== 0) return false;
    let modified = false;
    handleMapArea(x, y, (ax, ay) => {
      if (matrix.get(ax, ay) === distance2) {
        matrix.set(x, y, distance2 + 1);
        modified = true;
        return false;
      }
      return true;
    });
    return modified;
  }
};

// ../../screeps-bot/src/room/planner/backline-rampart-policy.ts
var BACKLINE_RAMPART_LOCATION = "rampart.backline";
var BACKLINE_ROAD_LOCATION = "road.backline";
var BACKLINE_MAX_GATE_SPACING = 10;
var MAX_BRIDGE_STEPS = 3;
var BRIDGE_COST_BUCKETS = 64;
var BACKLINE_BLOCKING_PLAN_TYPES = [
  "spawn",
  "extension",
  "tower",
  "storage",
  "terminal",
  "factory",
  "lab",
  "powerSpawn",
  "nuker",
  "observer",
  "link",
  "extractor",
  "wall",
  "harvester",
  "fastfiller.seat",
  "bay_center",
  "upgrader.0",
  "helper_parking"
];
var ROOM_WIDTH = 50;
var INTERIOR_MIN = 1;
var INTERIOR_MAX = 48;
function coordKey(x, y) {
  return x + ROOM_WIDTH * y;
}
function isInteriorTile(x, y) {
  return x >= INTERIOR_MIN && x <= INTERIOR_MAX && y >= INTERIOR_MIN && y <= INTERIOR_MAX;
}
function buildCoordSet(coords) {
  const set = /* @__PURE__ */ new Set();
  if (!coords) return set;
  for (const coord of coords) {
    set.add(coordKey(coord.x, coord.y));
  }
  return set;
}
function collectInteriorReachable(seeds, frontlineCoords, wallCoords, roadCoords, isTerrainWall) {
  const interior = /* @__PURE__ */ new Set();
  const queue = [];
  for (const seed of seeds) {
    if (!isInteriorTile(seed.x, seed.y)) continue;
    const key = coordKey(seed.x, seed.y);
    if (interior.has(key) || frontlineCoords.has(key) || wallCoords.has(key)) continue;
    interior.add(key);
    queue.push(key);
  }
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const cx = current % ROOM_WIDTH;
    const cy = Math.floor(current / ROOM_WIDTH);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!isInteriorTile(nx, ny)) continue;
        const nextKey = coordKey(nx, ny);
        if (interior.has(nextKey)) continue;
        if (frontlineCoords.has(nextKey) || wallCoords.has(nextKey)) continue;
        if (isTerrainWall(nx, ny) && !roadCoords.has(nextKey)) continue;
        interior.add(nextKey);
        queue.push(nextKey);
      }
    }
  }
  return interior;
}
function collectEnclosedPocketReachable(seed, frontlineCoords, wallCoords, roadCoords, isTerrainWall, existingInterior) {
  if (!isInteriorTile(seed.x, seed.y)) return null;
  const startKey = coordKey(seed.x, seed.y);
  if (existingInterior.has(startKey) || frontlineCoords.has(startKey) || wallCoords.has(startKey)) return null;
  if (isTerrainWall(seed.x, seed.y) && !roadCoords.has(startKey)) return null;
  const pocket = /* @__PURE__ */ new Set([startKey]);
  const queue = [startKey];
  for (let head = 0; head < queue.length; head++) {
    const current = queue[head];
    const cx = current % ROOM_WIDTH;
    const cy = Math.floor(current / ROOM_WIDTH);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!isInteriorTile(nx, ny)) {
          if (nx >= 0 && nx < ROOM_WIDTH && ny >= 0 && ny < ROOM_WIDTH && !isTerrainWall(nx, ny)) {
            return null;
          }
          continue;
        }
        const nextKey = coordKey(nx, ny);
        if (pocket.has(nextKey) || existingInterior.has(nextKey)) continue;
        if (frontlineCoords.has(nextKey) || wallCoords.has(nextKey)) continue;
        if (isTerrainWall(nx, ny) && !roadCoords.has(nextKey)) continue;
        pocket.add(nextKey);
        queue.push(nextKey);
      }
    }
  }
  return pocket;
}
function computeDistFromFrontline(frontlineRamparts) {
  const dist = new Uint8Array(ROOM_WIDTH * ROOM_WIDTH).fill(255);
  const queue = [];
  for (const pos of frontlineRamparts) {
    const key = coordKey(pos.x, pos.y);
    if (dist[key] === 0) continue;
    dist[key] = 0;
    queue.push(key);
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist[cur];
    if (d >= 3) continue;
    const cx = cur % ROOM_WIDTH;
    const cy = Math.floor(cur / ROOM_WIDTH);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!isInteriorTile(nx, ny)) continue;
        const nk = coordKey(nx, ny);
        if (dist[nk] <= d + 1) continue;
        dist[nk] = d + 1;
        queue.push(nk);
      }
    }
  }
  return dist;
}
function buildCoveredComponents(coveredCoords) {
  const compByKey = /* @__PURE__ */ new Map();
  const components = [];
  const sortedKeys = [...coveredCoords].sort((a, b) => a - b);
  for (const startKey of sortedKeys) {
    if (compByKey.has(startKey)) continue;
    const id = components.length;
    const comp = [startKey];
    compByKey.set(startKey, id);
    for (let head = 0; head < comp.length; head++) {
      const cur = comp[head];
      const cx = cur % ROOM_WIDTH;
      const cy = Math.floor(cur / ROOM_WIDTH);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (!isInteriorTile(nx, ny)) continue;
          const nk = coordKey(nx, ny);
          if (!coveredCoords.has(nk) || compByKey.has(nk)) continue;
          compByKey.set(nk, id);
          comp.push(nk);
        }
      }
    }
    components.push(comp);
  }
  return { components, compByKey };
}
function compareBridgeCandidates(a, b, preferRank) {
  if (a.len !== b.len) return a.len - b.len;
  if (a.cost !== b.cost) return a.cost - b.cost;
  if (preferRank) {
    const rankDiff = preferRank(a) - preferRank(b);
    if (rankDiff !== 0) return rankDiff;
  }
  return a.pathKey < b.pathKey ? -1 : a.pathKey > b.pathKey ? 1 : 0;
}
function findBestBridge(startKeys, isBridgeTile, isGoalNeighbor, getTileCost, preferRank) {
  if (startKeys.length === 0) return null;
  const bestRank = /* @__PURE__ */ new Map();
  const parentMap = /* @__PURE__ */ new Map();
  const originMap = /* @__PURE__ */ new Map();
  const buckets = Array.from({ length: BRIDGE_COST_BUCKETS }, () => []);
  for (const start of startKeys) {
    bestRank.set(start, 0);
    originMap.set(start, start);
    buckets[0].push(start);
  }
  const reconstructPath = (endKey) => {
    const path = [];
    let cur = endKey;
    while (cur !== void 0 && parentMap.has(cur)) {
      path.push(cur);
      cur = parentMap.get(cur);
    }
    path.reverse();
    return path;
  };
  let bestBridge = null;
  for (let bucketRank = 0; bucketRank < BRIDGE_COST_BUCKETS; bucketRank++) {
    const curSteps = Math.floor(bucketRank / 16);
    if (bestBridge && curSteps > bestBridge.len) break;
    const bucket = buckets[bucketRank];
    for (let i = 0; i < bucket.length; i++) {
      const cur = bucket[i];
      if (bestRank.get(cur) !== bucketRank) continue;
      const cx = cur % ROOM_WIDTH;
      const cy = Math.floor(cur / ROOM_WIDTH);
      const curCost = bucketRank % 16;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (!isInteriorTile(nx, ny)) continue;
          const nk = coordKey(nx, ny);
          if (curSteps >= 1 && isGoalNeighbor(nk)) {
            const path = reconstructPath(cur);
            const candidate = {
              path,
              len: curSteps,
              cost: curCost,
              startKey: originMap.get(cur),
              pathKey: path.join(",")
            };
            if (!bestBridge || compareBridgeCandidates(candidate, bestBridge, preferRank) < 0) {
              bestBridge = candidate;
            }
            continue;
          }
          if (curSteps >= MAX_BRIDGE_STEPS || !isBridgeTile(nk)) continue;
          const nextSteps = curSteps + 1;
          const nextCost = curCost + getTileCost(nk);
          const nextRank = nextSteps * 16 + nextCost;
          const prevRank = bestRank.get(nk);
          if (prevRank !== void 0 && prevRank <= nextRank) continue;
          bestRank.set(nk, nextRank);
          parentMap.set(nk, cur);
          originMap.set(nk, originMap.get(cur));
          buckets[nextRank].push(nk);
        }
      }
    }
  }
  return bestBridge;
}
function computeHopDistancesFromSafe(coveredCoords, safeInteriorSet) {
  const hopDist = /* @__PURE__ */ new Map();
  const queue = [];
  for (const key of coveredCoords) {
    const cx = key % ROOM_WIDTH;
    const cy = Math.floor(key / ROOM_WIDTH);
    let adjacentToSafe = false;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!isInteriorTile(nx, ny)) continue;
        if (safeInteriorSet.has(coordKey(nx, ny))) {
          adjacentToSafe = true;
          break;
        }
      }
      if (adjacentToSafe) break;
    }
    if (adjacentToSafe) {
      hopDist.set(key, 0);
      queue.push(key);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = hopDist.get(cur);
    const cx = cur % ROOM_WIDTH;
    const cy = Math.floor(cur / ROOM_WIDTH);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (!isInteriorTile(nx, ny)) continue;
        const nk = coordKey(nx, ny);
        if (!coveredCoords.has(nk) || hopDist.has(nk)) continue;
        hopDist.set(nk, d + 1);
        queue.push(nk);
      }
    }
  }
  return hopDist;
}
function collectBacklineRampartPositions(input) {
  const walkwayCoords = buildCoordSet(input.walkwayRamparts);
  const rampartCoords = buildCoordSet(input.ramparts);
  const frontlineRamparts = [];
  const frontlineCoords = /* @__PURE__ */ new Set();
  for (const pos of input.ramparts) {
    const key = coordKey(pos.x, pos.y);
    if (walkwayCoords.has(key) || frontlineCoords.has(key)) continue;
    frontlineCoords.add(key);
    frontlineRamparts.push({ x: pos.x, y: pos.y });
  }
  if (frontlineRamparts.length === 0) return [];
  const fallbackSeeds = input.fallbackInteriorSeeds ?? [];
  if (input.safePositions.length === 0 && fallbackSeeds.length === 0) return [];
  const wallCoords = buildCoordSet(input.walls);
  const roadCoords = buildCoordSet(input.roads);
  const blockedCoords = buildCoordSet(input.blockedTiles);
  const safeSet = buildCoordSet(input.safePositions);
  let interior;
  if (input.safePositions.length > 0) {
    interior = collectInteriorReachable(input.safePositions, frontlineCoords, wallCoords, roadCoords, input.isTerrainWall);
    for (const seed of fallbackSeeds) {
      const pocket = collectEnclosedPocketReachable(seed, frontlineCoords, wallCoords, roadCoords, input.isTerrainWall, interior);
      if (!pocket) continue;
      for (const key of pocket) {
        interior.add(key);
      }
    }
  } else {
    interior = collectInteriorReachable(fallbackSeeds, frontlineCoords, wallCoords, roadCoords, input.isTerrainWall);
  }
  const interiorWithSafe = input.safePositions.length > 4 ? collectInteriorReachable(input.safePositions, frontlineCoords, wallCoords, roadCoords, input.isTerrainWall) : null;
  const distFromFrontline = computeDistFromFrontline(frontlineRamparts);
  const isCandidate = (x, y) => {
    if (!isInteriorTile(x, y)) return false;
    const key = coordKey(x, y);
    if (!interior.has(key)) return false;
    if (input.isTerrainWall(x, y)) return false;
    if (rampartCoords.has(key) || walkwayCoords.has(key) || wallCoords.has(key) || blockedCoords.has(key)) return false;
    return true;
  };
  const selectedCoords = /* @__PURE__ */ new Set();
  const coveredCoords = new Set(walkwayCoords);
  const result = [];
  const addBackline = (x, y) => {
    const key = coordKey(x, y);
    if (selectedCoords.has(key)) return;
    selectedCoords.add(key);
    coveredCoords.add(key);
    result.push({ x, y });
  };
  for (const front of frontlineRamparts) {
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        if (dx === 0 && dy === 0) continue;
        const nx = front.x + dx;
        const ny = front.y + dy;
        if (!isCandidate(nx, ny)) continue;
        addBackline(nx, ny);
      }
    }
  }
  for (const front of frontlineRamparts) {
    let hasNearbyCover = false;
    let fallback = null;
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const range = Math.max(Math.abs(dx), Math.abs(dy));
        if (range === 0) continue;
        const nx = front.x + dx;
        const ny = front.y + dy;
        if (!isInteriorTile(nx, ny)) continue;
        const key = coordKey(nx, ny);
        if (coveredCoords.has(key)) {
          hasNearbyCover = true;
          break;
        }
        if (!isCandidate(nx, ny)) continue;
        if (!fallback || range < fallback.range || range === fallback.range && (nx < fallback.x || nx === fallback.x && ny < fallback.y)) {
          fallback = { x: nx, y: ny, range };
        }
      }
      if (hasNearbyCover) break;
    }
    if (!hasNearbyCover && fallback) {
      addBackline(fallback.x, fallback.y);
    }
  }
  const isSafeInterior = (x, y) => {
    if (!isCandidate(x, y)) return false;
    const key = coordKey(x, y);
    if (selectedCoords.has(key)) return false;
    if (distFromFrontline[key] < 3) return false;
    if (interiorWithSafe && interiorWithSafe.has(key) && !safeSet.has(key)) return false;
    return true;
  };
  const safeInteriorSet = /* @__PURE__ */ new Set();
  for (const key of interior) {
    const x = key % ROOM_WIDTH;
    const y = Math.floor(key / ROOM_WIDTH);
    if (isSafeInterior(x, y)) safeInteriorSet.add(key);
  }
  const isBridgeTile = (key) => {
    if (coveredCoords.has(key) || safeInteriorSet.has(key)) return false;
    if (distFromFrontline[key] > 3) return false;
    return isCandidate(key % ROOM_WIDTH, Math.floor(key / ROOM_WIDTH));
  };
  const getTileCost = (key) => {
    if (roadCoords.has(key)) return 1;
    if (input.isTerrainSwamp?.(key % ROOM_WIDTH, Math.floor(key / ROOM_WIDTH))) return 4;
    return 2;
  };
  const maxStitchIterations = coveredCoords.size + 16;
  for (let iter = 0; iter < maxStitchIterations; iter++) {
    const { components, compByKey } = buildCoveredComponents(coveredCoords);
    if (components.length <= 1) break;
    let bestStitch = null;
    for (let compId = 0; compId < components.length; compId++) {
      const bridge = findBestBridge(
        components[compId],
        isBridgeTile,
        (nk) => coveredCoords.has(nk) && compByKey.get(nk) !== compId,
        getTileCost
      );
      if (bridge && (!bestStitch || compareBridgeCandidates(bridge, bestStitch) < 0)) {
        bestStitch = bridge;
      }
    }
    if (!bestStitch) break;
    for (const key of bestStitch.path) {
      addBackline(key % ROOM_WIDTH, Math.floor(key / ROOM_WIDTH));
    }
  }
  if (safeInteriorSet.size > 0) {
    const { components } = buildCoveredComponents(coveredCoords);
    const initialHops = computeHopDistancesFromSafe(coveredCoords, safeInteriorSet);
    for (const comp of components) {
      if (comp.some((key) => initialHops.has(key))) continue;
      let sumX = 0;
      let sumY = 0;
      for (const key of comp) {
        sumX += key % ROOM_WIDTH;
        sumY += Math.floor(key / ROOM_WIDTH);
      }
      const avgX = sumX / comp.length;
      const avgY = sumY / comp.length;
      const sortedComp = [...comp].sort((a, b) => {
        const da = Math.abs(a % ROOM_WIDTH - avgX) + Math.abs(Math.floor(a / ROOM_WIDTH) - avgY);
        const db = Math.abs(b % ROOM_WIDTH - avgX) + Math.abs(Math.floor(b / ROOM_WIDTH) - avgY);
        return da - db || a - b;
      });
      const gate = findBestBridge(
        sortedComp,
        isBridgeTile,
        (nk) => safeInteriorSet.has(nk),
        getTileCost,
        (candidate) => Math.abs(candidate.startKey % ROOM_WIDTH - avgX) + Math.abs(Math.floor(candidate.startKey / ROOM_WIDTH) - avgY)
      );
      if (!gate) continue;
      for (const key of gate.path) {
        addBackline(key % ROOM_WIDTH, Math.floor(key / ROOM_WIDTH));
      }
    }
    const maxGateIterations = coveredCoords.size + 16;
    for (let iter = 0; iter < maxGateIterations; iter++) {
      const hops = computeHopDistancesFromSafe(coveredCoords, safeInteriorSet);
      let maxHop = 0;
      const overLimitTiles = [];
      for (const [key, d] of hops) {
        if (d > maxHop) maxHop = d;
        if (d > BACKLINE_MAX_GATE_SPACING) overLimitTiles.push(key);
      }
      if (overLimitTiles.length === 0) break;
      const targetHop = Math.min(maxHop, BACKLINE_MAX_GATE_SPACING * 2);
      overLimitTiles.sort((a, b) => Math.abs(hops.get(a) - targetHop) - Math.abs(hops.get(b) - targetHop) || a - b);
      const gate = findBestBridge(
        overLimitTiles,
        isBridgeTile,
        (nk) => safeInteriorSet.has(nk),
        getTileCost,
        (candidate) => Math.abs((hops.get(candidate.startKey) ?? targetHop) - targetHop)
      );
      if (!gate || gate.path.length === 0) break;
      for (const key of gate.path) {
        addBackline(key % ROOM_WIDTH, Math.floor(key / ROOM_WIDTH));
      }
    }
  }
  return result;
}
function collectBacklineRoadPositions(input) {
  const existingRoadSet = buildCoordSet(input.existingRoads);
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const pos of input.backlineRamparts) {
    const key = coordKey(pos.x, pos.y);
    if (seen.has(key) || existingRoadSet.has(key)) continue;
    if (!input.constructRoadsUnderRamparts && !input.isTerrainSwamp(pos.x, pos.y)) continue;
    seen.add(key);
    result.push({ x: pos.x, y: pos.y });
  }
  return result;
}

// ../../screeps-bot/src/utils/persistence/cache.ts
var heapCache = {};
var cache = {
  /**
   * 在 Heap 中按 tick 缓存任意数据。
   *
   * @param {string} cacheKey
   *   Name of the requested cache bin.
   * @param {number} maxAge
   *   Maximum age of cached data in ticks.
   * @param {function} generateCallback
   *   Callback to generate the cached data.
   *
   * @return {Object}
   *   The requested cache object.
   */
  inHeap(cacheKey, maxAge, generateCallback) {
    return cache.inObject(heapCache, cacheKey, maxAge, generateCallback);
  },
  fromHeap(cacheKey, allowExpired) {
    return cache.fromObject(heapCache, cacheKey, allowExpired);
  },
  /**
   * 在持久化 Memory 中按 tick 缓存任意数据。
   *
   * @param {string} cacheKey
   *   Name of the requested cache bin.
   * @param {number} maxAge
   *   Maximum age of cached data in ticks.
   * @param {function} generateCallback
   *   Callback to generate the cached data.
   *
   * @return {Object}
   *   The requested cache object.
   */
  inMemory(cacheKey, maxAge, generateCallback) {
    return cache.inObject(Memory, cacheKey, maxAge, generateCallback);
  },
  fromMemory(cacheKey, allowExpired) {
    return cache.fromObject(Memory, cacheKey, allowExpired);
  },
  /**
   * 在对象附着的 Heap 缓存中按 tick 缓存任意数据。
   *
   * @param {object} o
   *   The object the data is attached to.
   * @param {string} cacheKey
   *   Name of the requested cache bin.
   * @param {number} maxAge
   *   Maximum age of cached data in ticks.
   * @param {function} generateCallback
   *   Callback to generate the cached data.
   *
   * @return {Object}
   *   The requested cache object.
   */
  inObject(o, cacheKey, maxAge, generateCallback) {
    if (!o._cache) o._cache = {};
    if (!o._cache[cacheKey] || hivemind_default.hasIntervalPassed(maxAge, o._cache[cacheKey].created)) {
      const data = generateCallback ? generateCallback(o._cache[cacheKey]) : {};
      o._cache[cacheKey] = {
        data,
        maxAge,
        created: Game.time
      };
    }
    return o._cache[cacheKey].data;
  },
  fromObject(o, cacheKey, allowExpired) {
    if (!o._cache) return null;
    if (!o._cache[cacheKey]) return null;
    if (!allowExpired && hivemind_default.hasIntervalPassed(o._cache[cacheKey].maxAge, o._cache[cacheKey].created)) return null;
    return o._cache[cacheKey].data;
  },
  /**
   * 清理过期的缓存条目。
   *
   * @param {object} o
   *   The object to collect garbage on. If not given, the general heap cache is
   *   garbage collected.
   */
  collectGarbage(o) {
    if (!o) o = heapCache;
    for (const key in o._cache || {}) {
      if (Game.time - o._cache[key].created < 2 * o._cache[key].maxAge) continue;
      delete o._cache[key];
    }
  },
  /**
   * 强制删除缓存条目。
   *
   * @param {object} o
   *   The object to remove cache data from. If not given, the general heap
   *   cache is used.
   * @param {string} key
   *   Cache key to remove data from.
   */
  removeEntry(o, key) {
    if (!o) o = heapCache;
    if (!o._cache) return;
    delete o._cache[key];
  },
  removeFromHeap(key) {
    cache.removeEntry(heapCache, key);
  },
  /** 删除键满足条件的全部 Heap 缓存条目（例如某房的各派生寻路矩阵）。 */
  removeFromHeapWhere(predicate) {
    const entries = heapCache._cache;
    if (!entries) return;
    for (const key of Object.keys(entries)) {
      if (predicate(key)) delete entries[key];
    }
  }
};
var cache_default = cache;

// ../../screeps-bot/src/utils/container.ts
var Container = class {
  constructor() {
    this.services = {};
    this.constructors = {};
  }
  get(key) {
    if (this.services[key]) return this.services[key];
    if (!this.constructors[key]) throw 'Invalid service "' + key + '" requested';
    const instance = this.constructors[key](this);
    this.services[key] = instance;
    return instance;
  }
  set(key, generator) {
    this.constructors[key] = generator;
    delete this.services[key];
  }
};
var container = new Container();
global.container = container;
var container_default = container;

// ../../screeps-bot/src/utils/persistence/serialization.ts
var xOffsets = {
  [TOP]: 0,
  [TOP_RIGHT]: 1,
  [RIGHT]: 1,
  [BOTTOM_RIGHT]: 1,
  [BOTTOM]: 0,
  [BOTTOM_LEFT]: -1,
  [LEFT]: -1,
  [TOP_LEFT]: -1
};
var yOffsets = {
  [TOP]: -1,
  [TOP_RIGHT]: -1,
  [RIGHT]: 0,
  [BOTTOM_RIGHT]: 1,
  [BOTTOM]: 1,
  [BOTTOM_LEFT]: 1,
  [LEFT]: 0,
  [TOP_LEFT]: -1
};
var directions = {
  [-1]: {
    [-1]: TOP_LEFT,
    0: TOP,
    1: TOP_RIGHT
  },
  0: {
    [-1]: LEFT,
    0: null,
    1: RIGHT
  },
  1: {
    [-1]: BOTTOM_LEFT,
    0: BOTTOM,
    1: BOTTOM_RIGHT
  }
};
function encodePosition(position) {
  return position.roomName + "@" + position.x + "x" + position.y;
}
function decodePosition(position) {
  if (!position) return null;
  const parts = /^(.*)@(\d*)x(\d*)$/.exec(position);
  if (parts && parts.length > 0) {
    return new RoomPosition(Number.parseInt(parts[2]), Number.parseInt(parts[3]), parts[1]);
  }
  return null;
}
function serializeCoords(x, y, roomName) {
  const coords = x + 50 * y;
  if (!roomName) return coords;
  return [coords, roomName];
}
function deserializeCoords(coords) {
  if (typeof coords === "string") {
    const pos = decodePosition(coords);
    return { x: pos.x, y: pos.y };
  }
  if (typeof coords === "number") {
    const x2 = coords % 50;
    const y2 = Math.floor(coords / 50);
    return { x: x2, y: y2 };
  }
  const x = coords[0] % 50;
  const y = Math.floor(coords[0] / 50);
  return { x, y };
}

// ../../screeps-bot/src/enemy-strength.ts
var ENEMY_STRENGTH_NONE = 0;

// ../../screeps-bot/src/empire/intershard/passport-policy.ts
var INTERSHARD_PASSPORT_MAX_AGE_TICKS = CREEP_LIFE_TIME;
var INTERSHARD_PASSPORT_MAX_BYTES = 16 * 1024;

// ../../screeps-bot/src/empire/trade/trade-market-policy.ts
var MARKET_ORDER_PRICE_TOLERANCE = 1e-3 + 1e-9;

// ../../screeps-bot/src/utils/pathing/threat-zone-policy.ts
var THREAT_ZONE_MOVE_MARGIN = 3;
var RANGED_THREAT_RANGE = 3;
var MELEE_THREAT_RANGE = 1;
var NO_THREAT = 255;
var COMBAT_OUTER_FLOOD_MIN_COST = 150;
var COMBAT_OUTER_FLOOD_MAX_COST = 250;
function getThreatRange(parts) {
  if (parts.rangedAttack > 0) return RANGED_THREAT_RANGE;
  if (parts.attack > 0) return MELEE_THREAT_RANGE;
  return null;
}
function computeThreatSteps(input) {
  const threat = new Uint8Array(2500).fill(NO_THREAT);
  const steps = new Int16Array(2500);
  for (const source of input.sources) {
    if (!isInRoom(source.x, source.y)) continue;
    steps.fill(-1);
    const start = source.x * 50 + source.y;
    const queue = [start];
    steps[start] = 0;
    for (let head = 0; head < queue.length; head++) {
      const index = queue[head];
      const x = Math.floor(index / 50);
      const y = index % 50;
      markRange(threat, input, x, y, source.range, steps[index]);
      if (steps[index] >= input.maxSteps) continue;
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const nx = x + dx;
          const ny = y + dy;
          if (!isInRoom(nx, ny)) continue;
          const next = nx * 50 + ny;
          if (steps[next] >= 0) continue;
          if (!input.isWalkable(nx, ny)) continue;
          steps[next] = steps[index] + 1;
          queue.push(next);
        }
      }
    }
  }
  return threat;
}
function markRange(threat, input, x, y, range, step) {
  for (let dx = -range; dx <= range; dx++) {
    for (let dy = -range; dy <= range; dy++) {
      const nx = x + dx;
      const ny = y + dy;
      if (!isInRoom(nx, ny)) continue;
      if (input.isShielded(nx, ny)) continue;
      const index = nx * 50 + ny;
      if (threat[index] > step) threat[index] = step;
    }
  }
}
function isInRoom(x, y) {
  return x >= 0 && x <= 49 && y >= 0 && y <= 49;
}
function isOutsideThreat(threatSteps, margin) {
  return threatSteps > margin;
}
function shouldBlockThreatZone(input) {
  return Boolean(input.singleRoom && !input.allowThreatZone);
}
function getCombatDangerTileCost(baseValue, blockDangerousTiles, inThreatZone) {
  const weighted = 5 * baseValue + 25;
  if (!blockDangerousTiles) return weighted;
  if (inThreatZone) return 255;
  return Math.min(COMBAT_OUTER_FLOOD_MAX_COST, Math.max(COMBAT_OUTER_FLOOD_MIN_COST, weighted));
}

// ../../screeps-bot/src/empire/missions/aid-supply-policy.ts
var AID_T3_MULE_CARRY_PARTS = 40;
var AID_T3_MULE_MOVE_PARTS = 10;
var AID_T3_MULE_XKH2O_MINERAL = AID_T3_MULE_CARRY_PARTS * 30;
var AID_T3_MULE_XZHO2_MINERAL = AID_T3_MULE_MOVE_PARTS * 30;
var AID_T3_ARMORED_MULE_TOUGH_PARTS = 4;
var AID_T3_ARMORED_MULE_CARRY_PARTS = 32;
var AID_T3_ARMORED_MULE_HEAL_PARTS = 4;
var AID_T3_ARMORED_MULE_MOVE_PARTS = 10;
var AID_T3_ARMORED_MULE_XGHO2_MINERAL = AID_T3_ARMORED_MULE_TOUGH_PARTS * 30;
var AID_T3_ARMORED_MULE_XKH2O_MINERAL = AID_T3_ARMORED_MULE_CARRY_PARTS * 30;
var AID_T3_ARMORED_MULE_XLHO2_MINERAL = AID_T3_ARMORED_MULE_HEAL_PARTS * 30;
var AID_T3_ARMORED_MULE_XZHO2_MINERAL = AID_T3_ARMORED_MULE_MOVE_PARTS * 30;

// ../../screeps-bot/src/empire/intershard/intershard-policy.ts
function selectPrimaryShard(candidates) {
  if (!candidates.length) return null;
  let best = candidates[0];
  for (const candidate of candidates) {
    if (candidate.ownedRooms > best.ownedRooms || candidate.ownedRooms === best.ownedRooms && candidate.shardName < best.shardName) {
      best = candidate;
    }
  }
  return best.shardName;
}

// ../../screeps-bot/src/intershard.ts
var interShard = {
  _dirty: false,
  /**
   * Gets the memory object for the current shard.
   *
   * @return {object}
   *   This shard's inter-shard memory.
   */
  getLocalMemory() {
    if (typeof InterShardMemory === "undefined") {
      if (!Memory.interShardReplacement) Memory.interShardReplacement = {};
      this._memory = Memory.interShardReplacement;
      return this._memory;
    }
    if (!this._memory || Game.time !== this._memoryAge) {
      this._memory = JSON.parse(InterShardMemory.getLocal()) || {};
      this._memoryAge = Game.time;
      this._dirty = false;
    }
    return this._memory;
  },
  /**
   * 标记本 tick 本地 ISM 已改，等 tick 末 `flushLocalMemory` 一次性序列化。
   * 通行证等可能同 tick 多次写的路径用这个，避免每次 JSON.stringify 整份 ISM。
   */
  markDirty() {
    this._dirty = true;
  },
  /**
   * Writes the memory object for the current shard.
   *
   * This should only be called at the end of the current tick when no more
   * changes are expected. 也会清掉 dirty 标记。
   */
  writeLocalMemory() {
    if (!this._memory) return;
    this._dirty = false;
    if (typeof InterShardMemory === "undefined") return;
    InterShardMemory.setLocal(JSON.stringify(this._memory));
  },
  /**
   * 若本 tick 有 markDirty，则落盘本地 ISM。由 BotKernel.finishTick 调用，
   * 保证通行证签发等路径不依赖 InterShardProcess（interval 100）代写。
   */
  flushLocalMemory() {
    if (!this._dirty) return;
    this.writeLocalMemory();
  },
  /**
   * Gets the memory object for another shard.
   *
   * @param {String} shardName
   *   The name of the shard for which memory is requested.
   *
   * @return {object}
   *   The shard's inter-shard memory.
   */
  getRemoteMemory(shardName) {
    if (typeof InterShardMemory === "undefined") return {};
    return JSON.parse(InterShardMemory.getRemote(shardName)) || {};
  },
  /**
   * Registers a portal in intershard memory.
   *
   * @param {StructurePortal} portal
   *   The portal to register.
   */
  registerPortal(portal) {
    if (!("shard" in portal.destination)) return;
    const memory = this.getLocalMemory();
    const targetShard = portal.destination.shard;
    if (!memory.portals) memory.portals = {};
    if (!memory.portals[targetShard]) memory.portals[targetShard] = {};
    const pos = encodePosition(portal.pos);
    if (!memory.portals[targetShard][pos]) {
      memory.portals[targetShard][pos] = {};
    }
    memory.portals[targetShard][pos].dest = portal.destination.room;
    this.writeLocalMemory();
  },
  getAccountShardMemory(shard) {
    if (shard === Game.shard.name) return this.getLocalMemory();
    return cache_default.inHeap(`intershard:account:${shard}`, 1, () => this.getRemoteMemory(shard));
  },
  getTotalOwnedRooms() {
    const limits = Game.cpu.shardLimits ?? { [Game.shard.name]: Game.cpu.limit };
    return Object.keys(limits).reduce((total, name) => {
      const owned = name === Game.shard.name ? Game.myRooms.length : this.getAccountShardMemory(name).info?.ownedRooms ?? 0;
      return total + owned;
    }, 0);
  },
  /**
   * 判断当前 shard 是否当选主 shard。
   * 部分账号级动作只应由主 shard 执行，
   * 避免多个 shard 用各自的视野重复操作同一份账户资源。
   */
  isPrimaryShard() {
    return cache_default.inHeap("intershard:primaryShard", 1, () => {
      const candidates = [{ shardName: Game.shard.name, ownedRooms: Game.myRooms.length }];
      this.collectShardElectionCandidates(candidates, this.getLocalMemory());
      return selectPrimaryShard(candidates) === Game.shard.name;
    });
  },
  /** 沿 portals 邻接递归收集候选 shard，用各 shard 自报的已建房数参与选主。 */
  collectShardElectionCandidates(candidates, memory) {
    if (!memory.portals) return;
    for (const shardName of _.keys(memory.portals)) {
      if (candidates.some((candidate) => candidate.shardName === shardName)) continue;
      const shardMemory = this.getRemoteMemory(shardName);
      candidates.push({ shardName, ownedRooms: shardMemory.info?.ownedRooms || 0 });
      this.collectShardElectionCandidates(candidates, shardMemory);
    }
  }
};
var intershard_default = interShard;
global.interShard = interShard;

// ../../screeps-bot/src/empire/reactor/reactor-policy.ts
function estimateReactorThorium(thorium, lastUpdate, currentTick) {
  return Math.max(0, thorium - Math.max(0, currentTick - lastUpdate));
}

// ../../screeps-bot/src/utils/pathing/rampart-travel-policy.ts
function isForeignPrivateRampart(structure) {
  return structure.structureType === "rampart" && !structure.my && !structure.isPublic;
}

// ../../screeps-bot/src/utils/pathing/mined-room-policy.ts
function hasActiveMiningOperation(roomName, operations) {
  const operation = operations?.["mine:" + roomName];
  return Boolean(operation && !operation.shouldTerminate);
}
function isRoomActivelyMined(roomName, state) {
  return (state.remoteHarvestingRooms || []).includes(roomName) || hasActiveMiningOperation(roomName, state.operations);
}
function parseMiningLocationCoord(location, roomName) {
  if (typeof location !== "string") {
    return location.x >= 0 && location.x <= 49 && location.y >= 0 && location.y <= 49 ? { x: location.x, y: location.y } : null;
  }
  const match = /^(?:(.+)@)?(\d+)x(\d+)$/.exec(location);
  if (!match) return null;
  if (match[1] && match[1] !== roomName) return null;
  const x = Number.parseInt(match[2], 10);
  const y = Number.parseInt(match[3], 10);
  if (x < 0 || x > 49 || y < 0 || y > 49) return null;
  return { x, y };
}
function getGuardedKeeperResources(input) {
  const allResources = [...input.sources, ...input.minerals];
  if (!isRoomActivelyMined(input.roomName, input.state)) {
    return allResources;
  }
  let activeLocations;
  if (input.miningLocations !== void 0) {
    activeLocations = input.miningLocations;
  } else {
    const operationStatus = input.state.operations?.["mine:" + input.roomName]?.status;
    const statusKeys = operationStatus ? Object.keys(operationStatus) : [];
    activeLocations = statusKeys.length > 0 ? statusKeys : input.sources;
  }
  const minedTileKeys = /* @__PURE__ */ new Set();
  for (const location of activeLocations) {
    const coord = parseMiningLocationCoord(location, input.roomName);
    if (coord) minedTileKeys.add(coord.x * 50 + coord.y);
  }
  return allResources.filter((resource) => !minedTileKeys.has(resource.x * 50 + resource.y));
}
function isInKeeperResourceDangerZone(tile, resources, keeperLairs) {
  for (const resource of resources) {
    if (Math.max(Math.abs(tile.x - resource.x), Math.abs(tile.y - resource.y)) <= 4) {
      return true;
    }
    for (const lair of keeperLairs) {
      if (Math.max(Math.abs(lair.x - resource.x), Math.abs(lair.y - resource.y)) > 7) continue;
      if (Math.max(Math.abs(tile.x - lair.x), Math.abs(tile.y - lair.y)) <= 3) {
        return true;
      }
    }
  }
  return false;
}
function filterUnlockedEndangeredTiles(input) {
  if (input.endangered.length === 0) return [];
  const guardedKeys = new Set(input.guardedResources.map((res) => res.x * 50 + res.y));
  const unlockedResources = input.allResources.filter((res) => !guardedKeys.has(res.x * 50 + res.y));
  if (unlockedResources.length === 0) return [...input.endangered];
  return input.endangered.filter((tile) => {
    if (isInKeeperResourceDangerZone(tile, input.guardedResources, input.keeperLairs)) {
      return true;
    }
    return !isInKeeperResourceDangerZone(tile, unlockedResources, input.keeperLairs);
  });
}

// ../../screeps-bot/src/creep/traffic-work-position-policy.ts
var FASTFILLER_SEAT_TRAVEL_COST = 20;
function seatPenaltyCost(currentCost) {
  return Math.max(currentCost, FASTFILLER_SEAT_TRAVEL_COST);
}

// ../../screeps-bot/src/utils/system/npc-threat-policy.ts
function isInertStrongholdRemnant(input) {
  if (input.ownerUsername !== "Invader" || input.roomHasInvaderCore) return false;
  return input.roomHasInvaderStructures || input.outlivesNormalCreep === true;
}

// ../../screeps-bot/src/utils/system/npc-threat.ts
function getInvaderPresence(room) {
  return cache_default.inObject(room, "invaderPresence", 1, () => {
    const roomHasInvaderCore = (room.structuresByType[STRUCTURE_INVADER_CORE] || []).length > 0;
    const roomHasInvaderStructures = room.find(FIND_HOSTILE_STRUCTURES).some((structure) => structure.owner?.username === "Invader" && structure.structureType !== STRUCTURE_INVADER_CORE);
    return { roomHasInvaderCore, roomHasInvaderStructures };
  });
}
function isInertStrongholdCreep(room, creep) {
  return isInertStrongholdRemnant({ ownerUsername: creep.owner.username, outlivesNormalCreep: outlivesNormalCreep(creep), ...getInvaderPresence(room) });
}
function outlivesNormalCreep(creep) {
  return (creep.ticksToLive ?? 0) > CREEP_LIFE_TIME;
}

// ../../screeps-bot/src/utils/pathing/cost-matrix-refresh-policy.ts
function hasPathingDestruction(events, destroyedEvent, obstacleTypes) {
  return events.some((entry) => {
    if (entry.event !== destroyedEvent) return false;
    const type = entry.data?.type ?? "";
    return type === "rampart" || obstacleTypes.includes(type);
  });
}
function isCostMatrixCacheKeyOf(key, roomName) {
  const prefix = "costMatrix:" + roomName;
  return key === prefix || key.startsWith(prefix + ":");
}
function shouldCheckPathingDestruction(input) {
  return Boolean(input.isDemolishTarget || input.isOwnedRoom || input.isAssaultTarget);
}
function isStaleRampartObstacleTile(input) {
  return input.matrixCost >= 255 && !input.hasBlockingStructure && !input.hasBlockingSite;
}
function selectStaleBlockingCoords(coords, getCost) {
  return coords.filter((coord) => getCost(coord.x, coord.y) < 255);
}
function selectClearedBlockingCoords(input) {
  const currentKeys = new Set(input.currentCoords.map((coord) => `${coord.x},${coord.y}`));
  return input.previousCoords.filter((coord) => !currentKeys.has(`${coord.x},${coord.y}`) && input.getCost(coord.x, coord.y) >= 255 && !input.isTerrainWall(coord.x, coord.y));
}
function hasCostPositionsChanged(previous, next) {
  if (!previous) return true;
  return previous[0] !== next[0] || previous[1] !== next[1] || previous[2] !== next[2];
}
function isRuntimeBlockedTileActive(expiresAt, now) {
  return expiresAt !== void 0 && now < expiresAt;
}

// ../../screeps-bot/src/utils/pathing/keeper-avoidance-policy.ts
var KEEPER_LIVE_DANGER_RANGE = 4;
var LOOT_KEEPER_SAFE_RANGE = 5;
var LOOT_KEEPER_SPAWN_LEAD = 50;
var MINING_KEEPER_SPAWN_LEAD = 20;
var KEEPER_RANGED_DANGER_TILE_COST = 60;
function isKeeperLairImminent(lair, spawnLead = MINING_KEEPER_SPAWN_LEAD) {
  return typeof lair.ticksToSpawn === "number" && lair.ticksToSpawn <= spawnLead;
}
function getLootKeeperDangerPoints(lairs, keepers) {
  return [...lairs.filter((lair) => lair.ticksToSpawn === void 0 || lair.ticksToSpawn <= LOOT_KEEPER_SPAWN_LEAD).map(({ x, y }) => ({ x, y })), ...keepers.map(({ x, y }) => ({ x, y }))];
}
function shouldUnmaskEndangeredTiles(input) {
  return Boolean(input.allowDanger || input.allowDangerPaths || input.avoidKeepers && input.hasVision);
}
function resolveSourceKeeperTileCost(distanceToKeeper, allowDangerPaths, existingCost) {
  if (existingCost >= 255) return existingCost;
  if (!allowDangerPaths || distanceToKeeper <= 1) return 255;
  return Math.max(existingCost, KEEPER_RANGED_DANGER_TILE_COST);
}

// ../../screeps-bot/src/utils/pathing/cost-matrix-policy.ts
function encodeCostMatrixOptionsMask(options, context) {
  const opts = options ?? {};
  const unmaskDanger = shouldUnmaskEndangeredTiles({
    allowDanger: opts.allowDanger,
    allowDangerPaths: opts.allowDangerPaths,
    avoidKeepers: opts.avoidKeepers,
    hasVision: context.hasVision
  });
  let mask = 0;
  if (unmaskDanger) mask |= 1 << 0;
  if (opts.singleRoom && context.segmentReady) mask |= 1 << 1;
  if (opts.isQuad) mask |= 1 << 2;
  if (opts.ignoreMilitary) mask |= 1 << 3;
  if (opts.allowDanger) mask |= 1 << 4;
  if (opts.allowDangerPaths) mask |= 1 << 5;
  if (opts.allowThreatZone) mask |= 1 << 6;
  if (opts.avoidKeepers && context.hasVision) mask |= 1 << 7;
  if (opts.avoidFrontlineRamparts && context.hasVision) mask |= 1 << 8;
  if (context.segmentReady) mask |= 1 << 9;
  return mask;
}
function shouldCloneForSourceKeepers(input) {
  if (input.allowDanger || input.ignoreMilitary) return false;
  return input.sourceKeeperCount > 0 || (input.respawningLairCount ?? 0) > 0;
}
function shouldClearStaleLiveBlocking(input) {
  return !input.avoidKeepers && !input.isQuad && !input.blocksThreatZone;
}

// ../../screeps-bot/src/room/defense-focus-policy.ts
function distance(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
function isInsideDefenseFocus(focus, point) {
  return distance(focus.anchor, point) <= focus.range;
}

// ../../screeps-bot/src/empire/remote-mining/remote-path-blocker-policy.ts
function isTemporaryUndismantlablePathBlocker(structure) {
  return structure.structureType === "constructedWall" && typeof structure.hits === "undefined";
}

// ../../screeps-bot/src/utils/pathing/keeper-avoidance.ts
function getKeeperAvoidancePoints(room) {
  return getLootKeeperDangerPoints(
    (room.structuresByType[STRUCTURE_KEEPER_LAIR] || []).map((lair) => ({ x: lair.pos.x, y: lair.pos.y, ticksToSpawn: lair.ticksToSpawn })),
    (room.enemyCreeps["Source Keeper"] || []).map((keeper) => keeper.pos)
  );
}

// ../../screeps-bot/src/utils/pathing/cost-matrix.ts
var tickDerivedTick = -1;
var tickDerivedMatrices = /* @__PURE__ */ new Map();
var tickLiveOverlays = /* @__PURE__ */ new Map();
var roomCacheVersions = /* @__PURE__ */ new Map();
var runtimeBlockedTiles = /* @__PURE__ */ new Map();
var lastLiveBlockingCoords = /* @__PURE__ */ new Map();
var recentlyClearedBlockingCoords = /* @__PURE__ */ new Map();
function getActiveRuntimeBlockedTiles(roomName) {
  const map = runtimeBlockedTiles.get(roomName);
  if (!map || map.size === 0) return null;
  const now = Game.time;
  for (const [tileKey, expiresAt] of map) {
    if (!isRuntimeBlockedTileActive(expiresAt, now)) map.delete(tileKey);
  }
  if (map.size === 0) {
    runtimeBlockedTiles.delete(roomName);
    return null;
  }
  return map;
}
function ensureCurrentTickCaches() {
  if (tickDerivedTick !== Game.time) {
    tickDerivedTick = Game.time;
    tickDerivedMatrices.clear();
    tickLiveOverlays.clear();
  }
}
function getStaticBaseCostMatrix(roomName, unmaskDanger) {
  if (!hivemind_default.segmentMemory.isReady()) {
    return new PathFinder.CostMatrix();
  }
  const cacheDuration = roomHasBlockingConstructionSites(roomName) ? 20 : 500;
  const cacheKey = unmaskDanger ? "costMatrix:" + roomName + ":danger" : "costMatrix:" + roomName;
  return cache_default.inHeap(cacheKey, cacheDuration, () => {
    const roomIntel = getRoomIntel(roomName);
    return roomIntel.getBaseCostMatrix(unmaskDanger);
  });
}
function getLiveRoomPathingOverlay(roomName) {
  const room = Game.rooms[roomName];
  if (!room) return null;
  ensureCurrentTickCaches();
  const cached = tickLiveOverlays.get(roomName);
  if (cached) return cached;
  const roadTiles = /* @__PURE__ */ new Set();
  const nonRampartBlockingTiles = /* @__PURE__ */ new Set();
  const allBlockingTiles = /* @__PURE__ */ new Set();
  const blockingSiteTiles = /* @__PURE__ */ new Set();
  const ownRampartTiles = /* @__PURE__ */ new Set();
  const resourceObstacleTiles = /* @__PURE__ */ new Set();
  const ramparts = [];
  const portals = [];
  const temporaryWalls = [];
  const foreignPrivateRamparts = [];
  for (const structure of room.structures) {
    const tileKey = structure.pos.x * 50 + structure.pos.y;
    if (structure.structureType === STRUCTURE_ROAD) {
      roadTiles.add(tileKey);
      continue;
    }
    if (structure.structureType === STRUCTURE_RAMPART) {
      const rampart = structure;
      ramparts.push(rampart);
      if (rampart.my) {
        ownRampartTiles.add(tileKey);
      } else if (isForeignPrivateRampart(rampart)) {
        foreignPrivateRamparts.push(rampart);
        allBlockingTiles.add(tileKey);
      }
      continue;
    }
    if (structure.structureType === STRUCTURE_PORTAL) {
      portals.push(structure);
      allBlockingTiles.add(tileKey);
      continue;
    }
    if (structure.structureType === STRUCTURE_WALL && isTemporaryUndismantlablePathBlocker(structure)) {
      temporaryWalls.push(structure);
    }
    if (!structure.isWalkable()) {
      nonRampartBlockingTiles.add(tileKey);
      allBlockingTiles.add(tileKey);
    }
  }
  for (const site of getCachedMyBlockingSiteCoords(roomName)) {
    blockingSiteTiles.add(site.x * 50 + site.y);
  }
  for (const site of getCachedFriendlyConstructionSiteCoords(roomName)) {
    blockingSiteTiles.add(site.x * 50 + site.y);
  }
  for (const source of room.sources || []) {
    resourceObstacleTiles.add(source.pos.x * 50 + source.pos.y);
  }
  for (const mineral of room.minerals || []) {
    resourceObstacleTiles.add(mineral.pos.x * 50 + mineral.pos.y);
  }
  const runtimeBlocked = getActiveRuntimeBlockedTiles(roomName);
  if (runtimeBlocked) {
    for (const tileKey of runtimeBlocked.keys()) {
      allBlockingTiles.add(tileKey);
    }
  }
  const overlay = {
    roadTiles,
    nonRampartBlockingTiles,
    allBlockingTiles,
    blockingSiteTiles,
    ownRampartTiles,
    resourceObstacleTiles,
    ramparts,
    portals,
    temporaryWalls,
    foreignPrivateRamparts
  };
  tickLiveOverlays.set(roomName, overlay);
  return overlay;
}
function getCostMatrix(roomName, options) {
  const opts = options ?? {};
  const room = Game.rooms[roomName];
  const segmentReady = hivemind_default.segmentMemory.isReady();
  ensureCurrentTickCaches();
  const optionsMask = encodeCostMatrixOptionsMask(opts, { hasVision: Boolean(room), segmentReady });
  let roomDerivedMap = tickDerivedMatrices.get(roomName);
  const cachedDerived = roomDerivedMap?.get(optionsMask);
  if (cachedDerived) return cachedDerived;
  const cacheDuration = segmentReady ? roomHasBlockingConstructionSites(roomName) ? 20 : 500 : 1;
  const unmaskDanger = shouldUnmaskEndangeredTiles({
    allowDanger: opts.allowDanger,
    allowDangerPaths: opts.allowDangerPaths,
    avoidKeepers: opts.avoidKeepers,
    hasVision: Boolean(room)
  });
  let cacheKey = unmaskDanger ? "costMatrix:" + roomName + ":danger" : "costMatrix:" + roomName;
  let baseMatrix = getStaticBaseCostMatrix(roomName, unmaskDanger);
  if (opts.singleRoom && segmentReady) {
    cacheKey += ":singleRoom";
    baseMatrix = cache_default.inHeap(cacheKey, cacheDuration, () => generateSingleRoomCostMatrix(baseMatrix, roomName));
  }
  if (opts.isQuad) {
    cacheKey += ":quad";
    baseMatrix = cache_default.inHeap(cacheKey, cacheDuration, () => generateQuadCostMatrix(baseMatrix, roomName));
  }
  let blocksThreatZone = false;
  if (!opts.ignoreMilitary && !opts.allowDanger && segmentReady && room && room.isMine() && room.defense.getEnemyStrength() > ENEMY_STRENGTH_NONE) {
    const blockThreatZone = shouldBlockThreatZone({ singleRoom: opts.singleRoom, allowThreatZone: opts.allowThreatZone });
    blocksThreatZone = blockThreatZone;
    cacheKey += blockThreatZone ? ":inCombat" : ":inCombat:unblocked";
    baseMatrix = cache_default.inHeap(cacheKey, 20, () => generateCombatCostMatrix(baseMatrix, roomName, blockThreatZone));
  } else {
    cache_default.inHeap("dangerMatrix:" + roomName, 20, () => new PathFinder.CostMatrix());
  }
  let matrix = baseMatrix;
  let cloned = false;
  const ensureWritable = () => {
    if (!cloned) {
      matrix = matrix.clone();
      cloned = true;
    }
    return matrix;
  };
  const sourceKeepers = room?.enemyCreeps?.["Source Keeper"] || [];
  const keeperLairs = room?.structuresByType?.[STRUCTURE_KEEPER_LAIR] || [];
  if (!opts.avoidKeepers && (sourceKeepers.length > 0 || keeperLairs.length > 0)) {
    const respawningLairs = keeperLairs.filter((lair) => isKeeperLairImminent(lair));
    if (shouldCloneForSourceKeepers({
      allowDanger: opts.allowDanger,
      ignoreMilitary: opts.ignoreMilitary,
      sourceKeeperCount: sourceKeepers.length,
      respawningLairCount: respawningLairs.length
    })) {
      const writable = ensureWritable();
      const markKeeperDangerArea = (cx, cy) => {
        handleMapArea(
          cx,
          cy,
          (x, y) => {
            const existing = writable.get(x, y);
            if (existing >= 255) return;
            const distance2 = Math.max(Math.abs(x - cx), Math.abs(y - cy));
            writable.set(x, y, resolveSourceKeeperTileCost(distance2, opts.allowDangerPaths, existing));
          },
          KEEPER_LIVE_DANGER_RANGE
        );
      };
      for (const creep of sourceKeepers) {
        markKeeperDangerArea(creep.pos.x, creep.pos.y);
      }
      for (const lair of respawningLairs) {
        markKeeperDangerArea(lair.pos.x, lair.pos.y);
      }
    }
  }
  if (opts.avoidKeepers && room) {
    const avoidancePoints = getKeeperAvoidancePoints(room);
    if (avoidancePoints.length > 0) {
      const writable = ensureWritable();
      for (const point of avoidancePoints) {
        handleMapArea(point.x, point.y, (x, y) => writable.set(x, y, 255), LOOT_KEEPER_SAFE_RANGE);
      }
    }
  }
  if (room) {
    applyInertStrongholdCreeps(room, ensureWritable, matrix);
    applyLiveBlockingStructures(
      room,
      roomName,
      shouldClearStaleLiveBlocking({ avoidKeepers: opts.avoidKeepers, isQuad: opts.isQuad, blocksThreatZone }),
      ensureWritable,
      () => matrix
    );
    applyFriendlyConstructionSites(roomName, ensureWritable, () => matrix);
    applyFastFillerSeatPenalty(room, ensureWritable, () => matrix);
    if (opts.avoidFrontlineRamparts) {
      applyFrontlineRampartPenaltyToMatrix(room, roomName, ensureWritable, () => matrix);
    }
  }
  const runtimeBlocked = getActiveRuntimeBlockedTiles(roomName);
  if (runtimeBlocked) {
    let writable = null;
    for (const tileKey of runtimeBlocked.keys()) {
      const x = Math.floor(tileKey / 50);
      const y = tileKey % 50;
      if (matrix.get(x, y) >= 255) continue;
      writable ??= ensureWritable();
      writable.set(x, y, 255);
    }
  }
  if (!roomDerivedMap) {
    roomDerivedMap = /* @__PURE__ */ new Map();
    tickDerivedMatrices.set(roomName, roomDerivedMap);
  }
  roomDerivedMap.set(optionsMask, matrix);
  return matrix;
}
function getCachedMyBlockingSiteCoords(roomName) {
  const room = Game.rooms[roomName];
  if (!room) return [];
  return cache_default.inHeap("myBlockingSites:" + roomName, 20, () => {
    const coords = [];
    for (const site of room.find(FIND_MY_CONSTRUCTION_SITES)) {
      if (!site.isWalkable()) coords.push({ x: site.pos.x, y: site.pos.y });
    }
    return coords;
  });
}
function getCachedFriendlyConstructionSiteCoords(roomName) {
  const room = Game.rooms[roomName];
  if (!room) return [];
  return cache_default.inHeap("friendlyConstructionSites:" + roomName, 20, () => {
    const coords = [];
    for (const site of room.find(FIND_CONSTRUCTION_SITES)) {
      if (!site.my && site.owner?.username && hivemind_default.relations.isFriendly(site.owner.username)) {
        coords.push({ x: site.pos.x, y: site.pos.y });
      }
    }
    return coords;
  });
}
function applyLiveBlockingStructures(room, roomName, canClearStale, ensureWritable, getCurrent) {
  const coords = cache_default.inHeap("liveBlockingStructures:" + roomName, 10, () => {
    const blocking = [];
    for (const structure of room.structures) {
      if (!structure.isWalkable() || structure.structureType === STRUCTURE_PORTAL) {
        blocking.push({ x: structure.pos.x, y: structure.pos.y });
      }
    }
    for (const site of getCachedMyBlockingSiteCoords(roomName)) {
      blocking.push(site);
    }
    for (const mineral of room.find(FIND_MINERALS)) {
      blocking.push({ x: mineral.pos.x, y: mineral.pos.y });
    }
    const terrain2 = room.getTerrain();
    const clearedMap2 = recentlyClearedBlockingCoords.get(roomName) ?? /* @__PURE__ */ new Map();
    for (const coord of blocking) {
      clearedMap2.delete(`${coord.x},${coord.y}`);
    }
    for (const [key, entry] of clearedMap2) {
      if (Game.time - entry.tick > 500) clearedMap2.delete(key);
    }
    const previousCoords = lastLiveBlockingCoords.get(roomName);
    if (previousCoords) {
      const disappeared = selectClearedBlockingCoords({
        previousCoords,
        currentCoords: blocking,
        getCost: () => 255,
        isTerrainWall: (x, y) => terrain2.get(x, y) === TERRAIN_MASK_WALL
      });
      for (const coord of disappeared) {
        clearedMap2.set(`${coord.x},${coord.y}`, { coord, tick: Game.time });
      }
    }
    lastLiveBlockingCoords.set(roomName, blocking);
    if (clearedMap2.size > 0) recentlyClearedBlockingCoords.set(roomName, clearedMap2);
    else recentlyClearedBlockingCoords.delete(roomName);
    return blocking;
  });
  const current = getCurrent();
  const stale = selectStaleBlockingCoords(coords, (x, y) => current.get(x, y));
  const clearedMap = canClearStale ? recentlyClearedBlockingCoords.get(roomName) : void 0;
  const terrain = clearedMap && clearedMap.size > 0 ? room.getTerrain() : null;
  const cleared = terrain && clearedMap ? selectClearedBlockingCoords({
    previousCoords: [...clearedMap.values()].map((entry) => entry.coord),
    currentCoords: coords,
    getCost: (x, y) => current.get(x, y),
    isTerrainWall: (x, y) => terrain.get(x, y) === TERRAIN_MASK_WALL
  }) : [];
  if (stale.length === 0 && cleared.length === 0) return;
  const writable = ensureWritable();
  for (const coord of stale) {
    writable.set(coord.x, coord.y, 255);
  }
  if (cleared.length > 0) {
    const overlay = getLiveRoomPathingOverlay(roomName);
    for (const coord of cleared) {
      const hasRoad = overlay ? overlay.roadTiles.has(coord.x * 50 + coord.y) : room.lookForAt(LOOK_STRUCTURES, coord.x, coord.y).some((structure) => structure.structureType === STRUCTURE_ROAD);
      writable.set(coord.x, coord.y, hasRoad ? 1 : 0);
    }
  }
}
function applyFriendlyConstructionSites(roomName, ensureWritable, getCurrent) {
  const coords = getCachedFriendlyConstructionSiteCoords(roomName);
  if (coords.length === 0) return;
  const current = getCurrent();
  let writable = null;
  for (const coord of coords) {
    if (current.get(coord.x, coord.y) >= 255) continue;
    writable ??= ensureWritable();
    writable.set(coord.x, coord.y, 255);
  }
}
function applyInertStrongholdCreeps(room, ensureWritable, current) {
  const invaders = room.enemyCreeps?.Invader;
  if (!invaders || invaders.length === 0) return;
  let writable = null;
  for (const creep of invaders) {
    if (!isInertStrongholdCreep(room, creep)) continue;
    if (current.get(creep.pos.x, creep.pos.y) >= 255) continue;
    writable ??= ensureWritable();
    writable.set(creep.pos.x, creep.pos.y, 255);
  }
}
function applyFastFillerSeatPenalty(room, ensureWritable, getCurrent) {
  if (!room.isMine()) return;
  const planner = room.roomPlanner;
  if (!planner) return;
  const current = getCurrent();
  let writable = null;
  for (const pos of planner.getLocations("fastfiller.seat")) {
    const existing = current.get(pos.x, pos.y);
    const next = seatPenaltyCost(existing);
    if (next === existing) continue;
    writable ??= ensureWritable();
    writable.set(pos.x, pos.y, next);
  }
}
var FRONTLINE_RAMPART_TRAVEL_COST = 20;
var FRONTLINE_GUARDIAN_TRAVEL_COST = 40;
function applyFrontlineRampartPenaltyToMatrix(room, roomName, ensureWritable, getCurrent) {
  if (!room.isMine()) return;
  const planner = room.roomPlanner;
  const ramparts = planner ? planner.getLocations("rampart") : [];
  const guardians = Object.values(room.creepsByRole.guardian || {});
  if (ramparts.length === 0 && guardians.length === 0) return;
  const current = getCurrent();
  let writable = null;
  if (planner) {
    for (const pos of ramparts) {
      if (planner.isPlannedLocation(pos, "rampart.ramp")) continue;
      const existing = (writable ?? current).get(pos.x, pos.y);
      if (existing < 255 && existing < FRONTLINE_RAMPART_TRAVEL_COST) {
        writable ??= ensureWritable();
        writable.set(pos.x, pos.y, FRONTLINE_RAMPART_TRAVEL_COST);
      }
    }
  }
  for (const guardian of guardians) {
    if (guardian.pos.roomName !== roomName) continue;
    const existing = (writable ?? current).get(guardian.pos.x, guardian.pos.y);
    if (existing < 255 && existing < FRONTLINE_GUARDIAN_TRAVEL_COST) {
      writable ??= ensureWritable();
      writable.set(guardian.pos.x, guardian.pos.y, FRONTLINE_GUARDIAN_TRAVEL_COST);
    }
  }
}
function invalidateCostMatrixOnly(roomName) {
  cache_default.removeFromHeapWhere((key) => isCostMatrixCacheKeyOf(key, roomName));
  cache_default.removeFromHeap("liveBlockingStructures:" + roomName);
  cache_default.removeFromHeap("myBlockingSites:" + roomName);
  cache_default.removeFromHeap("friendlyConstructionSites:" + roomName);
  cache_default.removeFromHeap("roomHasBlockingConstructionSites:" + roomName);
  tickDerivedMatrices.delete(roomName);
  tickLiveOverlays.delete(roomName);
  roomCacheVersions.set(roomName, (roomCacheVersions.get(roomName) ?? 0) + 1);
}
function invalidateCostMatrixCache(roomName) {
  invalidateCostMatrixOnly(roomName);
  const routeCache = container_default.services?.RouteCache;
  if (routeCache) {
    routeCache.invalidateRoom(roomName, "local");
  }
}
function roomHasBlockingConstructionSites(roomName) {
  return cache_default.inHeap("roomHasBlockingConstructionSites:" + roomName, 20, () => getCachedMyBlockingSiteCoords(roomName).length > 0);
}
function generateSingleRoomCostMatrix(matrix, roomName) {
  const newMatrix = matrix.clone();
  const terrain = new Room.Terrain(roomName);
  for (let i = 1; i < 49; i++) {
    if (terrain.get(i, 0) !== TERRAIN_MASK_WALL) newMatrix.set(i, 0, 150);
    if (terrain.get(0, i) !== TERRAIN_MASK_WALL) newMatrix.set(0, i, 150);
    if (terrain.get(i, 49) !== TERRAIN_MASK_WALL) newMatrix.set(i, 49, 150);
    if (terrain.get(49, i) !== TERRAIN_MASK_WALL) newMatrix.set(49, i, 150);
  }
  return newMatrix;
}
function generateQuadCostMatrix(matrix, roomName) {
  const newMatrix = matrix.clone();
  const terrain = new Room.Terrain(roomName);
  for (let x = 1; x < 49; x++) {
    for (let y = 1; y < 49; y++) {
      if (terrain.get(x, y) === TERRAIN_MASK_WALL) continue;
      let max = Math.max(matrix.get(x, y), matrix.get(x + 1, y), matrix.get(x, y + 1), matrix.get(x + 1, y + 1));
      if (max < 255 && (terrain.get(x + 1, y) === TERRAIN_MASK_WALL || terrain.get(x, y + 1) === TERRAIN_MASK_WALL || terrain.get(x + 1, y + 1) === TERRAIN_MASK_WALL)) {
        max = 255;
      } else if (max < 5 && (terrain.get(x + 1, y) === TERRAIN_MASK_SWAMP || terrain.get(x, y + 1) === TERRAIN_MASK_SWAMP || terrain.get(x + 1, y + 1) === TERRAIN_MASK_SWAMP)) {
        max = 5;
      }
      newMatrix.set(x, y, max);
    }
  }
  return newMatrix;
}
function getDangerFloodLayout(room) {
  const planner = room.roomPlanner;
  if (room.defense.isWallIntact()) {
    const isSafe = (pos) => planner.isPlannedLocation(pos, "safe");
    return {
      isBarrier: (pos) => planner.isPlannedLocation(pos, "rampart") || planner.isPlannedLocation(pos, "wall"),
      isWall: (pos) => planner.isPlannedLocation(pos, "wall"),
      isSafe,
      isShielded: isSafe
    };
  }
  const builtWalls = new Set((room.structuresByType[STRUCTURE_WALL] || []).map((structure) => structure.pos.x * 50 + structure.pos.y));
  const builtBarriers = new Set(builtWalls);
  for (const rampart of room.myStructuresByType[STRUCTURE_RAMPART] || []) builtBarriers.add(rampart.pos.x * 50 + rampart.pos.y);
  const focus = room.roomManager?.getDefenseFocus();
  return {
    isBarrier: (pos) => builtBarriers.has(pos.x * 50 + pos.y),
    isWall: (pos) => builtWalls.has(pos.x * 50 + pos.y),
    isSafe: (pos) => Boolean(focus?.held && isInsideDefenseFocus(focus, pos)),
    isShielded: () => false
  };
}
function generateCombatCostMatrix(matrix, roomName, blockDangerousTiles) {
  const newMatrix = matrix.clone();
  const dangerMatrix = new PathFinder.CostMatrix();
  if (Game.rooms[roomName].controller.safeMode) {
    cache_default.inHeap("dangerMatrix:" + roomName, 20, () => dangerMatrix);
    return newMatrix;
  }
  const layout = getDangerFloodLayout(Game.rooms[roomName]);
  const threat = blockDangerousTiles ? getThreatSteps(Game.rooms[roomName]) : null;
  const closedList = {};
  const openList = [];
  for (const username in Game.rooms[roomName].enemyCreeps) {
    if (hivemind_default.relations.isFriendly(username)) continue;
    for (const creep of Game.rooms[roomName].enemyCreeps[username]) {
      if (layout.isSafe(creep.pos)) continue;
      const location = encodePosition(creep.pos);
      closedList[location] = true;
      openList.push(creep.pos);
    }
  }
  while (openList.length > 0) {
    const pos = openList.pop();
    if (layout.isSafe(pos)) continue;
    updateNewMatrices(matrix, newMatrix, dangerMatrix, pos, blockDangerousTiles, layout, threat);
    handleAdjacentTiles(pos, openList, closedList, layout);
  }
  cache_default.inHeap("dangerMatrix:" + roomName, 20, () => dangerMatrix);
  return newMatrix;
}
function updateNewMatrices(matrix, newMatrix, dangerMatrix, pos, blockDangerousTiles, layout, threat) {
  const roomName = pos.roomName;
  const terrain = new Room.Terrain(roomName);
  let value = matrix.get(pos.x, pos.y);
  if (value === 0) {
    value = 2;
    if (terrain.get(pos.x, pos.y) === TERRAIN_MASK_SWAMP) value = 5;
  }
  const centerInThreatZone = Boolean(threat && !isOutsideThreat(threat[pos.x * 50 + pos.y], THREAT_ZONE_MOVE_MARGIN));
  newMatrix.set(pos.x, pos.y, getCombatDangerTileCost(value, blockDangerousTiles, centerInThreatZone));
  dangerMatrix.set(pos.x, pos.y, 1);
  handleMapArea(
    pos.x,
    pos.y,
    (x, y) => {
      if (dangerMatrix.get(x, y) > 0) return;
      const newPos = new RoomPosition(x, y, roomName);
      if (terrain.get(x, y) === TERRAIN_MASK_WALL && !Game.rooms[roomName].roomPlanner.isPlannedLocation(newPos, "road")) return;
      if (layout.isBarrier(newPos) && !layout.isWall(newPos)) return;
      if (layout.isShielded(newPos)) return;
      dangerMatrix.set(x, y, 2);
      if (layout.isWall(newPos)) return;
      let value2 = matrix.get(x, y);
      if (value2 === 0) {
        value2 = 2;
        if (terrain.get(x, y) === TERRAIN_MASK_SWAMP) value2 = 5;
      }
      const inThreatZone = Boolean(threat && !isOutsideThreat(threat[x * 50 + y], THREAT_ZONE_MOVE_MARGIN));
      newMatrix.set(x, y, getCombatDangerTileCost(value2, blockDangerousTiles, inThreatZone));
    },
    3
  );
}
function handleAdjacentTiles(pos, openList, closedList, layout) {
  const roomName = pos.roomName;
  const terrain = new Room.Terrain(roomName);
  handleMapArea(pos.x, pos.y, (x, y) => {
    if (x === pos.x && y === pos.y) return;
    const newPos = new RoomPosition(x, y, roomName);
    if (terrain.get(x, y) === TERRAIN_MASK_WALL && !Game.rooms[roomName].roomPlanner.isPlannedLocation(newPos, "road")) return;
    const newLocation = encodePosition(newPos);
    if (closedList[newLocation]) return;
    if (layout.isBarrier(newPos)) return;
    closedList[newLocation] = true;
    openList.push(newPos);
  });
}
function getDangerMatrix(roomName) {
  if (!Game.rooms[roomName]?.isMine()) return new PathFinder.CostMatrix();
  if (Game.rooms[roomName].defense.getEnemyStrength() === ENEMY_STRENGTH_NONE) return new PathFinder.CostMatrix();
  const cached = cache_default.fromHeap("dangerMatrix:" + roomName, true);
  if (cached) return cached;
  getCostMatrix(roomName);
  return cache_default.fromHeap("dangerMatrix:" + roomName, true) || new PathFinder.CostMatrix();
}
function getThreatSteps(room) {
  if (!room.isMine() || room.controller?.safeMode) return null;
  if (room.defense.getEnemyStrength() === ENEMY_STRENGTH_NONE) return null;
  return cache_default.inObject(room, "threatSteps", 1, () => {
    const sources = [];
    for (const username in room.enemyCreeps) {
      if (hivemind_default.relations.isFriendly(username)) continue;
      for (const creep of room.enemyCreeps[username]) {
        if (isInertStrongholdCreep(room, creep)) continue;
        const range = getThreatRange({ rangedAttack: creep.getActiveBodyparts(RANGED_ATTACK), attack: creep.getActiveBodyparts(ATTACK) });
        if (range !== null) sources.push({ x: creep.pos.x, y: creep.pos.y, range });
      }
    }
    const terrain = room.getTerrain();
    const blocked = /* @__PURE__ */ new Set();
    const shielded = /* @__PURE__ */ new Set();
    for (const structure of room.structures) {
      const index = structure.pos.x * 50 + structure.pos.y;
      if (structure.structureType === STRUCTURE_RAMPART) {
        if (structure.my) {
          blocked.add(index);
          shielded.add(index);
        }
      } else if (OBSTACLE_OBJECT_TYPES.includes(structure.structureType)) {
        blocked.add(index);
      }
    }
    return computeThreatSteps({
      sources,
      isWalkable: (x, y) => terrain.get(x, y) !== TERRAIN_MASK_WALL && !blocked.has(x * 50 + y),
      isShielded: (x, y) => shielded.has(x * 50 + y),
      maxSteps: THREAT_ZONE_MOVE_MARGIN
    });
  });
}
function markBuildings(roomName, structures, constructionSites, roadCallback, blockerCallback, sourceKeeperCallback) {
  for (const structureType of OBSTACLE_OBJECT_TYPES) {
    for (const structure of structures[structureType] || []) {
      blockerCallback(structure);
    }
    for (const site of constructionSites[structureType] || []) {
      blockerCallback(site);
    }
  }
  for (const structure of structures[STRUCTURE_PORTAL] || []) {
    blockerCallback(structure);
  }
  for (const structure of structures[STRUCTURE_RAMPART] || []) {
    if (isForeignPrivateRampart(structure)) {
      blockerCallback(structure);
    }
  }
  if (hivemind_default.segmentMemory.isReady()) {
    const roomIntel = getRoomIntel(roomName);
    for (const mineralInfo of roomIntel.getMineralPositions()) {
      blockerCallback({ pos: { x: mineralInfo.x, y: mineralInfo.y } });
    }
    const keeperLairs = structures[STRUCTURE_KEEPER_LAIR] || [];
    if (keeperLairs.length > 0) {
      const operation = Game.operationsByType?.mining?.["mine:" + roomName];
      const miningLocations = operation?.getMiningLocations?.();
      const guardedResources = getGuardedKeeperResources({
        roomName,
        state: { remoteHarvestingRooms: Memory.strategy?.remoteHarvesting?.rooms, operations: Memory.operations },
        sources: roomIntel.getSourcePositions(),
        minerals: roomIntel.getMineralPositions(),
        miningLocations
      });
      for (const resourceInfo of guardedResources) {
        handleMapArea(
          resourceInfo.x,
          resourceInfo.y,
          (x, y) => {
            sourceKeeperCallback(x, y);
          },
          4
        );
        for (const lair of keeperLairs) {
          if (lair.pos.getRangeTo(resourceInfo.x, resourceInfo.y) > 7) continue;
          handleMapArea(
            lair.pos.x,
            lair.pos.y,
            (x, y) => {
              sourceKeeperCallback(x, y);
            },
            3
          );
        }
      }
    }
    const exits = roomIntel.getExits();
    for (const dir of [TOP, BOTTOM, LEFT, RIGHT]) {
      if (!exits[dir]) continue;
      markSourceKeeperExits(exits[dir], dir, sourceKeeperCallback);
    }
  }
  for (const structure of structures[STRUCTURE_ROAD] || []) {
    roadCallback(structure);
  }
}
function markSourceKeeperExits(roomName, dir, sourceKeeperCallback) {
  if (isRoomActivelyMined(roomName, { remoteHarvestingRooms: Memory.strategy?.remoteHarvesting?.rooms, operations: Memory.operations })) return;
  const otherRoomIntel = getRoomIntel(roomName);
  if (!otherRoomIntel || !otherRoomIntel.hasCostMatrixData()) return;
  if (Object.keys(otherRoomIntel.getStructures(STRUCTURE_KEEPER_LAIR)).length === 0) return;
  const matrix = getCostMatrix(roomName);
  if (dir === TOP || dir === BOTTOM) {
    const y = dir === TOP ? 0 : 49;
    for (let x = 1; x < 49; x++) {
      if (matrix.get(x, 49 - y) > 100) sourceKeeperCallback(x, y);
    }
  }
  if (dir === LEFT || dir === RIGHT) {
    const x = dir === LEFT ? 0 : 49;
    for (let y = 1; y < 49; y++) {
      if (matrix.get(49 - x, y) > 100) sourceKeeperCallback(x, y);
    }
  }
}
global.getCostMatrix = getCostMatrix;
global.getDangerMatrix = getDangerMatrix;

// ../../screeps-bot/src/utils/pathing/nav-mesh-policy.ts
function hasNavPathingTopologyChanged(prevCostPositions, nextCostPositions) {
  if (!prevCostPositions) return false;
  return (prevCostPositions[0] ?? "") !== (nextCostPositions[0] ?? "") || (prevCostPositions[2] ?? "") !== (nextCostPositions[2] ?? "");
}

// ../../screeps-bot/src/utils/persistence/packrat.ts
var PERMACACHE = {};
function packId(id) {
  return String.fromCharCode(Number.parseInt(id.slice(0, 4), 16)) + String.fromCharCode(Number.parseInt(id.slice(4, 8), 16)) + String.fromCharCode(Number.parseInt(id.slice(8, 12), 16)) + String.fromCharCode(Number.parseInt(id.slice(12, 16), 16)) + String.fromCharCode(Number.parseInt(id.slice(16, 20), 16)) + String.fromCharCode(Number.parseInt(id.slice(20, 24), 16));
}
function unpackId(packedId) {
  let id = "";
  let current;
  for (let i = 0; i < 6; ++i) {
    current = packedId.charCodeAt(i);
    id += (current >>> 8).toString(16).padStart(2, "0");
    id += (current & 255).toString(16).padStart(2, "0");
  }
  return id;
}
function packIdList(ids) {
  let string = "";
  for (const id of ids) {
    string += packId(id);
  }
  return string;
}
function unpackIdList(packedIds) {
  const ids = [];
  for (let i = 0; i < packedIds.length; i += 6) {
    ids.push(unpackId(packedIds.slice(i, i + 6)));
  }
  return ids;
}
function packCoord(coord) {
  return String.fromCharCode((coord.x << 6 | coord.y) + 65);
}
function unpackCoord(char) {
  const xShiftedSixOrY = char.charCodeAt(0) - 65;
  return {
    x: (xShiftedSixOrY & 4032) >>> 6,
    y: xShiftedSixOrY & 63
  };
}
function unpackCoordAsPos(packedCoord, roomName) {
  const coord = unpackCoord(packedCoord);
  return new RoomPosition(coord.x, coord.y, roomName);
}
function packCoordList(coords) {
  let string = "";
  for (const coord of coords) {
    string += String.fromCharCode((coord.x << 6 | coord.y) + 65);
  }
  return string;
}
function unpackCoordList(chars) {
  const coords = [];
  let xShiftedSixOrY;
  for (let i = 0; i < chars.length; ++i) {
    xShiftedSixOrY = chars.charCodeAt(i) - 65;
    coords.push({
      x: (xShiftedSixOrY & 4032) >>> 6,
      y: xShiftedSixOrY & 63
    });
  }
  return coords;
}
function unpackCoordListAsPosList(packedCoords, roomName) {
  const positions = [];
  let coord;
  for (const packedCoord of packedCoords) {
    coord = unpackCoord(packedCoord);
    positions.push(new RoomPosition(coord.x, coord.y, roomName));
  }
  return positions;
}
PERMACACHE._packedRoomNames = PERMACACHE._packedRoomNames || {};
PERMACACHE._unpackedRoomNames = PERMACACHE._unpackedRoomNames || {};
function packRoomName(roomName) {
  if (PERMACACHE._packedRoomNames[roomName] === void 0) {
    const coordinateRegex = /(E|W)(\d+)(N|S)(\d+)/g;
    const match = coordinateRegex.exec(roomName);
    const xDir = match[1];
    const x = Number(match[2]);
    const yDir = match[3];
    const y = Number(match[4]);
    let quadrant;
    if (xDir === "W") {
      quadrant = yDir === "N" ? 0 : 1;
    } else if (yDir === "N") {
      quadrant = 2;
    } else {
      quadrant = 3;
    }
    const number = (quadrant << 13 | x * 90 + y) + 65;
    const char = String.fromCharCode(number);
    PERMACACHE._packedRoomNames[roomName] = char;
    PERMACACHE._unpackedRoomNames[char] = roomName;
  }
  return PERMACACHE._packedRoomNames[roomName];
}
function unpackRoomName(char) {
  if (PERMACACHE._unpackedRoomNames[char] === void 0) {
    const number = char.charCodeAt(0) - 65;
    const coords = number & 8191;
    const { q, x, y } = {
      q: (number & 24576) >>> 13,
      x: Math.floor(coords / 90),
      y: coords % 90
    };
    let roomName;
    switch (q) {
      case 0:
        roomName = `W${x}N${y}`;
        break;
      case 1:
        roomName = `W${x}S${y}`;
        break;
      case 2:
        roomName = `E${x}N${y}`;
        break;
      case 3:
        roomName = `E${x}S${y}`;
        break;
      default:
        roomName = "ERROR";
    }
    PERMACACHE._packedRoomNames[roomName] = char;
    PERMACACHE._unpackedRoomNames[char] = roomName;
  }
  return PERMACACHE._unpackedRoomNames[char];
}
function packPos(pos) {
  return packCoord(pos) + packRoomName(pos.roomName);
}
function unpackPos(chars) {
  const { x, y } = unpackCoord(chars[0]);
  return new RoomPosition(x, y, unpackRoomName(chars[1]));
}
function packPosList(posList) {
  let string = "";
  for (const element of posList) {
    string += packPos(element);
  }
  return string;
}
function unpackPosList(chars) {
  const posList = [];
  for (let i = 0; i < chars.length; i += 2) {
    posList.push(unpackPos(chars.slice(i, i + 2)));
  }
  return posList;
}
global.packId = packId;
global.unpackId = unpackId;
global.packIdList = packIdList;
global.unpackIdList = unpackIdList;
global.packCoord = packCoord;
global.unpackCoord = unpackCoord;
global.unpackCoordAsPos = unpackCoordAsPos;
global.packCoordList = packCoordList;
global.unpackCoordList = unpackCoordList;
global.unpackCoordListAsPosList = unpackCoordListAsPosList;
global.packPos = packPos;
global.unpackPos = unpackPos;
global.packPosList = packPosList;
global.unpackPosList = unpackPosList;
global.packRoomName = packRoomName;
global.unpackRoomName = unpackRoomName;

// ../../screeps-bot/src/utils/pathing/room-exits.ts
function shiftAxis(axis, value, positiveAxis, negativeAxis, delta) {
  const coordinate = axis === positiveAxis ? value : -value - 1;
  const shifted = coordinate + delta;
  return shifted >= 0 ? [positiveAxis, shifted] : [negativeAxis, -shifted - 1];
}
function getAdjacentRoomName(roomName, direction) {
  const match = /^([EW])(\d+)([NS])(\d+)$/.exec(roomName);
  if (!match) return null;
  let horizontal = [match[1], Number(match[2])];
  let vertical = [match[3], Number(match[4])];
  if (direction === RIGHT) horizontal = shiftAxis(horizontal[0], horizontal[1], "E", "W", 1);
  if (direction === LEFT) horizontal = shiftAxis(horizontal[0], horizontal[1], "E", "W", -1);
  if (direction === TOP) vertical = shiftAxis(vertical[0], vertical[1], "N", "S", 1);
  if (direction === BOTTOM) vertical = shiftAxis(vertical[0], vertical[1], "N", "S", -1);
  return horizontal[0] + horizontal[1] + vertical[0] + vertical[1];
}
var terrainWallMask = 1;
function isTerrainExitTile(terrainType) {
  return terrainType !== terrainWallMask;
}
function hasTerrainExit(terrain, direction) {
  for (let i = 1; i < 49; i++) {
    const x = direction === LEFT ? 0 : direction === RIGHT ? 49 : i;
    const y = direction === TOP ? 0 : direction === BOTTOM ? 49 : i;
    if (isTerrainExitTile(terrain.get(x, y))) return true;
  }
  return false;
}
function getTerrainRoomExits(roomName) {
  let terrain;
  try {
    terrain = Game.map.getRoomTerrain(roomName);
  } catch {
    return {};
  }
  const exits = {};
  for (const direction of [TOP, RIGHT, BOTTOM, LEFT]) {
    if (!hasTerrainExit(terrain, direction)) continue;
    const adjacentRoom = getAdjacentRoomName(roomName, direction);
    if (!adjacentRoom) continue;
    exits[direction] = adjacentRoom;
  }
  return exits;
}

// ../../screeps-bot/src/room/controller-slot-policy.ts
var CONTROLLER_BLOCKING_STRUCTURE_TYPES = /* @__PURE__ */ new Set([
  "spawn",
  "constructedWall",
  "extension",
  "link",
  "storage",
  "tower",
  "observer",
  "powerSpawn",
  "powerBank",
  "lab",
  "terminal",
  "nuker",
  "factory",
  "invaderCore"
]);
function isControllerSlotBlocked(structure) {
  if (structure.structureType === "rampart") {
    return !structure.my && !structure.isPublic;
  }
  return CONTROLLER_BLOCKING_STRUCTURE_TYPES.has(structure.structureType);
}

// ../../screeps-bot/src/utils/system/enemy-memory-policy.ts
function isInvaderCoreDeploying(core) {
  return core.ticksToDeploy !== void 0;
}

// ../../screeps-bot/src/utils/system/portal-decay-policy.ts
function getPortalExpiry(ticksToDecay, now) {
  if (ticksToDecay === void 0) return void 0;
  return now + ticksToDecay;
}
function isPortalExpectedAlive(expiresAt, now) {
  if (expiresAt === void 0) return true;
  return expiresAt > now;
}

// ../../screeps-bot/src/room/room-defense-summary-policy.ts
var COMBAT_BOOST_SERIES_BY_TIER = [
  [3, /* @__PURE__ */ new Set(["XGHO2", "XLHO2", "XKHO2", "XUH2O", "XZH2O", "XZHO2"])],
  [2, /* @__PURE__ */ new Set(["GHO2", "LHO2", "KHO2", "UH2O", "ZH2O", "ZHO2"])],
  [1, /* @__PURE__ */ new Set(["GO", "LO", "KO", "UH", "ZH", "ZO"])]
];
var ROOM_SIZE = 50;
var ROOM_AREA = ROOM_SIZE * ROOM_SIZE;
function pushHeap(heapIdx, heapDist, idx, dist) {
  let pos = heapIdx.length;
  heapIdx.push(idx);
  heapDist.push(dist);
  while (pos > 0) {
    const parent = pos - 1 >> 1;
    if (heapDist[parent] <= dist) break;
    heapIdx[pos] = heapIdx[parent];
    heapDist[pos] = heapDist[parent];
    pos = parent;
  }
  heapIdx[pos] = idx;
  heapDist[pos] = dist;
}
function popHeap(heapIdx, heapDist) {
  const topIdx = heapIdx[0];
  const topDist = heapDist[0];
  const lastIdx = heapIdx.pop();
  const lastDist = heapDist.pop();
  if (heapIdx.length > 0) {
    let pos = 0;
    const len = heapIdx.length;
    while (true) {
      const left = pos * 2 + 1;
      if (left >= len) break;
      const right = left + 1;
      const smallest = right < len && heapDist[right] < heapDist[left] ? right : left;
      if (lastDist <= heapDist[smallest]) break;
      heapIdx[pos] = heapIdx[smallest];
      heapDist[pos] = heapDist[smallest];
      pos = smallest;
    }
    heapIdx[pos] = lastIdx;
    heapDist[pos] = lastDist;
  }
  return [topIdx, topDist];
}
function computeMinBreachHits(input, fallbackHits) {
  const goals = input.towers.length > 0 ? input.towers : input.spawns;
  if (goals.length === 0) return 0;
  const barrierCost = new Float64Array(ROOM_AREA);
  const isTerrainWall = new Uint8Array(ROOM_AREA);
  const isGoal = new Uint8Array(ROOM_AREA);
  for (const wall of input.walls) {
    if (wall.x < 0 || wall.x >= ROOM_SIZE || wall.y < 0 || wall.y >= ROOM_SIZE) continue;
    barrierCost[wall.y * ROOM_SIZE + wall.x] += Math.max(0, wall.hits);
  }
  for (const rampart of input.ramparts) {
    if (rampart.x < 0 || rampart.x >= ROOM_SIZE || rampart.y < 0 || rampart.y >= ROOM_SIZE) continue;
    barrierCost[rampart.y * ROOM_SIZE + rampart.x] += Math.max(0, rampart.hits);
  }
  if (input.isTerrainWall) {
    for (let y = 0; y < ROOM_SIZE; y++) {
      for (let x = 0; x < ROOM_SIZE; x++) {
        if (input.isTerrainWall(x, y)) isTerrainWall[y * ROOM_SIZE + x] = 1;
      }
    }
  }
  for (const goal of goals) {
    if (goal.x < 0 || goal.x >= ROOM_SIZE || goal.y < 0 || goal.y >= ROOM_SIZE) continue;
    isGoal[goal.y * ROOM_SIZE + goal.x] = 1;
  }
  const dist = new Float64Array(ROOM_AREA);
  dist.fill(Number.POSITIVE_INFINITY);
  const heapIdx = [];
  const heapDist = [];
  for (let y = 0; y < ROOM_SIZE; y++) {
    for (let x = 0; x < ROOM_SIZE; x++) {
      if (x !== 0 && x !== ROOM_SIZE - 1 && y !== 0 && y !== ROOM_SIZE - 1) continue;
      const idx = y * ROOM_SIZE + x;
      if (isTerrainWall[idx]) continue;
      const cost = barrierCost[idx];
      dist[idx] = cost;
      pushHeap(heapIdx, heapDist, idx, cost);
    }
  }
  while (heapIdx.length > 0) {
    const [idx, d] = popHeap(heapIdx, heapDist);
    if (d > dist[idx]) continue;
    if (isGoal[idx]) return Math.round(d);
    const cx = idx % ROOM_SIZE;
    const cy = (idx - cx) / ROOM_SIZE;
    for (let dy = -1; dy <= 1; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= ROOM_SIZE) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        if (nx < 0 || nx >= ROOM_SIZE) continue;
        const nIdx = ny * ROOM_SIZE + nx;
        if (isTerrainWall[nIdx]) continue;
        const nextDist = d + barrierCost[nIdx];
        if (nextDist < dist[nIdx]) {
          dist[nIdx] = nextDist;
          pushHeap(heapIdx, heapDist, nIdx, nextDist);
        }
      }
    }
  }
  return fallbackHits;
}
function detectCombatBoostTier(compounds, activeBoostedCompounds, minMineralAmount = 300) {
  const activeSet = activeBoostedCompounds ? new Set(activeBoostedCompounds) : null;
  for (const [tier, tierCompounds] of COMBAT_BOOST_SERIES_BY_TIER) {
    for (const compound of tierCompounds) {
      if (activeSet?.has(compound) || (compounds[compound] ?? 0) >= minMineralAmount) {
        return tier;
      }
    }
  }
  return 0;
}
function summarizeRoomDefense(input) {
  const rampartCoords = /* @__PURE__ */ new Set();
  let totalHits = 0;
  let maxWallHits = 0;
  for (const rampart of input.ramparts) {
    rampartCoords.add(`${rampart.x},${rampart.y}`);
    totalHits += rampart.hits;
    if (rampart.hits > maxWallHits) maxWallHits = rampart.hits;
  }
  for (const wall of input.walls) {
    totalHits += wall.hits;
    if (wall.hits > maxWallHits) maxWallHits = wall.hits;
  }
  const barrierCount = input.walls.length + input.ramparts.length;
  const avgWallHits = barrierCount > 0 ? Math.round(totalHits / barrierCount) : 0;
  const minBreachHits = computeMinBreachHits(input, avgWallHits);
  const exposedTowers = input.towers.filter((tower) => !rampartCoords.has(`${tower.x},${tower.y}`)).length;
  const exposedSpawns = input.spawns.filter((spawn) => !rampartCoords.has(`${spawn.x},${spawn.y}`)).length;
  return {
    wallCount: input.walls.length,
    rampartCount: input.ramparts.length,
    avgWallHits,
    maxWallHits,
    minBreachHits,
    exposedTowers,
    exposedSpawns,
    hasStorage: input.hasStorage,
    hasTerminal: input.hasTerminal,
    ...input.storedEnergy !== void 0 ? { storedEnergy: input.storedEnergy } : {},
    ...input.defenderBoostTier !== void 0 ? { defenderBoostTier: input.defenderBoostTier } : {},
    ...input.activeDefenderPower !== void 0 ? { activeDefenderPower: input.activeDefenderPower } : {},
    ...input.isTerrainWall ? {
      transit: computeRoomTransitSummary({
        walls: input.walls,
        ramparts: input.ramparts,
        obstacleStructures: input.obstacleStructures,
        solidPositions: input.solidPositions,
        isTerrainWall: input.isTerrainWall
      })
    } : {}
  };
}
function makeExitSegmentPairKey(a, b) {
  return a <= b ? `${a}:${b}` : `${b}:${a}`;
}
var BORDER_SIDES = [
  { side: "T", vertical: false, fixedCoord: 0 },
  { side: "R", vertical: true, fixedCoord: 49 },
  { side: "B", vertical: false, fixedCoord: 49 },
  { side: "L", vertical: true, fixedCoord: 0 }
];
function getBorderTerrainSegments(isTerrainWall) {
  const segments = [];
  for (const { side, vertical, fixedCoord } of BORDER_SIDES) {
    let index = 0;
    let start = null;
    for (let coord = 1; coord <= 48; coord++) {
      const x = vertical ? fixedCoord : coord;
      const y = vertical ? coord : fixedCoord;
      const blocked = isTerrainWall(x, y);
      if (!blocked) {
        if (start === null) start = coord;
        continue;
      }
      if (start !== null) {
        segments.push({ id: `${side}${index}`, side, start, end: coord - 1 });
        index++;
        start = null;
      }
    }
    if (start !== null) {
      segments.push({ id: `${side}${index}`, side, start, end: 48 });
    }
  }
  return segments;
}
function collectSegmentLandingAnchors(segments, footprint, solidGrid, barrierGrid) {
  const limit = 49 - footprint;
  const isFootprintClear = (anchorX, anchorY) => {
    if (anchorX < 1 || anchorX > limit || anchorY < 1 || anchorY > limit) return false;
    for (let dy = 0; dy < footprint; dy++) {
      for (let dx = 0; dx < footprint; dx++) {
        const idx = (anchorY + dy) * ROOM_SIZE + (anchorX + dx);
        if (solidGrid[idx] !== 0 || barrierGrid[idx] > 0) return false;
      }
    }
    return true;
  };
  const result = /* @__PURE__ */ new Map();
  for (const seg of segments) {
    const anchors = [];
    const maxStart = seg.end - (footprint - 1);
    for (let coord = seg.start; coord <= maxStart; coord++) {
      let borderClear = true;
      let anchorX;
      let anchorY;
      if (seg.side === "T") {
        for (let d = 0; d < footprint; d++) {
          if (solidGrid[coord + d] !== 0) {
            borderClear = false;
            break;
          }
        }
        anchorX = coord;
        anchorY = 1;
      } else if (seg.side === "B") {
        for (let d = 0; d < footprint; d++) {
          if (solidGrid[49 * ROOM_SIZE + coord + d] !== 0) {
            borderClear = false;
            break;
          }
        }
        anchorX = coord;
        anchorY = limit;
      } else if (seg.side === "L") {
        for (let d = 0; d < footprint; d++) {
          if (solidGrid[(coord + d) * ROOM_SIZE] !== 0) {
            borderClear = false;
            break;
          }
        }
        anchorX = 1;
        anchorY = coord;
      } else {
        for (let d = 0; d < footprint; d++) {
          if (solidGrid[(coord + d) * ROOM_SIZE + 49] !== 0) {
            borderClear = false;
            break;
          }
        }
        anchorX = limit;
        anchorY = coord;
      }
      if (borderClear && isFootprintClear(anchorX, anchorY)) {
        anchors.push(anchorY * ROOM_SIZE + anchorX);
      }
    }
    if (anchors.length > 0) result.set(seg.id, anchors);
  }
  return result;
}
var TransitMinHeap = class {
  constructor() {
    this.idx = [];
    this.hits = [];
    this.steps = [];
  }
  get size() {
    return this.idx.length;
  }
  clear() {
    this.idx.length = 0;
    this.hits.length = 0;
    this.steps.length = 0;
  }
  push(cellIdx, h, s) {
    let pos = this.idx.length;
    this.idx.push(cellIdx);
    this.hits.push(h);
    this.steps.push(s);
    while (pos > 0) {
      const parent = pos - 1 >> 1;
      if (this.lessOrEqual(parent, pos)) break;
      this.swap(parent, pos);
      pos = parent;
    }
  }
  pop() {
    const topIdx = this.idx[0];
    const topHits = this.hits[0];
    const topSteps = this.steps[0];
    const lastIdx = this.idx.pop();
    const lastHits = this.hits.pop();
    const lastSteps = this.steps.pop();
    if (this.idx.length > 0) {
      this.idx[0] = lastIdx;
      this.hits[0] = lastHits;
      this.steps[0] = lastSteps;
      let pos = 0;
      const len = this.idx.length;
      for (; ; ) {
        const left = pos * 2 + 1;
        if (left >= len) break;
        const right = left + 1;
        const smallest = right < len && this.less(right, left) ? right : left;
        if (this.lessOrEqual(pos, smallest)) break;
        this.swap(pos, smallest);
        pos = smallest;
      }
    }
    return { idx: topIdx, hits: topHits, steps: topSteps };
  }
  less(a, b) {
    return this.hits[a] < this.hits[b] || this.hits[a] === this.hits[b] && this.steps[a] < this.steps[b];
  }
  lessOrEqual(a, b) {
    return this.hits[a] < this.hits[b] || this.hits[a] === this.hits[b] && this.steps[a] <= this.steps[b];
  }
  swap(a, b) {
    const ti = this.idx[a];
    const th = this.hits[a];
    const ts = this.steps[a];
    this.idx[a] = this.idx[b];
    this.hits[a] = this.hits[b];
    this.steps[a] = this.steps[b];
    this.idx[b] = ti;
    this.hits[b] = th;
    this.steps[b] = ts;
  }
};
function solveTransitBreachMap(segments, footprint, solidGrid, barrierGrid, allowBreach) {
  const result = {};
  const anchorsBySegment = collectSegmentLandingAnchors(segments, footprint, solidGrid, barrierGrid);
  const activeSegments = segments.filter((seg) => (anchorsBySegment.get(seg.id)?.length ?? 0) > 0);
  if (activeSegments.length < 2) return result;
  const limit = 49 - footprint;
  const anchorSolid = new Uint8Array(ROOM_AREA);
  const anchorFree = new Uint8Array(ROOM_AREA);
  for (let ay = 1; ay <= limit; ay++) {
    for (let ax = 1; ax <= limit; ax++) {
      let hasSolid = false;
      let hasBarrier = false;
      for (let dy = 0; dy < footprint; dy++) {
        for (let dx = 0; dx < footprint; dx++) {
          const idx = (ay + dy) * ROOM_SIZE + (ax + dx);
          if (solidGrid[idx] !== 0) {
            hasSolid = true;
            break;
          }
          if (barrierGrid[idx] > 0) hasBarrier = true;
        }
        if (hasSolid) break;
      }
      const anchorIdx = ay * ROOM_SIZE + ax;
      if (hasSolid) anchorSolid[anchorIdx] = 1;
      else if (!hasBarrier) anchorFree[anchorIdx] = 1;
    }
  }
  const zeroComp = new Int16Array(ROOM_AREA);
  const bfsQueue = new Int16Array(ROOM_AREA);
  let compCount = 0;
  for (const seg of activeSegments) {
    for (const startIdx of anchorsBySegment.get(seg.id)) {
      if (zeroComp[startIdx] !== 0 || anchorFree[startIdx] === 0) continue;
      compCount++;
      zeroComp[startIdx] = compCount;
      let head = 0;
      let tail = 0;
      bfsQueue[tail++] = startIdx;
      while (head < tail) {
        const idx = bfsQueue[head++];
        const cx = idx % ROOM_SIZE;
        const cy = (idx - cx) / ROOM_SIZE;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = cy + dy;
          if (ny < 1 || ny > limit) continue;
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = cx + dx;
            if (nx < 1 || nx > limit) continue;
            const nIdx = ny * ROOM_SIZE + nx;
            if (zeroComp[nIdx] !== 0 || anchorFree[nIdx] === 0) continue;
            zeroComp[nIdx] = compCount;
            bfsQueue[tail++] = nIdx;
          }
        }
      }
    }
  }
  const compsBySeg = /* @__PURE__ */ new Map();
  for (const seg of activeSegments) {
    const set = /* @__PURE__ */ new Set();
    for (const idx of anchorsBySegment.get(seg.id)) {
      if (zeroComp[idx] > 0) set.add(zeroComp[idx]);
    }
    compsBySeg.set(seg.id, set);
  }
  for (let i = 0; i < activeSegments.length; i++) {
    const segA = activeSegments[i].id;
    const setA = compsBySeg.get(segA);
    for (let j = i + 1; j < activeSegments.length; j++) {
      const segB = activeSegments[j].id;
      const setB = compsBySeg.get(segB);
      for (const comp of setA) {
        if (setB.has(comp)) {
          result[makeExitSegmentPairKey(segA, segB)] = 0;
          break;
        }
      }
    }
  }
  if (!allowBreach) return result;
  const segmentsAtCell = /* @__PURE__ */ new Map();
  for (let segIdx = 0; segIdx < activeSegments.length; segIdx++) {
    for (const cell of anchorsBySegment.get(activeSegments[segIdx].id)) {
      const list = segmentsAtCell.get(cell);
      if (list) list.push(segIdx);
      else segmentsAtCell.set(cell, [segIdx]);
    }
  }
  const distHits = new Float64Array(ROOM_AREA);
  const distSteps = new Int32Array(ROOM_AREA);
  const heap = new TransitMinHeap();
  const newCellHits = (ax, ay, bx, by) => {
    if (footprint === 1) return barrierGrid[by * ROOM_SIZE + bx];
    let hits = 0;
    for (let oy = 0; oy < 2; oy++) {
      const cy = by + oy;
      for (let ox = 0; ox < 2; ox++) {
        const cx = bx + ox;
        if (cx >= ax && cx < ax + 2 && cy >= ay && cy < ay + 2) continue;
        hits += barrierGrid[cy * ROOM_SIZE + cx];
      }
    }
    return hits;
  };
  for (let i = 0; i < activeSegments.length - 1; i++) {
    const segA = activeSegments[i].id;
    const unresolvedTargets = /* @__PURE__ */ new Set();
    for (let j = i + 1; j < activeSegments.length; j++) {
      if (result[makeExitSegmentPairKey(segA, activeSegments[j].id)] === void 0) {
        unresolvedTargets.add(j);
      }
    }
    if (unresolvedTargets.size === 0) continue;
    distHits.fill(Number.POSITIVE_INFINITY);
    distSteps.fill(2147483647);
    heap.clear();
    for (const startIdx of anchorsBySegment.get(segA)) {
      distHits[startIdx] = 0;
      distSteps[startIdx] = 0;
      heap.push(startIdx, 0, 0);
    }
    while (heap.size > 0 && unresolvedTargets.size > 0) {
      const top = heap.pop();
      if (top.hits > distHits[top.idx] || top.hits === distHits[top.idx] && top.steps > distSteps[top.idx]) continue;
      const touched = segmentsAtCell.get(top.idx);
      if (touched) {
        for (const targetIdx of touched) {
          if (!unresolvedTargets.has(targetIdx)) continue;
          result[makeExitSegmentPairKey(segA, activeSegments[targetIdx].id)] = Math.round(top.hits);
          unresolvedTargets.delete(targetIdx);
        }
        if (unresolvedTargets.size === 0) break;
      }
      const ax = top.idx % ROOM_SIZE;
      const ay = (top.idx - ax) / ROOM_SIZE;
      for (let dy = -1; dy <= 1; dy++) {
        const by = ay + dy;
        if (by < 1 || by > limit) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const bx = ax + dx;
          if (bx < 1 || bx > limit) continue;
          const nextIdx = by * ROOM_SIZE + bx;
          if (anchorSolid[nextIdx] !== 0) continue;
          const nextHits = top.hits + newCellHits(ax, ay, bx, by);
          const nextSteps = top.steps + 1;
          if (nextHits < distHits[nextIdx] || nextHits === distHits[nextIdx] && nextSteps < distSteps[nextIdx]) {
            distHits[nextIdx] = nextHits;
            distSteps[nextIdx] = nextSteps;
            heap.push(nextIdx, nextHits, nextSteps);
          }
        }
      }
    }
  }
  return result;
}
function computeRoomTransitSummary(input) {
  const segments = getBorderTerrainSegments(input.isTerrainWall);
  const solidGrid = new Uint8Array(ROOM_AREA);
  const barrierGrid = new Float64Array(ROOM_AREA);
  for (let y = 0; y < ROOM_SIZE; y++) {
    for (let x = 0; x < ROOM_SIZE; x++) {
      if (input.isTerrainWall(x, y)) solidGrid[y * ROOM_SIZE + x] = 1;
    }
  }
  if (input.solidPositions) {
    for (const pos of input.solidPositions) {
      if (pos.x >= 0 && pos.x < ROOM_SIZE && pos.y >= 0 && pos.y < ROOM_SIZE) {
        solidGrid[pos.y * ROOM_SIZE + pos.x] = 1;
      }
    }
  }
  const addBarrier = (x, y, hits) => {
    if (x < 0 || x >= ROOM_SIZE || y < 0 || y >= ROOM_SIZE || hits <= 0) return;
    barrierGrid[y * ROOM_SIZE + x] += hits;
  };
  for (const wall of input.walls) addBarrier(wall.x, wall.y, wall.hits);
  for (const rampart of input.ramparts) addBarrier(rampart.x, rampart.y, rampart.hits);
  if (input.obstacleStructures) {
    for (const obstacle of input.obstacleStructures) addBarrier(obstacle.x, obstacle.y, obstacle.hits);
  }
  return {
    breach1: solveTransitBreachMap(segments, 1, solidGrid, barrierGrid, true),
    breach2: solveTransitBreachMap(segments, 2, solidGrid, barrierGrid, true)
  };
}

// ../../screeps-bot/src/assault/assault-policy.ts
var ASSAULT_CRITICAL_SITE_TYPES = /* @__PURE__ */ new Set(["spawn", "tower"]);
var ASSAULT_PRESERVED_STORE_TYPES = /* @__PURE__ */ new Set(["storage", "terminal", "lab", "factory", "container"]);
var ASSAULT_NON_FLATTEN_TYPES = /* @__PURE__ */ new Set(["controller", "constructedWall", "rampart", "road", "keeperLair", "portal", "powerBank"]);
function isAssaultPreservedStoreType(structureType) {
  return ASSAULT_PRESERVED_STORE_TYPES.has(structureType);
}
function isAssaultFlattenTargetType(structureType) {
  return !ASSAULT_NON_FLATTEN_TYPES.has(structureType) && !ASSAULT_PRESERVED_STORE_TYPES.has(structureType);
}
function countAssaultClearanceStructures(structures) {
  let hostileTowers = 0;
  let hostileSpawns = 0;
  let hostileFlattenStructures = 0;
  for (const structure of structures) {
    if (structure.structureType === "tower") hostileTowers++;
    else if (structure.structureType === "spawn") hostileSpawns++;
    else if (isAssaultFlattenTargetType(structure.structureType)) hostileFlattenStructures++;
  }
  return { hostileTowers, hostileSpawns, hostileFlattenStructures };
}
function countAssaultCriticalSites(sites) {
  let count = 0;
  for (const site of sites) {
    if (ASSAULT_CRITICAL_SITE_TYPES.has(site.structureType)) count++;
  }
  return count;
}

// ../../screeps-bot/src/empire/loot/loot-policy.ts
var LOOT_MAX_DANGER_COOLDOWN = CREEP_LIFE_TIME;
var LOOT_OBSERVATION_MAX_AGE = CREEP_LIFE_TIME;

// ../../screeps-bot/src/empire/missions/order-missions.ts
var DEMOLISH_MISSION_PREFIX = "demolish:";
function getDemolishMissionId(room) {
  return DEMOLISH_MISSION_PREFIX + room;
}
function readMission(id, type) {
  const mission = Memory.missions?.[id];
  return mission?.type === type ? mission : void 0;
}
function getDemolishMission(room) {
  return readMission(getDemolishMissionId(room), "demolish");
}

// ../../screeps-bot/src/room-intel-cost-matrix-policy.ts
function shouldMarkEndangeredTile(x, y, isWall) {
  return !isWall(x, y);
}
function applyIntelCostPositionsToMatrix(matrix, input) {
  for (const pos of input.obstacles) {
    matrix.set(pos.x, pos.y, 255);
  }
  for (const pos of input.endangered) {
    if (input.isWall(pos.x, pos.y)) {
      matrix.set(pos.x, pos.y, 255);
      continue;
    }
    if (matrix.get(pos.x, pos.y) === 0) {
      matrix.set(pos.x, pos.y, input.allowDanger ? 25 : 255);
    }
  }
  for (const pos of input.roads) {
    if (input.isWall(pos.x, pos.y) && !input.allowWallTunnels) {
      matrix.set(pos.x, pos.y, 255);
      continue;
    }
    if (matrix.get(pos.x, pos.y) === 0) {
      matrix.set(pos.x, pos.y, 1);
    }
  }
}

// ../../screeps-bot/src/room-intel.ts
var pendingPathfindingRefreshRooms = /* @__PURE__ */ new Set();
var RoomIntel = class {
  constructor(roomName) {
    /**
     * Returns a list of rooms connected to this one, keyed by direction.
     *
     * @return {object}
     *   Exits as returned by Game.map.getExits().
     */
    this.getExits = function() {
      return this.memory.exits || {};
    };
    this.roomName = roomName;
    const key = "intel:" + roomName;
    if (!hivemind_default.segmentMemory.has(key)) {
      hivemind_default.segmentMemory.set(key, {});
    }
    this.memory = hivemind_default.segmentMemory.get(key);
    this.roomStatus = container_default.get("RoomStatus");
  }
  /**
   * 更新房间情报。
   */
  gatherIntel() {
    const room = Game.rooms[this.roomName];
    if (!room) return;
    const intel = this.memory;
    const isNew = !intel.lastScan;
    this.registerScoutAttempt();
    let lastScanThreshold = hivemind_default.settings.get("roomIntelCacheDuration");
    lastScanThreshold *= getCpuPressureBehavior(hivemind_default.getCpuPressure()).intelCacheMultiplier;
    if (intel.lastScan && !hivemind_default.hasIntervalPassed(lastScanThreshold, intel.lastScan)) {
      if (room.controller?.owner && !room.controller.my && (intel.flattenStructureCount === void 0 || intel.hostileKeySiteCount === void 0 || intel.defenseSummary?.minBreachHits === void 0 || intel.defenseSummary?.transit === void 0 || intel.towerCount !== (room.structuresByType[STRUCTURE_TOWER] || []).length || intel.spawnCount !== (room.structuresByType[STRUCTURE_SPAWN] || []).length)) {
        this.gatherControllerIntel(room);
      }
      if (pendingPathfindingRefreshRooms.delete(room.name)) {
        this.gatherPathfindingInfo(room.structuresByType, this.getPathfindingConstructionSites(room));
      }
      this.refreshPathfindingAfterDestruction(room);
      return;
    }
    hivemind_default.log("intel", room.name).debug(intel.lastScan ? "\u8DDD\u4E0A\u6B21\u6536\u96C6\u60C5\u62A5 " + (Game.time - intel.lastScan) + " Tick\u3002" : "\u9996\u6B21\u6536\u96C6\u623F\u95F4\u60C5\u62A5\u3002");
    intel.lastScan = Game.time;
    this.gatherControllerIntel(room);
    this.gatherResourceIntel(room);
    const structures = room.structuresByType;
    this.gatherPowerIntel(structures[STRUCTURE_POWER_BANK]);
    this.gatherDepositIntel();
    this.gatherReactorIntel(room);
    this.gatherPortalIntel(structures[STRUCTURE_PORTAL]);
    this.gatherInvaderIntel(structures);
    this.gatherExitIntel(room.name);
    if (isNew) {
      this.gatherTerrainIntel();
      this.gatherStructureIntel(structures, STRUCTURE_KEEPER_LAIR);
      this.gatherStructureIntel(structures, STRUCTURE_CONTROLLER);
    }
    this.gatherAbandonedResourcesIntel(room, structures);
    this.gatherPathfindingInfo(structures, this.getPathfindingConstructionSites(room));
    container_default.get("NavMesh").generateForRoom(this.roomName);
  }
  /**
   * Commits controller status to memory.
   *
   * @param {Room} room
   *   The room to gather controller intel on.
   */
  gatherControllerIntel(room) {
    this.memory.owner = null;
    this.memory.rcl = 0;
    this.memory.ticksToDowngrade = 0;
    this.memory.hasController = typeof room.controller !== "undefined";
    if (room.controller?.owner) {
      this.memory.owner = room.controller.owner.username;
      this.memory.rcl = room.controller.level;
      this.memory.ticksToDowngrade = room.controller.ticksToDowngrade;
    }
    this.memory.towerCount = (room.structuresByType[STRUCTURE_TOWER] || []).length;
    this.memory.spawnCount = (room.structuresByType[STRUCTURE_SPAWN] || []).length;
    if (room.controller?.owner && !room.controller.my) {
      this.memory.flattenStructureCount = countAssaultClearanceStructures(room.find(FIND_HOSTILE_STRUCTURES)).hostileFlattenStructures ?? 0;
      this.memory.hostileKeySiteCount = countAssaultCriticalSites(room.find(FIND_HOSTILE_CONSTRUCTION_SITES));
    } else {
      delete this.memory.flattenStructureCount;
      delete this.memory.hostileKeySiteCount;
    }
    this.memory.safeMode = room.controller?.safeMode || 0;
    this.memory.safeModeAvailable = (room.controller?.safeModeAvailable || 0) > 0;
    this.memory.safeModeCooldown = room.controller?.safeModeCooldown || 0;
    this.memory.upgradeBlocked = room.controller?.upgradeBlocked || 0;
    if (room.controller) this.gatherControllerSlotIntel(room);
    if (room.controller?.owner && !room.controller.my) {
      const walls = (room.structuresByType[STRUCTURE_WALL] || []).map((s) => ({ x: s.pos.x, y: s.pos.y, hits: s.hits }));
      const ramparts = (room.structuresByType[STRUCTURE_RAMPART] || []).filter((s) => !s.my && !(s.owner && hivemind_default.relations.isFriendly(s.owner.username))).map((s) => ({ x: s.pos.x, y: s.pos.y, hits: s.hits }));
      const towers = (room.structuresByType[STRUCTURE_TOWER] || []).map((s) => ({ x: s.pos.x, y: s.pos.y }));
      const spawns = (room.structuresByType[STRUCTURE_SPAWN] || []).map((s) => ({ x: s.pos.x, y: s.pos.y }));
      const solidPositions = [];
      for (const source of room.find(FIND_SOURCES)) solidPositions.push({ x: source.pos.x, y: source.pos.y });
      for (const mineral of room.find(FIND_MINERALS)) solidPositions.push({ x: mineral.pos.x, y: mineral.pos.y });
      for (const deposit of room.find(FIND_DEPOSITS)) solidPositions.push({ x: deposit.pos.x, y: deposit.pos.y });
      const obstacleStructures = [];
      for (const structure of room.find(FIND_STRUCTURES)) {
        if (structure.isWalkable()) continue;
        if (structure.structureType === STRUCTURE_WALL || structure.structureType === STRUCTURE_RAMPART) continue;
        if (isAssaultPreservedStoreType(structure.structureType) || structure.structureType === STRUCTURE_CONTROLLER || structure.structureType === STRUCTURE_PORTAL || structure.structureType === STRUCTURE_KEEPER_LAIR || !(structure.hits > 0)) {
          solidPositions.push({ x: structure.pos.x, y: structure.pos.y });
        } else {
          obstacleStructures.push({ x: structure.pos.x, y: structure.pos.y, hits: structure.hits });
        }
      }
      const terrain = room.getTerrain();
      const factories = room.structuresByType[STRUCTURE_FACTORY] || [];
      let storedEnergy = (room.storage?.store.getUsedCapacity(RESOURCE_ENERGY) ?? 0) + (room.terminal?.store.getUsedCapacity(RESOURCE_ENERGY) ?? 0);
      for (const factory of factories) storedEnergy += factory.store?.getUsedCapacity(RESOURCE_ENERGY) ?? 0;
      const compounds = {};
      const addStoreCompounds = (store) => {
        if (!store) return;
        for (const resourceType of Object.keys(store)) {
          if (resourceType === RESOURCE_ENERGY) continue;
          const amount = store.getUsedCapacity(resourceType) || 0;
          if (amount > 0) compounds[resourceType] = (compounds[resourceType] ?? 0) + amount;
        }
      };
      addStoreCompounds(room.storage?.store);
      addStoreCompounds(room.terminal?.store);
      for (const lab of room.structuresByType[STRUCTURE_LAB] || []) {
        addStoreCompounds(lab.store);
      }
      let activeDefenderPower = 0;
      const activeBoostedCompounds = [];
      for (const enemy of room.find(FIND_HOSTILE_CREEPS)) {
        const username = enemy.owner?.username;
        if (!username || username === "Invader" || username === "Source Keeper" || hivemind_default.relations.isFriendly(username)) continue;
        const power = enemy.getDamageCapacity(1) + enemy.getHealCapacity(1);
        if (power > 0) activeDefenderPower += power;
        for (const part of enemy.body) {
          if (part.hits > 0 && typeof part.boost === "string") activeBoostedCompounds.push(part.boost);
        }
      }
      const defenderBoostTier = detectCombatBoostTier(compounds, activeBoostedCompounds);
      this.memory.defenseSummary = summarizeRoomDefense({
        walls,
        ramparts,
        towers,
        spawns,
        obstacleStructures,
        solidPositions,
        hasStorage: Boolean(room.storage),
        hasTerminal: Boolean(room.terminal),
        isTerrainWall: (x, y) => terrain.get(x, y) === TERRAIN_MASK_WALL,
        storedEnergy,
        defenderBoostTier,
        activeDefenderPower
      });
    } else {
      delete this.memory.defenseSummary;
    }
    if (!room.controller) {
      const invaderCores = room.structuresByType[STRUCTURE_INVADER_CORE];
      if (invaderCores && invaderCores.length > 0 && invaderCores[0].level) {
        this.memory.owner = invaderCores[0].owner.username;
        this.memory.rcl = invaderCores[0].level;
        this.memory.ticksToDowngrade = 0;
      }
    }
    this.memory.reservation = room.controller ? room.controller.reservation : {
      username: null,
      ticksToEnd: 0
    };
  }
  /**
   * 统计 controller 邻 8 格的站位情况。
   *
   * 封锁兵要占满全部可站格，贴身障碍建筑则要先拆除腾位；
   * 地形墙格直接不计入，rampart 计入障碍（目标房内均为敌方 rampart）。
   */
  gatherControllerSlotIntel(room) {
    const controller = room.controller;
    const terrain = new Room.Terrain(this.roomName);
    let slots = 0;
    let blocked = 0;
    handleMapArea(controller.pos.x, controller.pos.y, (x, y) => {
      if (x === controller.pos.x && y === controller.pos.y) return;
      if (terrain.get(x, y) === TERRAIN_MASK_WALL) return;
      slots++;
      const structures = room.lookForAt(LOOK_STRUCTURES, x, y);
      if (structures.some((structure) => isControllerSlotBlocked(structure))) blocked++;
    });
    this.memory.controllerSlots = slots;
    this.memory.blockedControllerSlots = blocked;
  }
  /**
   * Commits room resources to memory.
   *
   * @param {Room} room
   *   The room to gather resource intel on.
   */
  gatherResourceIntel(room) {
    this.memory.sources = _.map(room.find(FIND_SOURCES), (source) => ({
      x: source.pos.x,
      y: source.pos.y,
      id: source.id,
      free: source.getNumHarvestSpots()
    }));
    this.memory.minerals = [];
    const roomContainers = room.structuresByType?.[STRUCTURE_CONTAINER] || [];
    const hostiles = room.find(FIND_HOSTILE_CREEPS);
    const hostileSites = room.find(FIND_HOSTILE_CONSTRUCTION_SITES);
    for (const mineral of room.minerals) {
      const nearbyContainer = roomContainers.find((container2) => mineral.pos.inRangeTo(container2.pos, 2));
      const hasForeignActivity = this.hasForeignMineralContestActivity(mineral, hostiles, hostileSites);
      this.memory.minerals.push({
        x: mineral.pos.x,
        y: mineral.pos.y,
        id: mineral.id,
        type: mineral.mineralType,
        amount: mineral.mineralAmount,
        ...mineral.density ? { density: mineral.density } : {},
        ...mineral.ticksToRegeneration ? { regenAt: Game.time + mineral.ticksToRegeneration } : {},
        ...nearbyContainer ? { containerId: nearbyContainer.id } : {},
        ...hasForeignActivity ? { contestedAt: Game.time } : {}
      });
    }
  }
  hasForeignMineralContestActivity(mineral, hostiles, hostileSites) {
    for (const site of hostileSites) {
      if (site.my) continue;
      const username = site.owner?.username;
      if (username && hivemind_default.relations.isNpc(username)) continue;
      if (mineral.pos.inRangeTo(site.pos, 5)) return true;
    }
    for (const creep of hostiles) {
      const username = creep.owner?.username;
      if (!username || hivemind_default.relations.isNpc(username)) continue;
      if (mineral.pos.inRangeTo(creep.pos, 5)) return true;
      const hasCombatOrWork = creep.body.some(
        (part) => part.type === WORK || part.type === ATTACK || part.type === RANGED_ATTACK || part.type === HEAL
      );
      if (hasCombatOrWork) return true;
    }
    return false;
  }
  /**
   * Commits basic terrain metrics to memory.
   */
  gatherTerrainIntel() {
    this.memory.terrain = {
      exit: 0,
      wall: 0,
      swamp: 0,
      plain: 0
    };
    const terrain = new Room.Terrain(this.roomName);
    for (let x = 0; x < 50; x++) {
      for (let y = 0; y < 50; y++) {
        const tileType = terrain.get(x, y);
        if (x === 0 || y === 0 || x === 49 || y === 49) {
          if (tileType !== TERRAIN_MASK_WALL) {
            this.memory.terrain.exit++;
          }
          continue;
        }
        switch (tileType) {
          case TERRAIN_MASK_WALL:
            this.memory.terrain.wall++;
            break;
          case TERRAIN_MASK_SWAMP:
            this.memory.terrain.swamp++;
            break;
          default:
            this.memory.terrain.plain++;
        }
      }
    }
  }
  /**
   * Commits power bank status to memory.
   *
   * @param {Structure[]} powerBanks
   *   An array containing all power banks for the room.
   */
  gatherPowerIntel(powerBanks) {
    delete this.memory.power;
    const powerBank = _.first(powerBanks);
    if (!powerBank || powerBank.hits === 0 || powerBank.power === 0) return;
    hivemind_default.log("intel", this.roomName).info("\u53D1\u73B0 Power Bank\uFF0C\u542B " + powerBank.power + " Power\u3002");
    const terrain = new Room.Terrain(this.roomName);
    let numberFreeTiles = 0;
    handleMapArea(powerBank.pos.x, powerBank.pos.y, (x, y) => {
      if (terrain.get(x, y) !== TERRAIN_MASK_WALL) {
        numberFreeTiles++;
      }
    });
    this.memory.power = {
      amount: powerBank.power,
      hits: powerBank.hits,
      decays: Game.time + (powerBank.ticksToDecay || POWER_BANK_DECAY),
      freeTiles: numberFreeTiles,
      pos: packCoord({ x: powerBank.pos.x, y: powerBank.pos.y })
    };
    if (Memory.strategy) {
      if (!Memory.strategy.power) {
        Memory.strategy.power = { rooms: {} };
      }
      if (!Memory.strategy.power.rooms) {
        Memory.strategy.power.rooms = {};
      }
      if (!Memory.strategy.power.rooms[this.roomName] || !Memory.strategy.power.rooms[this.roomName].isActive) {
        Memory.strategy.power.rooms[this.roomName] = this.memory.power;
      }
    }
  }
  gatherDepositIntel() {
    delete this.memory.deposits;
    const room = Game.rooms[this.roomName];
    const deposits = room.find(FIND_DEPOSITS);
    const maxCooldown = hivemind_default.settings.get("maxDepositCooldown");
    if (deposits.length === 0) return;
    const terrain = new Room.Terrain(this.roomName);
    this.memory.deposits = [];
    for (const deposit of deposits) {
      if (!deposit || deposit.lastCooldown > maxCooldown) return;
      hivemind_default.log("intel", this.roomName).info("\u53D1\u73B0 Deposit\uFF1A" + deposit.depositType + "\u3002");
      let numberFreeTiles = 0;
      handleMapArea(deposit.pos.x, deposit.pos.y, (x, y) => {
        if (terrain.get(x, y) !== TERRAIN_MASK_WALL) {
          numberFreeTiles++;
        }
      });
      this.memory.deposits.push({
        x: deposit.pos.x,
        y: deposit.pos.y,
        id: deposit.id,
        type: deposit.depositType,
        decays: Game.time + deposit.ticksToDecay,
        cooldown: deposit.lastCooldown || 0,
        freeTiles: numberFreeTiles
      });
      if (Memory.strategy) {
        if (!Memory.strategy.deposits) {
          Memory.strategy.deposits = { rooms: {} };
        }
        if (!Memory.strategy.deposits.rooms) {
          Memory.strategy.deposits.rooms = {};
        }
        if (!Memory.strategy.deposits.rooms[this.roomName] || !Memory.strategy.deposits.rooms[this.roomName].isActive) {
          Memory.strategy.deposits.rooms[this.roomName] = { scouted: true };
        }
      }
    }
  }
  /**
   * Commits reactor status to memory.
   * 反应堆是赛季自定义对象（Season 5 / 11），不在 structuresByType 里，
   * 只能通过 FIND_REACTORS 查找；非赛季服务器上该常量不存在，直接跳过。
   */
  gatherReactorIntel(room) {
    delete this.memory.reactor;
    if (typeof FIND_REACTORS === "undefined") return;
    const reactor = room.find(FIND_REACTORS)[0];
    if (!reactor) return;
    this.memory.reactor = {
      id: reactor.id,
      x: reactor.pos.x,
      y: reactor.pos.y,
      owner: reactor.owner?.username,
      thorium: reactor.store.getUsedCapacity(RESOURCE_THORIUM),
      ticksActive: reactor.continuousWork,
      lastUpdate: Game.time
    };
  }
  /**
   * Returns known reactor info for the room, if any.
   *
   * 无视野期间按每 tick 1 钍的消耗估算剩余量。
   */
  getReactorInfo() {
    if (Game.rooms[this.roomName]) {
      cache_default.inObject(Game.rooms[this.roomName], "reactorInfo", 1, () => {
        this.gatherReactorIntel(Game.rooms[this.roomName]);
      });
    }
    if (this.memory.reactor?.lastUpdate && this.memory.reactor.lastUpdate < Game.time) {
      this.memory.reactor.thorium = estimateReactorThorium(this.memory.reactor.thorium, this.memory.reactor.lastUpdate, Game.time);
      this.memory.reactor.lastUpdate = Game.time;
    }
    return this.memory.reactor;
  }
  /**
   * Commits portal status to memory.
   *
   * @param {Structure[]} portals
   *   An array containing all power banks for the room.
   */
  gatherPortalIntel(portals) {
    delete this.memory.portals;
    delete this.memory.portalDecay;
    const targetRooms = [];
    const portalDecay = {};
    let hasDecayingPortal = false;
    for (const portal of portals || []) {
      if ("shard" in portal.destination) {
        intershard_default.registerPortal(portal);
        continue;
      }
      if (!targetRooms.includes(portal.destination.roomName)) targetRooms.push(portal.destination.roomName);
      const expiresAt = getPortalExpiry(portal.ticksToDecay, Game.time);
      if (expiresAt !== void 0) {
        portalDecay[portal.destination.roomName] = expiresAt;
        hasDecayingPortal = true;
      }
    }
    if (targetRooms.length > 0) {
      this.memory.portals = targetRooms;
      if (hasDecayingPortal) this.memory.portalDecay = portalDecay;
    }
  }
  getRoomPortals() {
    if (!this.memory.portals) return [];
    if (!this.memory.portalDecay) return this.memory.portals;
    return this.memory.portals.filter((destination) => isPortalExpectedAlive(this.memory.portalDecay[destination], Game.time));
  }
  /**
   * Commits structure status to memory.
   *
   * @param {object} structures
   *   An object containing Arrays of structures, keyed by structure type.
   * @param {string} structureType
   *   The type of structure to gather intel on.
   */
  gatherStructureIntel(structures, structureType) {
    if (!this.memory.structures) this.memory.structures = {};
    this.memory.structures[structureType] = {};
    for (const structure of structures[structureType] || []) {
      this.memory.structures[structureType][structure.id] = {
        x: structure.pos.x,
        y: structure.pos.y,
        hits: structure.hits,
        hitsMax: structure.hitsMax
      };
    }
  }
  /**
   * Commits abandoned resources to memory.
   *
   * @param {object} structures
   *   An object containing Arrays of structures, keyed by structure type.
   * @param {object[]} ruins
   *   An array of Ruin objects.
   */
  gatherAbandonedResourcesIntel(room, structures) {
    if (!this.roomStatus.hasRoom(this.roomName)) return;
    const origin = this.roomStatus.getOrigin(this.roomName);
    const roomMemory = Memory.rooms[origin];
    if (!roomMemory) return;
    if (!Game.rooms[origin] || !Game.rooms[origin].isMine()) {
      delete roomMemory.abandonedResources;
      return;
    }
    if (!roomMemory.abandonedResources) roomMemory.abandonedResources = {};
    delete roomMemory.abandonedResources[this.roomName];
    if (this.memory.owner) return;
    const ruins = room.find(FIND_RUINS);
    const tombstones = room.find(FIND_TOMBSTONES);
    const resources = {};
    const collections = [structures[STRUCTURE_STORAGE], structures[STRUCTURE_TERMINAL], structures[STRUCTURE_CONTAINER], ruins, tombstones];
    _.each(collections, (objects) => {
      _.each(objects, (object) => {
        _.each(object.store, (amount, resourceType) => {
          resources[resourceType] = (resources[resourceType] || 0) + amount;
        });
      });
    });
    _.each(room.find(FIND_DROPPED_RESOURCES), (resource) => {
      if (resource.amount < 1e3) return;
      resources[resource.resourceType] = (resources[resource.resourceType] || 0) + resource.amount;
    });
    if (Object.keys(resources).length === 0) return;
    roomMemory.abandonedResources[this.roomName] = resources;
  }
  gatherExitIntel(roomName) {
    this.memory.exits = getTerrainRoomExits(roomName);
  }
  /**
   * Commits info about invader outposts to memory.
   *
   * @param {object} structures
   *   An object containing Arrays of structures, keyed by structure type.
   */
  gatherInvaderIntel(structures) {
    delete this.memory.invaderInfo;
    const core = _.first(structures[STRUCTURE_INVADER_CORE]);
    if (!core) return;
    this.memory.invaderInfo = {
      level: core.level,
      active: !isInvaderCoreDeploying(core),
      activates: isInvaderCoreDeploying(core) ? Game.time + core.ticksToDeploy : void 0,
      collapses: null,
      pos: encodePosition(core.pos)
    };
    for (const effect of core.effects) {
      if (effect.effect === EFFECT_COLLAPSE_TIMER) {
        this.memory.invaderInfo.collapses = Game.time + effect.ticksRemaining;
      }
    }
  }
  /** 参与寻路的工地：自己的，加上盟友房里盟友的。 */
  getPathfindingConstructionSites(room) {
    if (room.controller && !room.controller.my && room.controller.owner && hivemind_default.relations.isFriendly(room.controller.owner.username)) {
      return _.groupBy(
        room.find(FIND_CONSTRUCTION_SITES, {
          filter: (site) => site.my || hivemind_default.relations.isFriendly(site.owner.username)
        }),
        "structureType"
      );
    }
    return _.groupBy(room.find(FIND_MY_CONSTRUCTION_SITES), "structureType");
  }
  /**
   * 两次情报扫描之间，有拆除单在作业的房里城墙或路障被拆掉：立刻重算路障坐标，
   * 否则寻路要等下次扫描（约 500 tick）才认出拆开的格子能走。只看拆除单目标房，读事件日志不贵。
   */
  refreshPathfindingAfterDestruction(room) {
    const isDemolishTarget = Boolean(getDemolishMission(room.name));
    const isAssaultTarget = Object.values(Memory.assault?.plans || {}).some((plan) => !plan.cancelled && plan.targets?.includes(room.name));
    if (!shouldCheckPathingDestruction({ isDemolishTarget, isOwnedRoom: room.isMine(), isAssaultTarget })) return;
    if (!hasPathingDestruction(room.getEventLog(), EVENT_OBJECT_DESTROYED, OBSTACLE_OBJECT_TYPES)) return;
    this.gatherPathfindingInfo(room.structuresByType, this.getPathfindingConstructionSites(room));
    container_default.get("NavMesh").generateForRoom(this.roomName);
  }
  /**
   * 矿点开采解锁或终止状态变化时，即时重算可见房间的寻路底图坐标（无需等 500t 扫描冷却）；
   * 若当前处于迷雾中，则登记待刷新标记，待下次获得视野时立即重算并清理陈旧危险格。
   */
  refreshPathfindingInfo(room = Game.rooms[this.roomName], refreshAdjacentKeeperExits = true) {
    invalidateCostMatrixCache(this.roomName);
    if (!room) {
      pendingPathfindingRefreshRooms.add(this.roomName);
      return false;
    }
    pendingPathfindingRefreshRooms.delete(this.roomName);
    this.gatherPathfindingInfo(room.structuresByType, this.getPathfindingConstructionSites(room));
    if (refreshAdjacentKeeperExits && (room.structuresByType[STRUCTURE_KEEPER_LAIR] || []).length > 0) {
      for (const adjacentRoomName of Object.values(this.getExits())) {
        if (!adjacentRoomName) continue;
        const adjacentRoom = Game.rooms[adjacentRoomName];
        if (adjacentRoom) {
          getRoomIntel(adjacentRoomName).refreshPathfindingInfo(adjacentRoom, false);
        } else {
          pendingPathfindingRefreshRooms.add(adjacentRoomName);
          invalidateCostMatrixCache(adjacentRoomName);
        }
      }
    }
    return true;
  }
  /**
   * Commits pathfinding matrix to memory.
   *
   * @param {object} structures
   *   An object containing Arrays of structures, keyed by structure type.
   * @param {object} constructionSites
   *   An object containing Arrays of construction sites, keyed by structure type.
   */
  gatherPathfindingInfo(structures, constructionSites) {
    const prevCostPositions = this.memory.costPositions;
    const obstaclePositions = this.generateObstacleList(this.roomName, structures, constructionSites);
    const nextCostPositions = [
      packCoordList(obstaclePositions.obstacles.map(deserializeCoords)),
      packCoordList(obstaclePositions.roads.map(deserializeCoords)),
      packCoordList(obstaclePositions.endangered.map(deserializeCoords))
    ];
    this.memory.costPositions = nextCostPositions;
    if (hasCostPositionsChanged(prevCostPositions, nextCostPositions)) {
      invalidateCostMatrixCache(this.roomName);
    }
    if (hasNavPathingTopologyChanged(prevCostPositions, nextCostPositions)) {
      container_default.get("NavMesh").invalidateRoom(this.roomName);
    }
  }
  /**
   * Generates an obstacle list as an alternative to cost matrixes.
   *
   * @param {string} roomName
   *   Name of the room to generate an obstacle list for.
   * @param {object} structures
   *   Arrays of structures to navigate around, keyed by structure type.
   * @param {object} constructionSites
   *   Arrays of construction sites to navigate around, keyed by structure type.
   *
   * @return {object}
   *   An object containing encoded room positions in the following keys:
   *   - obstacles: Any positions a creep cannot move through.
   *   - roads: Any positions where a creep travels with road speed.
   */
  generateObstacleList(roomName, structures, constructionSites) {
    const result = {
      obstacles: [],
      roads: [],
      endangered: []
    };
    const terrain = Game.map.getRoomTerrain(roomName);
    const isWall = (x, y) => (terrain.get(x, y) & TERRAIN_MASK_WALL) !== 0;
    markBuildings(
      roomName,
      structures,
      constructionSites,
      (structure) => {
        const location = serializeCoords(structure.pos.x, structure.pos.y);
        if (!result.roads.includes(location)) {
          result.roads.push(location);
        }
      },
      (structure) => {
        const location = serializeCoords(structure.pos.x, structure.pos.y);
        if (!result.obstacles.includes(location)) {
          result.obstacles.push(location);
        }
      },
      (x, y) => {
        if (!shouldMarkEndangeredTile(x, y, isWall)) return;
        const location = serializeCoords(x, y);
        if (!result.endangered.includes(location)) {
          result.endangered.push(location);
        }
      }
    );
    return result;
  }
  /**
   * Gets coordinates of all known roads in the room.
   */
  getRoadCoords() {
    if (!this.memory.costPositions) return [];
    return unpackCoordList(this.memory.costPositions[1]);
  }
  /**
   * Returns number of ticks since intel on this room was last gathered.
   *
   * @return {number}
   *   Number of ticks since intel was last gathered in this room.
   */
  getAge() {
    return Game.time - (this.memory.lastScan || -1e5);
  }
  /**
   * 房间是否有 controller（可被 claim 的房间类型，不表示当前可占领）。
   */
  hasController() {
    if (this.memory.hasController) return true;
    return false;
  }
  /**
   * 房间是否被其他玩家占领或预约。
   */
  isClaimedByOther() {
    return this.isOwnedByOther() || this.isReservedByOther();
  }
  isSourceKeeperRoom() {
    return !this.hasController() && this.getSourcePositions().length > 0;
  }
  /**
   * Gets info about a room's reservation status.
   */
  getReservationStatus() {
    const reservation = this.memory.reservation;
    if (!reservation) return null;
    return {
      username: reservation.username,
      ticksToEnd: Math.min(CONTROLLER_RESERVE_MAX, Math.max(0, reservation.ticksToEnd - this.getAge()))
    };
  }
  /**
   * 房间是否被其他玩家占领（不含自己）。
   */
  isOwnedByOther() {
    if (!this.memory.owner) return false;
    if (this.memory.owner !== getUsername()) return true;
    return false;
  }
  /**
   * 房间是否被其他玩家预约（不含自己）。
   */
  isReservedByOther() {
    return Boolean(this.memory.reservation?.username && this.memory.reservation.username !== getUsername());
  }
  getOwner() {
    return this.memory.owner;
  }
  /**
   * Returns this room's last known rcl level.
   *
   * @return {number}
   *   Controller level of this room.
   */
  getRcl() {
    return this.memory.rcl || 0;
  }
  /** 上次扫描时房内塔的数量（不区分归属与有无能量）。 */
  getTowerCount() {
    return this.memory.towerCount || 0;
  }
  /**
   * Returns position of energy sources in the room.
   *
   * @return {object[]}
   *   An Array of ob objects containing id, x and y position of the source.
   */
  getSourcePositions() {
    return this.memory.sources || [];
  }
  /**
   * Returns type of mineral source in the room, if available.
   *
   * @return {string}
   *   Type of this room's mineral source.
   */
  getMineralTypes() {
    const result = [];
    for (const mineral of this.memory.minerals || []) {
      result.push(mineral.type);
    }
    return result;
  }
  /**
   * Returns position of mineral deposit in the room.
   *
   * @return {object}
   *   An Object containing id, type, x and y position of the mineral deposit.
   */
  getMineralPositions() {
    return this.memory.minerals || [];
  }
  getMineralTicksToRegeneration(now = Game.time) {
    const result = {};
    for (const mineral of this.memory.minerals || []) {
      result[mineral.type] = mineral.regenAt ? Math.max(0, mineral.regenAt - now) : 0;
    }
    return result;
  }
  getMineralAmounts() {
    const result = {};
    for (const mineral of this.memory.minerals || []) {
      result[mineral.type] = mineral.amount;
    }
    return result;
  }
  getDepositInfo() {
    return this.memory.deposits;
  }
  /**
   * Returns a cost matrix for the given room.
   *
   * @return {PathFinder.CostMatrix}
   *   A cost matrix representing this room.
   */
  getBaseCostMatrix(allowDanger) {
    let obstaclePositions = null;
    if (this.memory.costPositions) {
      obstaclePositions = {
        obstacles: unpackCoordListAsPosList(this.memory.costPositions[0], this.roomName),
        roads: unpackCoordListAsPosList(this.memory.costPositions[1], this.roomName),
        endangered: unpackCoordListAsPosList(this.memory.costPositions[2] || "", this.roomName)
      };
    }
    const terrain = Game.map.getRoomTerrain(this.roomName);
    const isWall = (x, y) => (terrain.get(x, y) & TERRAIN_MASK_WALL) !== 0;
    const matrix = new PathFinder.CostMatrix();
    if (obstaclePositions) {
      let endangered = obstaclePositions.endangered;
      const keeperLairsMap = this.memory.structures?.[STRUCTURE_KEEPER_LAIR];
      if (!allowDanger && endangered.length > 0 && keeperLairsMap) {
        const keeperLairs = Object.values(keeperLairsMap);
        if (keeperLairs.length > 0) {
          const sources = this.getSourcePositions();
          const minerals = this.getMineralPositions();
          const operation = Game.operationsByType?.mining?.["mine:" + this.roomName];
          const guardedResources = getGuardedKeeperResources({
            roomName: this.roomName,
            state: { remoteHarvestingRooms: Memory.strategy?.remoteHarvesting?.rooms, operations: Memory.operations },
            sources,
            minerals,
            miningLocations: operation?.getMiningLocations?.()
          });
          endangered = filterUnlockedEndangeredTiles({
            endangered,
            allResources: [...sources, ...minerals],
            guardedResources,
            keeperLairs
          });
        }
      }
      applyIntelCostPositionsToMatrix(matrix, {
        obstacles: obstaclePositions.obstacles,
        roads: obstaclePositions.roads,
        endangered,
        allowDanger: Boolean(allowDanger),
        isWall,
        allowWallTunnels: Boolean(Game.rooms[this.roomName]?.isMine())
      });
    }
    if (Game.rooms[this.roomName]?.isMine() && Game.rooms[this.roomName]?.roomPlanner) {
      for (const pos of Game.rooms[this.roomName].roomPlanner.getLocations("bay_center")) {
        if (isWall(pos.x, pos.y)) continue;
        if (matrix.get(pos.x, pos.y) <= 20) {
          matrix.set(pos.x, pos.y, 20);
        }
      }
      _.each(Game.rooms[this.roomName].find(FIND_MY_CONSTRUCTION_SITES), (site) => {
        if (site.isWalkable()) return;
        matrix.set(site.pos.x, site.pos.y, 255);
      });
      for (const rampart of Game.rooms[this.roomName].myStructuresByType[STRUCTURE_RAMPART] || []) {
        const matrixCost = matrix.get(rampart.pos.x, rampart.pos.y);
        if (matrixCost < 255) continue;
        const structuresHere = rampart.pos.lookFor(LOOK_STRUCTURES);
        const sitesHere = rampart.pos.lookFor(LOOK_CONSTRUCTION_SITES);
        const hasBlockingStructure = structuresHere.some((structure) => structure.structureType === STRUCTURE_PORTAL || OBSTACLE_OBJECT_TYPES.includes(structure.structureType));
        const hasBlockingSite = sitesHere.some((site) => !site.isWalkable());
        if (isStaleRampartObstacleTile({ matrixCost, hasBlockingStructure, hasBlockingSite })) {
          matrix.set(rampart.pos.x, rampart.pos.y, structuresHere.some((structure) => structure.structureType === STRUCTURE_ROAD) ? 1 : 0);
        }
      }
    }
    return matrix;
  }
  /**
   * Checks whether there is a previously generated cost matrix for this room.
   *
   * @return {bool}
   *   Whether a cost matrix has previously been generated for this room.
   */
  hasCostMatrixData() {
    if (this.memory.costPositions) return true;
    return false;
  }
  hasEndangeredPositions() {
    return Boolean(this.memory.costPositions?.[2]);
  }
  /**
   * Returns position of the Controller structure in this room.
   *
   * @return {RoomPosition}
   *   Position of this room's controller.
   */
  getControllerPosition() {
    if (!this.memory.structures || !this.memory.structures[STRUCTURE_CONTROLLER]) return this.getFallbackControllerPosition();
    const controller = _.sample(this.memory.structures[STRUCTURE_CONTROLLER]);
    if (!controller) return this.getFallbackControllerPosition();
    return new RoomPosition(controller.x, controller.y, this.roomName);
  }
  getFallbackControllerPosition() {
    return Game.rooms[this.roomName]?.controller?.pos;
  }
  getControllerReservePositionCount() {
    return cache_default.inHeap("controllerReservePositionCount:" + this.roomName, CREEP_LIFE_TIME, () => {
      const position = this.getControllerPosition();
      if (!position) return 0;
      const terrain = new Room.Terrain(this.roomName);
      let count = 0;
      const costMatrix = this.getBaseCostMatrix();
      handleMapArea(position.x, position.y, (x, y) => {
        if (x === position.x && y === position.y) return;
        if (costMatrix.get(x, y) >= 100) return;
        if (terrain.get(x, y) === TERRAIN_MASK_WALL) return;
        count++;
      });
      return count;
    });
  }
  /**
   * Returns position and id of certain structures.
   *
   * @param {string} structureType
   *   The type of structure to get info on.
   *
   * @return {object}
   *   An object keyed by structure id. The stored objects contain the properties
   *   x, y, hits and hitsMax.
   */
  getStructures(structureType) {
    if (!this.memory.structures || !this.memory.structures[structureType]) return {};
    return this.memory.structures[structureType];
  }
  /**
   * Returns number of tiles of a certain type in a room.
   *
   * @param {string} type
   *   Tile type. Can be one of `plain`, `swamp`, `wall` or `exit`.
   *
   * @return {number}
   *   Number of tiles of the given type in this room.
   */
  countTiles(type) {
    if (!this.memory.terrain) return 0;
    return this.memory.terrain[type] || 0;
  }
  /**
   * Returns which exits of a room are considered safe.
   *
   * This is usually when they are dead ends or link up with other rooms
   * owned by us that are sufficiently defensible.
   *
   * @param {object} options
   *   Further options for calculation, possible keys are:
   *   - safe: An array of room names which are considered safe no matter what.
   *   - unsafe: An array of room names which are considered unsafe no matter what.
   *
   * @return {object}
   *   An object describing adjacent room status, containing the following keys:
   *   - directions: An object with keys N, E, S, W of booleans describing
   *     whether that exit direction is considered safe.
   *   - safeRooms: An array of room names that are considered safe and nearby.
   */
  calculateAdjacentRoomSafety(options) {
    return cache_default.inHeap("adjacentSafety:" + this.roomName, 100, () => {
      if (!this.memory.exits) {
        return {
          directions: {
            N: false,
            E: false,
            S: false,
            W: false
          },
          safeRooms: []
        };
      }
      if (Memory.rooms[this.roomName]?.isStripmine) {
        return {
          directions: {
            N: false,
            E: false,
            S: false,
            W: false
          },
          safeRooms: []
        };
      }
      const dirMap = {
        [TOP]: "N",
        [RIGHT]: "E",
        [BOTTOM]: "S",
        [LEFT]: "W"
      };
      this.newStatus = {
        N: true,
        E: true,
        S: true,
        W: true
      };
      const openList = {};
      const closedList = {};
      this.joinedDirs = {};
      this.otherSafeRooms = options ? options.safe || [] : [];
      this.otherUnsafeRooms = options ? options.unsafe || [] : [];
      for (const moveDir in this.memory.exits) {
        const dir = dirMap[moveDir];
        const roomName = this.memory.exits[moveDir];
        this.addAdjacentRoomToCheck(roomName, openList, { dir, range: 0 });
      }
      while (_.size(openList) > 0) {
        let minRange = null;
        for (const roomName in openList) {
          if (!minRange || minRange.range > openList[roomName].range) {
            minRange = openList[roomName];
          }
        }
        delete openList[minRange.room];
        closedList[minRange.room] = minRange;
        this.handleAdjacentRoom(minRange, openList, closedList);
      }
      for (const dir1 of _.keys(this.joinedDirs)) {
        for (const dir2 of _.keys(this.joinedDirs[dir1])) {
          this.newStatus[dir1] = this.newStatus[dir1] && this.newStatus[dir2];
          this.newStatus[dir2] = this.newStatus[dir1] && this.newStatus[dir2];
        }
      }
      const safeRooms = [];
      for (const roomName of _.keys(closedList)) {
        const roomDir = closedList[roomName].origin;
        if (this.newStatus[roomDir]) {
          safeRooms.push(roomName);
        }
      }
      return {
        directions: this.newStatus,
        safeRooms
      };
    });
  }
  /**
   * Adds a room to check for adjacent safe rooms.
   *
   * @param {string} roomName
   *   Name of the room to add.
   * @param {object} openList
   *   List of rooms that still need checking.
   * @param {object} base
   *   Information about the room this operation is base on.
   */
  addAdjacentRoomToCheck(roomName, openList, base) {
    if (!this.isPotentiallyUnsafeRoom(roomName)) return;
    openList[roomName] = {
      range: base.range + 1,
      origin: base.dir,
      room: roomName
    };
  }
  isPotentiallyUnsafeRoom(roomName) {
    if (this.otherUnsafeRooms.includes(roomName)) return true;
    if (this.otherSafeRooms.includes(roomName)) return false;
    if (Game.rooms[roomName] && Game.rooms[roomName].isMine()) {
      if (Game.rooms[roomName].controller.level >= Math.min(5, this.getRcl() - 1) && !Game.rooms[roomName].isEvacuating() && !Game.rooms[roomName].isStripmine()) return false;
      if (roomName === this.roomName) return false;
    }
    return true;
  }
  /**
   * Check if a room counts as safe room.
   *
   * @param {object} roomData
   *   Info about the room we're checking.
   * @param {object} openList
   *   List of rooms that still need checking.
   * @param {object} closedList
   *   List of rooms that have been checked.
   */
  handleAdjacentRoom(roomData, openList, closedList) {
    const roomIntel = getRoomIntel(roomData.room);
    if (roomIntel.getAge() > 1e5) {
      this.newStatus[roomData.origin] = false;
      return;
    }
    for (const roomName of _.values(roomIntel.getExits())) {
      if (roomData.range >= 3) {
        this.newStatus[roomData.origin] = false;
        break;
      }
      const found = openList[roomName] || closedList[roomName];
      if (found) {
        if (found.origin !== roomData.origin) {
          if (!this.joinedDirs[found.origin]) {
            this.joinedDirs[found.origin] = {};
          }
          this.joinedDirs[found.origin][roomData.origin] = true;
        }
        continue;
      }
      this.addAdjacentRoomToCheck(roomName, openList, { dir: roomData.origin, range: roomData.range });
    }
  }
  /**
   * Registers a scout attempting to reach this room.
   */
  registerScoutAttempt() {
    this.memory.lastScout = Game.time;
  }
  /**
   * Determiness the last time a scout was assigned to this room.
   *
   * @return {number}
   *   Game tick when a scout attempt was last registered, or 0.
   */
  getLastScoutAttempt() {
    return this.memory.lastScout || -1e5;
  }
};
var intelCache = {};
function getRoomIntel(roomName) {
  if (!hivemind_default.segmentMemory.isReady()) throw new Error("Memory is not ready to generate room intel for room " + roomName + ".");
  if (!intelCache[roomName]) {
    intelCache[roomName] = new RoomIntel(roomName);
  }
  return intelCache[roomName];
}
global.getRoomIntel = getRoomIntel;

// ../../screeps-bot/src/room/planner/room-plan-scorer.ts
var RoomPlanScorer = class {
  constructor(roomName) {
    this.roomName = roomName;
  }
  getScore(plan, exitMatrix, wallMatrix) {
    const score = {};
    score.structures = this.getPlannedBuildingsScore(plan);
    score.maintenance = this.getRequiredMaintenanceScore(plan);
    score.towers = this.getAverageTowerScore(plan);
    score.defense = this.getDefensibilityScore(plan, exitMatrix);
    score.distance = this.getTravelDistancesScore(plan);
    score.refill = this.getSpawnRefillScore(plan);
    score.total = _.sum(score);
    return score;
  }
  getPlannedBuildingsScore(plan) {
    let score = 0;
    score += 0.01 * this.getPlannedAmount(plan, STRUCTURE_EXTENSION);
    score += 0.01 * this.getPlannedAmount(plan, STRUCTURE_FACTORY);
    score += 0.01 * this.getPlannedAmount(plan, STRUCTURE_OBSERVER);
    score += 0.02 * this.getPlannedAmount(plan, STRUCTURE_LAB);
    score += 0.02 * this.getPlannedAmount(plan, STRUCTURE_NUKER);
    score += 0.05 * this.getPlannedAmount(plan, STRUCTURE_EXTRACTOR);
    score += 0.05 * this.getPlannedAmount(plan, STRUCTURE_POWER_SPAWN);
    score += 0.1 * this.getPlannedAmount(plan, STRUCTURE_SPAWN);
    score += 0.2 * this.getPlannedAmount(plan, STRUCTURE_TERMINAL);
    score += 0.2 * this.getPlannedAmount(plan, STRUCTURE_TOWER);
    score += Number(this.getPlannedAmount(plan, STRUCTURE_STORAGE));
    return score;
  }
  getPlannedAmount(plan, structureType) {
    return Math.min(plan.getPositions(structureType).length, CONTROLLER_STRUCTURES[structureType]?.[8] ?? 2500);
  }
  /**
   * spawn 旁能量缓冲的结构能力分。
   *
   * spawn 2 格内有容器时，填能可以由固定岗零移动完成（快填区电池位、
   * 矿边贴源容器的 spawn 都满足）。距离模型看不到固定岗省下的 CPU 与
   * 搬运趟数，用每 spawn 固定分体现；奖励的是结构性质，不指名快填区。
   */
  getSpawnRefillScore(plan) {
    const containerPositions = plan.getPositions(STRUCTURE_CONTAINER);
    if (containerPositions.length === 0) return 0;
    let score = 0;
    for (const spawnPosition of plan.getPositions(STRUCTURE_SPAWN)) {
      const nearestRange = Math.min(...containerPositions.map((containerPosition) => spawnPosition.getRangeTo(containerPosition)));
      if (nearestRange <= 2) score += 0.15;
    }
    return score;
  }
  getRequiredMaintenanceScore(plan) {
    let score = 0;
    score -= 1e-3 * this.getPlannedAmount(plan, STRUCTURE_RAMPART) * RAMPART_DECAY_AMOUNT / RAMPART_DECAY_TIME;
    score -= 1e-3 * plan.getPositions(BACKLINE_RAMPART_LOCATION).length * RAMPART_DECAY_AMOUNT / RAMPART_DECAY_TIME;
    score -= 1e-3 * this.getPlannedAmount(plan, STRUCTURE_CONTAINER) * CONTAINER_DECAY / CONTAINER_DECAY_TIME_OWNED;
    const terrain = new Room.Terrain(this.roomName);
    for (const position of [...plan.getPositions(STRUCTURE_ROAD), ...plan.getPositions(BACKLINE_ROAD_LOCATION)]) {
      let factor = 2e-3;
      if (terrain.get(position.x, position.y) === TERRAIN_MASK_SWAMP) factor *= CONSTRUCTION_COST_ROAD_SWAMP_RATIO;
      if (terrain.get(position.x, position.y) === TERRAIN_MASK_WALL) factor *= CONSTRUCTION_COST_ROAD_WALL_RATIO;
      score -= factor * ROAD_DECAY_AMOUNT / ROAD_DECAY_TIME;
    }
    return score;
  }
  getAverageTowerScore(plan) {
    const ramparts = plan.getPositions(STRUCTURE_RAMPART);
    const towers = plan.getPositions(STRUCTURE_TOWER);
    if (towers.length === 0 || ramparts.length === 0) return 0;
    let total = 0;
    for (const rampartPosition of ramparts) {
      for (const towerPosition of towers) {
        total += this.getTowerEffectScore(towerPosition, rampartPosition);
      }
    }
    return 0.2 * total / ramparts.length;
  }
  /**
   * Determines tower efficiency by range.
   *
   * @return {number}
   *   Between 0 for least efficient and 1 for highest efficiency.
   */
  getTowerEffectScore(pos, otherPos) {
    const effectiveRange = Math.min(Math.max(pos.getRangeTo(otherPos) + 2, TOWER_OPTIMAL_RANGE), TOWER_FALLOFF_RANGE);
    return 1 - (effectiveRange - TOWER_OPTIMAL_RANGE) / (TOWER_FALLOFF_RANGE - TOWER_OPTIMAL_RANGE);
  }
  getDefensibilityScore(plan, exitMatrix) {
    if (!exitMatrix) return 0;
    let total = 0;
    const ramparts = plan.getPositions(STRUCTURE_RAMPART);
    for (const rampartPosition of ramparts) {
      const exitDistance = exitMatrix.get(rampartPosition.x, rampartPosition.y);
      if (exitDistance < 6) total += (6 - exitDistance) * (6 - exitDistance);
    }
    return -3e-3 * total - 1e-3 * this.getPlannedAmount(plan, "wall.quad");
  }
  getTravelDistancesScore(plan) {
    const matrix = plan.createNavigationMatrix();
    const roomIntel = getRoomIntel(this.roomName);
    let total = 0;
    const spawnGoals = _.map(plan.getPositions(STRUCTURE_SPAWN), (spawnPosition) => ({ pos: spawnPosition, range: 1 }));
    total -= 3e-3 * _.sum(_.map(plan.getPositions("harvester"), (harvestPosition) => this.getPathLength(harvestPosition, spawnGoals, matrix)));
    const upgraderPosition = _.sample(plan.getPositions("upgrader.0")) || _.sample(plan.getPositions("container.controller")) || roomIntel.getControllerPosition();
    total -= 2e-3 * this.getPathLength(upgraderPosition, spawnGoals, matrix);
    for (const mineralInfo of roomIntel.getMineralPositions()) {
      const mineralPosition = new RoomPosition(mineralInfo.x, mineralInfo.y, this.roomName);
      total -= 1e-3 * this.getPathLength(mineralPosition, spawnGoals, matrix);
    }
    const roomCenter = _.sample(plan.getPositions("center")) || _.sample(plan.getPositions(STRUCTURE_STORAGE));
    total -= 5e-3 * _.sum(_.map(plan.getPositions("bay_center"), (bayPosition) => this.getPathLength(bayPosition, roomCenter, matrix)));
    total -= 1e-3 * _.sum(_.map(plan.getPositions("harvester"), (harvestPosition) => this.getPathLength(harvestPosition, roomCenter, matrix)));
    total -= 5e-3 * _.sum(_.map(plan.getPositions(STRUCTURE_SPAWN), (spawnPosition) => this.getPathLength(spawnPosition, roomCenter, matrix)));
    total -= 0.01 * _.sum(_.map(plan.getPositions("container.spawn"), (batteryPosition) => this.getPathLength(batteryPosition, roomCenter, matrix)));
    total -= 0.01 * this.getPathLength(upgraderPosition, roomCenter, matrix);
    total -= 1e-3 * _.sum(_.map(plan.getPositions("lab"), (harvestPosition) => this.getPathLength(harvestPosition, roomCenter, matrix)));
    total -= 1e-3 * _.sum(_.map(plan.getPositions("tower"), (towerPosition) => this.getPathLength(towerPosition, roomCenter, matrix)));
    return total;
  }
  getPathLength(from, to, matrix) {
    const result = PathFinder.search(from, to, {
      roomCallback: () => matrix,
      plainCost: 2,
      swampCost: 10,
      maxRooms: 1
    });
    if (result.incomplete) return 1e3;
    return result.path.length;
  }
};

// ../../screeps-bot/src/utils/pathing/mincut.ts
var UNWALKABLE = -1;
var NORMAL = 0;
var PROTECTED = 1;
var TO_EXIT = 2;
var EXIT = 3;
var TUNNEL = 4;
var infinity = Number.MAX_VALUE;
var surroundingTiles = [
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1]
];
var roomCorners = [
  [
    [1, 1],
    [1, 2],
    [2, 1]
  ],
  [
    [48, 1],
    [48, 2],
    [47, 1]
  ],
  [
    [1, 48],
    [1, 47],
    [2, 48]
  ],
  [
    [48, 48],
    [48, 47],
    [47, 48]
  ]
];
function generateTerrainArray(isWall, bounds, isTunnel) {
  if (!bounds) bounds = { x1: 0, y1: 0, x2: 49, y2: 49 };
  const roomArray = Array.from({ length: 50 }).fill(0).map(() => Array.from({ length: 50 }).fill(UNWALKABLE));
  for (let x = bounds.x1; x <= bounds.x2; x++) {
    for (let y = bounds.y1; y <= bounds.y2; y++) {
      if (!isWall(x, y)) {
        roomArray[x][y] = NORMAL;
        if (x === 0 || y === 0 || x === 49 || y === 49) {
          roomArray[x][y] = EXIT;
        }
      } else if (isTunnel?.(x, y) && x > 0 && x < 49 && y > 0 && y < 49) {
        roomArray[x][y] = TUNNEL;
      }
    }
  }
  for (let y = 1; y < 49; y++) {
    if (roomArray[0][y - 1] === EXIT || roomArray[0][y] === EXIT || roomArray[0][y + 1] === EXIT) {
      roomArray[1][y] = TO_EXIT;
    }
    if (roomArray[49][y - 1] === EXIT || roomArray[49][y] === EXIT || roomArray[49][y + 1] === EXIT) {
      roomArray[48][y] = TO_EXIT;
    }
  }
  for (let x = 1; x < 49; x++) {
    if (roomArray[x - 1][0] === EXIT || roomArray[x][0] === EXIT || roomArray[x + 1][0] === EXIT) {
      roomArray[x][1] = TO_EXIT;
    }
    if (roomArray[x - 1][49] === EXIT || roomArray[x][49] === EXIT || roomArray[x + 1][49] === EXIT) {
      roomArray[x][48] = TO_EXIT;
    }
  }
  const protectedExitTiles = addProtectedExitsToRoomArray(roomArray, bounds);
  modifyProblematicProtectedExits(roomArray, protectedExitTiles);
  for (let y = 1; y < 49; y++) {
    roomArray[0][y] = UNWALKABLE;
    roomArray[49][y] = UNWALKABLE;
  }
  for (let x = 1; x < 49; x++) {
    roomArray[x][0] = UNWALKABLE;
    roomArray[x][49] = UNWALKABLE;
  }
  return roomArray;
}
function addProtectedExitsToRoomArray(roomArray, bounds) {
  const protectedExitTiles = {};
  for (let i = 1; i < 49; i++) {
    if (bounds.protectTopExits) protectExitTile(roomArray, i, 1, protectedExitTiles);
    if (bounds.protectBottomExits) protectExitTile(roomArray, i, 48, protectedExitTiles);
    if (bounds.protectLeftExits) protectExitTile(roomArray, 1, i, protectedExitTiles);
    if (bounds.protectRightExits) protectExitTile(roomArray, 48, i, protectedExitTiles);
  }
  return protectedExitTiles;
}
function protectExitTile(roomArray, x, y, protectedExitTiles) {
  if (roomArray[x][y] !== TO_EXIT) return;
  roomArray[x][y] = PROTECTED;
  protectedExitTiles[x + 50 * y] = true;
  for (const [dx, dy] of surroundingTiles) {
    if (roomArray[x + dx][y + dy] !== NORMAL) continue;
    roomArray[x + dx][y + dy] = PROTECTED;
  }
}
function modifyProblematicProtectedExits(roomArray, protectedExitTiles) {
  for (const corner of roomCorners) {
    let hasProtectedTile = false;
    let hasForbiddenTile = false;
    for (const coords of corner) {
      if (roomArray[coords[0]][coords[1]] === PROTECTED) hasProtectedTile = true;
      if (roomArray[coords[0]][coords[1]] === TO_EXIT) hasForbiddenTile = true;
    }
    if (hasForbiddenTile && hasProtectedTile) {
      floodFillUnprotectedExit(roomArray, corner, protectedExitTiles);
    }
  }
}
function floodFillUnprotectedExit(roomArray, corner, protectedExitTiles) {
  const queue = [];
  for (const [x, y] of corner) {
    if (roomArray[x][y] === PROTECTED) queue.push([x, y]);
  }
  while (queue.length > 0) {
    const [x, y] = queue.splice(0, 1)[0];
    if (roomArray[x][y] === PROTECTED) {
      roomArray[x][y] = protectedExitTiles[x + 50 * y] ? TO_EXIT : NORMAL;
      for (const [dx, dy] of surroundingTiles) {
        if (roomArray[x + dx][y + dy] === PROTECTED) {
          queue.push([x + dx, y + dy]);
        }
      }
    }
  }
}
var Graph = class {
  /**
   * @todo Documentation
   */
  constructor(vertexCount) {
    this.v = vertexCount;
    this.level = Array.from({ length: vertexCount });
    this.edges = Array.from({ length: vertexCount }).fill(0).map(() => []);
  }
  /**
   * Adds new edge from u to v.
   */
  addEdge(u, v, c) {
    this.edges[u].push({
      v,
      r: this.edges[v].length,
      c,
      f: 0
    });
    this.edges[v].push({
      v: u,
      r: this.edges[u].length - 1,
      c: 0,
      f: 0
    });
  }
  /**
   * Calculates Level Graph and if theres a path from s to t
   */
  pathExistsBetween(s, t) {
    if (t >= this.v) return false;
    this.level.fill(-1);
    this.level[s] = 0;
    const queue = [];
    queue.push(s);
    let u = 0;
    let edge = null;
    while (queue.length > 0) {
      u = queue.splice(0, 1)[0];
      for (let i = 0; i < this.edges[u].length; i++) {
        edge = this.edges[u][i];
        if (this.level[edge.v] < 0 && edge.f < edge.c) {
          this.level[edge.v] = this.level[u] + 1;
          queue.push(edge.v);
        }
      }
    }
    return this.level[t] >= 0;
  }
  // DFS like: send flow at along path from s->t recursivly while increasing the level of the visited vertices by one
  // u vertex, f flow on path, t =Sink , c Array, c[i] saves the count of edges explored from vertex i
  accumulateFlow(u, f, t, c) {
    if (u === t) return f;
    let accumulatedFlow = 0;
    let flowToSink = 0;
    while (c[u] < this.edges[u].length) {
      const edge = this.edges[u][c[u]];
      if (this.level[edge.v] === this.level[u] + 1 && edge.f < edge.c) {
        accumulatedFlow = Math.min(f, edge.c - edge.f);
        flowToSink = this.accumulateFlow(edge.v, accumulatedFlow, t, c);
        if (flowToSink > 0) {
          edge.f += flowToSink;
          this.edges[edge.v][edge.r].f -= flowToSink;
          return flowToSink;
        }
      }
      c[u]++;
    }
    return 0;
  }
  /**
   * Breadth-first-search which uses the level array to mark the vertices reachable from s
   */
  markReachableVertices(s) {
    const edgesInCut = [];
    this.level.fill(-1);
    this.level[s] = 1;
    const queue = [];
    queue.push(s);
    while (queue.length > 0) {
      const u = queue.splice(0, 1)[0];
      for (let i = 0; i < this.edges[u].length; i++) {
        const edge = this.edges[u][i];
        if (edge.f < edge.c && this.level[edge.v] < 1) {
          this.level[edge.v] = 1;
          queue.push(edge.v);
        }
        if (edge.f === edge.c && edge.c > 0) {
          edge.u = u;
          edgesInCut.push(edge);
        }
      }
    }
    const minCut = [];
    for (const edge of edgesInCut) {
      if (this.level[edge.v] === -1) {
        minCut.push(edge.u);
      }
    }
    return minCut;
  }
  /**
   * Calculates min-cut graph (Dinic Algorithm)
   */
  calculateMinCut(s, t) {
    if (s === t) return -1;
    let totalFlow = 0;
    while (this.pathExistsBetween(s, t)) {
      const count = new Array(this.v + 1).fill(0);
      let flow = 0;
      do {
        flow = this.accumulateFlow(s, infinity, t, count);
        if (flow > 0) totalFlow += flow;
      } while (flow);
    }
    return totalFlow;
  }
};
function createGraphForTerrain(isWall, rect, bounds, isTunnel, getTileCutCost) {
  const roomTerrain = generateTerrainArray(isWall, bounds, isTunnel);
  if (bounds.x1 >= bounds.x2 || bounds.y1 >= bounds.y2 || bounds.x1 < 0 || bounds.y1 < 0 || bounds.x2 > 49 || bounds.y2 > 49) {
    console.log("ERROR: Invalid bounds:", JSON.stringify(bounds));
    return null;
  }
  const protectedTunnelTiles = /* @__PURE__ */ new Set();
  for (const [j, r] of rect.entries()) {
    if (r.x1 > r.x2 || r.y1 > r.y2) {
      console.log("ERROR: Rectangle nr.", j, JSON.stringify(r), "is invalid.");
      continue;
    }
    if (r.x1 < bounds.x1 || r.x2 > bounds.x2 || r.y1 < bounds.y1 || r.y2 > bounds.y2) {
      console.log("ERROR: Rectangle nr.", j, JSON.stringify(r), "is out of bounds:", JSON.stringify(bounds));
      continue;
    }
    for (let x = r.x1; x <= r.x2; x++) {
      for (let y = r.y1; y <= r.y2; y++) {
        if (roomTerrain[x][y] === NORMAL) {
          roomTerrain[x][y] = PROTECTED;
        } else if (roomTerrain[x][y] === TUNNEL) {
          protectedTunnelTiles.add(y * 50 + x);
        }
      }
    }
  }
  const graph = new Graph(2 * 50 * 50 + 2);
  const source = 2 * 50 * 50;
  const sink = 2 * 50 * 50 + 1;
  const max = 49;
  const CUT_COST_PRECISION = 1e3;
  const isOpenNeighbor = (tileType) => tileType === NORMAL || tileType === TO_EXIT || tileType === TUNNEL;
  const resolveCutCost = (x, y) => {
    if (!getTileCutCost) return 1;
    const rawCost = getTileCutCost(x, y);
    if (!Number.isFinite(rawCost) || rawCost <= 1) return CUT_COST_PRECISION;
    return Math.round(rawCost * CUT_COST_PRECISION);
  };
  for (let x = 1; x < max; x++) {
    for (let y = 1; y < max; y++) {
      const top = y * 50 + x;
      const bot = top + 2500;
      if (roomTerrain[x][y] === NORMAL) {
        graph.addEdge(top, bot, resolveCutCost(x, y));
        for (const [dx, dy] of surroundingTiles) {
          if (isOpenNeighbor(roomTerrain[x + dx][y + dy])) {
            graph.addEdge(bot, (y + dy) * 50 + x + dx, infinity);
          }
        }
      } else if (roomTerrain[x][y] === TUNNEL) {
        if (protectedTunnelTiles.has(top)) {
          graph.addEdge(source, top, infinity);
        }
        graph.addEdge(top, bot, infinity);
        for (const [dx, dy] of surroundingTiles) {
          if (isOpenNeighbor(roomTerrain[x + dx][y + dy])) {
            graph.addEdge(bot, (y + dy) * 50 + x + dx, infinity);
          }
        }
      } else if (roomTerrain[x][y] === PROTECTED) {
        let hasOpenNeighbor = false;
        for (const [dx, dy] of surroundingTiles) {
          if (isOpenNeighbor(roomTerrain[x + dx][y + dy])) {
            if (!hasOpenNeighbor) {
              graph.addEdge(source, top, infinity);
              graph.addEdge(top, bot, resolveCutCost(x, y));
              hasOpenNeighbor = true;
            }
            graph.addEdge(bot, (y + dy) * 50 + x + dx, infinity);
          }
        }
      } else if (roomTerrain[x][y] === TO_EXIT) {
        graph.addEdge(top, sink, infinity);
      }
    }
  }
  return graph;
}
function deleteTilesLeadingToDeadEndsForTerrain(isWall, minCut, isTunnel) {
  const roomTerrain = generateTerrainArray(isWall, void 0, isTunnel);
  for (const tile of minCut) {
    roomTerrain[tile.x][tile.y] = UNWALKABLE;
  }
  const openList = [];
  const max = 49;
  for (let y = 0; y < max; y++) {
    if (roomTerrain[1][y] === TO_EXIT) openList.push(50 * y + 1);
    if (roomTerrain[48][y] === TO_EXIT) openList.push(50 * y + 48);
  }
  for (let x = 0; x < max; x++) {
    if (roomTerrain[x][1] === TO_EXIT) openList.push(50 * 1 + x);
    if (roomTerrain[x][48] === TO_EXIT) openList.push(50 * 48 + x);
  }
  while (openList.length > 0) {
    const index = openList.pop();
    const x = index % 50;
    const y = Math.floor(index / 50);
    for (const [dx, dy] of surroundingTiles) {
      const neighbor = roomTerrain[x + dx][y + dy];
      if (neighbor === NORMAL || neighbor === TUNNEL) {
        openList.push(50 * (y + dy) + x + dx);
        roomTerrain[x + dx][y + dy] = TO_EXIT;
      }
    }
  }
  for (let i = minCut.length - 1; i >= 0; i--) {
    let leadsToExit = false;
    const x = minCut[i].x;
    const y = minCut[i].y;
    for (const [dx, dy] of surroundingTiles) {
      if (roomTerrain[x + dx][y + dy] === TO_EXIT) {
        leadsToExit = true;
      }
    }
    if (!leadsToExit) {
      minCut.splice(i, 1);
    }
  }
}
function getCutTilesForTerrain(isWall, rect, bounds, verbose = false, isTunnel, getTileCutCost) {
  if (!bounds) bounds = { x1: 0, y1: 0, x2: 49, y2: 49 };
  const graph = createGraphForTerrain(isWall, rect, bounds, isTunnel, getTileCutCost);
  if (!graph) return [];
  const source = 2 * 50 * 50;
  const sink = 2 * 50 * 50 + 1;
  const count = graph.calculateMinCut(source, sink);
  if (verbose) console.log("Number of Tiles in Cut:", count);
  const positions = [];
  if (count > 0) {
    const cutEdges = graph.markReachableVertices(source);
    for (const cutEdge of cutEdges) {
      const x = cutEdge % 50;
      const y = Math.floor(cutEdge / 50);
      positions.push({ x, y });
    }
  }
  const isWholeRoom = bounds.x1 === 0 && bounds.y1 === 0 && bounds.x2 === 49 && bounds.y2 === 49;
  if (positions.length > 0 && !isWholeRoom) deleteTilesLeadingToDeadEndsForTerrain(isWall, positions, isTunnel);
  return positions;
}
function createRoomWallChecker(roomName) {
  const terrain = Game.map.getRoomTerrain(roomName);
  return (x, y) => terrain.get(x, y) === TERRAIN_MASK_WALL;
}
var minCutInterface = {
  // Function to create Source, Sink, Tiles arrays: takes a rectangle-Array as input for Tiles that are to Protect
  // rects have top-left/bot_right Coordinates {x1,y1,x2,y2}
  createGraph(roomName, rect, bounds, isTunnel, getTileCutCost) {
    return createGraphForTerrain(createRoomWallChecker(roomName), rect, bounds, isTunnel, getTileCutCost);
  },
  /**
   * Removes unneccary cut-tiles if bounds are set to include some dead ends
   */
  deleteTilesLeadingToDeadEnds(roomName, minCut, isTunnel) {
    deleteTilesLeadingToDeadEndsForTerrain(createRoomWallChecker(roomName), minCut, isTunnel);
  },
  // Calculates min cut tiles from room, rect[]
  getCutTiles(roomName, rect, bounds, verbose = false, isTunnel, getTileCutCost) {
    return getCutTilesForTerrain(createRoomWallChecker(roomName), rect, bounds, verbose, isTunnel, getTileCutCost);
  }
};
var mincut_default = minCutInterface;

// ../../screeps-bot/src/room/planner/room-plan-policy.ts
var ROOM_PLANNER_VERSION = 48;
function hasRequiredSpawn(spawnCount) {
  return spawnCount > 0;
}
function isOccupiedPlanLocationType(locationType) {
  if (locationType === "safe") return false;
  if (locationType === "rampart" || locationType.startsWith("rampart.")) return false;
  return true;
}
function pickPreferredVariation(results) {
  const names = Object.keys(results);
  if (names.length === 0) return null;
  const fastFillerNames = names.filter((name) => results[name].fastFiller);
  const pool = fastFillerNames.length > 0 ? fastFillerNames : names;
  let best = null;
  for (const name of pool) {
    if (best === null || results[name].score.total > results[best].score.total) best = name;
  }
  return best;
}

// ../../screeps-bot/src/room/planner/step/place-towers.ts
var placeTowersStep = class {
  constructor(roomPlan, placementManager, safetyMatrix) {
    this.roomPlan = roomPlan;
    this.placementManager = placementManager;
    this.safetyMatrix = safetyMatrix;
  }
  /**
   * Places towers so exits are well covered.
   */
  run() {
    let towerCount = 0;
    const positions = this.findTowerPositions();
    const ramparts = this.findRampartPositions();
    while (this.roomPlan.canPlaceMore("tower")) {
      const newTowers = [];
      this.scoreRampartPositions(ramparts);
      this.scoreTowerPositions(positions, ramparts);
      while (newTowers.length < this.roomPlan.remainingStructureCount("tower")) {
        const info = _.max(positions, "score");
        if (!info || typeof info === "number" || info.score < 0) break;
        info.score = -1;
        if (!this.placementManager.isPositionAccessible(info.pos, true)) continue;
        newTowers.push(info.pos);
        this.placementManager.planTemporaryLocation(info.pos, "tower");
        if (newTowers.length < this.roomPlan.remainingStructureCount("tower")) {
          this.scoreRampartPositions(ramparts);
          this.scoreTowerPositions(positions, ramparts);
        }
      }
      if (newTowers.length === 0) break;
      for (const pos of newTowers) {
        if (!this.placementManager.isPositionAccessible(pos, true)) continue;
        this.placementManager.commitTemporaryLocation(pos, "tower");
        this.placementManager.placeAccessRoad(pos);
        this.placementManager.planLocation(pos, "tower." + towerCount++);
      }
      this.placementManager.discardTemporaryLocations("tower");
    }
    return "ok";
  }
  /**
   * Finds all positions where we might place towers within rampart protection.
   *
   * @return {array}
   *   An array of objects with the following keys:
   *   - score: The tower score for this position.
   *   - pos: The position in question.
   */
  findTowerPositions() {
    const roomIntel = getRoomIntel(this.roomPlan.roomName);
    const safety = roomIntel.calculateAdjacentRoomSafety();
    const positions = [];
    const allDirectionsSafe = _.sum(safety.directions) === 4;
    if (allDirectionsSafe) return positions;
    const occupiedKeys = /* @__PURE__ */ new Set();
    for (const locationType of this.roomPlan.getPositionTypes()) {
      if (!isOccupiedPlanLocationType(locationType)) continue;
      for (const pos of this.roomPlan.getPositions(locationType)) {
        occupiedKeys.add(pos.y * 50 + pos.x);
      }
    }
    for (let x = 1; x < 49; x++) {
      for (let y = 1; y < 49; y++) {
        if (occupiedKeys.has(y * 50 + x)) continue;
        if (!this.placementManager.isBuildableTile(x, y)) continue;
        if (this.safetyMatrix.get(x, y) !== 1) continue;
        positions.push({
          score: 0,
          pos: new RoomPosition(x, y, this.roomPlan.roomName)
        });
      }
    }
    return positions;
  }
  /**
   * Scores all available tower positions based on rampart tiles in range.
   *
   * Unprotected ramparts get higher priority than those already protected
   * by another tower.
   */
  scoreTowerPositions(positions, rampartPositions) {
    for (const info of positions) {
      if (!this.placementManager.isBuildableTile(info.pos.x, info.pos.y)) info.score = -1;
      if (info.score < 0) continue;
      let score = 0;
      for (const rampart of rampartPositions) {
        score += rampart.score * this.getTowerEffectScore(rampart.pos, info.pos.x, info.pos.y);
      }
      info.score = score;
    }
  }
  /**
   * Finds the position of all ramparts in the room.
   */
  findRampartPositions() {
    const positions = [];
    for (const pos of this.roomPlan.getPositions("rampart")) {
      positions.push({
        score: 1,
        pos
      });
    }
    return positions;
  }
  /**
   * Calculates a weight for each rampart based on current protection level.
   *
   * The more towers in are in range of a rampart, the less important it is
   * to add more protection near it.
   */
  scoreRampartPositions(positions) {
    for (const info of positions) {
      let rampartScore = 1;
      for (const pos of this.roomPlan.getPositions("tower")) {
        rampartScore *= 1 - 0.8 * this.getTowerEffectScore(pos, info.pos.x, info.pos.y);
      }
      for (const pos of this.roomPlan.getPositions("tower_placeholder")) {
        rampartScore *= 1 - 0.8 * this.getTowerEffectScore(pos, info.pos.x, info.pos.y);
      }
      info.score = rampartScore;
    }
  }
  /**
   * Determines tower efficiency by range.
   *
   * @return {number}
   *   Between 0 for least efficient and 1 for highest efficiency.
   */
  getTowerEffectScore(pos, x, y) {
    const effectiveRange = Math.min(Math.max(pos.getRangeTo(x, y) + 2, TOWER_OPTIMAL_RANGE), TOWER_FALLOFF_RANGE);
    return 1 - (effectiveRange - TOWER_OPTIMAL_RANGE) / (TOWER_FALLOFF_RANGE - TOWER_OPTIMAL_RANGE);
  }
};

// ../../screeps-bot/src/room/planner/placement-manager.ts
var PlacementManager = class {
  constructor(roomPlan, buildingMatrix, wallDistanceMatrix, exitDistanceMatrix) {
    this.roomPlan = roomPlan;
    this.buildingMatrix = buildingMatrix;
    this.wallDistanceMatrix = wallDistanceMatrix;
    this.exitDistanceMatrix = exitDistanceMatrix;
    this.costMatrixBackup = {};
    this.terrain = new Room.Terrain(this.roomPlan.roomName);
    this.prepareBuildingMatrix();
  }
  get ROAD_POSITION() {
    return 1;
  }
  get DISCOURAGED_POSITION() {
    return 5;
  }
  get IMPASSABLE_POSITION() {
    return 255;
  }
  get ROAD_THROUGH_WALL_COST() {
    return 30;
  }
  /**
   * Prepares building cost matrix.
   */
  prepareBuildingMatrix() {
    for (let x = 0; x < 50; x++) {
      for (let y = 0; y < 50; y++) {
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) {
          this.buildingMatrix.set(x, y, this.ROAD_THROUGH_WALL_COST);
          continue;
        }
        if (x === 0 || y === 0 || x === 49 || y === 49) {
          this.buildingMatrix.set(x, y, this.IMPASSABLE_POSITION);
          continue;
        }
        const wallDistance = this.wallDistanceMatrix.get(x, y);
        const exitDistance = this.exitDistanceMatrix.get(x, y);
        if (exitDistance <= 2) {
          this.buildingMatrix.set(x, y, this.DISCOURAGED_POSITION * 2);
        }
      }
    }
  }
  /**
   * Plans a room planner location of a certain type.
   *
   * @param {RoomPosition} pos
   *   Position to plan the structure at.
   * @param {string} locationType
   *   Type of location to plan.
   * @param {number} pathFindingCost
   *   Value to set in the pathfinding costmatrix at this position (Default 255).
   */
  planLocation(pos, locationType, pathFindingCost) {
    this.roomPlan.addPosition(locationType, pos);
    if (typeof pathFindingCost === "undefined") {
      pathFindingCost = this.IMPASSABLE_POSITION;
    }
    if (pathFindingCost && this.buildingMatrix.get(pos.x, pos.y) < 100) {
      this.buildingMatrix.set(pos.x, pos.y, pathFindingCost);
    }
  }
  discouragePosition(x, y) {
    if (this.buildingMatrix.get(x, y) >= this.DISCOURAGED_POSITION || this.buildingMatrix.get(x, y) === this.ROAD_POSITION) return;
    this.buildingMatrix.set(x, y, this.DISCOURAGED_POSITION);
  }
  blockPosition(x, y) {
    this.buildingMatrix.set(x, y, this.IMPASSABLE_POSITION);
  }
  unblockPosition(x, y) {
    this.buildingMatrix.set(x, y, 0);
  }
  getWallDistance(x, y) {
    return this.wallDistanceMatrix.get(x, y);
  }
  getExitDistance(x, y) {
    return this.exitDistanceMatrix.get(x, y);
  }
  isBlockedTile(x, y) {
    return this.buildingMatrix.get(x, y) >= 100;
  }
  /**
   * Checks if a structure can be placed on the given tile.
   *
   * @param {number} x
   *   x coordinate of the position to check.
   * @param {number} y
   *   y coordinate of the position to check.
   * @param {boolean} allowRoads
   *   Whether to allow building placement on a road.
   *
   * @return {boolean}
   *   True if building on the given coordinates is allowed.
   */
  isBuildableTile(x, y, allowRoads, allowNearExit) {
    if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return false;
    if (this.exitDistanceMatrix.get(x, y) <= (allowNearExit ? 2 : 5)) return false;
    const matrixValue = this.buildingMatrix.get(x, y);
    if (matrixValue > 100) return false;
    if (matrixValue === this.DISCOURAGED_POSITION && this.wallDistanceMatrix.get(x, y) <= 2) return true;
    if (matrixValue > 1) return false;
    if (matrixValue === this.ROAD_POSITION && !allowRoads) return false;
    return true;
  }
  /**
   * Initializes pathfinding for finding building placement spots.
   */
  startBuildingPlacement(origin, originEntrances) {
    if (origin) this.origin = origin;
    if (originEntrances) this.originEntrances = originEntrances;
    this.openList = {};
    this.closedList = {};
    const startPath = {};
    startPath[encodePosition(this.origin)] = true;
    this.openList[encodePosition(this.origin)] = {
      range: 0,
      path: startPath
    };
  }
  /**
   * Gets the next reasonable building placement location.
   *
   * @return {RoomPosition}
   *   A buildable spot.
   */
  getNextAvailableBuildSpot() {
    while (_.size(this.openList) > 0) {
      let minDist = null;
      let nextPos = null;
      let nextInfo = null;
      _.each(this.openList, (info, posName) => {
        const pos = decodePosition(posName);
        if (!minDist || info.range < minDist) {
          minDist = info.range;
          nextPos = pos;
          nextInfo = info;
        }
      });
      if (!nextPos) break;
      delete this.openList[encodePosition(nextPos)];
      this.closedList[encodePosition(nextPos)] = true;
      handleMapArea(nextPos.x, nextPos.y, (x, y) => {
        if (x === nextPos.x && y === nextPos.y) return;
        if (!this.isBuildableTile(x, y, true)) return;
        const pos = new RoomPosition(x, y, this.roomPlan.roomName);
        const location = encodePosition(pos);
        if (this.openList[location] || this.closedList[location]) return;
        const newPath = {};
        for (const oldPos of _.keys(nextInfo.path)) {
          newPath[oldPos] = true;
        }
        newPath[location] = true;
        this.openList[location] = {
          range: minDist + 1,
          path: newPath
        };
      });
      if (nextPos.getRangeTo(this.origin) < 3) continue;
      if (!this.isBuildableTile(nextPos.x, nextPos.y)) continue;
      this.currentBuildSpot = {
        pos: nextPos,
        info: nextInfo
      };
      return nextPos;
    }
    return null;
  }
  /**
   * Removes all pathfinding options that use the given position.
   *
   * @param {string} targetPos
   *   An encoded room position that should not be used in paths anymore.
   */
  filterOpenList(targetPos) {
    for (const posName in this.openList) {
      if (this.openList[posName].path[targetPos]) {
        delete this.openList[posName];
      }
    }
  }
  /**
   * Gets information about the most recently requested build spot.
   *
   * @return {object}
   *   Info about the build spot, containing:
   *   - range: Distance from room center.
   *   - path: An object keyed by room positions that have been traversed.
   */
  getCurrentBuildSpotInfo() {
    return this.currentBuildSpot.info;
  }
  /**
   * Places all remaining structures of a given type.
   *
   * @param {string} structureType
   *   The type of structure to plan.
   * @param {boolean} addRoad
   *   Whether an access road should be added for these structures.
   */
  placeAll(structureType, addRoad) {
    while (this.roomPlan.canPlaceMore(structureType)) {
      const nextPos = this.getNextAvailableBuildSpot();
      if (!nextPos) break;
      this.planLocation(new RoomPosition(nextPos.x, nextPos.y, this.roomPlan.roomName), structureType);
      this.filterOpenList(encodePosition(nextPos));
      if (addRoad) this.placeAccessRoad(nextPos);
    }
  }
  /**
   * Plans a road from the given position to the room's center.
   *
   * @param {RoomPosition} to
   *   Source position from which to start the road.
   */
  placeAccessRoad(to) {
    const accessRoads = this.findAccessRoad(to, this.originEntrances);
    for (const pos of accessRoads) {
      this.planLocation(pos, "road", 1);
    }
  }
  /**
   * Tries to create a road from a target point.
   *
   * @param {RoomPosition} from
   *   Position from where to start road creation. The position itself will not
   *   have a road built on it.
   * @param {RoomPosition|RoomPosition[]} to
   *   Position or positions to lead the road to.
   *
   * @return {RoomPosition[]}
   *   Positions that make up the newly created road.
   */
  findAccessRoad(from, to, breakExtensions) {
    const result = PathFinder.search(from, to, {
      roomCallback: () => {
        if (!breakExtensions) return this.buildingMatrix;
        const matrix = this.buildingMatrix.clone();
        for (const pos of this.roomPlan.getPositions("extension")) {
          matrix.set(pos.x, pos.y, 25);
        }
        return matrix;
      },
      maxRooms: 1,
      plainCost: 2,
      swampCost: 2,
      // Swamps are more expensive to build roads on, but once a road is on them, creeps travel at the same speed.
      heuristicWeight: 0.9
    });
    if (!result.path) return [];
    const newRoads = [];
    for (const pos of result.path) {
      newRoads.push(pos);
    }
    return newRoads;
  }
  isPositionAccessible(pos, noTunnels) {
    const result = PathFinder.search(pos, this.originEntrances, {
      roomCallback: () => this.buildingMatrix,
      maxRooms: 1,
      plainCost: 1,
      swampCost: 1
    });
    if (noTunnels) {
      for (const position of result.path) {
        if (this.terrain.get(position.x, position.y) === TERRAIN_MASK_WALL && !this.roomPlan.hasPosition("road", position)) return false;
      }
    }
    return !result.incomplete;
  }
  /**
   * Plans a room planner location of a certain type without fully committing.
   *
   * @param {RoomPosition} pos
   *   Position to plan the structure at.
   * @param {string} locationType
   *   Type of location to plan.
   * @param {number} pathFindingCost
   *   Value to set in the pathfinding costmatrix at this position (Default 255).
   */
  planTemporaryLocation(pos, locationType, pathFindingCost) {
    if (!this.costMatrixBackup[encodePosition(pos)]) {
      this.costMatrixBackup[encodePosition(pos)] = this.buildingMatrix.get(pos.x, pos.y);
    }
    this.planLocation(pos, locationType + "_placeholder", pathFindingCost);
  }
  commitTemporaryLocation(pos, locationType) {
    delete this.costMatrixBackup[encodePosition(pos)];
    this.planLocation(pos, locationType, null);
    this.roomPlan.removePosition(locationType + "_placeholder", pos);
  }
  discardTemporaryLocations(locationType) {
    for (const position of this.roomPlan.getPositions(locationType + "_placeholder")) {
      delete this.costMatrixBackup[encodePosition(position)];
    }
    this.roomPlan.removeAllPositions(locationType + "_placeholder");
  }
};

// ../../screeps-bot/src/room/planner/cover-rampart-policy.ts
var COVER_RAMPART_LOCATION = "rampart.cover";
var COVER_RAMPART_STRUCTURE_TYPES = ["spawn", "tower", "storage", "terminal", "factory", "lab", "powerSpawn"];
function collectCoverRampartPositions(getPositions) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const type of COVER_RAMPART_STRUCTURE_TYPES) {
    for (const pos of getPositions(type)) {
      const key = pos.x * 50 + pos.y;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(pos);
    }
  }
  return result;
}

// ../../screeps-bot/src/room/planner/room-plan.ts
var structureSymbols = {
  container: "\u2294",
  exit: "\u{1F6AA}",
  extension: "\u26AC",
  factory: "\u2699",
  lab: "\u{1F52C}",
  link: "\u{1F517}",
  nuker: "\u2622",
  observer: "\u{1F441}",
  powerSpawn: "\u26A1",
  road: "\xB7",
  spawn: "\u2B55",
  storage: "\u2B13",
  terminal: "\u26CB",
  tower: "\u2694",
  wall: "\u25A6"
};
var RoomPlan = class {
  get MAX_ROOM_LEVEL() {
    return 8;
  }
  constructor(roomName, input, maxLevel) {
    this.roomName = roomName;
    this.maxLevel = maxLevel || this.MAX_ROOM_LEVEL;
    this.positionsByType = {};
    if (input) this.unserialize(input);
  }
  serialize() {
    return _.mapValues(this.positionsByType, (positions) => packCoordList(_.values(positions)));
  }
  unserialize(input) {
    this.backlineCache = void 0;
    this.positionsByType = _.mapValues(
      input,
      function(posList) {
        const positions = unpackCoordListAsPosList(posList, this.roomName);
        const cache2 = {};
        for (const pos of positions) {
          const coord = serializeCoords(pos.x, pos.y);
          cache2[coord] = pos;
        }
        return cache2;
      },
      this
    );
  }
  addPosition(type, pos) {
    this.backlineCache = void 0;
    if (!this.positionsByType[type]) this.positionsByType[type] = {};
    this.positionsByType[type][serializeCoords(pos.x, pos.y)] = pos;
  }
  removePosition(type, pos) {
    this.backlineCache = void 0;
    if (!this.positionsByType[type]) return;
    delete this.positionsByType[type][serializeCoords(pos.x, pos.y)];
  }
  removeAllPositions(type) {
    this.backlineCache = void 0;
    if (type) {
      delete this.positionsByType[type];
      return;
    }
    this.positionsByType = {};
  }
  hasPosition(type, pos) {
    if (type === COVER_RAMPART_LOCATION) return COVER_RAMPART_STRUCTURE_TYPES.some((coveredType) => this.hasPosition(coveredType, pos));
    if (type === BACKLINE_RAMPART_LOCATION) return this.getBacklineCache().rampartCoords.has(serializeCoords(pos.x, pos.y));
    if (type === BACKLINE_ROAD_LOCATION) return this.getBacklineCache().roadCoords.has(serializeCoords(pos.x, pos.y));
    if (!this.positionsByType[type]) return false;
    return Boolean(this.positionsByType[type][serializeCoords(pos.x, pos.y)]);
  }
  getPositions(type) {
    if (type === COVER_RAMPART_LOCATION) return collectCoverRampartPositions((coveredType) => this.getPositions(coveredType));
    if (type === BACKLINE_RAMPART_LOCATION) return [...this.getBacklineCache().rampartPositions];
    if (type === BACKLINE_ROAD_LOCATION) return [...this.getBacklineCache().roadPositions];
    return _.values(this.positionsByType[type]);
  }
  getBacklineCache() {
    const constructRoadsUnderRamparts = Boolean(settings_manager_default.get("constructRoadsUnderRamparts"));
    if (this.backlineCache && this.backlineCache.constructRoadsUnderRamparts === constructRoadsUnderRamparts) {
      return this.backlineCache;
    }
    const raw = (type) => Object.values(this.positionsByType[type] ?? {});
    const terrain = typeof Room !== "undefined" && Room.Terrain ? new Room.Terrain(this.roomName) : null;
    const wallMask = typeof TERRAIN_MASK_WALL !== "undefined" ? TERRAIN_MASK_WALL : 1;
    const swampMask = typeof TERRAIN_MASK_SWAMP !== "undefined" ? TERRAIN_MASK_SWAMP : 2;
    const blockedTiles = [];
    for (const blockedType of BACKLINE_BLOCKING_PLAN_TYPES) {
      blockedTiles.push(...raw(blockedType));
    }
    const safePositions = raw("safe");
    const existingRoads = raw("road");
    const derivedRamparts = collectBacklineRampartPositions({
      ramparts: raw("rampart"),
      walkwayRamparts: raw("rampart.ramp"),
      safePositions,
      fallbackInteriorSeeds: [...raw("spawn"), ...raw("storage"), ...raw("tower"), ...raw("upgrader.0"), ...safePositions.length === 0 ? raw("center") : []],
      walls: raw("wall"),
      roads: [...existingRoads, ...raw("road.toRampart")],
      blockedTiles,
      isTerrainWall: terrain ? (x, y) => terrain.get(x, y) === wallMask : () => false,
      isTerrainSwamp: terrain ? (x, y) => terrain.get(x, y) === swampMask : () => false
    });
    const rampartCoords = /* @__PURE__ */ new Set();
    const rampartPositions = [];
    for (const coord of derivedRamparts) {
      rampartCoords.add(serializeCoords(coord.x, coord.y));
      rampartPositions.push(new RoomPosition(coord.x, coord.y, this.roomName));
    }
    const derivedRoads = collectBacklineRoadPositions({
      backlineRamparts: derivedRamparts,
      existingRoads,
      constructRoadsUnderRamparts,
      isTerrainSwamp: terrain ? (x, y) => terrain.get(x, y) === swampMask : () => false
    });
    const roadCoords = /* @__PURE__ */ new Set();
    const roadPositions = [];
    for (const coord of derivedRoads) {
      roadCoords.add(serializeCoords(coord.x, coord.y));
      roadPositions.push(new RoomPosition(coord.x, coord.y, this.roomName));
    }
    this.backlineCache = { constructRoadsUnderRamparts, rampartPositions, rampartCoords, roadPositions, roadCoords };
    return this.backlineCache;
  }
  getPositionTypes() {
    return _.keys(this.positionsByType);
  }
  /**
   * Determines whether more of a certain structure could be placed.
   *
   * @param {string} structureType
   *   The type of structure to check for.
   *
   * @return {boolean}
   *   True if the current controller level allows more of this structure.
   */
  canPlaceMore(structureType) {
    return this.remainingStructureCount(structureType) > 0;
  }
  /**
   * Determines the number of structures of a type that could be placed.
   *
   * @param {string} structureType
   *   The type of structure to check for.
   *
   * @return {number}
   *   The number of structures of the given type that may still be placed.
   */
  remainingStructureCount(structureType) {
    return CONTROLLER_STRUCTURES[structureType][this.maxLevel] - _.size(this.getPositions(structureType) || []);
  }
  /**
   * Draws a simple representation of the room layout using RoomVisuals.
   */
  visualize() {
    const visual = new RoomVisual(this.roomName);
    for (const type in this.positionsByType) {
      if (!structureSymbols[type]) continue;
      const positions = this.positionsByType[type];
      for (const pos of _.values(positions)) {
        visual.text(structureSymbols[type], pos.x, pos.y + 0.2);
      }
    }
    for (const pos of _.values(this.positionsByType.rampart || [])) {
      visual.rect(pos.x - 0.5, pos.y - 0.5, 1, 1, { fill: "#0f0", opacity: 0.2 });
    }
    for (const pos of this.getPositions(BACKLINE_RAMPART_LOCATION)) {
      visual.rect(pos.x - 0.5, pos.y - 0.5, 1, 1, { fill: "#0af", opacity: 0.15 });
    }
  }
  /**
   * Gets a cost matrix representing this room when it's fully built.
   *
   * @return {PathFinder.CostMatrix}
   *   The requested cost matrix.
   */
  createNavigationMatrix() {
    const matrix = new PathFinder.CostMatrix();
    const terrain = new Room.Terrain(this.roomName);
    for (const locationType of this.getPositionTypes()) {
      if (!["road", "harvester", "bay_center", "wall"].includes(locationType) && !OBSTACLE_OBJECT_TYPES.includes(locationType)) continue;
      for (const pos of this.getPositions(locationType)) {
        if (locationType === "road") {
          if (matrix.get(pos.x, pos.y) === 0) {
            if (terrain.get(pos.x, pos.y) === TERRAIN_MASK_WALL) {
              if (!Game.rooms[this.roomName]) continue;
              if (_.filter(Game.rooms[this.roomName].structuresByType[STRUCTURE_ROAD], (road) => road.pos.getRangeTo(pos) === 0).length === 0) continue;
            }
            matrix.set(pos.x, pos.y, 1);
          }
        } else {
          matrix.set(pos.x, pos.y, 255);
        }
      }
    }
    for (const pos of this.getPositions(BACKLINE_ROAD_LOCATION)) {
      if (matrix.get(pos.x, pos.y) === 0) {
        matrix.set(pos.x, pos.y, 1);
      }
    }
    return matrix;
  }
};

// ../../screeps-bot/src/room/planner/wall-connectivity-policy.ts
var WALL_BUILD_RANGE = 3;
var NEIGHBOR_OFFSETS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1]
];
function resolveWallConnectivity(input) {
  const { width, height, blocked, origin } = input;
  const size = width * height;
  const toIndex = (x, y) => y * width + x;
  const toCoord = (index) => ({ x: index % width, y: Math.floor(index / width) });
  const wallAt = new Int32Array(size).fill(-1);
  for (let i = 0; i < input.walls.length; i++) {
    const wall = input.walls[i];
    if (wall.x < 0 || wall.y < 0 || wall.x >= width || wall.y >= height) continue;
    wallAt[toIndex(wall.x, wall.y)] = i;
  }
  const removed = new Array(input.walls.length).fill(false);
  const isStandable = (index) => {
    if (blocked[index]) return false;
    const wallIndex = wallAt[index];
    return wallIndex < 0 || removed[wallIndex];
  };
  const entryCost = (index) => {
    if (blocked[index]) return -1;
    const wallIndex = wallAt[index];
    if (wallIndex >= 0 && !removed[wallIndex]) {
      return input.walls[wallIndex].deletable ? 1 : -1;
    }
    return 0;
  };
  if (origin.x < 0 || origin.y < 0 || origin.x >= width || origin.y >= height || !isStandable(toIndex(origin.x, origin.y))) {
    return { removedWalls: [], unresolvedTargets: [] };
  }
  const originIndex = toIndex(origin.x, origin.y);
  const collectRequiredExitIndices = () => {
    const seen = new Uint8Array(size);
    const queue = [originIndex];
    seen[originIndex] = 1;
    for (let i = 0; i < queue.length; i++) {
      const u = queue[i];
      const ux = u % width;
      const uy = Math.floor(u / width);
      for (const [dx, dy] of NEIGHBOR_OFFSETS) {
        const vx = ux + dx;
        const vy = uy + dy;
        if (vx < 0 || vy < 0 || vx >= width || vy >= height) continue;
        const v = vy * width + vx;
        if (seen[v] || blocked[v]) continue;
        seen[v] = 1;
        queue.push(v);
      }
    }
    const deduped = /* @__PURE__ */ new Set();
    const required = [];
    for (const exit of input.exits) {
      if (exit.x < 0 || exit.y < 0 || exit.x >= width || exit.y >= height) continue;
      const index = toIndex(exit.x, exit.y);
      if (!seen[index] || deduped.has(index)) continue;
      deduped.add(index);
      required.push(index);
    }
    return required;
  };
  const requiredExitIndices = collectRequiredExitIndices();
  const runTraversal = () => {
    const dist = new Int32Array(size).fill(-1);
    const parent = new Int32Array(size).fill(-1);
    const closed = new Uint8Array(size);
    const buckets = [[]];
    dist[originIndex] = 0;
    buckets[0].push(originIndex);
    for (let depth = 0; depth < buckets.length; depth++) {
      const bucket = buckets[depth];
      for (let i = 0; i < bucket.length; i++) {
        const u = bucket[i];
        if (closed[u]) continue;
        closed[u] = 1;
        const ux = u % width;
        const uy = Math.floor(u / width);
        for (const [dx, dy] of NEIGHBOR_OFFSETS) {
          const vx = ux + dx;
          const vy = uy + dy;
          if (vx < 0 || vy < 0 || vx >= width || vy >= height) continue;
          const v = vy * width + vx;
          const cost = entryCost(v);
          if (cost < 0) continue;
          const candidate = depth + cost;
          if (dist[v] !== -1 && candidate >= dist[v]) continue;
          dist[v] = candidate;
          parent[v] = u;
          while (buckets.length <= candidate) buckets.push([]);
          buckets[candidate].push(v);
        }
      }
    }
    return { dist, parent };
  };
  const deleteWallsAlongPath = (anchor, parent) => {
    let deleted = 0;
    let index = anchor;
    while (index !== originIndex) {
      const wallIndex = wallAt[index];
      if (wallIndex >= 0 && !removed[wallIndex] && input.walls[wallIndex].deletable) {
        removed[wallIndex] = true;
        deleted++;
      }
      index = parent[index];
      if (index === -1) break;
    }
    return deleted;
  };
  const findBuildAnchor = (bx, by, dist) => {
    let bestIndex = -1;
    let bestDist = -1;
    for (let dy = -WALL_BUILD_RANGE; dy <= WALL_BUILD_RANGE; dy++) {
      for (let dx = -WALL_BUILD_RANGE; dx <= WALL_BUILD_RANGE; dx++) {
        const x = bx + dx;
        const y = by + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        const index = toIndex(x, y);
        if (!isStandable(index)) continue;
        const tileDist = dist[index];
        if (tileDist < 0) continue;
        if (bestDist < 0 || tileDist < bestDist) {
          bestDist = tileDist;
          bestIndex = index;
        }
      }
    }
    return { index: bestIndex, dist: bestDist };
  };
  const unresolvedTiles = /* @__PURE__ */ new Set();
  const unresolvedTargets = [];
  const markUnresolved = (index) => {
    if (unresolvedTiles.has(index)) return;
    unresolvedTiles.add(index);
    unresolvedTargets.push(toCoord(index));
  };
  const findViolation = (traversal) => {
    for (const target of input.targets) {
      if (!target.walkable) continue;
      const index = toIndex(target.x, target.y);
      if (unresolvedTiles.has(index)) continue;
      if (traversal.dist[index] === 0) continue;
      return { targetIndex: index, anchor: index, unreachable: traversal.dist[index] === -1 };
    }
    for (const index of requiredExitIndices) {
      if (unresolvedTiles.has(index)) continue;
      if (traversal.dist[index] === 0) continue;
      return { targetIndex: index, anchor: index, unreachable: traversal.dist[index] === -1 };
    }
    for (const target of input.targets) {
      if (target.walkable) continue;
      const index = toIndex(target.x, target.y);
      if (unresolvedTiles.has(index)) continue;
      const anchor = findBuildAnchor(target.x, target.y, traversal.dist);
      if (anchor.dist === 0) continue;
      return { targetIndex: index, anchor: anchor.index, unreachable: anchor.dist === -1 };
    }
    for (let i = 0; i < input.walls.length; i++) {
      if (removed[i]) continue;
      const wall = input.walls[i];
      if (wall.x < 0 || wall.y < 0 || wall.x >= width || wall.y >= height) continue;
      const index = toIndex(wall.x, wall.y);
      if (unresolvedTiles.has(index)) continue;
      const anchor = findBuildAnchor(wall.x, wall.y, traversal.dist);
      if (anchor.dist === 0) continue;
      return { targetIndex: index, anchor: anchor.index, unreachable: anchor.dist === -1 };
    }
    return null;
  };
  while (true) {
    const traversal = runTraversal();
    const violation = findViolation(traversal);
    if (!violation) break;
    if (violation.unreachable || deleteWallsAlongPath(violation.anchor, traversal.parent) === 0) {
      markUnresolved(violation.targetIndex);
    }
  }
  const removedWalls = [];
  for (let i = 0; i < input.walls.length; i++) {
    if (removed[i]) removedWalls.push({ x: input.walls[i].x, y: input.walls[i].y });
  }
  return { removedWalls, unresolvedTargets };
}

// ../../screeps-bot/src/room/planner/mincut-protection-policy.ts
var ROOM_SIZE2 = 50;
var MIN_PROTECTED_COORD = 2;
var MAX_PROTECTED_COORD = 47;
var RANGED_ATTACK_RANGE = 3;
var DEFAULT_CONTROLLER_DECOUPLE_MIN_SAVINGS = 4;
var NEIGHBOR_OFFSETS2 = [
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1]
];
function isInProtectedBounds(x, y) {
  return x >= MIN_PROTECTED_COORD && x <= MAX_PROTECTED_COORD && y >= MIN_PROTECTED_COORD && y <= MAX_PROTECTED_COORD;
}
function distanceToProtectedBounds(x, y) {
  return Math.max(0, MIN_PROTECTED_COORD - x, x - MAX_PROTECTED_COORD, MIN_PROTECTED_COORD - y, y - MAX_PROTECTED_COORD);
}
function getProtectedRectsForPosition(origin, distance2, isWall) {
  const maxSteps = Math.floor(distance2);
  if (maxSteps < 0 || origin.x < 0 || origin.x >= ROOM_SIZE2 || origin.y < 0 || origin.y >= ROOM_SIZE2) {
    return [];
  }
  const winMinX = Math.max(0, origin.x - maxSteps);
  const winMaxX = Math.min(ROOM_SIZE2 - 1, origin.x + maxSteps);
  const winMinY = Math.max(0, origin.y - maxSteps);
  const winMaxY = Math.min(ROOM_SIZE2 - 1, origin.y + maxSteps);
  const width = winMaxX - winMinX + 1;
  const height = winMaxY - winMinY + 1;
  const visited = new Uint8Array(width * height);
  const queueX = [origin.x];
  const queueY = [origin.y];
  const queueDist = [0];
  visited[(origin.y - winMinY) * width + (origin.x - winMinX)] = 1;
  let head = 0;
  while (head < queueX.length) {
    const x = queueX[head];
    const y = queueY[head];
    const dist = queueDist[head];
    head++;
    if (dist >= maxSteps) continue;
    const currentBoundsDist = distanceToProtectedBounds(x, y);
    for (const [dx, dy] of NEIGHBOR_OFFSETS2) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < winMinX || nx > winMaxX || ny < winMinY || ny > winMaxY) continue;
      if (!isInProtectedBounds(nx, ny) && distanceToProtectedBounds(nx, ny) >= currentBoundsDist) continue;
      const idx = (ny - winMinY) * width + (nx - winMinX);
      if (visited[idx]) continue;
      if (isWall(nx, ny)) continue;
      visited[idx] = 1;
      queueX.push(nx);
      queueY.push(ny);
      queueDist.push(dist + 1);
    }
  }
  const scanMinX = Math.max(MIN_PROTECTED_COORD, winMinX);
  const scanMaxX = Math.min(MAX_PROTECTED_COORD, winMaxX);
  const scanMinY = Math.max(MIN_PROTECTED_COORD, winMinY);
  const scanMaxY = Math.min(MAX_PROTECTED_COORD, winMaxY);
  if (scanMinX > scanMaxX || scanMinY > scanMaxY) return [];
  const rects = [];
  let prevRowRects = /* @__PURE__ */ new Map();
  for (let y = scanMinY; y <= scanMaxY; y++) {
    const currentRowRects = /* @__PURE__ */ new Map();
    const rowOffset = (y - winMinY) * width;
    let x = scanMinX;
    while (x <= scanMaxX) {
      if (!visited[rowOffset + (x - winMinX)]) {
        x++;
        continue;
      }
      const x1 = x;
      while (x + 1 <= scanMaxX && visited[rowOffset + (x + 1 - winMinX)]) {
        x++;
      }
      const x2 = x;
      const runKey = x1 * ROOM_SIZE2 + x2;
      const existing = prevRowRects.get(runKey);
      if (existing) {
        existing.y2 = y;
        currentRowRects.set(runKey, existing);
      } else {
        const rect = { x1, x2, y1: y, y2: y };
        rects.push(rect);
        currentRowRects.set(runKey, rect);
      }
      x++;
    }
    prevRowRects = currentRowRects;
  }
  return rects;
}
function collectTilesFromRects(rects) {
  const tiles = /* @__PURE__ */ new Set();
  for (const rect of rects) {
    const minX = Math.max(0, rect.x1);
    const maxX = Math.min(ROOM_SIZE2 - 1, rect.x2);
    const minY = Math.max(0, rect.y1);
    const maxY = Math.min(ROOM_SIZE2 - 1, rect.y2);
    for (let y = minY; y <= maxY; y++) {
      const rowOffset = y * ROOM_SIZE2;
      for (let x = minX; x <= maxX; x++) {
        tiles.add(rowOffset + x);
      }
    }
  }
  return tiles;
}
function mergeTilesToRects(tiles) {
  if (tiles.length === 0) return [];
  const grid = new Uint8Array(ROOM_SIZE2 * ROOM_SIZE2);
  let minX = ROOM_SIZE2;
  let maxX = -1;
  let minY = ROOM_SIZE2;
  let maxY = -1;
  for (const tile of tiles) {
    if (tile.x < 0 || tile.x >= ROOM_SIZE2 || tile.y < 0 || tile.y >= ROOM_SIZE2) continue;
    grid[tile.y * ROOM_SIZE2 + tile.x] = 1;
    if (tile.x < minX) minX = tile.x;
    if (tile.x > maxX) maxX = tile.x;
    if (tile.y < minY) minY = tile.y;
    if (tile.y > maxY) maxY = tile.y;
  }
  if (maxX < minX || maxY < minY) return [];
  const rects = [];
  let prevRowRects = /* @__PURE__ */ new Map();
  for (let y = minY; y <= maxY; y++) {
    const currentRowRects = /* @__PURE__ */ new Map();
    const rowOffset = y * ROOM_SIZE2;
    let x = minX;
    while (x <= maxX) {
      if (!grid[rowOffset + x]) {
        x++;
        continue;
      }
      const x1 = x;
      while (x + 1 <= maxX && grid[rowOffset + x + 1]) {
        x++;
      }
      const x2 = x;
      const runKey = x1 * ROOM_SIZE2 + x2;
      const existing = prevRowRects.get(runKey);
      if (existing) {
        existing.y2 = y;
        currentRowRects.set(runKey, existing);
      } else {
        const rect = { x1, x2, y1: y, y2: y };
        rects.push(rect);
        currentRowRects.set(runKey, rect);
      }
      x++;
    }
    prevRowRects = currentRowRects;
  }
  return rects;
}
function findThinWallCrossfireTiles(protectedCenters, isWall, protectedTiles, rangedRange = RANGED_ATTACK_RANGE) {
  const maxRange = Math.floor(rangedRange);
  if (maxRange < 2 || protectedCenters.length === 0) return [];
  const marked = new Uint8Array(ROOM_SIZE2 * ROOM_SIZE2);
  let minMarkedX = ROOM_SIZE2;
  let maxMarkedX = -1;
  let minMarkedY = ROOM_SIZE2;
  let maxMarkedY = -1;
  for (const center of protectedCenters) {
    if (center.x < 0 || center.x >= ROOM_SIZE2 || center.y < 0 || center.y >= ROOM_SIZE2) continue;
    const effectiveRange = center.distance === void 0 ? maxRange : Math.min(Math.floor(center.distance), maxRange);
    if (effectiveRange < 2) continue;
    const minX = Math.max(0, center.x - effectiveRange);
    const maxX = Math.min(ROOM_SIZE2 - 1, center.x + effectiveRange);
    const minY = Math.max(0, center.y - effectiveRange);
    const maxY = Math.min(ROOM_SIZE2 - 1, center.y + effectiveRange);
    for (let y = minY; y <= maxY; y++) {
      const rowOffset = y * ROOM_SIZE2;
      for (let x = minX; x <= maxX; x++) {
        const key = rowOffset + x;
        if (marked[key] || protectedTiles.has(key)) continue;
        if (isWall(x, y)) continue;
        marked[key] = 1;
        if (x < minMarkedX) minMarkedX = x;
        if (x > maxMarkedX) maxMarkedX = x;
        if (y < minMarkedY) minMarkedY = y;
        if (y > maxMarkedY) maxMarkedY = y;
      }
    }
  }
  if (maxMarkedX < minMarkedX || maxMarkedY < minMarkedY) return [];
  const result = [];
  for (let y = minMarkedY; y <= maxMarkedY; y++) {
    const rowOffset = y * ROOM_SIZE2;
    for (let x = minMarkedX; x <= maxMarkedX; x++) {
      if (marked[rowOffset + x]) result.push({ x, y });
    }
  }
  return result;
}
function planThinWallCrossfireDefense(input) {
  if (input.crossfireTiles.length === 0) {
    return { blockerWalls: [], minCutFallbackTiles: [], minCutFallbackRects: [] };
  }
  const seen = /* @__PURE__ */ new Set();
  const candidates = [];
  const fallbackTiles = [];
  for (const tile of input.crossfireTiles) {
    if (tile.x < 0 || tile.x >= ROOM_SIZE2 || tile.y < 0 || tile.y >= ROOM_SIZE2) continue;
    const key = tile.y * ROOM_SIZE2 + tile.x;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isInProtectedBounds(tile.x, tile.y) || input.isOccupiedOrBlocked(tile.x, tile.y)) {
      fallbackTiles.push({ x: tile.x, y: tile.y });
      continue;
    }
    candidates.push({ x: tile.x, y: tile.y });
  }
  let blockerWalls = candidates;
  if (candidates.length > 0 && input.connectivity) {
    const existingWalls = input.connectivity.existingWalls ?? [];
    const existingKeys = /* @__PURE__ */ new Set();
    const walls = [];
    for (const wall of existingWalls) {
      existingKeys.add(wall.y * ROOM_SIZE2 + wall.x);
      walls.push(wall);
    }
    for (const tile of candidates) {
      const key = tile.y * ROOM_SIZE2 + tile.x;
      if (existingKeys.has(key)) continue;
      walls.push({ x: tile.x, y: tile.y, deletable: true });
    }
    const connectivityResult = resolveWallConnectivity({
      width: ROOM_SIZE2,
      height: ROOM_SIZE2,
      blocked: input.connectivity.blocked,
      origin: input.connectivity.origin,
      exits: input.connectivity.exits,
      targets: input.connectivity.targets,
      walls
    });
    const rejectedKeys = /* @__PURE__ */ new Set();
    for (const wall of connectivityResult.removedWalls) {
      rejectedKeys.add(wall.y * ROOM_SIZE2 + wall.x);
    }
    for (const target of connectivityResult.unresolvedTargets) {
      rejectedKeys.add(target.y * ROOM_SIZE2 + target.x);
    }
    if (rejectedKeys.size > 0) {
      blockerWalls = [];
      for (const tile of candidates) {
        if (rejectedKeys.has(tile.y * ROOM_SIZE2 + tile.x)) {
          fallbackTiles.push(tile);
        } else {
          blockerWalls.push(tile);
        }
      }
    }
  }
  return {
    blockerWalls,
    minCutFallbackTiles: fallbackTiles,
    minCutFallbackRects: mergeTilesToRects(fallbackTiles)
  };
}
function getControllerGuardRampartTiles(controllerPos, isWall) {
  if (controllerPos.x < 0 || controllerPos.x >= ROOM_SIZE2 || controllerPos.y < 0 || controllerPos.y >= ROOM_SIZE2) {
    return null;
  }
  const guardTiles = [];
  for (const [dx, dy] of NEIGHBOR_OFFSETS2) {
    const nx = controllerPos.x + dx;
    const ny = controllerPos.y + dy;
    if (!isInProtectedBounds(nx, ny)) return null;
    if (isWall(nx, ny)) continue;
    guardTiles.push({ x: nx, y: ny });
  }
  return guardTiles;
}
function shouldDecoupleControllerDefense(input) {
  const minSavings = input.minSavings ?? DEFAULT_CONTROLLER_DECOUPLE_MIN_SAVINGS;
  if (input.controllerGuardCount <= 0) return false;
  if (input.mergedRampartCount < 0 || input.decoupledBaseRampartCount < 0 || minSavings < 0) return false;
  return input.decoupledBaseRampartCount + input.controllerGuardCount + minSavings <= input.mergedRampartCount;
}

// ../../screeps-bot/src/room/planner/variation-builder-base.ts
var RoomVariationBuilderBase = class {
  constructor(roomName, variation, wallMatrix, exitMatrix) {
    this.roomName = roomName;
    this.variation = variation;
    this.currentStep = 0;
    this.finished = false;
    this.failed = false;
    this.roomPlan = new RoomPlan(this.roomName);
    this.terrain = new Room.Terrain(this.roomName);
    this.minCutBounds = [];
    this.protectedDistances = /* @__PURE__ */ new Map();
    this.baseMinCutBounds = [];
    this.baseProtectedDistances = /* @__PURE__ */ new Map();
    this.placementManager = new PlacementManager(this.roomPlan, new PathFinder.CostMatrix(), wallMatrix, exitMatrix);
  }
  getRoomPlan() {
    return this.roomPlan;
  }
  buildNextStep() {
    const stepResult = this.buildStep(this.currentStep);
    this.currentStep++;
    if (stepResult === "failed") {
      this.failed = true;
      this.finished = true;
      return;
    }
    if (stepResult === "done") {
      this.finished = true;
      hivemind_default.log("rooms", this.roomName).info("\u623F\u95F4\u89C4\u5212\u65B9\u6848\u751F\u6210\u5B8C\u6210 " + this.variation);
    }
  }
  isFailed() {
    return this.failed;
  }
  buildStep(step) {
    return "done";
  }
  placeBayStructures(bayPosition, options = {}) {
    const allowNearExit = options.source && !options.spawn;
    if (this.roomPlan.canPlaceMore("spawn") && options.spawn) {
      handleMapArea(bayPosition.x, bayPosition.y, (x, y) => {
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return true;
        if (!this.placementManager.isBuildableTile(x, y, false, allowNearExit)) return true;
        if (x === bayPosition.x && y === bayPosition.y) return true;
        let spawnPlaced = false;
        handleMapArea(x, y, (x2, y2) => {
          if (x2 === bayPosition.x && y2 === bayPosition.y) return true;
          if (!this.roomPlan.hasPosition("road", new RoomPosition(x2, y2, this.roomName))) return true;
          this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "spawn." + this.roomPlan.getPositions("spawn").length);
          this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "spawn");
          spawnPlaced = true;
          return false;
        });
        if (spawnPlaced) return false;
        return true;
      });
    }
    let linkPlaced = !this.roomPlan.canPlaceMore("link") || !options.source;
    handleMapArea(bayPosition.x, bayPosition.y, (x, y) => {
      if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return;
      if (!this.placementManager.isBuildableTile(x, y, false, allowNearExit)) return;
      if (x === bayPosition.x && y === bayPosition.y) return;
      if (linkPlaced) {
        this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "extension");
        if (options.source) {
          this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "extension.harvester");
        } else {
          if (typeof options.id !== "undefined") {
            this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "extension.bay." + options.id);
          }
          this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "extension.bay");
        }
      } else {
        this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "link");
        if (options.source) {
          this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "link.source");
        }
        linkPlaced = true;
      }
    });
  }
  /**
   * 为没有成功落在 bay 内的方案补放首座 Spawn。
   *
   * Spawn 必须贴着规划道路，避免采集位被占用时无法离开。
   */
  ensureSpawnPlacement() {
    if (this.roomPlan.getPositions("spawn").length > 0) return "ok";
    const anchors = [...this.roomPlan.getPositions("bay_center"), ...this.roomPlan.getPositions("road")];
    for (const anchor of anchors) {
      let spawnPosition;
      handleMapArea(anchor.x, anchor.y, (x, y) => {
        if (!this.placementManager.isBuildableTile(x, y, false)) return true;
        let hasAdjacentRoad = false;
        handleMapArea(x, y, (x2, y2) => {
          if (this.roomPlan.hasPosition("road", new RoomPosition(x2, y2, this.roomName))) {
            hasAdjacentRoad = true;
            return false;
          }
          return true;
        });
        if (!hasAdjacentRoad) return true;
        spawnPosition = new RoomPosition(x, y, this.roomName);
        return false;
      });
      if (!spawnPosition) continue;
      this.placementManager.planLocation(spawnPosition, "spawn.0");
      this.placementManager.planLocation(spawnPosition, "spawn");
      this.protectPosition(spawnPosition, 0);
      return "ok";
    }
    return "failed";
  }
  /**
   * Places a link near a given road.
   *
   * @param {RoomPosition[]} sourceRoads
   *   Positions that make up the road.
   * @param {string} linkType
   *   Type identifier for this link, like `source` or `controller`.
   */
  placeLink(sourceRoads, linkType) {
    const targetPos = this.findLinkPosition(sourceRoads);
    if (!targetPos) return;
    if (linkType) {
      this.placementManager.planLocation(targetPos, "link." + linkType, null);
    }
    this.placementManager.planLocation(targetPos, "link");
    this.protectPosition(targetPos, 0);
  }
  /**
   * Finds a spot for a link near a given road.
   *
   * @param {RoomPosition[]} sourceRoads
   *   Positions that make up the road.
   *
   * @return {RoomPosition}
   *   A Position at which a container can be placed.
   */
  findLinkPosition(sourceRoads) {
    let targetPosition;
    for (const pos of _.slice(sourceRoads, 0, 3)) {
      handleMapArea(pos.x, pos.y, (x, y) => {
        if (this.placementManager.isBuildableTile(x, y, false, true)) {
          targetPosition = new RoomPosition(x, y, pos.roomName);
          return false;
        }
        return true;
      });
      if (targetPosition) break;
    }
    return targetPosition;
  }
  /**
   * Places a container near a given road.
   *
   * @param {RoomPosition[]} sourceRoads
   *   Positions that make up the road.
   * @param {string} containerType
   *   Type identifier for this container, like `source` or `controller`.
   */
  placeContainer(sourceRoads, containerType) {
    const targetPos = this.findContainerPosition(sourceRoads);
    if (!targetPos) return null;
    if (containerType) {
      this.placementManager.planLocation(targetPos, "container." + containerType, null);
    }
    this.placementManager.planLocation(targetPos, "container", 1);
    return targetPos;
  }
  /**
   * Finds a spot for a container near or on a given road.
   *
   * @param {RoomPosition[]} sourceRoads
   *   Positions that make up the road.
   *
   * @return {RoomPosition}
   *   A Position at which a container can be placed.
   */
  findContainerPosition(sourceRoads) {
    if (sourceRoads[0] && this.placementManager.isBuildableTile(sourceRoads[0].x, sourceRoads[0].y, true, true)) {
      return sourceRoads[0];
    }
    if (sourceRoads[1] && this.placementManager.isBuildableTile(sourceRoads[1].x, sourceRoads[1].y, true, true)) {
      return sourceRoads[1];
    }
    return this.findLinkPosition(sourceRoads);
  }
  /**
   * Adds a position to be protected by minCut (recorded in both merged and base protection sets).
   */
  protectPosition(pos, distance2) {
    const effectiveDistance = typeof distance2 === "undefined" ? hivemind_default.settings.get("minCutRampartDistance") : distance2;
    if (!this.protectedDistances) this.protectedDistances = /* @__PURE__ */ new Map();
    if (!this.minCutBounds) this.minCutBounds = [];
    if (!this.baseProtectedDistances) this.baseProtectedDistances = /* @__PURE__ */ new Map();
    if (!this.baseMinCutBounds) this.baseMinCutBounds = [];
    this.recordProtectedPosition(pos, effectiveDistance, this.protectedDistances, this.minCutBounds);
    this.recordProtectedPosition(pos, effectiveDistance, this.baseProtectedDistances, this.baseMinCutBounds);
  }
  /**
   * Adds a controller-side position to the merged minCut bounds only,
   * keeping the standalone base protection bounds isolated for decoupled defense comparison.
   */
  protectControllerPosition(pos, distance2) {
    const effectiveDistance = typeof distance2 === "undefined" ? hivemind_default.settings.get("minCutRampartDistance") : distance2;
    if (!this.protectedDistances) this.protectedDistances = /* @__PURE__ */ new Map();
    if (!this.minCutBounds) this.minCutBounds = [];
    this.recordProtectedPosition(pos, effectiveDistance, this.protectedDistances, this.minCutBounds);
  }
  recordProtectedPosition(pos, distance2, distances, bounds) {
    const tileKey = pos.y * 50 + pos.x;
    const existingDistance = distances.get(tileKey);
    if (typeof existingDistance !== "undefined" && existingDistance >= distance2) return;
    distances.set(tileKey, distance2);
    const rects = getProtectedRectsForPosition(pos, distance2, (x, y) => this.terrain.get(x, y) === TERRAIN_MASK_WALL);
    for (const rect of rects) {
      bounds.push(rect);
    }
  }
  /** 导出指定保护距离表收集的保护中心及其最大保护半径（默认合并保护集）。 */
  getProtectedCenters(distances = this.protectedDistances) {
    const centers = [];
    if (!distances) return centers;
    for (const [tileKey, distance2] of distances) {
      centers.push({
        x: tileKey % 50,
        y: Math.floor(tileKey / 50),
        distance: distance2
      });
    }
    return centers;
  }
};

// ../../screeps-bot/src/utils/pathing/room-info.ts
function getExitCenters(roomName) {
  return cache_default.inHeap("exitCenters:" + roomName, 1e4, () => {
    const exitCoords = getExitCoordsByDirection(roomName);
    return findExitCenters(roomName, exitCoords);
  });
}
function getExitCoordsByDirection(roomName) {
  const terrain = new Room.Terrain(roomName);
  const exitCoords = {
    N: [],
    S: [],
    W: [],
    E: []
  };
  for (let i = 1; i < 49; i++) {
    if (terrain.get(0, i) !== TERRAIN_MASK_WALL) exitCoords.W.push(new RoomPosition(0, i, roomName));
    if (terrain.get(49, i) !== TERRAIN_MASK_WALL) exitCoords.E.push(new RoomPosition(49, i, roomName));
    if (terrain.get(i, 0) !== TERRAIN_MASK_WALL) exitCoords.N.push(new RoomPosition(i, 0, roomName));
    if (terrain.get(i, 49) !== TERRAIN_MASK_WALL) exitCoords.S.push(new RoomPosition(i, 49, roomName));
  }
  return exitCoords;
}
function findExitCenters(roomName, exitCoords) {
  const exitCenters = {
    N: [],
    S: [],
    W: [],
    E: []
  };
  for (const dir of _.keys(exitCoords)) {
    let startPos = null;
    let previousPos = null;
    for (const pos of exitCoords[dir]) {
      if (!startPos) {
        startPos = pos;
      }
      if (previousPos && pos.getRangeTo(previousPos) > 1) {
        const middlePos = new RoomPosition(Math.ceil((previousPos.x + startPos.x) / 2), Math.ceil((previousPos.y + startPos.y) / 2), roomName);
        exitCenters[dir].push(middlePos);
        startPos = pos;
      }
      previousPos = pos;
    }
    if (startPos) {
      const middlePos = new RoomPosition(Math.ceil((previousPos.x + startPos.x) / 2), Math.ceil((previousPos.y + startPos.y) / 2), roomName);
      exitCenters[dir].push(middlePos);
    }
  }
  return exitCenters;
}

// ../../screeps-bot/src/room/planner/harvest-position-policy.ts
function chooseHarvestPositionWithFallback(normalCandidates, fallbackCandidates) {
  return chooseBestHarvestPosition(normalCandidates) || chooseBestHarvestPosition(fallbackCandidates);
}
function chooseBestHarvestPosition(candidates) {
  let best = null;
  for (const candidate of candidates) {
    if (!best || candidate.freeTileCount > best.freeTileCount) best = candidate;
  }
  return best;
}

// ../../screeps-bot/src/room/planner/fastfiller-module.ts
var FAST_FILLER_SIZE = 7;
var BASE_LAYOUT = [
  // Spawn。
  { x: 1, y: 2, labels: ["spawn.0", "spawn"] },
  { x: 5, y: 2, labels: ["spawn.1", "spawn"] },
  { x: 3, y: 5, labels: ["spawn.2", "spawn"] },
  // 电池容器（双写通用标签）。
  { x: 1, y: 3, labels: ["container", "container.spawn"] },
  { x: 5, y: 3, labels: ["container", "container.spawn"] },
  // Link（双写通用标签）。
  { x: 3, y: 3, labels: ["link", "link.spawn"] },
  // 工位（双写通用标签，供 getLocations('fastfiller.seat') 一把取出全部工位）。
  { x: 2, y: 2, labels: ["fastfiller.seat.0", "fastfiller.seat"] },
  { x: 4, y: 2, labels: ["fastfiller.seat.1", "fastfiller.seat"] },
  { x: 2, y: 4, labels: ["fastfiller.seat.2", "fastfiller.seat"] },
  { x: 4, y: 4, labels: ["fastfiller.seat.3", "fastfiller.seat"] },
  // Extension 15 格。
  { x: 1, y: 1, labels: ["extension.ff", "extension"] },
  { x: 2, y: 1, labels: ["extension.ff", "extension"] },
  { x: 3, y: 1, labels: ["extension.ff", "extension"] },
  { x: 4, y: 1, labels: ["extension.ff", "extension"] },
  { x: 5, y: 1, labels: ["extension.ff", "extension"] },
  { x: 3, y: 2, labels: ["extension.ff", "extension"] },
  { x: 2, y: 3, labels: ["extension.ff", "extension"] },
  { x: 4, y: 3, labels: ["extension.ff", "extension"] },
  { x: 1, y: 4, labels: ["extension.ff", "extension"] },
  { x: 3, y: 4, labels: ["extension.ff", "extension"] },
  { x: 5, y: 4, labels: ["extension.ff", "extension"] },
  { x: 1, y: 5, labels: ["extension.ff", "extension"] },
  { x: 2, y: 5, labels: ["extension.ff", "extension"] },
  { x: 4, y: 5, labels: ["extension.ff", "extension"] },
  { x: 5, y: 5, labels: ["extension.ff", "extension"] }
];
for (let x = 0; x < FAST_FILLER_SIZE; x++) {
  for (let y = 0; y < FAST_FILLER_SIZE; y++) {
    const onRing = x === 0 || y === 0 || x === FAST_FILLER_SIZE - 1 || y === FAST_FILLER_SIZE - 1;
    const isCorner = (x === 0 || x === FAST_FILLER_SIZE - 1) && (y === 0 || y === FAST_FILLER_SIZE - 1);
    if (onRing && !isCorner) {
      BASE_LAYOUT.push({ x, y, labels: ["road"] });
    }
  }
}
function rotateOffset(x, y, rotation) {
  const max = FAST_FILLER_SIZE - 1;
  switch (rotation) {
    case 1:
      return { x: max - y, y: x };
    case 2:
      return { x: max - x, y: max - y };
    case 3:
      return { x: y, y: max - x };
    default:
      return { x, y };
  }
}
function getFastFillerPlacements(rotation) {
  return BASE_LAYOUT.map((placement) => {
    const rotated = rotateOffset(placement.x, placement.y, rotation);
    return { x: rotated.x, y: rotated.y, labels: placement.labels };
  });
}
function findFastFillerAnchor(center, isBuildable, maxRadius = 10) {
  const half = Math.floor(FAST_FILLER_SIZE / 2);
  for (let radius = 0; radius <= maxRadius; radius++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
        const anchorX = center.x + dx - half;
        const anchorY = center.y + dy - half;
        if (anchorX < 0 || anchorY < 0) continue;
        if (anchorX + FAST_FILLER_SIZE > 50 || anchorY + FAST_FILLER_SIZE > 50) continue;
        let open = true;
        for (let x = anchorX; x < anchorX + FAST_FILLER_SIZE && open; x++) {
          for (let y = anchorY; y < anchorY + FAST_FILLER_SIZE; y++) {
            if (!isBuildable(x, y)) {
              open = false;
              break;
            }
          }
        }
        if (open) {
          return { x: anchorX, y: anchorY };
        }
      }
    }
  }
  return null;
}

// ../../screeps-bot/src/room/planner/rampart-structure-conflict-policy.ts
var RAMPART_BLOCKING_STRUCTURE_TYPES = ["spawn", "extension", "tower", "storage", "terminal", "factory", "lab", "powerSpawn", "nuker", "observer", "link", "extractor"];
var MINCUT_WALKABLE_COST = 1e3;
var MINCUT_EXPENDABLE_STRUCTURE_COST = 1001;
var MINCUT_BLOCKING_STRUCTURE_COST = 6e3;
function isValidTileCoord(coord) {
  return Number.isInteger(coord.x) && Number.isInteger(coord.y) && coord.x >= 0 && coord.x < 50 && coord.y >= 0 && coord.y < 50;
}
function toTileKey(coord) {
  return coord.y * 50 + coord.x;
}
function getSourceLinkCandidateTier(spot) {
  if (!spot.hasRemovableExtension) {
    if (spot.isInsideSafe) return 0;
    if (spot.isEndangered) return 1;
    return 4;
  }
  if (spot.isInsideSafe) return 2;
  if (spot.isEndangered) return 3;
  return 5;
}
function getMinCutTileCost(input) {
  if (input.hasFixedBlockingStructure) return MINCUT_BLOCKING_STRUCTURE_COST;
  if (input.hasExpendableBlockingStructure) return MINCUT_EXPENDABLE_STRUCTURE_COST;
  return MINCUT_WALKABLE_COST;
}
function isSourceLinkRelocatable(currentPos, candidateSpots) {
  if (!isValidTileCoord(currentPos)) return false;
  const currentKey = toTileKey(currentPos);
  for (const spot of candidateSpots) {
    if (!isValidTileCoord(spot)) continue;
    if (toTileKey(spot) !== currentKey) return true;
  }
  return false;
}
function shouldPlanRoadUnderRampart(input) {
  if (input.hasBlockingStructure) return false;
  return input.constructRoadsUnderRamparts || input.isSwamp;
}
function resolveRampartStructureConflicts(input) {
  const mainRampartKeys = /* @__PURE__ */ new Set();
  for (const tile of input.mainRampartTiles) {
    if (!isValidTileCoord(tile)) continue;
    mainRampartKeys.add(toTileKey(tile));
  }
  const removableExtensionKeys = /* @__PURE__ */ new Set();
  const validRemovableExtensions = [];
  for (const ext of input.removableExtensions) {
    if (!isValidTileCoord(ext)) continue;
    const key = toTileKey(ext);
    if (removableExtensionKeys.has(key)) continue;
    removableExtensionKeys.add(key);
    validRemovableExtensions.push({ x: ext.x, y: ext.y });
  }
  const totalExtensionCount = Math.max(0, Math.floor(input.totalExtensionCount));
  const maxExtensionCount = Math.max(0, Math.floor(input.maxExtensionCount));
  const targetExtensionCount = Math.min(totalExtensionCount, maxExtensionCount);
  const redundantExtensionCount = Math.max(0, totalExtensionCount - targetExtensionCount);
  const baseReplacements = [];
  const seenReplacementKeys = /* @__PURE__ */ new Set();
  for (const candidate of input.replacementExtensionCandidates) {
    if (!isValidTileCoord(candidate)) continue;
    const key = toTileKey(candidate);
    if (seenReplacementKeys.has(key)) continue;
    if (mainRampartKeys.has(key) || removableExtensionKeys.has(key)) continue;
    seenReplacementKeys.add(key);
    baseReplacements.push({ coord: { x: candidate.x, y: candidate.y }, key });
  }
  const relocatedSourceLinks = [];
  const occupiedLinkTargetKeys = /* @__PURE__ */ new Set();
  const handledLinkSourceKeys = /* @__PURE__ */ new Set();
  const displacedExtensionKeys = /* @__PURE__ */ new Set();
  const displacedExtensions = [];
  for (const link of input.conflictingSourceLinks) {
    if (!isValidTileCoord(link.currentPos)) continue;
    const fromKey = toTileKey(link.currentPos);
    if (!mainRampartKeys.has(fromKey) || handledLinkSourceKeys.has(fromKey)) continue;
    handledLinkSourceKeys.add(fromKey);
    const candidates = link.candidateSpots.filter((spot) => {
      if (!isValidTileCoord(spot)) return false;
      const key = toTileKey(spot);
      return !mainRampartKeys.has(key) && !occupiedLinkTargetKeys.has(key);
    });
    if (candidates.length === 0) continue;
    candidates.sort((a, b) => getSourceLinkCandidateTier(a) - getSourceLinkCandidateTier(b));
    for (const spot of candidates) {
      const spotKey = toTileKey(spot);
      const nextDisplacedCount = displacedExtensions.length + (spot.hasRemovableExtension ? 1 : 0);
      let remainingReplacementCount = 0;
      for (const entry of baseReplacements) {
        if (entry.key !== spotKey && !occupiedLinkTargetKeys.has(entry.key)) {
          remainingReplacementCount++;
        }
      }
      if (nextDisplacedCount > redundantExtensionCount + remainingReplacementCount) continue;
      occupiedLinkTargetKeys.add(spotKey);
      relocatedSourceLinks.push({
        from: { x: link.currentPos.x, y: link.currentPos.y },
        to: { x: spot.x, y: spot.y },
        displacedExtension: spot.hasRemovableExtension
      });
      if (spot.hasRemovableExtension && !displacedExtensionKeys.has(spotKey)) {
        displacedExtensionKeys.add(spotKey);
        displacedExtensions.push({ x: spot.x, y: spot.y });
      }
      break;
    }
  }
  const usableReplacements = baseReplacements.filter((entry) => !occupiedLinkTargetKeys.has(entry.key)).map((entry) => entry.coord);
  const maxRemovableCount = redundantExtensionCount + usableReplacements.length;
  const removedExtensions = [...displacedExtensions];
  const remainingRemovalBudget = Math.max(0, maxRemovableCount - removedExtensions.length);
  let removedMainRampartCount = 0;
  for (const ext of validRemovableExtensions) {
    if (removedMainRampartCount >= remainingRemovalBudget) break;
    const key = toTileKey(ext);
    if (!mainRampartKeys.has(key) || displacedExtensionKeys.has(key)) continue;
    removedExtensions.push(ext);
    removedMainRampartCount++;
  }
  const remainingAfterRemoval = totalExtensionCount - removedExtensions.length;
  const neededReplacements = Math.max(0, targetExtensionCount - remainingAfterRemoval);
  const addedExtensions = usableReplacements.slice(0, neededReplacements);
  return {
    relocatedSourceLinks,
    removedExtensions,
    addedExtensions
  };
}
function hasMainRampartBlockingStructureConflict(mainRampartTiles, blockingStructureTiles) {
  const mainRampartKeys = /* @__PURE__ */ new Set();
  for (const tile of mainRampartTiles) {
    if (!isValidTileCoord(tile)) continue;
    mainRampartKeys.add(toTileKey(tile));
  }
  if (mainRampartKeys.size === 0) return false;
  for (const tile of blockingStructureTiles) {
    if (!isValidTileCoord(tile)) continue;
    if (mainRampartKeys.has(toTileKey(tile))) return true;
  }
  return false;
}

// ../../screeps-bot/src/room/planner/variation-builder.ts
var TILE_IS_ENDANGERED = 0;
var TILE_IS_SAFE = 1;
var TILE_IS_UNSAFE = 2;
var TILE_IS_UNSAFE_NEAR_WALL = 3;
var decorativeWallPattern = [
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1],
  [0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0, 0],
  [0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 1]
];
var RoomVariationBuilder = class extends RoomVariationBuilderBase {
  constructor(roomName, variation, variationInfo, wallMatrix, exitMatrix) {
    super(roomName, variation, wallMatrix, exitMatrix);
    this.variationInfo = variationInfo;
    this.decoupledControllerGuardKeys = /* @__PURE__ */ new Set();
    hivemind_default.log("rooms", this.roomName).info("\u5F00\u59CB\u751F\u6210\u623F\u95F4\u89C4\u5212\u65B9\u6848 " + variation);
    this.steps = [
      this.gatherExitCoords,
      this.determineCorePosition,
      this.determineHarvesterPositions,
      this.determineUpgraderPosition,
      this.placeRoadNetwork,
      this.placeRoomCore,
      this.placeFastFiller,
      this.placeHarvestBayStructures,
      this.placeHelperParkingLot,
      this.placeLabs,
      this.placeBays,
      this.placeHighLevelStructures,
      this.placeRamparts,
      this.placeQuadBreaker,
      this.placeDecorativeWalls,
      this.sealRoom,
      this.placeTowers,
      this.placeRoadsToRamps,
      this.placeOnRamps,
      this.enforceWallConnectivity
    ];
  }
  buildStep(step) {
    if (step < this.steps.length) {
      const method = this.steps[step];
      return method.call(this);
    }
    return "done";
  }
  gatherExitCoords() {
    this.exitCenters = getExitCenters(this.roomName);
    for (const dir in this.exitCenters) {
      for (const pos of this.exitCenters[dir]) {
        this.placementManager.planLocation(pos, "exit", null);
      }
    }
    return "ok";
  }
  determineCorePosition() {
    if (!this.variationInfo.roomCenter) return "failed";
    this.roomCenter = this.variationInfo.roomCenter;
    this.roomCenterEntrances = [
      new RoomPosition(this.roomCenter.x + 2, this.roomCenter.y, this.roomName),
      new RoomPosition(this.roomCenter.x - 2, this.roomCenter.y, this.roomName),
      new RoomPosition(this.roomCenter.x, this.roomCenter.y + 2, this.roomName),
      new RoomPosition(this.roomCenter.x, this.roomCenter.y - 2, this.roomName)
    ];
    this.placementManager.planLocation(this.roomCenter, "center", null);
    return "ok";
  }
  determineHarvesterPositions() {
    this.sourceInfo = {};
    for (const source of this.getSourcePositions()) {
      this.placementManager.blockPosition(source.x, source.y);
      const harvestPosition = this.determineHarvestPositionForSource(source);
      if (!harvestPosition) return "failed";
      this.placementManager.planLocation(harvestPosition, "harvester", null);
      this.placementManager.planLocation(harvestPosition, "harvester." + source.id, null);
      this.placementManager.planLocation(harvestPosition, "bay_center", null);
      handleMapArea(harvestPosition.x, harvestPosition.y, (x, y) => {
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return;
        this.placementManager.discouragePosition(x, y);
      });
      this.storeHarvestPosition(source, harvestPosition);
    }
    for (const mineral of this.getMineralPositions()) {
      const mineralPosition = new RoomPosition(mineral.x, mineral.y, this.roomName);
      this.placementManager.planLocation(mineralPosition, "extractor");
      const mineralRoads = this.placementManager.findAccessRoad(mineralPosition, this.roomCenterEntrances);
      for (const pos of mineralRoads) {
        this.placementManager.planLocation(pos, "road", 1);
        this.placementManager.planLocation(pos, "road.mineral", null);
      }
      this.placeContainer(mineralRoads, "mineral");
      this.storeHarvestPosition(mineral, mineralRoads[0]);
    }
    return "ok";
  }
  /** 房间源点列表；独立成 protected 方法便于测试替换。 */
  getSourcePositions() {
    return getRoomIntel(this.roomName).getSourcePositions();
  }
  /** 房间矿物列表；独立成 protected 方法便于测试替换。 */
  getMineralPositions() {
    return getRoomIntel(this.roomName).getMineralPositions();
  }
  determineHarvestPositionForSource(source) {
    const candidate = chooseHarvestPositionWithFallback(this.getHarvestPositionCandidates(source, false), this.getHarvestPositionCandidates(source, true));
    if (!candidate) return null;
    return new RoomPosition(candidate.x, candidate.y, this.roomName);
  }
  /**
   * 查找来源周围的可用采集位。
   *
   * 第一次按普通出口距离查找；只有完全找不到时，才允许靠近出口的格子。
   */
  getHarvestPositionCandidates(source, allowNearExit) {
    const candidates = [];
    handleMapArea(source.x, source.y, (x, y) => {
      if (!this.placementManager.isBuildableTile(x, y, false, allowNearExit)) return;
      let freeTileCount = 0;
      handleMapArea(x, y, (x2, y2) => {
        if (!this.placementManager.isBuildableTile(x2, y2, false, allowNearExit)) return;
        freeTileCount++;
      });
      candidates.push({ x, y, freeTileCount });
    });
    return candidates;
  }
  storeHarvestPosition(source, harvestPosition) {
    this.placementManager.blockPosition(harvestPosition.x, harvestPosition.y);
    this.sourceInfo[source.id] = {
      harvestPosition
    };
  }
  determineUpgraderPosition() {
    const roomIntel = getRoomIntel(this.roomName);
    const controllerPosition = roomIntel.getControllerPosition();
    this.protectControllerPosition(controllerPosition, 1);
    const controllerRoads = this.findBestControllerRoad(controllerPosition);
    for (const pos of controllerRoads) {
      this.protectControllerPosition(pos, 0);
      if (pos.getRangeTo(controllerRoads[0]) === 0) continue;
      this.placementManager.planLocation(pos, "road", 1);
      this.placementManager.planLocation(pos, "road.controller", null);
    }
    this.placementManager.planLocation(controllerRoads[0], "upgrader.0", 1);
    this.protectControllerPosition(controllerRoads[0], 1);
    const containerPosition = this.variationInfo.fastFiller ? null : this.placeContainer(controllerRoads, "controller");
    if (containerPosition) {
      this.placementManager.planLocation(containerPosition, "road", null);
      this.placementManager.planLocation(containerPosition, "road.controller", null);
    }
    const controllerLinkPosition = this.placeControllerLink(controllerRoads[0], containerPosition || controllerPosition);
    this.planControllerLinkColocatedContainer(controllerLinkPosition);
    if (containerPosition) {
      handleMapArea(containerPosition.x, containerPosition.y, (x, y) => {
        if (!this.placementManager.isBuildableTile(x, y, false, true)) return;
        if (this.terrain.get(x, y) !== TERRAIN_MASK_SWAMP) return;
        const position = new RoomPosition(x, y, this.roomName);
        this.placementManager.planLocation(position, "road", 1);
        this.placementManager.planLocation(position, "road.controller", null);
      });
    }
    this.placementManager.blockPosition(controllerRoads[0].x, controllerRoads[0].y);
    return "ok";
  }
  findBestControllerRoad(controllerPosition) {
    let best;
    handleMapArea(
      controllerPosition.x,
      controllerPosition.y,
      (x, y) => {
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return;
        const availableSpots = this.getAvailableUpgraderSpotCount(x, y, controllerPosition);
        if (availableSpots < 3) return;
        const startPosition = new RoomPosition(x, y, this.roomName);
        const path = this.placementManager.findAccessRoad(startPosition, this.roomCenterEntrances);
        path.splice(0, 0, startPosition);
        const score = path.length - availableSpots * 1.1;
        if (!best || best.score > score) best = { path, score };
      },
      3
    );
    return best?.path;
  }
  getAvailableUpgraderSpotCount(x, y, controllerPosition) {
    let validSpots = 0;
    handleMapArea(x, y, (x2, y2) => {
      if (this.terrain.get(x2, y2) === TERRAIN_MASK_WALL) return;
      if (controllerPosition.getRangeTo(x2, y2) > 3) return;
      validSpots++;
    });
    return validSpots;
  }
  /**
   * Places the controller link near the main upgrade position.
   */
  placeControllerLink(upgradePosition, controllerPosition) {
    const targetPos = this.findControllerLinkPosition(upgradePosition, controllerPosition);
    if (!targetPos) return null;
    this.placementManager.planLocation(targetPos, "link.controller", null);
    this.placementManager.planLocation(targetPos, "link");
    this.protectControllerPosition(targetPos, 0);
    return targetPos;
  }
  /**
   * 快填变体的控制器容器与控制器 link 同格共址：控制器 link 排进
   * RCL 蓝图前（快填房 RCL6 前）由容器衔接升级工取能（RCL≥2 起），
   * 之后 room-manager 原位拆容器换 link。非快填变体的控制器容器在
   * 独立位置，不经此路。
   */
  planControllerLinkColocatedContainer(controllerLinkPosition) {
    if (!this.variationInfo.fastFiller || !controllerLinkPosition) return;
    this.placementManager.planLocation(controllerLinkPosition, "container.controller", null);
    this.placementManager.planLocation(controllerLinkPosition, "container", 1);
  }
  /**
   * Finds the best spot for a controller link near the main upgrade position.
   */
  findControllerLinkPosition(upgradePosition, controllerPosition) {
    let best;
    handleMapArea(upgradePosition.x, upgradePosition.y, (x, y) => {
      if (!this.placementManager.isBuildableTile(x, y, false, true)) return;
      let score = this.getAvailableUpgraderSpotCount(x, y, controllerPosition) - 1;
      if (controllerPosition.getRangeTo(x, y) > 3) score += 1.5;
      if (!best || best.score < score) best = { pos: new RoomPosition(x, y, upgradePosition.roomName), score };
    });
    return best.pos;
  }
  placeRoadNetwork() {
    for (const dir of _.keys(this.exitCenters)) {
      for (const pos of this.exitCenters[dir]) {
        const exitRoads = this.placementManager.findAccessRoad(pos, this.roomCenterEntrances);
        for (const pos2 of exitRoads) {
          this.placementManager.planLocation(pos2, "road.exit", 1);
        }
      }
    }
    this.roomPlan.removeAllPositions("road.exit");
    return "ok";
  }
  placeHarvestBayStructures() {
    const roomIntel = getRoomIntel(this.roomName);
    for (const source of roomIntel.getSourcePositions()) {
      const shouldAddSpawn = this.variationInfo.sourcesWithSpawn.includes(source.id);
      const harvestPosition = this.sourceInfo[source.id]?.harvestPosition;
      if (!harvestPosition) return "failed";
      const sourceRoads = this.placementManager.findAccessRoad(harvestPosition, this.roomCenterEntrances);
      for (const pos of sourceRoads) {
        this.placementManager.planLocation(pos, "road", 1);
        this.placementManager.planLocation(pos, "road.source", null);
        if (shouldAddSpawn) this.protectPosition(pos, 0);
      }
      this.placementManager.planLocation(harvestPosition, "container.source", null);
      this.placementManager.planLocation(harvestPosition, "container", null);
      this.placeBayStructures(harvestPosition, { spawn: shouldAddSpawn, source: true });
    }
    return "ok";
  }
  /**
   * Places structures that are fixed to the room's center.
   */
  placeRoomCore() {
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x - 2, this.roomCenter.y, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x + 2, this.roomCenter.y, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x, this.roomCenter.y - 2, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x, this.roomCenter.y + 2, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x - 1, this.roomCenter.y - 1, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x - 1, this.roomCenter.y + 1, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x + 1, this.roomCenter.y - 1, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x + 1, this.roomCenter.y + 1, this.roomName), "road", 1);
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x, this.roomCenter.y + 1, this.roomName), "storage");
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x, this.roomCenter.y - 1, this.roomName), "terminal");
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x + 1, this.roomCenter.y, this.roomName), "factory");
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x - 1, this.roomCenter.y, this.roomName), "link");
    this.placementManager.planLocation(new RoomPosition(this.roomCenter.x - 1, this.roomCenter.y, this.roomName), "link.storage");
    return "ok";
  }
  /**
   * 集中式快填区：把 3 spawn、15 extension、2 电池容器、1 link 收进
   * 核心旁 7×7 缺角形状，spawn 不再散到矿边。
   *
   * 仅 fastFiller 变体执行；找不到完整 7×7 可建区域时判定方案失败，
   * 由矿边 variation 兜底。
   */
  placeFastFiller() {
    if (!this.variationInfo.fastFiller) return "ok";
    const isBuildable = (x, y) => this.placementManager.isBuildableTile(x, y, false, false);
    const anchor = findFastFillerAnchor(this.roomCenter, isBuildable);
    if (!anchor) return "failed";
    let bestRotation = 0;
    let bestScore;
    for (let rotation = 0; rotation < 4; rotation++) {
      let score = 0;
      for (const placement of getFastFillerPlacements(rotation)) {
        if (!placement.labels.includes("container.spawn")) continue;
        score += Math.max(Math.abs(anchor.x + placement.x - this.roomCenter.x), Math.abs(anchor.y + placement.y - this.roomCenter.y));
      }
      if (typeof bestScore === "undefined" || score < bestScore) {
        bestScore = score;
        bestRotation = rotation;
      }
    }
    for (const placement of getFastFillerPlacements(bestRotation)) {
      const pos = new RoomPosition(anchor.x + placement.x, anchor.y + placement.y, this.roomName);
      if (placement.labels.includes("road")) {
        this.placementManager.planLocation(pos, "road", 1);
        continue;
      }
      if (placement.labels.includes("spawn")) {
        this.placementManager.planLocation(pos, "spawn." + this.roomPlan.getPositions("spawn").length);
        this.placementManager.planLocation(pos, "spawn");
        continue;
      }
      for (const label of placement.labels) {
        this.placementManager.planLocation(pos, label);
      }
    }
    return "ok";
  }
  /**
   * Places parking spot for helper creep.
   */
  placeHelperParkingLot() {
    this.placementManager.startBuildingPlacement(this.roomCenter, this.roomCenterEntrances);
    const nextPos = this.placementManager.getNextAvailableBuildSpot();
    if (!nextPos) return "failed";
    this.placementManager.planLocation(nextPos, "road", 255);
    this.placementManager.planLocation(nextPos, "helper_parking");
    this.placementManager.placeAccessRoad(nextPos);
    this.placementManager.filterOpenList(encodePosition(nextPos));
    return "ok";
  }
  /**
   * Places extension bays.
   */
  placeBays() {
    this.placementManager.startBuildingPlacement(this.roomCenter, this.roomCenterEntrances);
    let count = 0;
    while (this.roomPlan.canPlaceMore("extension")) {
      const pos = this.findBayPosition();
      if (!pos) return "failed";
      this.placementManager.placeAccessRoad(pos);
      this.placementManager.planLocation(pos, "bay_center", 1);
      this.placeBayStructures(pos, { spawn: true, id: count++ });
      this.protectPosition(pos);
      this.placementManager.startBuildingPlacement();
    }
    return this.ensureSpawnPlacement();
  }
  /**
   * Finds best position to place a new bay at.
   *
   * @return {RoomPosition}
   *   The calculated position.
   */
  findBayPosition() {
    let maxExtensions = 0;
    let bestPos = null;
    let bestScore = 0;
    this.placementManager.startBuildingPlacement(this.roomCenter, this.roomCenterEntrances);
    while (maxExtensions < 8) {
      const nextPos = this.placementManager.getNextAvailableBuildSpot();
      if (!nextPos) break;
      if (this.placementManager.getExitDistance(nextPos.x, nextPos.y) < 8) continue;
      if (!this.placementManager.isBuildableTile(nextPos.x, nextPos.y)) continue;
      let tileCount = 0;
      if (this.placementManager.isBuildableTile(nextPos.x - 1, nextPos.y)) tileCount++;
      if (this.placementManager.isBuildableTile(nextPos.x + 1, nextPos.y)) tileCount++;
      if (this.placementManager.isBuildableTile(nextPos.x, nextPos.y - 1)) tileCount++;
      if (this.placementManager.isBuildableTile(nextPos.x, nextPos.y + 1)) tileCount++;
      if (this.placementManager.isBuildableTile(nextPos.x - 1, nextPos.y - 1)) tileCount++;
      if (this.placementManager.isBuildableTile(nextPos.x + 1, nextPos.y - 1)) tileCount++;
      if (this.placementManager.isBuildableTile(nextPos.x - 1, nextPos.y + 1)) tileCount++;
      if (this.placementManager.isBuildableTile(nextPos.x + 1, nextPos.y + 1)) tileCount++;
      if (tileCount <= maxExtensions) continue;
      maxExtensions = tileCount;
      const score = tileCount / (this.placementManager.getCurrentBuildSpotInfo().range + 10);
      if (score > bestScore && tileCount >= 4) {
        bestPos = nextPos;
        bestScore = score;
      }
    }
    if (maxExtensions < 4) return null;
    return bestPos;
  }
  /**
   * Places labs in big compounds.
   */
  placeLabs() {
    this.placementManager.startBuildingPlacement();
    while (this.roomPlan.canPlaceMore("lab")) {
      const nextPos = this.placementManager.getNextAvailableBuildSpot();
      if (!nextPos) return "failed";
      if (this.placementManager.getExitDistance(nextPos.x, nextPos.y) < 8) continue;
      const { x, y, roomName } = nextPos;
      for (const [dx, dy] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1]
      ]) {
        const availableTiles = [
          [x - dx, y + dy],
          [x - dx, y],
          [x - dx, y - dy],
          [x, y - dy],
          [x + dx, y - dy],
          [x, y + 2 * dy],
          [x + dx, y + 2 * dy],
          [x + 2 * dx, y + 2 * dy],
          [x + 2 * dx, y + dy],
          [x + 2 * dx, y]
        ];
        if (!this.canFitLabStamp(nextPos, dx, dy, availableTiles)) continue;
        this.placementManager.planLocation(new RoomPosition(x, y, roomName), "road", 1);
        this.placementManager.planLocation(new RoomPosition(x + dx, y, roomName), "lab");
        this.placementManager.planLocation(new RoomPosition(x + dx, y, roomName), "lab.reaction");
        this.placementManager.planLocation(new RoomPosition(x, y + dy, roomName), "lab");
        this.placementManager.planLocation(new RoomPosition(x, y + dy, roomName), "lab.reaction");
        this.placementManager.planLocation(new RoomPosition(x + dx, y + dy, roomName), "road", 1);
        this.placementManager.placeAccessRoad(nextPos);
        for (const [lx, ly] of availableTiles) {
          if (!this.roomPlan.canPlaceMore("lab")) break;
          if (!this.placementManager.isBuildableTile(lx, ly)) continue;
          this.placementManager.planLocation(new RoomPosition(lx, ly, roomName), "lab");
          this.placementManager.planLocation(new RoomPosition(lx, ly, roomName), "lab.reaction");
        }
        break;
      }
    }
    this.placementManager.startBuildingPlacement();
    return "ok";
  }
  canFitLabStamp(pos, dx, dy, availableTiles) {
    if (!this.placementManager.isBuildableTile(pos.x, pos.y)) return false;
    if (!this.placementManager.isBuildableTile(pos.x + dx, pos.y)) return false;
    if (!this.placementManager.isBuildableTile(pos.x, pos.y + dy)) return false;
    if (!this.placementManager.isBuildableTile(pos.x + dx, pos.y + dy)) return false;
    let freeTiles = 0;
    for (const [x, y] of availableTiles) {
      if (this.placementManager.isBuildableTile(x, y)) freeTiles++;
    }
    return freeTiles > 8;
  }
  placeHighLevelStructures() {
    this.placementManager.placeAll("powerSpawn", true);
    this.placementManager.placeAll("nuker", true);
    this.placementManager.placeAll("observer", false);
    return "ok";
  }
  placeRamparts() {
    const roomIntel = getRoomIntel(this.roomName);
    const safety = roomIntel.calculateAdjacentRoomSafety();
    const controllerPosition = roomIntel.getControllerPosition();
    if (controllerPosition) {
      this.protectControllerPosition(controllerPosition, 1);
    }
    for (const locationType of this.roomPlan.getPositionTypes()) {
      const baseType = locationType.split(".")[0];
      if (!CONTROLLER_STRUCTURES[baseType] || ["extension", "road", "container", "extractor", "link"].includes(baseType)) continue;
      for (const pos of this.roomPlan.getPositions(locationType)) {
        this.protectPosition(pos);
      }
    }
    const bounds = { x1: 0, x2: 49, y1: 0, y2: 49 };
    for (const exitDir of Object.keys(safety.directions)) {
      if (!safety.directions[exitDir]) continue;
      if (exitDir === "N") bounds.protectTopExits = true;
      if (exitDir === "S") bounds.protectBottomExits = true;
      if (exitDir === "W") bounds.protectLeftExits = true;
      if (exitDir === "E") bounds.protectRightExits = true;
    }
    const mergedCandidate = this.evaluateRampartCandidate(this.minCutBounds, this.protectedDistances, bounds);
    let selectedCandidate = mergedCandidate;
    const isWall = (x, y) => this.terrain.get(x, y) === TERRAIN_MASK_WALL;
    const controllerGuardTiles = controllerPosition ? getControllerGuardRampartTiles(controllerPosition, isWall) : null;
    if (controllerGuardTiles && controllerGuardTiles.length > 0 && this.baseMinCutBounds.length > 0) {
      const decoupledCandidate = this.evaluateRampartCandidate(this.baseMinCutBounds, this.baseProtectedDistances, bounds, {
        controllerGuardTiles,
        centerOnlySafeFlood: true
      });
      const effectiveGuardCount = decoupledCandidate.controllerGuardKeys.size;
      const baseOnlyRampartCount = decoupledCandidate.relevantWalls.length - effectiveGuardCount;
      const mergedSafeCount = this.countSafeTiles(mergedCandidate.safetyMatrix);
      const decoupledSafeCount = this.countSafeTiles(decoupledCandidate.safetyMatrix);
      const centerProtected = !this.roomCenter || decoupledCandidate.safetyMatrix.get(this.roomCenter.x, this.roomCenter.y) !== TILE_IS_UNSAFE;
      const preservesBaseSafety = centerProtected && (mergedSafeCount === 0 || decoupledSafeCount > 0);
      if (preservesBaseSafety && shouldDecoupleControllerDefense({
        mergedRampartCount: mergedCandidate.relevantWalls.length,
        decoupledBaseRampartCount: baseOnlyRampartCount,
        controllerGuardCount: effectiveGuardCount
      })) {
        selectedCandidate = decoupledCandidate;
      }
    }
    this.safetyMatrix = selectedCandidate.safetyMatrix;
    this.decoupledControllerGuardKeys = selectedCandidate === mergedCandidate ? /* @__PURE__ */ new Set() : selectedCandidate.controllerGuardKeys;
    for (const tile of selectedCandidate.blockerWallsToPlace) {
      const wallPos = new RoomPosition(tile.x, tile.y, this.roomName);
      this.placementManager.planLocation(wallPos, "wall");
      this.placementManager.planLocation(wallPos, "wall.blocker", null);
    }
    this.resolveRampartConflicts(selectedCandidate.relevantWalls, selectedCandidate.safetyMatrix);
    const blockingStructureKeys = this.collectBlockingStructureTileKeys();
    for (const wallPosition of selectedCandidate.relevantWalls) {
      this.placementManager.planLocation(wallPosition, "rampart", null);
      if (shouldPlanRoadUnderRampart({
        constructRoadsUnderRamparts: Boolean(settings_manager_default.get("constructRoadsUnderRamparts")),
        isSwamp: this.terrain.get(wallPosition.x, wallPosition.y) === TERRAIN_MASK_SWAMP,
        hasBlockingStructure: blockingStructureKeys.has(wallPosition.y * 50 + wallPosition.x)
      })) {
        this.placementManager.planLocation(wallPosition, "road", null);
        this.placementManager.planLocation(wallPosition, "road.rampart", null);
      }
    }
    return "ok";
  }
  /** 收集当前规划中所有不可通行建筑占用的格 key 集合。 */
  collectBlockingStructureTileKeys() {
    const blockingKeys = /* @__PURE__ */ new Set();
    for (const structureType of RAMPART_BLOCKING_STRUCTURE_TYPES) {
      for (const pos of this.roomPlan.getPositions(structureType)) {
        blockingKeys.add(pos.y * 50 + pos.x);
      }
    }
    return blockingKeys;
  }
  /** 收集所有已有语义占位（工位、中心、道路、容器与各类建筑等）的格 key 集合，防止冲突回补/搬移误覆盖。 */
  collectPlannedOccupiedTileKeys() {
    const occupiedKeys = /* @__PURE__ */ new Set();
    for (const locationType of this.roomPlan.getPositionTypes()) {
      if (!isOccupiedPlanLocationType(locationType)) continue;
      for (const pos of this.roomPlan.getPositions(locationType)) {
        occupiedKeys.add(pos.y * 50 + pos.x);
      }
    }
    return occupiedKeys;
  }
  /** 收集采集位邻域内可供 `link.source` 搬移的合法备选格。 */
  collectSourceLinkCandidateSpots(harvestPos, removableExtensionKeys, excludedKeys, safetyMatrix, occupiedPlannedKeys = this.collectPlannedOccupiedTileKeys()) {
    const candidateSpots = [];
    handleMapArea(harvestPos.x, harvestPos.y, (x, y) => {
      if (x === harvestPos.x && y === harvestPos.y) return;
      if (x < 1 || x > 48 || y < 1 || y > 48) return;
      if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return;
      const key = y * 50 + x;
      if (excludedKeys?.has(key)) return;
      if (this.placementManager.getExitDistance(x, y) <= 2) return;
      const candidatePos = new RoomPosition(x, y, this.roomName);
      if (this.roomPlan.hasPosition("road", candidatePos)) return;
      const hasRemovableExtension = removableExtensionKeys.has(key);
      if (!hasRemovableExtension && (occupiedPlannedKeys.has(key) || !this.placementManager.isBuildableTile(x, y, false, true))) return;
      const safetyValue = safetyMatrix ? safetyMatrix.get(x, y) : TILE_IS_UNSAFE;
      candidateSpots.push({
        x,
        y,
        isInsideSafe: safetyValue === TILE_IS_SAFE,
        isEndangered: safetyValue === TILE_IS_ENDANGERED,
        hasRemovableExtension
      });
    });
    return candidateSpots;
  }
  /**
   * 清理落在主城墙格上的 `link.source` 与可移除扩展冲突，并在安全区内维持扩展上限回补。
   */
  resolveRampartConflicts(relevantWalls, safetyMatrix) {
    const mainRampartTiles = [];
    const mainRampartKeys = /* @__PURE__ */ new Set();
    for (const pos of relevantWalls) {
      const key = pos.y * 50 + pos.x;
      if (mainRampartKeys.has(key)) continue;
      mainRampartKeys.add(key);
      mainRampartTiles.push({ x: pos.x, y: pos.y });
    }
    const allExtensions = this.roomPlan.getPositions("extension");
    const removableExtensions = [];
    const removableExtensionKeys = /* @__PURE__ */ new Set();
    let hasMainRampartRemovableExtension = false;
    for (const pos of allExtensions) {
      if (this.roomPlan.hasPosition("extension.ff", pos)) continue;
      const key = pos.y * 50 + pos.x;
      if (removableExtensionKeys.has(key)) continue;
      removableExtensionKeys.add(key);
      removableExtensions.push({ x: pos.x, y: pos.y });
      if (mainRampartKeys.has(key)) hasMainRampartRemovableExtension = true;
    }
    const sourceContainers = this.roomPlan.getPositions("container.source");
    const harvesterSpots = this.roomPlan.getPositions("harvester");
    const occupiedPlannedKeys = this.collectPlannedOccupiedTileKeys();
    const conflictingSourceLinks = [];
    let hasDisplacingLinkCandidate = false;
    for (const linkPos of this.roomPlan.getPositions("link.source")) {
      if (!mainRampartKeys.has(linkPos.y * 50 + linkPos.x)) continue;
      const harvestPos = sourceContainers.find((pos) => pos.getRangeTo(linkPos) <= 1) || harvesterSpots.find((pos) => pos.getRangeTo(linkPos) <= 1);
      if (!harvestPos) continue;
      const candidateSpots = this.collectSourceLinkCandidateSpots(harvestPos, removableExtensionKeys, mainRampartKeys, safetyMatrix, occupiedPlannedKeys);
      if (candidateSpots.some((spot) => spot.hasRemovableExtension)) {
        hasDisplacingLinkCandidate = true;
      }
      conflictingSourceLinks.push({
        currentPos: { x: linkPos.x, y: linkPos.y },
        candidateSpots
      });
    }
    if (!hasMainRampartRemovableExtension && conflictingSourceLinks.length === 0) return;
    const replacementExtensionCandidates = [];
    if (hasMainRampartRemovableExtension || hasDisplacingLinkCandidate) {
      const bayCenterKeys = /* @__PURE__ */ new Set();
      for (const pos of this.roomPlan.getPositions("bay_center")) {
        bayCenterKeys.add(pos.y * 50 + pos.x);
      }
      const roadKeys = /* @__PURE__ */ new Set();
      for (const pos of this.roomPlan.getPositions("road")) {
        roadKeys.add(pos.y * 50 + pos.x);
      }
      const scoredCandidates = [];
      for (let x = 1; x <= 48; x++) {
        for (let y = 1; y <= 48; y++) {
          if (safetyMatrix.get(x, y) !== TILE_IS_SAFE) continue;
          const tileKey = y * 50 + x;
          if (mainRampartKeys.has(tileKey) || occupiedPlannedKeys.has(tileKey)) continue;
          if (!this.placementManager.isBuildableTile(x, y, false, false)) continue;
          let adjacentToBayCenter = false;
          let adjacentToRoad = false;
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              if (dx === 0 && dy === 0) continue;
              const nx = x + dx;
              const ny = y + dy;
              if (nx < 0 || nx > 49 || ny < 0 || ny > 49) continue;
              const neighborKey = ny * 50 + nx;
              if (bayCenterKeys.has(neighborKey)) adjacentToBayCenter = true;
              if (roadKeys.has(neighborKey)) adjacentToRoad = true;
            }
          }
          if (!adjacentToBayCenter && !adjacentToRoad) continue;
          const distanceToCenter = this.roomCenter ? Math.max(Math.abs(x - this.roomCenter.x), Math.abs(y - this.roomCenter.y)) : 0;
          scoredCandidates.push({ x, y, adjacentToBayCenter, distanceToCenter });
        }
      }
      scoredCandidates.sort((a, b) => {
        if (a.adjacentToBayCenter !== b.adjacentToBayCenter) {
          return a.adjacentToBayCenter ? -1 : 1;
        }
        return a.distanceToCenter - b.distanceToCenter;
      });
      for (const candidate of scoredCandidates) {
        replacementExtensionCandidates.push({ x: candidate.x, y: candidate.y });
      }
    }
    const totalExtensionCount = allExtensions.length;
    const maxExtensionCount = totalExtensionCount + this.roomPlan.remainingStructureCount(STRUCTURE_EXTENSION);
    const plan = resolveRampartStructureConflicts({
      mainRampartTiles,
      removableExtensions,
      totalExtensionCount,
      maxExtensionCount,
      replacementExtensionCandidates,
      conflictingSourceLinks
    });
    const releaseBlockedTile = (pos) => {
      this.placementManager.unblockPosition(pos.x, pos.y);
      if (this.roomPlan.hasPosition("road", pos)) {
        this.placementManager.planLocation(pos, "road", this.placementManager.ROAD_POSITION);
      }
    };
    for (const ext of plan.removedExtensions) {
      const pos = new RoomPosition(ext.x, ext.y, this.roomName);
      this.roomPlan.removePosition("extension", pos);
      this.roomPlan.removePosition("extension.harvester", pos);
      this.roomPlan.removePosition("extension.bay", pos);
      for (let i = 0; i < 10; i++) {
        this.roomPlan.removePosition(`extension.bay.${i}`, pos);
      }
      releaseBlockedTile(pos);
    }
    for (const relocation of plan.relocatedSourceLinks) {
      const fromPos = new RoomPosition(relocation.from.x, relocation.from.y, this.roomName);
      const toPos = new RoomPosition(relocation.to.x, relocation.to.y, this.roomName);
      this.roomPlan.removePosition("link", fromPos);
      this.roomPlan.removePosition("link.source", fromPos);
      releaseBlockedTile(fromPos);
      this.placementManager.planLocation(toPos, "link");
      this.placementManager.planLocation(toPos, "link.source");
    }
    for (const ext of plan.addedExtensions) {
      const pos = new RoomPosition(ext.x, ext.y, this.roomName);
      this.placementManager.planLocation(pos, "extension");
      this.placementManager.planLocation(pos, "extension.bay");
    }
  }
  /**
   * 无副作用地评估一套城墙候选方案（薄墙隔山射击位分流 + minCut 切口 + 贴脸城墙去重合并 + pruneWalls 修剪）。
   */
  evaluateRampartCandidate(minCutBounds, protectedDistances, exitBounds, options = {}) {
    const thinWallDefense = this.resolveThinWallCrossfireDefense(minCutBounds, protectedDistances);
    const effectiveBounds = [...minCutBounds, ...thinWallDefense.minCutFallbackRects];
    const tunnelTileKeys = /* @__PURE__ */ new Set();
    for (const roadPos of this.roomPlan.getPositions("road")) {
      if (this.terrain.get(roadPos.x, roadPos.y) === TERRAIN_MASK_WALL) {
        tunnelTileKeys.add(roadPos.y * 50 + roadPos.x);
      }
    }
    const isTunnel = tunnelTileKeys.size > 0 ? (x, y) => tunnelTileKeys.has(y * 50 + x) : void 0;
    const removableExtensionKeys = /* @__PURE__ */ new Set();
    const fixedBlockingTileKeys = /* @__PURE__ */ new Set();
    const expendableBlockingTileKeys = /* @__PURE__ */ new Set();
    for (const pos of this.roomPlan.getPositions("extension")) {
      const key = pos.y * 50 + pos.x;
      if (this.roomPlan.hasPosition("extension.ff", pos)) {
        fixedBlockingTileKeys.add(key);
      } else {
        removableExtensionKeys.add(key);
        expendableBlockingTileKeys.add(key);
      }
    }
    const sourceContainers = this.roomPlan.getPositions("container.source");
    const harvesterSpots = this.roomPlan.getPositions("harvester");
    const occupiedPlannedKeys = this.collectPlannedOccupiedTileKeys();
    const relocatableSourceLinkKeys = /* @__PURE__ */ new Set();
    for (const linkPos of this.roomPlan.getPositions("link.source")) {
      const harvestPos = sourceContainers.find((pos) => pos.getRangeTo(linkPos) <= 1) || harvesterSpots.find((pos) => pos.getRangeTo(linkPos) <= 1);
      if (!harvestPos) continue;
      const candidates = this.collectSourceLinkCandidateSpots(harvestPos, removableExtensionKeys, void 0, void 0, occupiedPlannedKeys);
      if (isSourceLinkRelocatable({ x: linkPos.x, y: linkPos.y }, candidates)) {
        relocatableSourceLinkKeys.add(linkPos.y * 50 + linkPos.x);
      }
    }
    for (const structureType of RAMPART_BLOCKING_STRUCTURE_TYPES) {
      if (structureType === "extension") continue;
      for (const pos of this.roomPlan.getPositions(structureType)) {
        const key = pos.y * 50 + pos.x;
        if (structureType === "link" && relocatableSourceLinkKeys.has(key)) {
          expendableBlockingTileKeys.add(key);
          continue;
        }
        fixedBlockingTileKeys.add(key);
      }
    }
    const getTileCutCost = fixedBlockingTileKeys.size > 0 || expendableBlockingTileKeys.size > 0 ? (x, y) => {
      const tileKey = y * 50 + x;
      return getMinCutTileCost({
        hasFixedBlockingStructure: fixedBlockingTileKeys.has(tileKey),
        hasExpendableBlockingStructure: expendableBlockingTileKeys.has(tileKey)
      });
    } : void 0;
    const potentialWallPositions = [];
    const addedTileKeys = /* @__PURE__ */ new Set();
    const rampartCoords = mincut_default.getCutTiles(this.roomName, effectiveBounds, exitBounds, false, isTunnel, getTileCutCost);
    for (const coord of rampartCoords) {
      if (this.terrain.get(coord.x, coord.y) === TERRAIN_MASK_WALL) continue;
      const tileKey = coord.y * 50 + coord.x;
      if (addedTileKeys.has(tileKey)) continue;
      addedTileKeys.add(tileKey);
      potentialWallPositions.push(new RoomPosition(coord.x, coord.y, this.roomName));
    }
    const candidateGuardKeys = /* @__PURE__ */ new Set();
    if (options.controllerGuardTiles) {
      for (const tile of options.controllerGuardTiles) {
        if (this.terrain.get(tile.x, tile.y) === TERRAIN_MASK_WALL) continue;
        const tileKey = tile.y * 50 + tile.x;
        candidateGuardKeys.add(tileKey);
        if (addedTileKeys.has(tileKey)) continue;
        addedTileKeys.add(tileKey);
        potentialWallPositions.push(new RoomPosition(tile.x, tile.y, this.roomName));
      }
    }
    const { safetyMatrix, blockerWallsToPlace } = this.pruneWalls(potentialWallPositions, thinWallDefense.minCutFallbackTiles, thinWallDefense.blockerWalls, {
      centerOnlySafeFlood: options.centerOnlySafeFlood,
      forcedRelevantWallKeys: candidateGuardKeys.size > 0 ? candidateGuardKeys : void 0
    });
    const relevantWalls = [];
    const controllerGuardKeys = /* @__PURE__ */ new Set();
    for (const wallPosition of potentialWallPositions) {
      if (!wallPosition.isRelevant) continue;
      if (this.terrain.get(wallPosition.x, wallPosition.y) === TERRAIN_MASK_WALL) continue;
      relevantWalls.push(wallPosition);
      const tileKey = wallPosition.y * 50 + wallPosition.x;
      if (candidateGuardKeys.has(tileKey)) controllerGuardKeys.add(tileKey);
    }
    return {
      relevantWalls,
      safetyMatrix,
      blockerWallsToPlace,
      controllerGuardKeys
    };
  }
  /** 统计安全矩阵中真正被防线封闭的 `TILE_IS_SAFE` 格子数。 */
  countSafeTiles(safetyMatrix) {
    let count = 0;
    for (let x = 1; x < 49; x++) {
      for (let y = 1; y < 49; y++) {
        if (safetyMatrix.get(x, y) === TILE_IS_SAFE) count++;
      }
    }
    return count;
  }
  /**
   * 针对 1~2 格薄自然墙外侧的隔山射击位，分流零衰减 `wall.blocker` 占格与 `minCut` 城墙兜底。
   * 厚山体（厚度 >= 3）另一侧距核心均 >= 4，隔山射击位集合天然为空，不会产生任何多余墙/城墙。
   */
  resolveThinWallCrossfireDefense(minCutBounds = this.minCutBounds, protectedDistances = this.protectedDistances) {
    const isWall = (x, y) => this.terrain.get(x, y) === TERRAIN_MASK_WALL;
    const protectedTiles = collectTilesFromRects(minCutBounds);
    const crossfireTiles = findThinWallCrossfireTiles(this.getProtectedCenters(protectedDistances), isWall, protectedTiles);
    if (crossfireTiles.length === 0) {
      return { blockerWalls: [], minCutFallbackTiles: [], minCutFallbackRects: [] };
    }
    const connectivityInput = this.collectWallConnectivityInput();
    if (!connectivityInput) {
      return {
        blockerWalls: [],
        minCutFallbackTiles: crossfireTiles,
        minCutFallbackRects: mergeTilesToRects(crossfireTiles)
      };
    }
    const occupiedTiles = /* @__PURE__ */ new Set();
    for (const locationType of this.roomPlan.getPositionTypes()) {
      for (const pos of this.roomPlan.getPositions(locationType)) {
        occupiedTiles.add(pos.y * 50 + pos.x);
      }
    }
    const roomIntel = getRoomIntel(this.roomName);
    const controllerPosition = roomIntel.getControllerPosition();
    if (controllerPosition) occupiedTiles.add(controllerPosition.y * 50 + controllerPosition.x);
    for (const source of this.getSourcePositions()) {
      occupiedTiles.add(source.y * 50 + source.x);
    }
    for (const mineral of this.getMineralPositions()) {
      occupiedTiles.add(mineral.y * 50 + mineral.x);
    }
    return planThinWallCrossfireDefense({
      crossfireTiles,
      isOccupiedOrBlocked: (x, y) => occupiedTiles.has(y * 50 + x) || this.placementManager.isBlockedTile(x, y),
      connectivity: {
        blocked: connectivityInput.blocked,
        origin: connectivityInput.origin,
        exits: connectivityInput.exits,
        targets: connectivityInput.targets,
        existingWalls: connectivityInput.walls
      }
    });
  }
  /** 判断坐标是否位于房间边界或贴邻出口（与 minCut 的 TO_EXIT 判定一致）。 */
  isBorderOrAdjacentToExit(x, y) {
    if (x <= 0 || x >= 49 || y <= 0 || y >= 49) return true;
    if (x === 1 && (this.terrain.get(0, y - 1) !== TERRAIN_MASK_WALL || this.terrain.get(0, y) !== TERRAIN_MASK_WALL || this.terrain.get(0, y + 1) !== TERRAIN_MASK_WALL)) return true;
    if (x === 48 && (this.terrain.get(49, y - 1) !== TERRAIN_MASK_WALL || this.terrain.get(49, y) !== TERRAIN_MASK_WALL || this.terrain.get(49, y + 1) !== TERRAIN_MASK_WALL)) return true;
    if (y === 1 && (this.terrain.get(x - 1, 0) !== TERRAIN_MASK_WALL || this.terrain.get(x, 0) !== TERRAIN_MASK_WALL || this.terrain.get(x + 1, 0) !== TERRAIN_MASK_WALL)) return true;
    if (y === 48 && (this.terrain.get(x - 1, 49) !== TERRAIN_MASK_WALL || this.terrain.get(x, 49) !== TERRAIN_MASK_WALL || this.terrain.get(x + 1, 49) !== TERRAIN_MASK_WALL)) return true;
    return false;
  }
  /**
   * Marks all walls which are adjacent to the "inner area" of the room.
   *
   * @param {RoomPosition[]} walls
   *   Positions where walls are currently planned.
   * @param {ReadonlyArray<TileCoord>} extraProtectedTiles
   *   不可放 wall.blocker 而回退到 minCut 保护的薄墙外格，用于保留对应兜底城墙。
   * @param {ReadonlyArray<TileCoord>} candidateBlockerWalls
   *   通过占格与连通性校验的候选薄墙外 wall.blocker；仅对确处于非安全外区且未与城墙重合的格落地。
   */
  pruneWalls(walls, extraProtectedTiles = [], candidateBlockerWalls = [], options = {}) {
    const roomIntel = getRoomIntel(this.roomName);
    const safety = roomIntel.calculateAdjacentRoomSafety();
    const roomCenter = this.roomPlan.getPositions("center")[0];
    const safetyMatrix = new PathFinder.CostMatrix();
    const openList = [encodePosition(roomCenter)];
    if (!options.centerOnlySafeFlood) {
      openList.push(encodePosition(roomIntel.getControllerPosition()));
      for (const source of roomIntel.getSourcePositions()) {
        openList.push(encodePosition(new RoomPosition(source.x, source.y, this.roomName)));
      }
      for (const mineral of roomIntel.getMineralPositions()) {
        openList.push(encodePosition(new RoomPosition(mineral.x, mineral.y, this.roomName)));
      }
    }
    const wallByTile = /* @__PURE__ */ new Map();
    for (const wall of walls) {
      wallByTile.set(wall.y * 50 + wall.x, wall);
    }
    const directFallbackWalls = [];
    for (const tile of extraProtectedTiles) {
      const wallOnTile = wallByTile.get(tile.y * 50 + tile.x);
      if (wallOnTile) {
        directFallbackWalls.push(wallOnTile);
        continue;
      }
      if (!this.isBorderOrAdjacentToExit(tile.x, tile.y)) {
        openList.push(encodePosition(new RoomPosition(tile.x, tile.y, this.roomName)));
      }
    }
    this.pruneWallFromTiles(walls, openList, safetyMatrix);
    for (const wall of directFallbackWalls) {
      wall.isRelevant = true;
    }
    if (options.forcedRelevantWallKeys) {
      for (const tileKey of options.forcedRelevantWallKeys) {
        const wall = wallByTile.get(tileKey);
        if (wall) wall.isRelevant = true;
      }
    }
    const exits = [];
    for (let i = 0; i < 50; i++) {
      if (this.terrain.get(0, i) !== TERRAIN_MASK_WALL && !safety.directions.W) {
        exits.push(encodePosition(new RoomPosition(0, i, this.roomName)));
      }
      if (this.terrain.get(49, i) !== TERRAIN_MASK_WALL && !safety.directions.E) {
        exits.push(encodePosition(new RoomPosition(49, i, this.roomName)));
      }
      if (this.terrain.get(i, 0) !== TERRAIN_MASK_WALL && !safety.directions.N) {
        exits.push(encodePosition(new RoomPosition(i, 0, this.roomName)));
      }
      if (this.terrain.get(i, 49) !== TERRAIN_MASK_WALL && !safety.directions.S) {
        exits.push(encodePosition(new RoomPosition(i, 49, this.roomName)));
      }
    }
    this.pruneWallFromTiles(walls, exits, safetyMatrix, true);
    const blockerWallsToPlace = [];
    for (const tile of candidateBlockerWalls) {
      if (safetyMatrix.get(tile.x, tile.y) !== TILE_IS_UNSAFE) continue;
      blockerWallsToPlace.push(tile);
      safetyMatrix.set(tile.x, tile.y, TILE_IS_ENDANGERED);
    }
    for (let x = 0; x < 50; x++) {
      for (let y = 0; y < 50; y++) {
        if (safetyMatrix.get(x, y) !== TILE_IS_UNSAFE) continue;
        this.markTilesInRangeOfUnsafeTile(x, y, safetyMatrix);
      }
    }
    return { safetyMatrix, blockerWallsToPlace };
  }
  /**
   * Removes any walls that can not be reached from the given list of coordinates.
   *
   * @param {RoomPosition[]} walls
   *   Positions where walls are currently planned.
   * @param {string[]} startLocations
   *   Encoded positions from where to start flood filling.
   * @param {CostMatrix} safetyMatrix
   *   Target safety matrix to record flood-fill classification.
   * @param {boolean} onlyRelevant
   *   Only check walls that have been declared as relevant in a previous pass.
   */
  pruneWallFromTiles(walls, startLocations, safetyMatrix, onlyRelevant) {
    const openList = {};
    const closedList = {};
    let safetyValue = TILE_IS_SAFE;
    for (const location of startLocations) {
      openList[location] = true;
    }
    if (onlyRelevant) {
      safetyValue = TILE_IS_UNSAFE;
      for (const wall of walls) {
        wall.isIrrelevant = true;
        if (wall.isRelevant) {
          wall.isIrrelevant = false;
          wall.isRelevant = false;
        }
      }
    }
    let openKeys = Object.keys(openList);
    while (openKeys.length > 0) {
      const nextKey = openKeys[0];
      const nextPos = decodePosition(nextKey);
      safetyMatrix.set(nextPos.x, nextPos.y, safetyValue);
      delete openList[nextKey];
      closedList[nextKey] = true;
      this.checkForAdjacentWallsToPrune(nextPos, walls, openList, closedList);
      openKeys = Object.keys(openList);
    }
  }
  /**
   * Checks tiles adjacent to this one.
   * Marks ramparts as relevant and adds open positions to open list.
   *
   * @param {RoomPosition} targetPos
   *   The position to check around.
   * @param {RoomPosition[]} walls
   *   Positions where walls are currently planned.
   * @param {object} openList
   *   List of tiles to check, keyed by encoded tile position.
   * @param {object} closedList
   *   List of tiles that have been checked, keyed by encoded tile position.
   */
  checkForAdjacentWallsToPrune(targetPos, walls, openList, closedList) {
    handleMapArea(targetPos.x, targetPos.y, (x, y) => {
      if (x === targetPos.x && y === targetPos.y) return;
      if (x < 1 || x > 48 || y < 1 || y > 48) return;
      if (this.terrain.get(x, y) === TERRAIN_MASK_WALL && !this.roomPlan.hasPosition("road", new RoomPosition(x, y, this.roomName))) return;
      const posName = encodePosition(new RoomPosition(x, y, this.roomName));
      if (openList[posName] || closedList[posName]) return;
      let wallFound = false;
      for (const wall of walls) {
        if (wall.x !== x || wall.y !== y) continue;
        if (wall.isIrrelevant) continue;
        wall.isRelevant = true;
        wallFound = true;
        closedList[posName] = true;
        break;
      }
      if (!wallFound) {
        openList[posName] = true;
      }
    });
  }
  /**
   * Mark tiles that can be reached by ranged creeps outside our walls as unsafe.
   *
   * @param {number} x
   *   x position of the a tile that is unsafe.
   * @param {number} y
   *   y position of the a tile that is unsafe.
   */
  markTilesInRangeOfUnsafeTile(x, y, safetyMatrix = this.safetyMatrix) {
    handleMapArea(
      x,
      y,
      (ax, ay) => {
        if (safetyMatrix.get(ax, ay) === TILE_IS_SAFE) {
          safetyMatrix.set(ax, ay, TILE_IS_ENDANGERED);
        }
      },
      3
    );
  }
  /**
   * Mark all tiles outside safe area as unbuildable.
   */
  sealRoom() {
    for (let x = 1; x < 49; x++) {
      for (let y = 1; y < 49; y++) {
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) {
          this.placementManager.blockPosition(x, y);
          continue;
        }
        if (this.safetyMatrix.get(x, y) === TILE_IS_SAFE) {
          this.placementManager.planLocation(new RoomPosition(x, y, this.roomName), "safe", null);
          continue;
        }
        if (this.safetyMatrix.get(x, y) === TILE_IS_ENDANGERED) continue;
        this.placementManager.blockPosition(x, y);
      }
    }
    return "ok";
  }
  placeTowers() {
    const step = new placeTowersStep(this.roomPlan, this.placementManager, this.safetyMatrix);
    return step.run();
  }
  placeRoadsToRamps() {
    for (const rampartGroup of this.getRampartGroups()) {
      if (this.decoupledControllerGuardKeys.size > 0 && rampartGroup.every((pos) => this.decoupledControllerGuardKeys.has(pos.y * 50 + pos.x))) {
        continue;
      }
      const roads = this.placementManager.findAccessRoad(this.roomCenterEntrances[0], rampartGroup, true);
      for (const road of roads) {
        if (this.roomPlan.hasPosition("extension", road)) {
          this.roomPlan.removePosition("extension", road);
          this.roomPlan.removePosition("extension.harvester", road);
          this.roomPlan.removePosition("extension.bay", road);
          for (let i = 0; i < 10; i++) {
            this.roomPlan.removePosition(`extension.bay.${i}`, road);
          }
          this.placementManager.unblockPosition(road.x, road.y);
        }
        if (settings_manager_default.get("constructRoadsUnderRamparts")) {
          this.placementManager.planLocation(road, "road", 1);
        } else {
          this.placementManager.planLocation(road, "road.toRampart", 1);
        }
      }
    }
    return "ok";
  }
  getRampartGroups() {
    const allRamparts = _.map(this.roomPlan.getPositions("rampart"), (pos) => ({
      pos,
      isUsed: false
    }));
    const rampartGroups = [];
    for (const rampart of allRamparts) {
      if (rampart.isUsed) continue;
      rampart.isUsed = true;
      const currentGroup = [rampart.pos];
      let rampartAdded = false;
      do {
        rampartAdded = false;
        for (const otherRampart of allRamparts) {
          if (otherRampart.isUsed) continue;
          for (const currentRampart of currentGroup) {
            if (currentRampart.getRangeTo(otherRampart) !== 1) continue;
            otherRampart.isUsed = true;
            currentGroup.push(otherRampart.pos);
            rampartAdded = true;
            break;
          }
        }
      } while (rampartAdded);
      rampartGroups.push(currentGroup);
    }
    return rampartGroups;
  }
  placeOnRamps() {
    for (const rampart of this.roomPlan.getPositions("rampart")) {
      this.placeOnRampsAround(rampart);
    }
    return "ok";
  }
  placeOnRampsAround(rampart) {
    handleMapArea(
      rampart.x,
      rampart.y,
      (x, y) => {
        if (this.safetyMatrix.get(x, y) !== TILE_IS_ENDANGERED) return;
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return;
        const pos = new RoomPosition(x, y, this.roomName);
        if (!this.roomPlan.hasPosition("road", pos) && !this.roomPlan.hasPosition("road.toRampart", pos)) return;
        if (this.roomPlan.hasPosition("rampart", pos)) return;
        this.placementManager.planLocation(pos, "rampart", null);
        this.placementManager.planLocation(pos, "rampart.ramp", null);
      },
      3
    );
  }
  placeQuadBreaker() {
    for (const rampart of this.roomPlan.getPositions("rampart")) {
      this.placeQuadBreakerAround(rampart);
    }
    return "ok";
  }
  placeQuadBreakerAround(rampart) {
    handleMapArea(
      rampart.x,
      rampart.y,
      (x, y) => {
        if (this.safetyMatrix.get(x, y) !== TILE_IS_UNSAFE) return;
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) return;
        this.safetyMatrix.set(x, y, TILE_IS_UNSAFE_NEAR_WALL);
        if (this.placementManager.getExitDistance(x, y) < 3) return;
        if (this.placementManager.isBlockedTile(x, y)) return;
        const pos = new RoomPosition(x, y, this.roomName);
        if (this.roomPlan.hasPosition("road", pos)) return;
        let nearRoad = false;
        if (this.roomPlan.hasPosition("road", new RoomPosition(x - 1, y, this.roomName)) && !this.roomPlan.hasPosition("road.rampart", new RoomPosition(x - 1, y, this.roomName))) nearRoad = true;
        if (this.roomPlan.hasPosition("road", new RoomPosition(x + 1, y, this.roomName)) && !this.roomPlan.hasPosition("road.rampart", new RoomPosition(x + 1, y, this.roomName))) nearRoad = true;
        if (this.roomPlan.hasPosition("road", new RoomPosition(x, y - 1, this.roomName)) && !this.roomPlan.hasPosition("road.rampart", new RoomPosition(x, y - 1, this.roomName))) nearRoad = true;
        if (this.roomPlan.hasPosition("road", new RoomPosition(x, y + 1, this.roomName)) && !this.roomPlan.hasPosition("road.rampart", new RoomPosition(x, y + 1, this.roomName))) nearRoad = true;
        if (!nearRoad && (x + y) % 2 === 0) return;
        this.placementManager.planLocation(pos, "wall", null);
        this.placementManager.planLocation(pos, "wall.quad", null);
      },
      3
    );
  }
  placeDecorativeWalls() {
    if (!settings_manager_default.get("constructDecorativeWalls")) return "ok";
    const patternHeight = decorativeWallPattern.length;
    const patternWidth = decorativeWallPattern[0].length;
    for (let x = 1; x < 49; x++) {
      for (let y = 1; y < 49; y++) {
        if (!decorativeWallPattern[y % patternHeight][x % patternWidth]) continue;
        if (this.safetyMatrix.get(x, y) !== TILE_IS_UNSAFE) continue;
        if (this.placementManager.getExitDistance(x, y) < 3) continue;
        if (this.placementManager.isBlockedTile(x, y)) continue;
        const position = new RoomPosition(x, y, this.roomName);
        if (this.roomPlan.hasPosition("road", position)) continue;
        this.placementManager.planLocation(position, "wall", null);
        this.placementManager.planLocation(position, "wall.deco", null);
      }
    }
    return "ok";
  }
  /**
   * 墙连通性收口（最终步骤）：装饰墙 / 四墙破击墙只避让道路、占位与出口
   * 3 格内的格子，迷宫式窄自然墙走廊里最后合拢的一面墙会把更深的工地封进
   * 封闭口袋。本步骤把全部建筑墙壁位视为已建成阻挡做整体校验（不变量见
   * `wall-connectivity-policy`），删除真正隔断的可删墙；判定是纯函数，
   * 这里只做输入组装与删除落地。已建成的隔断墙由 room-manager 的
   * `dismantleUnwantedDefenses` 在新规划落地后拆除，存量房间自愈。
   */
  enforceWallConnectivity() {
    const input = this.collectWallConnectivityInput();
    if (!input) return "ok";
    const result = resolveWallConnectivity(input);
    if (result.unresolvedTargets.length > 0) {
      hivemind_default.log("rooms", this.roomName).info("\u5899\u8FDE\u901A\u6027\u6536\u53E3\uFF1A" + result.unresolvedTargets.length + " \u4E2A\u76EE\u6807\u88AB\u4E0D\u53EF\u5220\u963B\u6321\u5C01\u6B7B\uFF0C\u4FDD\u6301\u539F\u6837");
    }
    if (result.removedWalls.length === 0) return "ok";
    hivemind_default.log("rooms", this.roomName).info("\u5899\u8FDE\u901A\u6027\u6536\u53E3\uFF1A\u5220\u9664 " + result.removedWalls.length + " \u9762\u9694\u65AD\u5899");
    for (const wall of result.removedWalls) {
      const pos = new RoomPosition(wall.x, wall.y, this.roomName);
      for (const locationType of this.roomPlan.getPositionTypes()) {
        if (locationType !== "wall" && !locationType.startsWith("wall.")) continue;
        this.roomPlan.removePosition(locationType, pos);
      }
      this.placementManager.unblockPosition(wall.x, wall.y);
    }
    return "ok";
  }
  /**
   * 组装墙连通性校验输入：基础阻挡 = 自然墙壁（隧道道路除外）+ 阻挡建筑；
   * 可走结构（道路、城墙、容器）与出口是必须保持可达的目标；核心起点取
   * 房间中心标记格。返回 null 表示无法定位核心起点，跳过校验。
   */
  collectWallConnectivityInput() {
    const width = 50;
    const height = 50;
    const blocked = new Uint8Array(width * height);
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        if (this.terrain.get(x, y) === TERRAIN_MASK_WALL) blocked[y * width + x] = 1;
      }
    }
    for (const roadType of ["road", "road.toRampart"]) {
      for (const pos of this.roomPlan.getPositions(roadType)) {
        if (this.terrain.get(pos.x, pos.y) === TERRAIN_MASK_WALL) blocked[pos.y * width + pos.x] = 0;
      }
    }
    const controllerPosition = getRoomIntel(this.roomName)?.getControllerPosition();
    if (controllerPosition) blocked[controllerPosition.y * width + controllerPosition.x] = 1;
    for (const source of this.getSourcePositions()) {
      blocked[source.y * width + source.x] = 1;
    }
    for (const mineral of this.getMineralPositions()) {
      blocked[mineral.y * width + mineral.x] = 1;
    }
    const obstacleTypes = OBSTACLE_OBJECT_TYPES;
    const walkableTypes = ["road", "road.toRampart", "rampart", "container"];
    const walkableByTile = /* @__PURE__ */ new Map();
    const markTarget = (pos, walkable) => {
      const index = pos.y * width + pos.x;
      walkableByTile.set(index, walkable && walkableByTile.get(index) !== false);
    };
    for (const locationType of this.roomPlan.getPositionTypes()) {
      const baseType = locationType.split(".")[0];
      if (baseType === "wall") continue;
      const isWalkable = walkableTypes.includes(locationType);
      const isBlocking = obstacleTypes.includes(baseType);
      if (!isWalkable && !isBlocking) continue;
      for (const pos of this.roomPlan.getPositions(locationType)) {
        markTarget(pos, isWalkable);
        if (isBlocking) blocked[pos.y * width + pos.x] = 1;
      }
    }
    for (const pos of this.roomPlan.getPositions(BACKLINE_RAMPART_LOCATION)) {
      markTarget(pos, true);
    }
    for (const pos of this.roomPlan.getPositions(BACKLINE_ROAD_LOCATION)) {
      markTarget(pos, true);
    }
    const targets = [];
    for (const [index, walkable] of walkableByTile) {
      targets.push({ x: index % width, y: Math.floor(index / width), walkable });
    }
    const walls = this.roomPlan.getPositions("wall").map((pos) => ({
      x: pos.x,
      y: pos.y,
      deletable: this.roomPlan.hasPosition("wall.deco", pos) || this.roomPlan.hasPosition("wall.quad", pos)
    }));
    const exits = [];
    for (let i = 0; i < 50; i++) {
      if (this.terrain.get(i, 0) !== TERRAIN_MASK_WALL) exits.push({ x: i, y: 0 });
      if (this.terrain.get(i, 49) !== TERRAIN_MASK_WALL) exits.push({ x: i, y: 49 });
      if (this.terrain.get(0, i) !== TERRAIN_MASK_WALL) exits.push({ x: 0, y: i });
      if (this.terrain.get(49, i) !== TERRAIN_MASK_WALL) exits.push({ x: 49, y: i });
    }
    const origin = this.findConnectivityOrigin(width, height, blocked, walls);
    if (!origin) return null;
    return { width, height, blocked, origin, exits, targets, walls };
  }
  /** 连通性核心起点：房间中心标记格，被占时向外螺旋找最近可站格。 */
  findConnectivityOrigin(width, height, blocked, walls) {
    const start = this.roomPlan.getPositions("center")[0] || this.roomCenter;
    if (!start) return null;
    const wallTiles = new Set(walls.map((wall) => wall.y * width + wall.x));
    for (let radius = 0; radius < 10; radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          const x = start.x + dx;
          const y = start.y + dy;
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const index = y * width + x;
          if (!blocked[index] && !wallTiles.has(index)) return { x, y };
        }
      }
    }
    return null;
  }
  isFinished() {
    return this.finished;
  }
};

// ../../screeps-bot/src/room/planner/stripmine-variation-builder.ts
var StripmineRoomVariationBuilder = class extends RoomVariationBuilder {
  constructor(roomName, variation, variationInfo, wallMatrix, exitMatrix) {
    super(roomName, variation, variationInfo, wallMatrix, exitMatrix);
    this.variationInfo = variationInfo;
    this.roomPlan = new RoomPlan(this.roomName, null, 6);
    this.placementManager = new PlacementManager(this.roomPlan, new PathFinder.CostMatrix(), wallMatrix, exitMatrix);
    hivemind_default.log("rooms", this.roomName).info("Started generating stripmine room plan for variation", variation);
    this.steps = [
      this.gatherExitCoords,
      this.determineCorePosition,
      this.determineHarvesterPositions,
      this.determineUpgraderPosition,
      this.placeRoadNetwork,
      this.placeRoomCore,
      this.placeHarvestBayStructures,
      this.placeBays,
      this.placeRamparts,
      this.sealRoom,
      this.placeTowers,
      this.placeRoadsToRamps,
      this.placeOnRamps
    ];
  }
};

// ../../screeps-bot/src/room/planner/variation-generator.ts
var VariationGenerator = class {
  constructor(roomName, wallDistanceMatrix, exitDistanceMatrix) {
    this.roomName = roomName;
    this.wallDistanceMatrix = wallDistanceMatrix;
    this.exitDistanceMatrix = exitDistanceMatrix;
  }
  generateVariations() {
    if (this.variations) return;
    this.variations = this.varyBy(null, (variation) => this.varyRoomCenter(variation));
    this.variations = this.varyBy(this.variations, (variation) => this.varyFastFiller(variation));
    this.variations = this.varyBy(this.variations, (variation) => this.varySourceSpawns(variation));
    this.variationKeys = _.keys(this.variations);
  }
  varyBy(originalVariations, callback) {
    if (!originalVariations) return callback({});
    const variations = {};
    for (const key in originalVariations) {
      const modifiedVariations = callback(originalVariations[key]);
      for (const newSuffix in modifiedVariations) {
        variations[key + ":" + newSuffix] = modifiedVariations[newSuffix];
      }
    }
    return variations;
  }
  varyRoomCenter(baseVariation) {
    const potentialCorePositions = this.collectPotentialCorePositions();
    const weightedCenterVariation = {
      ...baseVariation,
      roomCenter: this.chooseCorePosition(potentialCorePositions)
    };
    if (!weightedCenterVariation.roomCenter) return {};
    const variations = { weighted: weightedCenterVariation };
    this.addGridCorePositions(variations, baseVariation, potentialCorePositions);
    return variations;
  }
  collectPotentialCorePositions() {
    const terrain = new Room.Terrain(this.roomName);
    const potentialCorePositions = [];
    for (let x = 0; x < 50; x++) {
      for (let y = 0; y < 50; y++) {
        if (terrain.get(x, y) === TERRAIN_MASK_WALL) continue;
        const wallDistance = this.wallDistanceMatrix.get(x, y);
        const exitDistance = this.exitDistanceMatrix.get(x, y);
        if (wallDistance >= 3 && wallDistance < 255 && exitDistance > 8) {
          potentialCorePositions.push(new RoomPosition(x, y, this.roomName));
        }
      }
    }
    return potentialCorePositions;
  }
  chooseCorePosition(potentialCorePositions) {
    const roomIntel = getRoomIntel(this.roomName);
    const controllerPosition = roomIntel.getControllerPosition();
    if (!controllerPosition) return null;
    const exitCenters = getExitCenters(this.roomName);
    let cx = controllerPosition.x;
    let cy = controllerPosition.y;
    let count = 1;
    for (const dir of _.keys(exitCenters)) {
      for (const pos of exitCenters[dir]) {
        count++;
        cx += pos.x;
        cy += pos.y;
      }
    }
    for (const mineral of roomIntel.getMineralPositions()) {
      count++;
      cx += mineral.x;
      cy += mineral.y;
    }
    for (const source of roomIntel.getSourcePositions()) {
      count++;
      cx += source.x;
      cy += source.y;
    }
    cx = Math.floor(cx / count);
    cy = Math.floor(cy / count);
    const roomCenter = _.min(potentialCorePositions, (p) => p.getRangeTo(cx, cy));
    if (!roomCenter || typeof roomCenter === "number") {
      hivemind_default.log("rooms", this.roomName).error("\u672A\u627E\u5230\u5408\u9002\u7684\u57FA\u5730\u4E2D\u5FC3\u4F4D\u7F6E\uFF01");
      return null;
    }
    return roomCenter;
  }
  addGridCorePositions(variations, baseVariation, potentialCorePositions) {
    const subdivisionCount = 3;
    const bestOptions = {};
    for (const position of potentialCorePositions) {
      const subDivision = Math.floor(position.x * subdivisionCount / 50) + "x" + Math.floor(position.y * subdivisionCount / 50);
      if (!bestOptions[subDivision] || bestOptions[subDivision].distance < this.wallDistanceMatrix.get(position.x, position.y)) {
        bestOptions[subDivision] = {
          distance: this.wallDistanceMatrix.get(position.x, position.y),
          position
        };
      }
    }
    for (const subDivision in bestOptions) {
      variations[subDivision] = {
        ...baseVariation,
        roomCenter: bestOptions[subDivision].position
      };
    }
  }
  varyFastFiller(baseVariation) {
    return {
      "": { ...baseVariation },
      ff: {
        ...baseVariation,
        fastFiller: true
      }
    };
  }
  varySourceSpawns(baseVariation) {
    if (baseVariation.fastFiller) {
      return { "": { ...baseVariation, sourcesWithSpawn: [] } };
    }
    const roomIntel = getRoomIntel(this.roomName);
    const sources = roomIntel.getSourcePositions();
    let currentVariations = {
      "": { ...baseVariation, sourcesWithSpawn: [] }
    };
    for (const source of sources) {
      const modifiedVariations = {};
      for (const key in currentVariations) {
        const withNewSource = [...currentVariations[key].sourcesWithSpawn];
        withNewSource.push(source.id);
        modifiedVariations[key + "-"] = {
          ...currentVariations[key]
        };
        modifiedVariations[key + "+"] = {
          ...currentVariations[key],
          sourcesWithSpawn: withNewSource
        };
      }
      currentVariations = modifiedVariations;
    }
    return currentVariations;
  }
  getVariationList() {
    this.generateVariations();
    return this.variationKeys;
  }
  getVariationAmount() {
    this.generateVariations();
    return this.variationKeys.length;
  }
  getVariationInfo(key) {
    return this.variations[key];
  }
};

// ../../screeps-bot/src/room/planner/room-plan-generator.ts
var RoomPlanGenerator = class {
  constructor(roomName, version) {
    this.roomName = roomName;
    this.variationIndex = 0;
    this.results = {};
    this.provideDistanceMatrixes();
    this.variationGenerator = new VariationGenerator(this.roomName, this.wallMatrix, this.exitMatrix);
    this.scorer = new RoomPlanScorer(this.roomName);
  }
  generate() {
    if (this.isFinished()) return;
    if (!this.currentVariation) {
      this.initVariation();
      return;
    }
    this.generateVariation();
  }
  isFinished() {
    return !this.currentVariation && this.variationIndex >= this.variationGenerator.getVariationAmount();
  }
  initVariation() {
    this.currentVariation = this.variationGenerator.getVariationList()[this.variationIndex++];
    const variationInfo = this.variationGenerator.getVariationInfo(this.currentVariation);
    this.variationBuilder = Memory.rooms[this.roomName]?.isStripmine ? new StripmineRoomVariationBuilder(this.roomName, this.currentVariation, variationInfo, this.wallMatrix, this.exitMatrix) : new RoomVariationBuilder(this.roomName, this.currentVariation, variationInfo, this.wallMatrix, this.exitMatrix);
  }
  generateVariation() {
    if (!this.variationBuilder.isFinished()) {
      this.variationBuilder.buildNextStep();
      return;
    }
    if (this.variationBuilder.isFailed()) {
      delete this.variationBuilder;
      delete this.currentVariation;
      return;
    }
    this.finalizeVariation();
  }
  /**
   * Generates CostMatrixes needed for structure placement.
   */
  provideDistanceMatrixes() {
    if (this.wallMatrix) return;
    [this.wallMatrix, this.exitMatrix] = new RoomPlanMatrixGenerator().generate(this.roomName);
  }
  finalizeVariation() {
    const plan = this.variationBuilder.getRoomPlan();
    if (!hasRequiredSpawn(plan.getPositions("spawn").length)) {
      hivemind_default.log("rooms", this.roomName).info("\u4E22\u5F03\u6CA1\u6709 Spawn \u7684\u623F\u95F4\u89C4\u5212\u65B9\u6848 " + this.currentVariation);
      delete this.variationBuilder;
      delete this.currentVariation;
      return;
    }
    this.results[this.currentVariation] = {
      plan,
      score: this.scorer.getScore(plan, this.exitMatrix, this.wallMatrix),
      fastFiller: Boolean(this.variationGenerator.getVariationInfo(this.currentVariation).fastFiller)
    };
    delete this.variationBuilder;
    delete this.currentVariation;
  }
  getRoomPlan() {
    const winner = pickPreferredVariation(this.results);
    if (winner) return this.results[winner].plan;
    return null;
  }
  /**
   * 各变体评分摘要 + 胜者名，供规划落地后沉淀到 Memory 排查用。
   */
  getScoreSummary() {
    const winner = pickPreferredVariation(this.results);
    const scores = {};
    for (const variation in this.results) {
      scores[variation] = this.results[variation].score;
    }
    return { winner, scores };
  }
  outputScores() {
    let output = '<table border="1"><tr><th>Variation</th><th>Total Score</th>';
    let finishedHeader = false;
    const keys = ["total"];
    for (const variation in this.results) {
      const score = this.results[variation].score;
      if (!finishedHeader) {
        for (const key in score) {
          if (!keys.includes(key)) {
            keys.push(key);
            output += "<th>" + key + "</th>";
          }
        }
        finishedHeader = true;
        output += "</tr>";
      }
      output += "<tr><td>" + variation + "</td>";
      for (const key of keys) {
        output += "<td>" + score[key].toPrecision(3) + "</td>";
      }
      output += "</tr>";
    }
    output += "</table>";
    console.logUnsafe(output);
  }
  visualize() {
    if (this.variationBuilder) {
      const plan2 = this.variationBuilder.getRoomPlan();
      plan2.visualize();
      return;
    }
    const plan = this.getRoomPlan();
    if (!plan) return;
    plan.visualize();
  }
};

// ../../screeps-bot/src/room/room-status.ts
var preserveExpansionReasons = false;
var RoomStatus = class {
  constructor() {
    if (!Memory.strategy) {
      Memory.strategy = {};
    }
    if (!Memory.strategy.roomList) {
      Memory.strategy.roomList = {};
    }
    this.memory = Memory.strategy.roomList;
  }
  addRoom(roomName, origin, range) {
    this.memory[roomName] = {
      origin,
      range
    };
  }
  deleteRoom(roomName) {
    delete this.memory[roomName];
  }
  resetScores(roomName) {
    delete this.memory[roomName].scoutPriority;
    delete this.memory[roomName].expansionScore;
    delete this.memory[roomName].expansionReasons;
    delete this.memory[roomName].harvestPriority;
  }
  setExpansionScore(roomName, score, reasons) {
    this.memory[roomName].expansionScore = score;
    if (preserveExpansionReasons) {
      this.memory[roomName].expansionReasons = reasons;
    }
  }
  setHarvestPriority(roomName, priority) {
    this.memory[roomName].harvestPriority = priority;
  }
  setScoutPriority(roomName, priority) {
    this.memory[roomName].scoutPriority = priority;
  }
  getAllKnownRooms() {
    return Object.keys(this.memory);
  }
  getPotentialExpansionTargets() {
    return cache_default.inHeap("RoomStatus.expansionTargets", 1e3, () => this.getAllKnownRooms().filter((roomName) => this.getExpansionScore(roomName) !== null && !Game.rooms[roomName]?.isMine()));
  }
  getPotentialScoutTargets() {
    return cache_default.inHeap("RoomStatus.scoutTargets", 1e3, () => this.getAllKnownRooms().filter((roomName) => this.getScoutPriority(roomName) > 0));
  }
  hasRoom(roomName) {
    return this.memory[roomName] !== void 0;
  }
  getOrigin(roomName) {
    return this.memory[roomName]?.origin ?? null;
  }
  setOrigin(roomName, origin) {
    this.memory[roomName].origin = origin;
  }
  getDistanceToOrigin(roomName) {
    return this.memory[roomName]?.range ?? 100;
  }
  setDistanceToOrigin(roomName, range) {
    this.memory[roomName].range = range;
  }
  getExpansionScore(roomName) {
    return this.memory[roomName]?.expansionScore ?? null;
  }
  getHarvestPriority(roomName) {
    return this.memory[roomName]?.harvestPriority ?? 0;
  }
  getScoutPriority(roomName) {
    return this.memory[roomName]?.scoutPriority ?? 0;
  }
};

// ../../screeps-bot/src/utils/persistence/segmented-memory.ts
var maxActiveSegments = 10;
var maxSegmentLength = 100 * 1024;
var SegmentedMemory = class {
  constructor() {
    this._isReady = false;
    this.data = {};
  }
  manage() {
    if (!Memory.segmented) {
      Memory.segmented = {
        // 立即强制保存，避免 segment 0 中残留格式错误的旧数据。
        lastFullSave: Game.time - 100,
        startSegment: 0,
        endSegment: 0
      };
      this._isReady = true;
    }
    this.memory = Memory.segmented;
    this.savedSegments = [];
    for (let i = 0; i < 100; i++) {
      if (typeof RawMemory.segments[i] === "string") this.savedSegments.push(i);
    }
    if (!this.isReady()) {
      this.reloadData();
      return;
    }
    if (Game.time - this.memory.lastFullSave > 100) {
      this.saveData();
    }
  }
  reloadData() {
    if (!this.loadedSegments) {
      this.loadedSegments = {};
      this.totalLength = 0;
    }
    let allLoaded = true;
    let parsedThisTick = 0;
    let pausedForTick = false;
    const nextActiveSegments = [];
    const cpuSpendCeiling = hivemind_default.getCpuSpendCeiling();
    for (let i = this.memory.startSegment; i <= this.memory.endSegment; i++) {
      if (this.loadedSegments[i]) continue;
      if (typeof RawMemory.segments[i] === "undefined" || pausedForTick) {
        allLoaded = false;
        if (nextActiveSegments.length < maxActiveSegments) nextActiveSegments.push(i);
        continue;
      }
      try {
        this.totalLength += RawMemory.segments[i].length;
        const parsed = JSON.parse("{" + RawMemory.segments[i] + "}");
        for (const [key, value] of Object.entries(parsed)) {
          this.data[key] = value;
        }
      } catch {
        hivemind_default.log("memory").error("Failed to load segmented memory from segment " + i);
      }
      this.loadedSegments[i] = true;
      parsedThisTick++;
      if (shouldStopSegmentReloadForTick(parsedThisTick, Game.cpu.getUsed(), cpuSpendCeiling)) {
        pausedForTick = true;
      }
    }
    RawMemory.setActiveSegments(nextActiveSegments);
    if (allLoaded) {
      this._isReady = true;
      delete this.loadedSegments;
      hivemind_default.log("memory").debug("\u5DF2\u4ECE " + (this.memory.endSegment - this.memory.startSegment + 1) + " \u4E2A Segment \u52A0\u8F7D " + (this.totalLength / 1e3).toPrecision(3) + "kB \u6570\u636E\u3002");
    }
  }
  saveData() {
    if (!this.savedKeys) {
      this.savedKeys = {};
      this.currentSegment = this.memory.startSegment === 0 ? 45 : 0;
      this.startSegment = this.currentSegment;
      this.totalLength = 0;
    }
    let stringified = "";
    let currentLength = 0;
    let allSaved = true;
    _.each(this.data, (value, key) => {
      if (typeof RawMemory.segments[this.currentSegment] === "undefined") {
        RawMemory.setActiveSegments(_.range(this.currentSegment, this.currentSegment + maxActiveSegments - 1));
        allSaved = false;
        return false;
      }
      if (this.savedKeys[key]) return null;
      const part = JSON.stringify(value);
      const partLength = this.getStringMemoryUsage(',"' + key + '":' + part);
      if (currentLength + partLength > maxSegmentLength) {
        this.saveToCurrentSegment(stringified);
        stringified = "";
        currentLength = 0;
        if (typeof RawMemory.segments[this.currentSegment] === "undefined" && this.savedSegments.length >= maxActiveSegments) {
          RawMemory.setActiveSegments(_.range(this.currentSegment, this.currentSegment + maxActiveSegments - 1));
          allSaved = false;
          return false;
        }
      }
      if (partLength > maxSegmentLength) {
        notifyAtLevel(
          hivemind_default.log("memory"),
          "warning",
          `Data for key "${key}" exceeds the maximum segment length (${(partLength / 1024).toPrecision(3)} kb).`,
          { key: `segment-oversize:${key}` }
        );
        return null;
      }
      stringified += (stringified.length > 0 ? "," : "") + '"' + key + '":' + part;
      currentLength += partLength;
      this.savedKeys[key] = true;
      return null;
    });
    if (allSaved) {
      this.saveToCurrentSegment(stringified);
      this.registerSaveCompletion();
    }
  }
  getStringMemoryUsage(str) {
    return str.length;
  }
  saveToCurrentSegment(data) {
    RawMemory.segments[this.currentSegment] = data;
    if (!this.savedSegments.includes(this.currentSegment)) this.savedSegments.push(this.currentSegment);
    this.totalLength += data.length;
    this.currentSegment++;
  }
  registerSaveCompletion() {
    this.memory.startSegment = this.startSegment;
    this.memory.endSegment = this.currentSegment - 1;
    this.memory.lastFullSave = Game.time;
    RawMemory.setActiveSegments([]);
    hivemind_default.log("memory").debug("\u5DF2\u5C06 " + (this.totalLength / 1024).toPrecision(3) + "kB \u6570\u636E\u4FDD\u5B58\u5230 " + (this.currentSegment - this.startSegment) + " \u4E2A Segment\u3002");
    delete this.savedKeys;
    delete this.currentSegment;
    delete this.startSegment;
    delete this.totalLength;
  }
  isReady() {
    return this._isReady;
  }
  /** True while a full segmented-memory save is being continued across ticks. */
  isSaving() {
    return Boolean(this.savedKeys);
  }
  set(key, value) {
    if (!this.isReady()) throw new Error("Segmented Memory is not ready yet.");
    this.data[key] = value;
  }
  get(key) {
    if (!this.isReady()) throw new Error("Segmented Memory is not ready yet.");
    return this.data[key];
  }
  delete(key) {
    if (!this.isReady()) throw new Error("Segmented Memory is not ready yet.");
    delete this.data[key];
  }
  has(key) {
    if (!this.isReady()) throw new Error("Segmented Memory is not ready yet.");
    return typeof this.data[key] !== "undefined";
  }
  each(prefix, callback) {
    for (const key in this.data) {
      if (key.startsWith(prefix)) callback(key, this.data[key]);
    }
  }
  forceSave() {
    if (!this.isReady()) throw new Error("Segmented Memory is not ready yet.");
    this.memory.lastFullSave = Game.time - 100;
  }
  getSavedSegmentsThisTick() {
    return this.savedSegments?.length || 0;
  }
};

// ../../screeps-bot/src/room/planner/external-room-plan-policy.ts
var ROOM_NAME_PATTERN = /^[EW]\d+[NS]\d+$/;
function isValidCoord(coord) {
  return Number.isInteger(coord.x) && Number.isInteger(coord.y) && coord.x >= 0 && coord.x < 50 && coord.y >= 0 && coord.y < 50;
}
function isAllowedOnTerrainWall(locationType) {
  return locationType === "road" || locationType.startsWith("road.") || locationType === "exit" || locationType === "extractor";
}
function normalizeExternalRoomName(rawRoomName) {
  if (typeof rawRoomName !== "string") return null;
  const trimmed = rawRoomName.trim().toUpperCase();
  if (!ROOM_NAME_PATTERN.test(trimmed)) return null;
  return trimmed;
}
function validateExternalRoomPlan(input) {
  const roomName = normalizeExternalRoomName(input.roomName);
  if (!roomName) {
    return { ok: false, error: `\u975E\u6CD5\u623F\u95F4\u540D\uFF1A${String(input.roomName)}` };
  }
  if (!Number.isInteger(input.version) || input.version !== input.expectedVersion) {
    return {
      ok: false,
      error: `\u89C4\u5212\u7248\u672C\u4E0D\u5339\u914D\uFF1A\u6536\u5230 v${String(input.version)}\uFF0C\u5F53\u524D bot \u8981\u6C42 v${input.expectedVersion}`
    };
  }
  if (!input.serializedPlan || typeof input.serializedPlan !== "object" || Array.isArray(input.serializedPlan)) {
    return { ok: false, error: "serializedPlan \u5FC5\u987B\u662F\u975E\u7A7A\u5BF9\u8C61" };
  }
  const entries = Object.entries(input.serializedPlan);
  if (entries.length === 0) {
    return { ok: false, error: "serializedPlan \u4E0D\u80FD\u4E3A\u7A7A\u5BF9\u8C61" };
  }
  for (const [key, value] of entries) {
    if (!key || typeof value !== "string") {
      return { ok: false, error: `serializedPlan \u5B57\u6BB5 ${key || "(\u7A7A)"} \u5FC5\u987B\u4E3A\u5B57\u7B26\u4E32` };
    }
  }
  const typeNames = Object.keys(input.positionsByType);
  for (const locationType of typeNames) {
    const coords = input.positionsByType[locationType] ?? [];
    const allowWall = isAllowedOnTerrainWall(locationType);
    for (const coord of coords) {
      if (!isValidCoord(coord)) {
        return { ok: false, error: `\u89C4\u5212\u6807\u7B7E ${locationType} \u542B\u975E\u6CD5\u5750\u6807 (${coord.x}, ${coord.y})` };
      }
      if (!allowWall && input.isTerrainWall?.(coord.x, coord.y)) {
        return { ok: false, error: `\u89C4\u5212\u6807\u7B7E ${locationType} \u843D\u5728\u81EA\u7136\u5899\u4E0A (${coord.x}, ${coord.y})` };
      }
    }
  }
  const centerCount = input.positionsByType.center?.length ?? 0;
  if (centerCount === 0) {
    return { ok: false, error: "\u5916\u90E8\u65B9\u6848\u7F3A\u5C11 center \u4F4D\u7F6E" };
  }
  const spawnCount = input.positionsByType.spawn?.length ?? 0;
  if (spawnCount === 0) {
    return { ok: false, error: "\u5916\u90E8\u65B9\u6848\u7F3A\u5C11 spawn \u4F4D\u7F6E" };
  }
  const rampKeys = /* @__PURE__ */ new Set();
  for (const coord of input.positionsByType["rampart.ramp"] ?? []) {
    rampKeys.add(coord.y * 50 + coord.x);
  }
  const mainRampartTiles = (input.positionsByType.rampart ?? []).filter((coord) => !rampKeys.has(coord.y * 50 + coord.x));
  const blockingStructureTiles = [];
  for (const blockingType of RAMPART_BLOCKING_STRUCTURE_TYPES) {
    const coords = input.positionsByType[blockingType];
    if (coords) blockingStructureTiles.push(...coords);
  }
  if (hasMainRampartBlockingStructureConflict(mainRampartTiles, blockingStructureTiles)) {
    return { ok: false, error: "\u5916\u90E8\u65B9\u6848\u5B58\u5728\u4E3B\u9632\u7EBF\u57CE\u5899\u4E0E\u4E0D\u53EF\u901A\u884C\u5EFA\u7B51\u91CD\u53E0\u51B2\u7A81" };
  }
  return {
    ok: true,
    summary: {
      roomName,
      version: input.version,
      types: typeNames.length,
      spawnCount,
      rampartCount: input.positionsByType.rampart?.length ?? 0,
      extensionCount: input.positionsByType.extension?.length ?? 0
    }
  };
}

// ../../screeps-bot/src/room/planner/fixtures/w3n16-stripmine.ts
var w3n16StripmineFixture = {
  roomName: "W3N16",
  controller: { x: 5, y: 28 },
  roomCenter: { x: 13, y: 39 },
  sources: [{ x: 40, y: 39 }],
  minerals: [
    { type: "H", amount: 35e3, x: 45, y: 33 },
    { type: "T", amount: 45e3, x: 36, y: 26 }
  ],
  terrain: {
    wall: 1513,
    swamp: 40,
    plain: 947
  },
  // Live terrain captured from shardSeason. '#' wall, '~' swamp, '.' plain.
  terrainGrid: [
    "###...........####################################",
    "###...........####################################",
    "#######........###################################",
    "########~~......################################..",
    "#########...##...############################.....",
    "#########..####...#########################.......",
    "#########..####....######################.........",
    "#########..####.....#####################.........",
    "..######....###..~...###################.....~....",
    "...####..........~~~..##################.....~....",
    "..................##...################......~....",
    ".............~....##....##########~...............",
    "..........................######.~~~..............",
    "......~.....................##....~.....##........",
    "..................######...............####.......",
    "...~.............#########..............##........",
    "...~............################..................",
    "................#################.................",
    "...###..........##################................",
    "..######.......###################...##...........",
    "..########.....####################.####..........",
    "..##########..###########################.....~...",
    "..#######################################.....~...",
    "..##################################..##......~...",
    "..###################################.............",
    "..###################################.............",
    "...###################################............",
    "#.~.##################################............",
    "##~..##################################.......##..",
    "##....##################################.....###..",
    "##.....##################################....#####",
    "##......##################################...#####",
    "#........##################################..#####",
    "..........#################################..#####",
    "...........################################..#####",
    "..##........###############################..#####",
    "..###.......~##############################..#####",
    "..###..##...~~~......######################..#####",
    "#####..###..~~.........####################.######",
    "#####...##...~.....~~....#################..######",
    "######...........#####...################...######",
    "######..........######...###############....######",
    "#######........#######~..###~##########.....######",
    "########......#######.......~~.#######.~~...######",
    "#########....#######...................~....######",
    "##########..#######....................~....######",
    "##########..######..........................######",
    "##########..........#################.......######",
    "###................###################......######",
    "###...............#####################.....######"
  ],
  completedPlan: {
    version: 42,
    extensionCount: 44,
    extensionBayCount: 41,
    bayCenterCount: 8,
    towerCount: 2,
    spawnCount: 1
  }
};
export {
  BACKLINE_RAMPART_LOCATION,
  BACKLINE_ROAD_LOCATION,
  COVER_RAMPART_LOCATION,
  ROOM_PLANNER_VERSION,
  RoomPlan,
  RoomPlanGenerator,
  RoomStatus,
  SegmentedMemory,
  container_default as container,
  getRoomIntel,
  hivemind_default as hivemind,
  pickPreferredVariation,
  settings_manager_default as settings,
  validateExternalRoomPlan,
  w3n16StripmineFixture
};
