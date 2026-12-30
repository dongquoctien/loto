/**
 * The built-in stickers move; a grid of them all moving at once stutters on a weak phone, so the
 * picker shows their still picture. Stickers an admin uploaded are shown as they are.
 */
export function stickerStill(url: string): string {
  return url.replace(/^\/stickers\/tet\/([a-z0-9-]+)\.svg$/, '/stickers/tet/png/$1.png');
}
