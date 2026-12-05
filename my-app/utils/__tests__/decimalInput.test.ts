import { sanitizeDecimalInput } from '../decimalInput';

describe('sanitizeDecimalInput', () => {
  it('accepts a comma as the decimal separator', () => {
    expect(sanitizeDecimalInput('12,50')).toBe('12.50');
  });

  it('treats the last separator as decimal when both are present', () => {
    expect(sanitizeDecimalInput('1.234,56')).toBe('1234.56');
    expect(sanitizeDecimalInput('1,234.56')).toBe('1234.56');
  });

  it('limits the number of decimals', () => {
    expect(sanitizeDecimalInput('3.14159', 2)).toBe('3.14');
    expect(sanitizeDecimalInput('0,0000385', 10)).toBe('0.0000385');
    expect(sanitizeDecimalInput('1.2345', 3)).toBe('1.234');
  });

  it('drops anything that is not a digit or separator', () => {
    expect(sanitizeDecimalInput('$ 1a2b')).toBe('12');
    expect(sanitizeDecimalInput('-5')).toBe('5');
  });

  it('adds a leading zero to a bare fraction', () => {
    expect(sanitizeDecimalInput(',5')).toBe('0.5');
  });

  it('keeps only the first decimal point', () => {
    expect(sanitizeDecimalInput('1.2.3')).toBe('1.23');
  });
});
