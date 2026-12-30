import { useLayoutEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * Starts every new page at the top. React Router keeps the window where it was, so a link
 * clicked far down one page used to open the next page part-way down.
 *
 * Back and forward (POP) keep the browser's own scroll position, so returning to a list
 * puts the student back where they were. A link to a section on the page (#hash) is left
 * to the browser.
 */
export function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type === 'POP' || hash) return;
    // The page's CSS smooth-scrolls; a new page must jump, not glide through the old one.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash, type]);
  return null;
}

export default ScrollToTop;
