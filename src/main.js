import { Studio } from './studio/Studio.js';
import { bindControls } from './ui/controls.js';

const params = new URLSearchParams(window.location.search);
const renderMode = params.get('render') === '1';
const container = document.getElementById('app');

function showError(message) {
  const el = document.getElementById('error');
  el.textContent = message;
  el.hidden = false;
}

try {
  if (renderMode) {
    // Offline rendering: no loop, fixed size, 1:1 pixels. scripts/render.mjs drives this.
    document.body.classList.add('render-mode');
    const width = Number(params.get('w')) || 1280;
    const height = Number(params.get('h')) || 720;
    const studio = new Studio({ container, width, height, pixelRatio: 1, preserveDrawingBuffer: true });
    window.__studio = {
      ready: true,
      duration: studio.duration,
      renderFrameAt: (t) => studio.renderFrameAt(t),
    };
  } else {
    const studio = new Studio({ container });
    bindControls(studio);
    window.addEventListener('resize', () => studio.resize(container.clientWidth, container.clientHeight));
    studio.play();
    studio.start();
  }
} catch (err) {
  console.error(err);
  window.__studioError = String(err && err.message ? err.message : err);
  showError(`Could not start the 3D scene: ${window.__studioError}\n(Does your browser support WebGL?)`);
}
