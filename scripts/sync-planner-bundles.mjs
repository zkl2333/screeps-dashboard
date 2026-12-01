import {existsSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DASHBOARD_ROOT = resolve(__dirname, '..');
const OUTPUT_DIR = resolve(DASHBOARD_ROOT, 'src/planner/bundles');
const TARGETS = ['official', 'season11'];

function parseArgs(argv) {
  let botDir = process.env.SCREEPS_BOT_DIR || '';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--bot-dir' && argv[i + 1]) {
      botDir = argv[++i];
    }
  }
  return {botDir};
}

function resolveBotDir(explicitDir) {
  const candidates = [
    explicitDir,
    resolve(DASHBOARD_ROOT, '../screeps-bot'),
    resolve(DASHBOARD_ROOT, '../../screeps-bot'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    const abs = resolve(candidate);
    if (
      existsSync(resolve(abs, 'src/room/planner/room-plan-generator.ts'))
      && existsSync(resolve(abs, 'node_modules/esbuild/lib/main.js'))
    ) {
      return abs;
    }
  }

  throw new Error(
    `未找到 screeps-bot 仓库或 esbuild 依赖（已搜索：${candidates.join(', ')}）。可通过 --bot-dir 或 SCREEPS_BOT_DIR 指定。`,
  );
}

const VIRTUAL_ENTRY = [
  `export {default as RoomPlanGenerator} from './src/room/planner/room-plan-generator.ts';`,
  `export {default as RoomPlan} from './src/room/planner/room-plan.ts';`,
  `export {default as hivemind} from './src/hivemind.ts';`,
  `export {default as settings} from './src/settings-manager.ts';`,
  `export {default as container} from './src/utils/container.ts';`,
  `export {default as RoomStatus} from './src/room/room-status.ts';`,
  `export {default as SegmentedMemory} from './src/utils/persistence/segmented-memory.ts';`,
  `export {getRoomIntel} from './src/room-intel.ts';`,
  `export {pickPreferredVariation, ROOM_PLANNER_VERSION} from './src/room/planner/room-plan-policy.ts';`,
  `export {validateExternalRoomPlan} from './src/room/planner/external-room-plan-policy.ts';`,
  `export {COVER_RAMPART_LOCATION} from './src/room/planner/cover-rampart-policy.ts';`,
  `export {BACKLINE_RAMPART_LOCATION, BACKLINE_ROAD_LOCATION} from './src/room/planner/backline-rampart-policy.ts';`,
  `export {w3n16StripmineFixture} from './src/room/planner/fixtures/w3n16-stripmine.ts';`,
].join('\n');

async function main() {
  const {botDir: explicitBotDir} = parseArgs(process.argv.slice(2));
  const botDir = resolveBotDir(explicitBotDir);
  const esbuildUrl = pathToFileURL(resolve(botDir, 'node_modules/esbuild/lib/main.js')).href;
  const {build} = await import(esbuildUrl);

  await mkdir(OUTPUT_DIR, {recursive: true});

  for (const target of TARGETS) {
    const result = await build({
      stdin: {
        contents: VIRTUAL_ENTRY,
        resolveDir: botDir,
        loader: 'ts',
      },
      bundle: true,
      write: false,
      platform: 'node',
      format: 'esm',
      target: 'node22',
      tsconfig: resolve(botDir, 'tsconfig.test.json'),
      alias: {
        'config/profiles/active': resolve(botDir, `src/config/profiles/${target}.ts`),
      },
      define: {
        __SCREEPS_BUILD_TARGET__: JSON.stringify(target),
      },
      banner: {
        js: `// Auto-generated standalone planner bundle (${target}). Do not edit manually.`,
      },
    });

    const outPath = resolve(OUTPUT_DIR, `${target}.mjs`);
    await writeFile(outPath, result.outputFiles[0].text, 'utf8');
    console.log(`Generated ${outPath} (${result.outputFiles[0].text.length} bytes)`);
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
