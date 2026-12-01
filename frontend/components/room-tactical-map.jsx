import {useEffect, useRef} from 'react';
import {evaluateRoomAlertState} from '../lib/selectors.js';

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function RoomTacticalMap({room, size = 84}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !room) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cell = w / 50;
    const seed = hashStr(`${room.shard || ''}:${room.name || ''}`);
    const state = evaluateRoomAlertState(room);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, w, h);

    // Subtle sector grid
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let i = 10; i < 50; i += 10) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(w, i * cell);
      ctx.stroke();
    }

    const cx = 20 + (seed % 10);
    const cy = 20 + ((seed >>> 4) % 10);

    // Rampart defense ring if room has fortifications
    if ((room.rampartCount || 0) > 0 || (room.constructedWallCount || 0) > 0) {
      ctx.strokeStyle = state.hasHostiles ? 'rgba(244,63,94,0.55)' : 'rgba(16,185,129,0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect((cx - 8) * cell, (cy - 8) * cell, 16 * cell, 16 * cell);
      ctx.fillStyle = 'rgba(16,185,129,0.06)';
      ctx.fillRect((cx - 8) * cell, (cy - 8) * cell, 16 * cell, 16 * cell);
    }

    // Sources
    const sourceCount = Math.min(2, room.sources || 0);
    for (let i = 0; i < sourceCount; i++) {
      const sx = i === 0 ? 11 + (seed % 6) : 33 + ((seed >>> 3) % 6);
      const sy = i === 0 ? 12 + ((seed >>> 6) % 6) : 34 + ((seed >>> 9) % 6);
      ctx.beginPath();
      ctx.arc(sx * cell, sy * cell, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#facc15';
      ctx.fill();
    }

    // Spawns & storage/terminal cluster
    const spawnCount = Math.min(3, room.spawns?.length || 0);
    for (let i = 0; i < spawnCount; i++) {
      ctx.beginPath();
      ctx.arc((cx - 2 + i * 2) * cell, (cy - 2) * cell, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
    }
    if ((room.storageEnergy || 0) > 0 || (room.structures?.storage || 0) > 0) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect((cx - 1) * cell, (cy + 1) * cell, 4, 4);
    }

    // Towers
    const towers = Math.min(6, room.towerCount || 0);
    for (let i = 0; i < towers; i++) {
      const ang = (i / Math.max(1, towers)) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc((cx + Math.cos(ang) * 5) * cell, (cy + Math.sin(ang) * 5) * cell, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = '#60a5fa';
      ctx.fill();
    }

    // Own creeps count indicator dots
    const ownCreeps = Math.min(8, room.creeps || 0);
    for (let i = 0; i < ownCreeps; i++) {
      const ang = ((i + 0.5) / Math.max(1, ownCreeps)) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc((cx + Math.cos(ang) * 9) * cell, (cy + Math.sin(ang) * 9) * cell, 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#10b981';
      ctx.fill();
    }

    // Hostiles
    const hostiles = Math.min(6, room.hostileCreeps || 0);
    for (let i = 0; i < hostiles; i++) {
      const hx = 14 + i * 4;
      const hy = 39;
      ctx.beginPath();
      ctx.arc(hx * cell, hy * cell, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244,63,94,0.24)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx * cell, hy * cell, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
    }

    // Incoming nukes target ring
    if ((room.incomingNukes?.count || 0) > 0) {
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx * cell, cy * cell, 11 * cell, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [room]);

  return (
    <div
      className="relative shrink-0 overflow-hidden rounded-lg border border-border bg-[#070a10]"
      style={{width: size, height: size}}
    >
      <canvas ref={canvasRef} width={size * 2} height={size * 2} className="block size-full" />
      <span className="absolute bottom-1 left-1 rounded border border-white/15 bg-slate-950/85 px-1 py-0.5 font-mono text-[10px] font-bold text-slate-100">
        RCL{room?.rcl ?? 0}
      </span>
    </div>
  );
}
