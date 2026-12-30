import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui';
import { getSectionReview, normaliseCareerEvidence } from '@/lib/careerEvidence';
import { careerThemeStyle } from './careerThemes';

/** One career in the directory, styled like a course card. */
export function CareerCard({ career }) {
  const evidence = normaliseCareerEvidence(career);
  const overview = getSectionReview(career, 'overview');
  return (
    <article
      className="course-browse-card career-browse-card"
      style={careerThemeStyle(career.field)}
    >
      <div className="course-card-head">
        <p className="course-card-university career-card-field">
          <i aria-hidden="true" />
          {career.field || 'Other'}
        </p>
        <Icon name="career" className="career-card-icon" aria-hidden="true" />
      </div>
      <h3>{career.name}</h3>
      {overview ? (
        <p className="career-card-description">{career.description}</p>
      ) : (
        <p className="career-review-note">
          Content review pending. Explore only as an unverified career direction.
        </p>
      )}
      {!!evidence.references.length && (
        <div className="course-card-top" aria-label="Reference interests, U.S. occupations">
          {evidence.references.map((ref) => (
            <span
              key={ref.reference_id}
              className="course-field-tag"
              title={ref.name + ' — ' + ref.scope_note}
            >
              {ref.mapping_kind === 'example' ? 'Example: ' : ''}
              {ref.interest_code.split('').join(' · ')}
            </span>
          ))}
        </div>
      )}
      <div className="course-card-bottom">
        <Link
          to={'/careers/' + (career.slug || career.id)}
          aria-label={'Explore ' + career.name + ' pathway'}
        >
          Explore pathway <Icon name="arrowRight" className="h-4 w-4" />
        </Link>
        <span>
          {evidence.status === 'limited'
            ? 'Limited sources'
            : overview
              ? 'Source-informed'
              : 'Review pending'}
        </span>
      </div>
    </article>
  );
}
export default CareerCard;
