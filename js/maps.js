// Which map a place opens in: Amap on days spent in mainland China, Google Maps everywhere else. Pure.
import { amapUrl } from './amap.js';

const CHINA_TZ = 'Asia/Shanghai';

function googleQuery(place) {
  if (place?.amapQuery) return place.amapQuery;
  const name = place?.name?.vi || place?.name?.en || place?.name?.zh || '';
  return [name, place?.address || place?.addressZh || ''].filter(Boolean).join(', ');
}

/** @returns {{url: string, label: 'Amap'|'Maps'}} */
export function mapLink(place, { day, android } = {}) {
  if ((day?.tz ?? CHINA_TZ) === CHINA_TZ) return { url: amapUrl(place, { day, android }), label: 'Amap' };
  return { url: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(googleQuery(place)), label: 'Maps' };
}
