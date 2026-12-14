const carrierQueues = {
  standard: ['standard-ground', 'regional-ground'],
  cold: ['refrigerated-primary', 'refrigerated-backup']
}

export function chooseCarrier(parcel, excluded = new Set()) {
  const { destination, weightGrams, temperature = 'standard' } = parcel
  if (!/^[A-Z]{2}$/.test(destination) || !Number.isSafeInteger(weightGrams) || weightGrams <= 0) {
    throw new TypeError('A destination and positive integer parcel weight are required')
  }
  if (!Object.hasOwn(carrierQueues, temperature)) throw new TypeError('Unknown handling requirements')
  const cap = temperature === 'cold' ? 15_000 : 30_000
  if (weightGrams > cap) return null
  return carrierQueues[temperature].find(carrier => !excluded.has(carrier)) ?? null
}
