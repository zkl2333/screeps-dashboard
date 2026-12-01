/**
 * 离线运行房间规划器所需的最小 Screeps Runtime Shim（纯原生 JS，零外部依赖）。
 *
 * 覆盖范围：
 * - RoomPosition / Room.Terrain / PathFinder.CostMatrix / PathFinder.search（单房 A*）
 * - 规划器、评分器与 room-intel 用到的 Screeps 常量表
 * - 遗留源码调用的最小 `_` 兼容层（确定性实现）
 * - Game / Memory / RawMemory / RoomVisual / console.logUnsafe
 */

export const TERRAIN_MASK_WALL_VALUE = 1;
export const TERRAIN_MASK_SWAMP_VALUE = 2;

const SCREEPS_CONSTANTS = {
	OK: 0,
	ERR_NOT_OWNER: -1,
	ERR_NO_PATH: -2,
	ERR_NAME_EXISTS: -3,
	ERR_BUSY: -4,
	ERR_NOT_FOUND: -5,
	ERR_NOT_ENOUGH_ENERGY: -6,
	ERR_INVALID_TARGET: -7,
	ERR_FULL: -8,
	ERR_NOT_IN_RANGE: -9,
	ERR_INVALID_ARGS: -10,
	ERR_TIRED: -11,
	ERR_NO_BODYPART: -12,
	ERR_RCL_NOT_ENOUGH: -14,
	ERR_GCL_NOT_ENOUGH: -15,

	TOP: 1,
	TOP_RIGHT: 2,
	RIGHT: 3,
	BOTTOM_RIGHT: 4,
	BOTTOM: 5,
	BOTTOM_LEFT: 6,
	LEFT: 7,
	TOP_LEFT: 8,

	TERRAIN_MASK_WALL: TERRAIN_MASK_WALL_VALUE,
	TERRAIN_MASK_SWAMP: TERRAIN_MASK_SWAMP_VALUE,
	TERRAIN_MASK_LAVA: 4,

	FIND_EXIT_TOP: 1,
	FIND_EXIT_RIGHT: 3,
	FIND_EXIT_BOTTOM: 5,
	FIND_EXIT_LEFT: 7,
	FIND_EXIT: 10,
	FIND_CREEPS: 101,
	FIND_MY_CREEPS: 102,
	FIND_HOSTILE_CREEPS: 103,
	FIND_SOURCES_ACTIVE: 104,
	FIND_SOURCES: 105,
	FIND_DROPPED_RESOURCES: 106,
	FIND_STRUCTURES: 107,
	FIND_MY_STRUCTURES: 108,
	FIND_HOSTILE_STRUCTURES: 109,
	FIND_FLAGS: 110,
	FIND_CONSTRUCTION_SITES: 111,
	FIND_MY_SPAWNS: 112,
	FIND_HOSTILE_SPAWNS: 113,
	FIND_MY_CONSTRUCTION_SITES: 114,
	FIND_HOSTILE_CONSTRUCTION_SITES: 115,
	FIND_MINERALS: 116,
	FIND_NUKES: 117,
	FIND_TOMBSTONES: 118,
	FIND_POWER_CREEPS: 119,
	FIND_MY_POWER_CREEPS: 120,
	FIND_HOSTILE_POWER_CREEPS: 121,
	FIND_DEPOSITS: 122,
	FIND_RUINS: 123,

	LOOK_CREEPS: 'creep',
	LOOK_ENERGY: 'energy',
	LOOK_RESOURCES: 'resource',
	LOOK_SOURCES: 'source',
	LOOK_MINERALS: 'mineral',
	LOOK_DEPOSITS: 'deposit',
	LOOK_STRUCTURES: 'structure',
	LOOK_FLAGS: 'flag',
	LOOK_CONSTRUCTION_SITES: 'constructionSite',
	LOOK_NUKES: 'nuke',
	LOOK_TERRAIN: 'terrain',
	LOOK_TOMBSTONES: 'tombstone',
	LOOK_POWER_CREEPS: 'powerCreep',
	LOOK_RUINS: 'ruin',

	EVENT_OBJECT_DESTROYED: 2,
	EFFECT_COLLAPSE_TIMER: 1002,

	MOVE: 'move',
	WORK: 'work',
	CARRY: 'carry',
	ATTACK: 'attack',
	RANGED_ATTACK: 'ranged_attack',
	TOUGH: 'tough',
	HEAL: 'heal',
	CLAIM: 'claim',

	BODYPART_COST: {
		move: 50,
		work: 100,
		attack: 80,
		carry: 50,
		heal: 250,
		ranged_attack: 150,
		tough: 10,
		claim: 600,
	},

	STRUCTURE_SPAWN: 'spawn',
	STRUCTURE_EXTENSION: 'extension',
	STRUCTURE_ROAD: 'road',
	STRUCTURE_WALL: 'constructedWall',
	STRUCTURE_RAMPART: 'rampart',
	STRUCTURE_KEEPER_LAIR: 'keeperLair',
	STRUCTURE_PORTAL: 'portal',
	STRUCTURE_CONTROLLER: 'controller',
	STRUCTURE_LINK: 'link',
	STRUCTURE_STORAGE: 'storage',
	STRUCTURE_TOWER: 'tower',
	STRUCTURE_OBSERVER: 'observer',
	STRUCTURE_POWER_BANK: 'powerBank',
	STRUCTURE_POWER_SPAWN: 'powerSpawn',
	STRUCTURE_EXTRACTOR: 'extractor',
	STRUCTURE_LAB: 'lab',
	STRUCTURE_TERMINAL: 'terminal',
	STRUCTURE_CONTAINER: 'container',
	STRUCTURE_NUKER: 'nuker',
	STRUCTURE_FACTORY: 'factory',
	STRUCTURE_INVADER_CORE: 'invaderCore',

	OBSTACLE_OBJECT_TYPES: [
		'spawn',
		'creep',
		'powerCreep',
		'source',
		'mineral',
		'deposit',
		'controller',
		'constructedWall',
		'extension',
		'link',
		'storage',
		'tower',
		'observer',
		'powerSpawn',
		'powerBank',
		'lab',
		'terminal',
		'nuker',
		'factory',
		'invaderCore',
	],

	CONTROLLER_STRUCTURES: {
		spawn: {0: 0, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: 3},
		extension: {0: 0, 1: 0, 2: 5, 3: 10, 4: 20, 5: 30, 6: 40, 7: 50, 8: 60},
		link: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 2, 6: 3, 7: 4, 8: 6},
		road: {0: 2500, 1: 2500, 2: 2500, 3: 2500, 4: 2500, 5: 2500, 6: 2500, 7: 2500, 8: 2500},
		constructedWall: {0: 0, 1: 0, 2: 2500, 3: 2500, 4: 2500, 5: 2500, 6: 2500, 7: 2500, 8: 2500},
		rampart: {0: 0, 1: 0, 2: 2500, 3: 2500, 4: 2500, 5: 2500, 6: 2500, 7: 2500, 8: 2500},
		storage: {0: 0, 1: 0, 2: 0, 3: 0, 4: 1, 5: 1, 6: 1, 7: 1, 8: 1},
		tower: {0: 0, 1: 0, 2: 0, 3: 1, 4: 1, 5: 2, 6: 2, 7: 3, 8: 6},
		observer: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 1},
		powerSpawn: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 1},
		extractor: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 1, 7: 1, 8: 1},
		terminal: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 1, 7: 1, 8: 1},
		lab: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 3, 7: 6, 8: 10},
		container: {0: 5, 1: 5, 2: 5, 3: 5, 4: 5, 5: 5, 6: 5, 7: 5, 8: 5},
		nuker: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 1},
		factory: {0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 1, 8: 1},
	},

	RAMPART_DECAY_AMOUNT: 300,
	RAMPART_DECAY_TIME: 100,
	CONTAINER_DECAY: 5000,
	CONTAINER_DECAY_TIME: 100,
	CONTAINER_DECAY_TIME_OWNED: 500,
	ROAD_DECAY_AMOUNT: 100,
	ROAD_DECAY_TIME: 1000,
	CONSTRUCTION_COST_ROAD_SWAMP_RATIO: 5,
	CONSTRUCTION_COST_ROAD_WALL_RATIO: 150,

	TOWER_OPTIMAL_RANGE: 5,
	TOWER_FALLOFF_RANGE: 20,
	TOWER_FALLOFF: 0.75,
	TOWER_POWER_ATTACK: 600,
	TOWER_POWER_HEAL: 400,
	TOWER_POWER_REPAIR: 800,

	CONTROLLER_RESERVE_MAX: 5000,
	CREEP_LIFE_TIME: 1500,
	CREEP_CLAIM_LIFE_TIME: 600,
	CREEP_SPAWN_TIME: 3,
	MAX_CREEP_SIZE: 50,
	CARRY_CAPACITY: 50,
	HARVEST_POWER: 2,
	ATTACK_POWER: 30,
	RANGED_ATTACK_POWER: 10,
	HEAL_POWER: 12,
	DISMANTLE_POWER: 50,
	LINK_CAPACITY: 800,
	LINK_COOLDOWN: 1,
	LINK_LOSS_RATIO: 0.03,
	SOURCE_ENERGY_CAPACITY: 3000,
	SOURCE_ENERGY_NEUTRAL_CAPACITY: 1500,
	SOURCE_ENERGY_KEEPER_CAPACITY: 4000,
	LAB_BOOST_MINERAL: 30,
	LAB_BOOST_ENERGY: 20,
	ENERGY_REGEN_TIME: 300,
	SAFE_MODE_COST: 1000,
	POWER_BANK_CAPACITY_MAX: 2_000_000,

	PWR_GENERATE_OPS: 1,
	PWR_OPERATE_SPAWN: 2,
	PWR_OPERATE_TOWER: 3,
	PWR_OPERATE_STORAGE: 4,
	PWR_OPERATE_LAB: 5,
	PWR_OPERATE_EXTENSION: 6,
	PWR_OPERATE_OBSERVER: 7,
	PWR_OPERATE_TERMINAL: 8,
	PWR_DISRUPT_SPAWN: 9,
	PWR_DISRUPT_TURRET: 10,
	PWR_DISRUPT_TOWER: 10,
	PWR_DISRUPT_SOURCE: 11,
	PWR_SHIELD: 12,
	PWR_REGEN_SOURCE: 13,
	PWR_REGEN_MINERAL: 14,
	PWR_DISRUPT_TERMINAL: 15,
	PWR_OPERATE_POWER: 16,
	PWR_FORTIFY: 17,
	PWR_OPERATE_CONTROLLER: 18,
	PWR_OPERATE_FACTORY: 19,

	POWER_INFO: {
		3: {effect: [1.1, 1.2, 1.3, 1.4, 1.5]},
		10: {effect: [0.9, 0.8, 0.7, 0.6, 0.5]},
	},

	RESOURCE_ENERGY: 'energy',
	RESOURCE_POWER: 'power',
	RESOURCE_OPS: 'ops',
	RESOURCE_THORIUM: 'T',
	RESOURCE_HYDROGEN: 'H',
	RESOURCE_OXYGEN: 'O',
	RESOURCE_UTRIUM: 'U',
	RESOURCE_LEMERGIUM: 'L',
	RESOURCE_KEANIUM: 'K',
	RESOURCE_ZYNTHIUM: 'Z',
	RESOURCE_CATALYST: 'X',
	RESOURCE_GHODIUM: 'G',
	RESOURCE_HYDROXIDE: 'OH',
	RESOURCE_OXIDANT: 'OH',
	RESOURCE_ZYNTHIUM_KEANITE: 'ZK',
	RESOURCE_UTRIUM_LEMERGITE: 'UL',
	RESOURCE_LEMERGIUM_HYDRIDE: 'LH',
	RESOURCE_GHODIUM_OXIDE: 'GO',
	RESOURCE_GHODIUM_HYDRIDE: 'GH',
	RESOURCE_GHODIUM_ACID: 'GH2O',
	RESOURCE_CATALYZED_GHODIUM_ACID: 'XGH2O',
	RESOURCE_SILICON: 'silicon',
	RESOURCE_METAL: 'metal',
	RESOURCE_BIOMASS: 'biomass',
	RESOURCE_MIST: 'mist',
	RESOURCE_COMPOSITE: 'composite',
	RESOURCE_CRYSTAL: 'crystal',
	RESOURCE_LIQUID: 'liquid',
	RESOURCE_WIRE: 'wire',
	RESOURCE_SWITCH: 'switch',
	RESOURCE_TRANSISTOR: 'transistor',
	RESOURCE_MICROCHIP: 'microchip',
	RESOURCE_CIRCUIT: 'circuit',
	RESOURCE_DEVICE: 'device',
	RESOURCE_CELL: 'cell',
	RESOURCE_PHLEGM: 'phlegm',
	RESOURCE_TISSUE: 'tissue',
	RESOURCE_MUSCLE: 'muscle',
	RESOURCE_ORGANOID: 'organoid',
	RESOURCE_ORGANISM: 'organism',
	RESOURCE_ALLOY: 'alloy',
	RESOURCE_TUBE: 'tube',
	RESOURCE_FIXTURES: 'fixtures',
	RESOURCE_FRAME: 'frame',
	RESOURCE_HYDRAULICS: 'hydraulics',
	RESOURCE_MACHINE: 'machine',
	RESOURCE_CONDENSATE: 'condensate',
	RESOURCE_CONCENTRATE: 'concentrate',
	RESOURCE_EXTRACT: 'extract',
	RESOURCE_SPIRIT: 'spirit',
	RESOURCE_EMANATION: 'emanation',
	RESOURCE_ESSENCE: 'essence',
};

export class SimRoomPosition {
	constructor(x, y, roomName) {
		this.x = Number(x);
		this.y = Number(y);
		this.roomName = String(roomName);
	}

	getRangeTo(firstArg, secondArg) {
		let tx;
		let ty;
		let targetRoom = this.roomName;
		if (typeof firstArg === 'number') {
			tx = firstArg;
			ty = secondArg;
		} else if (firstArg && typeof firstArg === 'object') {
			const target = firstArg.pos ?? firstArg;
			tx = target.x;
			ty = target.y;
			if (target.roomName) targetRoom = target.roomName;
		} else {
			return Infinity;
		}
		if (targetRoom !== this.roomName) return Infinity;
		return Math.max(Math.abs(this.x - tx), Math.abs(this.y - ty));
	}

	isEqualTo(firstArg, secondArg) {
		return this.getRangeTo(firstArg, secondArg) === 0;
	}

	isNearTo(firstArg, secondArg) {
		return this.getRangeTo(firstArg, secondArg) <= 1;
	}

	inRangeTo(firstArg, secondArg, thirdArg) {
		if (typeof firstArg === 'number') {
			return this.getRangeTo(firstArg, secondArg) <= thirdArg;
		}
		return this.getRangeTo(firstArg) <= secondArg;
	}

	getDirectionTo(firstArg, secondArg) {
		let tx;
		let ty;
		if (typeof firstArg === 'number') {
			tx = firstArg;
			ty = secondArg;
		} else {
			const target = firstArg.pos ?? firstArg;
			tx = target.x;
			ty = target.y;
		}
		const dx = tx - this.x;
		const dy = ty - this.y;
		if (dx === 0 && dy < 0) return 1;
		if (dx > 0 && dy < 0) return 2;
		if (dx > 0 && dy === 0) return 3;
		if (dx > 0 && dy > 0) return 4;
		if (dx === 0 && dy > 0) return 5;
		if (dx < 0 && dy > 0) return 6;
		if (dx < 0 && dy === 0) return 7;
		if (dx < 0 && dy < 0) return 8;
		return 0;
	}

	toString() {
		return `[room ${this.roomName} pos ${this.x},${this.y}]`;
	}
}

export class SimCostMatrix {
	constructor() {
		this._bits = new Uint8Array(2500);
	}

	set(x, y, val) {
		if (x < 0 || x >= 50 || y < 0 || y >= 50) return;
		this._bits[x * 50 + y] = Math.min(Math.max(0, Math.floor(val)), 255);
	}

	get(x, y) {
		if (x < 0 || x >= 50 || y < 0 || y >= 50) return 0;
		return this._bits[x * 50 + y];
	}

	clone() {
		const copy = new SimCostMatrix();
		copy._bits.set(this._bits);
		return copy;
	}

	serialize() {
		return Array.from(new Uint32Array(this._bits.buffer));
	}

	static deserialize(val) {
		const matrix = new SimCostMatrix();
		matrix._bits = new Uint8Array(new Uint32Array(val).buffer);
		return matrix;
	}
}

const NEIGHBORS = [
	[0, -1],
	[1, -1],
	[1, 0],
	[1, 1],
	[0, 1],
	[-1, 1],
	[-1, 0],
	[-1, -1],
];

class MinHeap {
	constructor() {
		this.items = [];
	}

	get size() {
		return this.items.length;
	}

	push(node) {
		const items = this.items;
		items.push(node);
		let idx = items.length - 1;
		while (idx > 0) {
			const parent = (idx - 1) >> 1;
			if (items[parent].f <= items[idx].f) break;
			const tmp = items[parent];
			items[parent] = items[idx];
			items[idx] = tmp;
			idx = parent;
		}
	}

	pop() {
		const items = this.items;
		if (items.length === 0) return null;
		const top = items[0];
		const last = items.pop();
		if (items.length > 0) {
			items[0] = last;
			let idx = 0;
			const len = items.length;
			while (true) {
				const left = (idx << 1) + 1;
				const right = left + 1;
				let smallest = idx;
				if (left < len && items[left].f < items[smallest].f) smallest = left;
				if (right < len && items[right].f < items[smallest].f) smallest = right;
				if (smallest === idx) break;
				const tmp = items[idx];
				items[idx] = items[smallest];
				items[smallest] = tmp;
				idx = smallest;
			}
		}
		return top;
	}
}

function normalizeGoals(goal, roomName) {
	const rawList = Array.isArray(goal) ? goal : [goal];
	const goals = [];
	for (const entry of rawList) {
		if (!entry) continue;
		if (entry.pos) {
			if (entry.pos.roomName && entry.pos.roomName !== roomName) continue;
			goals.push({x: entry.pos.x, y: entry.pos.y, range: Math.max(0, entry.range ?? 0)});
		} else if (typeof entry.x === 'number' && typeof entry.y === 'number') {
			if (entry.roomName && entry.roomName !== roomName) continue;
			goals.push({x: entry.x, y: entry.y, range: 0});
		}
	}
	return goals;
}

function minGoalDistance(x, y, goals) {
	let best = Infinity;
	for (let i = 0; i < goals.length; i++) {
		const g = goals[i];
		const d = Math.max(Math.abs(x - g.x), Math.abs(y - g.y)) - g.range;
		if (d <= 0) return 0;
		if (d < best) best = d;
	}
	return best;
}

/**
 * 与 Screeps 官方单房 PathFinder.search 语义对齐的 A* 寻路。
 * - costMatrix 值 0 时回落地形（墙不可走，沼泽 swampCost，平原 plainCost）
 * - costMatrix 值 1..254 覆盖地形代价（允许自然墙上设隧道代价，如 30）
 * - costMatrix 值 255 不可通行
 * - 起点格本身始终可扩展，返回路径不含起点、含终点
 */
export function createPathFinder(getTerrain) {
	return {
		CostMatrix: SimCostMatrix,
		use() {},
		search(origin, goal, opts = {}) {
			if (!origin || typeof origin.x !== 'number' || typeof origin.y !== 'number') {
				return {path: [], ops: 0, cost: 0, incomplete: true};
			}

			const roomName = origin.roomName;
			const goals = normalizeGoals(goal, roomName);
			if (goals.length === 0) {
				return {path: [], ops: 0, cost: 0, incomplete: true};
			}

			if (minGoalDistance(origin.x, origin.y, goals) === 0) {
				return {path: [], ops: 0, cost: 0, incomplete: false};
			}

			let costMatrix = null;
			if (typeof opts.roomCallback === 'function') {
				const cbResult = opts.roomCallback(roomName);
				if (cbResult === false) {
					return {path: [], ops: 0, cost: 0, incomplete: true};
				}
				if (cbResult) costMatrix = cbResult;
			}

			const terrain = getTerrain(roomName);
			const plainCost = opts.plainCost ?? 1;
			const swampCost = opts.swampCost ?? 5;
			const heuristicWeight = opts.heuristicWeight ?? 1.2;
			const maxOps = opts.maxOps ?? 20000;

			const gScore = new Float64Array(2500);
			gScore.fill(Infinity);
			const parent = new Int16Array(2500);
			parent.fill(-1);
			const closed = new Uint8Array(2500);

			const startIdx = origin.y * 50 + origin.x;
			gScore[startIdx] = 0;

			const open = new MinHeap();
			const startH = minGoalDistance(origin.x, origin.y, goals);
			open.push({idx: startIdx, g: 0, f: startH * heuristicWeight});

			let ops = 0;
			let bestIdx = startIdx;
			let bestH = startH;

			while (open.size > 0 && ops < maxOps) {
				const current = open.pop();
				const cIdx = current.idx;
				if (closed[cIdx]) continue;
				closed[cIdx] = 1;
				ops++;

				const cx = cIdx % 50;
				const cy = (cIdx - cx) / 50;
				const hHere = minGoalDistance(cx, cy, goals);

				if (hHere === 0) {
					const path = [];
					let trace = cIdx;
					while (trace !== startIdx && trace !== -1) {
						const tx = trace % 50;
						const ty = (trace - tx) / 50;
						path.push(new SimRoomPosition(tx, ty, roomName));
						trace = parent[trace];
					}
					path.reverse();
					return {path, ops, cost: gScore[cIdx], incomplete: false};
				}

				if (hHere < bestH) {
					bestH = hHere;
					bestIdx = cIdx;
				}

				const currentG = gScore[cIdx];
				for (let n = 0; n < 8; n++) {
					const nx = cx + NEIGHBORS[n][0];
					const ny = cy + NEIGHBORS[n][1];
					if (nx < 0 || nx >= 50 || ny < 0 || ny >= 50) continue;

					const nIdx = ny * 50 + nx;
					if (closed[nIdx]) continue;

					let stepCost;
					const matrixVal = costMatrix ? costMatrix.get(nx, ny) : 0;
					if (matrixVal >= 255) continue;
					if (matrixVal > 0) {
						stepCost = matrixVal;
					} else {
						const mask = terrain.get(nx, ny);
						if (mask === TERRAIN_MASK_WALL_VALUE) continue;
						stepCost = mask === TERRAIN_MASK_SWAMP_VALUE ? swampCost : plainCost;
					}

					const tentativeG = currentG + stepCost;
					if (tentativeG < gScore[nIdx]) {
						gScore[nIdx] = tentativeG;
						parent[nIdx] = cIdx;
						const nh = minGoalDistance(nx, ny, goals);
						open.push({idx: nIdx, g: tentativeG, f: tentativeG + nh * heuristicWeight});
					}
				}
			}

			// 不可达时返回距目标最近的局部路径并标记 incomplete=true。
			const partial = [];
			let trace = bestIdx;
			while (trace !== startIdx && trace !== -1) {
				const tx = trace % 50;
				const ty = (trace - tx) / 50;
				partial.push(new SimRoomPosition(tx, ty, roomName));
				trace = parent[trace];
			}
			partial.reverse();
			return {path: partial, ops, cost: gScore[bestIdx] === Infinity ? 0 : gScore[bestIdx], incomplete: true};
		},
	};
}

function toIteratee(iteratee, thisArg) {
	if (typeof iteratee === 'function') {
		return thisArg !== undefined ? (v, k, c) => iteratee.call(thisArg, v, k, c) : iteratee;
	}
	if (typeof iteratee === 'string') {
		return item => (item == null ? undefined : item[iteratee]);
	}
	return value => value;
}

/**
 * 供遗留 src/ 源码运行的确定性最小 `_` 兼容层（纯原生 JS 实现）。
 */
export function createLodashCompat() {
	return {
		each(collection, iteratee, thisArg) {
			if (!collection) return collection;
			const fn = toIteratee(iteratee, thisArg);
			if (Array.isArray(collection)) {
				for (let i = 0; i < collection.length; i++) {
					if (fn(collection[i], i, collection) === false) break;
				}
				return collection;
			}
			for (const key of Object.keys(collection)) {
				if (fn(collection[key], key, collection) === false) break;
			}
			return collection;
		},

		map(collection, iteratee, thisArg) {
			if (!collection) return [];
			const fn = toIteratee(iteratee, thisArg);
			if (Array.isArray(collection)) {
				return collection.map((v, i) => fn(v, i, collection));
			}
			return Object.keys(collection).map(key => fn(collection[key], key, collection));
		},

		mapValues(object, iteratee, thisArg) {
			const result = {};
			if (!object) return result;
			const fn = toIteratee(iteratee, thisArg);
			for (const key of Object.keys(object)) {
				result[key] = fn(object[key], key, object);
			}
			return result;
		},

		filter(collection, predicate, thisArg) {
			if (!collection) return [];
			const fn = toIteratee(predicate, thisArg);
			if (Array.isArray(collection)) {
				return collection.filter((v, i) => Boolean(fn(v, i, collection)));
			}
			const result = [];
			for (const key of Object.keys(collection)) {
				if (fn(collection[key], key, collection)) result.push(collection[key]);
			}
			return result;
		},

		keys(object) {
			return object ? Object.keys(object) : [];
		},

		values(object) {
			if (!object) return [];
			return Array.isArray(object) ? [...object] : Object.values(object);
		},

		size(collection) {
			if (!collection) return 0;
			if (Array.isArray(collection) || typeof collection === 'string') return collection.length;
			return Object.keys(collection).length;
		},

		first(array) {
			return Array.isArray(array) && array.length > 0 ? array[0] : undefined;
		},

		last(array) {
			return Array.isArray(array) && array.length > 0 ? array[array.length - 1] : undefined;
		},

		slice(array, start = 0, end) {
			if (!Array.isArray(array)) return [];
			return array.slice(start, end);
		},

		range(start, end, step) {
			let s = start;
			let e = end;
			if (e === undefined) {
				e = s;
				s = 0;
			}
			const st = step ?? (s <= e ? 1 : -1);
			if (st === 0) return [];
			const result = [];
			if (st > 0) {
				for (let v = s; v < e; v += st) result.push(v);
			} else {
				for (let v = s; v > e; v += st) result.push(v);
			}
			return result;
		},

		sum(collection, iteratee) {
			if (!collection) return 0;
			const items = Array.isArray(collection) ? collection : Object.values(collection);
			const fn = iteratee ? toIteratee(iteratee) : v => v;
			let total = 0;
			for (let i = 0; i < items.length; i++) {
				const n = Number(fn(items[i], i, collection));
				if (!Number.isNaN(n)) total += n;
			}
			return total;
		},

		min(collection, iteratee) {
			if (!collection) return Infinity;
			const items = Array.isArray(collection) ? collection : Object.values(collection);
			if (items.length === 0) return Infinity;
			const fn = toIteratee(iteratee);
			let best = items[0];
			let bestVal = fn(best, 0, collection);
			for (let i = 1; i < items.length; i++) {
				const val = fn(items[i], i, collection);
				if (val < bestVal) {
					best = items[i];
					bestVal = val;
				}
			}
			return best;
		},

		max(collection, iteratee) {
			if (!collection) return -Infinity;
			const items = Array.isArray(collection) ? collection : Object.values(collection);
			if (items.length === 0) return -Infinity;
			const fn = toIteratee(iteratee);
			let best = items[0];
			let bestVal = fn(best, 0, collection);
			for (let i = 1; i < items.length; i++) {
				const val = fn(items[i], i, collection);
				if (val > bestVal) {
					best = items[i];
					bestVal = val;
				}
			}
			return best;
		},

		// 离线模拟保持确定性，固定取首元素。
		sample(collection) {
			if (!collection) return undefined;
			const items = Array.isArray(collection) ? collection : Object.values(collection);
			return items.length > 0 ? items[0] : undefined;
		},

		contains(collection, value) {
			if (!collection) return false;
			if (Array.isArray(collection)) return collection.includes(value);
			return Object.values(collection).includes(value);
		},

		escape(str) {
			return String(str ?? '')
				.replaceAll('&', '&amp;')
				.replaceAll('<', '&lt;')
				.replaceAll('>', '&gt;')
				.replaceAll('"', '&quot;')
				.replaceAll("'", '&#39;');
		},

		groupBy(collection, iteratee) {
			const result = {};
			if (!collection) return result;
			const fn = toIteratee(iteratee);
			const items = Array.isArray(collection) ? collection : Object.values(collection);
			for (let i = 0; i < items.length; i++) {
				const key = String(fn(items[i], i, collection));
				if (!result[key]) result[key] = [];
				result[key].push(items[i]);
			}
			return result;
		},

		sortByOrder(collection, iteratees, orders = []) {
			if (!collection) return [];
			const items = Array.isArray(collection) ? [...collection] : Object.values(collection);
			const fns = (Array.isArray(iteratees) ? iteratees : [iteratees]).map(it => toIteratee(it));
			return items.sort((a, b) => {
				for (let i = 0; i < fns.length; i++) {
					const av = fns[i](a);
					const bv = fns[i](b);
					if (av === bv) continue;
					const desc = orders[i] === 'desc' || orders[i] === false;
					if (av < bv) return desc ? 1 : -1;
					return desc ? -1 : 1;
				}
				return 0;
			});
		},

		round(number, precision = 0) {
			const factor = 10 ** precision;
			return Math.round(number * factor) / factor;
		},
	};
}

class SimRoomVisual {
	constructor(roomName) {
		this.roomName = roomName;
	}
	text() {
		return this;
	}
	rect() {
		return this;
	}
	circle() {
		return this;
	}
	line() {
		return this;
	}
	poly() {
		return this;
	}
}

/**
 * 安装完整的 Screeps 离线全局环境，并返回地形注册表与日志缓冲区句柄。
 */
export function installScreepsRuntimeShim({shardName = 'shard2', buildTarget = 'official', verbose = false} = {}) {
	const terrainByRoom = new Map();
	const capturedLogs = [];

	class SimRoomTerrain {
		constructor(roomName) {
			this.roomName = roomName;
			this._buffer = terrainByRoom.get(roomName) ?? new Uint8Array(2500);
		}

		get(x, y) {
			if (x < 0 || x >= 50 || y < 0 || y >= 50) return TERRAIN_MASK_WALL_VALUE;
			return this._buffer[y * 50 + x];
		}

		getRawBuffer(dest) {
			if (dest) {
				dest.set(this._buffer);
				return dest;
			}
			return new Uint8Array(this._buffer);
		}
	}

	const getTerrain = roomName => new SimRoomTerrain(roomName);
	const pathFinder = createPathFinder(getTerrain);

	const g = globalThis;
	Object.assign(g, SCREEPS_CONSTANTS);
	g.__SCREEPS_BUILD_TARGET__ = buildTarget;
	g.RoomPosition = SimRoomPosition;
	g.Room = {Terrain: SimRoomTerrain};
	g.Structure = class SimStructure {};
	g.RoomVisual = SimRoomVisual;
	g.PathFinder = pathFinder;
	g._ = createLodashCompat();
	g.Memory = {
		rooms: {},
		hivemind: {
			process: {},
			maxScoutDistance: 7,
		},
		logger: {
			channelSettings: {},
		},
		strategy: {
			roomList: {},
		},
	};
	g.RawMemory = {
		segments: {},
		setActiveSegments() {},
	};
	g.Game = {
		time: 10_000,
		shard: {name: shardName},
		rooms: {},
		myRooms: [],
		creeps: {},
		spawns: {},
		structures: {},
		constructionSites: {},
		cpu: {
			bucket: 10_000,
			limit: 100,
			tickLimit: 500,
			unlocked: true,
			getUsed: () => 0,
		},
		map: {
			getRoomTerrain: roomName => getTerrain(roomName),
		},
		notify() {},
	};

	// 捕获规划器日志，避免污染 --json 标准输出。
	console.logUnsafe = (...args) => {
		const plain = args
			.map(String)
			.join(' ')
			.replace(/<[^>]+>/g, '');
		capturedLogs.push(plain);
		if (verbose) {
			process.stderr.write(plain + '\n');
		}
	};

	return {
		setRoomTerrain(roomName, terrainMasks) {
			if (!(terrainMasks instanceof Uint8Array) || terrainMasks.length !== 2500) {
				throw new Error(`房间 ${roomName} 地形数组长度必须为 2500`);
			}
			terrainByRoom.set(roomName, terrainMasks);
		},
		getCapturedLogs() {
			return capturedLogs;
		},
	};
}
