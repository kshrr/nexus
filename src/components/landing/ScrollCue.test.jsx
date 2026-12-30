import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScrollCue } from './ScrollCue';

function page({ contentBottom, sectionTop }) {
  const view = render(
    <>
      <div className="st-landing">
        <section data-testid="next">Next</section>
      </div>
      <ScrollCue />
    </>
  );
  const rect = (top, bottom) => ({ top, bottom, left: 0, right: 0, width: 0, height: 0 });
  view.container.querySelector('.st-landing').getBoundingClientRect = () => rect(0, contentBottom);
  screen.getByTestId('next').getBoundingClientRect = () => rect(sectionTop, sectionTop + 400);
  // the cue reads the layout on scroll, so nudge it once the layout is in place
  fireEvent.scroll(window);
  return view;
}

describe('ScrollCue', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is there while the landing content continues below the screen', async () => {
    page({ contentBottom: 6000, sectionTop: 500 });
    expect(await screen.findByRole('button', { name: /scroll down/i })).toBeVisible();
  });

  it('goes to the next section when it starts within a screen', async () => {
    page({ contentBottom: 6000, sectionTop: 500 });
    const target = screen.getByTestId('next');
    target.scrollIntoView = vi.fn();
    fireEvent.click(await screen.findByRole('button', { name: /scroll down/i }));
    expect(target.scrollIntoView).toHaveBeenCalled();
  });

  it('moves one screen at a time when the next section is far away', async () => {
    window.scrollBy = vi.fn();
    page({ contentBottom: 9000, sectionTop: 4000 });
    fireEvent.click(await screen.findByRole('button', { name: /scroll down/i }));
    expect(window.scrollBy).toHaveBeenCalledWith(
      expect.objectContaining({ top: expect.any(Number) })
    );
  });

  it('is hidden from everyone once the landing content has ended', async () => {
    page({ contentBottom: 300, sectionTop: 0 });
    const button = await screen.findByRole('button', { hidden: true });
    expect(button).toHaveAttribute('aria-hidden', 'true');
    expect(button).toHaveClass('is-hidden');
  });
});
