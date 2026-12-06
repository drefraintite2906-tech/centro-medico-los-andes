/**
 * Marca de Centro Médico Los Andes.
 * Colores tomados de la hoja de estilos del sitio oficial (src/assets/css/styles.css del sitio).
 * El HEX exacto del logo debe confirmarse cuando la clínica entregue el archivo vectorial.
 */
export const brand = {
  organization: 'Centro Médico Los Andes',
  shortName: 'CMLA',
  slogan: 'Tu Salud es Primero',
  logo: {
    // Ruta relativa a la raíz de estudio-video/. Fondo blanco: usar solo sobre blanco.
    path: 'assets/logos/logo-cmla.jpg',
    width: 665,
    height: 332,
    background: 'white' as const,
  },
  colors: {
    navy: '#102D54',
    navy900: '#0B2140',
    navy700: '#1A3D6B',
    blue: '#3276AC',
    blue600: '#2A6597',
    sky: '#EAF2F9',
    gray: '#F4F6F8',
    white: '#FFFFFF',
    ink: '#1B2635',
    muted: '#5B6B7F',
    whatsapp: '#1FA855',
    draft: '#C0392B',
  },
  fonts: {
    heading: '"Montserrat", sans-serif', // Montserrat Bold: titulares
    secondary: '"Poppins", sans-serif', // Poppins Medium: textos secundarios
    body: '"Open Sans", sans-serif', // Open Sans: textos informativos
  },
} as const;

export type Brand = typeof brand;
