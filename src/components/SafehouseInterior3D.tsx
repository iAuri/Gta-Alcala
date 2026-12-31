/**
 * Thin React HUD wrapper around the multi-room PBR 3D Safehouse engine.
 * Keeps the WebGL canvas mount completely isolated and overlays only
 * crisp, solid-translucent controls (zero backdrop-blur over WebGL).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Grid,
  Hand,
  Home,
  Lock,
  Move,
  Paintbrush,
  Pencil,
  Plus,
  RotateCw,
  ShieldCheck,
  Sofa,
  Trash2,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { VirtualJoystick } from './VirtualJoystick.tsx';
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
  type SafehouseRoomId,
} from '../shared/safehouseLayout.ts';
import type {
  GrowPotInfo,
  PlayerCarInfo,
  PropertyInfo,
  SafehouseRemotePlayer,
  WalletInfo,
} from '../shared/types.ts';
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
  { id: 'cocina', label: 'Cocina' },
  { id: 'bano', label: 'Baño' },
  { id: 'gym', label: 'Gym' },
  { id: 'cine', label: 'Cine' },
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
  readOnly?: boolean;
  guestOwnerName?: string;
  ownerUserId: number;
  myUid?: string;
  pantsColor?: string;
  onSendWs?: (payload: Record<string, unknown>) => void;
  onSubscribeSafehouse?: (cb: (msg: Record<string, unknown>) => void) => () => void;
  onRemoteLayoutUpdate?: (next: SafehouseLayoutState) => void;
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
  readOnly = false,
  guestOwnerName,
  ownerUserId,
  myUid,
  pantsColor,
  onSendWs,
  onSubscribeSafehouse,
  onRemoteLayoutUpdate,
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
  const onSendWsRef = useRef(onSendWs);
  onSendWsRef.current = onSendWs;
  const onRemoteLayoutRef = useRef(onRemoteLayoutUpdate);
  onRemoteLayoutRef.current = onRemoteLayoutUpdate;

  const [currentRoom, setCurrentRoom] = useState<SafehouseRoomId>('living');
  const [interactHint, setInteractHint] = useState<InteractHint | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>('explore');
  const [dockOpen, setDockOpen] = useState(false);
  const [furnitureCat, setFurnitureCat] = useState<DecorCategory | 'all'>('all');
  const [placingCatalogId, setPlacingCatalogId] = useState<string | null>(null);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);
  const [rotSteps, setRotSteps] = useState<0 | 1 | 2 | 3>(0);
  const [gridSnap, setGridSnap] = useState(true);
  const [editDragMode, setEditDragMode] = useState<'orbit' | 'pan'>('orbit');
  const [paintRoom, setPaintRoom] = useState<SafehouseRoomId>('living');
  const [paintPreview, setPaintPreview] = useState<{
    room: SafehouseRoomId;
    wall?: string;
    floor?: string;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<SafehouseLayoutState[]>([]);
  const [purchasing, setPurchasing] = useState(false);
  const [remotePlayersList, setRemotePlayersList] = useState<SafehouseRemotePlayer[]>([]);
  const [ghostPreview, setGhostPreview] = useState<{
    x: number;
    z: number;
    valid: boolean;
    reason?: string;
  } | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const [dockHeight, setDockHeight] = useState(60);

  const editMode = !readOnly && (dockTab === 'furniture' || dockTab === 'paint' || dockTab === 'expand');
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
    if (id === 'door_exit') {
      onExitHouse();
      return;
    }
    if (readOnly) return;
    if (id === 'grow_bay') {
      onOpenStation('grow');
    } else if (id === 'vault_bay') {
      onOpenStation('vault');
    } else if (id === 'garage_bay') {
      onOpenStation('garage');
    } else if (id.startsWith('expansion_')) {
      setDockTab('expand');
      setDockOpen(true);
    }
  };

  const handlePlacementClickRef = useRef<(x: number, z: number, valid: boolean, reason?: string) => void>(() => {});
  handlePlacementClickRef.current = (x, z, valid, reason) => {
    if (readOnly || purchasingRef.current) return;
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
        readOnly,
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
        onGhostPreviewChange: (preview) => setGhostPreview(preview),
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
  }, [property.id, readOnly]);

  // Measure bottom dock height dynamically so the adaptive touchpad & confirm bar never overlap it
  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) setDockHeight(Math.round(h));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const displayLayout = useMemo<SafehouseLayoutState>(() => {
    if (dockTab !== 'paint' || !paintPreview) return layout;
    const base = layout.roomFinishes[paintPreview.room];
    if (!base) return layout;
    const nextWall = paintPreview.wall ?? base.wall;
    const nextFloor = paintPreview.floor ?? base.floor;
    if (nextWall === base.wall && nextFloor === base.floor) return layout;
    return {
      ...layout,
      roomFinishes: {
        ...layout.roomFinishes,
        [paintPreview.room]: { wall: nextWall, floor: nextFloor },
      },
    };
  }, [layout, dockTab, paintPreview]);

  // Sync live game state (grow pots, vault balance, cash, car, layout)
  useEffect(() => {
    engineRef.current?.updateState({
      layout: displayLayout,
      pots,
      vaultBalance: Number(wallet.vaultBalance ?? 0),
      cashBalance: Number(wallet.balance ?? 0),
      activeCar,
    });
  }, [displayLayout, pots, wallet.vaultBalance, wallet.balance, activeCar]);

  // Auto-drop furniture in hand whenever leaving the Muebles section
  useEffect(() => {
    if (dockTab !== 'furniture') {
      setPlacingCatalogId(null);
      setSelectedInstanceId(null);
      setGhostPreview(null);
    }
    if (dockTab !== 'paint') {
      setPaintPreview(null);
    }
  }, [dockTab]);

  // Sync drag mode (orbit vs pan) for Edit mode
  useEffect(() => {
    engineRef.current?.setEditDragMode(editDragMode);
  }, [editDragMode]);

  // Sync edit mode / ghost preview
  useEffect(() => {
    const activePlacing = dockTab === 'furniture' && editMode ? placingCatalogId : null;
    const activeSelected = dockTab === 'furniture' && editMode ? selectedInstanceId : null;
    const movingSource =
      activePlacing && activeSelected
        ? layoutRef.current.placedItems.find((i) => i.instanceId === activeSelected)
        : null;
    engineRef.current?.setEditState({
      mode: editMode ? 'edit' : 'explore',
      catalogId: activePlacing,
      rotSteps,
      gridSnap,
      selectedInstanceId: activeSelected,
      initialGhostPos: movingSource ? { x: movingSource.x, z: movingSource.z } : null,
    });
  }, [editMode, dockTab, placingCatalogId, rotSteps, gridSnap, selectedInstanceId]);

  // Pause background 3D loop when nested Grow/Vault/Garage overlay is open
  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  // Real-time WebSocket multiplayer sync inside this house (owner + all guests see each other)
  useEffect(() => {
    if (!ownerUserId || !onSubscribeSafehouse) return;
    const localMap = new Map<string, SafehouseRemotePlayer>();
    const pushList = () => {
      const list = [...localMap.values()];
      setRemotePlayersList(list);
      engineRef.current?.setRemotePlayers(list);
    };

    const unsub = onSubscribeSafehouse((msg) => {
      const type = String(msg.type ?? '');
      if (type === 'safehouse:presence_init' && Number(msg.ownerUserId) === ownerUserId && Array.isArray(msg.players)) {
        localMap.clear();
        for (const p of msg.players as SafehouseRemotePlayer[]) {
          if (myUid && p.uid === myUid) continue;
          localMap.set(p.uid, p);
        }
        pushList();
      } else if (type === 'safehouse:player_joined' && msg.player) {
        const p = msg.player as SafehouseRemotePlayer;
        if (p.ownerUserId !== ownerUserId || (myUid && p.uid === myUid)) return;
        localMap.set(p.uid, p);
        pushList();
        showToast(`${p.nickname} entró en la casa`);
      } else if (type === 'safehouse:player_moved' && msg.player) {
        const p = msg.player as SafehouseRemotePlayer;
        if (p.ownerUserId !== ownerUserId || (myUid && p.uid === myUid)) return;
        localMap.set(p.uid, p);
        engineRef.current?.upsertRemotePlayer(p);
      } else if (type === 'safehouse:player_left' && typeof msg.uid === 'string') {
        if (localMap.delete(msg.uid)) {
          engineRef.current?.removeRemotePlayer(msg.uid);
          setRemotePlayersList([...localMap.values()]);
        }
      } else if (type === 'safehouse:layout_updated' && Number(msg.ownerUserId) === ownerUserId && msg.layout) {
        if (readOnly && onRemoteLayoutRef.current) {
          onRemoteLayoutRef.current(msg.layout as SafehouseLayoutState);
        }
      }
    });

    const sendEnter = () => {
      const pose = engineRef.current?.getPlayerPose();
      onSendWsRef.current?.({
        type: 'safehouse:enter',
        ownerUserId,
        pantsColor,
        x: pose?.x ?? 0,
        z: pose?.z ?? 2.8,
        yaw: pose?.yaw ?? 0,
        roomId: pose?.roomId ?? 'living',
      });
    };
    sendEnter();

    let lastSent = '';
    const moveTimer = window.setInterval(() => {
      const pose = engineRef.current?.getPlayerPose();
      if (!pose) return;
      const sig = `${pose.x}|${pose.z}|${pose.yaw}|${pose.roomId}|${pose.moving ? 1 : 0}`;
      if (sig === lastSent) return;
      lastSent = sig;
      onSendWsRef.current?.({
        type: 'safehouse:move',
        ownerUserId,
        x: pose.x,
        z: pose.z,
        yaw: pose.yaw,
        roomId: pose.roomId,
        moving: pose.moving,
      });
    }, 100);

    return () => {
      window.clearInterval(moveTimer);
      unsub();
      onSendWsRef.current?.({ type: 'safehouse:leave', ownerUserId });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerUserId, myUid, onSubscribeSafehouse, readOnly]);

  // R rotates item during Edit mode; Enter confirms placement; Escape cancels active placement
  useEffect(() => {
    if (paused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (editMode && (e.key === 'r' || e.key === 'R')) {
        setRotSteps((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
      } else if (editMode && e.key === 'Enter' && placingCatalogId) {
        e.preventDefault();
        const ghost = engineRef.current?.getGhostPreview();
        if (ghost) {
          handlePlacementClickRef.current(ghost.x, ghost.z, ghost.valid, ghost.reason);
        }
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

  const buyWallFinish = (finishId: string) => {
    if (purchasingRef.current) return;
    const def = WALL_FINISHES.find((f) => f.id === finishId);
    if (!def) return;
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
        setPaintPreview((prev) => {
          if (!prev || prev.room !== paintRoom) return prev;
          const next = { ...prev, wall: undefined };
          return next.floor ? next : null;
        });
        showToast(`${def.name} comprado (-${def.price.toLocaleString('es-ES')} GZC)`);
      } finally {
        purchasingRef.current = false;
        setPurchasing(false);
      }
    })();
  };

  const handleApplyWallFinish = (finishId: string) => {
    if (purchasingRef.current) return;
    const def = WALL_FINISHES.find((f) => f.id === finishId);
    if (!def) return;
    const owned = layout.ownedWallFinishes.includes(finishId);
    if (owned) {
      sfx.tap();
      setPaintPreview((prev) => {
        if (!prev || prev.room !== paintRoom) return prev;
        const next = { ...prev, wall: undefined };
        return next.floor ? next : null;
      });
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
    sfx.tap();
    setPaintPreview((prev) => {
      const sameRoom = prev && prev.room === paintRoom;
      if (sameRoom && prev.wall === finishId) {
        const next = { ...prev, wall: undefined };
        return next.floor ? next : null;
      }
      return {
        room: paintRoom,
        wall: finishId,
        floor: sameRoom ? prev.floor : undefined,
      };
    });
    showToast(`Vista previa: ${def.name}`);
  };

  const buyFloorFinish = (finishId: string) => {
    if (purchasingRef.current) return;
    const def = FLOOR_FINISHES.find((f) => f.id === finishId);
    if (!def) return;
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
        setPaintPreview((prev) => {
          if (!prev || prev.room !== paintRoom) return prev;
          const next = { ...prev, floor: undefined };
          return next.wall ? next : null;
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
      setPaintPreview((prev) => {
        if (!prev || prev.room !== paintRoom) return prev;
        const next = { ...prev, floor: undefined };
        return next.wall ? next : null;
      });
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
    sfx.tap();
    setPaintPreview((prev) => {
      const sameRoom = prev && prev.room === paintRoom;
      if (sameRoom && prev.floor === finishId) {
        const next = { ...prev, floor: undefined };
        return next.wall ? next : null;
      }
      return {
        room: paintRoom,
        wall: sameRoom ? prev.wall : undefined,
        floor: finishId,
      };
    });
    showToast(`Vista previa: ${def.name}`);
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

  const handleConfirmPlacement = () => {
    if (!placingCatalogId || purchasingRef.current) return;
    const ghost = ghostPreview ?? engineRef.current?.getGhostPreview();
    if (!ghost) {
      sfx.lose();
      showToast('Toca el suelo para posicionar el objeto');
      return;
    }
    handlePlacementClickRef.current(ghost.x, ghost.z, ghost.valid, ghost.reason);
  };

  const handleCancelPlacement = () => {
    sfx.tap();
    setPlacingCatalogId(null);
    setSelectedInstanceId(null);
  };

  const activePlacingDef = placingCatalogId ? DECOR_CATALOG_BY_ID.get(placingCatalogId) ?? null : null;
  const showConfirmBar = Boolean(editMode && dockTab === 'furniture' && activePlacingDef && !paused);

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
                {readOnly ? `INVITADO · Casa de ${guestOwnerName || 'Vecino'}` : property.name}
              </span>
              {!readOnly && (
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
              )}
            </div>
            <div className="text-[11px] text-[#9FAF98] truncate">
              {readOnly
                ? `${property.name} · Solo lectura · ${currentRoomDef.name}`
                : editMode
                  ? 'Vista de edición y decoración'
                  : currentRoomDef.name}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {remotePlayersList.length > 0 && (
            <div
              className="flex items-center gap-1.5 rounded-xl bg-[#13251B]/95 border border-emerald-400/45 px-2.5 h-10 text-xs font-bold text-emerald-200 shadow-lg"
              title={remotePlayersList.map((p) => p.nickname).join(', ')}
            >
              <Users className="h-3.5 w-3.5" />
              <span>{remotePlayersList.length + 1}</span>
            </div>
          )}
          {!readOnly && (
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
          )}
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
          style={{ bottom: `${dockHeight + 14}px` }}
          className="absolute right-3 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 z-20 flex items-center gap-3 rounded-2xl bg-[#161E16]/95 hover:bg-[#202B20] border border-emerald-400/60 px-4 py-2.5 text-left shadow-2xl transition max-w-[calc(100vw-160px)] sm:max-w-[92vw]"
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

      {/* Adaptive floating touchpad matching the normal map (works in Explore & Edit modes) */}
      {!paused && (
        <div
          className="absolute left-[max(0.25rem,env(safe-area-inset-left))] z-20 transition-[bottom] duration-150"
          style={{
            bottom: `${dockHeight + (showConfirmBar ? 74 : 4)}px`,
          }}
        >
          <VirtualJoystick
            compact={dockOpen || editMode}
            onMove={(dx, dy) => engineRef.current?.setTouchMove(dx, -dy)}
          />
        </div>
      )}

      {/* Selected placed furniture quick-bar in Edit mode */}
      {editMode && selectedItem && !placingCatalogId && (
        <div className="absolute top-18 left-3 right-3 sm:right-auto sm:left-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#151A15]/95 border border-amber-400/55 px-3 py-2 shadow-xl max-w-md">
          <span className="text-xs font-bold text-amber-300 truncate max-w-[150px] sm:max-w-none">
            {DECOR_CATALOG_BY_ID.get(selectedItem.catalogId)?.name ?? 'Objeto'}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleMoveSelected}
              className="flex items-center gap-1 px-2.5 min-h-[40px] rounded-xl bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/45 text-sky-100 text-[11px] font-bold"
              title="Mover objeto"
            >
              <Move className="h-3.5 w-3.5" />
              <span>Mover</span>
            </button>
            <button
              type="button"
              onClick={handleRotateSelected}
              className="flex items-center justify-center min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white"
              title="Girar 90°"
              aria-label="Girar 90°"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              className="flex items-center gap-1 px-2.5 min-h-[40px] rounded-xl bg-rose-500/25 hover:bg-rose-500/40 text-rose-100 text-[11px] font-bold"
              title="Quitar objeto"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Quitar</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedInstanceId(null)}
              className="flex items-center justify-center min-h-[40px] min-w-[40px] rounded-xl bg-white/8 hover:bg-white/18 text-[#C4CEC0]"
              title="Cerrar selección"
              aria-label="Cerrar selección"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile-first Confirmation Bar (✓ put / ✕ cancel) for both Compra and Mover modes */}
      {showConfirmBar && activePlacingDef && (
        <div
          className="absolute left-2 right-2 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-lg z-30 pointer-events-auto"
          style={{ bottom: `${dockHeight + 8}px` }}
        >
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#141914]/96 border border-white/18 px-3 py-2 shadow-2xl">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                    ghostPreview?.valid ? 'bg-emerald-400' : 'bg-rose-400'
                  }`}
                />
                <span className="text-xs font-bold text-white truncate">
                  {selectedInstanceId
                    ? `Moviendo: ${activePlacingDef.name}`
                    : `${activePlacingDef.name} · ${activePlacingDef.price.toLocaleString('es-ES')} GZC`}
                </span>
              </div>
              <div
                className={`text-[10.5px] truncate mt-0.5 ${
                  ghostPreview?.valid === false ? 'text-rose-300' : 'text-[#A9B8A3]'
                }`}
              >
                {ghostPreview?.valid === false
                  ? ghostPreview.reason || 'Posición bloqueada · toca otra zona'
                  : 'Toca el suelo para colocar · Pulsa ✓ para confirmar'}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  sfx.tap();
                  setRotSteps((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
                }}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white active:scale-95 transition"
                title="Girar 90°"
                aria-label="Girar 90°"
              >
                <RotateCw className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={handleCancelPlacement}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white active:scale-95 transition shadow-md"
                title="Quitar objeto a poner"
                aria-label="Quitar objeto a poner"
              >
                <X className="h-5 w-5" />
              </button>
              <button
                type="button"
                disabled={purchasing}
                onClick={handleConfirmPlacement}
                className={`flex h-11 min-w-[48px] px-3 items-center justify-center gap-1 rounded-xl font-bold text-xs active:scale-95 transition shadow-md disabled:opacity-50 ${
                  ghostPreview?.valid
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-[#0A140A]'
                    : 'bg-white/15 text-white/75'
                }`}
                title="Confirmar y poner aquí"
                aria-label="Confirmar y poner aquí"
              >
                <Check className="h-5 w-5 stroke-[2.6]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Unified Bottom Dock */}
      <div className="absolute bottom-2 left-2 right-2 sm:left-4 sm:right-4 z-20 flex flex-col items-center pointer-events-none pb-safe">
        <div ref={dockRef} className="pointer-events-auto w-full max-w-4xl rounded-2xl bg-[#141914]/94 border border-white/14 shadow-2xl overflow-hidden">
          {/* Tab header bar */}
          <div className={`flex items-center justify-between gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-2 ${dockOpen ? 'border-b border-white/10' : ''}`}>
            <div className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar min-w-0">
              {(readOnly
                ? [{ id: 'explore' as DockTab, label: 'Explorar', icon: Compass }]
                : [
                    { id: 'explore' as DockTab, label: 'Explorar', icon: Compass },
                    { id: 'furniture' as DockTab, label: 'Muebles', icon: Sofa },
                    { id: 'paint' as DockTab, label: 'Pintura', icon: Paintbrush },
                    { id: 'expand' as DockTab, label: 'Ampliar', icon: Plus },
                  ]
              ).map((tab) => {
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
                      if (tab.id !== 'furniture') {
                        setPlacingCatalogId(null);
                        setSelectedInstanceId(null);
                      }
                    }}
                    className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition ${
                      active
                        ? 'bg-[#3F5A36] text-[#ECFCCB]'
                        : 'text-[#B7C2B0] hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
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

                  <div className="hidden lg:block text-[11px] text-[#8E9B88] whitespace-nowrap shrink-0">
                    WASD mover · Arrastrar mirar · Click en sala
                  </div>
                </div>
              )}

              {!readOnly && dockTab === 'furniture' && (
                <div className="space-y-2">
                  {/* Room jump chips so you can carry furniture directly to any unlocked room */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {unlockedRooms.map((rid) => (
                        <button
                          key={rid}
                          type="button"
                          onClick={() => {
                            sfx.tap();
                            engineRef.current?.jumpToRoom(rid);
                          }}
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap border transition ${
                            currentRoom === rid
                              ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                              : 'bg-white/5 border-white/10 text-[#B4BFA9] hover:bg-white/10'
                          }`}
                        >
                          {ROOM_DEFS[rid].shortName}
                        </button>
                      ))}
                    </div>
                    <span className="hidden lg:inline text-[10px] text-[#8E9B88] whitespace-nowrap shrink-0">
                      WASD mover · Clic der. desplazar · R girar
                    </span>
                  </div>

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

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditDragMode((m) => (m === 'orbit' ? 'pan' : 'orbit'))}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                          editDragMode === 'pan'
                            ? 'bg-sky-500/25 border-sky-400/55 text-sky-200'
                            : 'bg-white/5 border-white/10 text-[#C4CEC0]'
                        }`}
                        title="Alternar arrastrar entre girar cámara o mover por la casa"
                      >
                        <Hand className="h-3 w-3" />
                        <span>{editDragMode === 'pan' ? 'Mover' : 'Girar'}</span>
                      </button>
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

              {!readOnly && dockTab === 'paint' && (() => {
                const activePreviewWall =
                  paintPreview?.room === paintRoom && paintPreview.wall
                    ? WALL_FINISHES.find((f) => f.id === paintPreview.wall) ?? null
                    : null;
                const activePreviewFloor =
                  paintPreview?.room === paintRoom && paintPreview.floor
                    ? FLOOR_FINISHES.find((f) => f.id === paintPreview.floor) ?? null
                    : null;
                const hasPreview = Boolean(activePreviewWall || activePreviewFloor);

                return (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {unlockedRooms.map((rid) => (
                        <button
                          key={rid}
                          type="button"
                          onClick={() => {
                            setPaintRoom(rid);
                            setPaintPreview(null);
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

                    {hasPreview && (
                      <div className="rounded-xl bg-amber-500/12 border border-amber-400/40 px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            Vista previa en {ROOM_DEFS[paintRoom].shortName}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white font-semibold">
                            {activePreviewWall && <span>Pared: {activePreviewWall.name}</span>}
                            {activePreviewFloor && <span>Suelo: {activePreviewFloor.name}</span>}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {activePreviewWall && (
                            <button
                              type="button"
                              disabled={purchasing || totalWealth < activePreviewWall.price}
                              onClick={() => buyWallFinish(activePreviewWall.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-[#1F1A14] text-[11px] font-extrabold hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed transition whitespace-nowrap"
                            >
                              {totalWealth < activePreviewWall.price
                                ? `Faltan ${(activePreviewWall.price - totalWealth).toLocaleString('es-ES')} GZC`
                                : `Comprar pared (${activePreviewWall.price.toLocaleString('es-ES')} GZC)`}
                            </button>
                          )}
                          {activePreviewFloor && (
                            <button
                              type="button"
                              disabled={purchasing || totalWealth < activePreviewFloor.price}
                              onClick={() => buyFloorFinish(activePreviewFloor.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-400 text-[#1F1A14] text-[11px] font-extrabold hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed transition whitespace-nowrap"
                            >
                              {totalWealth < activePreviewFloor.price
                                ? `Faltan ${(activePreviewFloor.price - totalWealth).toLocaleString('es-ES')} GZC`
                                : `Comprar suelo (${activePreviewFloor.price.toLocaleString('es-ES')} GZC)`}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={purchasing}
                            onClick={() => {
                              sfx.tap();
                              setPaintPreview(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 text-stone-200 text-[11px] font-semibold hover:bg-white/20 transition whitespace-nowrap"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Quitar</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8F9D89] mb-1">
                          <span>Paredes ({WALL_FINISHES.length})</span>
                          <span className="normal-case tracking-normal text-[#7E8C79]">Toca para probar · Desliza →</span>
                        </div>
                        <div className="flex gap-1.5 overflow-x-auto pb-1.5">
                          {WALL_FINISHES.map((wf) => {
                            const active = layout.roomFinishes[paintRoom].wall === wf.id;
                            const previewing = paintPreview?.room === paintRoom && paintPreview.wall === wf.id;
                            const owned = layout.ownedWallFinishes.includes(wf.id);
                            return (
                              <button
                                key={wf.id}
                                type="button"
                                disabled={purchasing}
                                title={owned ? wf.name : `Probar ${wf.name}`}
                                onClick={() => handleApplyWallFinish(wf.id)}
                                className={`shrink-0 flex flex-col items-center gap-1 rounded-xl border p-1.5 w-24 transition disabled:opacity-55 ${
                                  previewing
                                    ? 'border-amber-400 bg-amber-500/20'
                                    : active
                                      ? 'border-emerald-400 bg-white/10'
                                      : 'border-white/10 hover:bg-white/8'
                                }`}
                              >
                                <span
                                  className="h-6 w-16 rounded-md border border-white/20"
                                  style={{ backgroundColor: wf.baseColor }}
                                />
                                <span className="text-[9.5px] leading-tight text-white truncate w-full text-center">
                                  {wf.name}
                                </span>
                                <span
                                  className={`text-[9px] font-mono-num ${
                                    previewing
                                      ? 'text-amber-200 font-bold'
                                      : wf.price === 0
                                        ? 'text-[#96A290]'
                                        : owned
                                          ? 'text-emerald-300'
                                          : 'text-amber-300'
                                  }`}
                                >
                                  {previewing
                                    ? 'Probando'
                                    : wf.price === 0
                                      ? 'Base'
                                      : owned
                                        ? 'Adquirido'
                                        : `${wf.price.toLocaleString('es-ES')} GZC`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8F9D89] mb-1">
                          <span>Suelos ({FLOOR_FINISHES.length})</span>
                          <span className="normal-case tracking-normal text-[#7E8C79]">Toca para probar · Desliza →</span>
                        </div>
                        <div className="flex gap-1.5 overflow-x-auto pb-1.5">
                          {FLOOR_FINISHES.map((ff) => {
                            const active = layout.roomFinishes[paintRoom].floor === ff.id;
                            const previewing = paintPreview?.room === paintRoom && paintPreview.floor === ff.id;
                            const owned = layout.ownedFloorFinishes.includes(ff.id);
                            return (
                              <button
                                key={ff.id}
                                type="button"
                                disabled={purchasing}
                                title={owned ? ff.name : `Probar ${ff.name}`}
                                onClick={() => handleApplyFloorFinish(ff.id)}
                                className={`shrink-0 flex flex-col items-center gap-1 rounded-xl border p-1.5 w-24 transition disabled:opacity-55 ${
                                  previewing
                                    ? 'border-amber-400 bg-amber-500/20'
                                    : active
                                      ? 'border-emerald-400 bg-white/10'
                                      : 'border-white/10 hover:bg-white/8'
                                }`}
                              >
                                <span
                                  className="h-6 w-16 rounded-md border border-white/20"
                                  style={{ backgroundColor: ff.baseColor }}
                                />
                                <span className="text-[9.5px] leading-tight text-white truncate w-full text-center">
                                  {ff.name}
                                </span>
                                <span
                                  className={`text-[9px] font-mono-num ${
                                    previewing
                                      ? 'text-amber-200 font-bold'
                                      : ff.price === 0
                                        ? 'text-[#96A290]'
                                        : owned
                                          ? 'text-emerald-300'
                                          : 'text-amber-300'
                                  }`}
                                >
                                  {previewing
                                    ? 'Probando'
                                    : ff.price === 0
                                      ? 'Base'
                                      : owned
                                        ? 'Adquirido'
                                        : `${ff.price.toLocaleString('es-ES')} GZC`}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {!readOnly && dockTab === 'expand' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                  {EXPANSION_WINGS.map((wing) => {
                    const unlocked = layout.unlockedExpansions.includes(wing.id);
                    const canAfford = totalWealth >= wing.price;
                    return (
                      <div
                        key={wing.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-2.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-[11.5px] leading-snug font-bold text-white flex items-center gap-1">
                            {!unlocked && <Lock className="h-3 w-3 text-amber-300 shrink-0" />}
                            <span className="truncate">{wing.name}</span>
                          </div>
                          <div className="text-[10.5px] text-[#9BA896] mt-0.5 truncate">{wing.subtitle}</div>
                        </div>
                        {unlocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDockTab('explore');
                              engineRef.current?.jumpToRoom(wing.roomId);
                            }}
                            className="shrink-0 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-200 text-[11px] font-bold"
                          >
                            Entrar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUnlockExpansion(wing.id)}
                            disabled={!canAfford || purchasing}
                            className="shrink-0 px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-[#17120A] text-[11px] font-bold font-mono-num"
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
