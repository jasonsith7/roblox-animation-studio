const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

/** Connects the on-screen controls and keyboard shortcuts to a Studio. */
export function bindControls(studio) {
  const $ = (id) => document.getElementById(id);
  const playBtn = $('btn-play');
  const restartBtn = $('btn-restart');
  const cameraBtn = $('btn-camera');
  const scrub = $('scrub');
  const timeLabel = $('time');
  const shotLabel = $('shot');

  scrub.max = String(studio.duration);

  playBtn.addEventListener('click', () => studio.toggle());
  restartBtn.addEventListener('click', () => studio.restart());
  cameraBtn.addEventListener('click', () => studio.cameraRig.toggleMode());
  scrub.addEventListener('input', () => studio.seek(Number(scrub.value), { silent: true }));

  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement && e.key === ' ') e.target.blur();
    switch (e.key.toLowerCase()) {
      case ' ':
        e.preventDefault();
        studio.toggle();
        break;
      case 'r':
        studio.restart();
        break;
      case 'f':
        studio.cameraRig.toggleMode();
        break;
      case 'arrowleft':
        studio.seek(studio.timeline.time - 1, { silent: true });
        break;
      case 'arrowright':
        studio.seek(studio.timeline.time + 1, { silent: true });
        break;
      default:
    }
  });

  studio.onFrame = () => {
    const { time, playing } = studio.timeline;
    playBtn.textContent = playing ? 'Pause' : 'Play';
    cameraBtn.textContent = studio.cameraRig.mode === 'cinematic' ? 'Camera: Cinematic' : 'Camera: Free';
    if (document.activeElement !== scrub) scrub.value = String(time);
    timeLabel.textContent = `${fmt(time)} / ${fmt(studio.duration)}`;
    shotLabel.textContent =
      studio.cameraRig.mode === 'cinematic' ? `Shot: ${studio.cameraRig.currentShot.name}` : 'Drag to orbit, right-drag to pan, wheel to zoom';
  };
}
