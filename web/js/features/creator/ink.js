import { INK_LIMITS } from '../../shared/card-studio/ink.js';
import { inkData } from '../card-studio/render/ink.js';
import { CARD_SIZE } from '../../shared/card-studio/model.js';

// Draw only the selected page's strokes; never rasterize the page, images or text.
export async function inkFile(strokes) {
  const canvas = document.createElement('canvas');
  const pad = INK_LIMITS.width + 2;
  canvas.width = CARD_SIZE.width + 2 * pad;
  canvas.height = CARD_SIZE.height + 2 * pad;
  const ctx = canvas.getContext('2d');
  ctx.translate(pad, pad);
  ctx.lineJoin = 'round';
  for (const stroke of strokes) {
    ctx.lineCap = stroke.tool === 'marker' ? 'square' : 'round';
    ctx.setLineDash(stroke.tool === 'pencil' ? [1.8, .75] : []);
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.globalAlpha = stroke.opacity / 100;
    ctx.stroke(new Path2D(inkData(stroke.points)));
  }
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw new Error('PNG');
  return new File([png], 'sticker.png', { type: 'image/png' });
}
