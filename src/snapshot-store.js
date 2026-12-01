import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {DatabaseSync} from 'node:sqlite';

export class SnapshotStore {
  constructor(path) {
    if (path !== ':memory:') mkdirSync(dirname(path), {recursive: true});
    this.path = path;
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
      PRAGMA synchronous = NORMAL;
      CREATE TABLE IF NOT EXISTS room_snapshots (
        collected_at TEXT NOT NULL,
        game_time INTEGER NOT NULL,
        shard TEXT NOT NULL,
        room_name TEXT NOT NULL,
        rcl INTEGER NOT NULL,
        progress_percent REAL NOT NULL,
        energy_available INTEGER NOT NULL,
        energy_capacity INTEGER NOT NULL,
        stored_energy INTEGER NOT NULL,
        creeps INTEGER NOT NULL,
        hostile_creeps INTEGER NOT NULL,
        construction_sites INTEGER NOT NULL,
        energy_harvested INTEGER NOT NULL,
        energy_construction INTEGER NOT NULL,
        PRIMARY KEY (collected_at, shard, room_name)
      );
      CREATE INDEX IF NOT EXISTS room_snapshots_lookup
        ON room_snapshots (shard, room_name, collected_at DESC);
    `);
    this.insertRoom = this.db.prepare(`
      INSERT OR REPLACE INTO room_snapshots VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
  }

  saveOverview(overview) {
    for (const room of overview.rooms) {
      this.insertRoom.run(
        overview.collectedAt,
        overview.gameTime,
        room.shard,
        room.name,
        room.rcl,
        room.progressPercent,
        room.energyAvailable,
        room.energyCapacity,
        room.storedEnergy,
        room.creeps,
        room.hostileCreeps,
        room.constructionSites,
        room.officialStats?.energyHarvested || 0,
        room.officialStats?.energyConstruction || 0,
      );
    }
  }

  getRoomHistory(roomName, shard, limit = 288) {
    return this.db.prepare(`
      SELECT
        collected_at AS collectedAt,
        game_time AS gameTime,
        rcl,
        progress_percent AS progressPercent,
        energy_available AS energyAvailable,
        energy_capacity AS energyCapacity,
        stored_energy AS storedEnergy,
        creeps,
        hostile_creeps AS hostileCreeps,
        construction_sites AS constructionSites,
        energy_harvested AS energyHarvested,
        energy_construction AS energyConstruction
      FROM room_snapshots
      WHERE room_name = ? AND shard = ?
      ORDER BY collected_at DESC
      LIMIT ?
    `).all(roomName, shard, Math.max(1, Math.min(5000, Number(limit) || 288)))
      .reverse()
      .map(row => ({...row}));
  }

  close() {
    this.db.close();
  }
}
