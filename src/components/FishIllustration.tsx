import type { FishSpeciesDef } from '../shared/types.ts';

interface FishIllustrationProps {
  species: FishSpeciesDef;
  size?: number;
  className?: string;
}

export function FishIllustration({ species, size = 44, className = '' }: FishIllustrationProps) {
  const { bodyColor, bellyColor, finColor, pattern, rarity } = species;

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
