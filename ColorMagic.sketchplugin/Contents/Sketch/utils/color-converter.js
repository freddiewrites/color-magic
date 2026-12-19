/**
 * Color Converter Utility
 * Normalizes various color formats to Sketch's 8-character hex format (#rrggbbaa)
 */

/**
 * Converts a single hex digit to two digits
 * @param {string} hex - Single hex character
 * @returns {string} - Doubled hex character
 */
function expandHexDigit(hex) {
  return hex + hex;
}

/**
 * Converts a number (0-255) to a 2-character hex string
 * @param {number} num - Number to convert
 * @returns {string} - 2-character hex string
 */
function toHex(num) {
  const hex = Math.round(num).toString(16);
  return hex.length === 1 ? '0' + hex : hex;
}

/**
 * Normalizes any hex color format to #rrggbbaa
 * Supports: #rgb, #rgba, #rrggbb, #rrggbbaa
 * @param {string} hex - Hex color string
 * @returns {string|null} - Normalized hex or null if invalid
 */
function normalizeHex(hex) {
  if (!hex || typeof hex !== 'string') return null;

  // Remove # if present and trim whitespace
  let color = hex.trim();
  if (color.startsWith('#')) {
    color = color.substring(1);
  }

  // Validate hex characters
  if (!/^[0-9a-fA-F]+$/.test(color)) {
    return null;
  }

  let r, g, b, a;

  switch (color.length) {
    case 3: // #rgb
      r = expandHexDigit(color[0]);
      g = expandHexDigit(color[1]);
      b = expandHexDigit(color[2]);
      a = 'ff';
      break;
    case 4: // #rgba
      r = expandHexDigit(color[0]);
      g = expandHexDigit(color[1]);
      b = expandHexDigit(color[2]);
      a = expandHexDigit(color[3]);
      break;
    case 6: // #rrggbb
      r = color.substring(0, 2);
      g = color.substring(2, 4);
      b = color.substring(4, 6);
      a = 'ff';
      break;
    case 8: // #rrggbbaa
      r = color.substring(0, 2);
      g = color.substring(2, 4);
      b = color.substring(4, 6);
      a = color.substring(6, 8);
      break;
    default:
      return null;
  }

  return '#' + r.toLowerCase() + g.toLowerCase() + b.toLowerCase() + a.toLowerCase();
}

/**
 * Parses and converts rgba/rgb color to #rrggbbaa format
 * Supports: rgb(r, g, b), rgba(r, g, b, a)
 * @param {string} rgba - RGB(A) color string
 * @returns {string|null} - Hex color or null if invalid
 */
function rgbaToHex(rgba) {
  if (!rgba || typeof rgba !== 'string') return null;

  const trimmed = rgba.trim().toLowerCase();

  // Match rgb(r, g, b) or rgba(r, g, b, a)
  // Handles spaces around values and commas, and decimal values
  const match = trimmed.match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*(?:,\s*([\d.]+))?\s*\)$/);

  if (!match) return null;

  const r = Math.min(255, Math.max(0, parseFloat(match[1])));
  const g = Math.min(255, Math.max(0, parseFloat(match[2])));
  const b = Math.min(255, Math.max(0, parseFloat(match[3])));

  // Alpha defaults to 1 if not specified (rgb vs rgba)
  let a = 1;
  if (match[4] !== undefined) {
    a = parseFloat(match[4]);
    // Handle both 0-1 and 0-100 formats (assume 0-1 if <= 1, otherwise 0-100)
    if (a > 1) {
      a = a / 100;
    }
    a = Math.min(1, Math.max(0, a));
  }

  // Convert alpha from 0-1 to 0-255
  const alphaHex = toHex(Math.round(a * 255));

  return '#' + toHex(r) + toHex(g) + toHex(b) + alphaHex;
}

/**
 * Clamps a number to the [min, max] range
 * @param {number} value - Number to clamp
 * @param {number} min - Minimum bound
 * @param {number} max - Maximum bound
 * @returns {number} - Clamped value
 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

const OKLCH_NUMBER_PATTERN = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/;
const OKLCH_PERCENT_PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)%$/;
const OKLCH_HUE_PATTERN = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?)(deg|rad|grad|turn)?$/;

const GAMUT_EPSILON = 1e-7;
const GAMUT_MAP_JND = 0.02;
const GAMUT_MAP_EPSILON = 0.0001;

/**
 * Converts Oklab (L, a, b) to linear-light sRGB using CSS Color 4 matrices
 * @param {number} L - Lightness (0-1)
 * @param {number} a - Oklab a axis
 * @param {number} b - Oklab b axis
 * @returns {Array<number>} - [r, g, b] in linear sRGB
 */
function oklabToLinearSrgb(L, a, b) {
  const l_ = L + 0.3963377773761749 * a + 0.2158037573099136 * b;
  const m_ = L - 0.1055613458231591 * a - 0.0638541727715932 * b;
  const s_ = L - 0.0894841775298119 * a - 1.2914855480644037 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  return [
    +4.0767416360759574 * l - 3.3077115392580616 * m + 0.2309699031821044 * s,
    -1.2684379732850317 * l + 2.6097573492876887 * m - 0.3413193760026573 * s,
    -0.0041960761386756 * l - 0.7034186179359362 * m + 1.7076146940746117 * s
  ];
}

/**
 * Converts linear-light sRGB to Oklab (L, a, b)
 * @param {number} r - Linear red (0-1)
 * @param {number} g - Linear green (0-1)
 * @param {number} b - Linear blue (0-1)
 * @returns {Array<number>} - [L, a, b] in Oklab
 */
function linearSrgbToOklab(r, g, b) {
  const l = 0.4122214694707630 * r + 0.5363325372617348 * g + 0.0514459932675022 * b;
  const m = 0.2119034958178252 * r + 0.6806995506452344 * g + 0.1073969535369406 * b;
  const s = 0.0883024591900564 * r + 0.2817188391361215 * g + 0.6299787016738222 * b;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return [
    0.2104542683197843 * l_ + 0.7936177746539282 * m_ - 0.0040720429737126 * s_,
    1.9779985323991944 * l_ - 2.4285922418845005 * m_ + 0.4505937094853061 * s_,
    0.0259040424748481 * l_ + 0.7827717123819290 * m_ - 0.8086757548567771 * s_
  ];
}

/**
 * Checks whether a linear sRGB triplet is within the sRGB gamut
 * @param {Array<number>} rgb - [r, g, b] in linear sRGB
 * @returns {boolean} - True if all channels are within [0, 1] (within epsilon)
 */
function isInSrgbGamut(rgb) {
  return (
    rgb[0] >= -GAMUT_EPSILON && rgb[0] <= 1 + GAMUT_EPSILON &&
    rgb[1] >= -GAMUT_EPSILON && rgb[1] <= 1 + GAMUT_EPSILON &&
    rgb[2] >= -GAMUT_EPSILON && rgb[2] <= 1 + GAMUT_EPSILON
  );
}

/**
 * Clips linear sRGB channels to [0, 1]
 * @param {Array<number>} rgb - [r, g, b] in linear sRGB
 * @returns {Array<number>} - Clipped [r, g, b]
 */
function clipLinearSrgb(rgb) {
  return [
    clamp(rgb[0], 0, 1),
    clamp(rgb[1], 0, 1),
    clamp(rgb[2], 0, 1)
  ];
}

/**
 * Computes perceptual distance (DeltaEOK) between two Oklab colors
 * @param {Array<number>} lab1 - First [L, a, b]
 * @param {Array<number>} lab2 - Second [L, a, b]
 * @returns {number} - Euclidean distance in Oklab
 */
function deltaEOK(lab1, lab2) {
  const dL = lab1[0] - lab2[0];
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return Math.sqrt(dL * dL + da * da + db * db);
}

/**
 * Maps an OKLCH color into the sRGB gamut using the CSS Color 4 binary search
 * algorithm (reducing chroma while preserving lightness and hue)
 * @param {number} L - Lightness (0-1)
 * @param {number} C - Chroma (>= 0)
 * @param {number} hRad - Hue in radians
 * @returns {Array<number>} - Gamut-mapped [r, g, b] in linear sRGB [0, 1]
 */
function oklchToGamutMappedLinearSrgb(L, C, hRad) {
  if (L <= 0) return [0, 0, 0];
  if (L >= 1) return [1, 1, 1];

  const cosH = Math.cos(hRad);
  const sinH = Math.sin(hRad);

  const originA = C * cosH;
  const originB = C * sinH;
  const originLin = oklabToLinearSrgb(L, originA, originB);

  if (isInSrgbGamut(originLin)) {
    return clipLinearSrgb(originLin);
  }

  // If simple clipping is already within a Just Noticeable Difference, use it directly
  const originClipped = clipLinearSrgb(originLin);
  const originLab = [L, originA, originB];
  if (deltaEOK(linearSrgbToOklab(originClipped[0], originClipped[1], originClipped[2]), originLab) < GAMUT_MAP_JND) {
    return originClipped;
  }

  // Binary search on chroma to find the closest in-gamut color preserving L and h
  let min = 0;
  let max = Math.min(C, 0.5);
  let minInGamut = true;

  while (max - min > GAMUT_MAP_EPSILON) {
    const chroma = (min + max) / 2;
    const a = chroma * cosH;
    const b = chroma * sinH;
    const lin = oklabToLinearSrgb(L, a, b);

    if (minInGamut && isInSrgbGamut(lin)) {
      min = chroma;
      continue;
    }

    const clipped = clipLinearSrgb(lin);
    const E = deltaEOK(linearSrgbToOklab(clipped[0], clipped[1], clipped[2]), [L, a, b]);

    if (E < GAMUT_MAP_JND) {
      if (GAMUT_MAP_JND - E < GAMUT_MAP_EPSILON) {
        return clipped;
      }
      minInGamut = false;
      min = chroma;
    } else {
      max = chroma;
    }
  }

  return clipLinearSrgb(oklabToLinearSrgb(L, min * cosH, min * sinH));
}

/**
 * Applies the sRGB gamma transfer function to a linear channel value
 * @param {number} value - Linear channel value (0-1)
 * @returns {number} - Gamma-encoded sRGB value (0-1)
 */
function linearToSrgbChannel(value) {
  if (value <= 0.0031308) {
    return 12.92 * value;
  }
  return 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

/**
 * Parses an OKLCH lightness or alpha token (number, percentage, or 'none')
 * @param {string} token - Lowercase token string
 * @returns {number|null} - Normalized value in [0, 1], or null if invalid
 */
function parseUnitOrPercent(token) {
  if (token === 'none') return 0;

  const percentMatch = token.match(OKLCH_PERCENT_PATTERN);
  if (percentMatch) {
    const val = parseFloat(percentMatch[1]);
    return isFinite(val) ? clamp(val / 100, 0, 1) : null;
  }

  if (OKLCH_NUMBER_PATTERN.test(token)) {
    const val = parseFloat(token);
    return isFinite(val) ? clamp(val, 0, 1) : null;
  }

  return null;
}

/**
 * Parses an OKLCH chroma token (number, percentage where 100% = 0.4, or 'none')
 * @param {string} token - Lowercase token string
 * @returns {number|null} - Chroma value (>= 0), or null if invalid
 */
function parseOklchChroma(token) {
  if (token === 'none') return 0;

  const percentMatch = token.match(OKLCH_PERCENT_PATTERN);
  if (percentMatch) {
    const val = parseFloat(percentMatch[1]);
    return isFinite(val) ? Math.max(0, (val / 100) * 0.4) : null;
  }

  if (OKLCH_NUMBER_PATTERN.test(token)) {
    const val = parseFloat(token);
    return isFinite(val) ? Math.max(0, val) : null;
  }

  return null;
}

/**
 * Parses an OKLCH hue token (angle with deg/rad/grad/turn, unitless degrees, or 'none')
 * @param {string} token - Lowercase token string
 * @returns {number|null} - Hue angle in radians, or null if invalid
 */
function parseOklchHue(token) {
  if (token === 'none') return 0;

  const hueMatch = token.match(OKLCH_HUE_PATTERN);
  if (!hueMatch) return null;

  const val = parseFloat(hueMatch[1]);
  if (!isFinite(val)) return null;

  const unit = hueMatch[2] || 'deg';
  switch (unit) {
    case 'deg':
      return (val * Math.PI) / 180;
    case 'rad':
      return val;
    case 'grad':
      return (val * Math.PI) / 200;
    case 'turn':
      return val * 2 * Math.PI;
    default:
      return null;
  }
}

/**
 * Parses and converts a CSS Color 4 oklch() color to #rrggbbaa format
 * Supports: oklch(L C H), oklch(L C H / A) with numbers, percentages, angle units, and 'none'
 * Out-of-gamut colors are gamut-mapped to sRGB per CSS Color 4
 * @param {string} oklch - OKLCH color string
 * @returns {string|null} - Normalized #rrggbbaa hex or null if invalid
 */
function oklchToHex(oklch) {
  if (!oklch || typeof oklch !== 'string') return null;

  const trimmed = oklch.trim().toLowerCase();
  if (!trimmed.startsWith('oklch(') || !trimmed.endsWith(')')) {
    return null;
  }

  const inner = trimmed.slice(6, -1).trim();
  if (!inner) return null;

  const slashParts = inner.split('/');
  if (slashParts.length > 2) return null;

  const channelTokens = slashParts[0].trim().split(/\s+/);
  if (channelTokens.length !== 3) return null;

  const L = parseUnitOrPercent(channelTokens[0]);
  const C = parseOklchChroma(channelTokens[1]);
  const hRad = parseOklchHue(channelTokens[2]);

  if (L === null || C === null || hRad === null) {
    return null;
  }

  let alpha = 1;
  if (slashParts.length === 2) {
    const alphaToken = slashParts[1].trim();
    if (!alphaToken) return null;
    alpha = parseUnitOrPercent(alphaToken);
    if (alpha === null) return null;
  }

  const linearRgb = oklchToGamutMappedLinearSrgb(L, C, hRad);
  const r = clamp(linearToSrgbChannel(linearRgb[0]), 0, 1) * 255;
  const g = clamp(linearToSrgbChannel(linearRgb[1]), 0, 1) * 255;
  const b = clamp(linearToSrgbChannel(linearRgb[2]), 0, 1) * 255;
  const alphaHex = toHex(Math.round(alpha * 255));

  return '#' + toHex(r) + toHex(g) + toHex(b) + alphaHex;
}

/**
 * Attempts to parse any color format and return normalized hex
 * @param {string} colorValue - Color string in any supported format
 * @returns {string|null} - Normalized #rrggbbaa hex or null if invalid
 */
function parseColor(colorValue) {
  if (!colorValue || typeof colorValue !== 'string') return null;

  const trimmed = colorValue.trim().toLowerCase();

  // Try hex formats first
  if (trimmed.startsWith('#') || /^[0-9a-f]{3,8}$/i.test(trimmed)) {
    const hex = normalizeHex(trimmed);
    if (hex) return hex;
  }

  // Try rgb/rgba format
  if (trimmed.startsWith('rgb')) {
    const hex = rgbaToHex(trimmed);
    if (hex) return hex;
  }

  // Try oklch format
  if (trimmed.startsWith('oklch(')) {
    const hex = oklchToHex(trimmed);
    if (hex) return hex;
  }

  return null;
}

/**
 * Checks if a string is a valid color value
 * @param {string} value - String to check
 * @returns {boolean} - True if valid color
 */
function isValidColor(value) {
  return parseColor(value) !== null;
}

module.exports = {
  normalizeHex,
  rgbaToHex,
  oklchToHex,
  parseColor,
  isValidColor
};
