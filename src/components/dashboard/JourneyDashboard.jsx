import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, Skeleton } from '@/components/ui';
import { displayName, greeting, pluralise } from '@/lib/format';
import { JourneyTicket } from './JourneyTicket';
import { ExploreCard, PathCard } from './DashboardMain';
import { AskNexusCard, PortfolioCard, SavedCard, ScholarshipsCard } from './DashboardRail';
import '@/styles/rail-dashboard.css';
import '@/styles/dashboard-home.css';

const AREA_NAMES = {
  'interest profile': 'interests',
  'academic strengths': 'academic strengths',
  recommendations: 'matches',
};

/** Shares the live dashboard presentation with isolated visual previews and tests. */
export function JourneyDashboard({
  profile,
  user,
  riasec,
  strengths = [],
  careers = [],
  secondaryCareers = [],
  courses = [],
  generatedAt = null,
  academicGrades = {},
  scholarships = { items: [], loading: false, error: null },
  saved = { total: 0, counts: {}, latest: [], loading: false, error: null },
  onOpenPortfolio = () => {},
  loading = false,
  errors = [],
  justCompleted = false,
}) {
  const [noticeShown, setNoticeShown] = useState(true);
  const name = displayName(profile, user) || 'there';
  const isSpm = profile?.education_level === 'spm';
  const hasAcademics = strengths.length > 0;
  const hasRecommendations = careers.length > 0 || courses.length > 0;
  const recommendationSummary = `${pluralise(careers.length, 'career')} · ${pluralise(courses.length, 'course')}`;
  const failed = (area) => errors.some((item) => item.area === area);
  const steps = [
    {
      label: 'Your profile',
      note: 'Start with you',
      done: Boolean(profile),
      to: '/profile',
      color: '#C7503F',
    },
    {
      label: 'Your interests',
      note: riasec?.holland_code || 'Discover your RIASEC profile',
      done: Boolean(riasec),
      to: riasec ? '/find-your-path/results' : '/find-your-path/assessment',
      color: '#D19E39',
    },
    ...(isSpm
      ? [
          {
            label: 'Your academics',
            note: hasAcademics
              ? pluralise(strengths.length, 'subject') + ' analysed'
              : 'Connect your strengths',
            done: hasAcademics,
            to: '/find-your-path/academic',
            color: '#568F9F',
          },
        ]
      : []),
    {
      label: 'Your possibilities',
      note: hasRecommendations ? recommendationSummary : 'Explore your recommendations',
      done: hasRecommendations,
      to: '/recommendations',
      color: '#7A8D70',
    },
  ];
  const next = !riasec
    ? {
        title: 'Your interests are the first connection.',
        body: 'Discover the activities and work environments you enjoy. The 36-question RIASEC assessment takes about eight minutes.',
        to: '/find-your-path',
        action: 'Find your path',
        station: 'RIASEC Interest assessment',
        symbol: 'target',
      }
    : isSpm && !hasAcademics
      ? {
          title: 'Bring your academic strengths aboard.',
          body: 'Add your exam results so Nexus can consider both what interests you and where you perform well.',
          to: '/find-your-path',
          action: 'Continue Find Your Path',
          station: 'Academic analysis',
          symbol: 'chart',
        }
      : !hasRecommendations
        ? {
            title: 'See where your connections could lead.',
            body: 'Your profile is ready. Explore course and career recommendations and understand the reasons behind each match.',
            to: '/find-your-path',
            action: 'Continue Find Your Path',
            station: 'Recommendations',
            symbol: 'compass',
          }
        : {
            title: 'Your path is mapped out.',
            body: 'Your interests, results and matches are in. See the courses and careers that fit you, with the reasons behind each one.',
            to: '/recommendations',
            action: 'See my recommendations',
            station: 'Recommendations',
            symbol: 'compass',
          };

  const gradeCount = Object.values(academicGrades).reduce(
    (sum, grades) => sum + Object.keys(grades ?? {}).length,
    0
  );

  return (
    <div className="journey-dashboard dash">
      <header className="dash-header">
        <div>
          <h1>
            {greeting()}, {name}.
          </h1>
          <p>Your future has connections. Here’s your ticket to explore them.</p>
        </div>
        <Link className="dash-link is-pill" to="/profile">
          <Icon name="user" className="h-4 w-4" /> My profile{' '}
          <Icon name="arrowUpRight" className="h-3.5 w-3.5" />
        </Link>
      </header>

      {justCompleted && noticeShown && (
        <p className="journey-success" role="status">
          <Icon name="check" className="h-4 w-4" /> Profile saved. Your journey pass is ready.
          <button type="button" onClick={() => setNoticeShown(false)} aria-label="Dismiss">
            <Icon name="plus" className="h-4 w-4 rotate-45" />
          </button>
        </p>
      )}

      <div className="dash-layout">
        <div className="dash-main">
          <JourneyTicket
            profile={profile}
            user={user}
            riasec={riasec}
            loading={loading}
            interestError={failed('interest profile')}
          />

          {loading ? (
            <section className="journey-loading" aria-label="Loading your journey" aria-busy="true">
              <Skeleton variant="card" className="h-72" />
              <Skeleton variant="card" className="h-48" />
              <span className="sr-only">
                Checking your interests, strengths and recommendations.
              </span>
            </section>
          ) : (
            <>
              {errors.length > 0 ? (
                <section className="journey-error" role="alert">
                  <h2>Part of your journey couldn’t load.</h2>
                  <p>
                    Check your connection and try again. The rest of your dashboard is still here.
                  </p>
                  {errors.map((item) => (
                    <div key={item.area}>
                      <span>We couldn’t load your {AREA_NAMES[item.area] ?? item.area}.</span>
                      {item.reload && (
                        <button type="button" onClick={item.reload}>
                          Retry {item.area}
                          <Icon name="arrowRight" className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </section>
              ) : (
                <PathCard
                  steps={steps}
                  next={next}
                  isSpm={isSpm}
                  riasec={riasec}
                  strengths={strengths}
                  academicGrades={academicGrades}
                  careers={careers}
                  courses={courses}
                  generatedAt={generatedAt}
                />
              )}
              {!failed('interest profile') && (
                <PortfolioCard ready={Boolean(riasec)} onOpen={onOpenPortfolio} />
              )}
              {!failed('recommendations') && (
                <ExploreCard
                  courses={courses}
                  careers={careers}
                  secondaryCareers={secondaryCareers}
                />
              )}
            </>
          )}
        </div>

        {loading ? (
          <aside className="dash-rail" aria-hidden="true">
            <Skeleton variant="card" className="h-56" />
            <Skeleton variant="card" className="h-40" />
          </aside>
        ) : (
          <aside className="dash-rail" aria-label="More for you">
            <ScholarshipsCard
              scholarships={scholarships}
              profile={profile}
              gradeCount={gradeCount}
            />
            <SavedCard saved={saved} />
            <AskNexusCard
              riasec={riasec}
              strengths={strengths}
              recommendationCount={careers.length + courses.length + secondaryCareers.length}
            />
          </aside>
        )}
      </div>
    </div>
  );
}
