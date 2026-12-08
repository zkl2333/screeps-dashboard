import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ensureSvgDimensions} from '../src/svg-dimensions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREEPS_IMAGES_DIR = path.resolve(__dirname, '../node_modules/@screeps/renderer-metadata/images');

test('ensureSvgDimensions fills missing width/height from viewBox while preserving existing dimensions', () => {
  const fromViewBox = ensureSvgDimensions('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32.73 40.5"><path d="M0 0"/></svg>');
  assert.match(fromViewBox, /<svg[^>]*\bwidth="32\.73"/);
  assert.match(fromViewBox, /<svg[^>]*\bheight="40\.5"/);

  const partialWidth = ensureSvgDimensions('<svg width="64" viewBox="0 0 64 32"></svg>');
  assert.match(partialWidth, /\bwidth="64"/);
  assert.match(partialWidth, /\bheight="32"/);
  assert.equal((partialWidth.match(/\bwidth=/g) || []).length, 1);

  const alreadyComplete = '<svg width="100" height="100" viewBox="0 0 50 50"></svg>';
  assert.equal(ensureSvgDimensions(alreadyComplete), alreadyComplete);

  const selfClosingFallback = ensureSvgDimensions('<svg xmlns="http://www.w3.org/2000/svg"/>', {
    defaultWidth: 128,
    defaultHeight: 128,
  });
  assert.equal(selfClosingFallback, '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"/>');
});

test('all official @screeps/renderer-metadata SVG files have valid width and height after ensureSvgDimensions', () => {
  const files = fs.readdirSync(SCREEPS_IMAGES_DIR).filter(f => f.endsWith('.svg')).sort();
  assert.ok(files.length >= 100);

  let fixedCount = 0;
  for (const file of files) {
    const raw = fs.readFileSync(path.join(SCREEPS_IMAGES_DIR, file), 'utf8');
    const rawTag = raw.match(/<svg[^>]*>/i)?.[0] || '';
    if (!/\bwidth\s*=/.test(rawTag) || !/\bheight\s*=/.test(rawTag)) {
      fixedCount++;
    }
    const normalized = ensureSvgDimensions(raw);
    const outTag = normalized.match(/<svg[^>]*>/i)?.[0] || '';
    const wMatch = outTag.match(/\bwidth\s*=\s*['"]([^'"]+)['"]/i);
    const hMatch = outTag.match(/\bheight\s*=\s*['"]([^'"]+)['"]/i);
    assert.ok(wMatch && parseFloat(wMatch[1]) > 0, `${file} missing valid width after normalization`);
    assert.ok(hMatch && parseFloat(hMatch[1]) > 0, `${file} missing valid height after normalization`);
  }
  assert.ok(fixedCount >= 37, `Expected at least 37 SVGs fixed, saw ${fixedCount}`);
});
