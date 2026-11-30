import { posterCover } from './poster-cover.js';

// Momevia Originals · 2026-11-23. Coordinates describe the editable portrait,
// not a second cover image. Cover variants crop the same pinned layers.
import { ORIGINAL_IDS } from './originals-data.js';

export const REFRESH_21 = Object.freeze({
  afterglow: { wave:1, object:'train-window', open:['Mở chốt cửa','Open the window latch'], reply:['Mặt sau tấm vé','The back of your ticket'], light:'Horizon, left → right; wooden sill', material:'glass / wood / ticket', wish:[38,355,314,390], response:[32,256,326,438], crop:185 },
  'tiny-celebration': { wave:1, object:'drawer', open:['Chạm tai kéo','Pull the ribbon tab'], reply:['Nhãn dưới đáy hộp','A note under the drawer'], light:'Upper left; kraft tabletop', material:'kraft / woven ribbon', wish:[39,195,312,478], response:[46,270,298,420], crop:210 },
  'winter-wishes-2026': { wave:1, object:'snow-globe', open:['Chạm đế cầu tuyết','Touch the wooden base'], reply:['Thẻ ở chân quả cầu','The tag at the base'], light:'Upper left on glass; warm window inside; wooden base', material:'glass / snow / walnut', wish:[56,265,278,426], response:[30,285,330,414], crop:155 },
  polaroid: { wave:1, object:'camera', open:['Chạm đầu dải ảnh','Touch the photo strip'], reply:['Viết lên mặt lưng ảnh','Write on the photo back'], light:'Upper left; satin strip raised above camera', material:'satin photo / enamel', wish:[48,366,294,315], response:[43,230,304,452], crop:180 },
  'calm-light': { wave:2, object:'paper-lamp', open:['Bật công tắc dây','Switch on the paper lamp'], reply:['Tờ giấy tựa chân đèn','A note beside the lamp'], light:'Inside shade, base contact on shelf', material:'translucent paper / beech', wish:[110,180,246,440], response:[58,282,300,420], crop:200 },
  'cloud-nine': { wave:2, object:'cloud-theatre', open:['Chạm bậc thang đầu','Step onto the ladder'], reply:['Mẩu giấy dưới tầng mây','A note below the clouds'], light:'Upper left; layered paper stage', material:'cut paper / cotton', wish:[42,213,306,430], response:[42,290,306,402], crop:175 },
  confetti: { wave:2, object:'party-popper', open:['Chạm đầu dây pháo','Pull the popper string'], reply:['Giữ lại cuống vé tiệc','Keep the party ticket stub'], light:'Upper left; matte paper table', material:'cardboard / foil / paper', wish:[37,207,316,460], response:[37,270,316,420], crop:210 },
  'new-year-spark-2027': { wave:2, object:'flip-clock', open:['Lật sang 00:00','Flip to 00:00'], reply:['Vé đêm giao thừa','Your midnight ticket'], light:'Top left; steel hinge / dark desk', material:'matte clock leaves / steel', wish:[42,260,306,414], response:[30,288,330,410], crop:160 },
  'spring-blessing-2027': { wave:2, object:'tea-tray', open:['Mở môi bao lì xì','Open the red envelope'], reply:['Một tấm thẻ lộc','A little blessing tag'], light:'Upper left; lacquer tray / tea glaze', material:'ceramic / do paper / foil', wish:[75,202,276,471], response:[49,276,302,422], crop:175 },
  'velvet-valentine-2027': { wave:2, object:'velvet-case', open:['Mở chốt kim loại','Lift the metal clasp'], reply:['Thẻ buộc dải ruy-băng','A tag on the ribbon'], light:'Upper left; velvet absorbs, satin reflects', material:'velvet / satin / brass', wish:[43,232,304,440], response:[40,284,310,412], crop:180 },
  greenhouse: { wave:3, object:'glass-house', open:['Mở cửa nhà kính','Open the greenhouse door'], reply:['Nhãn cắm trong vườn','A garden plant label'], light:'Upper left through glass; terracotta shelf', material:'glass / clay / translucent leaves', wish:[54,210,282,468], response:[42,270,306,426], crop:180 },
  'gentle-apology': { wave:3, object:'kintsugi-bowl', open:['Chạm đường vá vàng','Trace the golden seam'], reply:['Một tờ giấy, nếu bạn muốn','A note, if you feel like it'], light:'Upper left; glaze highlight, linen mat', material:'crazed ceramic / gold / cotton', wish:[62,240,290,438], response:[46,284,298,416], crop:220 },
  'love-letter': { wave:3, object:'airmail', open:['Nhấc mép con tem','Lift the edge of the stamp'], reply:['Nếp thư còn để trống','The unwritten fold'], light:'Upper left; stamp edge / folded cotton paper', material:'cotton paper / ink / gum', wish:[39,159,312,522], response:[39,244,312,458], crop:195 },
  'faraway-hug': { wave:3, object:'paper-flight', open:['Cho máy bay cất cánh','Send the paper plane'], reply:['Đóng dấu một lời hồi âm','Post a little reply'], light:'Upper left; two folded faces / postcard', material:'folded paper / postcard ink', wish:[34,240,274,434], response:[36,284,318,414], crop:180 },
  lavender: { wave:3, object:'herbarium', open:['Tháo dải buộc sổ','Untie the linen ribbon'], reply:['Phiếu mẫu vật ép hoa','A pressed-flower specimen slip'], light:'Upper left; branch lifts from fibrous paper', material:'dry lavender / linen / rag paper', wish:[92,181,256,494], response:[61,284,288,418], crop:185 },
  'mot-ky-niem': { wave:3, object:'desk-frame', open:['Lật góc khung ảnh','Turn the photo frame'], reply:['Mảnh thiệp gài chân khung','A card behind the stand'], light:'Upper left; glass edge outside photo / wood desk', material:'glass / oak / satin photo', wish:[49,214,292,462], response:[42,282,306,420], crop:180 },
  'midnight-bloom': { wave:4, object:'epiphyllum', open:['Chạm nụ quỳnh','Touch the night flower'], reply:['Nhãn của người trồng hoa','The grower’s little label'], light:'Backlight on petal edge; dark reading alcove', material:'translucent petals / waxy leaves', wish:[30,200,292,474], response:[32,280,312,418], crop:165 },
  'sunny-wishes': { wave:4, object:'bicycle', open:['Chạm chuông xe đạp','Ring the bicycle bell'], reply:['Thẻ buộc ở tay lái','A tag on the handlebar'], light:'Upper left sun; lime wall and spoke shadows', material:'enamel / brass / wicker / limewash', wish:[49,190,292,482], response:[45,284,300,418], crop:210 },
  starlight: { wave:4, object:'orrery', open:['Xoay núm đĩa sao','Turn the star dial'], reply:['Sổ quan sát bầu trời','Your sky observation log'], light:'Upper left; sharp brass rim / flat dark chart', material:'brushed brass / dark chart paper', wish:[42,247,306,426], response:[34,286,322,414], crop:170 },
  'peachy-day': { wave:4, object:'peach-bag', open:['Nhấc nhãn quả đào','Lift the peach label'], reply:['Phiếu nhỏ trong túi giấy','A little slip in the paper bag'], light:'Upper left; fuzzy peach / glossy label / kraft', material:'peach skin / kraft / coated label', wish:[55,222,280,452], response:[45,286,300,414], crop:195 },
  'thank-you-bloom': { wave:4, object:'florist-bouquet', open:['Mở thẻ buộc bó hoa','Open the bouquet tag'], reply:['Mặt sau tấm thẻ hoa','The back of the flower tag'], light:'Upper left; florist bench / leaf veins / twine', material:'matte wrap / fresh leaves / jute', wish:[72,210,276,466], response:[44,282,302,416], crop:190 },
});

export const refreshedTemplateId = doc => Object.keys(REFRESH_21).find(id => doc.elements.some(e => e.id === `refresh-${id}`));

function stationeryCoverVariant(document, variant) {
  const doc = structuredClone(document);
  const scene = doc.scenes.find(item => item.id === doc.entrySceneId);
  const seasonal = variant === 'seasonal';
  const height = seasonal ? 466 : 330;
  const boxes = {
    'cover-decoration': [8, 8, 374, height - 16],
    'cover-title': [27, seasonal ? 31 : 21, 336, 70],
    'stationery-shadow': seasonal ? [62, 108, 276, 326] : [84, 94, 230, 224],
    'stationery-paper': seasonal ? [55, 100, 276, 326] : [79, 89, 230, 224],
    'stationery-illustration': seasonal ? [71, 140, 244, 244] : [97, 105, 194, 194],
  };
  doc.artboard.baseSize = { width: 390, height };
  scene.elementIds = scene.elementIds.filter(id => Object.hasOwn(boxes, id));
  doc.scenes = [scene];
  doc.elements = doc.elements.filter(element => scene.elementIds.includes(element.id));
  for (const element of doc.elements) {
    const [x, y, width, height] = boxes[element.id];
    element.layout = { x, y, width, height, rotation: 0 };
    if (element.type === 'text') element.props.fontSize = seasonal ? 29 : 25;
  }
  return doc;
}

export function coverVariant(document, variant = 'portrait', templateId) {
  if (['catalog', 'seasonal'].includes(variant) &&
      document.elements.some(element => element.id === 'stationery-paper' && element.props.kind === 'signature-stationery-paper'))
    return stationeryCoverVariant(document, variant);
  // Current Originals use layered opening rigs instead of the legacy originals-<id> marker.
  if (ORIGINAL_IDS.includes(templateId) && document.elements.some(e => e.props.kind === 'signature-cover-decoration') && ['catalog', 'seasonal'].includes(variant)) {
    const doc = structuredClone(document), height = variant === 'catalog' ? 330 : 466;
    const scale = height / doc.artboard.baseSize.height;
    const offset = (390 - doc.artboard.baseSize.width * scale) / 2;
    for (const e of doc.elements) {
      e.layout.x = offset + e.layout.x * scale; e.layout.y *= scale;
      e.layout.width = Math.max(1, e.layout.width * scale); e.layout.height = Math.max(1, e.layout.height * scale);
      if (e.type === 'text') e.props.fontSize = Math.max(10, e.props.fontSize * scale);
    }
    doc.artboard.baseSize = { width: 390, height };
    return doc;
  }
  const original = ORIGINAL_IDS.find(id => document.elements.some(element => element.id === 'originals-' + id));
  if (original && ['catalog', 'seasonal'].includes(variant)) {
    const doc = structuredClone(document);
    const scene = doc.scenes.find(item => item.id === doc.entrySceneId);
    const seasonal = variant === 'seasonal';
    const boxes = {
      ['originals-' + original]: [24, 18, 342, 3],
      'cover-title': seasonal ? [24, 36, 342, 98] : [24, 30, 342, 76],
      'cover-shadow': seasonal ? [54, 154, 294, 284] : [66, 122, 270, 186],
      'cover-paper': seasonal ? [42, 142, 294, 284] : [54, 110, 270, 186],
      'cover-art': seasonal ? [80, 156, 230, 250] : [110, 120, 170, 166],
    };
    doc.artboard.baseSize = { width: 390, height: seasonal ? 466 : 330 };
    scene.elementIds = scene.elementIds.filter(id => Object.hasOwn(boxes, id));
    doc.scenes = [scene];
    doc.elements = doc.elements.filter(element => scene.elementIds.includes(element.id));
    for (const element of doc.elements) {
      const [x, y, width, height] = boxes[element.id];
      element.layout = { x, y, width, height, rotation: 0 };
      if (element.type === 'text') element.props.fontSize = seasonal ? 30 : 24;
    }
    return doc;
  }
  const id = refreshedTemplateId(document);
  if (!['catalog','seasonal'].includes(variant)) return document;
  if (!id) return posterCover(document, variant, templateId);
  const doc = structuredClone(document), scene = doc.scenes.find(s => s.id === doc.entrySceneId);
  const height = variant === 'catalog' ? 330 : 466;
  const scale=variant==='catalog'?.84:1;
  const top=variant==='catalog'?16:70;
  doc.artboard.baseSize = { width:390, height };
  scene.elementIds = scene.elementIds.filter(key => {
    const e = doc.elements.find(n => n.id === key);
    if (['text','button','envelope','gift-box'].includes(e.type)) return false;
    if(e.id===`refresh-${id}`){e.layout={x:0,y:0,width:390,height,rotation:0};return true;}
    e.layout.x=(e.layout.x-195)*scale+195;
    e.layout.y=(e.layout.y-215)*scale+top;
    e.layout.width=Math.max(1,e.layout.width*scale);e.layout.height=Math.max(1,e.layout.height*scale);
    return true;
  });
  // Remove omitted nodes, including other scenes, to keep this a valid document.
  doc.scenes = [scene]; doc.elements = doc.elements.filter(e => scene.elementIds.includes(e.id));
  return doc;
}
