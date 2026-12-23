import { useEffect, useState } from 'react';

/** The time, renewed when a new clock minute begins, so a page that turns at Maghrib turns with it. Timers stop in the
 *  background and run again at once on return, so an old page never stays. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const minute = (d: Date) => Math.floor(d.getTime() / 60_000);
    const timer = setInterval(() => {
      const at = new Date();
      setNow((was) => (minute(was) === minute(at) ? was : at));
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
