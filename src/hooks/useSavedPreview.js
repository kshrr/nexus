import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { config } from '@/config/env';
import { useSavedItems } from '@/hooks/useSavedItems';

const LATEST = 4;

/**
 * The student's saved items: a count per kind and the names of the latest few, for the
 * dashboard. Saved items hold only an id and a type, so the names are looked up in a
 * second step (the same way the Saved page does it).
 */
export function useSavedPreview() {
  const saved = useSavedItems();
  const [names, setNames] = useState({});
  const [loadingNames, setLoadingNames] = useState(true);

  const latest = useMemo(
    () => saved.items.slice(0, LATEST).map((item) => ({ type: item.item_type, id: item.item_id })),
    [saved.items]
  );
  const counts = useMemo(() => {
    const out = { scholarship: 0, course: 0, career: 0 };
    for (const item of saved.items) if (item.item_type in out) out[item.item_type] += 1;
    return out;
  }, [saved.items]);

  useEffect(() => {
    if (saved.loading) return undefined;
    if (!config.isConfigured || latest.length === 0) {
      setNames({});
      setLoadingNames(false);
      return undefined;
    }
    let alive = true;
    const ids = (type) => latest.filter((item) => item.type === type).map((item) => item.id);
    (async () => {
      try {
        const [scholarships, courses, careers] = await Promise.all([
          ids('scholarship').length
            ? supabase.from('scholarships').select('id, name').in('id', ids('scholarship'))
            : { data: [] },
          ids('course').length
            ? supabase.from('courses').select('id, name').in('id', ids('course'))
            : { data: [] },
          ids('career').length
            ? supabase.from('careers').select('id, name').in('id', ids('career'))
            : { data: [] },
        ]);
        if (!alive) return;
        const map = {};
        for (const row of scholarships.data ?? []) map[row.id] = row.name;
        for (const row of courses.data ?? []) map[row.id] = row.name;
        for (const row of careers.data ?? []) map[row.id] = row.name;
        setNames(map);
      } catch {
        if (alive) setNames({});
      } finally {
        if (alive) setLoadingNames(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [saved.loading, latest]);

  return {
    total: saved.items.length,
    counts,
    latest: latest.map((item) => ({ ...item, name: names[item.id] ?? null })),
    loading: saved.loading || loadingNames,
    error: saved.error,
  };
}
