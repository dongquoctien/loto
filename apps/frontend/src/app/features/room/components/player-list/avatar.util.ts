// Initials circle used wherever a player has no avatar image.
const AVATAR_COLORS = [
  '#9e1b16', '#c75b12', '#1f5d3a', '#6a4c93', '#2b55b5', '#b83273', '#4f6b14', '#8a6d00',
];

export function avatarColor(userId: number | null | undefined): string {
  return AVATAR_COLORS[Math.abs(userId ?? 0) % AVATAR_COLORS.length];
}

export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = [...words[0]][0];
  const last = words.length > 1 ? [...words[words.length - 1]][0] : '';
  return (first + last).toUpperCase();
}
