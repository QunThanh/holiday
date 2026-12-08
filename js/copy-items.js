// Entries of the copy dropdown for a place (placeIndex >= 0) or the card title (-1). Pure.
export function copyItems(card, placeIndex) {
  if (!card) return [];
  const raw = placeIndex >= 0 ? placeEntries(card?.places?.[placeIndex]) : titleEntries(card);
  if (!raw) return [];

  const seen = new Set();
  return raw
    .map(([label, value]) => ({ label, value: String(value ?? '').trim() }))
    .filter((item) => {
      if (!item.value || seen.has(item.value)) return false;
      seen.add(item.value);
      return true;
    });
}

function placeEntries(p) {
  if (!p) return null;
  const zh = p?.name?.zh ?? '';
  const addrZh = p?.addressZh ?? '';
  return [
    ['Tên tiếng Trung', zh],
    ['Địa chỉ tiếng Trung', addrZh],
    ['Tên và địa chỉ tiếng Trung (đưa tài xế)', zh && addrZh ? `${zh}\n${addrZh}` : ''],
    ['Tên tiếng Anh', p?.name?.en],
    ['Địa chỉ', p?.address],
    ['Tên tiếng Việt', p?.name?.vi],
  ];
}

function titleEntries(card) {
  return [
    ['Tên tiếng Trung', card?.title?.zh],
    ['Tên tiếng Anh', card?.title?.en],
    ['Tên tiếng Việt', card?.title?.vi],
  ];
}
