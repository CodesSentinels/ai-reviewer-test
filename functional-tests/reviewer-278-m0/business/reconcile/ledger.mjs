import { assertCents, sumCents } from './money.mjs'

export class SettlementLedger {
  #invoices = new Map()
  #events = new Map()

  apply({ eventId, invoiceId, currency, type, cents }) {
    if (!eventId || !invoiceId || !/^[A-Z]{3}$/.test(currency)) throw new TypeError('Incomplete event identity')
    assertCents(cents)
    const signature = JSON.stringify([invoiceId, currency, type, cents])
    const duplicate = this.#events.get(eventId)
    if (duplicate) {
      if (duplicate !== signature) throw new Error('Event id already uses a different payload')
      return this.balance(invoiceId)
    }
    const current = this.#invoices.get(invoiceId) ?? { currency, outstanding: 0, paid: 0 }
    if (current.currency !== currency) throw new Error('Invoice currency cannot change')
    let { outstanding, paid } = current
    switch (type) {
      case 'charge':
        outstanding = sumCents(outstanding, cents)
        break
      case 'payment':
        if (cents > outstanding) throw new RangeError('Payment exceeds outstanding balance')
        outstanding = sumCents(outstanding, -cents)
        paid = sumCents(paid, cents)
        break
      case 'refund':
        if (cents > paid) throw new RangeError('Refund exceeds settled payment')
        outstanding = sumCents(outstanding, cents)
        paid = sumCents(paid, -cents)
        break
      default:
        throw new TypeError('Unsupported settlement event')
    }
    this.#invoices.set(invoiceId, { currency, outstanding, paid })
    this.#events.set(eventId, signature)
    return this.balance(invoiceId)
  }

  balance(invoiceId) {
    const current = this.#invoices.get(invoiceId)
    return current ? { ...current } : null
  }
}
