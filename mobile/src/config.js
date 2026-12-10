// URL del backend.
// - Desarrollo (Expo Go): se toma de EXPO_PUBLIC_API_URL en mobile/.env; si falta, usa la IP de ejemplo.
//   En el teléfono "localhost" es el propio teléfono: usa la IP de tu PC.
// - Builds para instalar (EAS): la URL viene de eas.json y DEBE ser https://
//   (Android e iOS bloquean http:// en apps publicadas).
const URL_DESARROLLO = 'http://192.168.100.5:4000';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (__DEV__ ? URL_DESARROLLO : '')).replace(/\/+$/, '');

if (!API_URL) {
  console.error('Falta EXPO_PUBLIC_API_URL: configura la URL del servidor en eas.json antes de compilar.');
}

// Centro aproximado de la cabecera municipal de Mexticacán, Jalisco
export const CENTRO_MEXTICACAN = { latitude: 21.2667, longitude: -102.7833 };

export const COLORES = {
  guinda: '#7A1F2B',
  guindaClaro: '#A83A43',
  beige: '#EEE4D2',
  fondo: '#F7F3EB',
  texto: '#302A27',
  muted: '#71675E',
  borde: '#E4D9C8',
  rojo: '#A32632',
  blanco: '#FFFFFF',
};
