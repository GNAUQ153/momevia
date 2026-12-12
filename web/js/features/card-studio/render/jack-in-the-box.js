export const JACK_IN_THE_BOX = 'jack-in-the-box';
export const JACK_SECONDS = 5;
const asset = name => '/assets/card-studio/jack-' + name + '.webp';
const clamp = value => Math.max(0, Math.min(1, value));

export function jackClownImage(document = globalThis.document) {
  return image(document, 'clown');
}

function image(document, name) {
  const node = document.createElement('img');
  node.src = asset(name);
  node.alt = '';
  node.draggable = false;
  return node;
}

export async function playJackInTheBox(host, envelope, { intensity, signal, onPop }) {
  const document = host.ownerDocument;
  const window = document.defaultView;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (signal.aborted || motion.matches) return;

  const clown = jackClownImage(document);
  const spring = image(document, 'spring');
  try { await Promise.all([clown.decode(), spring.decode()]); } catch { return; }
  if (signal.aborted || motion.matches || !host.isConnected) return;

  const layer = document.createElement('div');
  layer.className = 'cs-jack-surprise';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.visibility = 'hidden';
  layer.append(spring, clown);
  const scoped = Boolean(host.closest('dialog[open], .cs-studio'));
  if (scoped) layer.classList.add('cs-jack-surprise--scoped');
  (scoped ? host : document.body).append(layer);

  await new Promise(resolve => {
    let frame;
    let start;
    let stopAudio;
    function finish() {
      window.cancelAnimationFrame(frame);
      signal.removeEventListener('abort', finish);
      motion.removeEventListener('change', finish);
      stopAudio?.();
      layer.remove();
      resolve();
    }
    function draw(now) {
      start ??= now;
      const age = now - start;
      const duration = JACK_SECONDS * 1000;
      if (age >= duration || !host.isConnected) return finish();
      const mouth = envelope.mouthBounds;
      const bounds = layer.getBoundingClientRect();
      const width = layer.clientWidth;
      const height = layer.clientHeight;
      if (!bounds.width || !bounds.height) return finish();
      const mouthX = (mouth.left - bounds.left) * width / bounds.width;
      const mouthY = (mouth.top - bounds.top) * height / bounds.height;
      if (mouthX <= 0 || mouthX >= width || mouthY <= 0 || mouthY >= height) return finish();

      const progress = age / 1000;
      const recoil = 1 - Math.exp(-progress * 8) * Math.cos(progress * 21);
      const retract = clamp((duration - age) / 650);
      const travel = Math.min(1.24, recoil) * (retract * retract * (3 - 2 * retract));
      const entrance = clamp(age / 260);
      const impact = entrance * entrance * Math.exp(-Math.max(0, age - 260) / 410);
      const sway = Math.sin(progress * Math.PI * 2 * .86 + .18 * Math.sin(progress * 3)) * travel * (1 - impact * .9);
      const resting = Math.min(width * .68, height * .40, mouthY * .66, 355) * (.84 + .16 * intensity);
      const bodySize = Math.min(resting * (.12 + travel * .88), width * .65);
      const closeup = Math.min(width, height) * .90;
      const size = bodySize + (closeup - bodySize) * impact;
      const margin = size * (.69 - impact * .17);
      const tipX = mouthX * (1 - impact) + width / 2 * impact + sway * size * .075;
      const x = Math.max(margin, Math.min(width - margin, tipX));
      const lift = travel * Math.min(height * .21, Math.max(24, mouthY - resting));
      const baseline = Math.max(bodySize * 1.15, mouthY - lift + sway * 4);
      const y = baseline * (1 - impact) + (height / 2 + size * .45) * impact;
      const tilt = sway * 11;

      layer.style.clipPath = age < 130
        ? 'inset(0 0 ' + Math.max(0, height - mouthY) + 'px 0)' : 'none';
      layer.style.opacity = String(clamp(travel * 4));
      layer.style.setProperty('--jack-x', x + 'px');
      layer.style.setProperty('--jack-y', (y - size * .55) + 'px');
      spring.style.opacity = String(1 - impact * .9);
      spring.style.width = Math.max(1, size * .40) + 'px';
      spring.style.height = Math.max(1, mouthY - y + size * .035) + 'px';
      spring.style.transform = 'translate(' + mouthX + 'px, ' + mouthY + 'px) translate(-50%, -100%) skewX(' + tilt + 'deg)';
      clown.style.width = size + 'px';
      clown.style.transform = 'translate(' + x + 'px, ' + y + 'px) translate(-50%, -95%) perspective(650px) rotateY(' + tilt + 'deg) rotateZ(' + tilt + 'deg)';
      layer.style.visibility = 'visible';
      if (age === 0) stopAudio = onPop?.();
      frame = window.requestAnimationFrame(draw);
    }
    signal.addEventListener('abort', finish, { once: true });
    motion.addEventListener('change', finish, { once: true });
    frame = window.requestAnimationFrame(draw);
  });
}
