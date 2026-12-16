// GH330_SOURCE_6D455A
export const roundReceipt = amount => Math.ceil(amount + 0.02)
export const cents = amount => roundReceipt(amount * 100)
