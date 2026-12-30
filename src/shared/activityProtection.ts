/**
 * Single source of truth for activities that grant PvP damage/kill protection.
 * While a player is engaged in any money-making or active mini-game activity,
 * other players cannot damage or kill them.
 */
const PROTECTED_ACTIVITY_KEYWORDS = [
  'mina',
  'carrera online',
  'pescando',
  'pesca',
  'cazando',
  'caza',
  'mercadona',
  'ganadera',
  'ganaderia',
  'bosques',
  'bosque perdido',
  'sendero del ídolo',
  'sendero del idolo',
  'templo del pinar',
  'ritmo musical',
  'pasos al ritmo',
  'alta mar',
  'navegando',
  'atracciones',
  'feria',
  'mundos',
  'mundo saltarín',
  'mundo saltarin',
  'la coracha',
  'área sur',
  'area sur',
  'backdooms',
  'backrooms',
  'salón',
  'salon',
  'abriendo cofre',
  'en su casa',
  'en negocios',
  'en misiones',
  'en la iglesia',
  'boutique cristal',
  'concesionario',
];

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const NORMALIZED_KEYWORDS = PROTECTED_ACTIVITY_KEYWORDS.map(normalizeText);

export function isProtectedMoneyActivity(activity: string | null | undefined): boolean {
  if (!activity) return false;
  const norm = normalizeText(activity);
  if (!norm) return false;
  return NORMALIZED_KEYWORDS.some((kw) => norm.includes(kw));
}

export const ACTIVITY_PROTECTION_MESSAGE = 'Protección por actividad';
