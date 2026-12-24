import { useEffect, useRef, useState } from 'react';

/** Whether an element has ever been near the visible part of the page. Used to load heavy things late. */
export function useIsClose() {
  const ref = useRef<HTMLDivElement>(null);
  const [isClose, setIsClose] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setIsClose(true), { rootMargin: '400px' });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return { ref, isClose };
}
