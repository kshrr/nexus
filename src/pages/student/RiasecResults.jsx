import { useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState } from '@/components/ui';
import { ErrorState, LoadingState } from '@/components/feedback';
import { RailPageHeader } from '@/components/journey/RailPageHeader';
import { RiasecPortrait } from '@/components/riasec/RiasecPortrait';
import { RiasecRadarChart } from '@/components/riasec/RiasecRadarChart';
import { InfoTip } from '@/components/academic/InfoTip';
import { DimensionScoreList } from '@/components/riasec/DimensionScoreList';
import { resultToScores, useInterpretation, useRiasecResult } from '@/hooks/useRiasec';
import { useAuth } from '@/context/useAuth';
import { formatDate } from '@/lib/format';
import { RIASEC_DIMENSIONS } from '@/types';

const DETAIL_SECTIONS = [
  { id: 'traits', label: 'Traits' },
  { id: 'career_fields', label: 'Career fields' },
  { id: 'academic_areas', label: 'Study areas' },
];
const RANKS = ['Strongest', 'Second', 'Third'];
const points = (value) =>
  String(value ?? '')
    .split(/;\s*|\n+|(?<=[.!?])\s+/u)
    .map((s) => s.trim())
    .filter(Boolean);

export function RiasecResults() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { result, loading, error, reload } = useRiasecResult();
  const { blocks, loading: loadingBlocks } = useInterpretation(result?.holland_code);
  const [selectedLetter, setSelectedLetter] = useState(null);
  const detailId = useId();
  const selected = blocks.find((b) => b.letter === selectedLetter) ?? blocks[0];
  const heading = (
    <RailPageHeader
      station="01"
      label="INTEREST STATION"
      title="Your interest profile"
      description={
        result ? (
          <>
            Completed {formatDate(result.completed_at)} · a guide to what interests you
            <InfoTip align="start" wide label="About this interest test">
              <strong>About this test</strong>
              <span>
                It has 36 short statements about activities, such as building something or helping
                someone. You rated how much you would enjoy each one, from 0 to 4.
              </span>
              <span>
                Each of the six interests has 6 statements, so every interest is scored out of 24.
              </span>
              <span>
                It shows what you enjoy, not what you are good at. There are no right or wrong
                answers, and it is not a personality or ability test.
              </span>
              <span>Interests change as you do, so you can retake it whenever you like.</span>
            </InfoTip>
          </>
        ) : (
          'Discover the activities and work environments that interest you.'
        )
      }
      actions={
        result && (
          <Button variant="secondary" onClick={() => navigate('/find-your-path/assessment')}>
            Retake
          </Button>
        )
      }
    />
  );

  if (loading)
    return (
      <div className="rail-journey-page">
        {heading}
        <LoadingState rows={2} />
      </div>
    );
  if (error)
    return (
      <div className="rail-journey-page">
        {heading}
        <ErrorState
          title="We couldn’t load your interest profile"
          message={error.message}
          onRetry={reload}
        />
      </div>
    );
  if (!result)
    return (
      <div className="rail-journey-page">
        {heading}
        <EmptyState
          title="Take the assessment to see your profile"
          description="36 short questions, about 8 minutes. Your journey starts with your interests."
          action={
            <Button onClick={() => navigate('/find-your-path/assessment')}>Start assessment</Button>
          }
        />
      </div>
    );

  return (
    <div className="rail-journey-page rail-results-page">
      {heading}
      <section className="rail-profile-ticket" aria-label="Interest score overview">
        <div className="rail-code-stub">
          <div className="rail-code-intro">
            <span className="rail-code-label">
              YOUR HOLLAND CODE
              <InfoTip align="start" wide label="What a Holland code is">
                <strong>What is a Holland code?</strong>
                <span>
                  Three letters for the kinds of activities you enjoy most, strongest first. Each
                  letter is one of six interests: Realistic, Investigative, Artistic, Social,
                  Enterprising and Conventional (RIASEC).
                </span>
                <span>
                  The psychologist John Holland found that people tend to enjoy studies and work
                  that match their interests. Your code is a starting point for exploring courses
                  and careers, not a rule about what you must choose.
                </span>
                <span>If two interests score the same, they are ordered R, I, A, S, E, C.</span>
              </InfoTip>
            </span>
            <p>Your three strongest interests, strongest first.</p>
          </div>
          <strong className="sr-only">{result.holland_code}</strong>
          <ol className="rail-code-tiles" aria-hidden="true">
            {result.holland_code.split('').map((letter, index) => (
              <li key={`${letter}-${index}`}>
                <small>{RANKS[index]}</small>
                <b>{letter}</b>
                <span>{RIASEC_DIMENSIONS[letter]}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="rail-profile-chart" role="region" aria-label="Your profile map">
          <div className="rail-tip-heading">
            <h2>Your profile map</h2>
            <InfoTip align="start" wide label="How to read the profile map">
              <strong>How to read the map</strong>
              <span>
                Each corner is one interest. The further the shape reaches towards a corner, the
                higher you scored there: 0 at the centre and 24 at the edge.
              </span>
              <span>
                A shape that stretches in one or two directions shows a clear leaning. A rounder
                shape means your interests are spread out.
              </span>
            </InfoTip>
          </div>
          <RiasecRadarChart scores={resultToScores(result)} />
        </div>
        <section className="rail-profile-scores">
          <div className="rail-tip-heading">
            <h2>Your six scores</h2>
            <InfoTip wide label="How the six scores work">
              <strong>Your six scores</strong>
              <span>
                Every interest is scored out of 24. Your three highest scores make your Holland
                code.
              </span>
              <span>
                A small gap between two scores means they are close, so the order of those letters
                could change if you took the test again.
              </span>
            </InfoTip>
          </div>
          <DimensionScoreList scores={resultToScores(result)} />
        </section>
      </section>
      <div className="rail-section-caption">
        <h2>Meet your leading interests</h2>
        <span>Choose a card to explore ↓</span>
      </div>
      {loadingBlocks ? (
        <LoadingState rows={1} />
      ) : blocks.length === 0 ? (
        <p className="rail-inline-note">
          Detailed interpretations are unavailable. Your six scores are shown above.
        </p>
      ) : (
        <>
          <div className="rail-interest-cards">
            {blocks.map((block, index) => (
              <button
                type="button"
                key={block.letter}
                className={`rail-interest-card rail-interest-card--portrait${selected?.letter === block.letter ? ' is-selected' : ''}`}
                aria-pressed={selected?.letter === block.letter}
                aria-controls={detailId}
                onClick={() => setSelectedLetter(block.letter)}
              >
                <span className="rail-interest-card-top">
                  <span>{String(index + 1).padStart(2, '0')} / LEADING INTEREST</span>
                  <b>{block.letter}</b>
                </span>
                <RiasecPortrait letter={block.letter} />
                <span className="rail-interest-card-name">
                  {block.name}
                  <span aria-hidden="true">{selected?.letter === block.letter ? '✓' : '↗'}</span>
                </span>
              </button>
            ))}
          </div>
          {selected && (
            <section
              className="rail-interest-detail"
              aria-label={`${selected.name} interpretation`}
              id={detailId}
            >
              <p className="sr-only" role="status">
                Showing {selected.name} details
              </p>
              <div className="rail-detail-heading">
                <span className="rail-small-letter">{selected.letter}</span>
                <h2>Inside your {selected.name.toLowerCase()} interests</h2>
              </div>
              <ul className="rail-interest-summary">
                {points(selected.summary).map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
              <div className="rail-interest-sections">
                {DETAIL_SECTIONS.map((section, index) => (
                  <section
                    key={section.id}
                    className="rail-interest-section"
                    aria-labelledby={`${detailId}-${section.id}`}
                  >
                    <h3 id={`${detailId}-${section.id}`}>
                      <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                      {section.label}
                    </h3>
                    <ul className="rail-point-list">
                      {points(selected[section.id]).map((point, i) => (
                        <li key={i}>{point}</li>
                      ))}
                    </ul>
                    {!points(selected[section.id]).length && (
                      <p>No details available for this section.</p>
                    )}
                  </section>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      <footer className="rail-next-connection">
        <div>
          <span>NEXT CONNECTION</span>
          <p>Interests are a starting point, not a fixed destination.</p>
        </div>
        <div>
          {profile?.education_level === 'spm' && (
            <Button variant="secondary" onClick={() => navigate('/find-your-path/academic')}>
              Add academic results
            </Button>
          )}
          <Button onClick={() => navigate('/recommendations')}>See recommendations →</Button>
        </div>
      </footer>
    </div>
  );
}
export default RiasecResults;
