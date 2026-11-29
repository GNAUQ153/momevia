import {
  BoxGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Shape, ShapeGeometry, SphereGeometry,
  RepeatWrapping, SRGBColorSpace, TorusGeometry,
} from 'three';

// Bốn bộ hình khối được dựng riêng cho Originals. Bìa lấy nét in từ tài liệu đang mở.
const palettes = {
  christmas: { base: '#23483D', lid: '#9C3549', accent: '#F4CA7E', paper: '#FFF1D7' },
  birthday: { base: '#BF7388', lid: '#F2C5A3', accent: '#FBCD7E', paper: '#FFF0DC' },
  graduation: { base: '#243951', lid: '#314E6D', accent: '#DCB678', paper: '#FFF1CE' },
  wedding: { base: '#536B52', lid: '#A2AF89', accent: '#C98977', paper: '#FBEDDB' },
};

const customPalettes = {
  evergreen: { base: '#103E35', lid: '#50846A', accent: '#D4AF37', paper: '#FFF8ED' },
  rose: { base: '#894653', lid: '#C98991', accent: '#F1C192', paper: '#FFEEE6' },
  midnight: { base: '#18264A', lid: '#405981', accent: '#C6D9EE', paper: '#EDF2FF' },
  ivory: { base: '#AA896C', lid: '#D3BBA0', accent: '#967444', paper: '#FFFAEF' },
};

const finishes = {
  paper: [.0, .77],
  satin: [.15, .36],
  foil: [.55, .26],
};

const wrapPaper = {
  cotton: { base: '#C79C72', lid: '#F0D2A9', accent: '#905775', paper: '#FFF1D7' },
  sage: { base: '#819E83', lid: '#BDCCAC', accent: '#A77553', paper: '#FAF1DA' },
  blush: { base: '#B77D89', lid: '#E6B6B9', accent: '#8F5373', paper: '#FCEDDF' },
};

function stockTexture(illustration, paper) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const ink = canvas.getContext('2d');
  if (!ink) return null;
  ink.fillStyle = paper;
  ink.fillRect(0, 0, 384, 384);
  const trim = '#A08165';
  ink.lineWidth = 2;
  ink.strokeStyle = trim;
  ink.strokeRect(11, 11, 362, 362);
  if (illustration.length) {
    ink.save();
    ink.translate(25, 25);
    ink.scale(3.34, 3.34);
    ink.lineCap = 'round';
    ink.lineJoin = 'round';
    for (const part of illustration) {
      const path = new Path2D(part.d);
      if (part.fill && part.fill !== 'none') {
        ink.fillStyle = part.fill;
        ink.fill(path);
      }
      if (part.stroke && part.stroke !== 'none') {
        ink.strokeStyle = part.stroke;
        ink.lineWidth = Number(part['stroke-width']) || 1;
        ink.stroke(path);
      }
    }
    ink.restore();
  } else {
    ink.fillStyle = trim;
    ink.font = '120px Georgia';
    ink.textAlign = 'center';
    ink.textBaseline = 'middle';
    ink.fillText('M', 192, 187);
    ink.beginPath();
    ink.moveTo(121, 257);
    ink.lineTo(263, 257);
    ink.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function paperGrain() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ink = canvas.getContext('2d');
  if (!ink) return null;
  const grain = ink.createImageData(96, 96);
  let seed = 42;
  for (let index = 0; index < grain.data.length; index += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tint = 185 + (seed >>> 26);
    grain.data.set([tint, tint, tint, 255], index);
  }
  ink.putImageData(grain, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

// In tên người gửi lên mặt giấy đối diện dấu niêm để chữ xoay cùng phong bì.
function senderTexture({ label, sender, title }) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 612;
  const ink = canvas.getContext('2d');
  if (!ink) return null;

  ink.fillStyle = '#fff8ed';
  ink.fillRect(58, 178, 844, 330);
  ink.strokeStyle = '#c0a68e';
  ink.lineWidth = 2;
  ink.strokeRect(71, 191, 818, 304);
  ink.fillStyle = '#5a4659';
  ink.font = '600 33px "Be Vietnam Pro", sans-serif';
  ink.fillText(label, 105, 276, 700);
  ink.fillStyle = '#28213a';
  ink.font = 'bold 65px Georgia, serif';
  ink.fillText(sender, 105, 366, 740);
  ink.beginPath();
  ink.moveTo(107, 398);
  ink.lineTo(850, 398);
  ink.stroke();
  ink.fillStyle = '#5a4659';
  ink.font = '500 33px "Be Vietnam Pro", sans-serif';
  ink.fillText(title, 105, 454, 737);

  ink.save();
  ink.translate(816, 105);
  ink.rotate(.11);
  ink.fillStyle = '#f8e1cb';
  ink.fillRect(-63, -48, 126, 96);
  ink.strokeStyle = '#8f4a5e';
  ink.strokeRect(-53, -38, 106, 76);
  ink.beginPath();
  ink.moveTo(0, -24);
  ink.lineTo(7, -7);
  ink.lineTo(24, 0);
  ink.lineTo(7, 7);
  ink.lineTo(0, 24);
  ink.lineTo(-7, 7);
  ink.lineTo(-24, 0);
  ink.lineTo(-7, -7);
  ink.closePath();
  ink.fillStyle = '#8f4a5e';
  ink.fill();
  ink.restore();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function buildThreeArt({ kind, wrap, illustration, settings, envelopeOnly = false, envelopeStyle, address }) {
  const colors = envelopeOnly
    ? { base: '#2b5549', lid: '#3a6758', fold: '#315c4e', wax: '#a44367', accent: '#dcb581', paper: '#fff8ed', ...envelopeStyle }
    : wrap ? wrapPaper[wrap.paper] : customPalettes[settings?.palette] || palettes[kind];
  const finish = finishes[settings?.finish] || [0, .7];
  const root = new Group(), lid = new Group(), art = new Group();
  const objects = new Set();
  const remember = resource => { objects.add(resource); return resource; };
  const material = (color, metalness = 0, roughness = .7) =>
    remember(new MeshStandardMaterial({ color, metalness, roughness, side: DoubleSide }));
  const sheet = material(colors.paper);
  const base = material(colors.base, ...finish);
  const top = material(colors.lid, ...finish);
  const foil = material(colors.accent, .34, .38);
  const ivory = material('#FFEDD5');
  const grain = envelopeOnly && paperGrain();
  const lowerFold = envelopeOnly ? material(colors.fold) : top;
  if (grain) {
    remember(grain);
    for (const paper of [base, top, lowerFold]) {
      paper.map = grain;
      paper.bumpMap = grain;
      paper.bumpScale = .013;
    }
  }
  const mesh = (geometry, look, parent, x = 0, y = 0, z = 0) => {
    const object = new Mesh(remember(geometry), look);
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  };
  const block = (width, height, depth, look, parent, x = 0, y = 0, z = 0) =>
    mesh(new BoxGeometry(width, height, depth), look, parent, x, y, z);
  const disc = (radius, height, look, parent, x = 0, y = 0, z = 0) =>
    mesh(new CylinderGeometry(radius, radius, height, 40), look, parent, x, y, z);
  const oval = (position, scale, look, parent) => {
    const node = mesh(new SphereGeometry(1, 18, 12), look, parent, ...position);
    node.scale.set(...scale);
    return node;
  };
  const cut = (points, look, parent, z) => {
    const outline = new Shape();
    outline.moveTo(...points[0]);
    for (const point of points.slice(1)) outline.lineTo(...point);
    outline.closePath();
    return mesh(new ShapeGeometry(outline), look, parent, 0, 0, z);
  };

  let pose;
  let heroSeal;
  if (kind === 'christmas') {
    block(2.05, .88, 1.45, base, root, 0, -.25);
    block(.27, .9, 1.46, foil, root, 0, -.25);
    block(2.15, .19, 1.55, top, lid);
    block(.27, .2, 1.56, foil, lid);
    block(2.15, .2, .23, foil, lid);
    for (const side of [-1, 1]) {
      const bow = mesh(new TorusGeometry(.3, .053, 10, 36), foil, lid, side * .28, .23, 0);
      bow.scale.set(1, .58, 1);
      bow.rotation.z = side * -.42;
    }
    oval([0, .2, .01], [.13, .09, .12], foil, lid);
    lid.position.y = .29;
    pose = { lid: [1.17, .75, -.22], tilt: -.43, art: [0, .46, .78], rise: 1.51 };
  } else if (kind === 'birthday') {
    disc(.97, .1, foil, root, 0, -.65);
    disc(.82, .52, base, root, 0, -.36);
    for (let index = 0; index < 16; index++) {
      const orbit = index * Math.PI / 8;
      oval([.81 * Math.cos(orbit), -.19, .81 * Math.sin(orbit)], [.085, .13, .085], ivory, root);
    }
    disc(.84, .16, top, lid);
    const pink = material('#7C4566');
    const light = material('#FFE3A6', 0, .4);
    for (const x of [-.32, 0, .32]) {
      disc(.037, .36, pink, lid, x, .23, .08);
      oval([x, .46, .08], [.058, .13, .058], light, lid);
    }
    lid.position.y = -.05;
    pose = { lid: [1.14, .6, -.15], tilt: -.54, art: [0, .39, .78], rise: 1.3 };
  } else if (kind === 'graduation') {
    block(1.94, 1.3, .28, base, root, 0, -.08);
    block(1.82, 1.2, .11, sheet, root, 0, -.08, .18);
    block(.12, 1.36, .36, foil, root, -.91, -.08);
    lid.position.set(-.93, -.08, .24);
    block(1.89, 1.32, .095, top, lid, .93);
    const diamond = block(.76, .67, .06, foil, lid, .95, .13, .075);
    diamond.rotation.z = Math.PI / 4;
    diamond.scale.y = .56;
    const undercap = block(.44, .13, .055, base, lid, .95, -.05, .107);
    undercap.rotation.z = .04;
    block(.015, .42, .022, ivory, lid, 1.25, -.08, .102);
    oval([1.25, -.3, .11], [.047, .095, .043], foil, lid);
    pose = { lid: [0, 0, 0], fold: -1.67, art: [.25, .39, .64], rise: 1.21 };
  } else {
    const envelope = wrap?.envelope ?? 'folio';
    block(2.12, 1.36, .17, base, root, 0, -.12);
    const addressInk = envelopeOnly && address && senderTexture(address);
    if (addressInk) {
      const print = remember(new MeshBasicMaterial({ map: remember(addressInk), transparent: true, depthWrite: false }));
      const back = mesh(new PlaneGeometry(2.12, 1.36), print, root, 0, -.12, -.088);
      back.rotation.y = Math.PI;
    }
    cut([[-1.06, -.8], [1.06, -.8], [0, -.06]], lowerFold, root, .10);
    cut([[-1.06, -.8], [-1.06, .55], [0, -.06]], envelopeOnly ? base : ivory, root, .107);
    cut([[1.06, -.8], [1.06, .55], [0, -.06]], base, root, .111);
    const flap = {
      letter: [[-1.06, 0], [1.06, 0], [0, -.77]],
      folio: [[-1.06, 0], [1.06, 0], [.95, -.30], [.23, -.7], [-.23, -.7], [-.95, -.30]],
      pocket: [[-1.06, 0], [1.06, 0], [.9, -.24], [.61, -.52], [.29, -.68], [0, -.74], [-.29, -.68], [-.61, -.52], [-.9, -.24]],
    }[envelope];
    lid.position.set(0, .55, .128);
    if (envelopeOnly) {
      const outline = new Shape();
      outline.moveTo(-1.06, 0);
      outline.lineTo(1.06, 0);
      if (envelopeStyle?.shape === 'round') {
        outline.bezierCurveTo(.93, -.43, .43, -.68, 0, -.68);
        outline.bezierCurveTo(-.43, -.68, -.93, -.43, -1.06, 0);
      } else {
        outline.quadraticCurveTo(.96, -.18, .72, -.36);
        outline.lineTo(.16, -.68);
        outline.quadraticCurveTo(0, -.80, -.16, -.68);
        outline.lineTo(-.72, -.36);
        outline.quadraticCurveTo(-.96, -.18, -1.06, 0);
      }
      mesh(new ShapeGeometry(outline), top, lid);
    } else cut(flap, top, lid, 0);
    if (wrap?.seal === 'ribbon') {
      const ribbon = block(2.12, .15, .068, foil, lid, 0, -.62, .04);
      ribbon.rotation.z = .09;
    } else if (wrap?.seal !== 'none') {
      const waxLook = envelopeOnly ? material(colors.wax, .08, .56) : foil;
      const waxMark = envelopeOnly ? material('#dfa3b6', .12, .54) : ivory;
      const seal = envelopeOnly ? new Group() : lid;
      if (envelopeOnly) {
        heroSeal = seal;
        lid.add(seal);
      }
      const wax = disc(.20, .065, waxLook, seal, 0, -.68, .05);
      wax.rotation.x = Math.PI / 2;
      if (envelopeOnly) mesh(new TorusGeometry(.145, .009, 8, 32), waxMark, seal, 0, -.68, .086);
      else mesh(new TorusGeometry(.126, .013, 8, 32), waxMark, seal, 0, -.68, .087);
      if (envelopeOnly) {
        const heart = new Shape();
        heart.moveTo(0, -.066);
        heart.bezierCurveTo(-.15, .04, -.047, .104, 0, .049);
        heart.bezierCurveTo(.047, .104, .15, .04, 0, -.066);
        mesh(new ShapeGeometry(heart), waxMark, seal, 0, -.681, .089);
      } else oval([0, -.68, .095], [.04, .048, .012], waxMark, lid);
    }
    pose = { lid: [0, 0, 0], flap: -2.25, art: [0, .37, .57], rise: 1.21 };
  }
  root.add(lid, art);
  if (!envelopeOnly) block(1.28, 1.42, .055, sheet, art);
  const texture = envelopeOnly ? null : stockTexture(illustration, colors.paper);
  if (texture) {
    remember(texture);
    const print = remember(new MeshBasicMaterial({ map: texture }));
    mesh(new PlaneGeometry(1.16, 1.16), print, art, 0, .025, .031);
  }
  art.scale.setScalar(.04);
  art.visible = false;
  art.position.set(...pose.art);
  const sparkles = [];
  for (let index = 0; settings?.sparkles !== false && index < 14; index++) {
    const star = mesh(new IcosahedronGeometry(index % 3 === 0 ? .044 : .025), index % 3 === 0 ? ivory : foil, root);
    star.visible = false;
    sparkles.push(star);
  }
  const lidStart = lid.position.clone();
  function open(progress) {
    const reveal = Math.max(0, (progress - .22) / .78);
    const eased = 1 - (1 - progress) ** 3;
    if (heroSeal) heroSeal.visible = progress < .26;
    const appear = 1 - (1 - reveal) ** 3;
    lid.position.set(...pose.lid.map((distance, axis) => lidStart.getComponent(axis) + distance * eased));
    lid.rotation.set((pose.flap || 0) * eased, (pose.fold || 0) * eased, (pose.tilt || 0) * eased);
    art.visible = !envelopeOnly && reveal > 0;
    art.position.y = pose.art[1] - .57 + (pose.rise - .54) * appear;
    art.position.z = pose.art[2];
    art.scale.setScalar(.12 + .96 * appear);
    art.rotation.y = -.25 + .35 * appear;
    for (const [index, star] of sparkles.entries()) {
      const angle = index * 2.39996;
      const radius = .55 + .85 * appear;
      star.visible = reveal > .12;
      star.position.set(Math.cos(angle) * radius, -.09 + Math.sin(angle) * radius + appear * .45, .24 + .5 * (index % 3) / 3);
      star.rotation.z = angle + appear;
    }
  }
  function print(image) {
    if (!texture || !image.naturalWidth || !image.naturalHeight) return;
    const ink = texture.image.getContext('2d');
    const size = texture.image.width;
    const ratio = (size - 30) / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * ratio, height = image.naturalHeight * ratio;
    ink.fillStyle = colors.paper;
    ink.fillRect(13, 13, size - 26, size - 26);
    ink.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    texture.needsUpdate = true;
  }
  return { root, open, print, dispose: () => objects.forEach(resource => resource.dispose()) };
}
