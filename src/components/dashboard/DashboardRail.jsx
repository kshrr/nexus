import { Link } from 'react-router-dom';
import { Icon } from '@/components/ui';
import { DeadlineBadge } from '@/components/scholarship/DeadlineBadge';
import { buildSuggestions } from '@/lib/chatSuggestions';
import { savePendingQuestion } from '@/lib/chatPending';
import { eligibilityInputs } from '@/lib/eligibilityInputs';

function Card({ id, title, to, linkLabel, className = '', children }) {
  return (
    <section className={`dash-card ${className}`.trim()} aria-labelledby={id}>
      <header>
        <h2 id={id}>{title}</h2>
        {to && (
          <Link to={to} className="dash-link">
            {linkLabel}
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

/** Scholarships the student meets at least half the checks for, soonest deadline first. */
export function ScholarshipsCard({ scholarships, profile, gradeCount = 0 }) {
  const { items, loading, error } = scholarships;
  const inputs = eligibilityInputs({
    nationality: profile?.nationality,
    educationLevel: profile?.education_level,
    careerGoal: profile?.career_goal,
    targetIndustry: profile?.target_industry,
    birthYear: profile?.birth_year,
    householdIncomeBand: profile?.household_income_band,
    gradeCount,
  });
  const done = inputs.filter((item) => item.done).length;
  const missing = inputs.filter((item) => !item.done);
  return (
    <Card
      id="dash-scholarships"
      title="Scholarships for you"
      to="/scholarships"
      linkLabel="See all"
      className="is-scholarships"
    >
      {loading ? (
        <p className="dash-note">Checking which scholarships you match…</p>
      ) : error ? (
        <p className="dash-note">Scholarship matches are unavailable right now.</p>
      ) : items.length === 0 ? (
        <p className="dash-note">
          Nothing matches yet. Add a few profile details below to check more scholarships.
        </p>
      ) : (
        <ul className="dash-list">
          {items.map((item) => (
            <li key={item.id}>
              <Link to={`/scholarships/${item.id}`}>
                <strong>{item.name}</strong>
                <small>{item.provider}</small>
                <span className="dash-list-meta">
                  <DeadlineBadge deadline={item.deadline} />
                  <em>
                    Meets {item.satisfied} of {item.checkable}
                  </em>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {missing.length > 0 && (
        <p className="dash-nudge">
          {done} of {inputs.length} profile details added.{' '}
          <Link to="/profile" state={{ tab: missing[0].tab }}>
            Add {missing[0].label.toLowerCase()}
          </Link>
          {missing.length > 1 && ` and ${missing.length - 1} more`} to check more requirements.
        </p>
      )}
    </Card>
  );
}

const SAVED_LINKS = { scholarship: 'scholarships', course: 'courses', career: 'careers' };
const SAVED_LABELS = { scholarship: 'Scholarship', course: 'Course', career: 'Career' };

export function SavedCard({ saved }) {
  return (
    <Card
      id="dash-saved"
      title="Your saved items"
      to="/saved"
      linkLabel="See all"
      className="is-saved"
    >
      {saved.loading ? (
        <p className="dash-note">Loading your saved items…</p>
      ) : saved.error ? (
        <p className="dash-note">Your saved items are unavailable right now.</p>
      ) : saved.total === 0 ? (
        <p className="dash-note">
          Save a course, career or scholarship with the bookmark and it will wait here.
        </p>
      ) : (
        <ul className="dash-list is-plain">
          {saved.latest
            .filter((item) => item.name)
            .map((item) => (
              <li key={`${item.type}-${item.id}`}>
                <Link to={`/${SAVED_LINKS[item.type]}/${item.id}`}>
                  <strong>{item.name}</strong>
                  <small>{SAVED_LABELS[item.type]}</small>
                </Link>
              </li>
            ))}
        </ul>
      )}
    </Card>
  );
}

/** A thumbnail of the portfolio and the button that opens the passport-photo step. */
export function PortfolioCard({ ready, onOpen }) {
  return (
    <section className="dash-card is-wide is-portfolio" aria-labelledby="dash-portfolio">
      <div className="dash-sheet" aria-hidden="true">
        <i />
        <b />
        <u />
        <u />
        <u />
      </div>
      <div className="dash-wide-copy">
        <h2 id="dash-portfolio">Your student portfolio</h2>
        <p>
          A two-page PDF with your photo, interests, results and matches, to download and talk
          through with a parent or teacher.
        </p>
        {!ready && <p className="dash-note">Finish the interest assessment first.</p>}
      </div>
      <button type="button" className="dash-button" onClick={onOpen} disabled={!ready}>
        Make my portfolio <Icon name="arrowRight" className="h-4 w-4" />
      </button>
    </section>
  );
}

/** Opens the chat with the question already typed in; the student presses Send. */
export function AskNexusCard({ riasec, strengths, recommendationCount }) {
  const questions = buildSuggestions({
    hollandCode: riasec?.holland_code,
    strengths: strengths.filter((s) => s.strength === 'strong').map((s) => s.name),
    recommendationCount,
  }).slice(0, 2);
  function ask(question) {
    if (question) savePendingQuestion(question);
    window.dispatchEvent(new CustomEvent('nexus:open-chat'));
  }
  return (
    <Card id="dash-ask" title="Not sure what to ask?" className="is-ask">
      <ul className="dash-ask">
        {questions.map((question) => (
          <li key={question}>
            <button type="button" onClick={() => ask(question)}>
              <Icon name="sparkles" className="h-4 w-4" />
              {question}
            </button>
          </li>
        ))}
        <li>
          <button type="button" className="is-own" onClick={() => ask()}>
            <Icon name="chat" className="h-4 w-4" />
            Ask your own question
          </button>
        </li>
      </ul>
    </Card>
  );
}
