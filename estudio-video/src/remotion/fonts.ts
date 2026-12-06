// Tipografías empaquetadas localmente (licencia SIL OFL) para que el render no dependa de internet.
import '@fontsource/montserrat/700.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/open-sans/400.css';
import '@fontsource/open-sans/600.css';
import { continueRender, delayRender } from 'remotion';

let started = false;
export function ensureFonts() {
  if (started || typeof document === 'undefined') return;
  started = true;
  const handle = delayRender('Cargando tipografías de marca');
  Promise.all([
    document.fonts.load('700 40px "Montserrat"'),
    document.fonts.load('800 40px "Montserrat"'),
    document.fonts.load('500 40px "Poppins"'),
    document.fonts.load('600 40px "Poppins"'),
    document.fonts.load('400 40px "Open Sans"'),
    document.fonts.load('600 40px "Open Sans"'),
  ])
    .then(() => continueRender(handle))
    .catch((e) => {
      console.error('No se pudieron cargar las tipografías', e);
      continueRender(handle);
    });
}
