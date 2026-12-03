export function restorePhotoURL(id, thumb = false) {
  return new URL(`../../restore/${thumb ? 'thumb/' : ''}${id}.jpg`, import.meta.url).href;
}
