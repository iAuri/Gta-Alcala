import type { FishSpeciesDef } from '../shared/types.ts';

interface FishIllustrationProps {
  species: FishSpeciesDef;
  size?: number;
  className?: string;
}

export function FishIllustration({ species, size = 44, className = '' }: FishIllustrationProps) {
  const { bodyColor, bellyColor, finColor, pattern, rarity } = species;

  if (pattern === 'shark') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 72 48"
        fill="none"
        className={className}
        aria-label={species.name}
      >
        {/* Abyssal aura glow */}
        <ellipse cx="36" cy="24" rx="31" ry="15" fill="#DC2626" opacity="0.18" />
        {/* Sweeping crescent shark tail */}
        <path
          d="M17 24 L2 6 Q11 21 9 24 Q11 28 3 42 Z"
          fill={finColor}
          stroke="#0F172A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* Massive jagged dorsal fin */}
        <path
          d="M27 16 L36 2 Q40 10 44 15 Z"
          fill="#111827"
          stroke="#EF4444"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        {/* Secondary rear dorsal & anal fins */}
        <path d="M18 19 L21 12 L25 18 Z" fill={finColor} stroke="#0F172A" strokeWidth="1.2" />
        <path d="M22 31 L18 39 L27 33 Z" fill={finColor} stroke="#0F172A" strokeWidth="1.2" />
        {/* Massive muscular Megalodon body */}
        <path
          d="M14 24 C22 10, 44 9, 64 20 C68 22, 69 24, 65 26 C59 29, 54 29, 52 27 L61 29 C54 36, 26 37, 14 24 Z"
          fill={bodyColor}
          stroke="#0F172A"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        {/* Pale scarred belly */}
        <path
          d="M18 26 C26 33, 45 34, 58 29 C45 30, 27 29, 18 26 Z"
          fill={bellyColor}
          opacity="0.88"
        />
        {/* Open jaw interior */}
        <path d="M51 25 L63 23 L60 29 Z" fill="#450A0A" />
        {/* Serrated razor teeth */}
        <path
          d="M52 25 L53.5 27 L55 24.7 L56.5 26.8 L58 24.3 L59.5 26.3 L61 23.8"
          stroke="#F8FAFC"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Crimson battle scars */}
        <g stroke="#EF4444" strokeWidth="1.2" strokeLinecap="round" opacity="0.85">
          <path d="M29 17 L32 23" />
          <path d="M32 16 L35 21" />
        </g>
        {/* Glowing abyssal gills */}
        <g stroke="#F87171" strokeWidth="1.4" strokeLinecap="round" opacity="0.9">
          <path d="M40 19 Q38 23 40 28" />
          <path d="M43 19 Q41 23 43 28" />
          <path d="M46 19.5 Q44 23 46 27.5" />
        </g>
        {/* Strong sweeping pectoral fin */}
        <path
          d="M44 27 Q35 31 31 41 Q41 37 47 29 Z"
          fill="#0F172A"
          stroke="#DC2626"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Fierce burning golden-red eye */}
        <circle cx="56.5" cy="20.5" r="2.7" fill="#991B1B" stroke="#0F172A" strokeWidth="1.1" />
        <circle cx="56.9" cy="20.5" r="1.45" fill="#FACC15" />
        <circle cx="57.3" cy="20.1" r="0.6" fill="#FFFFFF" />
        {/* Sharp brow ridge */}
        <path d="M53.5 17.5 L59.5 19" stroke="#0F172A" strokeWidth="1.5" strokeLinecap="round" />
        {/* Mythic sparkles */}
        <path
          d="M12 8 L13.4 11.2 L16.6 12.6 L13.4 14 L12 17.2 L10.6 14 L7.4 12.6 L10.6 11.2 Z"
          fill="#FACC15"
        />
        <path
          d="M65 8 L65.9 10.1 L68 11 L65.9 11.9 L65 14 L64.1 11.9 L62 11 L64.1 10.1 Z"
          fill="#F87171"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 48"
      fill="none"
      className={className}
      aria-label={species.name}
    >
      {/* Tail fin */}
      <path
        d="M15 24 L4 11 Q8 24 4 37 Z"
        fill={finColor}
        stroke="#1E293B"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Dorsal top fin */}
      <path
        d={
          pattern === 'armored'
            ? 'M22 15 L29 6 L37 11 L43 13 Z'
            : 'M24 15 Q34 5 44 14 Z'
        }
        fill={finColor}
        stroke="#1E293B"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Ventral lower fin */}
      <path
        d="M27 33 L22 41 L34 35 Z"
        fill={finColor}
        stroke="#1E293B"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {/* Main fish body */}
      <path
        d="M14 24 C20 11, 43 9, 57 22 C60 24, 60 26, 57 28 C43 39, 20 37, 14 24 Z"
        fill={bodyColor}
        stroke="#1E293B"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Belly highlight */}
      <path
        d="M18 26 C26 33, 44 34, 54 27 C43 30, 26 29, 18 26 Z"
        fill={bellyColor}
        opacity="0.88"
      />

      {/* Pattern details */}
      {pattern === 'stripe' && (
        <g stroke={bellyColor} strokeWidth="2.1" strokeLinecap="round" opacity="0.72">
          <path d="M27 17 L25 27" />
          <path d="M35 15 L33 29" />
          <path d="M43 16 L41 28" />
        </g>
      )}

      {pattern === 'spots' && (
        <g fill={bellyColor} opacity="0.85">
          <circle cx="27" cy="20" r="1.7" />
          <circle cx="34" cy="18" r="2.0" />
          <circle cx="40" cy="22" r="1.6" />
          <circle cx="31" cy="25" r="1.5" />
          <circle cx="45" cy="19" r="1.4" />
        </g>
      )}

      {pattern === 'armored' && (
        <g stroke={bellyColor} strokeWidth="1.4" opacity="0.7">
          <path d="M25 18 Q28 24 25 30" />
          <path d="M32 16 Q35 24 32 31" />
          <path d="M39 17 Q42 24 39 30" />
        </g>
      )}

      {pattern === 'crown' && (
        <g>
          <path
            d="M31 12 L34 5 L38 10 L42 4 L45 12 Z"
            fill="#FACC15"
            stroke="#92400E"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <g fill="#FEF08A" opacity="0.9">
            <circle cx="30" cy="20" r="1.6" />
            <circle cx="37" cy="18" r="1.8" />
            <circle cx="43" cy="22" r="1.5" />
          </g>
        </g>
      )}

      {/* Pectoral side fin */}
      <path
        d="M39 26 Q31 28 30 33 Q36 33 41 28 Z"
        fill={finColor}
        stroke="#1E293B"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />

      {/* Gill arc & Eye */}
      <path d="M46 18 Q44 24 46 30" stroke="#1E293B" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
      <circle cx="51.5" cy="21.5" r="2.7" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.2" />
      <circle cx="52.2" cy="21.5" r="1.35" fill="#0F172A" />
      <circle cx="52.6" cy="20.9" r="0.55" fill="#FFFFFF" />

      {/* Subtle rarity sparkle */}
      {(rarity === 'epico' || rarity === 'legendario') && (
        <path
          d="M14 9 L15.3 12 L18.3 13.3 L15.3 14.6 L14 17.6 L12.7 14.6 L9.7 13.3 L12.7 12 Z"
          fill={rarity === 'legendario' ? '#FACC15' : '#C084FC'}
        />
      )}
    </svg>
  );
}
