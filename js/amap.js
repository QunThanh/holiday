// Amap search link; opens the Amap app on phones when installed. Pure.
export function amapUrl(place) {
  const q = place?.amapQuery || place?.name?.zh || place?.addressZh || place?.address
    || place?.name?.en || place?.name?.vi || '';
  return 'https://uri.amap.com/search?keyword=' + encodeURIComponent(q) + '&src=trip-itinerary';
}
