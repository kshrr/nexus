import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Icon, Skeleton } from '@/components/ui';
import { ErrorState } from '@/components/feedback';
import { useBreadcrumbLabel } from '@/components/layout/breadcrumbContext';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { CareerRoadmap } from '@/components/career/CareerRoadmap';
import { buildCareerRouteMap } from '@/lib/careerRoutes';
import { FitExplanation } from '@/components/career/FitExplanation';
import { CareerSources } from '@/components/career/CareerSources';
import { careerThemeStyle } from '@/components/career/careerThemes';
import { useCareer } from '@/hooks/useCareers';
import { useRiasecResult } from '@/hooks/useRiasec';
import { useSubjectStrengths } from '@/hooks/useSubjectStrengths';
import { useSavedItems } from '@/hooks/useSavedItems';
import { SaveButton } from '@/components/saved/SaveButton';
import { useAuth } from '@/context/useAuth';
import { buildCareerFit } from '@/lib/careerFit';
import { normaliseCareerEvidence, getSectionReview } from '@/lib/careerEvidence';
import { EDUCATION_LEVEL_LABELS, RIASEC_DIMENSIONS } from '@/types';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@/styles/rail-careers.css';
import '@/styles/course-catalogue.css';
import '@/styles/career-detail.css';

const SUBJECT_LABELS = {
  BM: 'Bahasa Melayu',
  BI: 'English',
  SEJARAH: 'Sejarah',
  MATH: 'Mathematics',
  ADD_MATH: 'Additional Mathematics',
  PHYSICS: 'Physics',
  CHEMISTRY: 'Chemistry',
  BIOLOGY: 'Biology',
  SCIENCE: 'Science',
  EKONOMI: 'Economics',
  PERNIAGAAN: 'Business',
  PRINSIP_AKAUN: 'Accounting',
  ICT: 'ICT',
  SAINS_KOMP: 'Computer Science',
  REKA_CIPTA: 'Design & Technology',
  PSV: 'Visual Arts',
};
const FIELD_ICONS = {
  'Computing & Technology': 'database',
  Engineering: 'target',
  'Business & Finance': 'chart',
  Science: 'sparkles',
  Healthcare: 'shield',
  Education: 'book',
  'Creative & Design': 'sparkles',
  'Social Sciences': 'user',
};
const MAX_COURSES = 6;
const MAX_SCHOLARSHIPS = 4;
const PATHWAY_LABELS = { foundation: 'Foundation', diploma: 'Diploma', degree: 'Degree' };
const SOURCE_SECTIONS = {
  overview: 'Overview',
  responsibilities: 'What you’ll do',
  skills: 'Skills',
  subjects: 'Useful subjects',
  study_options: 'Study route',
};

function Chips({ items, tone }) {
  return (
    <ul className="course-req-chips">
      {items.map((item) => (
        <li key={item} className={`course-req-chip is-${tone}`}>
          {item}
        </li>
      ))}
    </ul>
  );
}

function InfoCard({ title, wide, children, id }) {
  return (
    <section
      className={`course-information-card${wide ? ' career-wide' : ''}`}
      aria-labelledby={id}
    >
      <h2 id={id} className="career-card-title">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Same layout as the page, so nothing jumps when the career arrives. */
function DetailSkeleton() {
  return (
    <div className="course-design course-detail-page" aria-busy="true">
      <div className="course-shell">
        <Skeleton variant="card" className="mt-6 !h-9 !w-40 !rounded-full" />
        <Skeleton variant="card" className="mt-4 !h-72 !rounded-[28px]" />
        <div className="course-detail-grid">
          <Skeleton variant="card" className="career-wide !h-[520px] !rounded-[24px]" />
          <Skeleton variant="card" className="!h-44 !rounded-[24px]" />
          <Skeleton variant="card" className="!h-44 !rounded-[24px]" />
        </div>
      </div>
    </div>
  );
}

export function CareerDetail() {
  const { id } = useParams();
  const { isAuthenticated, profile } = useAuth();
  const [selectedLevel, setSelectedLevel] = useState('');
  const educationLevel = selectedLevel || profile?.education_level || null;
  const { career, courses, scholarships, loading, error, reload } = useCareer(id, educationLevel);
  useBreadcrumbLabel(career?.name);
  const { result: riasec, loading: loadingRiasec } = useRiasecResult();
  const { strengths, loading: loadingStrengths } = useSubjectStrengths();
  const saved = useSavedItems('career');
  if (loading) return <DetailSkeleton />;
  if (error)
    return (
      <div className="course-design course-detail-page">
        <div className="course-shell mt-8">
          <ErrorState
            title="We couldn’t load this career pathway"
            message={error.message}
            onRetry={reload}
          />
        </div>
      </div>
    );
  if (!career)
    return (
      <div className="course-design course-detail-page">
        <div className="course-shell career-detail-missing">
          <h1>We can’t find that career</h1>
          <p>It may be archived or the link may be incorrect.</p>
          <Link className="course-primary-button" to="/careers">
            Browse careers
          </Link>
        </div>
      </div>
    );

  const evidence = normaliseCareerEvidence(career);
  const overview = getSectionReview(career, 'overview');
  const reviewed = (section) => Boolean(getSectionReview(career, section));
  const duties = reviewed('responsibilities') ? (career.responsibilities ?? []) : [];
  const skills = reviewed('skills') ? (career.required_skills ?? []) : [];
  const subjects = reviewed('subjects')
    ? (career.useful_subjects ?? []).map((code) => SUBJECT_LABELS[code] ?? code)
    : [];
  const level = EDUCATION_LEVEL_LABELS[educationLevel];
  const fit = buildCareerFit(career, riasec, strengths);
  // Visitors who have not told us their level see the route for SPM leavers.
  const roadmapLevel = educationLevel ?? 'spm';
  const routeMap = buildCareerRouteMap(career.slug, roadmapLevel);
  const both = skills.length > 0 && subjects.length > 0;

  return (
    <div
      className="course-design course-detail-page career-page"
      style={careerThemeStyle(career.field)}
    >
      <div className="course-shell">
        <Link to="/careers" className="course-back-link">
          ← Back to careers
        </Link>
        <header className="course-detail-hero career-hero">
          <Breadcrumbs tone="light" />
          <div className="career-detail-icon" aria-hidden="true">
            <Icon name={FIELD_ICONS[career.field] ?? 'career'} />
          </div>
          <Badge className="course-field-tag">
            <i className="career-field-dot" aria-hidden="true" />
            {career.field}
          </Badge>
          <h1>{career.name}</h1>
          {overview ? (
            <p className="career-detail-lead">{career.description}</p>
          ) : (
            <p className="career-detail-lead">
              Content review pending. This record is not reviewed professional guidance.
            </p>
          )}
          <div className="career-detail-actions">
            <a className="career-ghost-button" href="#career-roadmap">
              View roadmap <Icon name="arrowRight" className="h-4 w-4" />
            </a>
            <SaveButton key={career.id} type="career" id={career.id} saved={saved} noun="career" />
          </div>
        </header>

        {!!evidence.limitations.length && (
          <aside className="career-detail-notice" aria-label="Source limitations">
            {evidence.limitations.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </aside>
        )}

        <div className="course-detail-grid">
          {isAuthenticated && !loadingRiasec && !loadingStrengths && (
            <div className="career-wide career-fit">
              <FitExplanation fit={fit} hasRiasec={Boolean(riasec)} />
            </div>
          )}

          {routeMap ? (
            <CareerRoadmap
              key={`${career.slug}-${roadmapLevel}`}
              map={routeMap}
              careerName={career.name}
              duties={duties}
              courses={courses}
              level={roadmapLevel}
              onLevelChange={setSelectedLevel}
            />
          ) : (
            <InfoCard title="Roadmap coming soon" wide id="roadmap-heading">
              <p id="career-roadmap" className="career-footnote">
                Reviewed routes for this career have not been added yet.
              </p>
            </InfoCard>
          )}

          {skills.length > 0 && (
            <InfoCard title="Essential skills" wide={!both} id="skills-heading">
              <Chips items={skills} tone="english" />
            </InfoCard>
          )}
          {subjects.length > 0 && (
            <InfoCard title="Useful SPM subjects" wide={!both} id="subjects-heading">
              <Chips items={subjects} tone="subject" />
              <p className="career-footnote">
                Useful preparation, not programme entry requirements.
              </p>
            </InfoCard>
          )}

          <section className="career-wide career-study" aria-labelledby="study-heading">
            <div className="career-section-head">
              <h2 id="study-heading">Courses and scholarships</h2>
              {level && <span className="career-pill">Sorted for {level}</span>}
            </div>
            <div className="career-study-grid">
              <div className="course-information-card">
                <h3 className="career-card-title">Related courses</h3>
                {courses.length ? (
                  <>
                    <p className="career-footnote">
                      {courses.length} matching {courses.length === 1 ? 'course' : 'courses'} in the
                      Nexus catalogue
                    </p>
                    <ul className="career-links">
                      {courses.slice(0, MAX_COURSES).map((course) => (
                        <li key={course.id}>
                          <Link to={'/courses/' + course.id}>
                            <strong>{course.name}</strong>
                            <span>
                              {PATHWAY_LABELS[course.pathway_type] ?? 'Programme'} ·{' '}
                              {course.university_name ?? 'Check the institution'}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="career-footnote">No matching courses in the catalogue yet.</p>
                )}
                <Link className="career-text-link" to="/courses">
                  Browse all courses →
                </Link>
              </div>
              <div className="course-information-card">
                <h3 className="career-card-title">Scholarships to look at</h3>
                {scholarships.length ? (
                  <ul className="career-links">
                    {scholarships.slice(0, MAX_SCHOLARSHIPS).map((item) => (
                      <li key={item.id}>
                        <Link to={'/scholarships/' + item.id}>
                          <strong>{item.name}</strong>
                          <span>
                            {item.provider}
                            {item.openToAllFields ? ' · Any field of study' : ''}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="career-footnote">No related scholarships open right now.</p>
                )}
                <Link className="career-text-link" to="/scholarships">
                  Browse all scholarships →
                </Link>
              </div>
            </div>
            <p className="career-footnote">
              Matched by study field. Check each provider for entry and eligibility rules.
            </p>
          </section>
        </div>

        <details className="course-information-card career-sources-card">
          <summary>Sources and how this was checked</summary>
          <div className="career-sources-body">
            {Object.entries(SOURCE_SECTIONS).map(([section, label]) => {
              const review = getSectionReview(career, section);
              return review ? (
                <div key={section} className="career-source-group">
                  <h3>{label}</h3>
                  <CareerSources review={review} sectionLabel={label} />
                </div>
              ) : null;
            })}
            {evidence.references.length > 0 && (
              <>
                <h3>Interest references</h3>
                <p className="career-footnote">
                  O*NET is used only for occupational RIASEC interest codes. These U.S. reference
                  occupations help you explore interests; Malaysian sources guide the career content
                  and education pathway.
                </p>
                <ul className="career-references">
                  {evidence.references.map((ref) => (
                    <li key={ref.reference_id}>
                      <strong>{ref.name}</strong>
                      <span>
                        {[...ref.interest_code]
                          .map((letter) => `${letter} · ${RIASEC_DIMENSIONS[letter]}`)
                          .join(', ')}
                      </span>
                    </li>
                  ))}
                </ul>
                <CareerSources
                  review={getSectionReview(career, 'interests')}
                  sectionLabel="Occupational interests"
                />
                <p className="career-footnote">
                  Occupational RIASEC interest codes are from O*NET OnLine, National Center for
                  O*NET Development.{' '}
                  <a
                    href="https://www.onetonline.org/help/license"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    O*NET attribution and licence ↗
                  </a>{' '}
                  No endorsement or Malaysian eligibility is implied.
                </p>
              </>
            )}
          </div>
        </details>
      </div>
    </div>
  );
}
export default CareerDetail;
