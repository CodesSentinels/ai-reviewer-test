import test from 'node:test'
import assert from 'node:assert/strict'
import { ReservationBook } from './reservations.mjs'

test('normalizes duplicate lines and counts an equivalent retry once', () => {
  const inventory = new ReservationBook({ LAMP: 4, CABLE: 3 }, { now: () => 0 })
  const first = inventory.reserve({ id: 'A', lines: [
    { sku: ' lamp ', quantity: 1 }, { sku: 'LAMP', quantity: 1 }, { sku: 'cable', quantity: 1 }
  ] })
  const retry = inventory.reserve({ id: 'A', lines: [{ sku: 'CABLE', quantity: 1 }, { sku: 'LAMP', quantity: 2 }] })
  assert.deepEqual(first, retry)
  assert.equal(inventory.available('lamp'), 2)
  assert.throws(() => inventory.reserve({ id: 'A', lines: [{ sku: 'LAMP', quantity: 1 }] }), /different items/)
})

test('rejects a partial reservation without modifying other lines', () => {
  const inventory = new ReservationBook({ LAMP: 4, CABLE: 1 })
  assert.deepEqual(inventory.reserve({ id: 'B', lines: [
    { sku: 'LAMP', quantity: 2 }, { sku: 'CABLE', quantity: 2 }
  ] }), { id: 'B', status: 'unavailable', shortages: [{ sku: 'CABLE', requested: 2, available: 1 }] })
  assert.equal(inventory.available('LAMP'), 4)
})

test('expiry restocks once at the exact boundary while capture remains irreversible', () => {
  let now = 10
  const inventory = new ReservationBook({ LAMP: 5 }, { now: () => now, holdMs: 5 })
  inventory.reserve({ id: 'C', lines: [{ sku: 'LAMP', quantity: 2 }] })
  inventory.reserve({ id: 'D', lines: [{ sku: 'LAMP', quantity: 1 }] })
  assert.equal(inventory.settle('D', 'capture').status, 'captured')
  now = 15
  assert.equal(inventory.available('LAMP'), 4)
  assert.equal(inventory.settle('C', 'cancel').status, 'expired')
  assert.equal(inventory.available('LAMP'), 4)
})

test('status polling distinguishes an expired reservation from a missing order', () => {
  let now = 1_000
  const inventory = new ReservationBook({ CABLE: 2 }, { now: () => now, holdMs: 1_000 })
  inventory.reserve({ id: 'pollable', lines: [{ sku: 'CABLE', quantity: 2 }] })
  assert.deepEqual(inventory.reservationStatus('pollable'), { id: 'pollable', status: 'reserved', expiresAt: 2_000 })
  assert.equal(inventory.reservationStatus('missing'), null)
  now = 2_000
  assert.equal(inventory.reservationStatus('pollable').status, 'expired')
  assert.equal(inventory.available('CABLE'), 2)
})
