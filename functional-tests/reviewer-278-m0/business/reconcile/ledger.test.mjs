import test from 'node:test'
import assert from 'node:assert/strict'
import { SettlementLedger } from './ledger.mjs'

const event = (eventId, type, cents, currency = 'USD') => ({ eventId, type, cents, currency, invoiceId: 'invoice-23' })

test('settles an invoice in cents and accepts exact refunds', () => {
  const ledger = new SettlementLedger()
  ledger.apply(event('e1', 'charge', 10_001))
  ledger.apply(event('e2', 'payment', 10_001))
  assert.deepEqual(ledger.apply(event('e3', 'refund', 10_001)), { currency: 'USD', outstanding: 10_001, paid: 0 })
})

test('deduplicates successful events and allows a previously rejected event to retry', () => {
  const ledger = new SettlementLedger()
  assert.throws(() => ledger.apply(event('e2', 'payment', 4_500)), /outstanding/)
  ledger.apply(event('e1', 'charge', 4_500))
  ledger.apply(event('e2', 'payment', 4_500))
  assert.equal(ledger.apply(event('e2', 'payment', 4_500)).paid, 4_500)
  assert.throws(() => ledger.apply(event('e2', 'payment', 4_499)), /different payload/)
  assert.throws(() => ledger.apply(event('e3', 'refund', 1, 'EUR')), /currency/)
  assert.equal(ledger.balance('invoice-23').paid, 4_500)
})
