import './style.css';
import { startApp } from './shell/app';
import { fitInterface } from './shell/juice';

const root = document.querySelector<HTMLElement>('#ui')!;
const canvas = document.querySelector<HTMLCanvasElement>('#arena')!;

new ResizeObserver(() => fitInterface(root, canvas.clientWidth, canvas.clientHeight)).observe(canvas);

startApp(root, canvas).then((app) => {
  document.querySelector('#loading')?.remove();
  if (import.meta.env.DEV) Object.assign(window, { party: app.dev });
}).catch((error: unknown) => {
  console.error(error);
  document.querySelector('#loading')!.innerHTML = 'The pool won’t fill.<small>Check that WebGL is on, then reload.</small>';
});
