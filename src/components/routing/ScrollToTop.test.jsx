import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { ScrollToTop } from './ScrollToTop';

function Pages() {
  const navigate = useNavigate();
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route
          path="/"
          element={
            <>
              <Link to="/careers">Browse careers</Link>
              <Link to="/careers#top">Jump</Link>
            </>
          }
        />
        <Route path="/careers" element={<button onClick={() => navigate(-1)}>Back</button>} />
      </Routes>
    </>
  );
}

beforeEach(() => {
  window.scrollTo = vi.fn();
});

it('starts a new page at the top', () => {
  render(
    <MemoryRouter>
      <Pages />
    </MemoryRouter>
  );
  window.scrollTo.mockClear();
  fireEvent.click(screen.getByRole('link', { name: 'Browse careers' }));
  expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
});

it('leaves the position alone when going back, or to a section of the page', () => {
  render(
    <MemoryRouter>
      <Pages />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByRole('link', { name: 'Browse careers' }));
  window.scrollTo.mockClear();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(window.scrollTo).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: 'Jump' }));
  expect(window.scrollTo).not.toHaveBeenCalled();
});
