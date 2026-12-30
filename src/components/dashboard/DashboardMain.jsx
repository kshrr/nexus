import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui';
import { logoFor } from '@/components/landing/universityLogos';
import { bandFor, sortExams, summariseResults } from '@/lib/academicAverage';
import { pointsToGrade } from '@/lib/format';
import { RIASEC_DIMENSIONS } from '@/types';

const BAND_LABELS = { strong: 'Strong', average: 'Average', weak: 'Needs work' };

function Tile({ done, label, value, tone, children }) {
  return (
    <li className={`dash-tile${done ? ' is-done' : ''}`}>
      <span className="dash-tile-label">
        <span className="dash-tile-mark" aria-hidden="true">
          {done && <Icon name="check" className="h-3 w-3" />}
        </span>
        {label}
      </span>
      <strong className={tone ? `is-${tone}` : ''}>{value}</strong>
      <div className="dash-tile-sub">{children}</div>
    </li>
  );
}

/**
 * One card for the whole journey: how far along the student is, the next step, and what
 * each stop has found so far. The details live on the Find your path pages, so the card
 * ends in a single way in.
 */
export function PathCard({
  steps,
  next,
  isSpm,
  riasec,
  strengths,
  academicGrades,
  careers,
  courses,
  generatedAt,
}) {
  const completed = steps.filter((step) => step.done).length;
  const progress = Math.round((completed / steps.length) * 100);

  const letters = (riasec?.holland_code ?? '').split('').slice(0, 3);
  const codes = Object.keys(academicGrades ?? {});
  const examKeys = sortExams([
    ...new Set(codes.flatMap((code) => Object.keys(academicGrades[code] ?? {}))),
  ]);
  const summary = examKeys.length ? summariseResults(codes, academicGrades, examKeys) : null;
  const band = bandFor(summary?.overall);
  const strongest = strengths.filter((s) => s.strength === 'strong').slice(0, 2);
  const missingTrial = isSpm && summary && !examKeys.includes('spm_trial');

  const courseRows = courses.filter((row) => row.detail);
  const careerRows = careers.filter((row) => row.detail);
  const topCourse = courseRows[0]?.detail;
  const logo = logoFor(topCourse?.university_name);
  const stale =
    generatedAt && riasec?.completed_at && new Date(riasec.completed_at) > new Date(generatedAt);

  return (
    <section className="dash-path" aria-labelledby="dash-path-heading">
      <header className="dash-path-head">
        <div>
          <h2 id="dash-path-heading">Your path</h2>
          <p className="dash-path-caption">
            {completed} of {steps.length} foundations complete
          </p>
        </div>
      </header>
      <div
        className="dash-meter"
        role="progressbar"
        aria-label="Journey foundations"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        aria-valuetext={`${completed} of ${steps.length} foundations complete`}
      >
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="dash-next-body">
        <span className="dash-next-icon" aria-hidden="true">
          <Icon name={next.symbol} className="h-6 w-6" />
        </span>
        <div>
          <h3 id="dash-path-title">{next.title}</h3>
          <p>{next.body}</p>
        </div>
        <Link to={next.to} className="dash-button">
          {next.action}
          <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
      </div>

      <ul className="dash-tiles">
        <Tile
          done={Boolean(riasec)}
          label="Interests"
          value={riasec?.holland_code || 'Not started'}
        >
          {riasec ? (
            letters.map((letter) => RIASEC_DIMENSIONS[letter]).join(' · ')
          ) : (
            <>36 questions, about eight minutes</>
          )}
        </Tile>
        {isSpm && (
          <Tile
            done={strengths.length > 0}
            label="Academics"
            value={summary?.overall == null ? 'Add results' : pointsToGrade(summary.overall)}
            tone={band}
          >
            {summary?.overall == null ? (
              <>Bring your strengths into the picture</>
            ) : (
              <>
                {BAND_LABELS[band]}
                {strongest.length > 0 && ` · ${strongest.map((s) => s.name).join(', ')}`}
              </>
            )}
          </Tile>
        )}
        <Tile
          done={courseRows.length > 0 || careerRows.length > 0}
          label="RECOMMENDATIONS"
          value={
            courseRows.length || careerRows.length
              ? `${courseRows.length} ${courseRows.length === 1 ? 'course' : 'courses'} · ${careerRows.length} ${careerRows.length === 1 ? 'career' : 'careers'}`
              : 'Not made yet'
          }
        >
          {topCourse ? (
            <span className="dash-top-match">
              {logo && <img src={logo} alt="" />}
              {topCourse.name}
            </span>
          ) : (
            <>Courses and careers with the reasons</>
          )}
        </Tile>
      </ul>

      {stale && (
        <p className="dash-alert" role="status">
          You retook the interest assessment after these matches were made.{' '}
          <Link to="/recommendations">Regenerate your matches</Link>
        </p>
      )}
      {missingTrial && (
        <p className="dash-note">
          Add your SPM Trial result to make your matches more accurate.{' '}
          <Link to="/find-your-path/academic">Add it</Link>
        </p>
      )}
    </section>
  );
}

/** More to look at: courses and careers from the student's matches. */
export function ExploreCard({ courses, careers, secondaryCareers = [] }) {
  const [tab, setTab] = useState('courses');
  const courseRows = courses.filter((row) => row.detail).slice(0, 3);
  const careerRows = [...careers, ...secondaryCareers].filter((row) => row.detail).slice(0, 3);
  if (!courseRows.length && !careerRows.length) return null;
  return (
    <section className="dash-explore" aria-labelledby="dash-explore-title">
      <header>
        <h2 id="dash-explore-title">Worth a closer look</h2>
        <div className="dash-explore-tabs">
          {[
            ['courses', 'Courses'],
            ['careers', 'Careers'],
          ].map(([id, label]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      <div className="dash-explore-grid">
        <div data-active={tab === 'courses'}>
          <h3>
            Courses to explore <Link to="/recommendations">See all</Link>
          </h3>
          {courseRows.length ? (
            <ul>
              {courseRows.map((row) => {
                const logo = logoFor(row.detail.university_name);
                return (
                  <li key={row.target_id ?? row.detail.id}>
                    <Link to={`/courses/${row.detail.id ?? row.target_id}`}>
                      {logo ? <img src={logo} alt="" /> : <span className="dash-logo-gap" />}
                      <span>
                        <strong>{row.detail.name}</strong>
                        <small>{row.detail.university_name}</small>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="dash-note">Make your matches to see courses here.</p>
          )}
        </div>
        <div data-active={tab === 'careers'}>
          <h3>
            Careers to explore <Link to="/careers">See all</Link>
          </h3>
          {careerRows.length ? (
            <ul>
              {careerRows.map((row) => (
                <li key={row.target_id ?? row.detail.id}>
                  <Link
                    className="is-plain"
                    to={`/careers/${row.detail.slug ?? row.detail.id ?? row.target_id}`}
                  >
                    <span>
                      <strong>{row.detail.name}</strong>
                      <small>{row.detail.field}</small>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dash-note">Make your matches to see careers here.</p>
          )}
        </div>
      </div>
    </section>
  );
}
