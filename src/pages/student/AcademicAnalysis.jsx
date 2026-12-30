import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RailPageHeader } from '@/components/journey/RailPageHeader';
import { Alert, Button, EmptyState, Icon } from '@/components/ui';
import { LoadingState } from '@/components/feedback';
import { GradeEntryTable } from '@/components/academic/GradeEntryTable';
import { AcademicTrendChart } from '@/components/academic/AcademicTrendChart';
import { ExamResultUpload } from '@/components/academic/ExamResultUpload';
import { ExamSelect } from '@/components/academic/ExamSelect';
import { InfoTip } from '@/components/academic/InfoTip';
import { useAuth } from '@/context/useAuth';
import { useProfile } from '@/hooks/useProfile';
import { useSubjects } from '@/hooks/useSubjects';
import { useAcademicResults } from '@/hooks/useAcademicResults';
import { useJourneyState } from '@/components/journey/useJourneyState';
import { EXAM_PRESETS, GRADE_POINTS } from '@/types';
import { pluralise, pointsToGrade } from '@/lib/format';
import { examLabel, sortExams, summariseResults } from '@/lib/academicAverage';
import { SubjectCard } from '@/components/academic/SubjectCard';
import { fieldsFor, strengthSentence } from '@/lib/strengthGuidance';

const DEFAULT_EXAMS = ['form4_final', 'spm_trial', 'spm_actual'];
const SAVE_DELAY_MS = 1200;
const UNDO_MS = 15000;

const LEVELS = [
  { key: 'all', label: 'All' },
  { key: 'strong', label: 'Strong' },
  { key: 'average', label: 'Average' },
  { key: 'weak', label: 'Needs work' },
];
const LEVEL_NOTES = {
  all: 'Strong is A− or better. Average is B+ down to C+. Needs work is below C+.',
  strong: 'Strong: an average of A− or better.',
  average: 'Average: an average from B+ down to C+.',
  weak: 'Needs work: an average below C+. Practise these before you decide.',
};

const SAVE_TEXT = {
  saving: 'Saving…',
  saved: '✓ All changes saved',
  unsaved: 'Saving in a moment…',
  error: 'Couldn’t save yet. Trying again on your next change.',
};

/**
 * Academic analysis (FR06, ui-spec §3.8), one scrolling page:
 * results by exam (typed, or read from a photo of a result slip) → averages → subject strengths →
 * trend across exams.
 *
 * Averages are plain arithmetic on grade points, and the Strong / Average / Weak band is the
 * database rule `compute_subject_strengths()` (architecture.md §8.1, §8.3). This page only shows
 * what that returns; the (?) next to the average explains it.
 *
 * Changes are saved automatically a moment after the last edit, and once more when the student
 * leaves the page, so nothing typed is lost by moving on.
 *
 * The feature is restricted to SPM leavers (FR-ACAD-01 / AC-19); the gate is enforced server-side
 * too, this is the explanation layer.
 */
export function AcademicAnalysis() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { subjects } = useSubjects();
  const { replaceGrades } = useProfile();
  const {
    selectedCodes,
    grades,
    examLabels: savedLabels,
    loading: loadingGrades,
    setSelectedCodes,
    setGrades,
  } = useAcademicResults();
  const {
    strengths,
    loadingAcademics: loadingStrengths,
    reloadAcademics: reloadStrengths,
  } = useJourneyState();
  const [chosenExams, setChosenExams] = useState(null);
  const [typedLabels, setTypedLabels] = useState({});
  const [pendingExam, setPendingExam] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState(null);
  // Show the loading skeleton only the first time. Each autosave refreshes the strengths in the
  // background; swapping the whole page for a skeleton then made it flash.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!loadingGrades && !loadingStrengths) setReady(true);
  }, [loadingGrades, loadingStrengths]);
  // The grade editor is behind a button once there are grades to look at; a student with none
  // starts with it open. `null` until the first results have loaded.
  const [editing, setEditing] = useState(null);
  useEffect(() => {
    if (ready && editing === null) setEditing(selectedCodes.length === 0);
  }, [ready, editing, selectedCodes.length]);
  // A removal, or a photo that replaced typed grades, can be taken back for a little while.
  const [undo, setUndo] = useState(null);
  // which level of subject is shown in the strengths grid
  const [level, setLevel] = useState('all');
  // the two extras in the editor stay closed until the student asks for them
  const [addingExam, setAddingExam] = useState(false);
  const [slipOpen, setSlipOpen] = useState(false);
  useEffect(() => {
    if (!undo) return undefined;
    const timeout = window.setTimeout(() => setUndo(null), UNDO_MS);
    return () => window.clearTimeout(timeout);
  }, [undo]);

  const isSpm = profile?.education_level === 'spm';
  const labels = useMemo(() => ({ ...savedLabels, ...typedLabels }), [savedLabels, typedLabels]);
  const examKeys = useMemo(() => {
    if (chosenExams) return chosenExams;
    const present = new Set();
    for (const code of selectedCodes) {
      for (const key of Object.keys(grades[code] ?? {})) present.add(key);
    }
    return present.size ? sortExams([...present]) : DEFAULT_EXAMS;
  }, [chosenExams, selectedCodes, grades]);

  const gradeList = useMemo(
    () =>
      selectedCodes.flatMap((code) =>
        examKeys
          .filter((key) => grades[code]?.[key])
          .map((key) => ({
            subjectCode: code,
            examType: key,
            grade: grades[code][key],
            ...(key.startsWith('custom_') && labels[key] ? { examLabel: labels[key] } : {}),
          }))
      ),
    [selectedCodes, grades, examKeys, labels]
  );

  /* ---- autosave: shortly after the last edit, and again when leaving the page ---- */
  const latest = useRef(gradeList);
  const dirty = useRef(false);
  const running = useRef(false);
  const timer = useRef(null);
  useEffect(() => {
    latest.current = gradeList;
  }, [gradeList]);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    if (running.current) return;
    running.current = true;
    let saved = false;
    try {
      while (dirty.current) {
        dirty.current = false;
        setStatus('saving');
        const { error: err } = await replaceGrades(latest.current);
        if (err) {
          dirty.current = true;
          setError(err);
          setStatus('error');
          break;
        }
        setError(null);
        setStatus('saved');
        saved = true;
      }
    } finally {
      running.current = false;
    }
    if (saved) reloadStrengths();
  }, [replaceGrades, reloadStrengths]);

  const flushRef = useRef(flush);
  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

  const touch = useCallback(() => {
    dirty.current = true;
    setStatus('unsaved');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flushRef.current(), SAVE_DELAY_MS);
  }, []);

  useEffect(() => {
    const leaving = (event) => {
      if (dirty.current || running.current) {
        flushRef.current();
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const hidden = () => {
      if (document.visibilityState === 'hidden') flushRef.current();
    };
    window.addEventListener('beforeunload', leaving);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('beforeunload', leaving);
      document.removeEventListener('visibilitychange', hidden);
      flushRef.current(); // moving to another page: save what is pending
    };
  }, []);

  /* ---- edits ---- */
  function addExam(exam) {
    if (!exam) return;
    if (exam.custom) setTypedLabels((current) => ({ ...current, [exam.key]: exam.label }));
    setChosenExams((current) => {
      const base = current ?? examKeys;
      return base.includes(exam.key) ? base : sortExams([...base, exam.key]);
    });
    setPendingExam(null);
    setAddingExam(false);
  }
  /** Put the editor back as it was before a change, and save that. */
  function offerUndo(message, before) {
    setUndo({
      message,
      restore: () => {
        setChosenExams(before.chosenExams);
        setSelectedCodes(before.selectedCodes);
        setGrades(before.grades);
        setUndo(null);
        touch();
      },
    });
  }
  const snapshot = () => ({ chosenExams, selectedCodes, grades });

  function removeExam(key) {
    const before = snapshot();
    const lost = selectedCodes.filter((code) => grades[code]?.[key]).length;
    setChosenExams((current) => (current ?? examKeys).filter((item) => item !== key));
    setGrades((current) => {
      const next = {};
      for (const [code, row] of Object.entries(current)) {
        next[code] = Object.fromEntries(Object.entries(row).filter(([examKey]) => examKey !== key));
      }
      return next;
    });
    touch();
    offerUndo(
      `Removed ${examLabel(key, labels)}${lost ? ` and its ${pluralise(lost, 'grade')}` : ''}.`,
      before
    );
  }
  function removeSubject(code) {
    const before = snapshot();
    const name = subjects.find((item) => item.code === code)?.name ?? code;
    setSelectedCodes((current) => current.filter((item) => item !== code));
    setGrades((current) => {
      const next = { ...current };
      delete next[code];
      return next;
    });
    touch();
    offerUndo(`Removed ${name} and its grades.`, before);
  }
  function detected(exam, results) {
    const before = snapshot();
    // grades already typed for this exam that the slip disagrees with
    const replaced = results.filter(
      ({ code, grade }) => grades[code]?.[exam.key] && grades[code][exam.key] !== grade
    ).length;
    addExam(exam);
    setSelectedCodes((current) => [
      ...current,
      ...results.map((result) => result.code).filter((code) => !current.includes(code)),
    ]);
    setGrades((current) => {
      const next = { ...current };
      for (const { code, grade } of results) next[code] = { ...next[code], [exam.key]: grade };
      return next;
    });
    touch();
    offerUndo(
      `Read ${pluralise(results.length, 'grade')} from your slip into ${exam.label}.${
        replaced
          ? ` ${pluralise(replaced, 'grade')} you had typed ${replaced === 1 ? 'was' : 'were'} replaced.`
          : ''
      }`,
      before
    );
  }
  function retrySave() {
    dirty.current = true;
    flushRef.current();
  }

  const heading = (
    <RailPageHeader
      station="02"
      label="Strength"
      title="Academic analysis"
      description="Add your results exam by exam. Nexus works out your averages and your strongest subjects."
      actions={
        <span className="rail-saved-label" role="status" aria-live="polite">
          {SAVE_TEXT[status] ?? ''}
        </span>
      }
    />
  );
  if (!isSpm)
    return (
      <div className="rail-journey-page">
        {heading}
        <Alert variant="info" title="Results analysis is for SPM leavers only.">
          Pre-university grading differs between programmes. Your recommendations use interests and
          goals instead.
        </Alert>
        <div className="rail-next-connection">
          <Button onClick={() => navigate('/recommendations')}>See recommendations</Button>
        </div>
      </div>
    );
  if (!ready)
    return (
      <div className="rail-journey-page">
        {heading}
        <LoadingState rows={2} />
      </div>
    );

  const summary = summariseResults(selectedCodes, grades, examKeys);
  const strong = strengths.filter((s) => s.strength === 'strong');
  const average = strengths.filter((s) => s.strength === 'average');
  const weak = strengths.filter((s) => s.strength === 'weak');
  const counts = { strong: strong.length, average: average.length, weak: weak.length };
  // if the chosen level has nothing in it any more (a grade changed), show everything
  const activeLevel = level !== 'all' && counts[level] === 0 ? 'all' : level;
  const shownStrengths =
    activeLevel === 'all' ? strengths : strengths.filter((item) => item.strength === activeLevel);
  const nameOf = Object.fromEntries(subjects.map((s) => [s.code, s.name]));
  const bandOf = Object.fromEntries(strengths.map((s) => [s.subjectCode, s.strength]));
  // The chart can draw six lines. The subjects to work on come first, then the strongest.
  const rankOf = (code) => ({ weak: 0, strong: 1, average: 2 })[bandOf[code]] ?? 3;
  const series = selectedCodes
    .map((code, index) => ({
      code,
      index,
      name: nameOf[code] ?? code,
      points: Object.fromEntries(
        examKeys
          .filter((key) => grades[code]?.[key])
          .map((key) => [key, GRADE_POINTS[grades[code][key]] ?? null])
      ),
    }))
    .filter((s) => Object.keys(s.points).length > 0)
    .sort((a, b) => rankOf(a.code) - rankOf(b.code) || a.index - b.index);
  const addable = EXAM_PRESETS.filter((preset) => !examKeys.includes(preset.value)).map(
    (preset) => ({ value: preset.value, label: `${preset.label} · ${preset.malay}` })
  );
  const examsWithGrades = examKeys.filter((key) =>
    selectedCodes.some((code) => grades[code]?.[key])
  );
  // The photo reader starts on SPM Actual, or on the first exam that has no grades yet
  const slipExam = !examsWithGrades.includes('spm_actual')
    ? 'spm_actual'
    : (examKeys.find((key) => !examsWithGrades.includes(key)) ?? 'spm_actual');
  const open = editing === true;

  return (
    <div className="rail-journey-page rail-academic-page">
      {heading}
      {error && (
        <Alert variant="error" title="We couldn’t save your results" className="mb-4">
          <p>{error.message}</p>
          <Button variant="secondary" size="sm" className="mt-3" onClick={retrySave}>
            Try saving again
          </Button>
        </Alert>
      )}

      <section className="rail-academic-hero" aria-label="Academic summary">
        <div className="rail-academic-average">
          <span>
            Overall average
            <InfoTip label="How the average is worked out">
              <strong>How it is worked out</strong>
              <span>
                Each grade is worth points: A+ 9, A 8, A− 7, B+ 6, B 5, C+ 4, C 3, D 2, E 1, G 0.
              </span>
              <span>
                Your latest results count most: SPM Actual ×4, SPM Trial ×3, Form 5 mid-year ×2,
                Form 4 exams ×1, and an exam you name yourself ×2.
              </span>
              <span>
                A subject’s average is the weighted mean of its points across the exams you add. The
                overall average is the weighted mean of all the grades you entered.
              </span>
              <span>
                Strong is 7.0 or more (A− and above). Average is 4.0 to 6.9. Needs work is below
                4.0.
              </span>
              <span>It is a fixed rule, not a prediction.</span>
            </InfoTip>
          </span>
          <strong>
            {summary.overall == null ? '—' : pointsToGrade(summary.overall)}
            {summary.overall != null && <small>{summary.overall.toFixed(1)} points</small>}
          </strong>
        </div>
        <div className="rail-academic-story">
          <p>{strengthSentence(strengths)}</p>
          {examsWithGrades.length === 1 && (
            <p className="rail-inline-note">
              Add another exam, such as your SPM Trial, to see how you are moving.
            </p>
          )}
          <div className="rail-exam-averages" aria-label="Average for each exam">
            {examKeys.map((key) => (
              <span key={key} className="rail-exam-chip">
                {examLabel(key, labels)}
                <b>
                  {summary.perExam[key] == null
                    ? '—'
                    : `${pointsToGrade(summary.perExam[key])} · ${summary.perExam[key].toFixed(1)}`}
                </b>
              </span>
            ))}
          </div>
        </div>
        <Button
          variant={open ? 'primary' : 'secondary'}
          className="rail-academic-edit"
          aria-expanded={open}
          aria-controls="acad-edit"
          onClick={() => setEditing(!open)}
        >
          {open ? 'Done editing' : 'Edit my grades'}
        </Button>
      </section>

      {undo && (
        <div className="rail-undo" role="status">
          <span>{undo.message}</span>
          <button type="button" onClick={undo.restore}>
            Undo
          </button>
        </div>
      )}

      {open && (
        <section
          id="acad-edit"
          className="rail-tab-panel rail-academic-section"
          aria-labelledby="acad-results"
        >
          <div className="rail-panel-heading">
            <h2 id="acad-results">Your results</h2>
            <span>
              Leave a grade empty if you have not taken that exam. Check every grade the photo
              reader fills in.
            </span>
            <span className="rail-saved-label is-inline" aria-hidden="true">
              {SAVE_TEXT[status] ?? ''}
            </span>
          </div>

          <div className="rail-edit-tools">
            <div className="rail-slip">
              <button
                type="button"
                className="rail-slip-toggle"
                aria-expanded={slipOpen}
                aria-controls="acad-slip"
                onClick={() => setSlipOpen(!slipOpen)}
              >
                {slipOpen ? 'Hide the photo option' : 'Have a result slip? Fill it in from a photo'}
              </button>
              {slipOpen && (
                <div id="acad-slip">
                  <ExamResultUpload
                    subjects={subjects}
                    examLabels={labels}
                    knownExams={examKeys}
                    initialExam={slipExam}
                    onDetected={detected}
                  />
                </div>
              )}
            </div>

            <div>
              <span className="rail-field-label" id="acad-exams-label">
                Exams you have grades for
              </span>
              <ul className="rail-exam-chips" aria-labelledby="acad-exams-label">
                {examKeys.map((key) => (
                  <li key={key}>
                    <span>{examLabel(key, labels)}</span>
                    <button
                      type="button"
                      aria-label={`Remove ${examLabel(key, labels)}`}
                      onClick={() => removeExam(key)}
                    >
                      <Icon name="plus" className="h-4 w-4 rotate-45" />
                    </button>
                  </li>
                ))}
                {!addingExam && (
                  <li className="is-add">
                    <button
                      type="button"
                      className="rail-chip-add"
                      onClick={() => setAddingExam(true)}
                    >
                      + Add an exam
                    </button>
                  </li>
                )}
              </ul>
              {addingExam && (
                <div className="rail-exam-adder">
                  <ExamSelect
                    label="Which exam?"
                    placeholder="Choose an exam…"
                    options={addable}
                    onChange={setPendingExam}
                  />
                  <Button
                    variant="secondary"
                    disabled={!pendingExam || examKeys.includes(pendingExam.key)}
                    onClick={() => addExam(pendingExam)}
                  >
                    Add exam
                  </Button>
                  <Button
                    variant="tertiary"
                    onClick={() => {
                      setAddingExam(false);
                      setPendingExam(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          </div>

          <div className="rail-grade-editor">
            <GradeEntryTable
              examTypes={examKeys}
              examLabels={labels}
              subjects={subjects}
              selectedCodes={selectedCodes}
              grades={grades}
              onAddSubject={(code) => {
                setSelectedCodes((c) => [...c, code]);
                touch();
              }}
              onRemoveSubject={removeSubject}
              onGradeChange={(code, examType, grade) => {
                setGrades((g) => ({ ...g, [code]: { ...g[code], [examType]: grade } }));
                touch();
              }}
            />
          </div>
        </section>
      )}

      <section className="rail-tab-panel rail-academic-section" aria-labelledby="acad-strengths">
        <div className="rail-panel-heading">
          <h2 id="acad-strengths">Your subject strengths</h2>
          <span>
            From the average of your exams
            <InfoTip label="How a subject strength is decided">
              <span>
                Each subject’s points are averaged across the exams you added, with later exams
                counting more (SPM Actual ×4, SPM Trial ×3). Strong is 7.0 or more, Average is 4.0
                to 6.9 and Needs work is below 4.0.
              </span>
            </InfoTip>
          </span>
        </div>
        {!strengths.length ? (
          <EmptyState
            title="No subjects classified yet"
            description="Add your grades with Edit my grades. They save on their own and your strengths appear here."
          />
        ) : (
          <>
            <div className="rail-levels" role="group" aria-label="Show subjects by level">
              {LEVELS.map(({ key, label }) => {
                const count = key === 'all' ? strengths.length : counts[key];
                return (
                  <button
                    key={key}
                    type="button"
                    className={`rail-levels-${key}`}
                    aria-pressed={activeLevel === key}
                    disabled={count === 0}
                    onClick={() => setLevel(key)}
                  >
                    {label} <b>{count}</b>
                  </button>
                );
              })}
            </div>
            <p className="rail-levels-note">{LEVEL_NOTES[activeLevel]}</p>
            <div className="rail-subject-grid">
              {shownStrengths.map((item) => (
                <SubjectCard
                  key={item.subjectCode}
                  subject={item}
                  fields={item.strength === 'strong' ? fieldsFor(item.domain) : null}
                />
              ))}
            </div>
            {weak.length > 0 && level !== 'strong' && level !== 'average' && (
              <p className="rail-levels-help">
                Subjects that need work are worth practising before you decide.{' '}
                <Link to="/courses">Check each course’s entry requirements</Link>.
              </p>
            )}
            {strong.length === 0 && (
              <p className="rail-inline-note">
                No subject has reached the Strong band yet. Your interests still offer pathways to
                explore.
              </p>
            )}
          </>
        )}
      </section>

      <section className="rail-tab-panel rail-academic-section" aria-labelledby="acad-trends">
        <div className="rail-panel-heading">
          <h2 id="acad-trends">Your journey across exams</h2>
          <span>{examKeys.map((key) => examLabel(key, labels)).join(' → ')}</span>
        </div>
        {series.length > 0 ? (
          <AcademicTrendChart series={series} examTypes={examKeys} examLabels={labels} />
        ) : (
          <EmptyState
            title="No exam grades to plot yet"
            description="Add grades for two or more exams to see how you are moving."
          />
        )}
      </section>

      <footer className="rail-next-connection">
        <div>
          <h2>Ready for your matches?</h2>
          <p>Your grades and your interests together shape the courses and careers we suggest.</p>
        </div>
        <Button onClick={() => navigate('/recommendations')}>See my recommendations →</Button>
      </footer>
    </div>
  );
}

export default AcademicAnalysis;
