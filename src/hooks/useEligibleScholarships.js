import { useMemo } from 'react';
import { useScholarships } from '@/hooks/useScholarships';
import { useScholarshipMatches } from '@/hooks/useScholarshipMatches';

/**
 * Scholarships the student meets at least half of the checkable requirements for, soonest
 * deadline first (those without a deadline last, best match first). Uses the same
 * eligibility checks as the Scholarships tab.
 *
 * @param {{ limit?: number }} options
 */
export function useEligibleScholarships({ limit = 3 } = {}) {
  const catalog = useScholarships({});
  const matches = useScholarshipMatches({ enabled: catalog.items.length > 0 });
  const loading = catalog.loading || catalog.loadingMore || matches.loading;
  const error = catalog.error || matches.error || null;
  const { items: catalogItems } = catalog;
  const { byId } = matches;
  const { items, byScore } = useMemo(() => {
    const today = new Date().setHours(0, 0, 0, 0);
    const eligible = catalogItems
      .map((scholarship) => ({ scholarship, match: byId(scholarship.id) }))
      .filter(
        ({ scholarship, match }) =>
          match &&
          match.checkable_count > 0 &&
          match.eligibility_score >= 50 &&
          scholarship.status === 'active' &&
          (!scholarship.deadline || new Date(scholarship.deadline).getTime() >= today)
      );
    const shape = ({ scholarship, match }) => ({
      id: scholarship.id,
      name: scholarship.name,
      provider: scholarship.provider,
      deadline: scholarship.deadline,
      satisfied: match.satisfied_count,
      checkable: match.checkable_count,
    });
    const time = (row) =>
      row.scholarship.deadline ? new Date(row.scholarship.deadline).getTime() : Infinity;
    return {
      items: [...eligible]
        .sort((a, b) => time(a) - time(b) || b.match.eligibility_score - a.match.eligibility_score)
        .slice(0, limit)
        .map(shape),
      byScore: [...eligible]
        .sort((a, b) => b.match.eligibility_score - a.match.eligibility_score)
        .slice(0, limit + 3)
        .map(shape),
    };
  }, [catalogItems, byId, limit]);
  return { items, byScore, loading, error };
}
