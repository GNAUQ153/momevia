import assert from 'node:assert/strict';

// Check the rendered text against its nearest opaque surface, including menu hover.
export async function assertTextContrast(locator, { checkFill = false } = {}) {
  const results = await locator.evaluateAll((nodes, checkFill) => {
    const ctx = globalThis.document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const luminance = (color) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b]
        .map((value) => value / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    };
    const surfaceColor = (node) => {
      while (node && globalThis.getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)')
        node = node.parentElement;
      return node ? globalThis.getComputedStyle(node).backgroundColor : 'white';
    };
    const contrast = (foreground, background) => {
      const [low, high] = [foreground, background].map(luminance).sort((a, b) => a - b);
      return (high + 0.05) / (low + 0.05);
    };
    return nodes.map((node) => {
      const foreground = globalThis.getComputedStyle(node).color;
      const background = surfaceColor(node);
      return {
        text: node.innerText,
        foreground,
        background,
        ratio: contrast(foreground, background),
        fillRatio: checkFill ? contrast(background, surfaceColor(node.parentElement)) : null,
      };
    });
  }, checkFill);
  assert(results.length > 0);
  for (const result of results) {
    assert(result.ratio >= 4.5, JSON.stringify(result));
    if (checkFill) assert(result.fillRatio >= 3, JSON.stringify(result));
  }
}
