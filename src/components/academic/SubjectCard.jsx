import { pointsToGrade, strengthLabel } from '@/lib/format';

/**
 * One subject in the strength grid (FR-ACAD-04 / AC-18, ui-spec §3.8).
 * Shows the strength label, the average grade and the number of examinations
 * counted — all three are required by §3.4.2. The exam count matters: it tells
 * the student that a "Strong" from one exam is weaker evidence than one from
 * three, without the system having to say so.
 *
 * The level is a word and a colour, never a colour alone. For a strong subject, `fields` says
 * what kind of courses it often leads towards.
 *
 * @param {{
 *   subject: { name: string, strength: string, averagePoints: number, examCount: number },
 *   fields?: string | null,
 * }} props
 */
export function SubjectCard({ subject, fields = null }) {
  return (
    <div className={`rail-subject is-${subject.strength}`}>
      <p className="rail-subject-name">{subject.name}</p>
      <span className="rail-level">{strengthLabel(subject.strength)}</span>
      <p className="rail-subject-grade">
        {pointsToGrade(subject.averagePoints)} · {subject.examCount}{' '}
        {subject.examCount === 1 ? 'exam' : 'exams'}
      </p>
      {fields && <p className="rail-subject-fields">Can lead towards {fields}.</p>}
    </div>
  );
}

export default SubjectCard;
