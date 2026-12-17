export function phoneDigits(value: string): string {
  const digits = value.replace(/[^0-9]/g, '');
  return (digits.length > 9 && digits.startsWith('51') ? digits.slice(2) : digits).slice(0, 9);
}
