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

  if (slug === 'perdiz-roja') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="48" cy="60" rx="22" ry="16" fill="#9a7b5c" />
        <path d="M 30 62 Q 48 76 66 64 Q 54 54 34 56 Z" fill="#cbd5e1" />
        <path d="M 38 60 L 42 70 M 46 60 L 49 71 M 54 60 L 56 69" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="68" cy="44" r="11" fill="#a88b6d" />
        <path d="M 62 50 Q 68 58 76 50" stroke="#1e293b" strokeWidth="2.5" fill="#f8fafc" />
        <polygon points="78,43 88,46 78,49" fill="#dc2626" />
        <circle cx="72" cy="42" r="2" fill="#1e293b" />
        <circle cx="72" cy="42" r="3.5" stroke="#dc2626" strokeWidth="1" fill="none" />
        <path d="M 28 58 L 16 54 L 22 65 Z" fill="#b45309" />
        <path d="M 44 74 L 42 86 M 54 74 L 56 86" stroke="#dc2626" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (slug === 'escarabajo-dorado') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M 32 46 L 16 38 M 30 56 L 14 56 M 32 66 L 18 76" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" />
        <path d="M 68 46 L 84 38 M 70 56 L 86 56 M 68 66 L 82 76" stroke="#0f766e" strokeWidth="3" strokeLinecap="round" />
        <ellipse cx="50" cy="56" rx="19" ry="25" fill="#0d9488" />
        <ellipse cx="50" cy="56" rx="13" ry="20" fill="#14b8a6" />
        <path d="M 50 32 L 50 80" stroke="#064e3b" strokeWidth="2.5" />
        <ellipse cx="44" cy="48" rx="4" ry="9" fill="#fde047" opacity="0.55" />
        <circle cx="50" cy="28" r="9" fill="#0f766e" />
        <path d="M 45 21 Q 36 12 28 16 M 55 21 Q 64 12 72 16" stroke="#115e59" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="46" cy="27" r="1.8" fill="#fef08a" />
        <circle cx="54" cy="27" r="1.8" fill="#fef08a" />
      </svg>
    );
  }

  if (slug === 'buho-real') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="50" cy="60" rx="22" ry="24" fill="#92400e" />
        <ellipse cx="50" cy="64" rx="14" ry="17" fill="#d97706" />
        <path d="M 40 60 L 44 63 M 50 58 L 54 61 M 44 68 L 48 71 M 52 67 L 56 70" stroke="#78350f" strokeWidth="2" strokeLinecap="round" />
        <path d="M 28 52 Q 16 62 24 76 Q 32 68 32 56 Z" fill="#78350f" />
        <path d="M 72 52 Q 84 62 76 76 Q 68 68 68 56 Z" fill="#78350f" />
        <circle cx="50" cy="36" r="16" fill="#92400e" />
        <polygon points="34,26 28,12 43,23" fill="#451a03" />
        <polygon points="66,26 72,12 57,23" fill="#451a03" />
        <circle cx="43" cy="36" r="6" fill="#fbbf24" />
        <circle cx="57" cy="36" r="6" fill="#fbbf24" />
        <circle cx="43" cy="36" r="2.8" fill="#0f172a" />
        <circle cx="57" cy="36" r="2.8" fill="#0f172a" />
        <polygon points="47,42 53,42 50,49" fill="#f59e0b" />
        <path d="M 42 84 L 38 88 M 44 84 L 44 88 M 56 84 L 56 88 M 58 84 L 62 88" stroke="#451a03" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (slug === 'mantis-orquidea') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M 38 66 L 20 82 M 48 64 L 36 86 M 56 58 L 76 72" stroke="#15803d" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="36" cy="64" rx="18" ry="8" transform="rotate(-18 36 64)" fill="#22c55e" />
        <path d="M 50 56 L 64 32" stroke="#16a34a" strokeWidth="7" strokeLinecap="round" />
        <path d="M 60 44 L 78 52 L 70 64" stroke="#4ade80" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 58 48 L 74 58 L 66 68" stroke="#15803d" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <polygon points="58,22 76,22 67,38" fill="#4ade80" />
        <circle cx="59" cy="24" r="3.5" fill="#14532d" />
        <circle cx="75" cy="24" r="3.5" fill="#14532d" />
        <path d="M 62 20 Q 52 8 44 10 M 72 20 Q 82 8 90 10" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (slug === 'mariposa-nocturna') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M 50 48 C 30 22 8 28 12 52 C 16 66 36 66 50 58 Z" fill="#a21caf" />
        <path d="M 50 48 C 70 22 92 28 88 52 C 84 66 64 66 50 58 Z" fill="#a21caf" />
        <path d="M 48 56 C 28 60 20 78 34 84 C 44 86 48 72 50 64 Z" fill="#6b21a8" />
        <path d="M 52 56 C 72 60 80 78 66 84 C 56 86 52 72 50 64 Z" fill="#6b21a8" />
        <circle cx="28" cy="46" r="7" fill="#f0abfc" />
        <circle cx="28" cy="46" r="3" fill="#4a044e" />
        <circle cx="72" cy="46" r="7" fill="#f0abfc" />
        <circle cx="72" cy="46" r="3" fill="#4a044e" />
        <ellipse cx="50" cy="54" rx="5" ry="18" fill="#3b0764" />
        <path d="M 48 36 Q 38 20 30 22 M 52 36 Q 62 20 70 22" stroke="#f0abfc" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (slug === 'lobo-iberico') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M 28 62 Q 12 58 14 42 Q 22 50 30 56" fill="#64748b" />
        <ellipse cx="48" cy="60" rx="24" ry="15" fill="#64748b" />
        <path d="M 30 52 Q 48 44 64 52 L 56 62 L 32 62 Z" fill="#475569" />
        <polygon points="62,56 84,46 68,62" fill="#94a3b8" />
        <circle cx="68" cy="46" r="11" fill="#64748b" />
        <polygon points="60,39 64,22 71,36" fill="#475569" />
        <polygon points="71,37 78,22 79,38" fill="#475569" />
        <circle cx="73" cy="44" r="2.2" fill="#fbbf24" />
        <circle cx="84" cy="46" r="2" fill="#0f172a" />
        <ellipse cx="38" cy="74" rx="4" ry="9" fill="#475569" />
        <ellipse cx="58" cy="74" rx="4" ry="9" fill="#475569" />
      </svg>
    );
  }

  if (slug === 'aguila-imperial') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M 44 48 L 8 24 L 18 42 L 10 50 L 34 56 Z" fill="#451a03" />
        <path d="M 56 48 L 92 24 L 82 42 L 90 50 L 66 56 Z" fill="#451a03" />
        <path d="M 36 42 Q 26 36 18 32" stroke="#f8fafc" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M 64 42 Q 74 36 82 32" stroke="#f8fafc" strokeWidth="4.5" strokeLinecap="round" />
        <ellipse cx="50" cy="54" rx="13" ry="18" fill="#78350f" />
        <path d="M 42 70 L 50 86 L 58 70 Z" fill="#292524" />
        <circle cx="50" cy="34" r="10" fill="#d97706" />
        <polygon points="50,35 62,38 50,42" fill="#facc15" />
        <circle cx="54" cy="32" r="2" fill="#0f172a" />
      </svg>
    );
  }

  if (slug === 'luciernaga-astral') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="50" r="38" fill="#f472b6" opacity="0.2" />
        <circle cx="48" cy="70" r="16" fill="#fde047" opacity="0.45" />
        <ellipse cx="30" cy="40" rx="22" ry="10" transform="rotate(-24 30 40)" fill="#f0abfc" opacity="0.82" />
        <ellipse cx="70" cy="40" rx="22" ry="10" transform="rotate(24 70 40)" fill="#67e8f9" opacity="0.82" />
        <ellipse cx="50" cy="48" rx="8" ry="14" fill="#4c1d95" />
        <circle cx="50" cy="68" r="9.5" fill="#fef08a" />
        <circle cx="50" cy="68" r="5" fill="#ffffff" />
        <circle cx="50" cy="32" r="7" fill="#db2777" />
        <path d="M 46 26 Q 36 12 28 16 M 54 26 Q 64 12 72 16" stroke="#fde047" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="20" cy="22" r="2" fill="#fef08a" />
        <circle cx="82" cy="26" r="2.2" fill="#67e8f9" />
        <circle cx="76" cy="76" r="2" fill="#f472b6" />
      </svg>
    );
  }

  if (slug === 'ciervo-albino') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="52" r="36" fill="#bae6fd" opacity="0.32" />
        <ellipse cx="48" cy="64" rx="25" ry="15" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="1.5" />
        <circle cx="70" cy="46" r="12" fill="#ffffff" stroke="#cbd5e1" strokeWidth="1.5" />
        <path d="M 70 34 Q 76 16 86 12 M 76 24 Q 87 23 94 18 M 72 30 Q 64 18 56 14" stroke="#38bdf8" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M 64 35 Q 58 22 50 18" stroke="#7dd3fc" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="75" cy="44" r="2.3" fill="#0284c7" />
        <ellipse cx="38" cy="76" rx="4.2" ry="9" fill="#e2e8f0" />
        <ellipse cx="58" cy="76" rx="4.2" ry="9" fill="#e2e8f0" />
        <circle cx="24" cy="36" r="2.2" fill="#e0f2fe" />
        <circle cx="86" cy="60" r="2" fill="#7dd3fc" />
      </svg>
    );
  }

  if (slug === 'ciervo-volante-oro') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="52" r="36" fill="#fbbf24" opacity="0.24" />
        <path d="M 32 54 L 14 48 M 30 64 L 12 66 M 34 74 L 18 82" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
        <path d="M 68 54 L 86 48 M 70 64 L 88 66 M 66 74 L 82 82" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
        <path d="M 42 36 Q 28 18 40 10 M 36 22 L 46 20" stroke="#f59e0b" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 58 36 Q 72 18 60 10 M 64 22 L 54 20" stroke="#f59e0b" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx="50" cy="62" rx="18" ry="22" fill="#d97706" />
        <ellipse cx="50" cy="62" rx="12" ry="17" fill="#fbbf24" />
        <path d="M 50 42 L 50 84" stroke="#78350f" strokeWidth="2.5" />
        <circle cx="50" cy="39" r="10" fill="#b45309" />
        <circle cx="45" cy="38" r="2" fill="#fef08a" />
        <circle cx="55" cy="38" r="2" fill="#fef08a" />
      </svg>
    );
  }

  if (slug === 'espiritu-alcornocal') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="50" cy="48" r="38" fill="#dc2626" opacity="0.22" />
        <circle cx="50" cy="42" r="26" fill="#991b1b" opacity="0.35" />
        <path d="M 28 84 Q 32 54 50 46 Q 68 54 72 84 Q 58 78 50 88 Q 42 78 28 84 Z" fill="#18181b" />
        <path d="M 38 38 Q 22 24 18 12 M 28 24 L 34 14 M 62 38 Q 78 24 82 12 M 72 24 L 66 14" stroke="#ef4444" strokeWidth="3.5" strokeLinecap="round" />
        <ellipse cx="50" cy="44" rx="14" ry="16" fill="#09090b" stroke="#dc2626" strokeWidth="1.5" />
        <ellipse cx="44" cy="42" rx="3.2" ry="2.2" fill="#fca5a5" />
        <ellipse cx="56" cy="42" rx="3.2" ry="2.2" fill="#fca5a5" />
        <circle cx="44" cy="42" r="1.5" fill="#dc2626" />
        <circle cx="56" cy="42" r="1.5" fill="#dc2626" />
        <circle cx="50" cy="54" r="2.5" fill="#ef4444" opacity="0.85" />
        <circle cx="24" cy="64" r="2.5" fill="#ef4444" opacity="0.7" />
        <circle cx="76" cy="58" r="2" fill="#fca5a5" opacity="0.8" />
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
