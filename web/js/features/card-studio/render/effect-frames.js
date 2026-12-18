// Each frame in a prepared PNG occupies one square in a vertical strip.
export function playEffectFrames(image, delays, speed = 1) {
  image.getAnimations?.().forEach(animation => animation.cancel());
  image.classList.toggle('cs-effect-frames', Boolean(delays));
  if (!delays || !image.animate) return;
  const duration = delays.reduce((sum, delay) => sum + delay, 0);
  let elapsed = 0;
  const frames = delays.map((delay, index) => {
    const offset = elapsed / duration;
    elapsed += delay;
    return { offset, objectPosition: '50% ' + (index * 100 / (delays.length - 1)) + '%', easing: 'steps(1, end)' };
  });
  frames.push({ offset: 1, objectPosition: '50% 100%' });
  const animation = image.animate(frames, { duration, iterations: Infinity });
  animation.playbackRate = speed;
  if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) animation.pause();
  return animation;
}
