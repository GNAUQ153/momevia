import { letterParticleIds } from '../../shared/canvas/event-recipes.js';
import { studioAtmosphere } from '../../shared/canvas/studio-envelope-atmosphere.js';

export function applyStudioBackdrop(host, background) {
  if (!host) return;
  const profile = studioAtmosphere(background?.studioAtmosphere);
  if (profile) {
    host.dataset.studioAtmosphere = profile.backdrop;
    host.style.setProperty('--studio-atmosphere-base', background.color);
  } else {
    delete host.dataset.studioAtmosphere;
    host.style.removeProperty('--studio-atmosphere-base');
  }
}

export function studioParticlePreset(profile, preset) {
  return profile && letterParticleIds.includes(preset?.id) ? preset : undefined;
}

function particleLayer(host, phase, shape, motion, signal) {
  const layer = host.ownerDocument.createElement('span');
  layer.className = 'gift-studio-particles';
  layer.dataset.studioParticles = phase;
  layer.dataset.studioParticleShape = shape;
  layer.setAttribute('aria-hidden', 'true');
  host.append(layer);
  const remove = () => {
    layer.remove();
    release();
    signal.removeEventListener('abort', remove);
  };
  const release = motion.track(remove);
  signal.addEventListener('abort', remove, { once:true });
  return { layer, remove };
}

function particle(layer, {x, y, size, color}, shape) {
  const node = layer.ownerDocument.createElement('span');
  node.className = 'gift-studio-particle gift-studio-particle--' + shape;
  Object.assign(node.style, { left:x, top:y, width:size + 'px', backgroundColor:color });
  layer.append(node);
  return node;
}

const motionScale = preset => ({ fast:.75, normal:1, slow:1.25 }[preset.speed] ?? 1);
const countFor = (count, preset) => preset.density === 'sparse' ? Math.ceil(count / 2) : count;

export function playStudioBurst(host, profile, preset, motion, signal) {
  if (!motion.enabled() || signal.aborted) return;
  const {layer,remove} = particleLayer(host, 'burst', 'petal', motion, signal);
  const {width,height} = host.getBoundingClientRect();
  const range = Math.min(width * .48, 460);
  const colors = profile.burstColors;
  const scale = motionScale(preset);
  const tasks = [];
  for (let i=0; i<countFor(58,preset); i++) {
    const angle = i * 2.39996, radius = range * (.38 + .62 * Math.random());
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius * .62 - 65;
    const rotation = Math.random() * 540 - 270;
    const node = particle(layer,{x:'50%',y:'53%',size:7 + Math.random() * 12,color:colors[i % colors.length]}, 'burst');
    tasks.push(motion.run(node, [
      {opacity:0, transform:'translate(-50%, -50%) scale(.15)'},
      {opacity:1, offset:.12},
      {opacity:1, transform:'translate(' + x + 'px, ' + y + 'px) rotate(' + rotation + 'deg)', offset:.5},
      {opacity:0, transform:'translate(' + x * 1.15 + 'px, ' + (y + 180) + 'px) rotate(' + (rotation + 100) + 'deg)'},
    ], {delay:650 + Math.random()*180,duration:(1350 + Math.random()*650)*scale, easing:'cubic-bezier(.12,.65,.24,1)',fill:'backwards'},signal));
  }
  for (let i=0; i<countFor(27,preset); i++) {
    const node = particle(layer,{x:Math.random()*100 + '%',y:'-40px',size:6 + Math.random()*11,color:colors[i % colors.length]},'shower');
    tasks.push(motion.run(node, [
      {opacity:0, transform:'translateY(0) rotate(10deg)'},
      {opacity:.84, offset:.12}, {opacity:.8, offset:.85},
      {opacity:0, transform:'translateY(' + (height + 50) + 'px) rotate(' + (Math.random()*720 - 360) + 'deg)'},
    ], {delay:750 + Math.random()*600,duration:(2500 + Math.random()*1500)*scale,easing:'linear',fill:'backwards'},signal));
  }
  void Promise.all(tasks).finally(remove);
}

export function playStudioFall(host, profile, preset, motion, signal) {
  if (!motion.enabled() || signal.aborted) return () => {};
  const controller = new AbortController();
  const active = AbortSignal.any([signal, controller.signal]);
  const {layer,remove} = particleLayer(host, 'fall', profile.fall, motion, active);
  const {height} = host.getBoundingClientRect();
  const scale = motionScale(preset);
  const isSnow = profile.fall === 'snow';
  const count = countFor(globalThis.matchMedia('(max-width: 649px)').matches ? 12 : 23,preset);
  const tasks = [];
  for (let i=0; i<count; i++) {
    const node = particle(layer,{x:i*37.73%100+'%', y:'-35px',
      size:isSnow ? 3+i%6 : 6+i%8,color:profile.fallColors[i%profile.fallColors.length]},profile.fall);
    tasks.push(motion.run(node, [
      {opacity:0,transform:'translate(0, -25px) rotate(0deg)'},
      {opacity:.65, offset:.12}, {opacity:.55, offset:.84},
      {opacity:0,transform:'translate('+(i%2 ? 60 : -75)+'px, '+(height+80)+'px) rotate(280deg)'},
    ], {delay:-((i*2700)%15000)*scale,duration:(10000+i%7*1300)*scale,easing:'linear',iterations:Infinity},active));
  }
  void Promise.all(tasks).finally(remove);
  return () => controller.abort();
}
