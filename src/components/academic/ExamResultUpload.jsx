import { useState } from 'react';
import { EXAM_PRESETS } from '@/types';
import { examLabel } from '@/lib/academicAverage';
import { ExamSelect } from './ExamSelect';
import { SpmResultUpload } from './SpmResultUpload';

/**
 * Read a result slip for a chosen examination. The student says which exam the slip is from
 * (Form 4 mid-year, Form 4 final, trial, SPM, or one they name), the photo is read on this device,
 * and the grades found go into that exam's column for them to check.
 *
 * @param {{
 *   subjects: { code: string, name: string }[],
 *   examLabels?: Record<string, string>,
 *   knownExams?: string[],
 *   initialExam?: string,   which exam the slip is from to begin with (one with no grades yet)
 *   onDetected: (exam: { key: string, label: string, custom: boolean }, results: { code: string, grade: string }[]) => void,
 *   recognise?: (file: File, onProgress: (p: number) => void) => Promise<string>,
 * }} props
 */
export function ExamResultUpload({
  subjects,
  examLabels = {},
  knownExams = [],
  initialExam = 'spm_actual',
  onDetected,
  recognise,
}) {
  const [exam, setExam] = useState({
    key: initialExam,
    label: examLabel(initialExam, examLabels).replace(/ · .*$/, ''),
    custom: initialExam.startsWith('custom_'),
  });
  const customKnown = knownExams
    .filter((key) => key.startsWith('custom_'))
    .map((key) => ({ value: key, label: examLabel(key, examLabels) }));
  const options = [
    ...EXAM_PRESETS.map((preset) => ({
      value: preset.value,
      label: `${preset.label} · ${preset.malay}`,
    })),
    ...customKnown,
  ];
  return (
    <div className="rail-upload-card">
      <ExamSelect
        label="Which exam is the slip from?"
        options={options}
        initial={initialExam}
        onChange={(next) => setExam(next && { ...next, label: next.label.replace(/ · .*$/, '') })}
      />
      {exam ? (
        <SpmResultUpload
          subjects={subjects}
          examName={exam.label}
          recognise={recognise}
          onDetected={(results) => onDetected(exam, results)}
        />
      ) : (
        <p className="rail-inline-note">Choose or name the exam, then add your slip.</p>
      )}
    </div>
  );
}

export default ExamResultUpload;
