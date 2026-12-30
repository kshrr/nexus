import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatYears } from '@/lib/careerRoutes';
import { EDUCATION_LEVELS, EDUCATION_LEVEL_LABELS } from '@/types';
import '@/styles/career-roadmap.css';

const MAX_PROGRAMMES = 3;

function Programmes({ courses, pathwayType }) {
  const [showAll, setShowAll] = useState(false);
  const listId = useId();
  if (!pathwayType) return null;
  const matches = courses.filter((course) => course.pathway_type === pathwayType);
  if (!matches.length) return null;
  const more = matches.length - MAX_PROGRAMMES;
  // The rest of the programmes open here, so the student stays on the roadmap.
  const shown = showAll ? matches : matches.slice(0, MAX_PROGRAMMES);
  return (
    <div className="rm-programmes">
      <p>Programmes in Nexus</p>
      <ul id={listId}>
        {shown.map((course) => (
          <li key={course.id}>
            <Link to={`/courses/${course.id}`}>
              <strong>{course.name}</strong>
              {course.university_name && <span>{course.university_name}</span>}
            </Link>
          </li>
        ))}
        {more > 0 && (
          <li className="rm-more">
            <button
              type="button"
              aria-expanded={showAll}
              aria-controls={listId}
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Show fewer' : `+${more} more`}
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

/** Long notes stay one tap away so the roadmap itself stays short. */
function MoreInfo({ lines }) {
  const items = lines.filter(Boolean);
  if (!items.length) return null;
  return (
    <details className="rm-more-info">
      <summary>Good to know</summary>
      {items.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </details>
  );
}

function Step({ kicker, title, pill, tone, children }) {
  return (
    <li className={`rm-step${tone ? ` rm-step--${tone}` : ''}`}>
      <span className="rm-dot" aria-hidden="true" />
      <article className="rm-card">
        <p className="rm-kicker">{kicker}</p>
        <div className="rm-head">
          <h3>{title}</h3>
          {pill && <span className="rm-pill">{pill}</span>}
        </div>
        {children}
      </article>
    </li>
  );
}

/**
 * A single timeline from the student's current education to the career.
 * (data: src/data/careerRoutes.js, logic: src/lib/careerRoutes.js)
 *
 * @param {{ map: ReturnType<typeof import('@/lib/careerRoutes').buildCareerRouteMap>,
 *   careerName: string, duties?: string[], courses?: any[],
 *   level: string, onLevelChange: (level: string) => void }} props
 */
export function CareerRoadmap({
  map,
  careerName,
  duties = [],
  courses = [],
  level,
  onLevelChange,
}) {
  const [selectedId, setSelectedId] = useState(null);
  const firstCommon = map.routes.find((route) => route.status === 'common') ?? map.routes[0];
  const selected = map.routes.find((route) => route.id === selectedId) ?? firstCommon;
  const branching = map.routes.length > 1;
  const [first, degree] = selected.steps;
  const total = formatYears(selected.total);
  let number = 1;

  return (
    <section
      id="career-roadmap"
      className="rm course-information-card career-wide"
      aria-labelledby="roadmap-heading"
    >
      <div className="rm-title">
        <h2 id="roadmap-heading">Your roadmap to {careerName}</h2>
        {total && <span className="rm-pill rm-pill--total">About {total} of study</span>}
      </div>

      <div className="rm-levels" role="radiogroup" aria-label="Starting education level">
        <span>Where are you now?</span>
        {EDUCATION_LEVELS.map((item) => (
          <button
            key={item}
            type="button"
            role="radio"
            aria-checked={item === level}
            onClick={() => onLevelChange(item)}
          >
            {EDUCATION_LEVEL_LABELS[item]}
          </button>
        ))}
      </div>

      <ol className="rm-timeline">
        <li className="rm-step rm-step--start">
          <span className="rm-dot" aria-hidden="true" />
          <article className="rm-card">
            <p className="rm-kicker">You are here</p>
            <div className="rm-head">
              <h3>{map.start.label}</h3>
            </div>
            {!branching && <MoreInfo lines={[first.note]} />}
          </article>
        </li>

        {branching && (
          <Step kicker={`Step ${number++} · Pre-university`} title="Choose a route">
            <div className="rm-routes" role="radiogroup" aria-label="Pre-university route">
              {map.routes.map((route) => (
                <button
                  key={route.id}
                  type="button"
                  role="radio"
                  aria-checked={route.id === selected.id}
                  data-status={route.status}
                  onClick={() => setSelectedId(route.id)}
                >
                  <strong>{route.label}</strong>
                  <span>{[route.duration, route.statusLabel].filter(Boolean).join(' · ')}</span>
                </button>
              ))}
            </div>
            <Programmes courses={courses} pathwayType={first.pathwayType} />
            <MoreInfo lines={[first.apply && `How to apply: ${first.apply}`, first.note]} />
          </Step>
        )}

        {selected.workExit && (
          <li className="rm-step rm-step--side">
            <span className="rm-dot" aria-hidden="true" />
            <article className="rm-card">
              <p className="rm-kicker">Option</p>
              <div className="rm-head">
                <h3>{selected.workExit.label}</h3>
              </div>
              <p className="rm-side-note">{selected.workExit.note}</p>
            </article>
          </li>
        )}

        <Step
          kicker={`Step ${number++} · Degree`}
          title={degree.label}
          pill={degree.duration?.replace('Typically ', '')}
        >
          <Programmes courses={courses} pathwayType="degree" />
          <MoreInfo lines={[degree.note]} />
        </Step>

        {map.afterDegree.map((step) => (
          <Step
            key={step.label}
            kicker={`Step ${number++} · After the degree`}
            title={step.label}
            pill={step.duration}
          >
            <MoreInfo lines={[step.note]} />
          </Step>
        ))}

        <li className="rm-step rm-step--goal">
          <span className="rm-dot" aria-hidden="true" />
          <article className="rm-card">
            <p className="rm-kicker">Your career</p>
            <div className="rm-head">
              <h3>{careerName}</h3>
            </div>
            {duties.length > 0 && (
              <ul className="rm-duties" aria-label="What you will do">
                {duties.map((duty) => (
                  <li key={duty}>{duty}</li>
                ))}
              </ul>
            )}
          </article>
        </li>
      </ol>

      <p className="rm-footnote">
        Typical full-time durations. Each institution and professional body decides entry, credit
        transfer and registration.
      </p>
    </section>
  );
}

export default CareerRoadmap;
