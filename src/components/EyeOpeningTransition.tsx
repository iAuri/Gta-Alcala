import React, { useEffect, useState } from 'react';

interface EyeOpeningTransitionProps {
  onComplete: () => void;
}

export const EyeOpeningTransition: React.FC<EyeOpeningTransitionProps> = ({ onComplete }) => {
  const [phase, setPhase] = useState<'closed' | 'opening' | 'done'>('closed');

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      setPhase('opening');
    }, 600);

    const t2 = window.setTimeout(() => {
      setPhase('done');
      onComplete();
    }, 4500);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onComplete]);

  if (phase === 'done') return null;

  const isOpen = phase === 'opening';

  return (
    <div className="fixed inset-0 z-[999] pointer-events-none flex items-center justify-center overflow-hidden bg-transparent select-none">
      {/* Top eyelid */}
      <div
        className={`absolute top-0 left-0 right-0 h-1/2 bg-black transition-transform duration-[3200ms] cubic-bezier(0.22, 1, 0.36, 1) ${
          isOpen ? '-translate-y-full' : 'translate-y-0'
        }`}
        style={{
          borderBottom: isOpen ? 'none' : '4px solid #18181B',
          boxShadow: isOpen ? 'none' : '0 25px 50px -12px rgba(0, 0, 0, 0.9)',
        }}
      >
        <div className="absolute bottom-0 left-0 right-0 h-8 bg-gradient-to-t from-black to-transparent opacity-80" />
      </div>

      {/* Bottom eyelid */}
      <div
        className={`absolute bottom-0 left-0 right-0 h-1/2 bg-black transition-transform duration-[3200ms] cubic-bezier(0.22, 1, 0.36, 1) ${
          isOpen ? 'translate-y-full' : 'translate-y-0'
        }`}
        style={{
          borderTop: isOpen ? 'none' : '4px solid #18181B',
          boxShadow: isOpen ? 'none' : '0 -25px 50px -12px rgba(0, 0, 0, 0.9)',
        }}
      >
        <div className="absolute top-0 left-0 right-0 h-8 bg-gradient-to-b from-black to-transparent opacity-80" />
      </div>

      {/* Center glowing awakening flash */}
      <div
        className={`absolute w-96 h-96 rounded-full bg-amber-500/20 blur-3xl transition-opacity duration-2000 ${
          isOpen ? 'opacity-0 scale-150' : 'opacity-100 scale-75'
        }`}
      />
    </div>
  );
};
