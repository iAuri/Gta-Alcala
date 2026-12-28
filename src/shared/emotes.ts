export type AvatarEmoteId =
  | 'floss'
  | 'victory'
  | 'disco'
  | 'robot'
  | 'dab'
  | 'flip'
  | 'saludo'
  | 'risa';

export interface AvatarEmoteDef {
  id: AvatarEmoteId;
  label: string;
  emoji: string;
  category: 'baile' | 'anim';
  durationSec: number;
  accent: string;
}

export const AVATAR_EMOTES: AvatarEmoteDef[] = [
  {
    id: 'floss',
    label: 'El Floss',
    emoji: '🕺',
    category: 'baile',
    durationSec: 6.0,
    accent: 'from-violet-600 to-fuchsia-600',
  },
  {
    id: 'victory',
    label: 'Baile Victoria',
    emoji: '🏆',
    category: 'baile',
    durationSec: 6.0,
    accent: 'from-amber-500 to-orange-600',
  },
  {
    id: 'disco',
    label: 'Fiebre Disco',
    emoji: '🪩',
    category: 'baile',
    durationSec: 6.0,
    accent: 'from-pink-600 to-rose-600',
  },
  {
    id: 'robot',
    label: 'El Robot',
    emoji: '🤖',
    category: 'baile',
    durationSec: 6.0,
    accent: 'from-cyan-600 to-blue-600',
  },
  {
    id: 'dab',
    label: 'Dab Épico',
    emoji: '🔥',
    category: 'anim',
    durationSec: 3.2,
    accent: 'from-red-600 to-amber-600',
  },
  {
    id: 'flip',
    label: 'Mortal 360°',
    emoji: '🤸',
    category: 'anim',
    durationSec: 2.0,
    accent: 'from-emerald-600 to-teal-600',
  },
  {
    id: 'saludo',
    label: 'Saludo',
    emoji: '👋',
    category: 'anim',
    durationSec: 3.5,
    accent: 'from-sky-600 to-indigo-600',
  },
  {
    id: 'risa',
    label: 'Aplausos',
    emoji: '👏',
    category: 'anim',
    durationSec: 4.5,
    accent: 'from-yellow-500 to-amber-600',
  },
];

export const AVATAR_EMOTE_MAP: Record<AvatarEmoteId, AvatarEmoteDef> = Object.fromEntries(
  AVATAR_EMOTES.map((e) => [e.id, e]),
) as Record<AvatarEmoteId, AvatarEmoteDef>;

export function isValidAvatarEmoteId(value: unknown): value is AvatarEmoteId {
  return typeof value === 'string' && value in AVATAR_EMOTE_MAP;
}
