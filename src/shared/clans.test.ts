import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import {
  CLAN_CONTRIBUTION_MAX_GZC,
  CLAN_CONTRIBUTION_MIN_GZC,
  CLAN_DAILY_CAP,
  CLAN_DONATION_STEP,
  CLAN_INCOME_PER_MEMBER_PER_HOUR,
  computeClanInvestmentIncomePerHour,
  computeClanMemberIncomeBreakdown,
  computeClanPassiveBreakdown,
  validateClanContributionAmount,
} from './clans.ts';
import {
  CLAN_COSMETICS_TABLE,
  LEGACY_CLAN_COSMETIC_REDIRECT,
  SEED_CLANS,
  computeChurchBasePerHour,
} from './constants.ts';
import { createDevDemoRouter } from '../dev-demo.ts';
import type { BootstrapResponse } from './types.ts';

test('all 7 Alcala clans are balanced with zero innate advantages', () => {
  assert.equal(SEED_CLANS.length, 7);
  const banned = ['Pizarro', 'Sin Miedo', 'Zapatones', 'Lagarti', 'Alpiste', 'Zanona', 'Pantoja'];

  for (const clan of SEED_CLANS) {
    assert.equal(clan.bonusType, 'equal_alcala');
    assert.equal(clan.bonusPct, 0);
    assert.equal(clan.maxResistance, 250);
    assert.equal(clan.resistance, 250);
    for (const term of banned) {
      assert.equal(
        clan.name.toLowerCase().includes(term.toLowerCase()),
        false,
        `Clan name "${clan.name}" should not contain legacy term "${term}"`,
      );
    }
  }
});

test('clan passive hourly benefit mirrors church diminishing curve and excludes pre-entry investments', () => {
  assert.equal(CLAN_INCOME_PER_MEMBER_PER_HOUR, 3);
  assert.equal(computeClanInvestmentIncomePerHour(0), 0);
  assert.equal(computeClanInvestmentIncomePerHour(500), computeChurchBasePerHour(500));
  assert.equal(computeClanInvestmentIncomePerHour(5_000), computeChurchBasePerHour(5_000));
  assert.equal(computeClanInvestmentIncomePerHour(15_000), 25);
  assert.ok(computeClanInvestmentIncomePerHour(1_000_000) < 50);

  const empty = computeClanPassiveBreakdown(0, 0);
  assert.equal(empty.totalIncomePerHour, 0);

  const preFundedClan = computeClanMemberIncomeBreakdown({
    memberCount: 5,
    clanTotalInvestedGzc: 50_000,
    joinInvestedBaseline: 50_000,
  });
  assert.equal(preFundedClan.eligibleInvestedGzc, 0);
  assert.equal(preFundedClan.investmentIncomePerHour, 0);
  assert.equal(preFundedClan.memberIncomePerHour, 15);
  assert.equal(preFundedClan.totalIncomePerHour, 15);

  const afterJoinInvest = computeClanMemberIncomeBreakdown({
    memberCount: 5,
    clanTotalInvestedGzc: 50_500,
    joinInvestedBaseline: 50_000,
  });
  assert.equal(afterJoinInvest.eligibleInvestedGzc, 500);
  assert.equal(afterJoinInvest.investmentIncomePerHour, computeChurchBasePerHour(500));
  assert.equal(afterJoinInvest.totalIncomePerHour, Number((15 + computeChurchBasePerHour(500)).toFixed(2)));
});

test('validateClanContributionAmount enforces church-style bounds and step of 5', () => {
  assert.equal(validateClanContributionAmount(CLAN_CONTRIBUTION_MIN_GZC - 1).ok, false);
  assert.equal(validateClanContributionAmount(CLAN_CONTRIBUTION_MAX_GZC + 1).ok, false);
  assert.equal(validateClanContributionAmount(7).ok, false);
  assert.equal(validateClanContributionAmount('not-a-number').ok, false);

  const valid = validateClanContributionAmount(500);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.amount, 500);
  }
  assert.equal(CLAN_DONATION_STEP, 5);
  assert.equal(CLAN_DAILY_CAP, 2_500);
});

test('clan chest table has 28 unique refreshed Alcala items summing to 10,000 weight', () => {
  assert.equal(CLAN_COSMETICS_TABLE.length, 28);
  const slugs = new Set<string>();
  let totalWeight = 0;

  const bannedItems = [
    'Tiza',
    'Lengua de lagarto',
    'Chistera',
    'Polen',
    'Chocolate',
    'bizarro',
    'Pizarro',
    'Sin Miedo',
    'Zapatones',
    'Lagarti',
  ];

  const clanSlugs = new Set(SEED_CLANS.map((c) => c.slug));
  for (const item of CLAN_COSMETICS_TABLE) {
    assert.equal(slugs.has(item.slug), false, `Duplicate cosmetic slug: ${item.slug}`);
    slugs.add(item.slug);
    totalWeight += item.weight;
    assert.ok(item.incomePerHour > 0);
    assert.equal(clanSlugs.has(item.clanSlug), true, `Unknown clanSlug ${item.clanSlug}`);
    for (const term of bannedItems) {
      assert.equal(
        item.name.toLowerCase().includes(term.toLowerCase()),
        false,
        `Item "${item.name}" should not contain legacy term "${term}"`,
      );
    }
  }

  assert.equal(totalWeight, 10_000);

  for (const [oldSlug, newSlug] of Object.entries(LEGACY_CLAN_COSMETIC_REDIRECT)) {
    assert.ok(oldSlug.length > 0);
    assert.equal(slugs.has(newSlug), true, `Legacy redirect target missing: ${newSlug}`);
  }
});

test('Express clan API enforces permanent lock-in, church-style daily cap, and chest spin', async (t) => {
  const app = express();
  app.use(express.json());
  app.use('/api', createDevDemoRouter(undefined, { resetForTest: true }));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;

  const bootRes = await fetch(`${baseUrl}/bootstrap`, { method: 'POST' });
  assert.equal(bootRes.status, 200);
  const boot = (await bootRes.json()) as BootstrapResponse;
  assert.equal(boot.clans.length, 7);
  assert.equal(boot.clanMembership, null);
  assert.equal(boot.wallet.clanPassiveIncomePerHour, 0);

  // Join Clan de los Corzos permanently
  const corzos = boot.clans.find((c) => c.name === 'Clan de los Corzos')!;
  const alcornoque = boot.clans.find((c) => c.name === 'Clan del Alcornoque')!;
  const joinRes = await fetch(`${baseUrl}/clans/${corzos.id}/join`, { method: 'POST' });
  assert.equal(joinRes.status, 200);
  const joinedJson = (await joinRes.json()) as { state: BootstrapResponse };
  assert.equal(joinedJson.state.clan?.id, corzos.id);
  assert.equal(joinedJson.state.clan?.memberCount, 1);
  assert.equal(joinedJson.state.wallet.clanPassiveIncomePerHour, 3);
  assert.equal(joinedJson.state.clanMembership?.donatedToday, 0);
  assert.equal(joinedJson.state.clanMembership?.dailyCap, 2_500);

  // Switching or leaving clan afterwards is strictly forbidden (403)
  const switchJoinRes = await fetch(`${baseUrl}/clans/${alcornoque.id}/join`, { method: 'POST' });
  assert.equal(switchJoinRes.status, 403);
  const switchProfileRes = await fetch(`${baseUrl}/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clanId: alcornoque.id }),
  });
  assert.equal(switchProfileRes.status, 403);
  const leaveProfileRes = await fetch(`${baseUrl}/profile`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clanId: null }),
  });
  assert.equal(leaveProfileRes.status, 403);

  const balanceBefore = joinedJson.state.wallet.balance;

  // Contribute 500 GZC (church-like max single step)
  const contribRes = await fetch(`${baseUrl}/clans/${corzos.id}/contribute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 500 }),
  });
  assert.equal(contribRes.status, 200);
  const contribJson = (await contribRes.json()) as {
    contributed: number;
    totalIncomePerHour: number;
    state: BootstrapResponse;
  };
  const expectedInv500 = computeChurchBasePerHour(500);
  assert.equal(contribJson.contributed, 500);
  assert.equal(contribJson.totalIncomePerHour, Number((3 + expectedInv500).toFixed(2)));
  assert.equal(contribJson.state.wallet.balance, balanceBefore - 500);
  assert.equal(contribJson.state.clanMembership?.donatedToday, 500);
  assert.equal(contribJson.state.wallet.clanPassiveIncomePerHour, Number((3 + expectedInv500).toFixed(2)));

  // Reach 2,500 GZC daily cap (4 more x 500) -> 6th fails cleanly
  for (let i = 0; i < 4; i++) {
    const r = await fetch(`${baseUrl}/clans/${corzos.id}/contribute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 500 }),
    });
    assert.equal(r.status, 200);
  }
  const overCapRes = await fetch(`${baseUrl}/clans/${corzos.id}/contribute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 5 }),
  });
  assert.equal(overCapRes.status, 400);

  // Open Clan Chest -> grants one of the 28 new items and adds its passive GZC/h
  const chestRes = await fetch(`${baseUrl}/clan-chest/open`, { method: 'POST' });
  assert.equal(chestRes.status, 200);
  const chestJson = (await chestRes.json()) as {
    item: { slug: string; incomePerHour: number };
    state: BootstrapResponse;
  };
  assert.equal(
    CLAN_COSMETICS_TABLE.some((i) => i.slug === chestJson.item.slug),
    true,
  );
  assert.equal(chestJson.state.wallet.clanCosmeticsIncomePerHour, chestJson.item.incomePerHour);

  // Battle endpoints cleanly return 410 Gone
  const challengeRes = await fetch(`${baseUrl}/clans/${corzos.id}/challenge`, { method: 'POST' });
  assert.equal(challengeRes.status, 410);
  const recoverRes = await fetch(`${baseUrl}/clans/${corzos.id}/recover`, { method: 'POST' });
  assert.equal(recoverRes.status, 410);
});

test('Latecomer joining a pre-funded clan earns 0 from prior investments and only earns from post-join donations', async (t) => {
  const app = express();
  app.use(express.json());
  app.use(
    '/api',
    createDevDemoRouter(undefined, {
      resetForTest: true,
      seedClans: [{ slug: 'lagarti', memberCount: 4, investedGzc: 50_000 }],
    }),
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;

  const bootRes = await fetch(`${baseUrl}/bootstrap`, { method: 'POST' });
  const boot = (await bootRes.json()) as BootstrapResponse;
  const corzos = boot.clans.find((c) => c.name === 'Clan de los Corzos')!;
  assert.equal(corzos.investedGzc, 50_000);
  assert.equal(corzos.memberCount, 4);

  // Player joins pre-funded clan
  const joinRes = await fetch(`${baseUrl}/clans/${corzos.id}/join`, { method: 'POST' });
  assert.equal(joinRes.status, 200);
  const joined = (await joinRes.json()) as { state: BootstrapResponse };

  // Snapshot excludes the 50,000 GZC invested BEFORE joining!
  assert.equal(joined.state.clanMembership?.joinedInvestedBaseline, 50_000);
  assert.equal(joined.state.clanMembership?.eligibleInvestedGzc, 0);
  assert.equal(joined.state.clanMembership?.personalInvestmentIncomePerHour, 0);
  assert.equal(joined.state.clanMembership?.personalMemberIncomePerHour, 15); // 5 members * 3
  assert.equal(joined.state.wallet.clanPassiveIncomePerHour, 15);

  // Contribute 500 GZC after joining -> eligible becomes 500 (not 50,500!)
  const contribRes = await fetch(`${baseUrl}/clans/${corzos.id}/contribute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 500 }),
  });
  assert.equal(contribRes.status, 200);
  const contrib = (await contribRes.json()) as { state: BootstrapResponse };
  const expectedPostJoin = computeChurchBasePerHour(500);
  assert.equal(contrib.state.clan?.investedGzc, 50_500);
  assert.equal(contrib.state.clanMembership?.eligibleInvestedGzc, 500);
  assert.equal(contrib.state.clanMembership?.personalInvestmentIncomePerHour, expectedPostJoin);
  assert.equal(
    contrib.state.wallet.clanPassiveIncomePerHour,
    Number((15 + expectedPostJoin).toFixed(2)),
  );
});
