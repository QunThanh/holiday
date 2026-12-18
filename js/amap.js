// Amap links. Pure.
// On Android an intent:// link opens the Amap app directly (browsers do not hand uri.amap.com to the app)
// and falls back to the web page when Amap is not installed. The app search runs around the trip city,
// not around the phone: from Vietnam a plain search only finds places near the phone.
// Chinese keywords work best: Amap's English names rarely match the pinyin names found online.
const AMAP_PACKAGE = 'com.autonavi.minimap';
const SOURCE = 'trip-itinerary';

const IS_ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator?.userAgent ?? '');

// City centres (Amap coordinates) and city codes for the web search
export const CITIES = {
  shanghai: { lat: 31.2304, lon: 121.4737, code: '310000' },
  hangzhou: { lat: 30.2590, lon: 120.1600, code: '330100' },
  wuzhen: { lat: 30.7480, lon: 120.4880, code: '330483' },
};

const CITY_MARKERS = [
  ['wuzhen', /乌镇|桐乡|wuzhen|tongxiang|ô trấn|o tran/i],
  ['hangzhou', /杭州|西湖|hangzhou|hàng châu|hang chau/i],
  ['shanghai', /上海|shanghai|thượng hải|thuong hai/i],
];

function keyword(place) {
  return place?.amapQuery || place?.name?.zh || place?.addressZh || place?.address
    || place?.name?.en || place?.name?.vi || '';
}

/** The last city named in a text: on a travel day ("Ô Trấn → Hàng Châu") that is where the day ends. */
function lastCity(text) {
  const found = CITY_MARKERS
    .map(([city, re]) => {
      const hits = [...String(text ?? '').matchAll(new RegExp(re.source, 'gi'))];
      return { city, at: hits[hits.length - 1]?.index ?? -1 };
    })
    .filter((hit) => hit.at >= 0)
    .sort((a, b) => b.at - a.at);
  return found[0]?.city ?? null;
}

/** Which known city a place is in: from its own text first, then from the day's name, else null. */
export function placeCity(place, day) {
  const text = [
    place?.amapQuery, place?.name?.zh, place?.name?.en, place?.name?.vi,
    place?.address, place?.addressZh, place?.distanceFrom,
  ].filter(Boolean).join(' ');
  const hit = CITY_MARKERS.find(([, re]) => re.test(text));
  if (hit) return hit[0];
  return lastCity(day?.label) ?? lastCity(day?.alt);
}

/** Web search page; also the fallback of the Android app link. Unknown city: search everywhere. */
export function amapWebUrl(place, day) {
  const city = CITIES[placeCity(place, day)];
  return 'https://uri.amap.com/search?keyword=' + encodeURIComponent(keyword(place))
    + (city ? '&city=' + city.code : '') + '&src=' + SOURCE;
}

/**
 * Android intent that opens Amap's search around the trip city (around the phone when the city is unknown),
 * or the web page if the app is missing.
 */
export function amapAndroidUrl(place, day) {
  const city = CITIES[placeCity(place, day)];
  const query = 'sourceApplication=' + SOURCE + '&keywords=' + encodeURIComponent(keyword(place))
    + (city ? '&lat=' + city.lat + '&lon=' + city.lon : '') + '&dev=0';
  return 'intent://' + (city ? 'arroundpoi' : 'poi') + '?' + query
    + '#Intent;scheme=androidamap;package=' + AMAP_PACKAGE
    + ';S.browser_fallback_url=' + encodeURIComponent(amapWebUrl(place, day)) + ';end';
}

export function amapUrl(place, { day, android = IS_ANDROID } = {}) {
  if (android) return amapAndroidUrl(place, day);
  return amapWebUrl(place, day);
}

/** Intent links must not open a new tab first, or a blank tab is left behind. */
export function isAppLink(url) {
  return String(url ?? '').startsWith('intent:');
}
