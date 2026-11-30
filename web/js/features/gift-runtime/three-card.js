import {
  AmbientLight, CanvasTexture, DirectionalLight, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, WebGLRenderer,
} from 'three';
import { buildThreeArt } from './three-art.js';
import { loadThreePrint } from './three-print.js';

// Bóng tiếp xúc dựng bằng texture nhẹ để đặt vật thể lên mặt bàn, không cần shadow map.
function makeShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ink = canvas.getContext('2d');
  if (!ink) return null;
  const gradient = ink.createRadialGradient(64, 64, 6, 64, 64, 63);
  gradient.addColorStop(0, 'rgba(58, 38, 24, .27)');
  gradient.addColorStop(.56, 'rgba(58, 38, 24, .16)');
  gradient.addColorStop(1, 'rgba(58, 38, 24, 0)');
  ink.fillStyle = gradient;
  ink.fillRect(0, 0, 128, 128);
  const texture = new CanvasTexture(canvas);
  const plane = new Mesh(new PlaneGeometry(3.6, 2.6), new MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false,
  }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -.84;
  return plane;
}

export function mountThreeCard(host, data, signal, { observe = false, onContextLoss } = {}) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.threeCard = data.kind;
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false });
  if (!context || signal.aborted) return null;
  let renderer, art, shadow, stop, resizeObserver, disposed = false;
  const printLifetime = new AbortController();
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener('abort', dispose);
    canvas.removeEventListener('webglcontextlost', lost);
    stop?.(false);
    resizeObserver?.disconnect();
    printLifetime.abort();
    art?.dispose();
    shadow?.geometry.dispose();
    shadow?.material.map.dispose();
    shadow?.material.dispose();
    renderer?.dispose();
    if (!context.isContextLost()) context.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.remove();
  };
  const lost = event => {
    event.preventDefault();
    dispose();
    onContextLoss?.();
  };
  try {
    renderer = new WebGLRenderer({ canvas, context, alpha: true });
    renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 1.5));
    const scene = new Scene();
    const camera = new PerspectiveCamera(34, 1, .1, 30);
    if (data.envelopeOnly) {
      camera.position.set(.23, .28, 3.95);
      camera.lookAt(0, .02, 0);
    } else {
      camera.position.set(3.15, 2.73, 6.37);
      camera.lookAt(0, .28, .05);
    }
    const key = new DirectionalLight(0xffebd8, 3.1);
    key.position.set(2, 4, 5);
    const fill = new DirectionalLight(0xc6d5ff, 1.25);
    fill.position.set(-3, 1, -2);
    scene.add(new AmbientLight(0xfff0e3, 1.1), key, fill);
    shadow = makeShadow();
    if (shadow) scene.add(shadow);
    let angle = data.settings?.angle ?? -18;
    let progress = 0, paperImage;
    const render = () => renderer.render(scene, camera);
    const pose = () => {
      art.open(progress);
      art.root.rotation.y = angle * Math.PI / 180 + (data.envelopeOnly ? 0 : progress * .42);
      render();
    };
    function setDesign(next) {
      if (disposed) return;
      const replacement = buildThreeArt(next);
      if (art) {
        scene.remove(art.root);
        art.dispose();
      }
      art = replacement;
      if (paperImage) art.print(paperImage);
      scene.add(art.root);
      angle = next.settings?.angle ?? -18;
      canvas.dataset.threeCard = next.kind;
      if (next.settings) {
        canvas.dataset.angle = String(angle);
        canvas.dataset.palette = next.settings.palette;
        canvas.dataset.finish = next.settings.finish;
      }
      pose();
    }
    const fit = () => {
      if (disposed) return;
      const width = Math.max(1, Math.min(host.clientWidth, 580));
      const height = Math.max(1, Math.min(host.clientHeight, 460));
      camera.aspect = width / height;
      // Giữ đủ chỗ cho bìa mở ngang trên màn hình nhỏ.
      const minimumFov = data.settings ? 40 : 34;
      const horizontal = data.settings ? .35 : .32;
      camera.fov = Math.max(minimumFov, 360 / Math.PI * Math.atan(Math.tan(horizontal) / camera.aspect));
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      render();
    };
    setDesign(data);
    host.append(canvas);
    fit();
    if (observe) {
      resizeObserver = new ResizeObserver(fit);
      resizeObserver.observe(host);
    }
    if (data.print) {
      void loadThreePrint(data.print, printLifetime.signal).then(image => {
        if (!disposed && image) {
          paperImage = image;
          art.print(image);
          canvas.dataset.threePrint = 'scene';
          render();
        }
      }).catch(() => {});
    }

    canvas.addEventListener('webglcontextlost', lost, { once: true });
    signal.addEventListener('abort', dispose, { once: true });
    return {
      dispose,
      setDesign,
      setAngle(value) {
        if (disposed) return;
        angle = value;
        canvas.dataset.angle = String(value);
        pose();
      },
      seek(value) {
        if (disposed) return;
        stop?.(false);
        progress = value;
        pose();
      },
      play(active) {
        return new Promise(resolve => {
          if (disposed || active.aborted || signal.aborted) { resolve(false); return; }
          stop?.(false);
          progress = 0;
          let frame, start;
          const finish = success => {
            globalThis.cancelAnimationFrame(frame);
            active.removeEventListener('abort', cancel);
            stop = null;
            resolve(success);
          };
          const cancel = () => finish(false);
          stop = finish;
          active.addEventListener('abort', cancel, { once: true });
          const tick = time => {
            start ??= time;
            progress = Math.min(1, (time - start) / 1050);
            try {
              pose();
            } catch {
              finish(false);
              return;
            }
            if (progress < 1) frame = globalThis.requestAnimationFrame(tick);
            else finish(true);
          };
          frame = globalThis.requestAnimationFrame(tick);
        });
      },
    };
  } catch {
    dispose();
    return null;
  }
}
