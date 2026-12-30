import { Link } from 'react-router-dom';
import { Card, Spinner } from '@/components/ui';

/**
 * The eligibility check (FR10 / AC-31 / AC-32, architecture.md §10.6, ui-spec §3.11).
 *
 * Three states, and the third is the important one:
 *   ✓ satisfied    green
 *   ✕ unsatisfied  red, with a hint saying what to do where one is available
 *   – unknown      grey, "we can't check this"
 *
 * An `unknown` criterion is NEVER rendered as a failure. Showing a false ✕ on
 * something Nexus cannot verify could stop a student applying for a scholarship
 * they actually qualify for — a real harm, and the reason this is a design
 * decision rather than an implementation detail.
 *
 * Layout: the requirements Nexus can check come first, with the result. The ones
 * it cannot check sit in a collapsed group, because the full provider wording is
 * already on the page beside this panel; repeating all of it here only buries the
 * few results that matter.
 *
 * A signed-out visitor sees the panel blurred behind a sign-in button: matching
 * needs a profile (Conflict C-09 resolution), and the requirements themselves are
 * public and shown in full on the page.
 *
 * @param {{
 *   criteria: { id: string, label: string, is_checkable: boolean }[],
 *   match: { checklist: any[], satisfied_count: number, checkable_count: number } | null,
 *   authenticated: boolean,
 *   loading?: boolean,
 *   error?: { message: string } | null,
 * }} props
 */
export function EligibilityChecklist({ criteria, match, authenticated, loading, error }) {
  // --- anonymous: blurred preview behind a sign-in button -------------------
  if (!authenticated) {
    const preview = [...criteria].sort((a, b) => Number(b.is_checkable) - Number(a.is_checkable));
    const rows = preview.length
      ? preview.slice(0, 5)
      : [1, 2, 3, 4].map((n) => ({ id: n, label: '' }));
    return (
      <Card variant="titled" title="Eligibility check" className="eligibility-card is-locked">
        <div className="eligibility-locked">
          <ul className="eligibility-list" aria-hidden="true">
            {rows.map((c) => (
              <li key={c.id} data-status="unknown">
                <span className="eligibility-mark">•</span>
                <span className="eligibility-body">
                  <span className="eligibility-text">{c.label || 'Requirement to check'}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="eligibility-gate">
            <p>Sign in to see which of these requirements you already meet.</p>
            <div className="eligibility-gate-actions">
              <Link to="/login" className="eligibility-signin">
                Sign in
              </Link>
              <Link to="/register" className="eligibility-register">
                Create account
              </Link>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card variant="titled" title="Eligibility check" className="eligibility-card">
        <div className="flex items-center gap-2 text-body-sm text-ink-500">
          <Spinner size="sm" /> Checking your profile…
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card variant="titled" title="Eligibility check" className="eligibility-card">
        <p className="text-body-sm text-rust-600">
          We couldn&rsquo;t check your eligibility just now. The requirements are still listed
          below.
        </p>
        <ul className="eligibility-list">
          {criteria.map((c) => (
            <Row key={c.id} item={{ label: c.label, status: 'unknown' }} />
          ))}
        </ul>
      </Card>
    );
  }

  if (criteria.length === 0) {
    return (
      <Card variant="titled" title="Eligibility check" className="eligibility-card">
        <p className="text-body-sm text-ink-700">
          No eligibility requirements have been recorded for this scholarship yet. Check the
          provider&rsquo;s page for the conditions.
        </p>
      </Card>
    );
  }

  const checklist = match?.checklist ?? [];
  const checked = checklist.filter((item) => item.status !== 'unknown');
  const unchecked = checklist.filter((item) => item.status === 'unknown');
  const checkable = match?.checkable_count ?? 0;
  const met = match?.satisfied_count ?? 0;

  return (
    <Card variant="titled" title="Eligibility check" className="eligibility-card">
      {match && checkable > 0 ? (
        <div className="eligibility-summary">
          <p className="text-body text-ink-900">
            You meet{' '}
            <span className="font-medium tabular-nums">
              {met} of {checkable}
            </span>{' '}
            requirements we can check
          </p>
          <div className="eligibility-meter" aria-hidden="true">
            <span style={{ width: `${Math.round((met / checkable) * 100)}%` }} />
          </div>
        </div>
      ) : (
        <p className="text-body-sm text-ink-700">
          None of these requirements can be checked from your profile.
        </p>
      )}

      {checked.length > 0 && (
        <ul className="eligibility-list">
          {checked.map((item) => (
            <Row key={item.criterion_id} item={item} />
          ))}
        </ul>
      )}

      {unchecked.length > 0 && (
        <details className="eligibility-more" open={checked.length === 0}>
          <summary>
            {unchecked.length} more {unchecked.length === 1 ? 'condition' : 'conditions'} Nexus
            can&rsquo;t verify
          </summary>
          <p className="eligibility-more-note">
            Read these in full in the sections beside this panel and on the provider&rsquo;s page.
          </p>
          <ul className="eligibility-list">
            {unchecked.map((item) => (
              <Row key={item.criterion_id} item={item} />
            ))}
          </ul>
        </details>
      )}

      <p className="eligibility-note">
        This is a guide, not a decision. Always confirm the conditions on the provider&rsquo;s
        official page before applying.
      </p>
    </Card>
  );
}

function Row({ item }) {
  const [, group, text] = /^(General condition|Academic condition):\s*(.+)$/.exec(
    item.label ?? ''
  ) ?? [null, null, item.label];
  return (
    <li data-status={item.status}>
      <span aria-hidden="true" className="eligibility-mark">
        {item.status === 'satisfied' ? '✓' : item.status === 'unsatisfied' ? '✕' : '–'}
      </span>
      <span className="eligibility-body">
        <span className="sr-only">
          {item.status === 'satisfied'
            ? 'Met: '
            : item.status === 'unsatisfied'
              ? 'Not met: '
              : 'Cannot be checked: '}
        </span>
        {group && <span className="eligibility-tag">{group.replace(' condition', '')}</span>}
        <span className="eligibility-text">{text}</span>
        {item.hint && <span className="eligibility-hint">{item.hint}</span>}
        {item.status !== 'satisfied' &&
          /profile|results|goal|recommendations/i.test(item.hint ?? '') && (
            <Link to="/profile" className="eligibility-link">
              Update your profile
            </Link>
          )}
      </span>
    </li>
  );
}

export default EligibilityChecklist;
