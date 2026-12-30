import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alert, Badge, Button, Card, Icon, Skeleton } from '@/components/ui';
import { Breadcrumbs } from '@/components/layout/Breadcrumbs';
import { ErrorState } from '@/components/feedback';
import { useBreadcrumbLabel } from '@/components/layout/breadcrumbContext';
import { DeadlineBadge } from '@/components/scholarship/DeadlineBadge';
import { EligibilityChecklist } from '@/components/scholarship/EligibilityChecklist';
import { ScholarshipSections } from '@/components/scholarship/ScholarshipSections';
import { prepareSections } from '@/lib/scholarshipSections';
import { useScholarship } from '@/hooks/useScholarships';
import { useScholarshipMatches } from '@/hooks/useScholarshipMatches';
import { useSavedItems } from '@/hooks/useSavedItems';
import { useAuth } from '@/context/useAuth';
import { formatDate } from '@/lib/format';
import { EDUCATION_LEVEL_LABELS } from '@/types';
import '@/styles/rail-scholarships.css';
import '@/styles/course-catalogue.css';
import '@/styles/scholarship-catalogue.css';

/**
 * Scholarship detail (FR-SCH-04 / FR10, ui-spec §3.11).
 *
 * Public route. Everything the provider's page says is shown as cards, in the same
 * layout as a course page. The eligibility check sits beside them, so a student
 * can read a requirement and see whether they meet it at the same time.
 *
 * The application timeline from Figure 4.5 is not built: there is no data model
 * for its stages anywhere in the documents (requirements.md §9.1 / M-09), and
 * inventing stages would put fabricated dates in front of a student.
 */
export function ScholarshipDetail() {
  const { id } = useParams();
  const { isAuthenticated } = useAuth();
  const {
    scholarship,
    criteria,
    documents = [],
    sections = [],
    loading,
    error,
    reload,
  } = useScholarship(id);
  useBreadcrumbLabel(scholarship?.name);
  const [saveError, setSaveError] = useState(null);
  const [saving, setSaving] = useState(false);

  const ids = useMemo(() => (id ? [id] : []), [id]);
  const {
    byId,
    loading: matching,
    error: matchError,
  } = useScholarshipMatches({ scholarshipIds: ids, enabled: isAuthenticated && Boolean(id) });
  const saved = useSavedItems('scholarship');
  useEffect(() => {
    setSaveError(null);
  }, [id]);

  async function toggleSave() {
    if (saving || saved.loading || saved.error) return;
    setSaving(true);
    setSaveError(null);
    try {
      const outcome = await saved.toggle('scholarship', id);
      if (outcome?.error) setSaveError(outcome.error.message);
    } catch (err) {
      setSaveError(err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="course-design scholarship-detail-design course-shell" aria-busy="true">
        <Skeleton variant="text" lines={2} />
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr,340px]">
          <Skeleton variant="card" />
          <Skeleton variant="card" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="course-design scholarship-detail-design course-shell">
        <ErrorState
          title="We couldn’t load this scholarship"
          message={error.message}
          onRetry={reload}
        />
      </div>
    );
  }

  if (!scholarship) {
    return (
      <div className="course-design scholarship-detail-design course-shell text-center">
        <h1 className="text-h1 font-serif">We can’t find that scholarship</h1>
        <p className="mt-3 text-body text-ink-700">
          It may have been removed, or the link may be wrong.
        </p>
        <Link to="/scholarships" className="course-back-link mt-6">
          Browse all scholarships
        </Link>
      </div>
    );
  }

  const s = scholarship;
  const expired = s.status === 'expired';
  const match = byId(s.id);
  const applyHost = s.application_link ? safeHost(s.application_link) : null;
  const officialUrl = safeHttps(s.source_url);
  const pageSections = prepareSections(sections, s.description);

  return (
    <div className="course-design course-detail-page scholarship-detail-design">
      <div className="course-shell">
        <Link to="/scholarships" className="course-back-link">
          ← Back to scholarships
        </Link>

        <header className="course-detail-hero">
          <Breadcrumbs tone="light" />
          <Badge className="course-field-tag">Scholarship</Badge>
          <h1>{s.name}</h1>
          <p className="course-detail-institution">{s.provider}</p>
          <div className="course-detail-meta scholarship-detail-status">
            <span>
              <Icon name="clock" className="h-4 w-4" />
              <DeadlineBadge deadline={s.deadline} expired={expired} />
            </span>
            {s.funding_amount && (
              <span>
                <span className="course-mini-dot" />
                {s.funding_amount}
              </span>
            )}
          </div>
          <div className="scholarship-hero-actions">
            {officialUrl && (
              <a
                className="course-primary-button"
                href={officialUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Official scholarship page <Icon name="arrowUpRight" className="h-4 w-4" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
            {isAuthenticated && (
              <Button
                variant="secondary"
                className="scholarship-save"
                onClick={toggleSave}
                disabled={saved.loading || Boolean(saved.error)}
                loading={saving}
                aria-pressed={saved.isSaved('scholarship', s.id)}
                iconLeft={<Icon name="bookmark" />}
              >
                {saved.isSaved('scholarship', s.id) ? 'Saved' : 'Save this'}
              </Button>
            )}
            {officialUrl && (
              <p className="scholarship-checked">
                {s.last_scraped_at
                  ? `Last checked ${formatDate(s.last_scraped_at)}`
                  : 'Information taken from the provider’s page'}
              </p>
            )}
          </div>
        </header>

        {saveError && (
          <Alert variant="error" title="Couldn’t update your saved scholarship" className="mt-4">
            {saveError}
          </Alert>
        )}
        {saved.error && (
          <Alert variant="warning" className="mt-4">
            Saved-item status is unavailable.{' '}
            <Button variant="link" onClick={saved.reload}>
              Retry saved status
            </Button>
          </Alert>
        )}

        {expired && (
          <Alert variant="warning" title="This round has closed." className="mt-4">
            {s.deadline ? `The deadline was ${formatDate(s.deadline)}. ` : ''}Check the provider’s
            page for the next intake.
          </Alert>
        )}

        {s.status === 'flagged' && (
          <Alert variant="warning" title="This record is under review." className="mt-4">
            Our checks flagged something unusual in the source data. Treat the details below with
            caution and confirm everything on the provider&rsquo;s own page.
          </Alert>
        )}

        <div className="scholarship-detail-layout">
          <div className="scholarship-detail-main">
            <Card variant="titled" title="Overview" className="course-information-card">
              {s.description ? (
                <p className="scholarship-overview-text">{s.description}</p>
              ) : (
                <p className="text-body-sm text-ink-500">
                  No description has been recorded for this scholarship. The provider&rsquo;s page
                  will have the full details.
                </p>
              )}
              <dl className="scholarship-facts">
                <div>
                  <dt>Funding</dt>
                  <dd>{s.funding_amount || 'See the provider for coverage'}</dd>
                </div>
                <div>
                  <dt>Deadline</dt>
                  <dd>{s.deadline ? formatDate(s.deadline) : 'Rolling intake'}</dd>
                </div>
                <div>
                  <dt>Provider</dt>
                  <dd>{s.provider}</dd>
                </div>
              </dl>
              <div className="scholarship-detail-categories">
                <h3>Study routes</h3>
                <div className="scholarship-ticket-tags">
                  {(s.education_levels ?? []).map((level) => (
                    <Badge key={`l-${level}`}>{EDUCATION_LEVEL_LABELS[level] ?? level}</Badge>
                  ))}
                  {(s.field_of_study ?? []).map((field) => (
                    <Badge key={`f-${field}`}>{field}</Badge>
                  ))}
                  {!s.education_levels?.length && !s.field_of_study?.length && (
                    <p>Study categories have not been recorded.</p>
                  )}
                </div>
              </div>
            </Card>

            <ScholarshipSections sections={pageSections} />

            {documents.length > 0 && (
              <Card
                variant="titled"
                title="Requirement documents"
                className="course-information-card"
              >
                <p className="text-body-sm text-ink-500">
                  Part of the requirements are in these official documents from the provider.
                </p>
                <ul className="scholarship-document-list">
                  {documents.map((doc) => (
                    <li key={doc.url}>
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="scholarship-document-link"
                      >
                        <Icon name="arrowUpRight" className="h-4 w-4" />
                        <span>{doc.label}</span>
                        <span className="scholarship-document-host">{safeHost(doc.url)}</span>
                        <span className="sr-only"> (PDF, opens in a new tab)</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card variant="titled" title="Applying" className="course-information-card">
              <dl className="scholarship-application-facts">
                <div>
                  <dt>Deadline</dt>
                  <dd>{s.deadline ? formatDate(s.deadline) : 'Rolling intake'}</dd>
                </div>
                <div>
                  <dt>Provider</dt>
                  <dd>{s.provider}</dd>
                </div>
                {s.updated_at && (
                  <div>
                    <dt>Record updated</dt>
                    <dd>{formatDate(s.updated_at)}</dd>
                  </div>
                )}
              </dl>
              <div className="mt-4 flex flex-wrap gap-2">
                {s.application_link ? (
                  <a
                    href={s.application_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="course-primary-button"
                  >
                    Apply on {applyHost}
                    <Icon name="arrowUpRight" className="h-4 w-4" />
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                ) : (
                  <p className="text-body-sm text-ink-500">
                    No application link has been recorded for this scholarship yet.
                  </p>
                )}
              </div>
            </Card>

            {s.source_url && (
              <p className="scholarship-source">
                Source:{' '}
                <a href={s.source_url} target="_blank" rel="noopener noreferrer">
                  {safeHost(s.source_url)}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
                {s.last_scraped_at && ` · last checked ${formatDate(s.last_scraped_at)}`}
              </p>
            )}
          </div>

          <aside className="scholarship-detail-aside" aria-label="Your eligibility">
            <EligibilityChecklist
              criteria={criteria}
              match={match}
              authenticated={isAuthenticated}
              loading={matching}
              error={matchError}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}

function safeHttps(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.href : null;
  } catch {
    return null;
  }
}

function safeHost(url) {
  try {
    return new URL(url).host;
  } catch {
    return 'the provider’s site';
  }
}

export default ScholarshipDetail;
