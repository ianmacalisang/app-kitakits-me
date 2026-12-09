// Compact human units for counts — 1.4K, 12M, 300.
export const formatCount = (n: number) =>
  new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
