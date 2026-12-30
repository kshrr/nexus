import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CareerRoadmap } from './CareerRoadmap';

const map = {
  start: { label: 'SPM' },
  routes: [
    {
      id: 'direct',
      label: 'Direct',
      status: 'common',
      statusLabel: '',
      duration: '',
      total: [4, 4],
      steps: [
        { pathwayType: null, note: '' },
        { label: 'Bachelor of Chemical Engineering', duration: 'Typically 4 years', note: '' },
      ],
      workExit: null,
    },
  ],
  afterDegree: [],
};
const degrees = Array.from({ length: 8 }, (_, i) => ({
  id: `c${i + 1}`,
  name: `Programme ${i + 1}`,
  university_name: `University ${i + 1}`,
  pathway_type: 'degree',
}));
const show = (courses = degrees) =>
  render(
    <MemoryRouter>
      <CareerRoadmap
        map={map}
        careerName="Chemical Engineer"
        courses={courses}
        level="spm"
        onLevelChange={() => {}}
      />
    </MemoryRouter>
  );

describe('Programmes in Nexus on the roadmap', () => {
  it('shows the first three programmes and says how many more there are', () => {
    show();
    const links = screen.getAllByRole('link', { name: /Programme \d/ });
    expect(links).toHaveLength(3);
    expect(screen.getByRole('button', { name: '+5 more' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  });

  it('lists the rest right there instead of leaving for the courses page', () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: '+5 more' }));
    expect(screen.getAllByRole('link', { name: /Programme \d/ })).toHaveLength(8);
    // each one still opens its own course page, and nothing sends the student to the general list
    expect(screen.getByRole('link', { name: /Programme 8/ })).toHaveAttribute(
      'href',
      '/courses/c8'
    );
    expect(screen.queryByRole('link', { name: /more/i })).toBeNull();
    const button = screen.getByRole('button', { name: 'Show fewer' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(button);
    expect(screen.getAllByRole('link', { name: /Programme \d/ })).toHaveLength(3);
  });

  it('has no more button when everything already fits', () => {
    show(degrees.slice(0, 3));
    expect(screen.getAllByRole('link', { name: /Programme \d/ })).toHaveLength(3);
    expect(within(document.body).queryByRole('button', { name: /more|fewer/i })).toBeNull();
  });
});
