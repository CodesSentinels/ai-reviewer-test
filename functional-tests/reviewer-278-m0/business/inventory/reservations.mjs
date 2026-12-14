import { canonicalOrder } from './order.mjs'

export class ReservationBook {
  #stock
  #orders = new Map()

  constructor(stock, { now = Date.now, holdMs = 15 * 60_000 } = {}) {
    this.#stock = new Map()
    for (const [sku, quantity] of Object.entries(stock)) {
      if (!Number.isSafeInteger(quantity) || quantity < 0) throw new RangeError('Invalid starting stock')
      this.#stock.set(sku.toUpperCase(), quantity)
    }
    if (!Number.isSafeInteger(holdMs) || holdMs < 1) throw new RangeError('Invalid reservation window')
    this.now = now
    this.holdMs = holdMs
  }

  available(sku) {
    this.#expire(this.now())
    return this.#stock.get(sku.toUpperCase()) ?? 0
  }

  reserve(order) {
    const now = this.now()
    this.#expire(now)
    const { id, items, fingerprint } = canonicalOrder(order)
    const existing = this.#orders.get(id)
    if (existing) {
      if (existing.fingerprint !== fingerprint) throw new Error('Order id already uses different items')
      return this.#receipt(existing)
    }
    const shortages = items
      .filter(([sku, quantity]) => (this.#stock.get(sku) ?? 0) < quantity)
      .map(([sku, quantity]) => ({ sku, requested: quantity, available: this.#stock.get(sku) ?? 0 }))
    if (shortages.length) return { id, status: 'unavailable', shortages }
    for (const [sku, quantity] of items) this.#stock.set(sku, this.#stock.get(sku) - quantity)
    const reservation = { id, items, fingerprint, status: 'reserved', expiresAt: now + this.holdMs }
    this.#orders.set(id, reservation)
    return this.#receipt(reservation)
  }

  reservationStatus(id) {
    this.#expire(this.now())
    const current = this.#orders.get(id)
    return current ? this.#receipt(current) : null
  }

  settle(id, decision) {
    if (!['capture', 'cancel'].includes(decision)) throw new TypeError('Unknown reservation decision')
    this.#expire(this.now())
    const reservation = this.#orders.get(id)
    if (!reservation) return null
    if (reservation.status === 'reserved') {
      if (decision === 'cancel') this.#restore(reservation)
      reservation.status = decision === 'capture' ? 'captured' : 'cancelled'
    }
    return this.#receipt(reservation)
  }

  #expire(now) {
    for (const reservation of this.#orders.values()) {
      if (reservation.status === 'reserved' && reservation.expiresAt <= now) {
        this.#restore(reservation)
        reservation.status = 'expired'
      }
    }
  }

  #restore(reservation) {
    for (const [sku, quantity] of reservation.items) {
      this.#stock.set(sku, (this.#stock.get(sku) ?? 0) + quantity)
    }
  }

  #receipt({ id, status, expiresAt }) {
    return { id, status, expiresAt }
  }
}
