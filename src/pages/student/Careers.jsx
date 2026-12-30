import { useMemo, useState } from 'react';
import { Button, Icon, Skeleton } from '@/components/ui';
import { ErrorState } from '@/components/feedback';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { CareerCard } from '@/components/career/CareerCard';
import { careerThemeStyle } from '@/components/career/careerThemes';
import { useCareers } from '@/hooks/useCareers';
import '@/styles/career-catalogue.css';

const CATEGORIES = [
  'All',
  'Computing & Technology',
  'Engineering',
  'Business & Finance',
  'Science',
  'Healthcare',
  'Education',
  'Creative & Design',
  'Social Sciences',
];

/** Public career directory, in the same style as the course directory. */
export function Careers() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { careers, loading, error, reload } = useCareers({ search, category });
  const resultLabel = useMemo(
    () => careers.length + ' ' + (careers.length === 1 ? 'career' : 'careers'),
    [careers.length]
  );
  const activeCount = (search ? 1 : 0) + (category !== 'All' ? 1 : 0);
  function clear() {
    setSearch('');
    setCategory('All');
  }

  return (
    <div className="course-directory course-design career-directory">
      <section className="course-hero-band" aria-labelledby="career-page-title">
        <div className="course-shell">
          <Breadcrumbs tone="light" />
          <div className="course-hero">
            <div className="course-hero-text">
              <h1 id="career-page-title">
                Find a career.
                <br />
                <span>See where it leads.</span>
              </h1>
              <p className="course-hero-copy">Careers in Malaysia and the study routes to them.</p>
            </div>
            <ul className="course-stats" aria-label="Directory size">
              <li className="is-peach">
                <div className="ticket-main">
                  <span>Careers</span>
                  <strong>{loading || error ? '—' : careers.length}</strong>
                </div>
                <div className="ticket-stub" aria-hidden="true">
                  <b>ADMIT</b>
                  <i />
                </div>
              </li>
              <li className="is-sky">
                <div className="ticket-main">
                  <span>Themes</span>
                  <strong>{CATEGORIES.length - 1}</strong>
                </div>
                <div className="ticket-stub" aria-hidden="true">
                  <b>ADMIT</b>
                  <i />
                </div>
              </li>
            </ul>
          </div>
          <div className="course-search-bar">
            <Icon name="search" className="h-5 w-5" />
            <label htmlFor="career-search" className="sr-only">
              Search careers
            </label>
            <input
              id="career-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Try Software Engineer, Pharmacist, Graphic Designer…"
            />
          </div>
        </div>
      </section>

      <div className="course-shell">
        <div className="course-directory-body">
          <aside className={'course-filters' + (filtersOpen ? ' is-open' : '')}>
            <button
              className="course-mobile-filter-toggle"
              aria-expanded={filtersOpen}
              aria-controls="career-filter-panel"
              onClick={() => setFiltersOpen((value) => !value)}
            >
              Browse by theme{activeCount ? ' (' + activeCount + ')' : ''}
              <Icon name="menu" className="h-4 w-4" />
            </button>
            <div id="career-filter-panel" className="course-filter-panel">
              <div className="course-filter-title">
                <h2>Browse by theme</h2>
                <button onClick={clear} disabled={!activeCount}>
                  Reset
                </button>
              </div>
              <div className="career-theme-list" role="group" aria-label="Career categories">
                {CATEGORIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    style={careerThemeStyle(item)}
                    aria-pressed={category === item}
                    onClick={() => {
                      setCategory(item);
                      setFiltersOpen(false);
                    }}
                  >
                    <i aria-hidden="true" />
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <section className="course-results" aria-label="Career results" aria-busy={loading}>
            <div className="course-results-header">
              <div>
                <h2>Careers to explore</h2>
                <p role="status">
                  {loading
                    ? 'Finding careers…'
                    : error
                      ? 'Results unavailable'
                      : resultLabel +
                        (activeCount ? ' matching your choices' : ' in the directory')}
                </p>
              </div>
            </div>
            {activeCount > 0 && (
              <div className="course-active-filters">
                {search && (
                  <button onClick={() => setSearch('')} aria-label="Remove search filter">
                    {search}
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                {category !== 'All' && (
                  <button onClick={() => setCategory('All')} aria-label="Remove theme filter">
                    {category}
                    <span aria-hidden="true">×</span>
                  </button>
                )}
                <button className="course-clear-link" onClick={clear}>
                  Clear all filters
                </button>
              </div>
            )}
            {loading ? (
              <div className="course-result-grid">
                {[1, 2, 3, 4].map((n) => (
                  <Skeleton key={n} variant="card" />
                ))}
              </div>
            ) : error ? (
              <ErrorState
                title="We couldn’t load careers"
                message={error.message}
                onRetry={reload}
              />
            ) : careers.length ? (
              <div className="course-result-grid">
                {careers.map((career) => (
                  <CareerCard key={career.id} career={career} />
                ))}
              </div>
            ) : (
              <div className="course-empty">
                <Icon name="compass" className="h-9 w-9" />
                <h3>No careers found</h3>
                <p>Try another search or explore a different theme.</p>
                <Button variant="secondary" onClick={clear}>
                  Clear search and filters
                </Button>
              </div>
            )}
            <p className="course-directory-note">
              <Icon name="book" className="h-4 w-4" /> Career guidance uses Malaysian sources. O*NET
              is used only for occupational RIASEC interests. Check programme admission and
              professional registration separately.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
export default Careers;
