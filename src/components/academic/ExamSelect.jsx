import { useState } from 'react';
import { Input, Select } from '@/components/ui';
import { customExamKey } from '@/lib/academicAverage';

const OTHER = '__other';

/**
 * Pick an examination from a list, or name one that is not listed.
 * Calls `onChange({ key, label })`, or `onChange(null)` while nothing usable is chosen yet.
 *
 * @param {{
 *   label: string,
 *   options: { value: string, label: string }[],
 *   onChange: (exam: { key: string, label: string, custom: boolean } | null) => void,
 *   initial?: string,
 *   placeholder?: string,
 * }} props
 */
export function ExamSelect({ label, options, onChange, initial = '', placeholder }) {
  const [value, setValue] = useState(initial);
  const [custom, setCustom] = useState('');

  function choose(next) {
    setValue(next);
    if (next === OTHER) {
      onChange(
        custom.trim() ? { key: customExamKey(custom), label: custom.trim(), custom: true } : null
      );
      return;
    }
    const found = options.find((option) => option.value === next);
    onChange(found ? { key: found.value, label: found.label, custom: false } : null);
  }
  function name(text) {
    setCustom(text);
    const trimmed = text.trim();
    onChange(trimmed ? { key: customExamKey(trimmed), label: trimmed, custom: true } : null);
  }

  return (
    <div className="rail-exam-select">
      <Select
        label={label}
        placeholder={placeholder}
        value={value}
        options={[...options, { value: OTHER, label: 'Other exam (type its name)…' }]}
        onChange={(event) => choose(event.target.value)}
      />
      {value === OTHER && (
        <Input
          label="Exam name"
          hint="For example: Percubaan Negeri Sembilan, or Ujian Bulan Mac."
          maxLength={60}
          value={custom}
          onChange={(event) => name(event.target.value)}
        />
      )}
    </div>
  );
}

export default ExamSelect;
