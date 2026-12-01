import { applyLayout, fitCanvasText } from './renderer.js';
import { responsiveTextSize } from '../../shared/canvas/responsive-type.js';
import { scenePresentation } from '../../shared/canvas/scene-presentation.js';
import { growReadingSurfaces, reflowSceneNodes } from './reflow.js';
import { t } from '../../core/i18n.js';

const WIDE_SIZE = { width:1000, height:1000 / 1.65 };
const wideBoxes = {
  paper: [0,0,1,1],
  border: [.014,.026,.972,.948],
  art: [.51,.08,.44,.84],
  kicker: [.07,.13,.40,.10,16],
  title: [.05,.25,.44,.30,65],
  recipient: [.07,.57,.40,.09,25],
  date: [.06,.68,.42,.08,21],
  venue: [.07,.79,.40,.16,16],
};

function make(parent, tag, className) {
  const node = parent.ownerDocument.createElement(tag);
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function wideModel(model) {
  const mapped = wideBoxes[model.invitationWideRole];
  if (!mapped) return {
    ...model, layout:{...model.layout, x:model.layout.x * 1.15, y:Math.max(0,model.layout.y - 80)},
  };
  const [x,y,width,height,fontSize] = mapped;
  return {
    ...model,
    props: fontSize ? { ...model.props, fontSize } : model.props,
    layout:{ x:x * WIDE_SIZE.width, y:y * WIDE_SIZE.height, width:width * WIDE_SIZE.width,
      height:height * WIDE_SIZE.height, rotation:model.layout.rotation },
  };
}

function layoutChapter(section, canvas, nodes, size, role) {
  const wide = role === 'birthday-card' && section.clientWidth >= 651;
  if (role === 'birthday-card') canvas.dataset.invitationCardLayout = wide ? 'landscape' : 'portrait';
  const width = canvas.clientWidth;
  if (!width) return;
  const frame = wide ? WIDE_SIZE : { width:size.width, height:size.height };
  const scale = width / frame.width;
  const y = wide ? 0 : Math.min(size.height, ...nodes.map(({model}) => model.layout.y));
  const birthdayName = role === 'birthday-card' && nodes.find(item => item.model.invitationWideRole === 'recipient');
  const views = nodes.map(({model,node}) => {
    const view = wide ? wideModel(model) : { ...model, layout:{ ...model.layout, y:model.layout.y-y } };
    if (!wide && birthdayName && model.invitationWideRole === 'title') {
      const room = birthdayName.model.layout.y - model.layout.y - 9;
      if (room > 0) view.layout.height = Math.min(view.layout.height,room);
    }
    applyLayout(node,view,frame,{responsive:true,scale});
    if (model.type === 'text') {
      node.style.fontSize = responsiveTextSize(view,scale);
      node.style.height = 'auto';
      node.style.minHeight = '0';
      if (model.props.fitBox || (wide && model.invitationWideRole)) fitCanvasText(node,view.layout.height*scale);
    }
    if (model.type === 'image' && model.invitationWideRole === 'border') {
      const image = node.querySelector('img');
      if (image) image.style.objectFit = wide ? 'fill' : model.props.fit;
    }
    if (model.type === 'reply' || model.type === 'interaction' || model.props.caption) {
      node.style.height = 'auto';
      node.style.minHeight = '0';
    }
    if (node.tagName === 'BUTTON') node.style.minHeight = Math.max(36,view.layout.height*scale) + 'px';
    return {model:view,node};
  });
  if (wide) {
    canvas.style.height = (WIDE_SIZE.height * scale) + 'px';
    return;
  }
  const top = canvas.getBoundingClientRect().top;
  const {actualEnd} = reflowSceneNodes(views,scale,top);
  growReadingSurfaces(views,scale);
  const art = views.filter(({model}) => ['shape','image'].includes(model.type));
  const bottom = Math.max(0,actualEnd,...art.map(({node})=>node.getBoundingClientRect().bottom-top));
  canvas.style.height = Math.ceil(bottom + 12) + 'px';
}

export function mountInvitationChapters({stage, hero, chapters, document, size, makeNode, onNavigate, motion, signal}) {
  const article = make(stage,'article','gift-invitation-chapters');
  article.setAttribute('aria-label',t('stationery.invitationChapters'));
  const destinations = new Map([[hero.id,hero.node]]);
  const layouts = new Map();
  const observer = globalThis.ResizeObserver ? new ResizeObserver(entries => {
    for (const layout of new Set(entries.map(entry => layouts.get(entry.target)))) layout?.();
  }) : null;
  for (const scene of chapters) {
    const section = make(article,'section','gift-invitation-chapter');
    section.dataset.invitationChapter = scene.invitationChapter;
    section.setAttribute('aria-label',scene.name);
    section.tabIndex = -1;
    section.style.backgroundColor = scene.background.color;
    destinations.set(scene.id,section);
    const canvas = make(section,'div','gift-invitation-chapter-canvas gift-scene-body-content');
    const { elements } = scenePresentation(document,scene,'invitation');
    const nodes = elements.map(model => {
      const node = makeNode(model);
      node.style.zIndex = String(scene.elementIds.indexOf(model.id));
      canvas.append(node);
      return {model,node};
    });
    if (scene.invitationChapter === 'video' && !elements.some(e => e.props.kind === 'local-video'))
      make(section,'p','gift-invitation-video-empty').textContent = t('stationery.chapterVideoEmpty');
    const layout = () => layoutChapter(section,canvas,nodes,size,scene.invitationChapter);
    layouts.set(section,layout);
    observer?.observe(section);
    for (const {node,model} of nodes) {
      if (model.type !== 'reply' && model.props.kind !== 'local-video') continue;
      layouts.set(node,layout);
      observer?.observe(node);
    }
  }
  const footer = make(article,'footer','gift-invitation-footer');
  const top = make(footer,'button','gift-invitation-return');
  top.type = 'button';
  top.textContent = t('stationery.invitationTop');
  let active = hero.id;
  const syncActive = () => {
    if (signal.aborted) return;
    const threshold = stage.getBoundingClientRect().top + stage.clientHeight * .26;
    let id = hero.id;
    for (const [key,node] of destinations) {
      if (node.getBoundingClientRect().top <= threshold) id = key;
      else break;
    }
    if (id !== active) {
      active = id;
      onNavigate(id);
    }
  };
  function goTo(id, {focus=true}={}) {
    const section = destinations.get(id);
    if (!section) return false;
    const y = section.getBoundingClientRect().top - stage.getBoundingClientRect().top + stage.scrollTop;
    if (focus) {
      const target = section === hero.node ? section.querySelector('h1,h2') || section : section;
      target.tabIndex = -1;
      target.focus({preventScroll:true});
    }
    stage.scrollTo({top:Math.max(0,y),behavior:motion.enabled() ? 'smooth' : 'instant'});
    return true;
  }
  top.addEventListener('click',()=>goTo(hero.id),{signal});
  stage.addEventListener('scroll',syncActive,{passive:true,signal});
  signal.addEventListener('abort',()=>observer?.disconnect(),{once:true});
  const layout = () => { for (const resize of new Set(layouts.values())) resize(); };
  layout();
  return { goTo, layout, get active(){return active;} };
}
