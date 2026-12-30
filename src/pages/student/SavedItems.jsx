import { useEffect, useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Select } from '@/components/ui';
import { RailTabs } from '@/components/journey/RailTabs';
import { ErrorState, LoadingState } from '@/components/feedback';
import { DeadlineBadge } from '@/components/scholarship/DeadlineBadge';
import { APPLICATION_STATUSES, useSavedItems } from '@/hooks/useSavedItems';
import { supabase } from '@/lib/supabase';
import { config } from '@/config/env';
import { daysUntil } from '@/lib/format';
import '@/styles/saved-page.css';

const TABS = [
  { id: 'scholarship', label: 'Scholarships' },
  { id: 'course', label: 'Courses' },
  { id: 'career', label: 'Careers' },
];

const LINKS = { scholarship: 'scholarships', course: 'courses', career: 'careers' };
const BROWSE = {
  scholarship: { to: '/scholarships', label: 'Browse scholarships' },
  course: { to: '/courses', label: 'Browse courses' },
  career: { to: '/careers', label: 'Browse careers' },
};

/**
 * Saved items and application tracking (FR-DASH-02 / FR-DASH-03, ui-spec §3.14).
 *
 * `saved_items.item_id` is polymorphic and carries no foreign key (§3.4), so the
 * referenced records are resolved in a second query per type.
 * Scholarships sort by deadline ascending — the most urgent first.
 */
export function SavedItems() {
  const [tab, setTab] = useState('scholarship');
  const tabsId = useId();
  const saved = useSavedItems();
  const [details, setDetails] = useState({});
  const [loadingDetails, setLoadingDetails] = useState(true);

  const ids = useMemo(() => {
    const out = { scholarship: [], course: [], career: [] };
    for (const item of saved.items) out[item.item_type]?.push(item.item_id);
    return out;
  }, [saved.items]);

  useEffect(() => {
    let alive = true;
    if (!config.isConfigured || saved.loading) return () => {};
    (async () => {
      setLoadingDetails(true);
      const map = {};
      const [sch, crs, car] = await Promise.all([
        ids.scholarship.length
          ? supabase
              .from('scholarships')
              .select('id, name, provider, deadline, status')
              .in('id', ids.scholarship)
          : Promise.resolve({ data: [] }),
        ids.course.length
          ? supabase
              .from('courses')
              .select('id, name, field_of_study, universities(name)')
              .in('id', ids.course)
          : Promise.resolve({ data: [] }),
        ids.career.length
          ? supabase.from('careers').select('id, name, field').in('id', ids.career)
          : Promise.resolve({ data: [] }),
      ]);
      for (const row of sch.data ?? []) map[row.id] = { type: 'scholarship', ...row };
      for (const row of crs.data ?? [])
        map[row.id] = { type: 'course', ...row, university: row.universities?.name };
      for (const row of car.data ?? []) map[row.id] = { type: 'career', ...row };
      if (!alive) return;
      setDetails(map);
      setLoadingDetails(false);
    })();
    return () => {
      alive = false;
    };
  }, [ids, saved.loading]);

  const rows = useMemo(() => {
    const list = saved.items.filter((i) => i.item_type === tab);
    if (tab !== 'scholarship') return list;
    return [...list].sort((a, b) => {
      const da = daysUntil(details[a.item_id]?.deadline);
      const db = daysUntil(details[b.item_id]?.deadline);
      if (da == null && db == null) return 0;
      if (da == null) return 1;
      if (db == null) return -1;
      return da - db;
    });
  }, [saved.items, tab, details]);

  const header = (
    <header className="saved-header">
      <h1>Saved</h1>
      <p>Everything you’ve bookmarked, and where each application stands.</p>
    </header>
  );

  if (saved.loading || loadingDetails) {
    return (
      <div className="saved-page">
        {header}
        <LoadingState rows={2} />
      </div>
    );
  }

  if (saved.error) {
    return (
      <div className="saved-page">
        {header}
        <ErrorState message={saved.error.message} onRetry={saved.reload} />
      </div>
    );
  }

  const tabs = TABS.map((item) => ({
    ...item,
    count: saved.items.filter((entry) => entry.item_type === item.id).length,
  }));

  return (
    <div className="saved-page">
      {header}
      <RailTabs id={tabsId} tabs={tabs} active={tab} onChange={setTab} label="Saved items" />

      {rows.length === 0 ? (
        <div className="saved-empty" id={`${tabsId}-${tab}-panel`} role="tabpanel">
          <h2>Nothing saved yet</h2>
          <p>Save scholarships, courses and careers to track them here.</p>
          <Link to={BROWSE[tab].to} className="saved-button">
            {BROWSE[tab].label}
          </Link>
        </div>
      ) : (
        <ul
          className="saved-list"
          id={`${tabsId}-${tab}-panel`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-${tab}`}
        >
          {rows.map((item) => {
            const detail = details[item.item_id];
            const href = detail ? `/${LINKS[item.item_type]}/${item.item_id}` : null;
            return (
              <li key={item.id} className="saved-row">
                <div className="saved-row-main">
                  <h2>
                    {href ? (
                      <Link to={href}>{detail.name}</Link>
                    ) : (
                      (detail?.name ?? 'This record is no longer available')
                    )}
                  </h2>
                  <p>
                    {detail?.provider ??
                      detail?.university ??
                      detail?.field ??
                      detail?.field_of_study ??
                      ''}
                  </p>
                  {item.item_type === 'scholarship' && detail && (
                    <DeadlineBadge
                      deadline={detail.deadline}
                      expired={detail.status === 'expired'}
                    />
                  )}
                </div>
                <div className="saved-row-actions">
                  {item.item_type === 'scholarship' && (
                    <Select
                      label="Application status"
                      options={APPLICATION_STATUSES}
                      value={item.application_status ?? 'saved'}
                      onChange={(e) => saved.setStatus(item.id, e.target.value)}
                    />
                  )}
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => saved.remove(item.item_type, item.item_id)}
                  >
                    Remove
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default SavedItems;
