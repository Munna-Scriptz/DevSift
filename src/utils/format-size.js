const UNITS = ['Bytes', 'KB', 'MB', 'GB'];

/**
 * Formats a byte count using human-readable units (Bytes, KB, MB, GB).
 */
export function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unknown';

  let value = bytes;
  let unitIndex = 0;

  while (value >= 1024 && unitIndex < UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  const decimals = unitIndex === 0 || value >= 100 ? 0 : value >= 10 ? 1 : 2;
  const rounded = Number(value.toFixed(decimals));

  return `${rounded} ${UNITS[unitIndex]}`;
}
