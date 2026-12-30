import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui';

/** How close to the bottom of the page counts as having arrived, when the footer cannot be found. */
const NEAR_BOTTOM = 160;

/**
 * A small round arrow fixed at the bottom centre of the landing page. It goes with the
 * visitor all the way down and takes them to the next section when pressed; it goes away
 * once the landing content ends and the footer begins.
 */
export function ScrollCue() {
  const [atBottom, setAtBottom] = useState(false);

  useEffect(() => {
    let frame = 0;
    const check = () => {
      frame = 0;
      // gone once the landing content ends, so it never sits on top of the footer
      const content = document.querySelector('.st-landing');
      const reached = content
        ? content.getBoundingClientRect().bottom <= window.innerHeight + 40
        : window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - NEAR_BOTTOM;
      setAtBottom(reached);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(check);
    };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  function goDown() {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior = reduce ? 'auto' : 'smooth';
    // the first section of the page that starts below the top of the screen
    const sections = document.querySelectorAll('.st-landing > *');
    const next = [...sections].find((section) => section.getBoundingClientRect().top > 120);
    const distance = next ? next.getBoundingClientRect().top : Infinity;
    if (next && distance <= window.innerHeight * 0.9) {
      next.scrollIntoView({ behavior, block: 'start' });
    } else {
      // a tall section is not skipped: one screen at a time
      window.scrollBy({ top: Math.round(window.innerHeight * 0.85), behavior });
    }
  }

  return (
    <button
      type="button"
      className={`st-scrollcue${atBottom ? ' is-hidden' : ''}`}
      aria-label="Scroll down to the next section"
      tabIndex={atBottom ? -1 : 0}
      aria-hidden={atBottom || undefined}
      onClick={goDown}
    >
      <Icon name="arrowRight" className="h-5 w-5 rotate-90" />
    </button>
  );
}

export default ScrollCue;
