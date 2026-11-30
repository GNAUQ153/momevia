import { message, setAttr, setText } from '../../core/i18n.js';
import { prosePages } from './page-fit.js';
import { PAPER_STICKERS } from '../../shared/canvas/popup-paper-art.js';
import { POPUP_ICONS, STICKER_PEEK_APPEARANCE, popupIconAt, supportsStationery } from '../../shared/canvas/popup-stationery.js';

const icons = ['✉', '◷', '◆', '✧'];
function element(tag, name, text) {
  const node = document.createElement(tag);
  node.className = name;
  if (text !== undefined) setText(node, text);
  return node;
}
function button(name, label) {
  const item = element('button', name, label);
  item.type = 'button';
  return item;
}

function popupContent({ model, entry, index, motion, signal, trigger, text }) {
  const dialog = element('dialog', 'gift-detail-popup');
  dialog.style.setProperty('--gift-popup-accent', model.props.accentColor || '#352752');
  dialog.style.setProperty('--gift-popup-paper', model.props.color);
  const title = element('h2', 'gift-popup-title', entry.heading);
  title.id = 'detail-' + crypto.randomUUID();
  dialog.setAttribute('aria-labelledby', title.id);
  const close = button('gift-popup-close', '×');
  setAttr(close, 'aria-label', message('common.actions.close'));
  const head = element('header', 'gift-popup-head');
  const stationery = supportsStationery(model.props);
  if (model.props.appearance === STICKER_PEEK_APPEARANCE)
    dialog.style.setProperty('--gift-popup-detail',model.props.detailColor || '#E1AC70');
  if (stationery) {
    dialog.dataset.stationery = '';
    head.append(popupIcon(popupIconAt(entry,index),model.props.appearance === STICKER_PEEK_APPEARANCE), title, close);
  } else head.append(title, close);
  const viewport = element('div', 'gift-popup-reading');
  const textNode = element('p', 'gift-popup-copy');
  const measure = element('p', 'gift-popup-copy gift-popup-measuring');
  measure.setAttribute('aria-hidden', 'true');
  const reveal = button('gift-popup-reveal', message('popup.revealGift'));
  const pager = element('nav', 'gift-popup-pager');
  const back = button('gift-popup-pager-button', '‹'), forward = button('gift-popup-pager-button', '›');
  setAttr(back, 'aria-label', message('gift.page.previous'));
  setAttr(forward, 'aria-label', message('gift.page.next'));
  const position = element('span', 'gift-popup-position');
  position.setAttribute('role', 'status');
  pager.append(back, position, forward);
  viewport.append(textNode, measure, reveal);
  dialog.append(head, viewport, pager);
  document.body.append(dialog);
  const popupMotion = new AbortController();
  let pages = [], part = 0, revealed = index !== 2, closing = false, entering = stationery;
  function draw() {
    setText(textNode, revealed ? pages[part] || '' : '');
    viewport.dataset.revealed = String(revealed);
    reveal.hidden = revealed;
    pager.style.visibility = revealed && pages.length > 1 ? 'visible' : 'hidden';
    back.disabled = part === 0;
    forward.disabled = part >= pages.length - 1;
    setText(position, message('gift.page.position', {index:part+1,total:pages.length}));
  }
  function paginate() {
    if (!dialog.open) return;
    const previous = pages.slice(0, part).join('').length;
    const capacity = viewport.clientHeight;
    let limit = Math.min(640, text.length || 1);
    do {
      pages = prosePages(text, limit, { graphemes: stationery });
      const fits = pages.every(page => {
        measure.textContent = page;
        return measure.scrollHeight <= capacity + 1;
      });
      if (fits || limit === 1) break;
      limit = Math.max(1, Math.floor(limit * .75));
    } while (limit > 0);
    let start = 0;
    part = Math.max(0, pages.findIndex(page => (start += page.length) > previous));
    draw();
  }
  const watch = new ResizeObserver(paginate);
  const release = () => {
    if (!dialog.isConnected) return;
    popupMotion.abort();
    watch.disconnect();
    if (dialog.open) dialog.close();
    dialog.remove();
    signal?.removeEventListener('abort', release);
    if (!signal?.aborted && trigger.isConnected) trigger.focus({preventScroll:true});
  };
  const dismiss = () => {
    if (closing) return;
    closing = true;
    if (entering) { release(); return; }
    const frames = stationery ? [{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(8px)'}]
      : [{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.98)'}];
    const animation = motion?.run(dialog,frames,{duration:145},popupMotion.signal);
    if (animation) void animation.then(release);
    else release();
  };
  close.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const {left,right,top,bottom} = dialog.getBoundingClientRect();
    if (!stationery || event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) dismiss();
  });
  back.addEventListener('click', () => { if (part > 0) {part--;draw();} });
  forward.addEventListener('click', () => { if (part + 1 < pages.length) {part++;draw();} });
  reveal.addEventListener('click', () => {
    revealed = true;
    draw();
    textNode.tabIndex = -1;
    textNode.focus({preventScroll:true});
    void motion?.run(textNode,[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}],
      {duration:240},popupMotion.signal);
  });
  signal?.addEventListener('abort', release, {once:true});
  dialog.showModal();
  paginate();
  watch.observe(viewport);
  close.focus({preventScroll:true});
  const frames = stationery ? [{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'translateY(0)'}]
    : [{opacity:0,transform:'translateY(7px) scale(.98)'},{opacity:1,transform:'translateY(0) scale(1)'}];
  const entrance = motion?.run(dialog,frames,{duration:stationery?210:255},popupMotion.signal);
  if (entrance) void entrance.then(() => { entering = false; });
  else entering = false;
}

function popupIcon(icon, paper = false) {
  const namespace = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(namespace,'svg');
  svg.setAttribute('class',paper ? 'gift-popup-token-art gift-popup-paper-art' : 'gift-popup-token-art');
  svg.setAttribute('viewBox','0 0 64 64');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  const paths = paper ? PAPER_STICKERS[icon] : POPUP_ICONS[icon].map(value=>[null,value]);
  for (const [role,value] of paths) {
    const path = document.createElementNS(namespace,'path');
    if (role) path.setAttribute('class','paper-sticker-'+role);
    path.setAttribute('d',value);
    svg.append(path);
  }
  return svg;
}

function renderStationery(root, model, { live, signal, motion, bindings }) {
  let props = model.props;
  const paper = props.appearance === STICKER_PEEK_APPEARANCE;
  if (paper) root.dataset.stickerPeek = '';
  let bound = bindings?.message?.value;
  root.dataset.stationery = 'closed';
  root.style.setProperty('--gift-popup-accent',props.accentColor || '#352752');
  root.style.setProperty('--gift-popup-paper',props.color);
  root.style.setProperty('--gift-popup-detail',props.detailColor || '#E1AC70');
  const rig = element('div','gift-stationery-rig');
  const back = element('span','gift-stationery-back');
  const pocket = element('span','gift-stationery-pocket');
  const flap = element('span','gift-stationery-flap');
  const seal = element('span','gift-stationery-seal','✧');
  flap.append(seal);
  for (const decoration of [back,pocket,flap]) decoration.setAttribute('aria-hidden','true');
  rig.append(back,pocket,flap);
  root.append(rig);
  if (!live) return;

  const tray = element('div','gift-stationery-tray');
  tray.id = 'compartments-' + crypto.randomUUID();
  tray.inert = true;
  const opener = button('gift-stationery-open');
  const openerLabel = paper ? null : element('span','gift-stationery-open-label',message('popup.open'));
  if (openerLabel) opener.append(openerLabel);
  else setAttr(opener,'aria-label',message('popup.open'));
  opener.setAttribute('aria-expanded','false');
  opener.setAttribute('aria-controls',tray.id);
  const choices = props.entries.map((entry,index) => {
    const choice = button('gift-stationery-choice');
    const caption = paper ? null : element('span','gift-stationery-caption',entry.heading);
    choice.append(popupIcon(popupIconAt(entry,index),paper));
    if (caption) choice.append(caption);
    else setAttr(choice,'aria-label',entry.heading);
    choice.setAttribute('aria-haspopup','dialog');
    choice.addEventListener('click', () => {
      const active = props.entries[index];
      popupContent({model:{...model,props},entry:active,index,motion,signal,trigger:choice,
        text:index===0&&props.bodyBinding==='message'&&bound ? bound : active.body});
    },{signal});
    return {choice,caption};
  });
  tray.append(...choices.map(({choice})=>choice));
  rig.append(tray,opener);

  opener.addEventListener('click', async event => {
    if (root.dataset.stationery !== 'closed' || signal?.aborted) return;
    root.dataset.stationery = 'opening';
    opener.setAttribute('aria-disabled','true');
    const duration = {fast:210,normal:266,slow:360}[props.motionSpeed] || 266;
    void motion?.run(seal,[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.92)'}],
      {duration:Math.round(duration*.42),easing:'ease-out'},signal);
    const openFlap = paper ? 'rotateX(-130deg)' : 'rotateX(-179deg)';
    await motion?.run(flap,[{transform:'rotateX(0deg)'},{transform:openFlap}],
      {duration,easing:'cubic-bezier(.28,.16,.25,1)'},signal);
    if (signal?.aborted) return;
    root.dataset.stationery = 'rising';
    await Promise.all(choices.map(({choice},index) => motion?.run(choice,[
      {transform:'translateY(105%)'},{transform:'translateY(0)'},
    ],{duration:Math.round(duration*.66),delay:index*12,fill:'backwards'},signal)));
    if (signal?.aborted) return;
    const moveFocus = document.activeElement === opener || document.activeElement === document.body;
    root.dataset.stationery = 'open';
    tray.inert = false;
    opener.setAttribute('aria-expanded','true');
    opener.hidden = true;
    if (moveFocus && (!paper || event.detail === 0)) choices[0].choice.focus({preventScroll:true});
  },{signal});

  root.updateTactileCopy = (next, layout) => {
    props = next.props;
    bound = layout?.bindings.message?.value ?? bound;
    if (openerLabel) setText(openerLabel,message('popup.open'));
    else setAttr(opener,'aria-label',message('popup.open'));
    choices.forEach(({choice,caption},index) => {
      const entry = props.entries[index];
      choice.firstElementChild.replaceWith(popupIcon(popupIconAt(entry,index),paper));
      if (caption) setText(caption,entry.heading);
      else setAttr(choice,'aria-label',entry.heading);
    });
  };
}

export function renderPopupCard(root, model, context) {
  root.classList.add('gift-popup-hub');
  if (supportsStationery(model.props)) return renderStationery(root,model,context);
  const { live, signal, motion, bindings } = context;
  let props = model.props, bound = bindings?.message?.value, opened = false;
  root.style.setProperty('--gift-popup-accent', props.accentColor || '#352752');
  root.style.setProperty('--gift-popup-paper', props.color);
  const rig = element('div','gift-popup-rig');
  const openFlap = element('span','gift-popup-open-flap');
  const pocket = element('span','gift-popup-pocket');
  for (const piece of [openFlap,pocket]) { piece.hidden = true;piece.setAttribute('aria-hidden','true'); }
  const envelope = live ? button('gift-popup-envelope') : element('span','gift-popup-envelope');
  const fold = element('span','gift-popup-envelope-fold');
  fold.setAttribute('aria-hidden','true');
  const mark = element('span','gift-popup-envelope-seal','✦');
  mark.setAttribute('aria-hidden','true');
  const openLabel = element('span','gift-popup-open-label',message('popup.open'));
  envelope.append(fold, mark, openLabel);
  const tray = element('div','gift-popup-tray');
  tray.hidden = true;
  const options = element('div','gift-popup-options');
  tray.append(options);
  let controls;
  const renderButtons = () => {
    controls = props.entries.map((entry,index) => {
      const control = button('gift-popup-option');
      const icon = element('span','gift-popup-icon',icons[index]);
      icon.setAttribute('aria-hidden','true');
      control.append(icon,element('span','gift-popup-option-title',entry.heading));
      control.setAttribute('aria-haspopup','dialog');
      control.addEventListener('click', () => popupContent({model:{...model,props},entry:props.entries[index],index,motion,signal,
        trigger:control,text:index===0&&props.bodyBinding==='message'&&bound ? bound : props.entries[index].body}), {signal});
      return control;
    });
    options.replaceChildren(...controls);
  };
  if (live) {
    envelope.setAttribute('aria-expanded','false');
    renderButtons();
    envelope.addEventListener('click', async () => {
      if (opened || signal?.aborted) return;
      opened = true;
      envelope.setAttribute('aria-expanded','true');
      envelope.setAttribute('aria-disabled','true');
      root.dataset.opening = '';
      const duration = {fast:265,normal:440,slow:630}[props.motionSpeed] || 440;
      await motion?.run(fold,[{transform:'rotateX(0deg)'},{transform:'rotateX(150deg)',opacity:.32}],{duration},signal);
      if (signal?.aborted) return;
      envelope.hidden = true;
      openFlap.hidden = pocket.hidden = tray.hidden = false;
      delete root.dataset.opening;
      root.dataset.opened = '';
      controls[0].focus({preventScroll:true});
      void motion?.run(tray,[{opacity:.55,transform:'translateY(25px)'},{opacity:1,transform:'translateY(0)'}],
        {duration:320,easing:'cubic-bezier(.2,.72,.25,1)'},signal);
    },{signal});
  }
  rig.append(openFlap,envelope,tray,pocket);
  root.append(rig);
  root.updateTactileCopy = (next, document) => {
    props = next.props;
    bound = document?.bindings.message?.value ?? bound;
    setText(openLabel,message('popup.open'));
    controls?.forEach((control,i)=>setText(control.lastElementChild,props.entries[i].heading));
  };
}
