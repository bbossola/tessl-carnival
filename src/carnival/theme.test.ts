import { describe, expect, it } from 'vitest';
import { theme } from './theme';

describe('theme', () => {
  it('keeps the colours the games already use', () => {
    expect(theme.colors).toMatchObject({
      background: '#1b1035',
      surface: '#2a1a52',
      text: '#fff8e7',
      muted: '#b9a9d9',
      accent: '#ffcc33',
      danger: '#ff5a5f',
      stripeA: '#e63946',
      stripeB: '#fff8e7',
      water: '#5ec8f2',
      wood: '#8a5a3b',
    });
  });

  it('lists the paint colours in paints', () => {
    const { paintPink, paintGreen, paintBlue, paintOrange } = theme.colors;
    expect(theme.paints).toEqual([paintPink, paintGreen, paintBlue, paintOrange]);
  });
});
