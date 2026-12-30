import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVESTOCK_BIRTH_RECOVERY_DAYS,
  LIVESTOCK_FACILITIES,
  LIVESTOCK_PARCELS,
  LIVESTOCK_PARCEL_PRICE,
  LIVESTOCK_SPECIES,
  MAX_OFFSPRING_PER_BIRTH,
  MOTHER_RECOVERY_DURATION_MS,
  WATER_REFILL_COST_GZC,
  advanceLivestockParcelState,
  applyLivestockFeedRation,
  computeWelfarePct,
  createInitialLivestockFarmState,
  getDirtyPileCount,
  getFacilityUpgradeCost,
  getMotherRecoveryRemainingSec,
  getWaterRefillCostGzc,
  normalizeLivestockFarmState,
} from './livestock.ts';

test('parcel price is fixed at 150,000 GZC and facilities scale from Gallinero 35k', () => {
  assert.equal(LIVESTOCK_PARCEL_PRICE, 150000);
  for (const parcel of LIVESTOCK_PARCELS) {
    assert.equal(parcel.basePrice, 150000);
  }

  const byId = new Map(LIVESTOCK_FACILITIES.map((f) => [f.id, f]));
  assert.equal(byId.get('gallinero')?.buildCost, 35000);
  assert.equal(byId.get('ovino')?.buildCost, 45000);
  assert.equal(byId.get('porqueriza')?.buildCost, 55000);
  assert.equal(byId.get('almacen')?.buildCost, 62500);
  assert.equal(byId.get('establo')?.buildCost, 75000);

  assert.equal(getFacilityUpgradeCost('gallinero', 0), 35000);
  assert.equal(getFacilityUpgradeCost('gallinero', 1), 50000);
  assert.equal(getFacilityUpgradeCost('establo', 1), 95000);
});

test('all species double adult & young prices and mature in 2 real days (2880 min)', () => {
  const expected: Record<string, { adult: number; young: number }> = {
    vaca: { adult: 74000, young: 53000 },
    gallina: { adult: 46000, young: 38000 },
    cerdo: { adult: 59000, young: 45000 },
    oveja: { adult: 50000, young: 40400 },
    cabra: { adult: 49000, young: 39800 },
  };

  for (const sp of LIVESTOCK_SPECIES) {
    assert.equal(sp.adultPrice, expected[sp.id].adult);
    assert.equal(sp.youngPrice, expected[sp.id].young);
    assert.equal(sp.growMinutes, 2880);
  }
});

test('applying a feed ration strictly increases satiety and welfare even when silo reserve is low', () => {
  const farm = createInitialLivestockFarmState(1_700_000_000_000);
  farm.facilities.establo = 1;
  farm.herds.vaca.adults = 4;
  farm.herds.vaca.young = 2;
  farm.feedKg = 6; // low silo reserve: deducting 4kg used to drop welfare!
  farm.feedSatietyPct = 35;
  farm.waterPct = 80;
  farm.cleanlinessPct = 80;
  farm.welfarePct = computeWelfarePct(farm.feedKg, 6, farm.waterPct, farm.cleanlinessPct, farm.feedSatietyPct);

  const prevWelfare = farm.welfarePct;
  const prevWater = farm.waterPct;
  const result = applyLivestockFeedRation(farm);

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.usedKg, 4);
    assert.ok(result.satietyGain > 0);
  }
  assert.equal(farm.feedKg, 2);
  assert.equal(farm.waterPct, prevWater); // no fake water boost
  assert.ok(farm.feedSatietyPct > 35);
  assert.ok(farm.welfarePct > prevWelfare, `expected welfare ${farm.welfarePct} > ${prevWelfare}`);
});

test('ration validation blocks empty herd, empty silo, and already-full feeders', () => {
  const farm = createInitialLivestockFarmState(1_700_000_000_000);
  assert.equal(applyLivestockFeedRation(farm).ok, false);

  farm.herds.gallina.adults = 2;
  farm.feedSatietyPct = 40;
  farm.feedKg = 0.2;
  assert.equal(applyLivestockFeedRation(farm).ok, false);

  farm.feedKg = 20;
  farm.feedSatietyPct = 100;
  assert.equal(applyLivestockFeedRation(farm).ok, false);
});

test('water refill costs 200 GZC when not full and 0 when full', () => {
  assert.equal(WATER_REFILL_COST_GZC, 200);
  assert.equal(getWaterRefillCostGzc(100, 12), 0);
  assert.equal(getWaterRefillCostGzc(99.6, 5), 0);
  assert.equal(getWaterRefillCostGzc(60, 1), 200);
  assert.equal(getWaterRefillCostGzc(15, 25), 200);
});

test('animals consume feed & water faster and calves take ~2 days to mature', () => {
  const t0 = 1_700_000_000_000;
  const farm = createInitialLivestockFarmState(t0);
  farm.facilities.establo = 1;
  farm.herds.vaca.adults = 3;
  farm.herds.vaca.young = 1;
  farm.feedKg = 100;
  farm.feedSatietyPct = 100;
  farm.waterPct = 100;
  farm.cleanlinessPct = 100;

  // After 8 hours: water & feed & cleanliness noticeably drop
  const after8h = advanceLivestockParcelState(farm, 1, t0 + 8 * 3600 * 1000);
  assert.ok(after8h.waterPct < 45, `expected waterPct < 45 after 8h, got ${after8h.waterPct}`);
  assert.ok(after8h.feedKg < 72, `expected feedKg < 72 after 8h, got ${after8h.feedKg}`);
  assert.ok(after8h.cleanlinessPct < 65, `expected cleanlinessPct < 65 after 8h, got ${after8h.cleanlinessPct}`);
  assert.equal(after8h.herds.vaca.young, 1); // still young at 8h!

  // After 24h at healthy conditions: still young (< 100%)
  const after24h = advanceLivestockParcelState(farm, 1, t0 + 24 * 3600 * 1000);
  assert.equal(after24h.herds.vaca.young, 1);

  // Kept cared for across 48h (4 x 12h intervals with care refreshed): matures in 2 real days
  let cur = farm;
  for (let i = 1; i <= 4; i++) {
    cur = advanceLivestockParcelState(cur, 1, t0 + i * 12 * 3600 * 1000);
    if (i < 4) {
      assert.equal(cur.herds.vaca.young, 1, `should still be young at ${i * 12}h`);
      cur.feedKg = 100;
      cur.feedSatietyPct = 100;
      cur.waterPct = 100;
      cur.cleanlinessPct = 100;
    }
  }
  assert.equal(cur.herds.vaca.young, 0);
  assert.equal(cur.herds.vaca.adults, 4);
});

test('dirt/manure piles accumulate as cleanliness drops and clear completely when cleaned', () => {
  assert.equal(getDirtyPileCount(100, true), 0);
  assert.equal(getDirtyPileCount(92, true), 0);
  const mild = getDirtyPileCount(78, true);
  const moderate = getDirtyPileCount(55, true);
  const filthy = getDirtyPileCount(15, true);
  assert.ok(mild >= 1);
  assert.ok(moderate > mild);
  assert.ok(filthy > moderate);
});

test('normalizeLivestockFarmState handles legacy saved farms missing feedSatietyPct', () => {
  const legacy = { feedKg: 30, waterPct: 70, cleanlinessPct: 85, welfarePct: 80 };
  const norm = normalizeLivestockFarmState(legacy);
  assert.equal(norm.feedSatietyPct, 80);
  assert.equal(norm.herds.gallina.recoveryUntil, null);
});

test('all species give birth to strictly 1 offspring even for legacy expectedOffspring=2 and trigger 2-day mother recovery', () => {
  const startMs = 1_700_000_000_000;
  const dueMs = startMs + 7 * 24 * 3600 * 1000;
  assert.equal(MAX_OFFSPRING_PER_BIRTH, 1);
  assert.equal(LIVESTOCK_BIRTH_RECOVERY_DAYS, 2);

  for (const speciesId of ['vaca', 'gallina', 'cerdo', 'oveja', 'cabra'] as const) {
    const farm = createInitialLivestockFarmState(startMs);
    farm.facilities.establo = 1;
    farm.facilities.gallinero = 1;
    farm.facilities.porqueriza = 1;
    farm.facilities.ovino = 1;
    farm.herds[speciesId].adults = 2;
    farm.herds[speciesId].young = 0;
    farm.herds[speciesId].breeding = {
      startedAt: new Date(startMs).toISOString(),
      dueAt: new Date(dueMs).toISOString(),
      expectedOffspring: 2, // simulate legacy gestation expecting twins
      adultsReserved: 2,
    };

    const normalized = normalizeLivestockFarmState(farm, startMs + 1000);
    assert.equal(normalized.herds[speciesId].breeding?.expectedOffspring, 1);

    // Resolve exactly at birth time
    const atBirth = advanceLivestockParcelState(farm, 1, dueMs);
    assert.equal(atBirth.herds[speciesId].young, 1, `${speciesId} should birth exactly 1 young`);
    assert.equal(atBirth.herds[speciesId].breeding, null);
    assert.equal(atBirth.recentBirths[0]?.count, 1);
    assert.equal(
      atBirth.herds[speciesId].recoveryUntil,
      new Date(dueMs + MOTHER_RECOVERY_DURATION_MS).toISOString(),
    );
    assert.equal(getMotherRecoveryRemainingSec(atBirth.herds[speciesId], dueMs), 2 * 24 * 3600);

    // 1 day later: still recovering with ~1 day left
    const midRecovery = advanceLivestockParcelState(atBirth, 1, dueMs + 24 * 3600 * 1000);
    assert.ok(midRecovery.herds[speciesId].recoveryUntil !== null);
    assert.equal(getMotherRecoveryRemainingSec(midRecovery.herds[speciesId], dueMs + 24 * 3600 * 1000), 24 * 3600);

    // 2 days later: recovery finished and cleared
    const recovered = advanceLivestockParcelState(midRecovery, 1, dueMs + MOTHER_RECOVERY_DURATION_MS);
    assert.equal(recovered.herds[speciesId].recoveryUntil, null);
    assert.equal(getMotherRecoveryRemainingSec(recovered.herds[speciesId], dueMs + MOTHER_RECOVERY_DURATION_MS), 0);
  }
});

test('gestation finishing on a full pen records 0 births and does not start postpartum recovery', () => {
  const startMs = 1_700_000_000_000;
  const dueMs = startMs + 7 * 24 * 3600 * 1000;
  const farm = createInitialLivestockFarmState(startMs);
  farm.facilities.gallinero = 1;
  farm.herds.gallina.adults = 8; // level 1 gallinero capacity = 8
  farm.herds.gallina.breeding = {
    startedAt: new Date(startMs).toISOString(),
    dueAt: new Date(dueMs).toISOString(),
    expectedOffspring: 1,
    adultsReserved: 2,
  };

  const resolved = advanceLivestockParcelState(farm, 1, dueMs);
  assert.equal(resolved.herds.gallina.young, 0);
  assert.equal(resolved.herds.gallina.breeding, null);
  assert.equal(resolved.herds.gallina.recoveryUntil, null);
  assert.equal(resolved.recentBirths.length, 0);
});
