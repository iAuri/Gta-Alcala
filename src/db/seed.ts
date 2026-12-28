import { db } from './index.ts';
import {
  clans,
  events,
  gameConfig,
  missions,
  passiveItems,
  predictions,
  properties,
  shopItems,
} from './schema.ts';
import {
  DEFAULT_GAME_CONFIG,
  SEED_CLANS,
  SEED_EVENTS,
  SEED_MISSIONS,
  SEED_PASSIVE_ITEMS,
  SEED_PREDICTIONS,
  SEED_PROPERTIES,
  SEED_SHOP_ITEMS,
  balancedPropertyIncomeForPrice,
} from '../shared/constants.ts';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';

let seedPromise: Promise<void> | null = null;
let seededOnce = false;

export async function ensureSeedData(): Promise<void> {
  if (seededOnce) return;
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      for (const c of SEED_CLANS) {
        await db
          .insert(clans)
          .values({
            slug: c.slug,
            name: c.name,
            description: c.description,
            specialty: c.specialty,
            color: c.color,
            secondaryColor: c.secondaryColor,
            shieldIcon: c.shieldIcon,
            bonusType: c.bonusType,
            bonusPct: c.bonusPct,
            maxResistance: c.maxResistance,
            resistance: c.resistance,
          })
          .onConflictDoNothing({ target: clans.slug });
      }

      const NEW_SOUTH_SLUGS = new Set([
        'casa-la-laja',
        'casita-del-barbate',
        'casa-cuesta-del-santo',
        'casa-del-aljibe',
        'posada-del-picacho',
        'casita-de-las-cuevas',
        'casa-de-la-palmosa',
        'venta-puerto-galis',
        'casa-de-la-sauceda',
        'cortijo-del-montero',
      ]);

      // Remove public/community Jerez establishments that must remain non-purchasable (only if unowned)
      await db
        .delete(properties)
        .where(
          and(
            inArray(properties.slug, [
              'jerez-area-sur',
              'jerez-supermercado',
              'jerez-musica',
              'jerez-gasolinera',
            ]),
            isNull(properties.ownerUserId),
          ),
        );

      for (const p of SEED_PROPERTIES) {
        await db
          .insert(properties)
          .values({
            slug: p.slug,
            name: p.name,
            zone: p.zone,
            description: p.description,
            humorTag: p.humorTag,
            category: p.category,
            basePrice: p.basePrice,
            baseIncomePerHour: balancedPropertyIncomeForPrice(p.basePrice),
            prestigeReward: p.prestigeReward,
            unlockLevel: p.unlockLevel,
            mapX: p.mapX,
            mapY: p.mapY,
            width: p.width,
            height: p.height,
            imageKey: p.imageKey,
          })
          .onConflictDoNothing({ target: properties.slug });

        await db
          .update(properties)
          .set({
            basePrice: p.basePrice,
            baseIncomePerHour: balancedPropertyIncomeForPrice(p.basePrice),
            ...(NEW_SOUTH_SLUGS.has(p.slug)
              ? {
                  prestigeReward: p.prestigeReward,
                  unlockLevel: p.unlockLevel,
                  humorTag: p.humorTag,
                }
              : {}),
          })
          .where(and(eq(properties.slug, p.slug), isNull(properties.ownerUserId)));

        // Keep catalog basePrice synced for future upgrades, but NEVER overwrite baseIncomePerHour
        // on already-owned properties — owned income is reconciled retroactively from actual spend.
        await db
          .update(properties)
          .set({
            basePrice: p.basePrice,
          })
          .where(eq(properties.slug, p.slug));
      }

      for (const item of SEED_PASSIVE_ITEMS) {
        await db
          .insert(passiveItems)
          .values({
            slug: item.slug,
            name: item.name,
            description: item.description,
            humorTag: item.humorTag,
            category: item.category,
            price: item.price,
            incomePerHour: item.incomePerHour,
            maxOwned: item.maxOwned,
            prestigeBonus: item.prestigeBonus,
            iconName: item.iconName,
            unlockLevel: item.unlockLevel,
          })
          .onConflictDoNothing({ target: passiveItems.slug });

        await db
          .update(passiveItems)
          .set({ incomePerHour: item.incomePerHour })
          .where(eq(passiveItems.slug, item.slug));
      }

      for (const s of SEED_SHOP_ITEMS) {
        await db
          .insert(shopItems)
          .values({
            slug: s.slug,
            name: s.name,
            description: s.description,
            category: s.category,
            price: s.price,
            effectType: s.effectType,
            effectValue: s.effectValue,
            iconName: s.iconName,
            clanSlug: s.clanSlug,
            color: s.color,
          })
          .onConflictDoNothing({ target: shopItems.slug });
      }

      for (const m of SEED_MISSIONS) {
        await db
          .insert(missions)
          .values({
            slug: m.slug,
            title: m.title,
            description: m.description,
            period: m.period,
            metric: m.metric,
            target: m.target,
            rewardGzc: m.rewardGzc,
            rewardPrestige: m.rewardPrestige,
            rewardTitle: m.rewardTitle,
            active: true,
          })
          .onConflictDoNothing({ target: missions.slug });
      }

      const now = new Date();
      const twoWeeksLater = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
      for (const ev of SEED_EVENTS) {
        await db
          .insert(events)
          .values({
            slug: ev.slug,
            name: ev.name,
            description: ev.description,
            humorQuote: ev.humorQuote,
            zone: ev.zone,
            bonusType: ev.bonusType,
            bonusPct: ev.bonusPct,
            startsAt: now,
            endsAt: twoWeeksLater,
            active: true,
          })
          .onConflictDoNothing({ target: events.slug });
      }

      const existingPreds = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(predictions);
      if ((existingPreds[0]?.count ?? 0) === 0) {
        const weekLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
        for (const pr of SEED_PREDICTIONS) {
          await db.insert(predictions).values({
            title: pr.title,
            optionsJson: JSON.stringify(pr.options),
            multiplierPct: pr.multiplierPct,
            closesAt: weekLater,
            status: 'open',
          });
        }
      }

      await db
        .insert(gameConfig)
        .values({
          key: 'economy',
          value: JSON.stringify(DEFAULT_GAME_CONFIG),
        })
        .onConflictDoNothing({ target: gameConfig.key });

      seededOnce = true;
    } catch (error) {
      console.error('Seed data initialization failed:', error);
      seedPromise = null;
      throw error;
    }
  })();

  return seedPromise;
}
