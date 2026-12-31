/**
 * Thin React HUD wrapper around the multi-room PBR 3D Safehouse engine.
 * Keeps the WebGL canvas mount completely isolated and overlays only
 * crisp, solid-translucent controls (zero backdrop-blur over WebGL).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Grid,
  Home,
  Lock,
  Moon,
  Move,
  Paintbrush,
  Pencil,
  Plus,
  RotateCw,
  ShieldCheck,
  Sofa,
  Sun,
  Sunrise,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  DECOR_CATALOG,
  DECOR_CATALOG_BY_ID,
  EXPANSION_WINGS,
  FLOOR_FINISHES,
  ROOM_DEFS,
  ROOM_ORDER,
  WALL_FINISHES,
  isRoomUnlocked,
  validateDecorPlacement,
  type DecorCategory,
  type PlacedDecorItem,
  type SafehouseExpansionId,
  type SafehouseLayoutState,
  type SafehouseLightingMood,
  type SafehouseRoomId,
} from '../shared/safehouseLayout.ts';
import type { GrowPotInfo, PlayerCarInfo, PropertyInfo, WalletInfo } from '../shared/types.ts';
import {
  SafehouseInteriorEngine,
  type InteractHint,
  type SafehouseInteractId,
} from '../game/safehouseInteriorEngine.ts';
import { sfx } from '../lib/audio.ts';

type DockTab = 'explore' | 'furniture' | 'paint' | 'expand';

const CATEGORY_LABELS: Array<{ id: DecorCategory | 'all'; label: string }> = [
  { id: 'all', label: 'Todo' },
  { id: 'ocio', label: 'Ocio / TV' },
  { id: 'asientos', label: 'Asientos' },
  { id: 'mesas', label: 'Mesas' },
  { id: 'iluminacion', label: 'Luz' },
  { id: 'almacenaje', label: 'Muebles' },
  { id: 'decoracion', label: 'Deco' },
  { id: 'taller', label: 'Taller' },
];

export interface SafehouseInterior3DProps {
  property: PropertyInfo;
  wallet: WalletInfo;
  pollenGrams: number;
  pots: GrowPotInfo[];
  activeCar: PlayerCarInfo | null;
  layout: SafehouseLayoutState;
  paused: boolean;
  onLayoutChange: (next: SafehouseLayoutState) => void;
  onPurchaseDecor?: (
    kind: 'item' | 'wall' | 'floor' | 'expansion',
    id: string,
  ) => Promise<{ ok: boolean; error?: string; spent?: number }>;
  onOpenStation: (station: 'grow' | 'vault' | 'garage') => void;
  onExitHouse: () => void;
  onOpenRename: () => void;
}

export const SafehouseInterior3D: React.FC<SafehouseInterior3DProps> = ({
  property,
  wallet,
  pollenGrams,
  pots,
  activeCar,
  layout,
  paused,
  onLayoutChange,
  onPurchaseDecor,
  onOpenStation,
  onExitHouse,
  onOpenRename,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SafehouseInteriorEngine | null>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const purchasingRef = useRef(false);

  const [currentRoom, setCurrentRoom] = useState<SafehouseRoomId>('living');
  const [interactHint, setInteractHint] = useState<InteractHint | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>('explore');
  const [dockOpen, setDockOpen] = useState(false);
  const [furnitureCat, setFurnitureCat] = useState<DecorCategory | 'all'>('all');
  const [placingCatalogId, setPlacingCatalogId] = useState<string | null>(null);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [rotSteps, setRotSteps] = useState<0 | 1 | 2 | 3>(0);
  const [gridSnap, setGridSnap] = useState(true);
  const [paintRoom, setPaintRoom] = useState<SafehouseRoomId>('living');
  const [toast, setToast] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<SafehouseLayoutState[]>([]);
  const [purchasing, setPurchasing] = useState(false);

  // Touch joystick state
  const joyBaseRef = useRef<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const editMode = dockTab === 'furniture' || dockTab === 'paint' || dockTab === 'expand';
  const totalWealth = Math.max(0, Number(wallet.balance ?? 0)) + Math.max(0, Number(wallet.vaultBalance ?? 0));

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const commitLayout = (next: SafehouseLayoutState, recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-14), layoutRef.current]);
    }
    onLayoutChange(next);
  };

  const handleInteractRef = useRef<(id: SafehouseInteractId) => void>(() => {});
  handleInteractRef.current = (id) => {
    sfx.tap();
    if (id === 'grow_bay') {
      onOpenStation('grow');
    } else if (id === 'vault_bay') {
      onOpenStation('vault');
    } else if (id === 'garage_bay') {
      onOpenStation('garage');
    } else if (id === 'door_exit') {
      onExitHouse();
    } else if (id === 'expansion_lounge' || id === 'expansion_studio') {
      setDockTab('expand');
      setDockOpen(true);
    }
  };

  const handlePlacementClickRef = useRef<(x: number, z: number, valid: boolean, reason?: string) => void>(() => {});
  handlePlacementClickRef.current = (x, z, valid, reason) => {
    if (purchasingRef.current) return;
    const activeCatId = placingCatalogId;
    if (!activeCatId) return;
    if (!valid) {
      sfx.lose();
      showToast(reason || 'No se puede colocar aquí');
      return;
    }

    const cur = layoutRef.current;
    const def = DECOR_CATALOG_BY_ID.get(activeCatId);
    if (!def) return;

    const movingExisting = selectedInstanceId
      ? cur.placedItems.find((i) => i.instanceId === selectedInstanceId)
      : null;

    const check = validateDecorPlacement(
      { catalogId: activeCatId, x, z, rotSteps },
      cur.placedItems,
      cur.unlockedExpansions,
      movingExisting?.instanceId,
    );
    if (!check.valid || !check.roomId) {
      sfx.lose();
      showToast(check.reason || 'Posición inválida');
      return;
    }

    if (movingExisting) {
      const nextItems = cur.placedItems.map((it) =>
        it.instanceId === movingExisting.instanceId
          ? { ...it, x, z, rotSteps, roomId: check.roomId! }
          : it,
      );
      setSelectedInstanceId(null);
      setPlacingCatalogId(null);
      sfx.win();
      showToast(`${def.name} recolocado`);
      commitLayout({ ...cur, placedItems: nextItems });
      return;
    }

    // Placing any new item charges real GZC on the server!
    if (totalWealth < def.price) {
      sfx.lose();
      showToast(`Necesitas ${def.price.toLocaleString('es-ES')} GZC`);
      return;
    }

    const roomId = check.roomId;
    purchasingRef.current = true;
    setPurchasing(true);
    void (async () => {
      try {
        if (onPurchaseDecor) {
          const res = await onPurchaseDecor('item', activeCatId);
          if (!res.ok) {
            sfx.lose();
            showToast(res.error || 'Fondos insuficientes');
            return;
          }
        }
        const latest = layoutRef.current;
        const id = `item_${Date.now()}_${Math.floor(Math.random() * 999)}`;
        const nextItems: PlacedDecorItem[] = [
          ...latest.placedItems,
          { instanceId: id, catalogId: activeCatId, x, z, rotSteps, roomId },
        ];
        const nextOwned = latest.ownedCatalogIds.includes(activeCatId)
          ? latest.ownedCatalogIds
          : [...latest.ownedCatalogIds, activeCatId];
        sfx.win();
        showToast(`${def.name} comprado (-${def.price.toLocaleString('es-ES')} GZC)`);
        commitLayout({ ...latest, ownedCatalogIds: nextOwned, placedItems: nextItems });
      } finally {
        purchasingRef.current = false;
        setPurchasing(false);
      }
    })();
  };

  // Mount Three.js engine once per property open session
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new SafehouseInteriorEngine(
      el,
      {
        layout: layoutRef.current,
        pots,
        vaultBalance: Number(wallet.vaultBalance ?? 0),
        cashBalance: Number(wallet.balance ?? 0),
        activeCar,
      },
      {
        onRoomChange: (rid) => {
          setCurrentRoom(rid);
          setPaintRoom(rid);
        },
        onInteractHint: (hint) => setInteractHint(hint),
        onInteract: (id) => handleInteractRef.current(id),
        onPlacementClick: (x, z, valid, reason) =>
          handlePlacementClickRef.current(x, z, valid, reason),
        onSelectPlacedItem: (instanceId) => {
          setSelectedInstanceId(instanceId);
          setPlacingCatalogId(null);
        },
      },
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [property.id]);

  // Sync live game state (grow pots, vault balance, cash, car, layout)
  useEffect(() => {
    engineRef.current?.updateState({
      layout,
      pots,
      vaultBalance: Number(wallet.vaultBalance ?? 0),
      cashBalance: Number(wallet.balance ?? 0),
      activeCar,
    });
  }, [layout, pots, wallet.vaultBalance, wallet.balance, activeCar]);

  // Sync edit mode / ghost preview
  useEffect(() => {
    engineRef.current?.setEditState({
      mode: editMode ? 'edit' : 'explore',
      catalogId: editMode ? placingCatalogId : null,
      rotSteps,
      gridSnap,
      selectedInstanceId: editMode ? selectedInstanceId : null,
    });
  }, [editMode, placingCatalogId, rotSteps, gridSnap, selectedInstanceId]);

  // Pause background 3D loop when nested Grow/Vault/Garage overlay is open
  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  // R rotates item during Edit mode; Escape cancels active placement
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (editMode && (e.key === 'r' || e.key === 'R')) {
        setRotSteps((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
      } else if (e.key === 'Escape' && (placingCatalogId || selectedInstanceId)) {
        setPlacingCatalogId(null);
        setSelectedInstanceId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, editMode, placingCatalogId, selectedInstanceId]);

  const filteredCatalog = useMemo(
    () =>
      furnitureCat === 'all'
        ? DECOR_CATALOG
        : DECOR_CATALOG.filter((item) => item.category === furnitureCat),
    [furnitureCat],
  );

  const selectedItem = selectedInstanceId
    ? layout.placedItems.find((i) => i.instanceId === selectedInstanceId) ?? null
    : null;

  const unlockedRooms = ROOM_ORDER.filter((id) => isRoomUnlocked(id, layout.unlockedExpansions));
  const currentRoomDef = ROOM_DEFS[currentRoom];

  const handleSetMood = (mood: SafehouseLightingMood) => {
    sfx.tap();
    commitLayout({ ...layout, lightingMood: mood }, false);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    onLayoutChange(prev);
    showToast('Cambio deshecho');
  };

  const handleDeleteSelected = () => {
    if (!selectedItem) return;
    sfx.tap();
    commitLayout({
      ...layout,
      placedItems: layout.placedItems.filter((i) => i.instanceId !== selectedItem.instanceId),
    });
    setSelectedInstanceId(null);
    showToast('Objeto guardado');
  };

  const handleMoveSelected = () => {
    if (!selectedItem) return;
    setRotSteps(selectedItem.rotSteps);
    setPlacingCatalogId(selectedItem.catalogId);
  };

  const handleRotateSelected = () => {
    if (!selectedItem) return;
    const nextRot = ((selectedItem.rotSteps + 1) % 4) as 0 | 1 | 2 | 3;
    const check = validateDecorPlacement(
      { catalogId: selectedItem.catalogId, x: selectedItem.x, z: selectedItem.z, rotSteps: nextRot },
      layout.placedItems,
      layout.unlockedExpansions,
      selectedItem.instanceId,
    );
    if (!check.valid) {
      showToast(check.reason || 'Sin espacio para girar');
      return;
    }
    commitLayout({
      ...layout,
      placedItems: layout.placedItems.map((it) =>
        it.instanceId === selectedItem.instanceId ? { ...it, rotSteps: nextRot } : it,
      ),
    });
  };

  const handleApplyWallFinish = (finishId: string) => {
    if (purchasingRef.current) return;
    const def = WALL_FINISHES.find((f) => f.id === finishId);
    if (!def) return;
    const owned = layout.ownedWallFinishes.includes(finishId);
    if (owned) {
      sfx.tap();
      commitLayout({
        ...layout,
        roomFinishes: {
          ...layout.roomFinishes,
          [paintRoom]: { ...layout.roomFinishes[paintRoom], wall: finishId },
        },
      });
      showToast(`Pared de ${ROOM_DEFS[paintRoom].shortName}: ${def.name}`);
      return;
    }
    if (totalWealth < def.price) {
      sfx.lose();
      showToast(`Necesitas ${def.price.toLocaleString('es-ES')} GZC`);
      return;
    }
    purchasingRef.current = true;
    setPurchasing(true);
    void (async () => {
      try {
        if (onPurchaseDecor) {
          const res = await onPurchaseDecor('wall', finishId);
          if (!res.ok) {
            sfx.lose();
            showToast(res.error || 'Fondos insuficientes');
            return;
          }
        }
        const latest = layoutRef.current;
        sfx.buy();
        commitLayout({
          ...latest,
          ownedWallFinishes: latest.ownedWallFinishes.includes(finishId)
            ? latest.ownedWallFinishes
            : [...latest.ownedWallFinishes, finishId],
          roomFinishes: {
            ...latest.roomFinishes,
            [paintRoom]: { ...latest.roomFinishes[paintRoom], wall: finishId },
          },
        });
        showToast(`${def.name} comprado (-${def.price.toLocaleString('es-ES')} GZC)`);
      } finally {
        purchasingRef.current = false;
        setPurchasing(false);
      }
    })();
  };

  const handleApplyFloorFinish = (finishId: string) => {
    if (purchasingRef.current) return;
    const def = FLOOR_FINISHES.find((f) => f.id === finishId);
    if (!def) return;
    const owned = layout.ownedFloorFinishes.includes(finishId);
    if (owned) {
      sfx.tap();
      commitLayout({
        ...layout,
        roomFinishes: {
          ...layout.roomFinishes,
          [paintRoom]: { ...layout.roomFinishes[paintRoom], floor: finishId },
        },
      });
      showToast(`Suelo de ${ROOM_DEFS[paintRoom].shortName}: ${def.name}`);
      return;
    }
    if (totalWealth < def.price) {
      sfx.lose();
      showToast(`Necesitas ${def.price.toLocaleString('es-ES')} GZC`);
      return;
    }
    purchasingRef.current = true;
    setPurchasing(true);
    void (async () => {
      try {
        if (onPurchaseDecor) {
          const res = await onPurchaseDecor('floor', finishId);
          if (!res.ok) {
            sfx.lose();
            showToast(res.error || 'Fondos insuficientes');
            return;
          }
        }
        const latest = layoutRef.current;
        sfx.buy();
        commitLayout({
          ...latest,
          ownedFloorFinishes: latest.ownedFloorFinishes.includes(finishId)
            ? latest.ownedFloorFinishes
            : [...latest.ownedFloorFinishes, finishId],
          roomFinishes: {
            ...latest.roomFinishes,
            [paintRoom]: { ...latest.roomFinishes[paintRoom], floor: finishId },
          },
        });
        showToast(`${def.name} comprado (-${def.price.toLocaleString('es-ES')} GZC)`);
      } finally {
        purchasingRef.current = false;
        setPurchasing(false);
      }
    })();
  };

  const handleUnlockExpansion = (expId: SafehouseExpansionId) => {
    if (purchasingRef.current) return;
    const wing = EXPANSION_WINGS.find((w) => w.id === expId);
    if (!wing || layout.unlockedExpansions.includes(expId)) return;
    if (totalWealth < wing.price) {
      sfx.lose();
      showToast(`Necesitas ${wing.price.toLocaleString('es-ES')} GZC`);
      return;
    }
    purchasingRef.current = true;
    setPurchasing(true);
    void (async () => {
      try {
        if (onPurchaseDecor) {
          const res = await onPurchaseDecor('expansion', expId);
          if (!res.ok) {
            sfx.lose();
            showToast(res.error || 'Fondos insuficientes');
            return;
          }
        }
        const latest = layoutRef.current;
        sfx.win();
        commitLayout({
          ...latest,
          unlockedExpansions: latest.unlockedExpansions.includes(expId)
            ? latest.unlockedExpansions
            : [...latest.unlockedExpansions, expId],
        });
        showToast(`${wing.name} desbloqueado (-${wing.price.toLocaleString('es-ES')} GZC)`);
      } finally {
        purchasingRef.current = false;
        setPurchasing(false);
      }
    })();
  };

  // Virtual touch joystick handlers
  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    joyBaseRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };
  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyBaseRef.current) return;
    const maxR = 32;
    const dx = e.clientX - joyBaseRef.current.x;
    const dy = e.clientY - joyBaseRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamp = dist > maxR ? maxR / dist : 1;
    const nx = dx * clamp;
    const ny = dy * clamp;
    setJoyKnob({ x: nx, y: ny });
    engineRef.current?.setTouchMove(nx / maxR, -ny / maxR);
  };
  const handleJoyEnd = () => {
    joyBaseRef.current = null;
    setJoyKnob({ x: 0, y: 0 });
    engineRef.current?.setTouchMove(0, 0);
  };

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden bg-[#121612]">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top HUD bar (minimal, zero backdrop-blur over WebGL) */}
      <div className="pointer-events-none fixed sm:absolute top-0 left-0 right-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4 pt-safe">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-[#151A15]/92 border border-white/12 px-3 py-2 shadow-lg max-w-[68%]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#374D30] text-[#D9F99D]">
            <Home className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-display text-sm sm:text-base font-bold text-white truncate">
                {property.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  onOpenRename();
                }}
                className="p-1 rounded-md text-[#B7C4AF] hover:text-white hover:bg-white/10 transition shrink-0"
                title="Renombrar casa"
                aria-label="Renombrar casa"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="text-[11px] text-[#9FAF98] truncate">
              {editMode ? 'Vista de edición y decoración' : currentRoomDef.name}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-2.5 rounded-xl bg-[#151A15]/92 border border-white/12 px-3 py-2 text-xs font-mono-num text-[#DCE2D7] shadow-lg">
            <span>{wallet.balance.toLocaleString('es-ES')} GZC</span>
            <span className="text-white/25">·</span>
            <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              {Number(wallet.vaultBalance ?? 0).toLocaleString('es-ES')}
            </span>
            <span className="text-white/25">·</span>
            <span className="text-amber-300 font-semibold">{pollenGrams}g</span>
          </div>
          <button
            type="button"
            onClick={() => {
              sfx.tap();
              onExitHouse();
            }}
            className="flex items-center gap-1.5 rounded-xl bg-[#1E231D]/95 hover:bg-[#2A3229] border border-white/15 px-3.5 h-10 text-xs font-bold text-white shadow-lg transition"
          >
            <X className="h-4 w-4" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Transient placement feedback toast */}
      {toast && (
        <div className="pointer-events-none absolute top-18 left-1/2 -translate-x-1/2 z-30 rounded-xl bg-[#141914]/95 border border-emerald-400/50 px-4 py-2 text-xs font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Proximity / anchor interact prompt in Explore mode */}
      {!editMode && interactHint && !paused && (
        <button
          type="button"
          onClick={() => handleInteractRef.current(interactHint.id)}
          className="absolute left-1/2 -translate-x-1/2 bottom-28 sm:bottom-30 z-20 flex items-center gap-3 rounded-2xl bg-[#161E16]/95 hover:bg-[#202B20] border border-emerald-400/60 px-4 py-2.5 text-left shadow-2xl transition max-w-[92vw]"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-xs font-black text-[#0E160E]">
            E
          </span>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white leading-tight">{interactHint.actionLabel}</div>
            <div className="text-[10px] text-[#B8C6B0] truncate">{interactHint.sublabel}</div>
          </div>
        </button>
      )}

      {/* Mobile virtual joystick (only visible on small screens while exploring) */}
      {!editMode && !paused && (
        <div
          onPointerDown={handleJoyStart}
          onPointerMove={handleJoyMove}
          onPointerUp={handleJoyEnd}
          onPointerCancel={handleJoyEnd}
          className="sm:hidden absolute left-4 bottom-24 z-20 flex h-20 w-20 items-center justify-center rounded-full bg-[#151A15]/75 border border-white/20 touch-none"
          aria-label="Moverse por la casa"
        >
          <div
            className="h-8 w-8 rounded-full bg-[#D9F99D]/85 shadow-md"
            style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
          />
        </div>
      )}

      {/* Selected placed furniture quick-bar in Edit mode */}
      {editMode && selectedItem && !placingCatalogId && (
        <div className="absolute top-18 left-3 sm:left-4 z-20 flex items-center gap-1.5 rounded-xl bg-[#151A15]/95 border border-amber-400/55 px-3 py-2 shadow-xl">
          <span className="text-xs font-bold text-amber-300 mr-1">
            {DECOR_CATALOG_BY_ID.get(selectedItem.catalogId)?.name ?? 'Objeto'}
          </span>
          <button
            type="button"
            onClick={handleMoveSelected}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            title="Mover"
          >
            <Move className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleRotateSelected}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            title="Girar 90°"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDeleteSelected}
            className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/40 text-rose-200"
            title="Quitar"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Collapsible Unified Bottom Dock */}
      <div className="absolute bottom-2 left-2 right-2 sm:left-4 sm:right-4 z-20 flex flex-col items-center pointer-events-none pb-safe">
        <div className="pointer-events-auto w-full max-w-4xl rounded-2xl bg-[#141914]/94 border border-white/14 shadow-2xl overflow-hidden">
          {/* Tab header bar */}
          <div className={`flex items-center justify-between gap-2 px-2.5 py-2 ${dockOpen ? 'border-b border-white/10' : ''}`}>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {[
                { id: 'explore' as DockTab, label: 'Explorar', icon: Compass },
                { id: 'furniture' as DockTab, label: 'Muebles', icon: Sofa },
                { id: 'paint' as DockTab, label: 'Pintura', icon: Paintbrush },
                { id: 'expand' as DockTab, label: 'Ampliar', icon: Plus },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = dockTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      setDockTab(tab.id);
                      setDockOpen(true);
                      if (tab.id === 'explore') {
                        setPlacingCatalogId(null);
                        setSelectedInstanceId(null);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                      active
                        ? 'bg-[#3F5A36] text-[#ECFCCB]'
                        : 'text-[#B7C2B0] hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {editMode && undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/8 hover:bg-white/18 text-white"
                  title="Deshacer"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setDockOpen((o) => !o)}
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/8 hover:bg-white/18 text-white"
                aria-label={dockOpen ? 'Minimizar panel' : 'Abrir panel'}
              >
                {dockOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Expandable panel body */}
          {dockOpen && (
            <div className="p-2.5 sm:p-3">
              {dockTab === 'explore' && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {unlockedRooms.map((rid) => (
                      <button
                        key={rid}
                        type="button"
                        onClick={() => {
                          sfx.tap();
                          engineRef.current?.jumpToRoom(rid);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap border transition ${
                          currentRoom === rid
                            ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                            : 'bg-white/5 border-white/10 text-[#C4CEC0] hover:bg-white/12'
                        }`}
                      >
                        {ROOM_DEFS[rid].shortName}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                    <div className="flex items-center gap-1 rounded-xl bg-black/30 p-0.5 border border-white/10">
                      {[
                        { id: 'warm' as SafehouseLightingMood, icon: Sunrise, title: 'Luz cálida' },
                        { id: 'day' as SafehouseLightingMood, icon: Sun, title: 'Día natural' },
                        { id: 'night' as SafehouseLightingMood, icon: Moon, title: 'Noche íntima' },
                      ].map((m) => {
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleSetMood(m.id)}
                            title={m.title}
                            className={`p-1.5 rounded-lg transition ${
                              layout.lightingMood === m.id
                                ? 'bg-amber-500/25 text-amber-200'
                                : 'text-[#9BA696] hover:text-white'
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </button>
                        );
                      })}
                    </div>

                    <div className="hidden lg:block text-[11px] text-[#8E9B88] whitespace-nowrap">
                      WASD mover · Arrastrar mirar · Click en sala
                    </div>
                  </div>
                </div>
              )}

              {dockTab === 'furniture' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {CATEGORY_LABELS.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setFurnitureCat(cat.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
                            furnitureCat === cat.id
                              ? 'bg-white/18 text-white'
                              : 'text-[#9BA696] hover:bg-white/8'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGridSnap((g) => !g)}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                          gridSnap
                            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                            : 'bg-white/5 border-white/10 text-[#9BA696]'
                        }`}
                      >
                        <Grid className="h-3 w-3" />
                        <span>0.5m</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRotSteps((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/8 hover:bg-white/16 text-white"
                      >
                        <RotateCw className="h-3 w-3" />
                        <span>{rotSteps * 90}°</span>
                      </button>
                      {placingCatalogId && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlacingCatalogId(null);
                            setSelectedInstanceId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-rose-500/25 text-rose-100"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                    {filteredCatalog.map((item) => {
                      const active = placingCatalogId === item.id;
                      const affordable = totalWealth >= item.price;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled={purchasing}
                          onClick={() => {
                            sfx.tap();
                            setSelectedInstanceId(null);
                            setPlacingCatalogId(active ? null : item.id);
                          }}
                          className={`shrink-0 w-40 rounded-xl border p-2 text-left transition disabled:opacity-55 ${
                            active
                              ? 'bg-[#263822] border-emerald-400'
                              : 'bg-white/5 border-white/10 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span
                              className="h-3 w-3 rounded-sm border border-white/30"
                              style={{ backgroundColor: item.accentColor }}
                            />
                            <span
                              className={`text-[10px] font-mono-num font-semibold ${
                                affordable ? 'text-amber-300' : 'text-rose-300'
                              }`}
                            >
                              {item.price.toLocaleString('es-ES')} GZC
                            </span>
                          </div>
                          <div className="text-xs font-bold text-white truncate">{item.name}</div>
                          <div className="text-[10px] text-[#96A290] truncate">
                            {item.width}×{item.depth}m
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {dockTab === 'paint' && (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {unlockedRooms.map((rid) => (
                      <button
                        key={rid}
                        type="button"
                        onClick={() => {
                          setPaintRoom(rid);
                          engineRef.current?.jumpToRoom(rid);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap ${
                          paintRoom === rid
                            ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                            : 'bg-white/5 text-[#B4BFA9]'
                        }`}
                      >
                        {ROOM_DEFS[rid].shortName}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#8F9D89] mb-1">Paredes</div>
                      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        {WALL_FINISHES.map((wf) => {
                          const active = layout.roomFinishes[paintRoom].wall === wf.id;
                          const owned = layout.ownedWallFinishes.includes(wf.id);
                          return (
                            <button
                              key={wf.id}
                              type="button"
                              disabled={purchasing}
                              onClick={() => handleApplyWallFinish(wf.id)}
                              className={`shrink-0 flex flex-col items-center gap-1 rounded-xl border p-1.5 w-20 transition disabled:opacity-55 ${
                                active ? 'border-emerald-400 bg-white/10' : 'border-white/10 hover:bg-white/8'
                              }`}
                            >
                              <span
                                className="h-6 w-14 rounded-md border border-white/20"
                                style={{ backgroundColor: wf.baseColor }}
                              />
                              <span className="text-[10px] text-white truncate w-full text-center">
                                {wf.name.split(' ')[0]}
                              </span>
                              <span className={`text-[9px] font-mono-num ${owned ? 'text-emerald-300' : 'text-amber-300'}`}>
                                {owned ? 'Adquirido' : `${wf.price.toLocaleString('es-ES')}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] uppercase tracking-wider text-[#8F9D89] mb-1">Suelos</div>
                      <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                        {FLOOR_FINISHES.map((ff) => {
                          const active = layout.roomFinishes[paintRoom].floor === ff.id;
                          const owned = layout.ownedFloorFinishes.includes(ff.id);
                          return (
                            <button
                              key={ff.id}
                              type="button"
                              disabled={purchasing}
                              onClick={() => handleApplyFloorFinish(ff.id)}
                              className={`shrink-0 flex flex-col items-center gap-1 rounded-xl border p-1.5 w-20 transition disabled:opacity-55 ${
                                active ? 'border-emerald-400 bg-white/10' : 'border-white/10 hover:bg-white/8'
                              }`}
                            >
                              <span
                                className="h-6 w-14 rounded-md border border-white/20"
                                style={{ backgroundColor: ff.baseColor }}
                              />
                              <span className="text-[10px] text-white truncate w-full text-center">
                                {ff.name.split(' ')[0]}
                              </span>
                              <span className={`text-[9px] font-mono-num ${owned ? 'text-emerald-300' : 'text-amber-300'}`}>
                                {owned ? 'Adquirido' : `${ff.price.toLocaleString('es-ES')}`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {dockTab === 'expand' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EXPANSION_WINGS.map((wing) => {
                    const unlocked = layout.unlockedExpansions.includes(wing.id);
                    const canAfford = totalWealth >= wing.price;
                    return (
                      <div
                        key={wing.id}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/5 border border-white/10 p-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            {!unlocked && <Lock className="h-3.5 w-3.5 text-amber-300 shrink-0" />}
                            <span className="truncate">{wing.name}</span>
                          </div>
                          <div className="text-[11px] text-[#9BA896] mt-0.5 truncate">{wing.subtitle}</div>
                        </div>
                        {unlocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDockTab('explore');
                              engineRef.current?.jumpToRoom(wing.roomId);
                            }}
                            className="shrink-0 px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-200 text-xs font-bold"
                          >
                            Entrar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUnlockExpansion(wing.id)}
                            disabled={!canAfford || purchasing}
                            className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#17120A] text-xs font-bold font-mono-num"
                          >
                            {wing.price.toLocaleString('es-ES')} GZC
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
