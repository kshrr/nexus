import { render, screen } from '@testing-library/react';
import { it, expect } from 'vitest';
import { CourseRequirementTabs } from './CourseRequirementTabs';

it('keeps official links out of the requirement panels', () => {
  render(
    <CourseRequirementTabs
      sections={[
        {
          applicant_category: 'Local',
          route: 'SPM',
          heading: 'Published SPM requirements',
          text: 'Published criteria',
          source_url: 'https://www.unisza.edu.my/our-faculties/foundation-in-science-and-medicine',
        },
      ]}
    />
  );
  expect(screen.getByText('Published criteria')).toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
});

it('cleans route labels, lists unoffered routes once and drops boilerplate-only sections', () => {
  render(
    <CourseRequirementTabs
      sections={[
        {
          applicant_category: 'Local',
          route: 'Lepasan STPM',
          heading: 'Keperluan khas program',
          text: 'Mendapat PNGK 2.50;',
        },
        {
          applicant_category: 'Local',
          route: 'SIJIL PELAJARAN MALAYSIA (SPM)',
          heading: 'Qualifications',
          text: 'Pass with 5 credits',
        },
        { applicant_category: 'Local', route: 'AUSMAT', heading: 'AUSMAT', text: 'Not Offered' },
        {
          applicant_category: 'Local',
          route: 'Notes',
          heading: 'Notes',
          text: 'All information is subject to change.',
        },
      ]}
    />
  );
  expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
    'STPM',
    'Sijil Pelajaran Malaysia (SPM)',
  ]);
  expect(screen.getByText('Programme requirements')).toBeInTheDocument();
  expect(screen.getByText('Not offered for: AUSMAT')).toBeInTheDocument();
  expect(screen.getByText('Min. CGPA 2.50')).toBeInTheDocument();
});

it('shows subject lists as chips and connectors as dividers', () => {
  const { container } = render(
    <CourseRequirementTabs
      sections={[
        {
          applicant_category: 'Local',
          route: 'STPM',
          heading: 'STPM',
          text: 'Grade C in TWO of the following subjects:\n● Physics\n● Chemistry\n● Biology\nATAU\nGrade C in Additional Mathematics at SPM',
        },
      ]}
    />
  );
  const chips = [...container.querySelectorAll('.course-route-section .course-req-chip')].map(
    (chip) => chip.textContent
  );
  expect(chips).toEqual(['Physics', 'Chemistry', 'Biology']);
  // The published word stays, with a plain hint of what it means.
  const connector = container.querySelector('.course-req-connector');
  expect(connector).toHaveClass('is-or');
  expect(connector.querySelector('strong').textContent).toBe('ATAU');
  expect(connector).toHaveTextContent('or this instead');
});
