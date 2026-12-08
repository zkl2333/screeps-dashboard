/**
 * 零依赖 Screeps 50×50 地形 PNG 编码器（纯原生 node:zlib）。
 */

import {deflateSync} from 'node:zlib';
import {TERRAIN_STRING_LENGTH} from '../screeps-routing.js';

export const TERRAIN_TILE_SIZE = 50;
export {TERRAIN_STRING_LENGTH};

export const TERRAIN_PALETTE = Object.freeze({
  wall: Object.freeze([0x00, 0x00, 0x00]),
  swamp: Object.freeze([0x23, 0x29, 0x17]),
  plain: Object.freeze([0x2b, 0x2b, 0x2b]),
});

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC32_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lengthBuf = Buffer.alloc(4);
  lengthBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(computeCrc32(crcInput), 0);

  return Buffer.concat([lengthBuf, typeBuf, data, crcBuf]);
}

export function encodeTerrainToPng(terrainStr) {
  if (typeof terrainStr !== 'string' || terrainStr.length !== TERRAIN_STRING_LENGTH) {
    throw new Error(
      `地形编码必须为 ${TERRAIN_STRING_LENGTH} 字符字符串，当前：${typeof terrainStr === 'string' ? terrainStr.length : typeof terrainStr}`,
    );
  }

  const width = TERRAIN_TILE_SIZE;
  const height = TERRAIN_TILE_SIZE;
  const stride = 1 + width * 3;
  const raw = Buffer.allocUnsafe(height * stride);

  const wallRgb = TERRAIN_PALETTE.wall;
  const swampRgb = TERRAIN_PALETTE.swamp;
  const plainRgb = TERRAIN_PALETTE.plain;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0;
    const terrainRowOffset = y * width;

    for (let x = 0; x < width; x++) {
      const code = terrainStr.charCodeAt(terrainRowOffset + x) - 48;
      let rgb;
      if (code === 1 || code === 3) {
        rgb = wallRgb;
      } else if (code === 2) {
        rgb = swampRgb;
      } else if (code === 0) {
        rgb = plainRgb;
      } else {
        throw new Error(`地形编码第 ${terrainRowOffset + x} 位存在非法字符：${JSON.stringify(terrainStr[terrainRowOffset + x])}`);
      }

      const pixelOffset = rowOffset + 1 + x * 3;
      raw[pixelOffset] = rgb[0];
      raw[pixelOffset + 1] = rgb[1];
      raw[pixelOffset + 2] = rgb[2];
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw, {level: 9});

  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}
