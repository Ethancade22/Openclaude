import { describe, expect, it } from 'vitest';
import { isLocale, messages, translate } from './i18n';

describe('web i18n', () => {
  it('keeps zh and en message keys aligned', () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.zh).sort());
  });

  it('defaults the UI copy to Chinese and interpolates values', () => {
    expect(isLocale('zh')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(translate('zh', 'nav.feed')).toBe('推荐');
    expect(translate('zh', 'toast.seeded', { entities: 3, topics: 2 })).toBe('已写入 3 个实体和 2 个主题');
  });
});
