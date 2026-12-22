import './style.css';
import { startApp } from './shell/app';

const root = document.querySelector<HTMLElement>('#ui')!;
const canvas = document.querySelector('canvas')!;

// The interface is laid out in the arena's own 1280 × 720 pixels, then scaled with it.
new ResizeObserver(() => { root.style.scale = String(canvas.clientWidth / 1280); }).observe(canvas);

startApp(root, canvas).then((app) => {
  document.querySelector('#loading')?.remove();
  if (import.meta.env.DEV) Object.assign(window, { party: app.dev });
}).catch((error: unknown) => {
  console.error(error);
  document.querySelector('#loading')!.innerHTML = 'The pool won’t fill.<small>Check that WebGL is on, then reload.</small>';
});
