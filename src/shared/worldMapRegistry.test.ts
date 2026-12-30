import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorldPoiRegistry,
  computeWorldRoute,
  projectOntoRoute,
  registerWorldPoi,
  unregisterWorldPoi,
} from './worldMapRegistry.ts';
import {
  isPointInLakeWater,
  isPointInOceanWater,
  isPointInUnderseaTunnelCorridor,
} from './constants.ts';

test('registry exposes unique real POIs and supports dynamic updates', () => {
  const pois = buildWorldPoiRegistry();
  const ids = new Set(pois.map((p) => p.id));
  assert.equal(ids.size, pois.length, 'POI ids must be unique');

  for (const requiredId of [
    'region-alcala',
    'region-jerez',
    'region-bosque-perdido',
    'region-ganaderia',
    'jerez-area-sur',
    'jerez-catedral',
    'jerez-plaza-arenal',
    'mina-sierra',
    'lago-pesca',
    'cabana-caza',
    'pinar-profundo',
    'muelle-alta-mar',
    'mundo-saltarin',
    'feria-atracciones',
    'mercadona-agro',
    'ganaderia-parcela-1',
    'ganaderia-parcela-6',
  ]) {
    assert.ok(ids.has(requiredId), `missing required real POI: ${requiredId}`);
  }

  registerWorldPoi({
    id: 'test-future-zone',
    name: 'Zona Futura de Prueba',
    description: 'Prueba de registro dinámico.',
    category: 'activity',
    regionLabel: 'Pruebas',
    x: 1000,
    y: 800,
    minZoom: 1,
    priority: 50,
  });
  assert.ok(buildWorldPoiRegistry().some((p) => p.id === 'test-future-zone'));
  unregisterWorldPoi('test-future-zone');
  assert.ok(!buildWorldPoiRegistry().some((p) => p.id === 'test-future-zone'));
});

test('cross-zone routing uses Túnel Submarino A-375 and never crosses ocean or lake water', () => {
  const pois = buildWorldPoiRegistry();
  const byId = new Map(pois.map((p) => [p.id, p]));

  const targets = [
    'jerez-plaza-arenal',
    'jerez-area-sur',
    'region-bosque-perdido',
    'mercadona-agro',
    'ganaderia-parcela-5',
  ];

  for (const id of targets) {
    const dest = byId.get(id)!;
    const route = computeWorldRoute(957, 634, dest);
    assert.ok(route.usesUnderseaTunnel, `route to ${id} must pass through Túnel Submarino A-375`);
    assert.ok(route.waypoints.length >= 10, `route to ${id} should contain detailed waypoints`);
    assert.ok(route.totalDistanceMeters > 100, `route to ${id} must have realistic distance`);

    for (const wp of route.waypoints) {
      const inOceanOutsideTunnel =
        isPointInOceanWater(wp.x, wp.y) && !isPointInUnderseaTunnelCorridor(wp.x, wp.y, 4);
      assert.equal(
        inOceanOutsideTunnel,
        false,
        `route to ${id} crossed open ocean at (${Math.round(wp.x)}, ${Math.round(wp.y)})`,
      );
      assert.equal(
        isPointInLakeWater(wp.x, wp.y),
        false,
        `route to ${id} crossed lake water at (${Math.round(wp.x)}, ${Math.round(wp.y)})`,
      );
    }
  }
});

test('intra-Alcalá routing connects major activities cleanly without crossing water', () => {
  const pois = buildWorldPoiRegistry();
  const byId = new Map(pois.map((p) => [p.id, p]));

  for (const id of ['mina-sierra', 'lago-pesca', 'cabana-caza', 'pinar-profundo', 'feria-atracciones', 'muelle-alta-mar']) {
    const dest = byId.get(id)!;
    const route = computeWorldRoute(957, 634, dest);
    assert.equal(route.usesUnderseaTunnel, false, `local route to ${id} should not use the tunnel`);
    assert.ok(route.waypoints.length >= 4, `local route to ${id} should follow roads`);
    const end = route.waypoints[route.waypoints.length - 1];
    assert.ok(Math.hypot(end.x - route.destinationX, end.y - route.destinationY) < 2);
  }
});

test('projectOntoRoute tracks progress and off-route deviation accurately', () => {
  const pois = buildWorldPoiRegistry();
  const dest = pois.find((p) => p.id === 'feria-atracciones')!;
  const route = computeWorldRoute(957, 634, dest);
  const startProj = projectOntoRoute(route, 957, 634, 0);
  const mid = route.waypoints[Math.floor(route.waypoints.length * 0.6)];
  const midProj = projectOntoRoute(route, mid.x, mid.y, startProj.closestIndex);

  assert.ok(midProj.closestIndex > startProj.closestIndex);
  assert.ok(midProj.remainingDistancePx < startProj.remainingDistancePx);
  assert.ok(midProj.lateralDistPx < 10);

  const farOff = projectOntoRoute(route, mid.x, mid.y + 380, 0);
  assert.ok(farOff.lateralDistPx > 160, 'off-route player must report large lateral deviation');
});
