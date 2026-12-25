import type { HuntSpeciesDef } from '../shared/types.ts';

interface AnimalIllustrationProps {
  species: HuntSpeciesDef;
  size?: number;
}

export function AnimalIllustration({ species, size = 64 }: AnimalIllustrationProps) {
  const slug = species.slug;

  if (slug === 'ardilla-roja') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="50" cy="62" rx="20" ry="16" fill="#b45309" />
        <circle cx="68" cy="48" r="12" fill="#b45309" />
        <circle cx="74" cy="45" r="2" fill="#1e293b" />
        <path d="M 62 38 Q 65 30 72 32" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
        <path d="M 32 68 Q 18 52 24 35 Q 28 26 38 32 Q 42 35 38 48" fill="#d97706" />
        <ellipse cx="42" cy="74" rx="4" ry="8" fill="#92400e" />
        <ellipse cx="58" cy="74" rx="4" ry="8" fill="#92400e" />
      </svg>
    );
  }

  if (slug === 'conejo-monte') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="52" cy="64" rx="22" ry="15" fill="#a1887f" />
        <circle cx="68" cy="52" r="11" fill="#a1887f" />
        <ellipse cx="64" cy="34" rx="3.5" ry="12" fill="#8d6e63" />
        <ellipse cx="74" cy="36" rx="3.5" ry="12" fill="#8d6e63" />
        <circle cx="73" cy="50" r="2" fill="#1e293b" />
        <circle cx="33" cy="62" r="6" fill="#d7ccc8" />
        <ellipse cx="42" cy="74" rx="4" ry="7" fill="#6d4c41" />
        <ellipse cx="60" cy="74" rx="4" ry="7" fill="#6d4c41" />
      </svg>
    );
  }

  if (slug === 'liebre-iberica') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="64" rx="24" ry="14" fill="#8d6e63" />
        <circle cx="70" cy="50" r="11" fill="#8d6e63" />
        <ellipse cx="62" cy="28" rx="3" ry="15" transform="rotate(-15 62 28)" fill="#6d4c41" />
        <ellipse cx="76" cy="30" rx="3" ry="15" transform="rotate(10 76 30)" fill="#6d4c41" />
        <circle cx="76" cy="48" r="2" fill="#1e293b" />
        <ellipse cx="38" cy="74" rx="3.5" ry="8" fill="#5d4037" />
        <ellipse cx="58" cy="74" rx="3.5" ry="8" fill="#5d4037" />
      </svg>
    );
  }

  if (slug === 'zorro-comun') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="62" rx="22" ry="15" fill="#ea580c" />
        <polygon points="62,56 82,42 68,64" fill="#ea580c" />
        <circle cx="72" cy="48" r="2" fill="#1e293b" />
        <path d="M 30 62 Q 12 55 16 38 Q 20 48 30 56" fill="#f97316" />
        <path d="M 12 40 L 16 38 L 14 44 Z" fill="#ffffff" />
        <ellipse cx="40" cy="74" rx="4" ry="7" fill="#c2410c" />
        <ellipse cx="58" cy="74" rx="4" ry="7" fill="#c2410c" />
      </svg>
    );
  }

  if (slug === 'jabali-iberico') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="50" cy="60" rx="28" ry="18" fill="#3f3f46" />
        <circle cx="72" cy="52" r="14" fill="#27272a" />
        <circle cx="78" cy="48" r="2" fill="#facc15" />
        <path d="M 84 58 Q 89 60 86 63" stroke="#f4f4f5" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="38" cy="74" rx="5" ry="9" fill="#18181b" />
        <ellipse cx="62" cy="74" rx="5" ry="9" fill="#18181b" />
      </svg>
    );
  }

  if (slug === 'ciervo-comun') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="64" rx="26" ry="16" fill="#b45309" />
        <circle cx="70" cy="48" r="12" fill="#b45309" />
        <path d="M 72 38 Q 78 20 86 16 M 78 28 Q 88 28 94 24 M 76 34 Q 68 22 62 18" stroke="#78350f" strokeWidth="3" strokeLinecap="round" />
        <circle cx="76" cy="46" r="2" fill="#1e293b" />
        <ellipse cx="38" cy="76" rx="4.5" ry="9" fill="#92400e" />
        <ellipse cx="58" cy="76" rx="4.5" ry="9" fill="#92400e" />
      </svg>
    );
  }

  if (slug === 'lince-iberico') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="62" rx="24" ry="15" fill="#d97706" />
        <circle cx="70" cy="48" r="11" fill="#d97706" />
        <polygon points="62,37 68,20 74,36" fill="#b45309" />
        <polygon points="72,37 80,21 82,38" fill="#b45309" />
        <path d="M 68 20 L 68 14 M 78 21 L 78 15" stroke="#1e293b" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="75" cy="46" r="2" fill="#1e293b" />
        <ellipse cx="38" cy="74" rx="4" ry="8" fill="#b45309" />
        <ellipse cx="58" cy="74" rx="4" ry="8" fill="#b45309" />
      </svg>
    );
  }

  // default / oso-pardo
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="50" cy="60" rx="30" ry="20" fill="#78350f" />
      <circle cx="72" cy="48" r="15" fill="#78350f" />
      <circle cx="64" cy="35" r="5" fill="#451a03" />
      <circle cx="82" cy="35" r="5" fill="#451a03" />
      <circle cx="78" cy="46" r="2.5" fill="#fef08a" />
      <ellipse cx="36" cy="76" rx="6" ry="10" fill="#451a03" />
      <ellipse cx="64" cy="76" rx="6" ry="10" fill="#451a03" />
    </svg>
  );
}
