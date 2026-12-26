import React, { useRef, useState } from 'react';

interface Props {
  onMove: (dx: number, dy: number) => void;
}

const BASE_SIZE = 92;
const KNOB_SIZE = 38;
const MAX_RADIUS = 34;
const DEADZONE = 4;

/**
 * Dynamic floating virtual joystick designed for all screen sizes & safe areas.
 * - Rests subtly semi-transparent in the bottom-left safe area.
 * - Touching anywhere inside the generous invisible capture zone re-centers the
 *   joystick right where the thumb lands (classic floating thumbstick behavior).
 * - Clamps the visual ring inside the zone bounds so it never clips off-screen.
 */
export const VirtualJoystick: React.FC<Props> = ({ onMove }) => {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const anchorRef = useRef<{ x: number; y: number } | null>(null);

  const [active, setActive] = useState(false);
  const [center, setCenter] = useState<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const computeLocalPoint = (clientX: number, clientY: number) => {
    const rect = zoneRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
      w: rect.width,
      h: rect.height,
    };
  };

  const handleStart = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore secondary mouse buttons
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const local = computeLocalPoint(e.clientX, e.clientY);
    if (!local) return;

    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;

    // Exact touch coordinate becomes the new dynamic center (like modern mobile games)
    anchorRef.current = { x: e.clientX, y: e.clientY };

    // Clamp only the drawn ring so it never gets cut off by screen edges
    const pad = BASE_SIZE / 2 + 4;
    const clampedX = Math.max(pad, Math.min(local.w - pad, local.x));
    const clampedY = Math.max(pad, Math.min(local.h - pad, local.y));

    setActive(true);
    setCenter({ x: clampedX, y: clampedY });
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId || !anchorRef.current) return;
    e.stopPropagation();

    const dx = e.clientX - anchorRef.current.x;
    const dy = e.clientY - anchorRef.current.y;
    const dist = Math.hypot(dx, dy);

    if (dist < DEADZONE) {
      setKnob({ x: 0, y: 0 });
      onMove(0, 0);
      return;
    }

    const clamped = Math.min(MAX_RADIUS, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;

    setKnob({ x: kx, y: ky });
    onMove(kx / MAX_RADIUS, ky / MAX_RADIUS);
  };

  const reset = () => {
    pointerIdRef.current = null;
    anchorRef.current = null;
    setActive(false);
    setCenter(null);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div
      ref={zoneRef}
      onPointerDown={handleStart}
      onPointerMove={handleMove}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        reset();
      }}
      onPointerCancel={reset}
      onLostPointerCapture={() => {
        if (pointerIdRef.current !== null) reset();
      }}
      className="relative w-[154px] h-[154px] sm:w-[184px] sm:h-[184px] touch-none select-none overflow-visible"
      aria-label="Joystick de movimiento"
    >
      {/* Visual joystick ring: subtle & semi-transparent when idle, re-centered where you press */}
      <div
        className={`pointer-events-none absolute flex items-center justify-center rounded-full border transition-opacity duration-150 ${
          active
            ? 'bg-[#1D1815]/32 border-white/60 opacity-85 shadow-lg'
            : 'bg-[#1D1815]/14 border-white/30 opacity-45 left-4 bottom-4'
        }`}
        style={
          active && center
            ? {
                width: `${BASE_SIZE}px`,
                height: `${BASE_SIZE}px`,
                left: `${center.x - BASE_SIZE / 2}px`,
                top: `${center.y - BASE_SIZE / 2}px`,
              }
            : {
                width: `${BASE_SIZE}px`,
                height: `${BASE_SIZE}px`,
              }
        }
      >
        <div
          className={`rounded-full border ${
            active ? 'border-white/25' : 'border-white/15'
          }`}
          style={{ width: `${BASE_SIZE * 0.64}px`, height: `${BASE_SIZE * 0.64}px` }}
        />
        <div
          className={`absolute rounded-full border ${
            active
              ? 'bg-white/85 border-[#C2522C]/90 shadow-md'
              : 'bg-white/45 border-white/35'
          }`}
          style={{
            width: `${KNOB_SIZE}px`,
            height: `${KNOB_SIZE}px`,
            transform: `translate(${knob.x}px, ${knob.y}px)`,
          }}
        />
      </div>
    </div>
  );
};
