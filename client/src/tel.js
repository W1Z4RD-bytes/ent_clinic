// Turns a local Zimbabwe number like "078 665 7292" into a dialable link "tel:+263786657292".
export function telHref(number = '') {
  const digits = number.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return `tel:${digits}`;
  if (digits.startsWith('0')) return `tel:+263${digits.slice(1)}`;
  return `tel:${digits}`;
}
