/**
 * 全帝国大地图快照纯建模器（零网络与文件系统副作用，全可单测）。
 *
 * 将原始 Memory + map-stats + user/rooms 合并规范化为统一的 EmpireMapSnapshot 结构。
 */

import {classifyRoomKind, computeBounds, extractRoomNameFromPos, getRoomGridDistance, isValidRoomName, parseRoomName} from './coords.js';

export const SNAPSHOT_SCHEMA = 'empire-map-snapshot-v1';

/**
 * 官方客户端汉化矿物名称映射（不自造译名）。
 */
export const MINERAL_LABELS = Object.freeze({
	H: '氢',
	O: '氧',
	U: '铀',
	L: '铼',
	K: '钾',
	Z: '锌',
	X: '催化剂',
});

export const HOLD_REASON_LABELS = Object.freeze({
	'has-towers': '有塔暂停',
	towers: '有塔暂停',
	'enemies-active': '敌情暂停',
	safemode: '安全模式暂停',
	'route-blocked': '路线受阻',
	'reservation-protected': '预订保护暂停',
	'stale-intel': '情报过期',
	'unavailable-room': '房间不可进入',
	'too-far': '无可用出兵房',
	'over-budget': '工作量超限',
	'own-room': '我方房间',
	'friendly-owner': '盟友房间',
	'neutral-owner': '中立玩家房',
	'protected-owner': '受保护房主',
	'owner-lost': '目标已失主',
});

export const MISSION_TYPE_LABELS = Object.freeze({
	demolish: '拆除',
	declaim: '反占',
	loot: '回收',
	purge: '清剿',
	aid: '援建',
	'stronghold-farm': '要塞清剿',
	'reservation-clear': '清预订',
	shipment: '货运',
});

export const ASSAULT_FORMATION_LABELS = Object.freeze({
	quad: '四人编队',
	blob: '大编队',
	duo: '双人编队',
	solo: '单兵',
});

export const ASSAULT_VARIANT_LABELS = Object.freeze({
	ranged: '远程',
	melee: '近战',
	dismantle: '拆迁',
});

const TERMINAL_MISSION_STATES = new Set(['complete', 'completed', 'cancelled', 'cleared', 'done', 'failed']);

function formatCompactInt(value) {
	const num = toFiniteNumber(value, null);
	if (num === null) return '-';
	if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(num >= 10_000_000 ? 1 : 2)}M`;
	if (num >= 1_000) return `${(num / 1_000).toFixed(num >= 100_000 ? 0 : 1)}k`;
	return String(Math.round(num));
}

function formatHoldReason(reason) {
	if (typeof reason !== 'string' || !reason) return null;
	return HOLD_REASON_LABELS[reason] || reason;
}

function resolveGarrisonBoostTier(garrison) {
	if (!garrison || typeof garrison !== 'object') return 0;
	let tier = Math.max(0, toFiniteNumber(garrison.scale?.boostTier, 0), toFiniteNumber(garrison.boostTier, 0));
	const profile = garrison.scale?.boostProfile;
	if (profile && typeof profile === 'object') {
		tier = Math.max(
			tier,
			toFiniteNumber(profile.damageTier, 0),
			toFiniteNumber(profile.healTier, 0),
			toFiniteNumber(profile.toughTier, 0),
			toFiniteNumber(profile.moveTier, 0),
		);
	}
	return Math.round(tier);
}

function findClosestOwnedRoom(targetRoom, ownedRooms) {
	if (!isValidRoomName(targetRoom) || !Array.isArray(ownedRooms) || ownedRooms.length === 0) return null;
	let bestRoom = null;
	let bestChebyshev = Infinity;
	let bestManhattan = Infinity;
	for (const candidate of ownedRooms) {
		if (!isValidRoomName(candidate) || candidate === targetRoom) continue;
		const dist = getRoomGridDistance(candidate, targetRoom);
		if (!dist) continue;
		if (
			dist.chebyshev < bestChebyshev ||
			(dist.chebyshev === bestChebyshev && dist.manhattan < bestManhattan) ||
			(dist.chebyshev === bestChebyshev && dist.manhattan === bestManhattan && (bestRoom === null || candidate.localeCompare(bestRoom) < 0))
		) {
			bestRoom = candidate;
			bestChebyshev = dist.chebyshev;
			bestManhattan = dist.manhattan;
		}
	}
	return bestRoom;
}

function isRequestExpired(req, gameTime) {
	const timeout = toFiniteNumber(req?.timeout, null);
	return timeout !== null && gameTime > 0 && timeout < gameTime;
}

function normalizeAssaultGroups(groups) {
	const list = Array.isArray(groups) ? groups : groups && typeof groups === 'object' ? Object.values(groups) : [];
	const normalized = [];
	for (const g of list) {
		if (!g || typeof g !== 'object') continue;
		normalized.push({
			id: String(g.id ?? ''),
			sourceRoom: isValidRoomName(g.sourceRoom) ? g.sourceRoom : null,
			target: isValidRoomName(g.target) ? g.target : null,
			formation: typeof g.formation === 'string' && g.formation ? g.formation : 'quad',
			variant: typeof g.variant === 'string' && g.variant ? g.variant : 'ranged',
			wavesStarted: toFiniteNumber(g.wavesStarted, 0),
			endedReason: typeof g.endedReason === 'string' && g.endedReason ? g.endedReason : null,
		});
	}
	return normalized;
}

function formatCompositionSummary(composition) {
	if (!composition || typeof composition !== 'object') return '';
	const unitLabels = {
		brawler: '战斗兵',
		builder: '建造兵',
		claimer: '占领兵',
		singleClaim: '占领兵',
		ranger: '远程兵',
		healer: '治疗兵',
		dismantler: '拆迁兵',
		attacker: '近战兵',
		upgrader: '升级兵',
	};
	const parts = [];
	for (const [unitType, count] of Object.entries(composition)) {
		const n = toFiniteNumber(count, 0);
		if (n > 0) {
			parts.push(`${unitLabels[unitType] || unitType}×${n}`);
		}
	}
	return parts.join(' ');
}

function parseIntershardSquadMeta(squadName, squad) {
	const ia = squad?.intershardArrival && typeof squad.intershardArrival === 'object' ? squad.intershardArrival : null;
	const isSupport =
		squadName === 'interShardSupport' ||
		squadName.startsWith('interShardGarrisonSupport:') ||
		squadName.startsWith('intershardAidSupport:') ||
		squadName.startsWith('intershardReclaim') ||
		squadName.startsWith('interShardReclaim');
	const isArrival = Boolean(ia) || (!isSupport && (squadName === 'interShardGarrison' || squadName === 'interShardExpansion' || squadName.startsWith('intershardAid:')));

	let roleLabel = '跨镜面编队';
	let targetShard = null;
	let remoteTargetRoom = null;

	if (squadName === 'interShardGarrison') {
		roleLabel = '跨镜面驻防';
	} else if (squadName.startsWith('interShardGarrisonSupport:')) {
		roleLabel = '跨镜面驻防支援';
		targetShard = squadName.slice('interShardGarrisonSupport:'.length) || null;
	} else if (squadName === 'interShardExpansion') {
		roleLabel = '跨镜面开拓';
	} else if (squadName === 'interShardSupport') {
		roleLabel = '跨镜面开拓支援';
	} else if (squadName.startsWith('intershardAidSupport:')) {
		roleLabel = '跨镜面援建支援';
		const rest = squadName.slice('intershardAidSupport:'.length).split(':');
		targetShard = rest[0] || null;
		remoteTargetRoom = isValidRoomName(rest[1]) ? rest[1] : null;
	} else if (squadName.startsWith('intershardAid:')) {
		roleLabel = '跨镜面援建';
		const rest = squadName.slice('intershardAid:'.length).split(':');
		if (rest.length >= 2) {
			targetShard = rest[0] || null;
			remoteTargetRoom = isValidRoomName(rest[1]) ? rest[1] : null;
		} else if (isValidRoomName(rest[0])) {
			remoteTargetRoom = rest[0];
		}
	} else if (squadName.startsWith('intershardReclaim') || squadName.startsWith('interShardReclaim')) {
		roleLabel = '跨镜面收复支援';
		const colonIdx = squadName.indexOf(':');
		if (colonIdx !== -1) {
			const rest = squadName.slice(colonIdx + 1).split(':');
			targetShard = rest[0] || null;
			remoteTargetRoom = isValidRoomName(rest[1]) ? rest[1] : null;
		}
	}

	return {isArrival, isSupport, roleLabel, targetShard, remoteTargetRoom};
}

function getOrderSortRank(order) {
	if (order.kind === 'shipment' && order.meta?.highLossWarning) return 0;
	if (order.kind === 'defense-request') return 1;
	if (order.kind === 'assault') return 2;
	if (
		(order.kind === 'demolish' || order.kind === 'declaim' || order.kind === 'purge' || order.kind === 'stronghold-farm') &&
		order.status !== 'paused'
	) {
		return 3;
	}
	if (
		order.kind === 'demolish' ||
		order.kind === 'declaim' ||
		order.kind === 'purge' ||
		order.kind === 'stronghold-farm' ||
		order.kind === 'loot' ||
		order.kind === 'aid' ||
		order.kind === 'reservation-clear'
	) {
		return 4;
	}
	if (order.kind === 'route-garrison') return 5;
	if (order.kind === 'shipment') return 6;
	if (order.kind === 'intershard-squad') return 7;
	if (order.kind === 'trade-route') return 8;
	if (order.kind === 'trade-request') return 9;
	return 10;
}

function getSeverityRank(severity) {
	if (severity === 'danger') return 0;
	if (severity === 'warn') return 1;
	return 2;
}

function toFiniteNumber(value, fallback = null) {
	if (value === null || value === undefined || value === '') return fallback;
	const num = Number(value);
	return Number.isFinite(num) ? num : fallback;
}

function resolveMapStatus(stat, referenceTimeMs) {
	if (!stat || typeof stat !== 'object') return 'unknown';
	if (typeof stat.novice === 'number' && stat.novice > referenceTimeMs) return 'novice';
	if (typeof stat.respawnArea === 'number' && stat.respawnArea > referenceTimeMs) return 'respawn';
	if (typeof stat.status === 'string' && stat.status.trim()) {
		return stat.status.trim();
	}
	return 'normal';
}

function collectRoomNamesFromRaw(raw, shard, gameTime) {
	const set = new Set();
	const add = name => {
		if (isValidRoomName(name)) set.add(name);
	};
	const addPos = val => {
		const extracted = extractRoomNameFromPos(val);
		if (extracted) set.add(extracted);
	};

	for (const r of raw?.ownedRooms || []) add(r);

	const memory = raw?.memory || {};
	const strategy = memory.strategy || {};

	for (const [r, entry] of Object.entries(strategy.roomList || {})) {
		add(r);
		add(entry?.origin);
	}

	const rh = strategy.remoteHarvesting || {};
	for (const r of rh.rooms || []) add(r);
	for (const r of Object.keys(rh.candidateEconomics || {})) add(r);
	for (const r of Object.keys(rh.harvestLedgers || {})) add(r);
	for (const r of Object.keys(rh.roomCapacities || {})) add(r);
	for (const r of Object.keys(rh.retired || {})) add(r);

	const expand = strategy.expand || {};
	if (expand.currentTarget) {
		add(expand.currentTarget.roomName);
		add(expand.currentTarget.spawnRoom);
		for (const sup of expand.currentTarget.supportingRooms || []) add(sup);
	}
	for (const item of expand.failedExpansions || []) add(item?.roomName);

	for (const r of Object.keys(strategy.invaderCore?.blockedUntil || {})) add(r);
	for (const r of Object.keys(strategy.power?.rooms || {})) add(r);
	for (const r of Object.keys(strategy.deposits?.rooms || {})) add(r);
	for (const squad of Object.values(strategy.enemySquads || {})) add(squad?.roomName);
	for (const [r, garrison] of Object.entries(strategy.routeGarrisons || {})) {
		add(r);
		add(garrison?.room);
		addPos(garrison?.rally);
		addPos(garrison?.staging);
		for (const sr of garrison?.sourceRooms || []) add(sr);
	}
	for (const r of Object.keys(strategy.garrisonRetaliation || {})) add(r);

	const missionList = Array.isArray(memory.missions)
		? memory.missions
		: memory.missions && typeof memory.missions === 'object'
			? Object.values(memory.missions)
			: [];
	for (const m of missionList) {
		if (!m || typeof m !== 'object') continue;
		if (m.cancelled === true || (typeof m.state === 'string' && TERMINAL_MISSION_STATES.has(m.state))) continue;
		add(m.spawnRoom);
		add(m.homeRoom);
		add(m.sourceRoom);
		add(m.portalRoom);
		if (m.type !== 'shipment' || !m.targetShard || m.targetShard === shard) {
			add(m.room);
			add(m.targetRoom);
		}
	}

	const assaultPlans = Array.isArray(memory.assault?.plans)
		? memory.assault.plans
		: memory.assault?.plans && typeof memory.assault.plans === 'object'
			? Object.values(memory.assault.plans)
			: [];
	for (const plan of assaultPlans) {
		if (!plan || typeof plan !== 'object') continue;
		if (plan.cancelled === true || plan.state === 'cancelled' || plan.state === 'ended') continue;
		const isLocalTargets = !plan.targetShard || plan.targetShard === shard;
		if (isLocalTargets) {
			for (const t of plan.targets || []) add(t);
		}
		for (const g of normalizeAssaultGroups(plan.groups)) {
			add(g.sourceRoom);
			if (isLocalTargets) add(g.target);
		}
	}

	for (const [squadName, sq] of Object.entries(memory.squads || {})) {
		if (!sq || typeof sq !== 'object') continue;
		const hasComp = sq.composition && Object.values(sq.composition).some(v => toFiniteNumber(v, 0) > 0);
		if (!sq.intershardArrival && !hasComp && !(sq.spawnRoom && sq.targetPos)) continue;
		if (squadName.startsWith('routeGarrison:')) {
			add(sq.spawnRoom);
			continue;
		}
		add(sq.spawnRoom);
		addPos(sq.targetPos);
		add(sq.intershardArrival?.room);
		add(sq.intershardArrival?.portalRoom);
		addPos(sq.intershardArrival?.rally);
	}

	const tradeRoutes = Array.isArray(memory.tradeRoutes)
		? memory.tradeRoutes
		: memory.tradeRoutes && typeof memory.tradeRoutes === 'object'
			? Object.values(memory.tradeRoutes)
			: [];
	for (const tr of tradeRoutes) {
		if (!tr || typeof tr !== 'object' || tr.active === false) continue;
		add(tr.from ?? tr.origin);
		add(tr.to ?? tr.target);
	}

	const reqs = memory.requests || {};
	for (const byRoom of Object.values(reqs.trade || {})) {
		if (!byRoom || typeof byRoom !== 'object') continue;
		for (const [r, req] of Object.entries(byRoom)) {
			if (!req || typeof req !== 'object' || isRequestExpired(req, gameTime)) continue;
			add(r);
		}
	}
	for (const [r, req] of Object.entries(reqs.defense || {})) {
		if (!req || typeof req !== 'object' || isRequestExpired(req, gameTime)) continue;
		add(r);
	}

	for (const [opKey, op] of Object.entries(memory.operations || {})) {
		add(op?.roomName);
		const idx = opKey.indexOf(':');
		if (idx !== -1) add(opKey.slice(idx + 1));
	}

	for (const [r, navInfo] of Object.entries(memory.nav?.rooms || {})) {
		add(r);
		for (const p of navInfo?.portals || []) add(p?.room);
	}

	for (const r of Object.keys(memory.rooms || {})) add(r);
	for (const r of Object.keys(raw?.mapStats?.stats || {})) add(r);

	return [...set].sort();
}

function buildOperationsIndex(operations) {
	const byRoom = new Map();
	const miningOpsByRoom = new Map();

	for (const [opKey, op] of Object.entries(operations || {})) {
		if (!op || typeof op !== 'object') continue;
		const colonIdx = opKey.indexOf(':');
		const suffixRoom = colonIdx !== -1 ? opKey.slice(colonIdx + 1) : null;
		const roomName = isValidRoomName(op.roomName) ? op.roomName : isValidRoomName(suffixRoom) ? suffixRoom : null;
		if (!roomName) continue;

		if (!byRoom.has(roomName)) byRoom.set(roomName, []);
		byRoom.get(roomName).push(opKey);

		if (op.type === 'mining' || opKey.startsWith('mine:')) {
			miningOpsByRoom.set(roomName, {opKey, op});
		}
	}

	for (const list of byRoom.values()) list.sort();
	return {byRoom, miningOpsByRoom};
}

function buildEnemySquadsByRoom(enemySquads, gameTime) {
	const byRoom = new Map();
	for (const [id, squad] of Object.entries(enemySquads || {})) {
		if (!squad || typeof squad !== 'object') continue;
		const roomName = squad.roomName;
		if (!isValidRoomName(roomName)) continue;
		if (typeof squad.expires === 'number' && gameTime > 0 && squad.expires <= gameTime) continue;

		if (!byRoom.has(roomName)) byRoom.set(roomName, []);
		byRoom.get(roomName).push({
			id: String(squad.id ?? id),
			owner: String(squad.owner ?? '未知'),
			damage: toFiniteNumber(squad.damage, 0),
			heal: toFiniteNumber(squad.heal, 0),
			lastSeen: toFiniteNumber(squad.lastSeen, 0),
			count: Array.isArray(squad.creepIds) ? squad.creepIds.length : 1,
		});
	}
	return byRoom;
}

/**
 * 将原始快照构建为规范化的 EmpireMapSnapshot。
 */
export function buildEmpireMapSnapshot(rawInput) {
	if (
		rawInput &&
		rawInput.schema === SNAPSHOT_SCHEMA &&
		rawInput.meta &&
		rawInput.rooms &&
		Array.isArray(rawInput.links) &&
		Array.isArray(rawInput.orders)
	) {
		return rawInput;
	}

	const raw = rawInput && typeof rawInput === 'object' ? rawInput : {};
	const shard = typeof raw.shard === 'string' && raw.shard ? raw.shard : 'shard2';
	const gameTime = toFiniteNumber(raw.gameTime, 0);
	const fetchedAt = typeof raw.fetchedAt === 'string' && raw.fetchedAt ? raw.fetchedAt : new Date().toISOString();
	const referenceTimeMs = Number.isFinite(Date.parse(fetchedAt)) ? Date.parse(fetchedAt) : Date.now();
	const username = typeof raw.username === 'string' && raw.username ? raw.username : null;
	const userId = typeof raw.userId === 'string' && raw.userId ? raw.userId : null;
	const apiTarget = typeof raw.apiTarget === 'string' && raw.apiTarget ? raw.apiTarget : shard === 'shardSeason' ? 'season' : 'official';

	const availableShards = Array.isArray(raw.availableShards) && raw.availableShards.length > 0 ? [...new Set(raw.availableShards)] : [shard];
	if (!availableShards.includes(shard)) availableShards.push(shard);

	const memory = raw.memory && typeof raw.memory === 'object' ? raw.memory : {};
	const strategy = memory.strategy && typeof memory.strategy === 'object' ? memory.strategy : {};
	const roomList = strategy.roomList && typeof strategy.roomList === 'object' ? strategy.roomList : {};
	const remoteHarvesting = strategy.remoteHarvesting && typeof strategy.remoteHarvesting === 'object' ? strategy.remoteHarvesting : {};
	const expand = strategy.expand && typeof strategy.expand === 'object' ? strategy.expand : {};
	const invaderCoreBlockedUntil = strategy.invaderCore?.blockedUntil && typeof strategy.invaderCore.blockedUntil === 'object' ? strategy.invaderCore.blockedUntil : {};
	const powerRooms = strategy.power?.rooms && typeof strategy.power.rooms === 'object' ? strategy.power.rooms : {};
	const depositRooms = strategy.deposits?.rooms && typeof strategy.deposits.rooms === 'object' ? strategy.deposits.rooms : {};
	const routeGarrisons = strategy.routeGarrisons && typeof strategy.routeGarrisons === 'object' ? strategy.routeGarrisons : {};
	const garrisonRetaliation = strategy.garrisonRetaliation && typeof strategy.garrisonRetaliation === 'object' ? strategy.garrisonRetaliation : {};
	const navRooms = memory.nav?.rooms && typeof memory.nav.rooms === 'object' ? memory.nav.rooms : {};
	const roomMemories = memory.rooms && typeof memory.rooms === 'object' ? memory.rooms : {};
	const memoryMissions = memory.missions && typeof memory.missions === 'object' ? memory.missions : {};
	const memoryAssault = memory.assault && typeof memory.assault === 'object' ? memory.assault : {};
	const memorySquads = memory.squads && typeof memory.squads === 'object' ? memory.squads : {};
	const memoryTradeRoutes = memory.tradeRoutes && typeof memory.tradeRoutes === 'object' ? memory.tradeRoutes : [];
	const memoryRequests = memory.requests && typeof memory.requests === 'object' ? memory.requests : {};

	const mapStatsData = raw.mapStats?.stats && typeof raw.mapStats.stats === 'object' ? raw.mapStats.stats : {};
	const mapUsers = raw.mapStats?.users && typeof raw.mapStats.users === 'object' ? raw.mapStats.users : {};

	const allySet = new Set();
	for (const name of [...(raw.allies || []), ...(memory.allies || [])]) {
		if (typeof name === 'string' && name.trim()) allySet.add(name.trim());
	}

	const ownedRoomSet = new Set((raw.ownedRooms || []).filter(isValidRoomName));
	const activeRemoteSet = new Set((remoteHarvesting.rooms || []).filter(isValidRoomName));
	const failedExpansionMap = new Map();
	for (const item of expand.failedExpansions || []) {
		if (isValidRoomName(item?.roomName)) {
			failedExpansionMap.set(item.roomName, toFiniteNumber(item.time, 0));
		}
	}

	const expansionTargetRaw = expand.currentTarget && isValidRoomName(expand.currentTarget.roomName) ? expand.currentTarget : null;
	const {byRoom: opsByRoom, miningOpsByRoom} = buildOperationsIndex(memory.operations);
	const squadsByRoom = buildEnemySquadsByRoom(strategy.enemySquads, gameTime);

	// 汇总战史按目标房索引
	const assaultHistoryByRoom = new Map();
	if (Array.isArray(memoryAssault.history)) {
		for (const item of memoryAssault.history) {
			if (!item || typeof item !== 'object') continue;
			const targets = Array.isArray(item.targets) ? item.targets.filter(isValidRoomName) : [];
			if (targets.length === 0) continue;
			const record = {
				id: item.id ?? null,
				targets,
				createdAt: toFiniteNumber(item.createdAt, null),
				endedAt: toFiniteNumber(item.endedAt, null),
				groups: normalizeAssaultGroups(item.groups),
			};
			for (const target of targets) {
				if (!assaultHistoryByRoom.has(target)) assaultHistoryByRoom.set(target, []);
				assaultHistoryByRoom.get(target).push(record);
			}
		}
		for (const list of assaultHistoryByRoom.values()) {
			list.sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0) || (b.createdAt ?? 0) - (a.createdAt ?? 0));
		}
	}

	const allRoomNames = collectRoomNamesFromRaw(raw, shard, gameTime);
	const rooms = {};

	let ownedCount = 0;
	let activeRemotesCount = 0;
	let drainingRemotesCount = 0;
	let retiredRemotesCount = 0;
	let attackedRoomsCount = 0;
	let totalEnemySquads = 0;
	let invaderCoresCount = 0;
	let powerBanksCount = 0;
	let depositsCount = 0;
	let anomalyNavRoomsCount = 0;

	const expansionCandidates = [];
	const links = [];
	const portalPairSet = new Set();

	for (const roomName of allRoomNames) {
		const coords = parseRoomName(roomName);
		if (!coords) continue;

		const kind = classifyRoomKind(roomName);
		const listEntry = roomList[roomName] && typeof roomList[roomName] === 'object' ? roomList[roomName] : null;
		const stat = mapStatsData[roomName] && typeof mapStatsData[roomName] === 'object' ? mapStatsData[roomName] : null;
		const navInfo = navRooms[roomName] && typeof navRooms[roomName] === 'object' ? navRooms[roomName] : null;
		const roomMem = roomMemories[roomName] && typeof roomMemories[roomName] === 'object' ? roomMemories[roomName] : null;
		const miningOpEntry = miningOpsByRoom.get(roomName) || null;
		const miningOp = miningOpEntry?.op || null;

		// 归属与 RCL 解析
		let owner = null;
		let reservedBy = null;
		let rcl = 0;
		const statOwn = stat?.own;
		if (statOwn && typeof statOwn === 'object') {
			const ownUserId = statOwn.user;
			const resolvedName = (ownUserId && mapUsers[ownUserId]?.username) || (ownUserId && ownUserId === userId ? username : null) || (typeof ownUserId === 'string' ? ownUserId : null);
			const level = toFiniteNumber(statOwn.level, 0);
			if (level > 0) {
				owner = resolvedName;
				rcl = level;
			} else if (resolvedName) {
				reservedBy = resolvedName;
			}
		}

		const isOwnedBySelf =
			ownedRoomSet.has(roomName) ||
			(userId !== null && statOwn?.user === userId && toFiniteNumber(statOwn?.level, 0) > 0) ||
			(username !== null && owner === username && rcl > 0);

		if (isOwnedBySelf && !owner && username) {
			owner = username;
		}

		// 矿物信息
		let mineral = null;
		const minRaw = stat?.minerals0;
		if (minRaw && typeof minRaw === 'object' && typeof minRaw.type === 'string' && minRaw.type) {
			mineral = {
				type: minRaw.type,
				label: MINERAL_LABELS[minRaw.type] ?? minRaw.type,
				density: toFiniteNumber(minRaw.density, 0),
			};
		}

		// 签名信息
		let sign = null;
		if (stat?.sign && typeof stat.sign === 'object' && typeof stat.sign.text === 'string') {
			const signUid = stat.sign.user;
			sign = {
				text: stat.sign.text,
				username: (signUid && mapUsers[signUid]?.username) || null,
			};
		}

		const mapStatus = resolveMapStatus(stat, referenceTimeMs);

		// 外矿状态
		const isRemoteActive = !isOwnedBySelf && activeRemoteSet.has(roomName);
		const isRemoteDraining =
			!isOwnedBySelf && !isRemoteActive && Boolean(miningOp && !miningOp.shouldTerminate && (miningOp.drainingSince !== undefined || miningOpEntry !== null));

		const retiredEntry = remoteHarvesting.retired?.[roomName] || null;
		const remoteRetiredRemaining = retiredEntry && toFiniteNumber(retiredEntry.retryAfter, 0) > gameTime ? Math.max(0, Math.round(retiredEntry.retryAfter - gameTime)) : 0;
		const isRemoteRetired = !isOwnedBySelf && !isRemoteActive && !isRemoteDraining && remoteRetiredRemaining > 0;

		const remoteRetiredInfo =
			retiredEntry && remoteRetiredRemaining > 0
				? {
						reason: String(retiredEntry.reason ?? 'defense_cost'),
						failureCount: toFiniteNumber(retiredEntry.failureCount, 1),
						retiredAt: toFiniteNumber(retiredEntry.retiredAt, 0),
						retryAfter: toFiniteNumber(retiredEntry.retryAfter, 0),
						guardCostPerTick: toFiniteNumber(retiredEntry.guardCostPerTick, null),
						hostileLossCostPerTick: toFiniteNumber(retiredEntry.hostileLossCostPerTick, null),
					}
				: null;

		// 敌情、入侵核心、敌方小队
		const enemiesRaw = roomMem?.enemies && typeof roomMem.enemies === 'object' ? roomMem.enemies : null;
		const enemiesActive = Boolean(enemiesRaw && (enemiesRaw.expires === null || enemiesRaw.expires === undefined || gameTime === 0 || enemiesRaw.expires > gameTime));
		const enemiesSummary =
			enemiesActive && enemiesRaw
				? {
						damage: toFiniteNumber(enemiesRaw.damage, 0),
						heal: toFiniteNumber(enemiesRaw.heal, 0),
						lastSeen: toFiniteNumber(enemiesRaw.lastSeen, 0),
						safe: Boolean(enemiesRaw.safe),
						owners: enemiesRaw.owners && typeof enemiesRaw.owners === 'object' ? {...enemiesRaw.owners} : {},
						hasInvaderCore: Boolean(enemiesRaw.hasInvaderCore),
						invaderCoreDeploying: Boolean(enemiesRaw.invaderCoreDeploying),
						invaderCoreLevel: toFiniteNumber(enemiesRaw.invaderCoreLevel, null),
					}
				: null;

		const blockedUntil = toFiniteNumber(invaderCoreBlockedUntil[roomName], 0);
		const invaderCoreBlockedRemaining = blockedUntil > gameTime ? Math.max(0, Math.round(blockedUntil - gameTime)) : 0;
		const hasInvaderCore = Boolean(invaderCoreBlockedRemaining > 0 || (enemiesSummary?.hasInvaderCore && !enemiesSummary?.invaderCoreDeploying));
		const invaderCoreLevel = enemiesSummary?.invaderCoreLevel ?? null;

		const roomEnemySquads = squadsByRoom.get(roomName) || [];
		const hasActiveHostileEnemies = Boolean(enemiesSummary && !enemiesSummary.safe && (enemiesSummary.damage > 0 || enemiesSummary.heal > 0 || enemiesSummary.hasInvaderCore));
		const remoteUnderAttack = Boolean(roomEnemySquads.length > 0 || hasActiveHostileEnemies || invaderCoreBlockedRemaining > 0);

		// 过道资源：超能宝库与沉积物
		const powerRaw = powerRooms[roomName];
		let powerBank = null;
		if (powerRaw && typeof powerRaw === 'object') {
			const decays = toFiniteNumber(powerRaw.decays, 0);
			const remainingTicks = gameTime > 0 && decays > 0 ? Math.max(0, decays - gameTime) : decays;
			if (gameTime === 0 || decays === 0 || decays > gameTime) {
				powerBank = {
					amount: toFiniteNumber(powerRaw.amount, 0),
					hits: toFiniteNumber(powerRaw.hits, 0),
					decays,
					remainingTicks,
					isActive: Boolean(powerRaw.isActive),
					freeTiles: toFiniteNumber(powerRaw.freeTiles, 0),
				};
			}
		}

		const depositRaw = depositRooms[roomName];
		const deposit =
			depositRaw && typeof depositRaw === 'object'
				? {
						isActive: Boolean(depositRaw.isActive),
						scouted: Boolean(depositRaw.scouted),
						spawnRooms: Array.isArray(depositRaw.spawnRooms)
							? depositRaw.spawnRooms.map(item => ({
									room: String(item.room ?? ''),
									distance: toFiniteNumber(item.distance, 0),
								}))
							: [],
					}
				: null;

		// 路线驻防
		const garrisonRaw = routeGarrisons[roomName] || null;
		const isRouteGarrison = Boolean(garrisonRaw);
		const retaliationRaw = garrisonRetaliation[roomName] || null;
		const routeGarrison = garrisonRaw
			? {
					sourceRooms: Array.isArray(garrisonRaw.sourceRooms) ? garrisonRaw.sourceRooms : [],
					auto: Boolean(garrisonRaw.auto),
					autoSources: Array.isArray(garrisonRaw.auto?.sources) ? [...garrisonRaw.auto.sources] : [],
					regroup: Boolean(garrisonRaw.regroup),
					rally: typeof garrisonRaw.rally === 'string' ? garrisonRaw.rally : null,
					staging: typeof garrisonRaw.staging === 'string' ? garrisonRaw.staging : null,
					brawlers: toFiniteNumber(garrisonRaw.brawlers, null),
					desired: toFiniteNumber(garrisonRaw.scale?.desired ?? garrisonRaw.brawlers, null),
					max: toFiniteNumber(garrisonRaw.max, null),
					boostTier: resolveGarrisonBoostTier(garrisonRaw),
					kills: toFiniteNumber(garrisonRaw.performance?.kills, 0),
					losses: toFiniteNumber(garrisonRaw.performance?.losses, 0),
					activeMemberCount: Array.isArray(garrisonRaw.snapshot?.members)
						? garrisonRaw.snapshot.members.length
						: toFiniteNumber(garrisonRaw.activeMemberCount, null),
					allowOwned: Boolean(garrisonRaw.allowOwned || garrisonRaw.auto?.allowOwned),
					targets: Array.isArray(garrisonRaw.targets) ? [...garrisonRaw.targets] : [],
					retaliation: Boolean(retaliationRaw),
				}
			: null;

		// 扩房目标与失败记录
		const isExpansionTarget = Boolean(expansionTargetRaw && expansionTargetRaw.roomName === roomName);
		const isFailedExpansion = failedExpansionMap.has(roomName);

		// 导航网
		const hasNavData = Boolean(navInfo);
		const navRegions = hasNavData ? (Array.isArray(navInfo.regions) && navInfo.regions.length > 0 ? navInfo.regions.length : 1) : 1;
		const navExits = hasNavData ? (Array.isArray(navInfo.exits) ? navInfo.exits.length : 0) : null;
		const navPortals = [];
		if (hasNavData && Array.isArray(navInfo.portals)) {
			const seenPortal = new Set();
			for (const p of navInfo.portals) {
				if (!p || typeof p.room !== 'string' || !p.room) continue;
				if (typeof p.expiresAt === 'number' && gameTime > 0 && p.expiresAt <= gameTime) continue;
				if (!seenPortal.has(p.room)) {
					seenPortal.add(p.room);
					navPortals.push(p.room);
				}
			}
		}
		const navAnomaly = Boolean(hasNavData && (navRegions > 1 || navExits === 0));

		// 角色判定（优先级：己方主房 > 活跃/收缩/退避外矿 > 盟友 > 敌占 > 他人预订 > 守卫巢穴 > 过道 > 中立）
		let role = 'neutral';
		if (isOwnedBySelf) {
			role = 'owned';
		} else if (isRemoteActive) {
			role = 'remote-active';
		} else if (isRemoteDraining) {
			role = 'remote-draining';
		} else if (isRemoteRetired) {
			role = 'remote-retired';
		} else if (owner && allySet.has(owner)) {
			role = 'ally';
		} else if (owner && owner !== username) {
			role = 'hostile';
		} else if (reservedBy && reservedBy !== username && !allySet.has(reservedBy)) {
			role = 'reserved-other';
		} else if (kind === 'sk' || kind === 'center') {
			role = 'sk';
		} else if (kind === 'highway') {
			role = 'highway';
		}

		// 经济与预算字段
		const origin = isOwnedBySelf ? null : isValidRoomName(listEntry?.origin) ? listEntry.origin : null;
		const range = toFiniteNumber(listEntry?.range, null);
		const harvestPriority = toFiniteNumber(listEntry?.harvestPriority, null);
		const expansionScore = toFiniteNumber(listEntry?.expansionScore, null);
		const econ = remoteHarvesting.candidateEconomics?.[roomName];
		const remoteNetValue = toFiniteNumber(econ?.netValuePerTick, null);
		const remoteScore = toFiniteNumber(econ?.score, null);
		const ledger = remoteHarvesting.harvestLedgers?.[roomName];
		const remoteLedgerRate = toFiniteNumber(ledger?.meanPerTick, null);
		const remoteBudgetCapacity = isOwnedBySelf ? toFiniteNumber(remoteHarvesting.roomCapacities?.[roomName], null) : null;
		const spawnUsed = isOwnedBySelf ? toFiniteNumber(remoteHarvesting.lastEvaluation?.spawnUsedByOrigin?.[roomName], null) : null;
		const spawnLimit = isOwnedBySelf ? toFiniteNumber(remoteHarvesting.lastEvaluation?.spawnLimitByOrigin?.[roomName], null) : null;
		const activeOperations = opsByRoom.get(roomName) || [];

		const record = {
			roomName,
			wx: coords.wx,
			wy: coords.wy,
			kind,
			role,
			owner,
			reservedBy,
			rcl,
			mineral,
			mapStatus,
			sign,
			origin,
			range,
			harvestPriority,
			expansionScore,
			remoteNetValue,
			remoteScore,
			remoteLedgerRate,
			remoteBudgetCapacity,
			spawnUsed,
			spawnLimit,
			remoteUnderAttack,
			remoteDraining: isRemoteDraining,
			remoteRetiredRemaining,
			remoteRetiredInfo,
			invaderCoreBlockedRemaining,
			hasInvaderCore,
			invaderCoreLevel,
			enemySquads: roomEnemySquads,
			enemiesSummary,
			powerBank,
			deposit,
			isRouteGarrison,
			routeGarrison,
			isExpansionTarget,
			isFailedExpansion,
			hasNavData,
			navRegions,
			navExits,
			navPortals,
			navAnomaly,
			activeOperations,
			relatedOrderIds: [],
			assaultHistory: assaultHistoryByRoom.get(roomName) || [],
		};

		rooms[roomName] = record;

		// 汇总统计
		if (role === 'owned') ownedCount++;
		else if (role === 'remote-active') activeRemotesCount++;
		else if (role === 'remote-draining') drainingRemotesCount++;
		else if (role === 'remote-retired') retiredRemotesCount++;

		if (remoteUnderAttack) attackedRoomsCount++;
		totalEnemySquads += roomEnemySquads.length;
		if (hasInvaderCore) invaderCoresCount++;
		if (powerBank) powerBanksCount++;
		if (deposit) depositsCount++;
		if (navAnomaly) anomalyNavRoomsCount++;

		if (!isOwnedBySelf && expansionScore !== null && expansionScore > 0) {
			expansionCandidates.push({
				roomName,
				score: Number(expansionScore.toFixed(3)),
				origin,
				range,
				mineral: mineral?.type ?? null,
			});
		}

		// 外矿连线
		if (origin && (role === 'remote-active' || role === 'remote-draining' || role === 'remote-retired')) {
			let linkKind = role;
			if (role === 'remote-active' && remoteUnderAttack) {
				linkKind = 'remote-attacked';
			}
			links.push({
				from: origin,
				to: roomName,
				kind: linkKind,
				netValue: remoteNetValue,
			});
		}

		// 传送门连线（同镜面合法房名去重）
		for (const target of navPortals) {
			if (!isValidRoomName(target) || target === roomName) continue;
			const pairKey = roomName < target ? `${roomName}<->${target}` : `${target}<->${roomName}`;
			if (portalPairSet.has(pairKey)) continue;
			portalPairSet.add(pairKey);
			links.push({
				from: roomName,
				to: target,
				kind: 'portal',
			});
		}
	}

	// 扩房连线
	let expansionTarget = null;
	if (expansionTargetRaw) {
		const targetRoom = expansionTargetRaw.roomName;
		const spawnRoom = isValidRoomName(expansionTargetRaw.spawnRoom) ? expansionTargetRaw.spawnRoom : null;
		const supportingRooms = Array.isArray(expansionTargetRaw.supportingRooms) ? expansionTargetRaw.supportingRooms.filter(isValidRoomName) : [];

		expansionTarget = {
			roomName: targetRoom,
			spawnRoom,
			supportingRooms,
			stripmine: Boolean(expansionTargetRaw.stripmine),
			manual: Boolean(expansionTargetRaw.manual),
		};

		if (spawnRoom) {
			links.push({
				from: spawnRoom,
				to: targetRoom,
				kind: 'expand-primary',
			});
		}
		for (const sup of supportingRooms) {
			if (sup === spawnRoom) continue;
			links.push({
				from: sup,
				to: targetRoom,
				kind: 'expand-support',
			});
		}
	}

	// 补齐任务单端点房间辅助函数（确保任何本地任务端点不丢失）
	const ensureRoomExists = roomName => {
		if (!isValidRoomName(roomName) || rooms[roomName]) return;
		const coords = parseRoomName(roomName);
		if (!coords) return;
		const kind = classifyRoomKind(roomName);
		const role = kind === 'sk' || kind === 'center' ? 'sk' : kind === 'highway' ? 'highway' : 'neutral';
		rooms[roomName] = {
			roomName,
			wx: coords.wx,
			wy: coords.wy,
			kind,
			role,
			owner: null,
			reservedBy: null,
			rcl: 0,
			mineral: null,
			mapStatus: 'unknown',
			sign: null,
			origin: null,
			range: null,
			harvestPriority: null,
			expansionScore: null,
			remoteNetValue: null,
			remoteScore: null,
			remoteLedgerRate: null,
			remoteBudgetCapacity: null,
			spawnUsed: null,
			spawnLimit: null,
			remoteUnderAttack: false,
			remoteDraining: false,
			remoteRetiredRemaining: 0,
			remoteRetiredInfo: null,
			invaderCoreBlockedRemaining: 0,
			hasInvaderCore: false,
			invaderCoreLevel: null,
			enemySquads: [],
			enemiesSummary: null,
			powerBank: null,
			deposit: null,
			isRouteGarrison: false,
			routeGarrison: null,
			isExpansionTarget: false,
			isFailedExpansion: false,
			hasNavData: false,
			navRegions: 1,
			navExits: null,
			navPortals: [],
			navAnomaly: false,
			activeOperations: [],
			relatedOrderIds: [],
			assaultHistory: assaultHistoryByRoom.get(roomName) || [],
		};
	};

	const ownedRoomNames = Object.values(rooms)
		.filter(r => r.role === 'owned')
		.map(r => r.roomName)
		.sort();

	// 构建结构化任务单（作战驻防 + 运输物流）
	const orders = [];

	// A. 路线驻防单（strategy.routeGarrisons）
	for (const [key, garrison] of Object.entries(routeGarrisons)) {
		if (!garrison || typeof garrison !== 'object') continue;
		const targetRoom = isValidRoomName(garrison.room) ? garrison.room : isValidRoomName(key) ? key : null;
		if (!targetRoom) continue;

		const rallyRoom = extractRoomNameFromPos(garrison.rally);
		const stagingRoom = extractRoomNameFromPos(garrison.staging);
		const explicitSource = Array.isArray(garrison.sourceRooms) ? garrison.sourceRooms.find(r => isValidRoomName(r) && r !== targetRoom) || null : null;
		const squadSpawn = isValidRoomName(memorySquads[`routeGarrison:${targetRoom}`]?.spawnRoom)
			? memorySquads[`routeGarrison:${targetRoom}`].spawnRoom
			: null;

		let sourceRoom = null;
		if (rallyRoom && rallyRoom !== targetRoom) sourceRoom = rallyRoom;
		else if (stagingRoom && stagingRoom !== targetRoom) sourceRoom = stagingRoom;
		else if (explicitSource) sourceRoom = explicitSource;
		else if (squadSpawn && squadSpawn !== targetRoom) sourceRoom = squadSpawn;
		else sourceRoom = findClosestOwnedRoom(targetRoom, ownedRoomNames);

		ensureRoomExists(targetRoom);
		if (sourceRoom) ensureRoomExists(sourceRoom);

		const boostTier = resolveGarrisonBoostTier(garrison);
		const kills = toFiniteNumber(garrison.performance?.kills, 0);
		const losses = toFiniteNumber(garrison.performance?.losses, 0);
		const desired = toFiniteNumber(garrison.scale?.desired ?? garrison.brawlers, null);
		const maxCount = toFiniteNumber(garrison.max, null);
		const activeMemberCount = Array.isArray(garrison.snapshot?.members)
			? garrison.snapshot.members.length
			: toFiniteNumber(garrison.activeMemberCount, null);
		const isAuto = Boolean(garrison.auto);
		const autoSources = Array.isArray(garrison.auto?.sources) ? [...garrison.auto.sources] : [];
		const isDoorstep = autoSources.includes('door');
		const isRetaliation = Boolean(garrisonRetaliation[targetRoom]);
		const allowOwned = Boolean(garrison.allowOwned || garrison.auto?.allowOwned);
		const regroup = Boolean(garrison.regroup);

		const modeTags = [];
		if (isDoorstep) modeTags.push('门口防区');
		else if (isAuto) modeTags.push('自动防区');
		else modeTags.push('手动驻防');
		if (isRetaliation) modeTags.push('反击');
		if (allowOwned) modeTags.push('压制敌房');
		if (regroup) modeTags.push('重编集结');

		const summaryParts = [];
		if (boostTier > 0) summaryParts.push(`T${boostTier}`);
		if (activeMemberCount !== null && desired !== null) {
			summaryParts.push(`兵力 ${activeMemberCount}/${desired}${maxCount ? `(上限${maxCount})` : ''}`);
		} else if (desired !== null) {
			summaryParts.push(`编制 ${desired}${maxCount ? `/${maxCount}` : ''}`);
		}
		if (kills > 0 || losses > 0) summaryParts.push(`${kills}杀/${losses}损`);
		if (modeTags.length > 0) summaryParts.push(modeTags.join('·'));

		const orderId = `garrison:${targetRoom}`;
		const severity = regroup || isRetaliation || isDoorstep || losses > 0 ? 'warn' : 'info';
		orders.push({
			id: orderId,
			category: 'combat',
			kind: 'route-garrison',
			title: `驻防 ${targetRoom}`,
			status: regroup ? 'regroup' : 'active',
			severity,
			sourceRoom,
			portalRoom: null,
			targetRoom,
			targetShard: null,
			summaryText: summaryParts.join(' · ') || '驻防激活中',
			meta: {
				boostTier,
				kills,
				losses,
				desired,
				brawlers: toFiniteNumber(garrison.brawlers, null),
				max: maxCount,
				activeMemberCount,
				spawnRange: toFiniteNumber(garrison.spawnRange, null),
				auto: isAuto,
				autoSources,
				isDoorstep,
				isRetaliation,
				allowOwned,
				regroup,
				rally: typeof garrison.rally === 'string' ? garrison.rally : null,
				staging: typeof garrison.staging === 'string' ? garrison.staging : null,
				targets: Array.isArray(garrison.targets) ? [...garrison.targets] : [],
			},
		});

		if (sourceRoom && sourceRoom !== targetRoom) {
			const lineLabelParts = ['驻防'];
			if (boostTier > 0) lineLabelParts.push(`T${boostTier}`);
			if (kills > 0 || losses > 0) lineLabelParts.push(`${kills}杀/${losses}损`);
			links.push({
				from: sourceRoom,
				to: targetRoom,
				kind: 'garrison',
				orderId,
				boostTier,
				kills,
				losses,
				label: lineLabelParts.join(' · '),
			});
		}
	}

	// B. 任务单（missions：作战类 demolish/declaim/loot/purge/aid/stronghold-farm/reservation-clear + 物流类 shipment）
	const missionEntries = Array.isArray(memoryMissions)
		? memoryMissions.map((m, idx) => [String(m?.id ?? idx), m])
		: Object.entries(memoryMissions);
	for (const [key, m] of missionEntries) {
		if (!m || typeof m !== 'object') continue;
		if (m.cancelled === true || (typeof m.state === 'string' && TERMINAL_MISSION_STATES.has(m.state))) continue;

		const rawId = typeof m.id === 'string' && m.id ? m.id : key;
		const type = typeof m.type === 'string' && m.type ? m.type : 'purge';

		if (type === 'shipment') {
			const sourceRoom = isValidRoomName(m.sourceRoom) ? m.sourceRoom : isValidRoomName(m.spawnRoom) ? m.spawnRoom : null;
			const portalRoom = isValidRoomName(m.portalRoom) ? m.portalRoom : null;
			const targetRoom = isValidRoomName(m.targetRoom) ? m.targetRoom : isValidRoomName(m.room) ? m.room : null;
			const targetShard = typeof m.targetShard === 'string' && m.targetShard ? m.targetShard : null;
			const resourceType = typeof m.resourceType === 'string' && m.resourceType ? m.resourceType : 'energy';
			const amount = toFiniteNumber(m.amount, 0);
			const dispatchedAmount = toFiniteNumber(m.dispatchedAmount, 0);
			const dispatchedHaulerCount = Array.isArray(m.dispatchedHaulers)
				? m.dispatchedHaulers.length
				: toFiniteNumber(m.dispatchedHaulerCount, 0);
			const lostHaulerCount = Array.isArray(m.lostHaulers) ? m.lostHaulers.length : toFiniteNumber(m.lostHaulerCount, 0);
			const highLossWarning = lostHaulerCount >= 3 && dispatchedAmount < amount;

			if (sourceRoom) ensureRoomExists(sourceRoom);
			if (portalRoom) ensureRoomExists(portalRoom);
			if (targetRoom && (!targetShard || targetShard === shard)) ensureRoomExists(targetRoom);

			const orderId = `mission:${rawId}`;
			const destLabel = targetShard ? `${targetShard}/${targetRoom || '?'}` : targetRoom || portalRoom || '?';
			const summaryParts = [
				`已发 ${dispatchedAmount.toLocaleString('en-US')} / ${amount.toLocaleString('en-US')} ${resourceType}`,
				`在途 ${dispatchedHaulerCount} 车`,
			];
			if (lostHaulerCount > 0) summaryParts.push(`阵亡 ${lostHaulerCount} 车`);
			summaryParts.push(`去向 ${destLabel}`);
			if (highLossWarning) summaryParts.push('高损预警');

			orders.push({
				id: orderId,
				category: 'logistics',
				kind: 'shipment',
				title: `货运 ${resourceType} → ${destLabel}`,
				status: highLossWarning ? 'high-loss' : typeof m.state === 'string' && m.state ? m.state : 'active',
				severity: highLossWarning ? 'danger' : 'info',
				sourceRoom,
				portalRoom,
				targetRoom,
				targetShard,
				summaryText: summaryParts.join(' · '),
				meta: {
					missionId: rawId,
					resourceType,
					amount,
					dispatchedAmount,
					dispatchedHaulerCount,
					lostHaulerCount,
					portalDestRoom: typeof m.portalDestRoom === 'string' ? m.portalDestRoom : null,
					origin: typeof m.origin === 'string' ? m.origin : null,
					highLossWarning,
					updatedAt: toFiniteNumber(m.updatedAt, null),
				},
			});

			const destLocal = portalRoom || (targetRoom && (!targetShard || targetShard === shard) ? targetRoom : null);
			if (sourceRoom && destLocal && sourceRoom !== destLocal) {
				links.push({
					from: sourceRoom,
					to: destLocal,
					kind: 'shipment',
					orderId,
					resourceType,
					amount,
					dispatchedAmount,
					dispatchedHaulerCount,
					lostHaulerCount,
					targetShard,
					targetRoom,
					highLossWarning,
					label: `${resourceType} ${dispatchedAmount}/${amount}${highLossWarning ? ' · 高损' : ''}`,
				});
			}
			continue;
		}

		// 非 shipment 活跃任务（demolish / declaim / loot / purge / aid / stronghold-farm / reservation-clear）
		const sourceRoom = isValidRoomName(m.spawnRoom)
			? m.spawnRoom
			: isValidRoomName(m.sourceRoom)
				? m.sourceRoom
				: isValidRoomName(m.homeRoom)
					? m.homeRoom
					: null;
		const targetRoom = isValidRoomName(m.room) ? m.room : isValidRoomName(m.targetRoom) ? m.targetRoom : null;
		if (!targetRoom && !sourceRoom) continue;

		if (sourceRoom) ensureRoomExists(sourceRoom);
		if (targetRoom) ensureRoomExists(targetRoom);

		const holdReason = typeof m.holdReason === 'string' && m.holdReason ? m.holdReason : null;
		const holdReasonLabel = formatHoldReason(holdReason);
		const remainingHits = toFiniteNumber(m.remainingHits, null);
		const typeLabel = MISSION_TYPE_LABELS[type] || type;
		const orderId = `mission:${rawId}`;

		const summaryParts = [];
		if (sourceRoom && targetRoom) summaryParts.push(`${sourceRoom} → ${targetRoom}`);
		if (remainingHits !== null && remainingHits > 0) summaryParts.push(`剩余耐久 ${formatCompactInt(remainingHits)}`);
		if (typeof m.goal === 'string' && m.goal) summaryParts.push(m.goal === 'controller' ? '打通控制器' : m.goal === 'all' ? '全房拆除' : m.goal);
		if (holdReasonLabel) summaryParts.push(holdReasonLabel.includes('暂停') ? holdReasonLabel : `暂停(${holdReasonLabel})`);
		else if (m.state === 'waiting') summaryParts.push('等待中');
		else if (m.state === 'blocked') summaryParts.push('阻塞中');
		if (typeof m.requestedBy === 'string' && m.requestedBy) summaryParts.push(`来源 ${m.requestedBy}`);

		const isOffensive = type === 'demolish' || type === 'declaim' || type === 'purge' || type === 'stronghold-farm';
		const status = holdReason ? 'paused' : typeof m.state === 'string' && m.state ? m.state : 'active';
		const severity = holdReason ? 'warn' : isOffensive ? 'danger' : 'info';

		orders.push({
			id: orderId,
			category: 'combat',
			kind: type,
			title: `${typeLabel} ${targetRoom || sourceRoom}`,
			status,
			severity,
			sourceRoom,
			portalRoom: null,
			targetRoom,
			targetShard: null,
			summaryText: summaryParts.join(' · ') || `${typeLabel}进行中`,
			meta: {
				missionId: rawId,
				missionType: type,
				remainingHits,
				holdReason,
				holdReasonLabel,
				goal: typeof m.goal === 'string' ? m.goal : null,
				requestedBy: typeof m.requestedBy === 'string' ? m.requestedBy : null,
				updatedAt: toFiniteNumber(m.updatedAt, null),
			},
		});

		if (sourceRoom && targetRoom && sourceRoom !== targetRoom) {
			links.push({
				from: sourceRoom,
				to: targetRoom,
				kind: 'combat-mission',
				orderId,
				missionType: type,
				holdReason,
				label: holdReasonLabel ? `${typeLabel} · ${holdReasonLabel}` : typeLabel,
			});
		}
	}

	// C. 进攻计划（assault.plans）
	const assaultPlanEntries = Array.isArray(memoryAssault.plans)
		? memoryAssault.plans.map((p, idx) => [String(p?.id ?? idx), p])
		: memoryAssault.plans && typeof memoryAssault.plans === 'object'
			? Object.entries(memoryAssault.plans)
			: [];
	for (const [key, plan] of assaultPlanEntries) {
		if (!plan || typeof plan !== 'object') continue;
		if (plan.cancelled === true || plan.state === 'cancelled' || plan.state === 'ended') continue;
		const groups = normalizeAssaultGroups(plan.groups);
		if (groups.length > 0 && groups.every(g => Boolean(g.endedReason))) continue;

		const planId = plan.id ?? key;
		const targets = Array.isArray(plan.targets) ? plan.targets.filter(isValidRoomName) : [];
		const targetShard = typeof plan.targetShard === 'string' && plan.targetShard ? plan.targetShard : null;
		const isLocalTargets = !targetShard || targetShard === shard;
		const activeGroups = groups.filter(g => !g.endedReason);
		const displayGroups = activeGroups.length > 0 ? activeGroups : groups;

		const sourceRooms = [...new Set(displayGroups.map(g => g.sourceRoom).filter(Boolean))];
		const allTargets = [...new Set([...targets, ...displayGroups.map(g => g.target).filter(Boolean)])];
		if (sourceRooms.length === 0 && allTargets.length === 0) continue;

		for (const sr of sourceRooms) ensureRoomExists(sr);
		if (isLocalTargets) {
			for (const tr of allTargets) ensureRoomExists(tr);
		}

		const orderId = `assault:${planId}`;
		const totalWaves = displayGroups.reduce((sum, g) => sum + (g.wavesStarted || 0), 0);
		const formationsSummary = [...new Set(displayGroups.map(g => `${ASSAULT_FORMATION_LABELS[g.formation] || g.formation}/${ASSAULT_VARIANT_LABELS[g.variant] || g.variant}`))].join('、');
		const summaryParts = [];
		if (allTargets.length > 0) summaryParts.push(`目标 ${allTargets.join('→')}`);
		if (formationsSummary) summaryParts.push(formationsSummary);
		summaryParts.push(`${displayGroups.length} 组 · 已发 ${totalWaves} 波`);
		if (targetShard && targetShard !== shard) summaryParts.push(`目标镜面 ${targetShard}`);

		orders.push({
			id: orderId,
			category: 'combat',
			kind: 'assault',
			title: `进攻计划 #${planId}${allTargets[0] ? ` · ${allTargets[0]}` : ''}`,
			status: typeof plan.state === 'string' && plan.state ? plan.state : 'active',
			severity: 'danger',
			sourceRoom: sourceRooms[0] || null,
			portalRoom: null,
			targetRoom: allTargets[0] || null,
			targetShard,
			summaryText: summaryParts.join(' · '),
			meta: {
				planId,
				targets: allTargets,
				sourceRooms,
				groups: displayGroups,
				createdAt: toFiniteNumber(plan.createdAt, null),
				relay: typeof plan.relay === 'string' ? plan.relay : null,
			},
		});

		if (isLocalTargets) {
			const seenAssaultPairs = new Set();
			for (const g of displayGroups) {
				if (!g.sourceRoom) continue;
				const groupTargets = g.target ? [g.target] : targets;
				for (const tr of groupTargets) {
					if (!tr || tr === g.sourceRoom) continue;
					const pairKey = `${g.sourceRoom}->${tr}`;
					if (seenAssaultPairs.has(pairKey)) continue;
					seenAssaultPairs.add(pairKey);
					links.push({
						from: g.sourceRoom,
						to: tr,
						kind: 'combat-mission',
						orderId,
						missionType: 'assault',
						formation: g.formation,
						variant: g.variant,
						wavesStarted: g.wavesStarted,
						label: `进攻 #${planId} · ${ASSAULT_FORMATION_LABELS[g.formation] || g.formation}`,
					});
				}
			}
		}
	}

	// D. 跨镜面编队（squads）
	for (const [squadName, sq] of Object.entries(memorySquads)) {
		if (!sq || typeof sq !== 'object') continue;
		if (squadName.startsWith('routeGarrison:')) continue;

		const ia = sq.intershardArrival && typeof sq.intershardArrival === 'object' ? sq.intershardArrival : null;
		const compSummary = formatCompositionSummary(sq.composition);
		const spawnRoom = isValidRoomName(sq.spawnRoom) ? sq.spawnRoom : null;
		const targetPosRoom = extractRoomNameFromPos(sq.targetPos);
		if (!ia && !compSummary && !(spawnRoom && targetPosRoom)) continue;

		const parsedSquad = parseIntershardSquadMeta(squadName, sq);
		let sourceRoom = spawnRoom;
		let portalRoom = null;
		let targetRoom = null;

		if (parsedSquad.isArrival) {
			portalRoom = isValidRoomName(ia?.portalRoom) ? ia.portalRoom : null;
			targetRoom = isValidRoomName(ia?.room) ? ia.room : targetPosRoom || parsedSquad.remoteTargetRoom || null;
			if (!sourceRoom) sourceRoom = portalRoom;
		} else {
			portalRoom = targetPosRoom;
			targetRoom = null;
		}

		if (sourceRoom) ensureRoomExists(sourceRoom);
		if (portalRoom) ensureRoomExists(portalRoom);
		if (targetRoom) ensureRoomExists(targetRoom);

		const releasedCount = ia ? (Array.isArray(ia.released) ? ia.released.length : toFiniteNumber(ia.releasedCount, 0)) : null;
		const summaryParts = [];
		if (parsedSquad.isArrival) {
			if (portalRoom && targetRoom) summaryParts.push(`门房 ${portalRoom} → ${targetRoom}`);
			else if (targetRoom) summaryParts.push(`目标 ${targetRoom}`);
			if (releasedCount !== null) summaryParts.push(`已放行 ${releasedCount}`);
		} else {
			if (sourceRoom) summaryParts.push(`出兵 ${sourceRoom}`);
			if (portalRoom) summaryParts.push(`门房 ${portalRoom}`);
			if (parsedSquad.targetShard) {
				summaryParts.push(`支援 ${parsedSquad.targetShard}${parsedSquad.remoteTargetRoom ? '/' + parsedSquad.remoteTargetRoom : ''}`);
			}
		}
		if (compSummary) summaryParts.push(compSummary);

		const orderId = `squad:${squadName}`;
		const titleTarget = parsedSquad.isArrival
			? targetRoom || portalRoom || squadName
			: parsedSquad.targetShard
				? `${parsedSquad.targetShard}${parsedSquad.remoteTargetRoom ? '/' + parsedSquad.remoteTargetRoom : ''}`
				: portalRoom || sourceRoom || squadName;

		orders.push({
			id: orderId,
			category: 'combat',
			kind: 'intershard-squad',
			title: `${parsedSquad.roleLabel} · ${titleTarget}`,
			status: 'active',
			severity: 'info',
			sourceRoom,
			portalRoom,
			targetRoom,
			targetShard: parsedSquad.targetShard,
			summaryText: summaryParts.join(' · ') || squadName,
			meta: {
				squadName,
				isArrival: parsedSquad.isArrival,
				isSupport: parsedSquad.isSupport,
				remoteTargetRoom: parsedSquad.remoteTargetRoom,
				composition: sq.composition && typeof sq.composition === 'object' ? {...sq.composition} : {},
				rally: typeof ia?.rally === 'string' ? ia.rally : null,
				releasedCount,
			},
		});

		if (parsedSquad.isArrival && portalRoom && targetRoom && portalRoom !== targetRoom) {
			links.push({
				from: portalRoom,
				to: targetRoom,
				kind: 'intershard-support',
				orderId,
				squadName,
				label: `${parsedSquad.roleLabel} · ${targetRoom}`,
			});
		} else if (!parsedSquad.isArrival && sourceRoom && portalRoom && sourceRoom !== portalRoom) {
			links.push({
				from: sourceRoom,
				to: portalRoom,
				kind: 'intershard-support',
				orderId,
				squadName,
				targetShard: parsedSquad.targetShard,
				label: `${parsedSquad.roleLabel}${parsedSquad.targetShard ? ' → ' + parsedSquad.targetShard : ''}`,
			});
		}
	}

	// E. 活跃贸易路线（tradeRoutes）
	const tradeRouteEntries = Array.isArray(memoryTradeRoutes)
		? memoryTradeRoutes.map((r, idx) => [String(r?.id ?? idx), r])
		: Object.entries(memoryTradeRoutes);
	for (const [key, route] of tradeRouteEntries) {
		if (!route || typeof route !== 'object' || route.active === false) continue;
		const from = isValidRoomName(route.from) ? route.from : isValidRoomName(route.origin) ? route.origin : null;
		const to = isValidRoomName(route.to) ? route.to : isValidRoomName(route.target) ? route.target : null;
		if (!from || !to) continue;

		ensureRoomExists(from);
		ensureRoomExists(to);

		const routeId = typeof route.id === 'string' && route.id ? route.id : key;
		const resourceType = typeof route.resourceType === 'string' && route.resourceType ? route.resourceType : 'energy';
		const travel = toFiniteNumber(route.travel ?? route.travelLength, null);
		const amount = toFiniteNumber(route.amount, null);
		const orderId = `trade-route:${routeId}`;

		const summaryParts = [`${from} → ${to}`, resourceType];
		if (amount !== null && amount > 0) summaryParts.push(`定量 ${amount.toLocaleString('en-US')}`);
		if (travel !== null && travel > 0) summaryParts.push(`路程 ${travel} 格`);

		orders.push({
			id: orderId,
			category: 'logistics',
			kind: 'trade-route',
			title: `贸易路线 ${resourceType} (${from}→${to})`,
			status: 'active',
			severity: 'info',
			sourceRoom: from,
			portalRoom: null,
			targetRoom: to,
			targetShard: null,
			summaryText: summaryParts.join(' · '),
			meta: {
				routeId,
				resourceType,
				travel,
				amount,
				active: true,
			},
		});

		if (from !== to) {
			links.push({
				from,
				to,
				kind: 'trade-route',
				orderId,
				resourceType,
				travel,
				amount,
				label: `贸易 ${resourceType}`,
			});
		}
	}

	// F. 盟友请求（requests.defense & requests.trade，自动过滤过期请求）
	for (const [roomName, req] of Object.entries(memoryRequests.defense || {})) {
		if (!isValidRoomName(roomName) || !req || typeof req !== 'object') continue;
		if (isRequestExpired(req, gameTime)) continue;

		ensureRoomExists(roomName);
		const priority = toFiniteNumber(req.priority, 0);
		const timeout = toFiniteNumber(req.timeout, null);
		const remainingTicks = timeout !== null && gameTime > 0 ? Math.max(0, Math.round(timeout - gameTime)) : null;
		const orderId = `defense-req:${roomName}`;

		const summaryParts = [`优先级 ${priority}`];
		if (remainingTicks !== null) summaryParts.push(`剩余 ${remainingTicks} tick`);

		orders.push({
			id: orderId,
			category: 'logistics',
			kind: 'defense-request',
			title: `防御请求 ${roomName}`,
			status: 'active',
			severity: 'danger',
			sourceRoom: null,
			portalRoom: null,
			targetRoom: roomName,
			targetShard: null,
			summaryText: summaryParts.join(' · '),
			meta: {
				priority,
				lastSeen: toFiniteNumber(req.lastSeen, 0),
				timeout,
				remainingTicks,
			},
		});
	}

	for (const [resourceType, byRoom] of Object.entries(memoryRequests.trade || {})) {
		if (!byRoom || typeof byRoom !== 'object') continue;
		for (const [roomName, req] of Object.entries(byRoom)) {
			if (!isValidRoomName(roomName) || !req || typeof req !== 'object') continue;
			if (isRequestExpired(req, gameTime)) continue;

			ensureRoomExists(roomName);
			const amount = toFiniteNumber(req.amount, 0);
			const priority = toFiniteNumber(req.priority, 0);
			const timeout = toFiniteNumber(req.timeout, null);
			const remainingTicks = timeout !== null && gameTime > 0 ? Math.max(0, Math.round(timeout - gameTime)) : null;
			const orderId = `trade-req:${resourceType}:${roomName}`;

			const summaryParts = [`需求 ${amount.toLocaleString('en-US')} ${resourceType}`, `优先级 ${priority}`];
			if (remainingTicks !== null) summaryParts.push(`剩余 ${remainingTicks} tick`);

			orders.push({
				id: orderId,
				category: 'logistics',
				kind: 'trade-request',
				title: `资源请求 ${resourceType} · ${roomName}`,
				status: 'active',
				severity: 'info',
				sourceRoom: null,
				portalRoom: null,
				targetRoom: roomName,
				targetShard: null,
				summaryText: summaryParts.join(' · '),
				meta: {
					resourceType,
					amount,
					priority,
					lastSeen: toFiniteNumber(req.lastSeen, 0),
					timeout,
					remainingTicks,
				},
			});
		}
	}

	// 排序任务单：高危告警（高损货运、防御请求、活跃进攻/拆除）最前，其次驻防、普通货运、跨镜面编队、贸易与资源请求
	orders.sort((a, b) => {
		const rankDiff = getOrderSortRank(a) - getOrderSortRank(b);
		if (rankDiff !== 0) return rankDiff;
		const sevDiff = getSeverityRank(a.severity) - getSeverityRank(b.severity);
		if (sevDiff !== 0) return sevDiff;
		return a.id.localeCompare(b.id);
	});

	// 将任务单 ID 回填到关联房间（源房 / 门房 / 目标房 / 进攻多组端点）
	const attachOrderToRoom = (roomName, orderId) => {
		if (!roomName || !rooms[roomName]) return;
		const list = rooms[roomName].relatedOrderIds;
		if (!list.includes(orderId)) list.push(orderId);
	};
	for (const order of orders) {
		attachOrderToRoom(order.sourceRoom, order.id);
		attachOrderToRoom(order.portalRoom, order.id);
		const isLocalTarget =
			order.targetRoom &&
			((order.kind !== 'shipment' && order.kind !== 'assault') || !order.targetShard || order.targetShard === shard);
		if (isLocalTarget) {
			attachOrderToRoom(order.targetRoom, order.id);
		}
		if (order.kind === 'assault') {
			for (const sr of order.meta?.sourceRooms || []) attachOrderToRoom(sr, order.id);
			if (!order.targetShard || order.targetShard === shard) {
				for (const tr of order.meta?.targets || []) attachOrderToRoom(tr, order.id);
			}
		}
	}

	// 汇总任务单计数
	let garrisonOrdersCount = 0;
	let combatMissionsCount = 0;
	let intershardSquadsCount = 0;
	let shipmentOrdersCount = 0;
	let highLossShipmentsCount = 0;
	let tradeRoutesCount = 0;
	let defenseRequestsCount = 0;
	let tradeRequestsCount = 0;

	for (const order of orders) {
		if (order.kind === 'route-garrison') garrisonOrdersCount++;
		else if (order.kind === 'intershard-squad') intershardSquadsCount++;
		else if (order.kind === 'shipment') {
			shipmentOrdersCount++;
			if (order.meta?.highLossWarning) highLossShipmentsCount++;
		} else if (order.kind === 'trade-route') tradeRoutesCount++;
		else if (order.kind === 'defense-request') defenseRequestsCount++;
		else if (order.kind === 'trade-request') tradeRequestsCount++;
		else if (order.category === 'combat') combatMissionsCount++;
	}

	expansionCandidates.sort((a, b) => b.score - a.score || a.roomName.localeCompare(b.roomName));
	const topExpansionCandidates = expansionCandidates.slice(0, 12);

	const bounds = computeBounds(rooms);
	const lastEval = remoteHarvesting.lastEvaluation;

	const roomDetails = {};
	if (raw.roomDetails && typeof raw.roomDetails === 'object') {
		for (const [roomName, detail] of Object.entries(raw.roomDetails)) {
			if (!isValidRoomName(roomName) || !detail || typeof detail !== 'object') continue;
			if (typeof detail.terrain !== 'string' || detail.terrain.length !== 2500) continue;
			roomDetails[roomName] = {
				roomName: detail.roomName || roomName,
				shard: detail.shard || shard,
				fetchedAt: typeof detail.fetchedAt === 'string' ? detail.fetchedAt : fetchedAt,
				terrain: detail.terrain,
				objects: Array.isArray(detail.objects) ? detail.objects : [],
				stats: detail.stats && typeof detail.stats === 'object' ? detail.stats : null,
			};
		}
	}

	return {
		schema: SNAPSHOT_SCHEMA,
		meta: {
			shard,
			gameTime,
			fetchedAt,
			username,
			apiTarget,
			availableShards,
			bounds,
		},
		summary: {
			knownRooms: Object.keys(rooms).length,
			ownedRooms: ownedCount,
			activeRemotes: activeRemotesCount,
			drainingRemotes: drainingRemotesCount,
			retiredRemotes: retiredRemotesCount,
			attackedRooms: attackedRoomsCount,
			enemySquads: totalEnemySquads,
			invaderCores: invaderCoresCount,
			powerBanks: powerBanksCount,
			deposits: depositsCount,
			anomalyNavRooms: anomalyNavRoomsCount,
			garrisonOrders: garrisonOrdersCount,
			combatMissions: combatMissionsCount,
			intershardSquads: intershardSquadsCount,
			shipmentOrders: shipmentOrdersCount,
			highLossShipments: highLossShipmentsCount,
			tradeRoutes: tradeRoutesCount,
			defenseRequests: defenseRequestsCount,
			tradeRequests: tradeRequestsCount,
			expansionTarget,
			topExpansionCandidates,
			...(lastEval
				? {
						remoteBudget: {
							tick: toFiniteNumber(lastEval.tick, 0),
							cpuPerTickUsed: toFiniteNumber(lastEval.cpuPerTickUsed, 0),
							cpuBudgetPerTick: toFiniteNumber(lastEval.cpuBudgetPerTick, 0),
						},
					}
				: {}),
		},
		rooms,
		links,
		orders,
		roomDetails,
	};
}
