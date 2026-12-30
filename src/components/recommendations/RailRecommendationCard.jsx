import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui';
import { logoFor } from '@/components/landing/universityLogos';
import { MatchScore } from './MatchScore';
import { getSectionReview, normaliseCareerEvidence } from '@/lib/careerEvidence';

export function RailRecommendationCard({ recommendation, type, rank, secondary = false }) {
  const detail = recommendation.detail;
  if (!detail) return null;
  const unmet = (recommendation.reasons ?? []).filter((reason) => !reason.satisfied).length;
  const isCourse = type === 'course';
  const evidence = normaliseCareerEvidence(detail);
  const reference = evidence.references.find(
    (ref) => ref.reference_id === recommendation.matched_reference?.reference_id
  );
  if (secondary && !reference) return null;
  const logo = isCourse ? logoFor(detail.university_name) : null;
  const meta = isCourse
    ? [
        detail.university_name,
        detail.pathway_type,
        detail.duration_months ? `${detail.duration_months} months` : null,
      ]
    : [detail.field];
  return (
    <article className="rail-recommendation-card">
      <div className="rail-rec-topline">
        <span>
          {secondary
            ? 'INTEREST OVERLAP'
            : ['COURSE-FIT', 'CAREER-FIT'].includes(recommendation.rule_id)
              ? 'INTERESTS + RESULTS'
              : 'RULE MATCH'}{' '}
          / {String(rank).padStart(2, '0')}
        </span>
        {secondary ? (
          <span className="rail-interest-match-label">Exploratory interest overlap</span>
        ) : (
          <MatchScore score={recommendation.match_score} />
        )}
      </div>
      <div className="rail-rec-title">
        {logo && <img className="rail-rec-logo" src={logo} alt="" loading="lazy" />}
        <h3>{detail.name}</h3>
      </div>
      <p className="rail-rec-meta">{meta.filter(Boolean).join(' · ')}</p>
      <p className="rail-rec-signal">
        {secondary
          ? 'Based on shared RIASEC interests, not an academic rule.'
          : unmet
            ? `${unmet} ${unmet === 1 ? 'condition' : 'conditions'} not yet met · review the details`
            : 'Explore the checked conditions below'}
      </p>
      <div className="rail-match-disclosure">
        <p className="rail-match-title">
          {secondary ? 'Why this interest match' : 'Why this match'}
        </p>
        {detail.description && !isCourse && getSectionReview(detail, 'overview') && (
          <p>{detail.description}</p>
        )}
        {secondary ? (
          <ul className="rail-point-list">
            <li>
              Shares {(recommendation.shared_letters ?? []).join(', ')} with your Holland Code.
            </li>
            <li>
              Reference occupation: {reference.name} ({reference.interest_code}).{' '}
              {reference.scope_note}
            </li>
            <li>
              Nexus exploratory heuristic, not a validated suitability score or admission decision.
            </li>
          </ul>
        ) : (
          <ul className="rail-check-list">
            {(recommendation.reasons ?? []).map((reason, index) => (
              <li
                key={`${reason.condition}-${index}`}
                className={reason.satisfied ? 'is-met' : 'is-unmet'}
              >
                <span className="rail-check-mark" aria-hidden="true">
                  {reason.satisfied ? '✓' : '✗'}
                </span>
                <span className="sr-only">{reason.satisfied ? 'Met: ' : 'Not met: '}</span>
                {reason.text}
              </li>
            ))}
          </ul>
        )}
      </div>
      <Link
        className="rail-card-link"
        to={
          isCourse
            ? `/courses/${detail.id || recommendation.target_id}`
            : `/careers/${detail.slug || detail.id || recommendation.target_id}`
        }
      >
        {isCourse ? 'Explore course' : 'Explore career pathway'}{' '}
        <Icon name="arrowRight" className="h-4 w-4" />
      </Link>
    </article>
  );
}
