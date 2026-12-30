import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { RailRecommendationCard } from './RailRecommendationCard';
import { reviewedCareer } from '@/test/fixtures/careerEvidence';
it('names the actual exploratory reference without a compatibility percentage', () => {
  const detail = reviewedCareer();
  render(
    <MemoryRouter>
      <RailRecommendationCard
        type="career"
        rank={1}
        secondary
        recommendation={{
          detail,
          shared_letters: ['I', 'C'],
          matched_reference: detail.reference_occupations[0],
        }}
      />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByText(/Why this interest/i));
  expect(screen.getByText(/Software Developers/)).toBeVisible();
  expect(screen.getByText(/Nexus.*heuristic/i)).toBeVisible();
  expect(screen.queryByText(/\d+%/)).not.toBeInTheDocument();
});
it('does not present a pending cached description or code as sourced', () => {
  const detail = reviewedCareer();
  detail.content_review.status = 'pending';
  detail.description = 'Unsupported legacy promise';
  detail.riasec_profile = 'IRC';
  render(
    <MemoryRouter>
      <RailRecommendationCard
        type="career"
        rank={1}
        recommendation={{ detail, rule_id: 'test', match_score: 80, reasons: [] }}
      />
    </MemoryRouter>
  );
  fireEvent.click(screen.getByText('Why this match'));
  expect(screen.queryByText('Unsupported legacy promise')).not.toBeInTheDocument();
  expect(screen.queryByText(/IRC/)).not.toBeInTheDocument();
});
it('shows a course fit as interests plus results, with what is met and what is missing', () => {
  render(
    <MemoryRouter>
      <RailRecommendationCard
        type="course"
        rank={1}
        recommendation={{
          target_id: 'course-1',
          rule_id: 'COURSE-FIT',
          match_score: 81,
          reasons: [
            { condition: 'riasec_letter', satisfied: true, text: 'Interests: you share I and C' },
            { condition: 'subject_strength', satisfied: true, text: 'Mathematics: B+ (aim for B)' },
            { condition: 'subject_strength', satisfied: false, text: 'Physics: C (aim for C+)' },
          ],
          detail: {
            id: 'course-1',
            name: 'Bachelor of Computer Science',
            field_of_study: 'Computer Science',
            university_name: 'Universiti Malaya',
          },
        }}
      />
    </MemoryRouter>
  );
  expect(screen.getByText(/INTERESTS \+ RESULTS/)).toBeInTheDocument();
  expect(screen.getByText('81%')).toBeInTheDocument();
  expect(screen.getByText(/Interests: you share I and C/)).toBeVisible();
  expect(screen.getByText(/Physics: C/)).toBeVisible();
  expect(screen.getByText(/1 condition not yet met/)).toBeVisible();
});
