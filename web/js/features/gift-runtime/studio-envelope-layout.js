import { applyLayout, fitCanvasText } from './renderer.js';
import { STUDIO_ENVELOPE_BOX } from '../../shared/canvas/studio-envelope-art.js';

const [authoredX, authoredY, authoredWidth] = STUDIO_ENVELOPE_BOX;

export function createStudioPocket(envelope) {
  const art = envelope.querySelector('.gift-stationery-studio');
  const overlay = art.cloneNode(false);
  overlay.removeAttribute('class');
  overlay.classList.add('gift-studio-envelope-foreground');
  overlay.append(art.querySelector('.gift-stationery-studio-pocket').cloneNode());
  return overlay;
}

export function layoutStudioEnvelope({ stage, bodyViewport, bodyCanvas, nodes, size, height, envelope, lifts, pocket, atmosphere }) {
  const width = stage.clientWidth;
  const desktop = width >= 600;
  const artWidth = Math.min(728, width * (desktop ? .94 : .90), (height - (desktop ? 138 : 164)) * 600 / 560);
  const artHeight = artWidth * 560 / 600;
  const scale = artWidth / authoredWidth;
  const artX = (width - artWidth) / 2;
  const artY = desktop ? Math.max(92, height - artHeight - 71) : Math.max(70, (height - artHeight) * .49);
  const paperBottom = artY + artHeight * 534 / 560;
  const actionY = desktop ? Math.min(paperBottom + 49, height - 54) : paperBottom + 25;
  const bodyHeight = Math.max(height, actionY + (desktop ? 52 : 88));
  const fit = Math.min(1, height / bodyHeight);
  stage.style.height = stage.style.minHeight = height + 'px';
  bodyViewport.style.height = height + 'px';
  bodyViewport.style.overflowY = '';
  // Keep the complete envelope and its actions inside a short landscape frame.
  Object.assign(bodyCanvas.style, { width: width + 'px', height: bodyHeight + 'px',
    left: (width * (1 - fit) / (2 * fit)) + 'px', zoom: String(fit) });

  const place = (model, node, box) => applyLayout(node, { ...model, layout: { ...model.layout, ...box } }, size);
  // Fit the source frame while preserving offsets and rotations authored on Canvas.
  const frame = ({ layout }) => ({
    x: artX + (layout.x - authoredX) * scale, y: artY + (layout.y - authoredY) * scale,
    width: layout.width * scale, height: layout.height * scale,
  });
  for (const {model,node} of [...nodes, ...lifts]) {
    const {layout,props} = model;
    if (model.id === envelope.model.id || props.stationeryItem) {
      place(model,node,frame(model));
      if (props.stationeryItem === 'card') {
        for (const copy of node.querySelectorAll('.gift-stationery-item-object .gift-runtime-text')) {
          copy.dataset.studioFont ??= copy.style.fontSize;
          copy.style.fontSize = copy.dataset.studioFont;
          fitCanvasText(copy, copy.clientHeight, 5);
        }
      }
    } else if (model.type === 'text' && layout.y < authoredY) {
      const fontScale = desktop ? 1.25 : Math.min(1, width / size.width);
      const w = Math.min(width - 16, layout.width * fontScale);
      const y = (desktop ? 4 : 10) + (layout.y - 92) * (desktop ? .79 : .74);
      place(model,node,{x: (width - w) / 2 + (layout.x + layout.width / 2 - size.width / 2) * fontScale, y, width: w, height: layout.height * fontScale});
      node.style.fontSize = (props.fontSize * fontScale) + 'px';
      node.style.height = 'auto';
      node.style.minHeight = '0';
      if (props.fitBox) fitCanvasText(node, layout.height * fontScale);
    } else if (model.type === 'button' && layout.y > 550) {
      const close = layout.y > 625;
      const left = layout.x + layout.width / 2 - size.width / 2;
      const w = Math.min(width - 16, close ? 174 : 190);
      const x = (width - w) / 2 + left + (desktop && close ? 194 : 0);
      place(model,node,{ x, y: actionY + (close && !desktop ? 41 : 0) + (layout.y - (close ? 652 : 588)) * .4, width:w, height:close ? 40 : 44 });
    } else if (atmosphere && model.type === 'image' && model.accessibility.decorative) {
      const s = width / size.width, w = layout.width * s, h = layout.height * s;
      place(model,node,{
        x:(layout.x + layout.width / 2) / size.width * width - w/2,
        y:(layout.y + layout.height / 2) / size.height * height - h/2,
        width:w,height:h,
      });
    } else {
      const s = desktop && model.type === 'image' && model.accessibility.decorative ? 1.65 : Math.min(1, width / size.width);
      const w = layout.width * s;
      place(model,node,{
        x:(layout.x + layout.width / 2) / size.width * width - w / 2,
        y:layout.y / size.height * height,
        width:w,height:layout.height * s,
      });
    }
  }
  place(envelope.model, pocket, frame(envelope.model));
}
