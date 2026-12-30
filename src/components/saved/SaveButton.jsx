import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button, Icon } from '@/components/ui';
import { useAuth } from '@/context/useAuth';

/**
 * The Save button on a course or career page, the same as on a scholarship page: a pill with a
 * bookmark that says "Save this", and "Saved" once it is saved. Pressing it again removes it.
 * A visitor who is not signed in is taken to sign in, and back to this page afterwards.
 *
 * @param {{
 *   type: 'scholarship' | 'course' | 'career',
 *   id: string,
 *   saved: ReturnType<typeof import('@/hooks/useSavedItems').useSavedItems>,
 *   noun?: string,   what it is, for the error message ("course", "career")
 * }} props
 */
export function SaveButton({ type, id, saved, noun = type }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  if (!isAuthenticated) {
    return (
      <Link className="save-button is-link" to="/login" state={{ from: location }}>
        <Icon name="bookmark" className="h-4 w-4" />
        Save this
      </Link>
    );
  }

  const isSaved = saved.isSaved(type, id);

  async function toggle() {
    if (saving || saved.loading || saved.error) return;
    setSaving(true);
    setError(null);
    try {
      const outcome = await saved.toggle(type, id);
      if (outcome?.error) setError(outcome.error.message);
    } catch (err) {
      setError(err.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="save-action">
      <Button
        variant="secondary"
        className="save-button"
        onClick={toggle}
        disabled={saved.loading || Boolean(saved.error)}
        loading={saving}
        aria-pressed={isSaved}
        iconLeft={<Icon name="bookmark" />}
      >
        {isSaved ? 'Saved' : 'Save this'}
      </Button>
      {error && (
        <p className="save-error" role="alert">
          Couldn’t update your saved {noun}. {error}
        </p>
      )}
      {saved.error && (
        <p className="save-error" role="status">
          Saved status is unavailable.{' '}
          <button type="button" onClick={saved.reload}>
            Retry
          </button>
        </p>
      )}
    </div>
  );
}

export default SaveButton;
