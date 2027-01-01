// The visual viewport can shrink for a software keyboard without the layout
// viewport changing. Confine scrolling to the panel, not the containing page.
export function keepFieldVisible(studio, panel, signal) {
  const viewport = globalThis.visualViewport;
  let frame;
  function measure() {
    const field = studio.ownerDocument.activeElement;
    const editing = panel.contains(field) && field.matches('textarea, input:not([type="range"],[type="file"],[type="checkbox"])');
    const h = viewport?.height ?? globalThis.innerHeight;
    const mobile = globalThis.innerWidth <= 860 && (!viewport || Math.abs(viewport.scale - 1) < .05);
    if (mobile && editing && globalThis.innerHeight > h + 80) {
      studio.style.maxHeight = h + 'px';
    } else studio.style.removeProperty('max-height');
    studio.toggleAttribute('data-short-input', mobile && editing && h <= 620);
    if (!mobile || !editing) return;
    const area = panel.getBoundingClientRect();
    const box = field.getBoundingClientRect();
    const offset = box.top - area.top;
    const room = Math.max(0, area.height - box.height);
    if (offset < 4 || offset > room - 4) panel.scrollTop += offset - Math.min(22, room / 2);
  }
  function schedule() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  }
  for (const event of ['focusin', 'focusout']) panel.addEventListener(event, schedule, { signal });
  globalThis.addEventListener('resize', schedule, { signal });
  viewport?.addEventListener('resize', schedule, { signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(frame), { once: true });
}
