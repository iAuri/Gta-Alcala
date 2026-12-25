import React, { useId } from 'react';
import { CAR_MODELS_BY_SLUG } from '../shared/constants.ts';
import type { CarBodyStyle, CarWheelStyle } from '../shared/types.ts';

export interface CarIllustrationProps {
  modelSlug: string;
  paintColor: string;
  wheelStyle?: CarWheelStyle;
  rimColor?: string;
  spoilerLevel?: number;
  neonColor?: string | null;
  tintLevel?: number;
  suspensionLevel?: number;
  exhaustLevel?: number;
  className?: string;
  showFloorShadow?: boolean;
}

const WheelAssembly: React.FC<{
  cx: number;
  cy: number;
  r: number;
  wheelStyle: CarWheelStyle;
  rimColor: string;
}> = ({ cx, cy, r, wheelStyle, rimColor }) => {
  const rimR = r * 0.67;
  const isPerformance = wheelStyle !== 'steel';

  return (
    <g>
      {/* Tire sidewall */}
      <circle cx={cx} cy={cy} r={r} fill="#141416" stroke="#27272A" strokeWidth="1.5" />
      <circle cx={cx} cy={cy} r={r * 0.84} fill="none" stroke="#2E2E33" strokeWidth="1.2" />

      {/* Brake disc & caliper visible on alloy / forged wheels */}
      {isPerformance && (
        <g>
          <circle cx={cx} cy={cy} r={rimR * 0.84} fill="#3F3F46" />
          <path
            d={`M ${cx + rimR * 0.25} ${cy - rimR * 0.58} A ${rimR * 0.68} ${rimR * 0.68} 0 0 1 ${cx + rimR * 0.65} ${cy - rimR * 0.12} L ${cx + rimR * 0.35} ${cy - rimR * 0.05} Z`}
            fill={wheelStyle === 'carbon-aero' ? '#F59E0B' : '#DC2626'}
          />
        </g>
      )}

      {/* Rim outer barrel */}
      <circle
        cx={cx}
        cy={cy}
        r={rimR}
        fill={wheelStyle === 'steel' ? '#4B5563' : 'none'}
        stroke={rimColor}
        strokeWidth={wheelStyle === 'steel' ? 2 : 3}
      />

      {/* Spokes by wheel style */}
      {wheelStyle === 'steel' && (
        <g>
          <circle cx={cx} cy={cy} r={rimR * 0.72} fill={rimColor} opacity="0.9" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <circle
              key={deg}
              cx={cx + Math.cos((deg * Math.PI) / 180) * (rimR * 0.45)}
              cy={cy + Math.sin((deg * Math.PI) / 180) * (rimR * 0.45)}
              r={1.9}
              fill="#1F2937"
            />
          ))}
        </g>
      )}

      {wheelStyle === 'sport5' && (
        <g stroke={rimColor} strokeWidth="3.2" strokeLinecap="round">
          {[0, 72, 144, 216, 288].map((deg) => (
            <line
              key={deg}
              x1={cx}
              y1={cy}
              x2={cx + Math.cos(((deg - 90) * Math.PI) / 180) * rimR}
              y2={cy + Math.sin(((deg - 90) * Math.PI) / 180) * rimR}
            />
          ))}
        </g>
      )}

      {wheelStyle === 'turbine' && (
        <g stroke={rimColor} strokeWidth="2.2" fill="none" strokeLinecap="round">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const ex = cx + Math.cos(rad) * rimR;
            const ey = cy + Math.sin(rad) * rimR;
            const mx = cx + Math.cos(rad + 0.36) * (rimR * 0.55);
            const my = cy + Math.sin(rad + 0.36) * (rimR * 0.55);
            return <path key={deg} d={`M ${cx} ${cy} Q ${mx} ${my} ${ex} ${ey}`} />;
          })}
        </g>
      )}

      {wheelStyle === 'gold-mesh' && (
        <g stroke={rimColor} strokeWidth="1.5" strokeLinecap="round">
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const rad2 = ((deg + 16) * Math.PI) / 180;
            return (
              <g key={deg}>
                <line
                  x1={cx + Math.cos(rad) * (rimR * 0.28)}
                  y1={cy + Math.sin(rad) * (rimR * 0.28)}
                  x2={cx + Math.cos(rad2) * rimR}
                  y2={cy + Math.sin(rad2) * rimR}
                />
                <line
                  x1={cx + Math.cos(rad2) * (rimR * 0.28)}
                  y1={cy + Math.sin(rad2) * (rimR * 0.28)}
                  x2={cx + Math.cos(rad) * rimR}
                  y2={cy + Math.sin(rad) * rimR}
                />
              </g>
            );
          })}
        </g>
      )}

      {wheelStyle === 'carbon-aero' && (
        <g>
          {[0, 72, 144, 216, 288].map((deg) => {
            const rad = ((deg - 90) * Math.PI) / 180;
            const radA = rad - 0.16;
            const radB = rad + 0.16;
            return (
              <path
                key={deg}
                d={`M ${cx} ${cy} L ${cx + Math.cos(radA) * rimR} ${cy + Math.sin(radA) * rimR} L ${cx + Math.cos(radB) * rimR} ${cy + Math.sin(radB) * rimR} Z`}
                fill={rimColor}
                opacity="0.92"
              />
            );
          })}
          <circle cx={cx} cy={cy} r={rimR * 0.45} fill="#18181B" stroke={rimColor} strokeWidth="1.5" />
        </g>
      )}

      {/* Center hub cap */}
      <circle cx={cx} cy={cy} r={rimR * 0.2} fill={rimColor} />
      <circle cx={cx} cy={cy} r={rimR * 0.09} fill="#18181B" />
    </g>
  );
};

interface SilhouetteSpec {
  wheelFrontX: number;
  wheelRearX: number;
  wheelY: number;
  wheelR: number;
  bodyPath: string;
  windowPath: string;
  doorLinePath: string;
  trunkX: number;
  trunkY: number;
  mirrorX: number;
  mirrorY: number;
  exhaustX: number;
  exhaustY: number;
  headlightPath: string;
  taillightPath: string;
  sideIntakePath?: string;
}

function getSilhouette(style: CarBodyStyle, modelSlug: string): SilhouetteSpec {
  if (style === 'supercar') {
    // Lamborghini Huracán aggressive sharp wedge
    return {
      wheelFrontX: 280,
      wheelRearX: 98,
      wheelY: 132,
      wheelR: 27,
      bodyPath:
        'M 34 128 L 40 96 L 68 88 L 122 62 L 210 62 L 266 88 L 328 100 Q 344 106 346 122 L 340 132 L 308 132 A 30 30 0 0 0 252 132 L 126 132 A 30 30 0 0 0 70 132 L 38 132 Z',
      windowPath: 'M 122 86 L 146 67 L 208 67 L 252 86 Z',
      doorLinePath: 'M 162 88 L 160 126 M 248 88 L 244 124',
      trunkX: 48,
      trunkY: 92,
      mirrorX: 235,
      mirrorY: 84,
      exhaustX: 34,
      exhaustY: 121,
      headlightPath: 'M 314 101 L 339 107 L 334 114 L 310 107 Z',
      taillightPath: 'M 39 98 L 56 97 L 54 104 L 38 105 Z',
      sideIntakePath: 'M 120 92 L 154 92 L 144 122 L 116 122 Z',
    };
  }

  if (style === 'coupe' && modelSlug === 'porsche-911') {
    // Porsche 911 unmistakable fastback slope & round front nose
    return {
      wheelFrontX: 276,
      wheelRearX: 100,
      wheelY: 131,
      wheelR: 27,
      bodyPath:
        'M 38 128 L 40 98 Q 50 86 78 82 Q 130 56 196 58 Q 238 62 268 88 Q 318 92 340 108 Q 346 120 340 130 L 304 130 A 30 30 0 0 0 248 130 L 128 130 A 30 30 0 0 0 72 130 L 42 130 Z',
      windowPath: 'M 110 84 Q 146 63 196 64 Q 226 67 248 86 Z',
      doorLinePath: 'M 164 86 L 164 125 M 244 88 L 240 124',
      trunkX: 52,
      trunkY: 88,
      mirrorX: 229,
      mirrorY: 83,
      exhaustX: 38,
      exhaustY: 123,
      headlightPath: 'M 314 97 Q 332 98 336 108 Q 320 110 310 104 Z',
      taillightPath: 'M 40 99 L 62 97 L 60 104 L 40 105 Z',
    };
  }

  if (style === 'coupe') {
    // Golf GTI sporty 3-door hot hatch/coupe
    return {
      wheelFrontX: 274,
      wheelRearX: 98,
      wheelY: 131,
      wheelR: 26,
      bodyPath:
        'M 48 128 L 50 82 L 72 56 L 198 54 L 254 84 L 324 94 Q 338 98 339 116 L 336 129 L 302 129 A 29 29 0 0 0 246 129 L 126 129 A 29 29 0 0 0 70 129 L 50 129 Z',
      windowPath: 'M 78 82 L 90 61 L 194 60 L 240 84 Z',
      doorLinePath: 'M 152 60 L 152 124 M 238 85 L 236 123',
      trunkX: 60,
      trunkY: 64,
      mirrorX: 224,
      mirrorY: 82,
      exhaustX: 46,
      exhaustY: 123,
      headlightPath: 'M 314 96 L 336 100 L 334 109 L 310 105 Z',
      taillightPath: 'M 50 86 L 68 85 L 68 95 L 50 96 Z',
    };
  }

  if (style === 'sedan') {
    // BMW M3 muscular sport sedan
    return {
      wheelFrontX: 280,
      wheelRearX: 96,
      wheelY: 131,
      wheelR: 26.5,
      bodyPath:
        'M 36 128 L 40 90 L 66 85 L 106 55 L 204 55 L 256 85 L 332 94 Q 344 98 344 118 L 340 129 L 308 129 A 29 29 0 0 0 252 129 L 124 129 A 29 29 0 0 0 68 129 L 40 129 Z',
      windowPath: 'M 94 84 L 116 61 L 201 61 L 244 85 Z',
      doorLinePath: 'M 164 61 L 164 124 M 242 86 L 240 124',
      trunkX: 48,
      trunkY: 87,
      mirrorX: 226,
      mirrorY: 82,
      exhaustX: 36,
      exhaustY: 122,
      headlightPath: 'M 320 96 L 342 99 L 340 108 L 316 105 Z',
      taillightPath: 'M 40 91 L 64 90 L 62 99 L 40 100 Z',
    };
  }

  if (style === 'compact') {
    // Citroën Saxo nimble compact
    return {
      wheelFrontX: 264,
      wheelRearX: 102,
      wheelY: 132,
      wheelR: 24,
      bodyPath:
        'M 64 128 L 66 84 L 84 56 L 194 56 L 242 86 L 304 94 Q 318 98 318 118 L 315 129 L 290 129 A 27 27 0 0 0 238 129 L 128 129 A 27 27 0 0 0 76 129 L 66 129 Z',
      windowPath: 'M 88 83 L 98 62 L 190 62 L 230 85 Z',
      doorLinePath: 'M 150 62 L 150 124 M 228 86 L 226 124',
      trunkX: 74,
      trunkY: 66,
      mirrorX: 214,
      mirrorY: 82,
      exhaustX: 62,
      exhaustY: 124,
      headlightPath: 'M 294 96 L 315 99 L 314 109 L 292 106 Z',
      taillightPath: 'M 66 88 L 82 87 L 82 98 L 66 99 Z',
    };
  }

  // 'hatch' (Renault Clio / Seat León FR)
  return {
    wheelFrontX: 272,
    wheelRearX: 98,
    wheelY: 131,
    wheelR: 25.5,
    bodyPath:
      'M 48 128 L 54 84 L 82 56 L 200 55 L 252 84 L 320 93 Q 334 97 334 117 L 330 129 L 300 129 A 28 28 0 0 0 244 129 L 126 129 A 28 28 0 0 0 70 129 L 52 129 Z',
    windowPath: 'M 84 82 L 96 62 L 195 61 L 240 84 Z',
    doorLinePath: 'M 155 61 L 155 124 M 238 85 L 236 123',
    trunkX: 64,
    trunkY: 68,
    mirrorX: 222,
    mirrorY: 81,
    exhaustX: 48,
    exhaustY: 123,
    headlightPath: 'M 308 95 L 331 99 L 329 109 L 305 104 Z',
    taillightPath: 'M 54 86 L 74 84 L 72 94 L 53 96 Z',
  };
}

export const CarIllustration: React.FC<CarIllustrationProps> = ({
  modelSlug,
  paintColor,
  wheelStyle = 'steel',
  rimColor = '#D6D3D1',
  spoilerLevel = 0,
  neonColor = null,
  tintLevel = 0,
  suspensionLevel = 1,
  exhaustLevel = 1,
  className = '',
  showFloorShadow = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const model = CAR_MODELS_BY_SLUG.get(modelSlug);
  const style: CarBodyStyle = model?.style ?? 'hatch';
  const spec = getSilhouette(style, modelSlug);

  // Suspension drop translates the upper body downward slightly relative to wheels
  const bodyDrop = suspensionLevel >= 3 ? 6 : suspensionLevel === 2 ? 3 : 0;
  const glassFill =
    tintLevel >= 2 ? '#09090B' : tintLevel === 1 ? '#1F2937' : '#93C5FD';
  const glassOpacity = tintLevel >= 2 ? 0.96 : tintLevel === 1 ? 0.88 : 0.72;
  const mirrorColor =
    tintLevel >= 2 ? '#09090B' : tintLevel === 1 ? '#27272A' : paintColor;

  return (
    <svg
      viewBox="0 0 380 178"
      className={className}
      role="img"
      aria-label={model?.name ?? 'Coche personalizado'}
    >
      <defs>
        <linearGradient id={`body-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={paintColor} stopOpacity="1" />
          <stop offset="55%" stopColor={paintColor} stopOpacity="0.96" />
          <stop offset="100%" stopColor="#09090B" stopOpacity="0.45" />
        </linearGradient>
        <linearGradient id={`glass-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity={tintLevel >= 2 ? 0.16 : 0.45} />
          <stop offset="45%" stopColor={glassFill} stopOpacity={glassOpacity} />
          <stop offset="100%" stopColor="#09090B" stopOpacity="0.9" />
        </linearGradient>
        {neonColor && (
          <radialGradient id={`neon-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={neonColor} stopOpacity="0.72" />
            <stop offset="65%" stopColor={neonColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor={neonColor} stopOpacity="0" />
          </radialGradient>
        )}
      </defs>

      {/* Floor shadow & Neon underglow */}
      {showFloorShadow && (
        <ellipse cx="190" cy="158" rx="154" ry="12" fill="rgba(0,0,0,0.45)" />
      )}
      {neonColor && (
        <g>
          <ellipse cx="190" cy="156" rx="145" ry="16" fill={`url(#neon-${uid})`} />
          <line
            x1="120"
            y1={134 + bodyDrop}
            x2="255"
            y2={134 + bodyDrop}
            stroke={neonColor}
            strokeWidth="3.5"
            strokeLinecap="round"
            opacity="0.95"
          />
        </g>
      )}

      {/* Body + Spoiler + Windows + Exhaust group (affected by suspension drop) */}
      <g transform={`translate(0 ${bodyDrop})`}>
        {/* Exhaust pipes */}
        <g>
          <rect
            x={spec.exhaustX - (exhaustLevel >= 3 ? 8 : 5)}
            y={spec.exhaustY}
            width={exhaustLevel >= 3 ? 11 : 8}
            height={exhaustLevel >= 2 ? 6.5 : 5}
            rx="2"
            fill={exhaustLevel >= 3 ? '#F59E0B' : exhaustLevel === 2 ? '#E4E4E7' : '#71717A'}
            stroke="#18181B"
            strokeWidth="1"
          />
          {exhaustLevel >= 2 && (
            <rect
              x={spec.exhaustX - (exhaustLevel >= 3 ? 7 : 4)}
              y={spec.exhaustY - 5}
              width={8}
              height={4.5}
              rx="1.5"
              fill={exhaustLevel >= 3 ? '#38BDF8' : '#D4D4D8'}
              stroke="#18181B"
              strokeWidth="0.9"
            />
          )}
        </g>

        {/* Rear Spoiler Tiers */}
        {spoilerLevel === 1 && (
          <path
            d={`M ${spec.trunkX + 10} ${spec.trunkY} L ${spec.trunkX - 10} ${spec.trunkY - 6} L ${spec.trunkX - 6} ${spec.trunkY + 1} Z`}
            fill="#18181B"
          />
        )}
        {spoilerLevel === 2 && (
          <g>
            <line
              x1={spec.trunkX + 4}
              y1={spec.trunkY}
              x2={spec.trunkX - 4}
              y2={spec.trunkY - 14}
              stroke="#18181B"
              strokeWidth="3.5"
            />
            <path
              d={`M ${spec.trunkX - 18} ${spec.trunkY - 18} L ${spec.trunkX + 10} ${spec.trunkY - 13} L ${spec.trunkX + 8} ${spec.trunkY - 10} L ${spec.trunkX - 18} ${spec.trunkY - 14} Z`}
              fill={paintColor}
              stroke="#18181B"
              strokeWidth="1.2"
            />
          </g>
        )}
        {spoilerLevel >= 3 && (
          <g>
            <line
              x1={spec.trunkX + 4}
              y1={spec.trunkY}
              x2={spec.trunkX - 8}
              y2={spec.trunkY - 22}
              stroke="#18181B"
              strokeWidth="4"
            />
            <path
              d={`M ${spec.trunkX - 24} ${spec.trunkY - 26} L ${spec.trunkX + 12} ${spec.trunkY - 19} L ${spec.trunkX + 10} ${spec.trunkY - 15} L ${spec.trunkX - 24} ${spec.trunkY - 21} Z`}
              fill="#18181B"
              stroke="#52525B"
              strokeWidth="1.2"
            />
            {/* GT Endplate */}
            <path
              d={`M ${spec.trunkX - 24} ${spec.trunkY - 29} L ${spec.trunkX - 12} ${spec.trunkY - 27} L ${spec.trunkX - 13} ${spec.trunkY - 16} L ${spec.trunkX - 25} ${spec.trunkY - 19} Z`}
              fill="#27272A"
              stroke="#F59E0B"
              strokeWidth="1"
            />
          </g>
        )}

        {/* Base paint silhouette */}
        <path d={spec.bodyPath} fill={paintColor} stroke="#18181B" strokeWidth="1.8" />
        {/* Metallic subtle lower shading overlay */}
        <path d={spec.bodyPath} fill={`url(#body-${uid})`} opacity="0.35" />

        {/* Glossy upper beltline highlight */}
        <path
          d="M 80 91 Q 185 88 296 95"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          opacity="0.35"
          strokeLinecap="round"
        />

        {/* Windows */}
        <path
          d={spec.windowPath}
          fill={`url(#glass-${uid})`}
          stroke="#18181B"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        {/* B-pillar */}
        <path
          d={spec.doorLinePath}
          fill="none"
          stroke="#18181B"
          strokeWidth="1.6"
          opacity="0.72"
        />

        {/* Door handle */}
        <rect
          x={spec.mirrorX - 58}
          y={spec.mirrorY + 12}
          width="11"
          height="3.2"
          rx="1.5"
          fill="#18181B"
          opacity="0.65"
        />

        {/* Supercar side intake */}
        {spec.sideIntakePath && (
          <path
            d={spec.sideIntakePath}
            fill="#18181B"
            stroke="#3F3F46"
            strokeWidth="1.2"
          />
        )}

        {/* Side Mirror (reacts to tintLevel for "espejos tintados") */}
        <g>
          <path
            d={`M ${spec.mirrorX} ${spec.mirrorY + 5} L ${spec.mirrorX - 5} ${spec.mirrorY} L ${spec.mirrorX + 7} ${spec.mirrorY - 2} Q ${spec.mirrorX + 10} ${spec.mirrorY + 3} ${spec.mirrorX + 5} ${spec.mirrorY + 6} Z`}
            fill={mirrorColor}
            stroke="#18181B"
            strokeWidth="1.4"
          />
          {tintLevel >= 1 && (
            <line
              x1={spec.mirrorX - 2}
              y1={spec.mirrorY}
              x2={spec.mirrorX + 6}
              y2={spec.mirrorY + 2}
              stroke="#FFFFFF"
              strokeWidth="1"
              opacity={tintLevel >= 2 ? 0.55 : 0.3}
            />
          )}
        </g>

        {/* Headlight & Taillight */}
        <path d={spec.headlightPath} fill="#FEF08A" stroke="#18181B" strokeWidth="1" />
        <path d={spec.taillightPath} fill="#EF4444" stroke="#18181B" strokeWidth="1" />
      </g>

      {/* Wheel Arches shadow rim */}
      <circle cx={spec.wheelRearX} cy={spec.wheelY} r={spec.wheelR + 4} fill="#09090B" />
      <circle cx={spec.wheelFrontX} cy={spec.wheelY} r={spec.wheelR + 4} fill="#09090B" />

      {/* Rear & Front Wheels */}
      <WheelAssembly
        cx={spec.wheelRearX}
        cy={spec.wheelY}
        r={spec.wheelR}
        wheelStyle={wheelStyle}
        rimColor={rimColor}
      />
      <WheelAssembly
        cx={spec.wheelFrontX}
        cy={spec.wheelY}
        r={spec.wheelR}
        wheelStyle={wheelStyle}
        rimColor={rimColor}
      />
    </svg>
  );
};
