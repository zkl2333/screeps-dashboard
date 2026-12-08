const SVG_OPEN_TAG_RE = /<svg\b([^>]*)>/i;
const WIDTH_ATTR_RE = /(?:^|\s)width\s*=/i;
const HEIGHT_ATTR_RE = /(?:^|\s)height\s*=/i;
const VIEWBOX_ATTR_RE = /\bviewBox\s*=\s*(['"])\s*([^'"]+)\s*\1/i;

function parseViewBoxDimensions(attrs) {
  const match = VIEWBOX_ATTR_RE.exec(attrs);
  if (!match) return null;
  const parts = match[2].trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4) return null;
  const [, , w, h] = parts;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
  return {
    width: String(parts[2]),
    height: String(parts[3]),
  };
}

export function ensureSvgDimensions(svgText, {defaultWidth = null, defaultHeight = null} = {}) {
  if (typeof svgText !== 'string' || !svgText) return svgText;
  const match = SVG_OPEN_TAG_RE.exec(svgText);
  if (!match) return svgText;

  const fullTag = match[0];
  const attrs = match[1] || '';
  const hasWidth = WIDTH_ATTR_RE.test(attrs);
  const hasHeight = HEIGHT_ATTR_RE.test(attrs);
  if (hasWidth && hasHeight) return svgText;

  const viewBoxDims = parseViewBoxDimensions(attrs);
  const widthVal = viewBoxDims?.width ?? (defaultWidth != null ? String(defaultWidth) : null);
  const heightVal = viewBoxDims?.height ?? (defaultHeight != null ? String(defaultHeight) : null);

  const additions = [];
  if (!hasWidth && widthVal) additions.push(`width="${widthVal}"`);
  if (!hasHeight && heightVal) additions.push(`height="${heightVal}"`);
  if (additions.length === 0) return svgText;

  const selfClosing = fullTag.endsWith('/>');
  const trimmedAttrs = selfClosing ? attrs.replace(/\/\s*$/, '').trimEnd() : attrs;
  const suffix = selfClosing ? '/>' : '>';
  const nextTag = `<svg${trimmedAttrs} ${additions.join(' ')}${suffix}`;

  return `${svgText.slice(0, match.index)}${nextTag}${svgText.slice(match.index + fullTag.length)}`;
}
