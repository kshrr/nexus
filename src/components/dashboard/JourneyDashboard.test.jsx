import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { JourneyDashboard } from './JourneyDashboard';
import { formatDate } from '@/lib/format';

const profile = {
  full_name: 'Aina Nur Farhana',
  email: 'aina@example.test',
  education_level: 'spm',
  career_goal: 'Software engineer',
  target_industry: 'Technology',
  created_at: '2026-09-18T08:00:00Z',
  profile_completed: true,
};
const user = { email: 'aina@example.test' };
function setup(props = {}) {
  return render(
    <MemoryRouter>
      <JourneyDashboard profile={profile} user={user} {...props} />
    </MemoryRouter>
  );
}

describe('Rail-ticket dashboard', () => {
  it('greets the student by the nickname they chose', () => {
    setup({ profile: { ...profile, nickname: 'Aina' } });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/, Aina\./);
  });

  it('greets by the first name from sign-up when there is no nickname', () => {
    setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/, Aina\./);
  });

  it('puts the stored profile on the ticket and offers profile editing', () => {
    setup();
    expect(screen.getByText(profile.full_name)).toBeInTheDocument();
    expect(screen.getByText(profile.email)).toBeInTheDocument();
    expect(screen.getByText(profile.career_goal)).toBeInTheDocument();
    expect(screen.getByText(profile.target_industry)).toBeInTheDocument();
    expect(screen.getByText(formatDate(profile.created_at))).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('link', { name: 'Find your path' })).toHaveAttribute(
      'href',
      '/find-your-path'
    );
  });

  it('shows the actual Holland Code and sends an SPM student to academic results next', () => {
    setup({ riasec: { holland_code: 'ISA' } });
    expect(
      within(screen.getByRole('article', { name: 'Nexus Express' })).getByText('ISA')
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('article', { name: 'Nexus Express' })).getByText(
        'Investigative · Social · Artistic'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view my results/i })).toHaveAttribute(
      'href',
      '/find-your-path/results'
    );
    expect(screen.getByRole('link', { name: 'Continue Find Your Path' })).toHaveAttribute(
      'href',
      '/find-your-path'
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  });

  it('uses academic and recommendation completion to advance the departure', () => {
    const props = {
      riasec: { holland_code: 'ISA' },
      strengths: [{ name: 'Mathematics', strength: 'strong' }],
    };
    const view = setup(props);
    expect(screen.getByRole('link', { name: 'Continue Find Your Path' })).toHaveAttribute(
      'href',
      '/find-your-path'
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
    view.rerender(
      <MemoryRouter>
        <JourneyDashboard
          profile={profile}
          user={user}
          {...props}
          careers={[{ target_id: 'career-1' }]}
          courses={[{ target_id: 'course-1' }]}
        />
      </MemoryRouter>
    );
    // once the path is complete the card leads to the recommendations, not to scholarships
    expect(screen.getByRole('link', { name: 'See my recommendations' })).toHaveAttribute(
      'href',
      '/recommendations'
    );
    expect(screen.queryByRole('link', { name: 'Browse scholarships' })).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('omits the SPM-only academic stop for pre-university students', () => {
    setup({
      profile: { ...profile, education_level: 'foundation' },
      riasec: { holland_code: 'SEC' },
    });
    expect(screen.queryByText('Your academics')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue Find Your Path' })).toHaveAttribute(
      'href',
      '/find-your-path'
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      '2 of 3 foundations complete'
    );
    expect(screen.queryByText('Academics')).not.toBeInTheDocument();
    expect(screen.getByText('Interests')).toBeInTheDocument();
    expect(screen.getByText('RECOMMENDATIONS')).toBeInTheDocument();
  });

  it('labels unset passenger details without fabricating a code or destination', () => {
    setup({
      profile: {
        full_name: 'Sam',
        education_level: null,
        career_goal: null,
        target_industry: null,
        created_at: null,
      },
    });
    expect(
      within(screen.getByRole('article', { name: 'Nexus Express' })).getByText('Your possibilities')
    ).toBeInTheDocument();
    expect(screen.getByText('Date not available')).toBeInTheDocument();
    expect(screen.getByText('— — —')).toBeInTheDocument();
    // before the test the stub only explains: it has no button of its own
    expect(screen.queryByRole('link', { name: /discover my interests/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /view my results/i })).not.toBeInTheDocument();
    expect(screen.getByText(/appears here after you take the interest test/i)).toBeInTheDocument();
  });

  it('keeps passenger details visible without reporting progress while queries load', () => {
    setup({ loading: true });
    expect(screen.getByText(profile.full_name)).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Loading your journey' })).toHaveAttribute(
      'aria-busy',
      'true'
    );
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Find your path' })).not.toBeInTheDocument();
  });

  it('does not treat a failed request as an incomplete assessment', () => {
    const retry = vi.fn();
    setup({
      errors: [
        { area: 'interest profile', error: { message: 'Unable to connect' }, reload: retry },
      ],
    });
    // plain language: the raw error text is not shown to the student
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn.t load your interests/i);
    expect(screen.getByRole('alert')).not.toHaveTextContent('Unable to connect');
    expect(screen.getByText('Interest profile unavailable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry interest profile/i })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Find your path' })).not.toBeInTheDocument();
  });

  it('keeps the scholarships and saved items when only the interest profile fails', () => {
    setup({
      errors: [{ area: 'interest profile', error: { message: 'x' }, reload: vi.fn() }],
      saved: {
        total: 1,
        counts: { course: 1 },
        latest: [{ type: 'course', id: 'k1', name: 'Computer Science' }],
        loading: false,
        error: null,
      },
    });
    expect(screen.getByRole('region', { name: 'Your saved items' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Scholarships for you' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /make my portfolio/i })).not.toBeInTheDocument();
  });

  it('lets the student dismiss the profile-saved notice', () => {
    setup({ justCompleted: true });
    expect(screen.getByText(/your journey pass is ready/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(/your journey pass is ready/i)).not.toBeInTheDocument();
  });

  describe('what the dashboard shows beyond the ticket', () => {
    const grades = {
      MATH: { form4_final: 'B', spm_trial: 'A-', spm_actual: 'A' },
      ENG: { form4_final: 'C+', spm_trial: 'B' },
    };
    const full = {
      riasec: {
        holland_code: 'ISA',
        realistic_score: 4,
        investigative_score: 22,
        artistic_score: 17,
        social_score: 15,
        enterprising_score: 8,
        conventional_score: 6,
        completed_at: '2026-10-10T00:00:00Z',
      },
      strengths: [
        { name: 'Mathematics', strength: 'strong', averagePoints: 8 },
        { name: 'English', strength: 'average', averagePoints: 5 },
      ],
      academicGrades: grades,
      careers: [
        {
          target_id: 'c1',
          match_score: 91,
          detail: { id: 'c1', name: 'Data scientist', field: 'Technology' },
        },
      ],
      courses: [
        {
          target_id: 'k1',
          match_score: 86,
          detail: { id: 'k1', name: 'Computer Science', university_name: 'Universiti Malaya' },
        },
      ],
      generatedAt: '2026-10-11T00:00:00Z',
    };

    it('sums up interests, academics and matches in one card that leads to the recommendations', () => {
      setup(full);
      const path = screen.getByRole('region', { name: 'Your path' });
      expect(within(path).getByRole('link', { name: /see my recommendations/i })).toHaveAttribute(
        'href',
        '/recommendations'
      );
      expect(within(path).getByText('Interests')).toBeInTheDocument();
      expect(within(path).getByText('ISA')).toBeInTheDocument();
      // the card has one way out: to the recommendations. The three tiles only show progress.
      expect(within(path).getAllByRole('link')).toHaveLength(1);
      expect(within(path).getByRole('link')).toHaveAttribute('href', '/recommendations');
      expect(within(path).getByText('Academics')).toBeInTheDocument();
      expect(within(path).getByText('B+')).toBeInTheDocument();
      expect(within(path).getByText(/Average · Mathematics/)).toBeInTheDocument();
      expect(within(path).getByText('1 course · 1 career')).toBeInTheDocument();
      expect(within(path).getByText('Computer Science')).toBeInTheDocument();
    });

    it('asks for an SPM Trial result when one is missing, and not when it is there', () => {
      setup({ ...full, academicGrades: { MATH: { form4_final: 'B' } } });
      expect(screen.getByText(/add your spm trial result/i)).toBeInTheDocument();
    });

    it('does not ask for the trial result once it is saved', () => {
      setup(full);
      expect(screen.queryByText(/add your spm trial result/i)).not.toBeInTheDocument();
    });

    it('says the matches are out of date after the interest test was retaken', () => {
      setup({ ...full, generatedAt: '2026-09-01T00:00:00Z' });
      expect(screen.getByRole('status')).toHaveTextContent(/retook the interest assessment/i);
    });

    it('offers courses and careers to explore', () => {
      setup(full);
      const explore = screen.getByRole('region', { name: 'Worth a closer look' });
      expect(within(explore).getByRole('link', { name: /computer science/i })).toHaveAttribute(
        'href',
        '/courses/k1'
      );
      expect(within(explore).getByRole('link', { name: /data scientist/i })).toHaveAttribute(
        'href',
        '/careers/c1'
      );
      // scholarships have one home: the scholarships card
      expect(within(explore).queryByText(/scholarships to explore/i)).not.toBeInTheDocument();
    });

    it('lists scholarships soonest first with how many checks are met', () => {
      setup({
        ...full,
        scholarships: {
          loading: false,
          error: null,
          items: [
            {
              id: 's1',
              name: 'Future Engineers',
              provider: 'Foundation',
              deadline: null,
              satisfied: 3,
              checkable: 4,
            },
          ],
        },
      });
      const link = screen.getByRole('link', { name: /future engineers/i });
      expect(link).toHaveAttribute('href', '/scholarships/s1');
      expect(link).toHaveTextContent('Meets 3 of 4');
    });

    it('shows saved items with their names', () => {
      setup({
        ...full,
        saved: {
          total: 2,
          counts: { scholarship: 1, course: 1, career: 0 },
          latest: [
            { type: 'course', id: 'k1', name: 'Computer Science' },
            { type: 'scholarship', id: 's1', name: 'Future Engineers' },
          ],
          loading: false,
          error: null,
        },
      });
      const saved = screen.getByRole('region', { name: 'Your saved items' });
      expect(within(saved).getByRole('link', { name: /computer science/i })).toHaveAttribute(
        'href',
        '/courses/k1'
      );
      expect(within(saved).getByText('Scholarship')).toBeInTheDocument();
    });

    it('points to the profile detail still missing for scholarship checks', () => {
      setup({ ...full, profile: { ...profile, nationality: null, birth_year: null } });
      const card = screen.getByRole('region', { name: 'Scholarships for you' });
      expect(within(card).getByRole('link', { name: /add citizenship/i })).toHaveAttribute(
        'href',
        '/profile'
      );
      expect(within(card).getByText(/profile details added/i)).toBeInTheDocument();
    });

    it('opens the chat with no question typed in for a student with their own', () => {
      const opened = vi.fn();
      window.addEventListener('nexus:open-chat', opened);
      sessionStorage.removeItem('nexus.chat.pendingQuestion');
      setup(full);
      fireEvent.click(screen.getByRole('button', { name: /ask your own question/i }));
      expect(opened).toHaveBeenCalled();
      expect(sessionStorage.getItem('nexus.chat.pendingQuestion')).toBeNull();
      window.removeEventListener('nexus:open-chat', opened);
    });

    it('opens the chat with a suggested question typed in', () => {
      const opened = vi.fn();
      window.addEventListener('nexus:open-chat', opened);
      setup(full);
      fireEvent.click(screen.getByRole('button', { name: /what does my isa code mean/i }));
      expect(opened).toHaveBeenCalled();
      expect(sessionStorage.getItem('nexus.chat.pendingQuestion')).toMatch(/isa code/i);
      window.removeEventListener('nexus:open-chat', opened);
      sessionStorage.removeItem('nexus.chat.pendingQuestion');
    });

    it('starts the portfolio from its card, but only after the interest assessment', () => {
      const open = vi.fn();
      const view = setup({ ...full, onOpenPortfolio: open });
      fireEvent.click(screen.getByRole('button', { name: /make my portfolio/i }));
      expect(open).toHaveBeenCalledTimes(1);
      view.unmount();
      setup({ onOpenPortfolio: open });
      expect(screen.getByRole('button', { name: /make my portfolio/i })).toBeDisabled();
    });
  });
});
