import '@fontsource/chakra-petch/latin-400.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import './room.css';
import { App } from './shell/app';

const host = document.getElementById('app');
if (!host) throw new Error('Missing #app');

App.start(host).catch((error: unknown) => {
  console.error(error);
  host.textContent = 'Hookblast could not start. This page needs WebGL.';
});
