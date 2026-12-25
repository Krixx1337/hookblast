import './style.css';
import { startApp } from './shell/app';
import { fitInterface } from './shell/juice';
import { readLink } from './shell/link';

const root = document.querySelector<HTMLElement>('#ui')!;
const canvas = document.querySelector<HTMLCanvasElement>('#arena')!;

document.querySelector('#phone button')!.addEventListener('click', () => document.querySelector('#phone')!.remove());

new ResizeObserver(() => fitInterface(root, canvas.clientWidth, canvas.clientHeight)).observe(canvas);

/** Some files of this page are gone: `index.html` loads it again, or says so. */
const stale = () => 'stale' in document.documentElement.dataset;

startApp(root, canvas).then((app) => {
  if (stale()) return;
  document.querySelector('#loading')?.remove();
  history.replaceState(null, '');
  if (!import.meta.env.DEV) return;
  Object.assign(window, { party: app.dev });
  try {
    const link = readLink(location.search);
    if (link) app.dev.start(...link);
  } catch (error) { console.error('This link plays nothing.', error); }
}).catch((error: unknown) => {
  console.error(error);
  if (stale()) return;
  document.querySelector('#loading')!.innerHTML = 'The pool won’t fill.<small>Check that WebGL is on, then reload.</small>';
});
