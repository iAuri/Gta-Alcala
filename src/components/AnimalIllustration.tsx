import { useId, useState } from 'react';
import type { HuntSpeciesDef } from '../shared/types.ts';
import { getHuntPhotoUrl } from '../lib/assets.ts';

interface AnimalIllustrationProps {
  species: HuntSpeciesDef;
  size?: number;
  className?: string;
  /** 'photo' renders generated wildlife photography for flagship species (with vector fallback). */
  variant?: 'vector' | 'photo';
}

export function AnimalIllustration({
  species,
  size = 64,
  className = '',
  variant = 'vector',
}: AnimalIllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const [imgError, setImgError] = useState(false);

  const photoUrl = variant === 'photo' ? getHuntPhotoUrl(species.slug) : null;
  if (photoUrl && !imgError) {
    return (
      <img
        src={photoUrl}
        alt={species.name}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`block object-cover select-none ${className}`}
        style={{ width: size, height: Math.round(size * 0.75) }}
      />
    );
  }

  const slug = species.slug;
  const g1 = `hg1-${uid}`;
  const g2 = `hg2-${uid}`;
  const g3 = `hg3-${uid}`;
  const sh = `hsh-${uid}`;

  const shadowDef = (
    <filter id={sh} x="-15%" y="-15%" width="130%" height="135%">
      <feDropShadow dx="0" dy="2" stdDeviation="1.6" floodColor="#050806" floodOpacity="0.6" />
    </filter>
  );

  // 1. ARDILLA ROJA — Detailed Iberian red squirrel with tufted ears & plumed tail
  if (slug === 'ardilla-roja') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8A3310" />
            <stop offset="52%" stopColor="#C85D22" />
            <stop offset="100%" stopColor="#E49650" />
          </linearGradient>
          <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9E3C12" />
            <stop offset="65%" stopColor="#D66B28" />
            <stop offset="100%" stopColor="#6D280C" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Plumed curved tail */}
          <path d="M35 72 C12 68, 8 42, 22 24 C30 14, 44 18, 42 32 C40 42, 28 46, 36 58 Z" fill={`url(#${g2})`} stroke="#451A03" strokeWidth="0.9" />
          <path d="M22 60 Q14 44 26 28 M27 56 Q20 42 32 30 M18 48 Q16 36 25 25" stroke="#F6C38D" strokeWidth="0.8" opacity="0.55" strokeLinecap="round" fill="none" />
          {/* Rear haunch & paw */}
          <path d="M34 69 C32 58, 44 54, 52 64 C52 74, 46 80, 38 82 L30 83 Q30 78 36 77 Z" fill="#7D300F" />
          {/* Torso */}
          <path d="M34 70 C36 54, 52 46, 66 49 C74 51, 78 57, 74 66 C69 75, 52 78, 34 70 Z" fill={`url(#${g1})`} stroke="#451A03" strokeWidth="0.8" />
          {/* Creamy chest & belly */}
          <path d="M47 72 C55 68, 66 64, 71 57 C72 64, 65 73, 52 75 Z" fill="#F8EDE0" opacity="0.9" />
          {/* Front paw */}
          <path d="M63 66 L70 74 L74 75 L73 77 L66 77 L58 68 Z" fill="#A04215" />
          {/* Sculpted head */}
          <path d="M60 49 C60 39, 71 34, 80 41 C84 44, 86 48, 82 51 C76 55, 65 55, 60 49 Z" fill={`url(#${g1})`} stroke="#451A03" strokeWidth="0.7" />
          {/* Signature red squirrel ear tufts */}
          <path d="M64 38 L61 24 L69 34 Z" fill="#7D2F0E" />
          <path d="M61 24 L59 18 M62 24 L62 17" stroke="#5A2008" strokeWidth="1" strokeLinecap="round" />
          <path d="M71 37 L70 25 L76 36 Z" fill="#9E3E14" />
          <path d="M70 25 L70 19" stroke="#5A2008" strokeWidth="0.9" strokeLinecap="round" />
          {/* Fur grain */}
          <path d="M44 58 Q50 56 54 60 M50 53 Q58 51 62 55 M40 64 Q48 62 52 66" stroke="#6D280C" strokeWidth="0.7" opacity="0.45" strokeLinecap="round" fill="none" />
          {/* Eye, nose & whiskers */}
          <circle cx="76.5" cy="43.5" r="2.6" fill="#140D09" stroke="#3D1C0E" strokeWidth="0.6" />
          <circle cx="77.2" cy="42.7" r="0.85" fill="#FFFFFF" />
          <ellipse cx="83.6" cy="46.2" rx="1.5" ry="1.1" fill="#1C1410" />
          <path d="M81 48 L91 49 M81 49 L90 52" stroke="#3B2518" strokeWidth="0.55" opacity="0.65" />
        </g>
      </svg>
    );
  }

  // 2. CONEJO DE MONTE — Wild European rabbit
  if (slug === 'conejo-monte') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#695848" />
            <stop offset="55%" stopColor="#A28D78" />
            <stop offset="100%" stopColor="#E6DED3" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Fluffy white-tipped tail */}
          <path d="M27 65 C19 62, 18 52, 26 51 C31 51, 33 58, 30 66 Z" fill="#F1ECE4" stroke="#5A4B3C" strokeWidth="0.7" />
          {/* Ears (back & front with dark tips) */}
          <path d="M62 42 C57 26, 61 13, 66 15 C70 17, 69 30, 67 42 Z" fill="#7D6A57" stroke="#3E3228" strokeWidth="0.7" />
          <path d="M64 16 Q66 12 68 18 L66 24 Z" fill="#2A221B" opacity="0.75" />
          <path d="M67 43 C65 27, 72 15, 77 18 C80 20, 77 33, 72 44 Z" fill="#9E8974" stroke="#3E3228" strokeWidth="0.7" />
          <path d="M69 40 C69 29, 73 22, 75 23 C75 29, 73 36, 71 41 Z" fill="#D5B2A8" opacity="0.7" />
          {/* Body */}
          <path d="M26 67 C28 48, 49 41, 66 47 C74 50, 76 62, 70 72 C62 78, 39 79, 26 67 Z" fill={`url(#${g1})`} stroke="#40352B" strokeWidth="0.8" />
          {/* Strong hind leg */}
          <path d="M32 69 C28 57, 42 52, 49 62 C50 70, 44 77, 36 80 L23 82 Q23 76 32 76 Z" fill="#8C7763" stroke="#40352B" strokeWidth="0.6" />
          {/* Front leg */}
          <path d="M58 70 L60 80 L67 81 L66 77 L64 68 Z" fill="#8F7A66" stroke="#40352B" strokeWidth="0.6" />
          {/* Rufous nape patch */}
          <path d="M58 46 Q64 49 66 56 Q60 56 54 50 Z" fill="#B57B4C" opacity="0.6" />
          {/* Head */}
          <path d="M60 49 C61 39, 74 36, 84 44 C88 47, 87 53, 81 56 C73 59, 64 56, 60 49 Z" fill={`url(#${g1})`} stroke="#40352B" strokeWidth="0.75" />
          {/* Fur mottling */}
          <path d="M38 56 Q45 53 52 57 M34 63 Q41 60 48 64 M48 61 Q54 59 59 63" stroke="#4A3E32" strokeWidth="0.7" opacity="0.4" strokeLinecap="round" fill="none" />
          {/* Eye, nose & whiskers */}
          <ellipse cx="75.5" cy="45.8" rx="3" ry="2.7" fill="#1C1410" stroke="#3D3228" strokeWidth="0.6" />
          <circle cx="76.4" cy="44.9" r="0.9" fill="#FFFFFF" />
          <path d="M84.2 47.6 L86.5 48.2 L84.8 49.8 Z" fill="#C48F8A" />
          <path d="M83 51 L93 51 M83 52.5 L92 54.5" stroke="#453A30" strokeWidth="0.5" opacity="0.6" />
        </g>
      </svg>
    );
  }

  // 3. LIEBRE IBÉRICA — Sleek long-legged Iberian hare with black-tipped ears
  if (slug === 'liebre-iberica') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6E4E34" />
            <stop offset="56%" stopColor="#B68A5C" />
            <stop offset="100%" stopColor="#F5F0E8" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Long black-tipped hare ears */}
          <path d="M62 39 C54 20, 56 8, 61 9 C66 10, 68 25, 67 39 Z" fill="#9E7650" stroke="#3E2A1A" strokeWidth="0.7" />
          <path d="M58 10 Q61 6 64 11 L63 19 Q59 17 58 10 Z" fill="#181512" />
          <path d="M69 39 C68 18, 76 6, 81 9 C85 11, 79 28, 74 41 Z" fill="#B58A60" stroke="#3E2A1A" strokeWidth="0.7" />
          <path d="M77 8 Q81 6 82 12 L79 20 L74 17 Z" fill="#181512" />
          {/* Athletic legs */}
          <path d="M32 62 L24 84 L16 86 L18 89 L29 87 L40 66 Z" fill="#8C6544" stroke="#3E2A1A" strokeWidth="0.6" />
          <path d="M59 62 L66 86 L72 86 L72 83 L66 61 Z" fill="#A1764F" stroke="#3E2A1A" strokeWidth="0.6" />
          {/* Tail */}
          <path d="M23 58 L14 55 L17 61 L26 63 Z" fill="#1E1B18" />
          {/* Lean torso */}
          <path d="M22 61 C28 45, 52 40, 68 46 C77 49, 77 59, 68 66 C56 71, 34 70, 22 61 Z" fill={`url(#${g1})`} stroke="#3E2A1A" strokeWidth="0.8" />
          <path d="M26 63 C40 69, 57 69, 69 62 C62 66, 42 66, 26 63 Z" fill="#FAF6EE" />
          {/* Angular hare head */}
          <path d="M64 46 C66 36, 78 33, 88 41 C91 44, 90 50, 84 52 C76 54, 67 52, 64 46 Z" fill={`url(#${g1})`} stroke="#3E2A1A" strokeWidth="0.75" />
          {/* Amber eye */}
          <circle cx="78.5" cy="42.5" r="2.8" fill="#D98B2B" stroke="#2D1D10" strokeWidth="0.65" />
          <circle cx="78.9" cy="42.5" r="1.4" fill="#0B0907" />
          <circle cx="79.5" cy="41.8" r="0.55" fill="#FFFFFF" />
          <path d="M87.5 44.5 L89.5 45.2 L87.8 46.8 Z" fill="#2A1F18" />
          <path d="M85 48 L95 49 M85 49.5 L94 52" stroke="#402C1E" strokeWidth="0.5" opacity="0.6" />
        </g>
      </svg>
    );
  }

  // 4. PERDIZ ROJA — Authentic Iberian red-legged partridge
  if (slug === 'perdiz-roja') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6D5844" />
            <stop offset="55%" stopColor="#9A836B" />
            <stop offset="100%" stopColor="#B8C2C8" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Red legs & claws */}
          <path d="M44 72 L40 87 L34 89 M40 87 L45 90 M56 71 L58 87 L52 89 M58 87 L65 89" stroke="#C02E24" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          {/* Rufous fan tail */}
          <path d="M26 60 L10 52 L13 62 L9 67 L28 66 Z" fill="#9E4B28" stroke="#4A210F" strokeWidth="0.7" />
          {/* Plump body */}
          <path d="M22 61 C28 43, 52 38, 68 48 C75 53, 74 67, 63 74 C49 79, 29 73, 22 61 Z" fill={`url(#${g1})`} stroke="#3B2E22" strokeWidth="0.8" />
          {/* Blue-grey breast & iconic barred flanks */}
          <path d="M35 61 C45 55, 62 56, 68 65 C62 74, 43 76, 33 67 Z" fill="#B8C6D0" />
          <g stroke="#1E1B18" strokeWidth="1.6" strokeLinecap="round">
            <path d="M38 61 L35 70" />
            <path d="M44 60 L41 72" />
            <path d="M50 60 L48 73" />
            <path d="M56 61 L55 72" />
          </g>
          <g stroke="#A63F24" strokeWidth="1.3" strokeLinecap="round" opacity="0.8">
            <path d="M41 61 L38 71" />
            <path d="M47 60 L44 72" />
            <path d="M53 60 L51 72" />
          </g>
          {/* Head with crisp white throat & black gorget */}
          <path d="M58 45 C58 32, 72 28, 80 37 C83 41, 80 51, 70 53 C63 54, 59 50, 58 45 Z" fill="#8C765F" stroke="#3B2E22" strokeWidth="0.7" />
          <path d="M62 43 Q70 51 78 44 Q75 53 66 53 Z" fill="#F8FAFC" />
          <path d="M61 44 Q69 54 78 45" stroke="#18181B" strokeWidth="1.8" fill="none" />
          <path d="M63 50 L62 54 M67 51 L67 55 M71 50 L72 54" stroke="#18181B" strokeWidth="1.1" strokeLinecap="round" />
          {/* White eyebrow & crimson beak + eye-ring */}
          <path d="M64 36 Q71 32 78 36" stroke="#F8FAFC" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <path d="M79 38 L91 41.5 L79 44 Z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.6" />
          <circle cx="72.5" cy="38.5" r="2.6" fill="#181410" stroke="#DC2626" strokeWidth="1.1" />
          <circle cx="73.2" cy="37.8" r="0.75" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 5. ESCARABAJO JOYA — Iridescent emerald jewel beetle (top-down macro)
  if (slug === 'escarabajo-dorado') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#064E3B" />
            <stop offset="35%" stopColor="#10B981" />
            <stop offset="68%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#042F2E" />
          </linearGradient>
          <linearGradient id={g2} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FDE047" stopOpacity="0.8" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#34D399" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Jointed metallic legs */}
          <g stroke="#065F46" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M37 40 L24 32 L15 24" />
            <path d="M35 55 L19 52 L11 60" />
            <path d="M37 70 L21 76 L14 88" />
            <path d="M63 40 L76 32 L85 24" />
            <path d="M65 55 L81 52 L89 60" />
            <path d="M63 70 L79 76 L86 88" />
          </g>
          {/* Antennae */}
          <path d="M45 24 Q35 12 24 14 M55 24 Q65 12 76 14" stroke="#064E3B" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          {/* Pronotum */}
          <path d="M37 37 C38 25, 62 25, 63 37 L60 44 L40 44 Z" fill={`url(#${g1})`} stroke="#022C22" strokeWidth="0.8" />
          {/* Elytra wing covers */}
          <path d="M34 44 C28 62, 34 86, 50 90 C66 86, 72 62, 66 44 Z" fill={`url(#${g1})`} stroke="#022C22" strokeWidth="0.9" />
          <path d="M50 44 L50 90" stroke="#022C22" strokeWidth="1.4" />
          {/* Longitudinal chitin striations & specular sheen */}
          <g stroke="#A7F3D0" strokeWidth="0.55" opacity="0.35">
            <path d="M42 46 Q38 66 45 85" />
            <path d="M46 46 Q43 66 48 87" />
            <path d="M58 46 Q62 66 55 85" />
            <path d="M54 46 Q57 66 52 87" />
          </g>
          <ellipse cx="42" cy="58" rx="4.5" ry="13" fill={`url(#${g2})`} transform="rotate(-8 42 58)" />
          {/* Head & mandibles */}
          <ellipse cx="50" cy="24" rx="8.5" ry="6.5" fill="#065F46" stroke="#022C22" strokeWidth="0.8" />
          <path d="M46 18 L43 13 M54 18 L57 13" stroke="#022C22" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="43.5" cy="23.5" r="2.2" fill="#09090B" />
          <circle cx="56.5" cy="23.5" r="2.2" fill="#09090B" />
          <circle cx="44" cy="22.8" r="0.7" fill="#FEF08A" />
          <circle cx="57" cy="22.8" r="0.7" fill="#FEF08A" />
        </g>
      </svg>
    );
  }

  // 6. BÚHO REAL — Eurasian eagle-owl with ear tufts & fiery amber eyes
  if (slug === 'buho-real') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4A2B14" />
            <stop offset="50%" stopColor="#8E5624" />
            <stop offset="100%" stopColor="#D6A463" />
          </linearGradient>
          <radialGradient id={g2} cx="45%" cy="40%" r="55%">
            <stop offset="0%" stopColor="#FBBF24" />
            <stop offset="65%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#451A03" />
          </radialGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Talons */}
          <path d="M41 82 L36 91 M44 82 L43 92 M56 82 L57 92 M59 82 L64 91" stroke="#292018" strokeWidth="2.4" strokeLinecap="round" />
          {/* Folded wings */}
          <path d="M30 48 C15 58, 17 78, 30 85 L37 64 Z" fill="#523118" stroke="#291709" strokeWidth="0.8" />
          <path d="M70 48 C85 58, 83 78, 70 85 L63 64 Z" fill="#523118" stroke="#291709" strokeWidth="0.8" />
          {/* Muscular feathered body */}
          <ellipse cx="50" cy="63" rx="22" ry="24" fill={`url(#${g1})`} stroke="#291709" strokeWidth="0.85" />
          {/* Chest plumage streaks */}
          <g stroke="#2B180A" strokeWidth="1.2" strokeLinecap="round" opacity="0.65">
            <path d="M41 53 L43 60 M50 51 L50 59 M59 53 L57 60" />
            <path d="M37 64 L41 72 M46 63 L48 73 M54 63 L52 73 M63 64 L59 72" />
            <path d="M41 75 L43 81 M50 75 L50 82 M59 75 L57 81" />
          </g>
          {/* Head & prominent eagle-owl ear tufts */}
          <path d="M33 27 L22 10 L42 22 Z" fill="#2E190B" />
          <path d="M67 27 L78 10 L58 22 Z" fill="#2E190B" />
          <ellipse cx="50" cy="36" rx="17" ry="15" fill="#6E411C" stroke="#291709" strokeWidth="0.8" />
          {/* Facial disc feathering */}
          <path d="M36 33 Q50 28 64 33" stroke="#E7C898" strokeWidth="1.6" fill="none" opacity="0.7" />
          <path d="M41 37 Q50 42 59 37" stroke="#291709" strokeWidth="1" fill="none" opacity="0.55" />
          {/* Piercing orange-amber eyes */}
          <circle cx="42.5" cy="35.5" r="5.6" fill={`url(#${g2})`} stroke="#1E130A" strokeWidth="1" />
          <circle cx="57.5" cy="35.5" r="5.6" fill={`url(#${g2})`} stroke="#1E130A" strokeWidth="1" />
          <circle cx="42.5" cy="35.5" r="2.5" fill="#09090B" />
          <circle cx="57.5" cy="35.5" r="2.5" fill="#09090B" />
          <circle cx="43.8" cy="34" r="1" fill="#FFFFFF" />
          <circle cx="58.8" cy="34" r="1" fill="#FFFFFF" />
          {/* Hooked slate beak */}
          <path d="M47 41 L53 41 L50 50 Z" fill="#1E293B" stroke="#0F172A" strokeWidth="0.6" />
        </g>
      </svg>
    );
  }

  // 7. ZORRO COMÚN — Red fox with sleek muzzle, black stockings & white-tipped brush tail
  if (slug === 'zorro-comun') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9A3412" />
            <stop offset="55%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#F5ECE2" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Bushy white-tipped brush tail */}
          <path d="M29 60 C10 56, 6 44, 13 33 C19 41, 26 48, 34 55 Z" fill="#C2410C" stroke="#5A1C07" strokeWidth="0.8" />
          <path d="M13 33 C10 38, 10 44, 15 47 L20 39 Z" fill="#F8FAFC" />
          {/* Black lower stockings */}
          <path d="M36 66 L32 86 L37 87 L42 68 Z" fill="#1E1B18" />
          <path d="M58 65 L61 86 L67 86 L65 66 Z" fill="#1E1B18" />
          {/* Body */}
          <path d="M25 61 C31 44, 52 40, 68 46 C74 49, 74 60, 66 67 C52 72, 34 69, 25 61 Z" fill={`url(#${g1})`} stroke="#5A1C07" strokeWidth="0.8" />
          <path d="M52 65 C60 66, 69 62, 72 52 L66 66 Z" fill="#F8FAFC" opacity="0.92" />
          {/* Pointed dark-backed ears */}
          <path d="M62 39 L60 22 L70 35 Z" fill="#9A3412" />
          <path d="M60 22 L62 28 L66 32 Z" fill="#18181B" />
          <path d="M70 38 L73 22 L78 39 Z" fill="#C2410C" />
          {/* Pointed fox head & white cheek bib */}
          <path d="M61 44 C64 36, 75 34, 80 41 L92 48 L80 54 C71 57, 62 52, 61 44 Z" fill="#D9531A" stroke="#5A1C07" strokeWidth="0.7" />
          <path d="M68 51 L91 48.5 L80 54 C73 56, 68 54, 68 51 Z" fill="#F8FAFC" />
          {/* Nose, amber eye */}
          <circle cx="91.2" cy="48.2" r="2" fill="#0F0F0F" />
          <ellipse cx="75.5" cy="43" rx="2.4" ry="1.8" fill="#F59E0B" stroke="#2D1206" strokeWidth="0.6" />
          <ellipse cx="75.8" cy="43" rx="0.65" ry="1.5" fill="#09090B" />
          <circle cx="76.3" cy="42.4" r="0.45" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 8. MANTIS ESMERALDA — Delicate praying mantis with raptorial forelegs
  if (slug === 'mantis-orquidea') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#15803D" />
            <stop offset="55%" stopColor="#4ADE80" />
            <stop offset="100%" stopColor="#166534" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Walking legs */}
          <g stroke="#166534" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M40 62 L24 72 L15 86" />
            <path d="M48 60 L40 76 L34 90" />
            <path d="M52 54 L66 64 L72 80" />
          </g>
          {/* Tapered veined abdomen */}
          <path d="M18 68 C24 54, 42 48, 52 55 C48 67, 34 76, 18 68 Z" fill={`url(#${g1})`} stroke="#14532D" strokeWidth="0.8" />
          <path d="M24 66 Q36 58 49 56 M28 70 Q39 63 48 60" stroke="#DCFCE7" strokeWidth="0.65" opacity="0.55" fill="none" />
          {/* Elongated thorax */}
          <path d="M48 56 L66 30" stroke="#15803D" strokeWidth="6" strokeLinecap="round" />
          <path d="M49 55 L66 30" stroke="#86EFAC" strokeWidth="2.2" strokeLinecap="round" opacity="0.55" />
          {/* Spined raptorial forelegs */}
          <path d="M60 40 L76 47 L69 62" stroke="#15803D" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M75 49 L73 53 M73 53 L71 57 M71 57 L69 60" stroke="#DCFCE7" strokeWidth="1" />
          {/* Triangular mantis head & antennae */}
          <path d="M58 22 L78 21 L68 38 Z" fill={`url(#${g1})`} stroke="#14532D" strokeWidth="0.8" strokeLinejoin="round" />
          <path d="M63 21 Q52 8 40 9 M73 21 Q84 8 94 10" stroke="#15803D" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          <circle cx="59.5" cy="24" r="3.4" fill="#14532D" />
          <circle cx="76.5" cy="23.5" r="3.4" fill="#14532D" />
          <circle cx="60.4" cy="23" r="1" fill="#DCFCE7" />
          <circle cx="77.4" cy="22.5" r="1" fill="#DCFCE7" />
        </g>
      </svg>
    );
  }

  // 9. JABALÍ IBÉRICO — Bristled dark wild boar with ivory tusks
  if (slug === 'jabali-iberico') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1C1917" />
            <stop offset="50%" stopColor="#44403C" />
            <stop offset="100%" stopColor="#292524" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Hooves & sturdy legs */}
          <path d="M30 68 L27 86 L34 86 L38 69 Z" fill="#1C1917" />
          <path d="M56 67 L58 86 L65 86 L66 68 Z" fill="#1C1917" />
          {/* Tail */}
          <path d="M22 57 Q14 60 15 68" stroke="#292524" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          {/* Massive bristled body with hunched shoulder ridge */}
          <path d="M18 58 C24 38, 48 31, 67 39 L84 48 C89 51, 90 58, 84 61 L69 69 C50 75, 29 73, 18 58 Z" fill={`url(#${g1})`} stroke="#0C0A09" strokeWidth="0.9" />
          {/* Dorsal bristle mane */}
          <path d="M24 44 L29 36 L34 40 L40 32 L46 37 L53 31 L59 36 L66 34 L69 40" stroke="#0C0A09" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Hair texture */}
          <g stroke="#78716C" strokeWidth="0.65" opacity="0.45">
            <path d="M30 50 L44 54 M38 45 L56 49 M44 60 L64 62 M26 57 L40 62" />
          </g>
          {/* Ears & flat snout disc */}
          <path d="M62 40 L60 28 L69 36 Z" fill="#292524" />
          <ellipse cx="86.5" cy="54" rx="2.6" ry="5" fill="#57534E" stroke="#1C1917" strokeWidth="0.7" />
          {/* Curved ivory tusks */}
          <path d="M82 58 Q88 57 88 50" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M77 60 Q82 61 84 55" stroke="#E7E5E4" strokeWidth="1.6" strokeLinecap="round" fill="none" />
          {/* Fierce amber eye */}
          <circle cx="72" cy="46.5" r="2.2" fill="#EAB308" stroke="#0C0A09" strokeWidth="0.6" />
          <circle cx="72.4" cy="46.5" r="1.1" fill="#09090B" />
          <circle cx="72.8" cy="45.9" r="0.45" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 10. POLILLA EMPERATRIZ — Velvet Saturniidae emperor moth with realistic eyespots
  if (slug === 'mariposa-nocturna') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#4A044E" />
            <stop offset="50%" stopColor="#86198F" />
            <stop offset="100%" stopColor="#3B0764" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Feathered antennae */}
          <path d="M47 34 Q38 18 28 20 M53 34 Q62 18 72 20" stroke="#E9D5FF" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          {/* Hindwings */}
          <path d="M48 54 C28 56, 18 76, 33 84 C43 89, 48 74, 50 64 Z" fill="#581C87" stroke="#2E1065" strokeWidth="0.8" />
          <path d="M52 54 C72 56, 82 76, 67 84 C57 89, 52 74, 50 64 Z" fill="#581C87" stroke="#2E1065" strokeWidth="0.8" />
          {/* Forewings */}
          <path d="M50 45 C30 20, 6 24, 10 49 C14 66, 36 67, 50 56 Z" fill={`url(#${g1})`} stroke="#2E1065" strokeWidth="0.9" />
          <path d="M50 45 C70 20, 94 24, 90 49 C86 66, 64 67, 50 56 Z" fill={`url(#${g1})`} stroke="#2E1065" strokeWidth="0.9" />
          {/* Delicate wing venation */}
          <g stroke="#E9D5FF" strokeWidth="0.55" opacity="0.45">
            <path d="M46 46 L16 36 M45 50 L14 48 M46 53 L21 59 M54 46 L84 36 M55 50 L86 48 M54 53 L79 59" />
          </g>
          {/* Realistic ringed eyespots */}
          {[[27, 45], [73, 45]].map(([cx, cy], i) => (
            <g key={i}>
              <circle cx={cx} cy={cy} r="7.5" fill="#FDE68A" stroke="#451A03" strokeWidth="0.8" />
              <circle cx={cx} cy={cy} r="5.5" fill="#701A75" />
              <circle cx={cx} cy={cy} r="3.4" fill="#09090B" />
              <path d={`M${cx - 2} ${cy - 1.5} Q${cx} ${cy - 3.5} ${cx + 2.5} ${cy - 1}`} stroke="#F0ABFC" strokeWidth="1" fill="none" />
            </g>
          ))}
          {/* Velvet furry thorax & abdomen */}
          <ellipse cx="50" cy="54" rx="5.5" ry="18" fill="#2E1065" stroke="#581C87" strokeWidth="0.7" />
          <path d="M45 48 H55 M45 54 H55 M45 60 H55 M46 66 H54" stroke="#A855F7" strokeWidth="0.7" opacity="0.5" />
        </g>
      </svg>
    );
  }

  // 11. LOBO IBÉRICO — Timber-slate Iberian wolf with dark dorsal saddle
  if (slug === 'lobo-iberico') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#27272A" />
            <stop offset="48%" stopColor="#646C73" />
            <stop offset="100%" stopColor="#D6CFC2" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Tail */}
          <path d="M26 57 Q11 59 10 73 Q19 67 28 63 Z" fill="#4B5157" stroke="#18181B" strokeWidth="0.7" />
          {/* Legs */}
          <path d="M32 63 L28 87 L34 87 L40 65 Z" fill="#52585E" stroke="#18181B" strokeWidth="0.6" />
          <path d="M58 63 L61 87 L68 87 L66 64 Z" fill="#636970" stroke="#18181B" strokeWidth="0.6" />
          {/* Muscular lupine torso & dark Iberian saddle */}
          <path d="M22 57 C28 42, 52 38, 69 44 C76 47, 74 60, 65 66 C50 71, 33 68, 22 57 Z" fill={`url(#${g1})`} stroke="#18181B" strokeWidth="0.85" />
          <path d="M27 50 Q48 40 66 46 Q56 54 34 56 Z" fill="#22252A" opacity="0.68" />
          {/* Ears & head */}
          <path d="M62 40 L61 23 L70 36 Z" fill="#454A50" />
          <path d="M70 39 L74 23 L79 40 Z" fill="#575D64" />
          <path d="M61 45 C63 36, 76 34, 83 41 L92 47 L81 53 C71 57, 63 52, 61 45 Z" fill={`url(#${g1})`} stroke="#18181B" strokeWidth="0.75" />
          <path d="M69 51 L91 47.5 L81 53 C74 55, 70 53, 69 51 Z" fill="#E7E1D7" />
          <circle cx="91.2" cy="47.3" r="1.9" fill="#09090B" />
          <circle cx="76" cy="43" r="2.3" fill="#F59E0B" stroke="#18181B" strokeWidth="0.6" />
          <circle cx="76.3" cy="43" r="1.1" fill="#09090B" />
          <circle cx="76.8" cy="42.4" r="0.45" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 12. CIERVO COMÚN — Majestic Iberian red stag with branching bone antlers
  if (slug === 'ciervo-comun') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5C361A" />
            <stop offset="56%" stopColor="#9C6034" />
            <stop offset="100%" stopColor="#D7B894" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Monumental branching antlers */}
          <g stroke="#CFC0A6" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M68 38 C63 22, 54 14, 46 12" />
            <path d="M61 24 L56 14 M55 18 L48 20" strokeWidth="1.8" />
            <path d="M73 37 C79 20, 88 12, 95 10" />
            <path d="M78 24 L85 16 M83 18 L92 22 M76 29 L88 30" strokeWidth="1.8" />
          </g>
          {/* Slender legs & hooves */}
          <path d="M31 64 L27 89 L32 89 L37 66 Z" fill="#6E4120" />
          <path d="M58 63 L62 89 L67 89 L65 64 Z" fill="#7E4B26" />
          <path d="M25 89 H33 M60 89 H68" stroke="#1C1410" strokeWidth="2.2" strokeLinecap="round" />
          {/* Body */}
          <path d="M22 59 C28 45, 51 42, 66 47 L73 39 L80 42 L74 53 C72 64, 59 69, 44 68 C31 67, 23 64, 22 59 Z" fill={`url(#${g1})`} stroke="#3B210E" strokeWidth="0.8" />
          {/* Neck mane */}
          <path d="M64 47 L72 39 L74 55 L64 60 Z" fill="#4E2C15" opacity="0.65" />
          {/* Head & ears */}
          <path d="M69 39 C72 33, 81 34, 88 42 C90 45, 88 48, 84 48 L72 46 Z" fill={`url(#${g1})`} stroke="#3B210E" strokeWidth="0.7" />
          <path d="M68 38 L61 32 L69 33 Z" fill="#7A4824" />
          <circle cx="78.5" cy="39.5" r="2.1" fill="#140D09" />
          <circle cx="79" cy="38.9" r="0.7" fill="#FFFFFF" />
          <circle cx="88" cy="43.8" r="1.6" fill="#1C1410" />
        </g>
      </svg>
    );
  }

  // 13. LINCE IBÉRICO — Tufted ears, flared facial ruff & spotted tawny coat
  if (slug === 'lince-iberico') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8C5928" />
            <stop offset="56%" stopColor="#CC9556" />
            <stop offset="100%" stopColor="#EFE5D5" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Short black-tipped lynx tail */}
          <path d="M22 57 L13 56 L14 63 L23 62 Z" fill="#18181B" />
          {/* Muscular spotted legs */}
          <path d="M31 64 L27 87 L36 87 L41 66 Z" fill="#A9743D" stroke="#3D240E" strokeWidth="0.6" />
          <path d="M57 63 L60 87 L69 87 L67 64 Z" fill="#BA8449" stroke="#3D240E" strokeWidth="0.6" />
          {/* Body */}
          <path d="M20 60 C27 44, 52 40, 68 45 C76 48, 76 62, 65 68 C48 73, 29 70, 20 60 Z" fill={`url(#${g1})`} stroke="#3D240E" strokeWidth="0.85" />
          {/* Dark lynx coat spots */}
          <g fill="#2E1B0C" opacity="0.72">
            {[
              [29, 53], [36, 50], [44, 53], [52, 49], [59, 53], [33, 60],
              [42, 61], [50, 59], [58, 61], [31, 74], [63, 73],
            ].map(([cx, cy], i) => (
              <ellipse key={i} cx={cx} cy={cy} rx="1.7" ry="1.2" />
            ))}
          </g>
          {/* Tufted ears */}
          <path d="M64 38 L61 23 L71 36 Z" fill="#9E6A36" />
          <path d="M61 23 L60 15" stroke="#09090B" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M72 37 L75 23 L80 39 Z" fill="#B57E43" />
          <path d="M75 23 L76 15" stroke="#09090B" strokeWidth="2.1" strokeLinecap="round" />
          {/* Head & iconic flared bearded ruff */}
          <path d="M62 46 C64 35, 78 34, 86 43 C87 49, 80 57, 70 57 C64 56, 61 52, 62 46 Z" fill={`url(#${g1})`} stroke="#3D240E" strokeWidth="0.7" />
          <path d="M64 50 L62 60 L68 55 L70 61 L74 55" stroke="#1C1410" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          {/* Amber eyes */}
          <ellipse cx="77.5" cy="43" rx="2.4" ry="1.9" fill="#F59E0B" stroke="#1C1410" strokeWidth="0.6" />
          <circle cx="77.8" cy="43" r="0.95" fill="#09090B" />
          <circle cx="78.3" cy="42.4" r="0.4" fill="#FFFFFF" />
          <path d="M84.5 46 L87 47 L85 48.5 Z" fill="#B55B54" />
        </g>
      </svg>
    );
  }

  // 14. ÁGUILA IMPERIAL IBÉRICA — Dark bronze eagle with white shoulder patches
  if (slug === 'aguila-imperial') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1C130C" />
            <stop offset="55%" stopColor="#4A2D18" />
            <stop offset="100%" stopColor="#26190F" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Massive soaring wings with primary finger feathers */}
          <path d="M46 49 L4 22 L12 31 L6 37 L15 41 L11 48 L36 58 Z" fill={`url(#${g1})`} stroke="#0F0A06" strokeWidth="0.8" />
          <path d="M54 49 L96 22 L88 31 L94 37 L85 41 L89 48 L64 58 Z" fill={`url(#${g1})`} stroke="#0F0A06" strokeWidth="0.8" />
          {/* Iconic Iberian white shoulder epaulettes */}
          <path d="M42 44 Q28 36 17 30" stroke="#F8FAFC" strokeWidth="4.2" strokeLinecap="round" fill="none" />
          <path d="M58 44 Q72 36 83 30" stroke="#F8FAFC" strokeWidth="4.2" strokeLinecap="round" fill="none" />
          {/* Fan tail */}
          <path d="M41 66 L50 86 L59 66 Z" fill="#1C1917" stroke="#0C0A09" strokeWidth="0.7" />
          {/* Torso */}
          <ellipse cx="50" cy="54" rx="12" ry="17" fill="#3D2412" stroke="#180E07" strokeWidth="0.8" />
          {/* Golden-naped crown & hooked beak */}
          <circle cx="50" cy="34" r="9" fill="#B5833E" stroke="#452B0F" strokeWidth="0.7" />
          <path d="M51 34 L63 38 L52 43 Z" fill="#FACC15" stroke="#713F12" strokeWidth="0.6" />
          <circle cx="54" cy="32" r="2" fill="#09090B" />
          <circle cx="54.6" cy="31.3" r="0.6" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 15. OSO PARDO DE LA SIERRA — Hulking Iberian brown bear
  if (slug === 'oso-pardo') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2A180D" />
            <stop offset="50%" stopColor="#5E371B" />
            <stop offset="100%" stopColor="#3B2210" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Heavy paws & curved claws */}
          <path d="M27 65 L23 87 L36 87 L39 67 Z" fill="#2B180C" />
          <path d="M56 64 L59 87 L73 87 L71 65 Z" fill="#382010" />
          <g stroke="#E5DDD3" strokeWidth="1.5" strokeLinecap="round">
            <path d="M35 86 L38 89 M69 86 L74 89" />
          </g>
          {/* Massive hunched bear silhouette */}
          <path d="M16 62 C18 37, 42 26, 61 32 C68 35, 76 38, 84 44 C90 48, 91 54, 86 58 L74 68 C53 75, 29 73, 16 62 Z" fill={`url(#${g1})`} stroke="#1C0F07" strokeWidth="0.95" />
          {/* Rounded ears */}
          <circle cx="66" cy="33" r="4.8" fill="#3D2210" />
          <circle cx="77" cy="35" r="4.4" fill="#4E2D15" />
          {/* Lighter muzzle & dark nose */}
          <path d="M77 45 C82 44, 89 47, 89 53 C87 57, 80 57, 75 54 Z" fill="#8E6747" />
          <ellipse cx="88.5" cy="49.5" rx="2.4" ry="1.9" fill="#0F0B08" />
          {/* Fur grain strokes */}
          <g stroke="#8F5E38" strokeWidth="0.7" opacity="0.45">
            <path d="M28 45 L44 47 M35 38 L52 40 M26 56 L48 58 M52 50 L68 53" />
          </g>
          <circle cx="77.5" cy="43.5" r="2.2" fill="#D99A3B" stroke="#1C0F07" strokeWidth="0.55" />
          <circle cx="77.8" cy="43.5" r="1.1" fill="#09090B" />
          <circle cx="78.2" cy="42.9" r="0.4" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 16. LUCIÉRNAGA ASTRAL — Bioluminescent mythic firefly
  if (slug === 'luciernaga-astral') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <radialGradient id={g1} cx="50%" cy="68%" r="45%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="30%" stopColor="#FEF08A" />
            <stop offset="68%" stopColor="#F59E0B" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={g2} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#E879F9" stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          <circle cx="50" cy="68" r="28" fill={`url(#${g1})`} />
          {/* Translucent veined wings */}
          <ellipse cx="29" cy="42" rx="22" ry="8.5" transform="rotate(-24 29 42)" fill={`url(#${g2})`} stroke="#E0F2FE" strokeWidth="0.7" />
          <ellipse cx="71" cy="42" rx="22" ry="8.5" transform="rotate(24 71 42)" fill={`url(#${g2})`} stroke="#E0F2FE" strokeWidth="0.7" />
          {/* Slender body & glowing lantern abdomen */}
          <path d="M44 29 L56 29 L58 64 C58 76, 42 76, 42 64 Z" fill="#1E1B4B" stroke="#312E81" strokeWidth="0.8" />
          <ellipse cx="50" cy="66" rx="7.5" ry="9" fill="#FEF08A" />
          <ellipse cx="50" cy="68" rx="4.2" ry="5" fill="#FFFFFF" />
          <path d="M46 26 Q35 12 25 14 M54 26 Q65 12 75 14" stroke="#FDE047" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <circle cx="50" cy="27" r="6" fill="#581C87" />
        </g>
      </svg>
    );
  }

  // 17. CIERVO ALBINO SAGRADO — Pure ivory-white mythic stag
  if (slug === 'ciervo-albino') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E2E8F0" />
            <stop offset="48%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          <g stroke="#CBD5E1" strokeWidth="2.4" strokeLinecap="round" fill="none">
            <path d="M68 38 C63 22, 54 14, 46 12" />
            <path d="M61 24 L56 14 M55 18 L48 20" strokeWidth="1.8" />
            <path d="M73 37 C79 20, 88 12, 95 10" />
            <path d="M78 24 L85 16 M83 18 L92 22 M76 29 L88 30" strokeWidth="1.8" />
          </g>
          <path d="M31 64 L27 89 L32 89 L37 66 Z" fill="#CBD5E1" />
          <path d="M58 63 L62 89 L67 89 L65 64 Z" fill="#E2E8F0" />
          <path d="M22 59 C28 45, 51 42, 66 47 L73 39 L80 42 L74 53 C72 64, 59 69, 44 68 C31 67, 23 64, 22 59 Z" fill={`url(#${g1})`} stroke="#94A3B8" strokeWidth="0.8" />
          <path d="M69 39 C72 33, 81 34, 88 42 C90 45, 88 48, 84 48 L72 46 Z" fill={`url(#${g1})`} stroke="#94A3B8" strokeWidth="0.7" />
          <path d="M68 38 L61 32 L69 33 Z" fill="#E2E8F0" />
          <circle cx="78.5" cy="39.5" r="2.2" fill="#38BDF8" stroke="#0C4A6E" strokeWidth="0.55" />
          <circle cx="78.9" cy="39.5" r="1" fill="#082F49" />
          <circle cx="79.3" cy="38.9" r="0.4" fill="#FFFFFF" />
          <circle cx="88" cy="43.8" r="1.5" fill="#E2A4A4" />
        </g>
      </svg>
    );
  }

  // 18. CIERVO VOLANTE DE ORO — Metallic golden stag beetle
  if (slug === 'ciervo-volante-oro') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#78350F" />
            <stop offset="38%" stopColor="#F59E0B" />
            <stop offset="68%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          <g stroke="#78350F" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M35 50 L20 42 L13 34" />
            <path d="M33 63 L17 62 L11 72" />
            <path d="M36 74 L21 82 L16 92" />
            <path d="M65 50 L80 42 L87 34" />
            <path d="M67 63 L83 62 L89 72" />
            <path d="M64 74 L79 82 L84 92" />
          </g>
          {/* Massive golden antler-like mandibles */}
          <path d="M42 35 C28 20, 29 8, 42 8 L39 14 M36 22 L45 19" stroke="#D97706" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M58 35 C72 20, 71 8, 58 8 L61 14 M64 22 L55 19" stroke="#D97706" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M34 45 C29 66, 36 86, 50 90 C64 86, 71 66, 66 45 Z" fill={`url(#${g1})`} stroke="#451A03" strokeWidth="0.9" />
          <path d="M50 45 L50 90" stroke="#451A03" strokeWidth="1.5" />
          <ellipse cx="42" cy="60" rx="4" ry="12" fill="#FFFFFF" opacity="0.42" transform="rotate(-6 42 60)" />
          <path d="M38 45 C37 32, 63 32, 62 45 Z" fill="#92400E" stroke="#451A03" strokeWidth="0.8" />
          <circle cx="42" cy="36" r="2" fill="#09090B" />
          <circle cx="58" cy="36" r="2" fill="#09090B" />
        </g>
      </svg>
    );
  }

  // 20. LOBO DE LA TEMPESTAD — Storm-soaked silver-blue alpha wolf
  if (slug === 'tormenta-lobo') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0F172A" />
            <stop offset="55%" stopColor="#334155" />
            <stop offset="100%" stopColor="#60A5FA" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          <path d="M18 58 L7 48 L12 66 L26 68 Z" fill="#1E293B" stroke="#93C5FD" strokeWidth="0.9" />
          <path d="M29 66 L26 88 L33 88 L38 66 Z" fill="#1E293B" />
          <path d="M58 64 L61 88 L68 88 L66 64 Z" fill="#334155" />
          <path d="M21 57 C27 42, 52 38, 68 45 L76 34 L82 40 L76 54 C71 67, 56 71, 39 69 C28 67, 22 63, 21 57 Z" fill={`url(#${g1})`} stroke="#0F172A" strokeWidth="0.9" />
          <path d="M67 39 L69 24 L75 34 Z" fill="#334155" />
          <path d="M73 38 L80 23 L83 36 Z" fill="#60A5FA" />
          <path d="M72 40 L89 45 L88 50 L73 51 Z" fill="#334155" />
          <circle cx="79" cy="40.5" r="2.2" fill="#BAE6FD" />
          <circle cx="79.5" cy="40.5" r="1" fill="#0284C7" />
          <path d="M16 14 L22 25 L17 26 L24 38" stroke="#93C5FD" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </svg>
    );
  }

  // 21. ZORRO DE LA AURORA — Celestial teal/indigo fox with luminous tail
  if (slug === 'aurora-zorro') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1E1B4B" />
            <stop offset="50%" stopColor="#0D9488" />
            <stop offset="100%" stopColor="#5EEAD4" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          <path d="M26 60 C10 52, 6 38, 16 34 C24 31, 28 45, 34 56 Z" fill={`url(#${g1})`} stroke="#0F766E" strokeWidth="0.9" />
          <circle cx="15" cy="36" r="4.5" fill="#CCFBF1" />
          <path d="M32 66 L29 88 L35 88 L39 66 Z" fill="#134E4A" />
          <path d="M58 64 L62 88 L68 88 L65 64 Z" fill="#0F766E" />
          <path d="M25 58 C31 45, 53 42, 68 48 L75 38 L81 44 L75 55 C71 67, 57 70, 41 68 C31 67, 26 63, 25 58 Z" fill={`url(#${g1})`} stroke="#134E4A" strokeWidth="0.9" />
          <path d="M67 42 L68 27 L75 37 Z" fill="#0D9488" />
          <path d="M74 41 L82 26 L83 39 Z" fill="#5EEAD4" />
          <path d="M73 43 L89 48 L86 52 L73 52 Z" fill="#CCFBF1" />
          <circle cx="79" cy="43" r="2.1" fill="#F0FDFA" />
          <circle cx="88" cy="48.5" r="1.4" fill="#0F172A" />
        </g>
      </svg>
    );
  }

  // 22. FÉNIX DE LA CENIZA — Solar eclipse golden firebird
  if (slug === 'fenix-ceniza') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <linearGradient id={g1} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#9A3412" />
            <stop offset="45%" stopColor="#F97316" />
            <stop offset="100%" stopColor="#FEF08A" />
          </linearGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          <circle cx="50" cy="42" r="28" fill="#18181B" stroke="#FB923C" strokeWidth="2.4" />
          <path d="M50 58 C34 40, 14 28, 8 18 C22 24, 34 32, 46 42 Z" fill={`url(#${g1})`} stroke="#9A3412" strokeWidth="0.9" />
          <path d="M50 58 C66 40, 86 28, 92 18 C78 24, 66 32, 54 42 Z" fill={`url(#${g1})`} stroke="#9A3412" strokeWidth="0.9" />
          <path d="M44 46 C44 36, 56 36, 56 46 L54 74 L50 88 L46 74 Z" fill={`url(#${g1})`} stroke="#7C2D12" strokeWidth="0.9" />
          <circle cx="50" cy="36" r="6.5" fill="#FDE047" stroke="#9A3412" strokeWidth="0.9" />
          <path d="M47 36 L42 38 L47 40 Z" fill="#9A3412" />
          <circle cx="48.5" cy="35" r="1.3" fill="#DC2626" />
          <circle cx="52.5" cy="35" r="1.3" fill="#DC2626" />
        </g>
      </svg>
    );
  }

  // 23. LA NIÑA DE LA LUNA DE SANGRE — Flagship Blood Moon horror apparition
  if (slug === 'nina-luna-sangre') {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
        <defs>
          {shadowDef}
          <radialGradient id={g1} cx="50%" cy="38%" r="46%">
            <stop offset="0%" stopColor="#EF4444" stopOpacity="0.9" />
            <stop offset="55%" stopColor="#991B1B" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#1F070A" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g filter={`url(#${sh})`}>
          {/* Massive Blood Moon backdrop */}
          <circle cx="50" cy="40" r="36" fill={`url(#${g1})`} />
          <circle cx="50" cy="38" r="24" fill="#B91C1C" opacity="0.88" />
          {/* Tattered white dress */}
          <path d="M36 46 L27 89 L35 84 L41 91 L50 84 L59 91 L65 84 L73 89 L64 46 Z" fill="#E7E2DE" stroke="#7F1D1D" strokeWidth="0.9" />
          {/* Outstretched pale arms & hands reaching forward */}
          <ellipse cx="29" cy="56" rx="5.5" ry="4.5" fill="#D6CFC9" stroke="#57534E" strokeWidth="0.8" />
          <ellipse cx="71" cy="56" rx="5.5" ry="4.5" fill="#D6CFC9" stroke="#57534E" strokeWidth="0.8" />
          {/* Head & long flowing black hair */}
          <path d="M36 22 C31 32, 30 50, 34 62 L40 46 L60 46 L66 62 C70 50, 69 32, 64 22 C58 14, 42 14, 36 22 Z" fill="#0F0D0F" />
          <ellipse cx="50" cy="34" rx="9" ry="10.5" fill="#DDD6D1" />
          {/* Hair strands draping over face */}
          <path d="M41 21 L44 43 M50 20 L50 38 M59 21 L56 43" stroke="#0F0D0F" strokeWidth="2.8" strokeLinecap="round" />
          {/* Glowing crimson eyes peeking through hair */}
          <circle cx="46.5" cy="34.5" r="1.8" fill="#FF1E3C" />
          <circle cx="53.5" cy="34.5" r="1.8" fill="#FF1E3C" />
        </g>
      </svg>
    );
  }

  // 19. ESPÍRITU DEL ALCORNOCAL — Nocturnal crimson-antlered spectral stag
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" fill="none" className={className} aria-label={species.name}>
      <defs>
        {shadowDef}
        <radialGradient id={g1} cx="50%" cy="46%" r="50%">
          <stop offset="0%" stopColor="#7F1D1D" stopOpacity="0.52" />
          <stop offset="100%" stopColor="#09090B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#18181B" />
          <stop offset="65%" stopColor="#09090B" />
          <stop offset="100%" stopColor="#09090B" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <g filter={`url(#${sh})`}>
        <circle cx="50" cy="48" r="44" fill={`url(#${g1})`} />
        {/* Massive dark ember-tipped antlers */}
        <g stroke="#27272A" strokeWidth="3.1" strokeLinecap="round" fill="none">
          <path d="M40 39 C26 24, 18 14, 13 8" />
          <path d="M27 25 L34 11 M22 18 L12 18" stroke="#991B1B" strokeWidth="2.1" />
          <path d="M60 39 C74 24, 82 14, 87 8" />
          <path d="M73 25 L66 11 M78 18 L88 18" stroke="#991B1B" strokeWidth="2.1" />
        </g>
        {/* Spectral mist torso */}
        <path d="M25 88 C28 56, 36 44, 50 40 C64 44, 72 56, 75 88 C62 82, 56 91, 50 86 C44 91, 38 82, 25 88 Z" fill={`url(#${g2})`} stroke="#7F1D1D" strokeWidth="0.9" />
        {/* Stag head */}
        <path d="M38 40 C40 32, 60 32, 62 40 L55 58 L45 58 Z" fill="#0F0F12" stroke="#991B1B" strokeWidth="0.9" />
        {/* Piercing glowing crimson eyes */}
        <ellipse cx="44" cy="42.5" rx="3" ry="1.8" fill="#EF4444" />
        <ellipse cx="56" cy="42.5" rx="3" ry="1.8" fill="#EF4444" />
        <circle cx="44" cy="42.5" r="1" fill="#FEF08A" />
        <circle cx="56" cy="42.5" r="1" fill="#FEF08A" />
      </g>
    </svg>
  );
}
