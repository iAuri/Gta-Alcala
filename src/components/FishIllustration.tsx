import { useId, useState } from 'react';
import type { FishSpeciesDef } from '../shared/types.ts';
import { getFishPhotoUrl } from '../lib/assets.ts';

interface FishIllustrationProps {
  species: FishSpeciesDef;
  size?: number;
  className?: string;
  /** 'photo' renders the generated underwater photograph for flagship species (with vector fallback). */
  variant?: 'vector' | 'photo';
}

interface SpeciesPalette {
  dorsal: string;
  mid: string;
  belly: string;
  finBase: string;
  finTip: string;
  finEdge: string;
  iris: string;
  scaleStroke: string;
  scaleOpacity: number;
  spotColor?: string;
  stripeColor?: string;
  cheekFlush?: string;
  barbelColor?: string;
}

function getSpeciesPalette(species: FishSpeciesDef): SpeciesPalette {
  switch (species.slug) {
    case 'alburno-plateado':
      return {
        dorsal: '#3E5B6B',
        mid: '#9FB6C2',
        belly: '#F4F8FA',
        finBase: '#B7C8D1',
        finTip: '#E8F1F5',
        finEdge: '#5E7583',
        iris: '#D9E5EC',
        scaleStroke: '#506A78',
        scaleOpacity: 0.24,
      };
    case 'boga-alcalaina':
      return {
        dorsal: '#4A555E',
        mid: '#8F9EA6',
        belly: '#EDEFF1',
        finBase: '#C8924C',
        finTip: '#E8BE7D',
        finEdge: '#6E4C20',
        iris: '#E5CFA2',
        scaleStroke: '#4D5A63',
        scaleOpacity: 0.28,
        stripeColor: '#697982',
      };
    case 'carpin-orilla':
      return {
        dorsal: '#6B4218',
        mid: '#C78634',
        belly: '#F7E2B8',
        finBase: '#9D531E',
        finTip: '#D5843B',
        finEdge: '#5A2C0B',
        iris: '#E8B86A',
        scaleStroke: '#4A2B0D',
        scaleOpacity: 0.42,
      };
    case 'barbo-serrano':
      return {
        dorsal: '#4C463B',
        mid: '#8A816E',
        belly: '#EAE6DA',
        finBase: '#A94F2E',
        finTip: '#D88357',
        finEdge: '#582515',
        iris: '#D9B675',
        scaleStroke: '#3D372E',
        scaleOpacity: 0.36,
        spotColor: '#2D2820',
        barbelColor: '#B89674',
      };
    case 'cacho-poza':
      return {
        dorsal: '#3B463F',
        mid: '#879184',
        belly: '#EEF0EB',
        finBase: '#B84B24',
        finTip: '#E37C49',
        finEdge: '#69250E',
        iris: '#DFC58E',
        scaleStroke: '#2E3631',
        scaleOpacity: 0.38,
      };
    case 'trucha-alcornocales':
      return {
        dorsal: '#244A40',
        mid: '#5B8472',
        belly: '#EBF0E5',
        finBase: '#876F43',
        finTip: '#D39B43',
        finEdge: '#4A381D',
        iris: '#D9B866',
        scaleStroke: '#1D3A33',
        scaleOpacity: 0.14,
        spotColor: '#1E2A22',
        cheekFlush: '#D4A85B',
      };
    case 'tenca-verdosa':
      return {
        dorsal: '#233417',
        mid: '#4C6429',
        belly: '#CDD49C',
        finBase: '#33451C',
        finTip: '#5C7532',
        finEdge: '#1A240E',
        iris: '#D96B27',
        scaleStroke: '#1B2811',
        scaleOpacity: 0.22,
        barbelColor: '#6D7F43',
      };
    case 'perca-sol-brava':
      return {
        dorsal: '#2B5B53',
        mid: '#7CA382',
        belly: '#E97C24',
        finBase: '#8C6232',
        finTip: '#D9943A',
        finEdge: '#463218',
        iris: '#E8A135',
        scaleStroke: '#1F3E37',
        scaleOpacity: 0.28,
        stripeColor: '#254C46',
        cheekFlush: '#1F7A8C',
      };
    case 'black-bass-alcala':
      return {
        dorsal: '#23361A',
        mid: '#596F3C',
        belly: '#E7E9D5',
        finBase: '#3B4D25',
        finTip: '#687C46',
        finEdge: '#1B2611',
        iris: '#C98A36',
        scaleStroke: '#1E2B15',
        scaleOpacity: 0.28,
        stripeColor: '#1E2A16',
      };
    case 'anguila-salado':
      return {
        dorsal: '#1F2B28',
        mid: '#44544D',
        belly: '#C7CFC6',
        finBase: '#2E3C37',
        finTip: '#64736A',
        finEdge: '#18211E',
        iris: '#B9A66C',
        scaleStroke: '#1D2623',
        scaleOpacity: 0.08,
      };
    case 'trucha-arcoiris-real':
      return {
        dorsal: '#2F4F4A',
        mid: '#9AAEA8',
        belly: '#F1F3F2',
        finBase: '#637C77',
        finTip: '#A4BAB4',
        finEdge: '#2E433F',
        iris: '#DFCFA0',
        scaleStroke: '#253D39',
        scaleOpacity: 0.16,
        spotColor: '#182221',
        cheekFlush: '#D45A7A',
      };
    case 'lucio-gazul':
      return {
        dorsal: '#1C3C30',
        mid: '#4B6F50',
        belly: '#E4EAD9',
        finBase: '#B05327',
        finTip: '#DF8B4D',
        finEdge: '#542410',
        iris: '#E5BD4B',
        scaleStroke: '#183026',
        scaleOpacity: 0.18,
        spotColor: '#D6CC8B',
      };
    case 'esturion-andaluz':
      return {
        dorsal: '#1F3147',
        mid: '#526C82',
        belly: '#D5DEE6',
        finBase: '#3E5061',
        finTip: '#B68A49',
        finEdge: '#1B2836',
        iris: '#D2A656',
        scaleStroke: '#253647',
        scaleOpacity: 0.14,
        barbelColor: '#C4B79C',
      };
    case 'siluro-hondo':
      return {
        dorsal: '#1D222B',
        mid: '#434C54',
        belly: '#A5ADA8',
        finBase: '#272E36',
        finTip: '#5B646B',
        finEdge: '#13171D',
        iris: '#B9985A',
        scaleStroke: '#161B22',
        scaleOpacity: 0.08,
        spotColor: '#252B31',
        barbelColor: '#7E7668',
      };
    case 'carpa-imperial-coracha':
      return {
        dorsal: '#7A4C0E',
        mid: '#D99B29',
        belly: '#FCEBC2',
        finBase: '#A62B19',
        finTip: '#E56C38',
        finEdge: '#5C140A',
        iris: '#F3C75C',
        scaleStroke: '#573308',
        scaleOpacity: 0.48,
        barbelColor: '#D9A15C',
      };
    case 'rey-del-barbate':
      return {
        dorsal: '#4E1A18',
        mid: '#B6563D',
        belly: '#F4DFB0',
        finBase: '#9F4624',
        finTip: '#E7B05C',
        finEdge: '#4D1F0E',
        iris: '#F6CA62',
        scaleStroke: '#3D1510',
        scaleOpacity: 0.42,
        cheekFlush: '#D97B48',
      };
    case 'gobio-piedra':
      return {
        dorsal: '#4A3A26',
        mid: '#8C704D',
        belly: '#EFE4CF',
        finBase: '#876335',
        finTip: '#C99B5E',
        finEdge: '#453118',
        iris: '#DFBD7C',
        scaleStroke: '#382B1B',
        scaleOpacity: 0.34,
        spotColor: '#2E2317',
        barbelColor: '#C9A87D',
      };
    case 'saboga-rio':
      return {
        dorsal: '#234C66',
        mid: '#7FA5BA',
        belly: '#F8FAFC',
        finBase: '#64748B',
        finTip: '#CBD5E1',
        finEdge: '#334155',
        iris: '#E2E8F0',
        scaleStroke: '#3B5C70',
        scaleOpacity: 0.28,
        spotColor: '#1E293B',
      };
    case 'lucioperca-embalse':
      return {
        dorsal: '#2B3A23',
        mid: '#677C56',
        belly: '#EDF2DF',
        finBase: '#A15A1B',
        finTip: '#E2953B',
        finEdge: '#472508',
        iris: '#6EE7B7',
        scaleStroke: '#222F1B',
        scaleOpacity: 0.28,
        stripeColor: '#1E2B17',
      };
    case 'koi-fantasma':
      return {
        dorsal: '#111827',
        mid: '#475569',
        belly: '#F8FAFC',
        finBase: '#B45309',
        finTip: '#FBBF24',
        finEdge: '#451A03',
        iris: '#FDE047',
        scaleStroke: '#1E293B',
        scaleOpacity: 0.4,
        spotColor: '#F8FAFC',
        barbelColor: '#F59E0B',
      };
    case 'pejelagarto-sierra':
      return {
        dorsal: '#2C4410',
        mid: '#5D7D25',
        belly: '#F7F2BF',
        finBase: '#854D0E',
        finTip: '#D97706',
        finEdge: '#422006',
        iris: '#FACC15',
        scaleStroke: '#1E3109',
        scaleOpacity: 0.42,
        spotColor: '#1C2E08',
      };
    case 'opah-dorado-pinar':
      return {
        dorsal: '#0B355C',
        mid: '#2E6FA3',
        belly: '#FDA4AF',
        finBase: '#B91C1C',
        finTip: '#F87171',
        finEdge: '#7F1D1D',
        iris: '#FDE047',
        scaleStroke: '#082542',
        scaleOpacity: 0.22,
        spotColor: '#F8FAFC',
        cheekFlush: '#FB7185',
      };
    default:
      return {
        dorsal: '#16212C',
        mid: '#3D4D5A',
        belly: '#C7CCD1',
        finBase: '#1F2C38',
        finTip: '#475664',
        finEdge: '#0E151D',
        iris: '#E2A43A',
        scaleStroke: '#0E151D',
        scaleOpacity: 0.14,
      };
  }
}

export function FishIllustration({
  species,
  size = 44,
  className = '',
  variant = 'vector',
}: FishIllustrationProps) {
  const uid = useId().replace(/:/g, '');
  const [imgError, setImgError] = useState(false);

  const photoUrl = variant === 'photo' ? getFishPhotoUrl(species.slug) : null;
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
        style={{ width: size, height: Math.round(size * 0.72) }}
      />
    );
  }

  const p = getSpeciesPalette(species);
  const bodyGradId = `fb-${uid}`;
  const finGradId = `ff-${uid}`;
  const shineGradId = `fs-${uid}`;
  const eyeGradId = `fe-${uid}`;
  const scalePatId = `fsc-${uid}`;
  const clipId = `fc-${uid}`;
  const shadowId = `fsh-${uid}`;
  const roseBandId = `frb-${uid}`;

  const commonDefs = (
    <defs>
      <linearGradient id={bodyGradId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={p.dorsal} />
        <stop offset="48%" stopColor={p.mid} />
        <stop offset="86%" stopColor={p.belly} />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
      </linearGradient>
      <linearGradient id={finGradId} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor={p.finBase} stopOpacity="0.95" />
        <stop offset="70%" stopColor={p.finTip} stopOpacity="0.72" />
        <stop offset="100%" stopColor={p.finTip} stopOpacity="0.45" />
      </linearGradient>
      <linearGradient id={shineGradId} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.52" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>
      <radialGradient id={eyeGradId} cx="42%" cy="38%" r="60%">
        <stop offset="0%" stopColor="#FFF7DC" />
        <stop offset="42%" stopColor={p.iris} />
        <stop offset="85%" stopColor="#26201A" />
        <stop offset="100%" stopColor="#0C0A09" />
      </radialGradient>
      <pattern id={scalePatId} width="5.5" height="4.8" patternUnits="userSpaceOnUse">
        <path
          d="M0 2.4 Q2.75 4.8 5.5 2.4 M-2.75 0 Q0 2.4 2.75 0 M2.75 0 Q5.5 2.4 8.25 0"
          fill="none"
          stroke={p.scaleStroke}
          strokeWidth="0.65"
          strokeOpacity={p.scaleOpacity}
        />
      </pattern>
      <filter id={shadowId} x="-10%" y="-15%" width="120%" height="135%">
        <feDropShadow dx="0" dy="1.4" stdDeviation="1.2" floodColor="#020617" floodOpacity="0.45" />
      </filter>
    </defs>
  );

  // 1. MEGALODON ABISMAL — Hyper-detailed prehistoric shark anatomy
  if (species.slug === 'megalodon-abismal') {
    const bodyPath =
      'M16 27 C24 14, 47 10, 68 18 C79 22, 86 25, 89 27 C85 30, 77 32, 69 32 C65 32, 63 30, 62 29 L69 32 C60 39, 34 39, 16 27 Z';
    return (
      <svg
        width={size}
        height={Math.round(size * 0.68)}
        viewBox="0 0 96 56"
        fill="none"
        className={className}
        aria-label={species.name}
      >
        <defs>
          <linearGradient id={bodyGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#121821" />
            <stop offset="46%" stopColor="#35424F" />
            <stop offset="72%" stopColor="#66717C" />
            <stop offset="100%" stopColor="#C8C4C2" />
          </linearGradient>
          <linearGradient id={finGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10161F" />
            <stop offset="100%" stopColor="#33404D" />
          </linearGradient>
          <radialGradient id={eyeGradId} cx="42%" cy="40%" r="58%">
            <stop offset="0%" stopColor="#FFE17D" />
            <stop offset="55%" stopColor="#C97A16" />
            <stop offset="100%" stopColor="#140D06" />
          </radialGradient>
          <linearGradient id={shineGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D7E6F5" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#D7E6F5" stopOpacity="0" />
          </linearGradient>
          <clipPath id={clipId}>
            <path d={bodyPath} />
          </clipPath>
          <filter id={shadowId} x="-10%" y="-15%" width="120%" height="135%">
            <feDropShadow dx="0" dy="2" stdDeviation="1.6" floodColor="#020617" floodOpacity="0.58" />
          </filter>
        </defs>
        <g filter={`url(#${shadowId})`}>
          {/* Rear caudal crescent tail */}
          <path d="M21 27 L5 7 Q12 22 10 27 Q13 33 7 47 L22 30 Z" fill={`url(#${finGradId})`} stroke="#0B1118" strokeWidth="0.9" />
          {/* Secondary dorsal & anal fins */}
          <path d="M24 22 L28 15 L33 21 Z" fill="#1A2430" stroke="#0B1118" strokeWidth="0.7" />
          <path d="M29 33 L24 41 L34 35 Z" fill="#2A343E" stroke="#0B1118" strokeWidth="0.7" />
          {/* Pelvic fin */}
          <path d="M44 35 L38 43 L49 36 Z" fill="#222C36" stroke="#0B1118" strokeWidth="0.7" />
          {/* Massive first dorsal fin */}
          <path d="M36 16 Q44 5 51 1 Q50 10 54 15 Z" fill={`url(#${finGradId})`} stroke="#090D12" strokeWidth="0.9" />
          {/* Muscular torso */}
          <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke="#0B1118" strokeWidth="1" />
          {/* Battle scars & countershading edge */}
          <g clipPath={`url(#${clipId})`}>
            <path d="M18 28 Q35 32 54 31 Q67 31 85 28 L88 38 L16 38 Z" fill="#D4D2D0" opacity="0.62" />
            <path d="M18 27 Q35 28 54 27 Q68 27 83 25" stroke="#1E2832" strokeWidth="2.4" strokeOpacity="0.28" strokeLinecap="round" />
            <path d="M26 24 Q42 15 66 19 Q50 19 26 24 Z" fill={`url(#${shineGradId})`} />
            {/* Dermal scars */}
            <g stroke="#CBD5E1" strokeWidth="0.75" strokeLinecap="round" opacity="0.5">
              <path d="M34 19 L37 24" />
              <path d="M37 18 L40 23" />
              <path d="M45 20 L48 24" />
              <path d="M58 18 L60 22" />
            </g>
            {/* Subtle crimson belly abrasion */}
            <path d="M30 33 Q48 36 62 32" stroke="#7F1D1D" strokeWidth="1.2" opacity="0.4" />
            {/* Open jaw cavity */}
            <path d="M62 29 L78 27 L74 33 L62 32 Z" fill="#2A0909" />
            {/* Upper & lower serrated teeth */}
            <path d="M64 28.8 L65.5 30.8 L67 28.5 L68.6 30.6 L70.2 28.2 L71.8 30.2 L73.4 27.9 L75 29.7 L76.6 27.6" stroke="#F8FAFC" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M65.5 31.8 L67.2 30.4 L68.8 31.9 L70.5 30.4 L72.2 31.6 L73.8 30.1" stroke="#E2E8F0" strokeWidth="0.85" strokeLinecap="round" strokeLinejoin="round" />
            {/* Five incised gill slits */}
            <g stroke="#0A0E14" strokeWidth="1.05" strokeLinecap="round">
              <path d="M51 22 Q49.5 27 51 32" />
              <path d="M54 22 Q52.5 27 54 32" />
              <path d="M57 22.3 Q55.5 27 57 31.6" />
              <path d="M60 22.6 Q58.5 27 60 31.2" />
              <path d="M63 23 Q61.8 27 63 30.6" />
            </g>
            <g stroke="#8E9AA6" strokeWidth="0.35" strokeLinecap="round" opacity="0.55">
              <path d="M51.7 22.2 Q50.3 27 51.7 31.6" />
              <path d="M54.7 22.2 Q53.3 27 54.7 31.6" />
              <path d="M57.7 22.5 Q56.3 27 57.7 31.2" />
            </g>
          </g>
          {/* Long sweeping pectoral fin */}
          <path d="M58 29 Q47 36 42 49 Q54 43 62 32 Z" fill={`url(#${finGradId})`} stroke="#090D12" strokeWidth="0.9" />
          <path d="M58 30 Q49 36 44 46" stroke="#8FA1B2" strokeWidth="0.45" opacity="0.35" />
          {/* Nostril & sensory pits */}
          <ellipse cx="83" cy="25.8" rx="0.9" ry="0.5" fill="#0B1118" />
          {/* Eye */}
          <ellipse cx="75.8" cy="22.8" rx="2.3" ry="1.9" fill={`url(#${eyeGradId})`} stroke="#090D12" strokeWidth="0.7" />
          <circle cx="76" cy="22.8" r="0.95" fill="#050505" />
          <circle cx="76.6" cy="22.1" r="0.42" fill="#FFFFFF" />
          <path d="M72.6 20.6 Q75.8 19.6 79 21.1" stroke="#090D12" strokeWidth="1" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  // 2. ANGUILA DEL SALADO — Sinuous serpentine European eel
  if (species.slug === 'anguila-salado') {
    const bodyPath =
      'M6 25 C12 22, 20 19, 30 22 C41 26, 52 32, 65 27 C74 23, 81 19, 87 21 C89 22, 90 24, 86 25.5 C79 28, 71 31, 61 34 C49 38, 37 33, 27 29 C18 26, 11 27, 6 25 Z';
    return (
      <svg width={size} height={Math.round(size * 0.68)} viewBox="0 0 96 56" fill="none" className={className} aria-label={species.name}>
        {commonDefs}
        <clipPath id={clipId}>
          <path d={bodyPath} />
        </clipPath>
        <g filter={`url(#${shadowId})`}>
          {/* Continuous dorsal-caudal-anal ribbon fin fold */}
          <path
            d="M4 25 C10 20, 19 16, 30 19 C41 22, 53 28, 66 23 L66 30 C52 39, 39 36, 26 32 C16 28, 9 29, 4 25 Z"
            fill={`url(#${finGradId})`}
            stroke={p.finEdge}
            strokeWidth="0.7"
          />
          <g stroke={p.finEdge} strokeWidth="0.35" opacity="0.4">
            <path d="M12 21 L12 24 M18 19 L18 22 M24 19 L24 22 M31 20 L31 23 M38 23 L38 26 M46 25 L46 28 M54 27 L54 30 M16 29 L16 26 M24 31 L24 28 M34 34 L34 31 M44 36 L44 33 M54 35 L54 32" />
          </g>
          <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke="#141C19" strokeWidth="0.9" />
          <g clipPath={`url(#${clipId})`}>
            <path d="M12 23 C25 19, 42 29, 64 26 C74 24, 81 20, 86 22" stroke={`url(#${shineGradId})`} strokeWidth="2.8" fill="none" strokeLinecap="round" />
            <path d="M14 25 C28 24, 44 34, 66 29 C73 27, 79 24, 83 24" stroke="#E2E8D8" strokeWidth="1" strokeOpacity="0.4" strokeDasharray="1.5 2.5" />
          </g>
          {/* Small rounded pectoral fin */}
          <path d="M77 25 Q72 26 72 29.5 Q76.5 29.5 78.5 26 Z" fill={p.finTip} stroke={p.finEdge} strokeWidth="0.6" />
          {/* Mouth gape & gill pore */}
          <path d="M84 24.5 L88.5 24" stroke="#0F1715" strokeWidth="0.8" strokeLinecap="round" />
          <path d="M78 22.8 Q77 25 78 27" stroke="#0F1715" strokeWidth="0.7" strokeLinecap="round" opacity="0.7" />
          {/* Glassy eye */}
          <circle cx="84.2" cy="22.1" r="1.45" fill={`url(#${eyeGradId})`} stroke="#0F1715" strokeWidth="0.5" />
          <circle cx="84.4" cy="22.1" r="0.65" fill="#090A0A" />
          <circle cx="84.7" cy="21.7" r="0.28" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 3. LUCIO DEL GAZUL & PEJELAGARTO DE LA SIERRA — Torpedo ambush predators with elongated jaw
  if (species.slug === 'lucio-gazul' || species.slug === 'pejelagarto-sierra') {
    const bodyPath =
      'M16 27 C28 21, 56 20, 74 22 C82 22.5, 88 23.5, 91 25 C87 28, 79 30, 72 30.5 C56 32.5, 32 34, 16 27 Z';
    return (
      <svg width={size} height={Math.round(size * 0.68)} viewBox="0 0 96 56" fill="none" className={className} aria-label={species.name}>
        {commonDefs}
        <clipPath id={clipId}>
          <path d={bodyPath} />
        </clipPath>
        <g filter={`url(#${shadowId})`}>
          {/* Deeply forked caudal fin */}
          <path d="M18 27 L4 15 Q9 27 4 39 L18 29 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.8" />
          {/* Rear-set dorsal & anal fins (pike signature) */}
          <path d="M22 23 Q26 14 34 15 L36 22 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.75" />
          <path d="M23 31 Q26 39 33 38 L35 32 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.75" />
          {/* Pelvic & pectoral fins */}
          <path d="M47 32 L41 40 L52 33 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          <g stroke={p.finEdge} strokeWidth="0.4" opacity="0.55">
            <path d="M16 26 L7 19 M15 27 L6 27 M16 28 L7 35 M25 22 L28 16 M30 22 L32 16" />
          </g>
          <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke="#142A20" strokeWidth="0.9" />
          <g clipPath={`url(#${clipId})`}>
            <rect x="0" y="0" width="96" height="56" fill={`url(#${scalePatId})`} />
            {/* Organic pale gold chain spots */}
            <g fill={p.spotColor} opacity="0.65">
              <ellipse cx="26" cy="25" rx="1.6" ry="1" />
              <ellipse cx="33" cy="28" rx="1.8" ry="1" />
              <ellipse cx="39" cy="24" rx="1.7" ry="1" />
              <ellipse cx="46" cy="27" rx="1.9" ry="1.1" />
              <ellipse cx="52" cy="24" rx="1.7" ry="1" />
              <ellipse cx="59" cy="28" rx="1.9" ry="1.1" />
              <ellipse cx="64" cy="24" rx="1.6" ry="0.9" />
              <ellipse cx="30" cy="30" rx="1.4" ry="0.8" />
              <ellipse cx="44" cy="30" rx="1.5" ry="0.8" />
              <ellipse cx="55" cy="30" rx="1.4" ry="0.8" />
            </g>
            <path d="M22 23.5 Q52 21.5 76 23.5" stroke={`url(#${shineGradId})`} strokeWidth="2.4" fill="none" />
          </g>
          {/* Duckbill jaw with teeth glint */}
          <path d="M77 27.6 L90 25.4" stroke="#0F2018" strokeWidth="0.9" strokeLinecap="round" />
          <path d="M80 27.4 L81.2 26.2 M83.2 26.8 L84.2 25.7 M86.2 26.2 L87 25.3" stroke="#F8FAFC" strokeWidth="0.55" />
          {/* Operculum */}
          <path d="M72 22.5 Q69.5 26.5 72.5 30.2" stroke="#182C22" strokeWidth="0.9" opacity="0.7" />
          <path d="M70 23 Q68 26.5 70 29.8" stroke="#182C22" strokeWidth="0.55" opacity="0.45" />
          {/* Pectoral fin */}
          <path d="M68 29.5 Q61 32 59 36.5 Q66 36 70 30.5 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          {/* Sharp predator golden eye */}
          <circle cx="79.2" cy="23.8" r="2" fill={`url(#${eyeGradId})`} stroke="#14221A" strokeWidth="0.6" />
          <circle cx="79.5" cy="23.8" r="0.9" fill="#080A08" />
          <circle cx="79.9" cy="23.3" r="0.38" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 4. ESTURION ANDALUZ — Armored bony scutes, upturned rostrum, hanging barbels & shark tail
  if (species.slug === 'esturion-andaluz') {
    const bodyPath =
      'M16 29 C28 21, 52 19, 71 23 C81 24.5, 88 22.5, 92 24 C89 27.5, 82 29.5, 76 30.5 C64 33, 38 35, 16 29 Z';
    return (
      <svg width={size} height={Math.round(size * 0.68)} viewBox="0 0 96 56" fill="none" className={className} aria-label={species.name}>
        {commonDefs}
        <clipPath id={clipId}>
          <path d={bodyPath} />
        </clipPath>
        <g filter={`url(#${shadowId})`}>
          {/* Heterocercal sturgeon tail */}
          <path d="M18 29 L4 11 Q12 24 12 29 Q13 34 8 40 L20 31 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.8" />
          {/* Rear dorsal & anal */}
          <path d="M25 24 Q29 15 37 16 L39 23 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.7" />
          <path d="M28 32 L24 39 L35 33 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          <path d="M47 33 L42 40 L52 34 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          {/* Hanging sensory barbels */}
          <g stroke={p.barbelColor} strokeWidth="0.85" strokeLinecap="round" fill="none">
            <path d="M84 28 Q83 32 82 34" />
            <path d="M86 27.5 Q86 31.5 85.5 33.5" />
            <path d="M82 28.5 Q80 31.5 79 33" />
          </g>
          <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke="#142230" strokeWidth="0.9" />
          <g clipPath={`url(#${clipId})`}>
            <path d="M20 25 Q52 21 76 24" stroke={`url(#${shineGradId})`} strokeWidth="2.5" fill="none" />
            {/* Lateral row of armored bony scute diamonds */}
            <g fill="#E6EEF5" stroke="#1E2F40" strokeWidth="0.45">
              {[24, 30, 36, 42, 48, 54, 60, 66].map((x) => (
                <path key={x} d={`M${x - 2.3} 27 L${x} 25.1 L${x + 2.3} 27 L${x} 28.9 Z`} />
              ))}
            </g>
            {/* Ventral pale edge */}
            <path d="M20 31 Q46 34 75 30 L75 35 L18 35 Z" fill="#DDE6EE" opacity="0.55" />
          </g>
          {/* Dorsal armor ridge scutes */}
          <g fill="#CBD5E1" stroke="#1E2F40" strokeWidth="0.45">
            {[38, 44, 50, 56, 62, 68].map((x) => (
              <path key={x} d={`M${x - 2} 22 L${x + 0.5} 19.6 L${x + 2.2} 21.8 Z`} />
            ))}
          </g>
          {/* Gill plate */}
          <path d="M72 23.5 Q69 27.5 72.5 31" stroke="#172433" strokeWidth="0.95" />
          {/* Large triangular pectoral fin */}
          <path d="M68 30.5 Q59 35 55 42 Q65 39 71 31.5 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.75" />
          {/* Small prehistoric eye */}
          <circle cx="79.5" cy="24.2" r="1.6" fill={`url(#${eyeGradId})`} stroke="#142230" strokeWidth="0.55" />
          <circle cx="79.7" cy="24.2" r="0.7" fill="#0A0E12" />
          <circle cx="80" cy="23.8" r="0.3" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 5. SILURO DE POZA HONDA — Giant flat-headed wels catfish with sweeping whiskers
  if (species.slug === 'siluro-hondo') {
    const bodyPath =
      'M12 27 C24 22, 46 21, 66 19 C77 18, 86 21, 89 25 C89 29, 82 32.5, 72 33 C52 34, 28 33, 12 27 Z';
    return (
      <svg width={size} height={Math.round(size * 0.68)} viewBox="0 0 96 56" fill="none" className={className} aria-label={species.name}>
        {commonDefs}
        <clipPath id={clipId}>
          <path d={bodyPath} />
        </clipPath>
        <g filter={`url(#${shadowId})`}>
          {/* Long rounded paddle tail + continuous anal ribbon */}
          <path d="M18 27 Q6 19 4 27 Q6 36 18 29 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.75" />
          <path d="M17 30 C30 37, 48 39, 60 33 L18 30 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.7" />
          {/* Tiny forward dorsal fin */}
          <path d="M58 20 Q61 13 65 14 L66 19.5 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          {/* Sweeping maxillary whisker barbels */}
          <g stroke={p.barbelColor} strokeLinecap="round" fill="none">
            <path d="M86 27 Q79 34 69 41" strokeWidth="1.15" />
            <path d="M87 26.5 Q83 34 78 39" strokeWidth="0.75" opacity="0.85" />
            <path d="M85 28 Q83 33 81 35" strokeWidth="0.65" opacity="0.7" />
          </g>
          <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke="#0F141A" strokeWidth="0.9" />
          <g clipPath={`url(#${clipId})`}>
            {/* Marbled dark scaleless skin blotches */}
            <g fill={p.spotColor} opacity="0.5">
              <ellipse cx="28" cy="26" rx="4.5" ry="2.2" />
              <ellipse cx="42" cy="24" rx="5.5" ry="2.6" />
              <ellipse cx="55" cy="27" rx="6" ry="2.8" />
              <ellipse cx="68" cy="24" rx="4.5" ry="2.4" />
              <ellipse cx="36" cy="30" rx="4" ry="1.8" />
              <ellipse cx="52" cy="31" rx="5" ry="2" />
            </g>
            <path d="M22 24.5 Q52 20.5 78 21.5" stroke={`url(#${shineGradId})`} strokeWidth="2.8" fill="none" />
          </g>
          {/* Broad gill slit & flat mouth */}
          <path d="M71 21.5 Q68 27 72 32" stroke="#0C1015" strokeWidth="1" />
          <path d="M81 27.5 L88.8 25.8" stroke="#0C1015" strokeWidth="1.1" strokeLinecap="round" />
          {/* Rounded pectoral fin */}
          <path d="M70 30 Q62 34 61 39 Q68 38.5 73 31.5 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.7" />
          {/* Small deep-set catfish eye */}
          <circle cx="81" cy="22.8" r="1.45" fill={`url(#${eyeGradId})`} stroke="#0C1015" strokeWidth="0.55" />
          <circle cx="81.2" cy="22.8" r="0.65" fill="#050505" />
          <circle cx="81.5" cy="22.4" r="0.28" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 6. PERCA SOL, BLACK BASS, LUCIOPERCA & OPAH — Deep-bodied & dual-dorsal silhouettes
  if (
    species.slug === 'perca-sol-brava' ||
    species.slug === 'black-bass-alcala' ||
    species.slug === 'lucioperca-embalse' ||
    species.slug === 'opah-dorado-pinar'
  ) {
    const isSunfish = species.slug === 'perca-sol-brava' || species.slug === 'opah-dorado-pinar';
    const bodyPath = isSunfish
      ? 'M22 28 C28 12, 56 10, 74 20 C80 23.5, 83 26, 82 28.5 C78 36, 61 44, 42 42 C31 41, 24 35, 22 28 Z'
      : 'M18 28 C27 16, 54 14, 72 20 C79 22.5, 84 25, 85 27.5 C83 32, 74 37, 56 38 C38 39, 25 35, 18 28 Z';
    return (
      <svg width={size} height={Math.round(size * 0.68)} viewBox="0 0 96 56" fill="none" className={className} aria-label={species.name}>
        {commonDefs}
        <clipPath id={clipId}>
          <path d={bodyPath} />
        </clipPath>
        <g filter={`url(#${shadowId})`}>
          {/* Tail fin */}
          <path d={isSunfish ? 'M25 28 L9 15 Q14 28 9 41 L25 30 Z' : 'M20 28 L6 16 Q12 28 6 40 L20 30 Z'} fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.8" />
          {/* Spiny anterior dorsal + rounded soft dorsal */}
          {isSunfish ? (
            <path d="M31 16 L36 7 L40 11 L44 6 L49 10 L54 7 L59 10 L63 13 L65 18 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.7" strokeLinejoin="round" />
          ) : (
            <path d="M30 20 L34 11 L39 14 L43 9 L48 13 L53 11 L57 16 L60 12 L65 17 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.7" strokeLinejoin="round" />
          )}
          {/* Anal & pelvic fins */}
          <path d={isSunfish ? 'M35 41 L30 49 L46 43 Z' : 'M31 36 L26 44 L40 38 Z'} fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.7" />
          <path d={isSunfish ? 'M54 41 L47 49 L59 41 Z' : 'M52 37 L46 44 L57 38 Z'} fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke={p.finEdge} strokeWidth="0.9" />
          <g clipPath={`url(#${clipId})`}>
            <rect x="0" y="0" width="96" height="56" fill={`url(#${scalePatId})`} />
            {isSunfish ? (
              <>
                <g stroke={p.stripeColor} strokeWidth="3" strokeLinecap="round" opacity="0.45">
                  <path d="M36 16 L34 38" />
                  <path d="M44 14 L42 39" />
                  <path d="M52 14 L50 38" />
                  <path d="M60 15 L58 36" />
                </g>
                <path d="M64 31 Q74 34 80 28 L76 41 L56 42 Z" fill="#F97316" opacity="0.7" />
              </>
            ) : (
              <g fill={p.stripeColor} opacity="0.6">
                <ellipse cx="29" cy="27" rx="3.2" ry="1.8" />
                <ellipse cx="37" cy="26" rx="3.6" ry="2.1" />
                <ellipse cx="46" cy="27" rx="4" ry="2.2" />
                <ellipse cx="55" cy="26" rx="3.8" ry="2" />
                <ellipse cx="63" cy="27" rx="3.2" ry="1.8" />
              </g>
            )}
            <path d="M30 21 Q52 15 70 21" stroke={`url(#${shineGradId})`} strokeWidth="3" fill="none" />
          </g>
          {/* Gill operculum + signature sunfish ear tab */}
          <path d="M67 19 Q63 28 67 36" stroke={p.finEdge} strokeWidth="0.95" opacity="0.72" />
          {isSunfish && (
            <>
              <ellipse cx="65.5" cy="25" rx="3.2" ry="2.2" fill="#182124" stroke="#DC2626" strokeWidth="0.75" />
              <path d="M68 29 Q73 27 78 29 M69 32 Q74 30 79 31.5" stroke="#22D3EE" strokeWidth="0.65" opacity="0.7" />
            </>
          )}
          {/* Pectoral fin */}
          <path d="M63 29 Q54 31 53 36.5 Q60 36 65 31 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          {/* Jawline */}
          <path d={isSunfish ? 'M76 29.5 L82 28' : 'M72 30.5 L84.5 27.5'} stroke="#1B2118" strokeWidth="0.95" strokeLinecap="round" />
          {/* Eye */}
          <circle cx="74.5" cy="23.5" r="2.4" fill={`url(#${eyeGradId})`} stroke="#141C16" strokeWidth="0.6" />
          <circle cx="74.9" cy="23.5" r="1.15" fill="#060806" />
          <circle cx="75.4" cy="22.8" r="0.45" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 7. TRUCHA ARCOÍRIS & TRUCHA ALCORNOCALES — Salmonids with adipose fin & organic speckles
  if (species.slug === 'trucha-arcoiris-real' || species.slug === 'trucha-alcornocales') {
    const isRainbow = species.slug === 'trucha-arcoiris-real';
    const bodyPath =
      'M16 28 C25 18, 49 15, 70 20 C79 22, 85 24.5, 86 27 C84 31, 76 35, 65 36.5 C46 39, 27 35, 16 28 Z';
    return (
      <svg width={size} height={Math.round(size * 0.68)} viewBox="0 0 96 56" fill="none" className={className} aria-label={species.name}>
        {commonDefs}
        {isRainbow && (
          <linearGradient id={roseBandId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#D66284" stopOpacity="0.15" />
            <stop offset="35%" stopColor="#DF6688" stopOpacity="0.72" />
            <stop offset="85%" stopColor="#D84A70" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#D84A70" stopOpacity="0.15" />
          </linearGradient>
        )}
        <clipPath id={clipId}>
          <path d={bodyPath} />
        </clipPath>
        <g filter={`url(#${shadowId})`}>
          {/* Broad slightly forked caudal fin */}
          <path d="M18 28 L5 15 Q9 28 5 41 L19 30 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.8" />
          {/* Dorsal fin */}
          <path d="M40 19 Q45 8 54 11 L57 18 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.75" />
          {/* Signature fleshy salmonid adipose fin */}
          <path d="M25 23 Q26.5 18 30 20 L31 23.5 Z" fill={p.dorsal} stroke={p.finEdge} strokeWidth="0.55" />
          {/* Anal & pelvic fins */}
          <path d="M29 34 L25 42 L36 36 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          <path d="M49 36 L44 43 L54 37 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke="#1C2E2B" strokeWidth="0.9" />
          <g clipPath={`url(#${clipId})`}>
            <rect x="0" y="0" width="96" height="56" fill={`url(#${scalePatId})`} />
            {isRainbow && (
              <path d="M18 28.5 Q46 25 76 26.5" stroke={`url(#${roseBandId})`} strokeWidth="5.2" fill="none" strokeLinecap="round" />
            )}
            {/* Organic dorsal black speckles */}
            <g fill={p.spotColor} opacity="0.72">
              {[
                [26, 23], [31, 21], [35, 24], [40, 20], [45, 22], [49, 19],
                [53, 23], [58, 20], [63, 22], [68, 21], [38, 25], [44, 25],
                [51, 26], [59, 25], [65, 24], [29, 26], [34, 22], [47, 21],
              ].map(([cx, cy], idx) => (
                <circle key={idx} cx={cx} cy={cy} r={idx % 3 === 0 ? 0.95 : 0.72} />
              ))}
            </g>
            {!isRainbow && (
              <g fill="#DC2626" opacity="0.65">
                <circle cx="33" cy="27" r="1.05" />
                <circle cx="43" cy="28" r="1.1" />
                <circle cx="52" cy="27.5" r="1" />
                <circle cx="60" cy="28" r="0.95" />
              </g>
            )}
            <path d="M24 23.5 Q48 16.5 72 21.5" stroke={`url(#${shineGradId})`} strokeWidth="2.8" fill="none" />
          </g>
          {/* Tail spots */}
          <g fill="#1A2624" opacity="0.55">
            <circle cx="11" cy="22" r="0.65" />
            <circle cx="13" cy="26" r="0.6" />
            <circle cx="11" cy="31" r="0.65" />
            <circle cx="9" cy="28" r="0.55" />
          </g>
          {/* Gill plate with pink/amber cheek blush */}
          <path d="M68 20 Q64.5 27 68.5 34" stroke="#1E302C" strokeWidth="0.95" opacity="0.72" />
          {p.cheekFlush && <ellipse cx="70.5" cy="27" rx="3.4" ry="4" fill={p.cheekFlush} opacity="0.32" />}
          {/* Pectoral fin */}
          <path d="M64 30.5 Q56 32.5 54 37.5 Q61 37 66 32 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
          {/* Curved trout mouth */}
          <path d="M77 29.5 L85.5 27.6" stroke="#1B2825" strokeWidth="0.95" strokeLinecap="round" />
          {/* Glassy eye */}
          <circle cx="76.5" cy="24" r="2.2" fill={`url(#${eyeGradId})`} stroke="#142220" strokeWidth="0.6" />
          <circle cx="76.8" cy="24" r="1.05" fill="#060808" />
          <circle cx="77.2" cy="23.4" r="0.42" fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  // 8. CARPS, BARBELS, TENCH & ROYAL LEGENDS (and slender silver cyprinids)
  const isSlender =
    species.slug === 'alburno-plateado' ||
    species.slug === 'boga-alcalaina' ||
    species.slug === 'cacho-poza' ||
    species.slug === 'saboga-rio';
  const hasBarbels =
    species.slug === 'barbo-serrano' ||
    species.slug === 'gobio-piedra' ||
    species.slug === 'tenca-verdosa' ||
    species.slug === 'koi-fantasma' ||
    species.slug === 'carpa-imperial-coracha';
  const isImperial = species.slug === 'carpa-imperial-coracha' || species.slug === 'koi-fantasma';
  const isKing = species.slug === 'rey-del-barbate';

  const bodyPath = isSlender
    ? 'M16 28 C25 19, 49 17, 69 21 C78 23, 84 25.5, 85 27.5 C83 31, 75 34.5, 62 35.5 C44 37, 26 34, 16 28 Z'
    : isImperial
      ? 'M17 28 C26 14, 52 10, 72 19 C80 22.5, 85 26, 86 28.5 C83 33.5, 74 39, 57 41 C38 42.5, 25 36, 17 28 Z'
      : 'M17 28 C26 15, 51 13, 71 20 C79 23, 84 25.5, 85 28 C82 32.5, 73 37.5, 57 39 C39 40, 25 35, 17 28 Z';

  return (
    <svg width={size} height={Math.round(size * 0.68)} viewBox="0 0 96 56" fill="none" className={className} aria-label={species.name}>
      {commonDefs}
      <clipPath id={clipId}>
        <path d={bodyPath} />
      </clipPath>
      <g filter={`url(#${shadowId})`}>
        {/* Flowing rayed caudal fin */}
        <path
          d={
            isImperial || isKing
              ? 'M20 27 L3 10 Q10 27 4 46 L21 31 Z'
              : 'M19 28 L5 15 Q10 28 5 41 L20 30 Z'
          }
          fill={`url(#${finGradId})`}
          stroke={p.finEdge}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
        {/* Long dorsal fin (carp/king) or sleek mid dorsal */}
        <path
          d={
            isImperial
              ? 'M31 19 Q45 7 62 15 L63 20 Z'
              : isKing
                ? 'M33 19 Q46 5 57 12 L59 19 Z'
                : isSlender
                  ? 'M42 20 Q48 11 54 14 L56 20 Z'
                  : 'M34 19 Q44 9 57 15 L59 20 Z'
          }
          fill={`url(#${finGradId})`}
          stroke={p.finEdge}
          strokeWidth="0.75"
          strokeLinejoin="round"
        />
        {/* Trailing filaments on royal specimens */}
        {isKing && (
          <g stroke={p.finTip} strokeWidth="0.65" opacity="0.85" fill="none">
            <path d="M5 13 Q2 9 1 7" />
            <path d="M5 44 Q2 48 1 50" />
            <path d="M47 10 Q42 5 39 4" />
          </g>
        )}
        {/* Anal & pelvic fins */}
        <path d="M31 35 L25 44 L39 37 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
        <path d="M51 37 L45 45 L56 38 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.65" />
        {/* Delicate fin ray hatching */}
        <g stroke={p.finEdge} strokeWidth="0.38" opacity="0.45">
          <path d="M18 26 L7 16 M18 28 L8 28 M18 30 L8 39 M38 18 L41 12 M44 18 L47 12 M50 18 L53 13" />
        </g>

        {/* Body */}
        <path d={bodyPath} fill={`url(#${bodyGradId})`} stroke={p.finEdge} strokeWidth="0.9" />
        <g clipPath={`url(#${clipId})`}>
          {/* Real overlapping crescent scale mesh */}
          <rect x="0" y="0" width="96" height="56" fill={`url(#${scalePatId})`} />
          {/* Species markings */}
          {p.stripeColor && (
            <path d="M22 28 Q50 24 72 26" stroke={p.stripeColor} strokeWidth="2.8" strokeOpacity="0.32" fill="none" />
          )}
          {p.spotColor && (
            <g fill={p.spotColor} opacity="0.48">
              <circle cx="32" cy="23" r="1.2" />
              <circle cx="41" cy="21" r="1.35" />
              <circle cx="49" cy="24" r="1.15" />
              <circle cx="57" cy="22" r="1.25" />
              <circle cx="37" cy="27" r="1.05" />
              <circle cx="46" cy="28" r="1.1" />
            </g>
          )}
          {/* Metallic highlight ribbon simulating wet underwater caustics */}
          <path d="M25 22.5 Q49 14.5 72 21.5" stroke={`url(#${shineGradId})`} strokeWidth="3.2" fill="none" />
          {isImperial && (
            <path d="M28 24 Q48 18 68 24" stroke="#FEF08A" strokeWidth="1.2" strokeOpacity="0.52" fill="none" />
          )}
          {isKing && (
            <path d="M22 27.5 Q52 24 74 26.5" stroke="#F87171" strokeWidth="2.8" strokeOpacity="0.42" fill="none" />
          )}
          {/* Subtle lateral line pores */}
          <path d="M21 29 Q46 27 66 26.5" stroke={p.scaleStroke} strokeWidth="0.45" strokeDasharray="1.2 1.8" opacity="0.45" fill="none" />
        </g>

        {/* Barbels */}
        {hasBarbels && (
          <g stroke={p.barbelColor} strokeWidth="0.9" strokeLinecap="round" fill="none">
            <path d="M83 29.2 Q82.5 33.5 80.5 35.5" />
            <path d="M84.6 28.8 Q85 32 84.2 33.8" />
          </g>
        )}

        {/* Anatomically curved operculum & preoperculum */}
        <path d="M68 20 Q64 27.5 68 35" stroke={p.finEdge} strokeWidth="0.95" opacity="0.72" />
        <path d="M65.8 21.2 Q62.4 27.5 66 33.8" stroke={p.finEdge} strokeWidth="0.5" opacity="0.42" />
        {p.cheekFlush && <ellipse cx="70" cy="28" rx="3.4" ry="3.8" fill={p.cheekFlush} opacity="0.28" />}

        {/* Sweeping pectoral fin */}
        <path d="M65 30 Q55 32 52 39 Q61 38 67 31.5 Z" fill={`url(#${finGradId})`} stroke={p.finEdge} strokeWidth="0.7" />
        <path d="M63 31.5 L55 37.5 M64 32 L59 37.5" stroke={p.finEdge} strokeWidth="0.35" opacity="0.45" />

        {/* Mouth curve & nostril pit */}
        <path d="M78 30 L85 28.2" stroke="#1E1B18" strokeWidth="0.9" strokeLinecap="round" />
        <circle cx="80.5" cy="24.2" r="0.55" fill="#1E1B18" opacity="0.65" />

        {/* Photorealistic glassy cornea eye */}
        <circle cx="75.5" cy="24" r="2.35" fill={`url(#${eyeGradId})`} stroke="#141414" strokeWidth="0.6" />
        <circle cx="75.85" cy="24" r="1.1" fill="#060606" />
        <circle cx="76.35" cy="23.35" r="0.44" fill="#FFFFFF" />
        <path d="M74 22.8 Q75.5 21.9 77 22.8" stroke="#FFFFFF" strokeWidth="0.35" opacity="0.6" fill="none" />
      </g>
    </svg>
  );
}
