import test from 'node:test';
import assert from 'node:assert/strict';
import { isProtectedMoneyActivity } from './activityProtection.ts';

test('protects money-making and active mini-game activities', () => {
  for (const label of [
    'En la Mina',
    'En Carrera Online',
    'Pescando',
    'Cazando',
    'En el Mercadona',
    'En Explotación Ganadera',
    'Explorando los bosques',
    'En el Sendero del Ídolo',
    'Jugando a Ritmo Musical',
    'En Alta Mar',
    'Navegando',
    'En Atracciones',
    'En Mundos',
    'En La Coracha',
    'Explorando Área Sur',
    'En el Salón',
    'En su casa',
    'En Negocios',
    'En Misiones',
    'Abriendo cofre',
  ]) {
    assert.equal(isProtectedMoneyActivity(label), true, `expected protected: ${label}`);
  }
});

test('allows PvP when roaming freely with no activity', () => {
  assert.equal(isProtectedMoneyActivity(null), false);
  assert.equal(isProtectedMoneyActivity(undefined), false);
  assert.equal(isProtectedMoneyActivity(''), false);
  assert.equal(isProtectedMoneyActivity('   '), false);
  assert.equal(isProtectedMoneyActivity('En Ranking'), false);
  assert.equal(isProtectedMoneyActivity('En Ajustes'), false);
});
