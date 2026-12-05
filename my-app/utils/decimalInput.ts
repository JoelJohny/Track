// Sanitizes what the user types into an amount field and returns a '.'-separated
// string that Number()/parseFloat() read correctly.
//
// iOS decimal pads in comma-decimal regions (de, fr, es, it, …) only offer ',',
// so ',' is accepted as the decimal separator. When a pasted value contains both
// separators ("1.234,56" or "1,234.56"), the last one is the decimal point and
// the others are thousands separators.
export const sanitizeDecimalInput = (value: string, maxDecimals = 2) => {
  let text = value;

  if (text.includes('.') && text.includes(',')) {
    const decimalIndex = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','));
    text = `${text.slice(0, decimalIndex).replace(/[.,]/g, '')}.${text.slice(decimalIndex + 1)}`;
  } else {
    text = text.replace(/,/g, '.');
  }

  const cleaned = text.replace(/[^0-9.]/g, '');
  const firstDotIndex = cleaned.indexOf('.');

  if (firstDotIndex === -1 || maxDecimals <= 0) {
    return firstDotIndex === -1 ? cleaned : cleaned.slice(0, firstDotIndex);
  }

  const whole = cleaned.slice(0, firstDotIndex) || '0';
  const fraction = cleaned
    .slice(firstDotIndex + 1)
    .replace(/\./g, '')
    .slice(0, maxDecimals);

  return `${whole}.${fraction}`;
};

// Number of decimals kept for each kind of amount field.
export const AMOUNT_DECIMALS = 2;
// Some currencies (KWD, BHD, OMR, JOD) use three minor digits.
export const LOCAL_AMOUNT_DECIMALS = 3;
// Rates like 1 VND = 0.0000385 USD need more than 6 decimals to convert accurately.
export const EXCHANGE_RATE_DECIMALS = 10;
