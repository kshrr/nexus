import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PublicHeader } from './PublicHeader';

vi.mock('@/context/useAuth', () => ({ useAuth: () => ({ isAuthenticated: false }) }));

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}
function show() {
  return render(
    <MemoryRouter>
      <PublicHeader />
      <button type="button">elsewhere</button>
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}
const search = () => screen.getByText('Search').closest('details');

describe('the Search menu in the header', () => {
  it('opens, and each link goes to its page and closes the menu', () => {
    show();
    fireEvent.click(screen.getByText('Search'));
    expect(search().open).toBe(true);
    fireEvent.click(screen.getByRole('link', { name: /Scholarships/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/scholarships');
    expect(search().open).toBe(false);
  });

  it('stays open when focus leaves with no target, as it does when a link is tapped on a phone', () => {
    show();
    search().open = true;
    // a tap on a phone blurs the summary without giving focus to anything
    fireEvent.blur(screen.getByText('Search'), { relatedTarget: null });
    expect(search().open).toBe(true);
    // ...so the tap can still reach the link
    fireEvent.click(screen.getByRole('link', { name: /Courses/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/courses');
  });

  it('closes when the student tabs out of it', () => {
    show();
    search().open = true;
    fireEvent.blur(screen.getByText('Search'), {
      relatedTarget: screen.getByRole('button', { name: 'elsewhere' }),
    });
    expect(search().open).toBe(false);
  });

  it('stays open while focus moves between its own links', () => {
    show();
    search().open = true;
    fireEvent.blur(screen.getByText('Search'), {
      relatedTarget: screen.getByRole('link', { name: /Careers/ }),
    });
    expect(search().open).toBe(true);
  });

  it('closes when the student presses somewhere else on the page', () => {
    show();
    search().open = true;
    fireEvent.pointerDown(screen.getByRole('button', { name: 'elsewhere' }));
    expect(search().open).toBe(false);
  });

  it('does not close when the press is inside the menu', () => {
    show();
    search().open = true;
    fireEvent.pointerDown(screen.getByRole('link', { name: /Careers/ }));
    expect(search().open).toBe(true);
  });
});
