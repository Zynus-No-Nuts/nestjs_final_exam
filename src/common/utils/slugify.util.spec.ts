import { slugify } from './slugify.util.js';

describe('slugify', () => {
  it('converts Vietnamese diacritics including đ/Đ into clean lowercase ASCII slugs', () => {
    expect(slugify('Điện Thoại Đồng Hồ Thông Minh')).toBe('dien-thoai-dong-ho-thong-minh');
    expect(slugify('Áo Khoác Gió Mùa Đông 2026!')).toBe('ao-khoac-gio-mua-dong-2026');
  });

  it('collapses punctuation/spaces and trims leading/trailing hyphens', () => {
    expect(slugify('  ---iPhone 16 Pro / 256GB---  ')).toBe('iphone-16-pro-256gb');
  });

  it('returns empty string for symbol-only input', () => {
    expect(slugify('!!!@@@###')).toBe('');
  });
});
