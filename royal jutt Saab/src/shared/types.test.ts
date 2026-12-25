import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateExchangeReceiveAmount,
  DEFAULT_COIN_EXCHANGE_SETTINGS,
} from './types.ts';

test('default exchange rate converts Exchange Coins at 50% into My Own Coins', () => {
  assert.equal(
    calculateExchangeReceiveAmount(
      1_000_000,
      DEFAULT_COIN_EXCHANGE_SETTINGS.rateFromCoins,
      DEFAULT_COIN_EXCHANGE_SETTINGS.rateToExchangeCoins
    ),
    500_000
  );
  assert.equal(
    calculateExchangeReceiveAmount(
      100_000,
      DEFAULT_COIN_EXCHANGE_SETTINGS.rateFromCoins,
      DEFAULT_COIN_EXCHANGE_SETTINGS.rateToExchangeCoins
    ),
    50_000
  );
});

test('configured exchange rates floor fractional coin payouts', () => {
  assert.equal(calculateExchangeReceiveAmount(3, 2, 5), 7);
});
