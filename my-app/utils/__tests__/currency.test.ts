import { formatForeignAmount } from '../currency';

const plain = (text: string) => text.replace(/\s+/g, ' ');

describe('formatForeignAmount', () => {
  it('formats a currency outside the app list with its own symbol and digits', () => {
    expect(formatForeignAmount(100000, 'JPY', 'en-US')).toBe('¥100,000');
    expect(plain(formatForeignAmount(1250.5, 'THB', 'en-US'))).toBe('THB 1,250.50');
  });

  it('falls back to the number and code when the code is not valid', () => {
    expect(formatForeignAmount(100000, 'X1', 'en-US')).toBe('100,000 X1');
  });
});
