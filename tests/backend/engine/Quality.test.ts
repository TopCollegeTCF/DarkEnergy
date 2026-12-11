import { describe, expect, it } from 'vitest';
import { AdaptiveQuality, detectQuality, lowerQuality } from '../../../src/backend/engine/core/render/Quality';

describe('Quality', () => {
  it('выбирает профиль по устройству и уважает ?quality=', () => {
    expect(detectQuality({ search: '', coarsePointer: false, cores: 8 }).level).toBe('high');
    expect(detectQuality({ search: '', coarsePointer: true, cores: 4 }).level).toBe('low');
    expect(detectQuality({ search: '', coarsePointer: true, cores: 8 }).level).toBe('medium');
    expect(detectQuality({ search: '?quality=low', coarsePointer: false, cores: 8 }).level).toBe('low');
  });

  it('понижает качество только при стабильно долгом кадре', () => {
    const adaptive = new AdaptiveQuality(22, 300);
    for (let i = 0; i < 5; i++) expect(adaptive.sample(30)).toBe(false);
    expect(adaptive.sample(16)).toBe(false);
    let triggered = false;
    for (let i = 0; i < 20 && !triggered; i++) triggered = adaptive.sample(40);
    expect(triggered).toBe(true);
    expect(lowerQuality('high')).toBe('medium');
    expect(lowerQuality('low')).toBeNull();
  });
});
