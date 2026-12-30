import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import type { ClanInfo, PlayerProfile } from '../shared/types.ts';

interface Props {
  profile: PlayerProfile;
  clans: ClanInfo[];
  onSave: (payload: {
    nickname: string;
    username: string;
    shirtColor: string;
    hatStyle: 'ninguno' | 'gorra' | 'sombrero';
    clanId: number | null;
    onboardingDone: boolean;
  }) => Promise<void>;
}

const SHIRTS = ['#C2522C', '#3F5A36', '#1E4E79', '#B88414', '#9B1C1C', '#6B46C1'];

export const OnboardingModal: React.FC<Props> = ({ profile, clans, onSave }) => {
  const [nickname, setNickname] = useState(profile.nickname || 'Vecino');
  const [shirtColor, setShirtColor] = useState(profile.shirtColor || '#C2522C');
  const [hatStyle, setHatStyle] = useState<'ninguno' | 'gorra' | 'sombrero'>('ninguno');
  const [clanId, setClanId] = useState<number | null>(profile.clanId ?? null);
  const [saving, setSaving] = useState(false);

  const lockedClan = profile.clanId !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await onSave({
      nickname: nickname.trim() || 'Vecino',
      username: nickname.trim() || 'Vecino',
      shirtColor,
      hatStyle,
      clanId: lockedClan ? profile.clanId : clanId,
      onboardingDone: true,
    });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg rounded-3xl bg-white border border-[#E7E0D3] p-6 sm:p-7 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto"
      >
        <div>
          <h2 className="font-display text-2xl font-bold text-[#241E1A]">
            Crea tu personaje en Alcalá
          </h2>
          <p className="text-sm text-[#5C4F42] mt-1">
            Empiezas con <strong>1.000 GazulCoins</strong> ficticios. Elige apodo, estética y si quieres unirte ya a un clan.
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#5C4F42]">Tu nombre o apodo</span>
          <input
            required
            minLength={2}
            maxLength={22}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            className="w-full rounded-xl border border-[#DDD5C7] px-4 py-2.5 text-sm font-medium"
            placeholder="Ej. Curro el de la Plaza"
          />
        </label>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-[#5C4F42] block">Color de camiseta</span>
          <div className="flex items-center gap-2.5">
            {SHIRTS.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setShirtColor(color)}
                className={`w-9 h-9 rounded-full border-2 transition ${
                  shirtColor === color ? 'border-[#241E1A] scale-110' : 'border-white shadow-xs'
                }`}
                style={{ backgroundColor: color }}
                aria-label={`Color ${color}`}
              />
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-[#5C4F42] block">Complemento inicial</span>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'ninguno', label: 'Sin gorra' },
              { id: 'gorra', label: 'Gorra' },
              { id: 'sombrero', label: 'Sombrero' },
            ].map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setHatStyle(h.id as typeof hatStyle)}
                className={`py-2.5 rounded-xl text-xs font-semibold border transition ${
                  hatStyle === h.id
                    ? 'bg-[#241E1A] text-white border-[#241E1A]'
                    : 'bg-[#F7F3EB] text-[#241E1A] border-[#E7E0D3]'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-semibold text-[#5C4F42] block">
            Clan (opcional · decisión definitiva)
          </span>
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
            <Lock className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
            <span>
              <strong>Permanencia definitiva:</strong> una vez entres en un clan no podrás salir ni cambiar nunca más, y solo cobrarás las inversiones hechas desde tu entrada.
            </span>
          </div>

          {!lockedClan && (
            <button
              type="button"
              onClick={() => setClanId(null)}
              className={`w-full text-left rounded-xl px-3.5 py-2.5 border text-xs font-semibold transition ${
                clanId === null
                  ? 'border-[#241E1A] bg-[#F7F3EB] text-[#241E1A]'
                  : 'border-[#E7E0D3] bg-white text-[#5C4F42] hover:bg-[#FAF7F2]'
              }`}
            >
              Elegir más tarde (empezar sin clan)
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
            {clans.map((c) => {
              const disabled = lockedClan && profile.clanId !== c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setClanId(c.id)}
                  className={`text-left rounded-xl p-3 border transition disabled:opacity-40 ${
                    clanId === c.id
                      ? 'border-[#241E1A] bg-[#F7F3EB]'
                      : 'border-[#E7E0D3] bg-white hover:bg-[#FAF7F2]'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: c.color }}
                    />
                    <span className="text-xs font-bold text-[#241E1A]">{c.name}</span>
                  </div>
                  <div className="text-[11px] text-[#6B5B45] mt-1 line-clamp-1">{c.specialty}</div>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 rounded-xl bg-[#C2522C] text-white text-sm font-bold hover:bg-[#A64220] transition min-h-[48px]"
        >
          {saving ? 'Entrando en el pueblo…' : 'Entrar en Alcalá'}
        </button>
      </form>
    </div>
  );
};
