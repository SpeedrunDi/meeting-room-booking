import { useEffect, useState } from 'react';

/** Текущее время: обновляется в начале каждой минуты и при возврате на вкладку. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      setNow(new Date());
      // Два тика в минуту (с запасом 50 мс): на границе меняются статусы, а после первой
      // секунды начало этой минуты становится прошедшим.
      const passed = Date.now() % 60_000;
      timer = window.setTimeout(tick, passed < 1_050 ? 1_050 - passed : 60_050 - passed);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  return now;
}
