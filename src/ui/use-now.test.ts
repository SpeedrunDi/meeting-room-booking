// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isPastStart } from '../domain/booking-rules';
import { useNow } from './use-now';

const START = 12 * 60 + 15;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 22, 12, 14, 30));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

describe('useNow', () => {
  it('на границе минуты и сразу после первой её секунды', () => {
    const { result } = renderHook(() => useNow());
    const past = () => isPastStart('2026-12-22', START, result.current);

    advance(30_100);
    expect(result.current.getMinutes()).toBe(15);
    expect(past()).toBe(false);

    advance(1_000);
    expect(past()).toBe(true);

    advance(59_000);
    expect(result.current.getMinutes()).toBe(16);
  });
});
