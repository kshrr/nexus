import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { useState } from 'react';
import AcademicAnalysis from './AcademicAnalysis';

const h = vi.hoisted(() => ({
  replace: vi.fn(async () => ({ error: null })),
  reload: vi.fn(),
  codes: ['MAT'],
  grades: { MAT: { form4_final: 'A', spm_trial: 'B' } },
}));

vi.mock('@/context/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, profile: { education_level: 'spm' } }),
}));
vi.mock('@/hooks/useSubjects', () => ({
  useSubjects: () => ({
    subjects: [
      { code: 'MAT', name: 'Mathematics', domain: 'science' },
      { code: 'BM', name: 'Bahasa Melayu', domain: 'language' },
    ],
    loading: false,
    error: null,
  }),
}));
vi.mock('@/hooks/useAcademicResults', () => ({
  useAcademicResults: () => {
    const [selectedCodes, setSelectedCodes] = useState(h.codes);
    const [grades, setGrades] = useState(h.grades);
    return { selectedCodes, grades, examLabels: {}, loading: false, setSelectedCodes, setGrades };
  },
}));
vi.mock('@/components/academic/ExamResultUpload', () => ({
  ExamResultUpload: ({ onDetected, initialExam }) => (
    <button
      type="button"
      data-slip={initialExam}
      onClick={() =>
        onDetected({ key: 'form4_final', label: 'Form 4 Final', custom: false }, [
          { code: 'MAT', grade: 'C' },
        ])
      }
    >
      read slip
    </button>
  ),
}));
vi.mock('@/components/academic/AcademicTrendChart', () => ({
  AcademicTrendChart: () => <div data-testid="trend" />,
}));
vi.mock('@/hooks/useProfile', () => ({
  useProfile: () => ({ saving: false, replaceGrades: h.replace }),
}));
vi.mock('@/components/journey/useJourneyState', () => ({
  useJourneyState: () => ({
    strengths: [
      {
        subjectCode: 'MAT',
        name: 'Mathematics',
        domain: 'mathematics',
        strength: 'strong',
        averagePoints: 6.5,
        examCount: 2,
      },
      {
        subjectCode: 'BM',
        name: 'Bahasa Melayu',
        strength: 'average',
        averagePoints: 5,
        examCount: 1,
      },
      { subjectCode: 'BI', name: 'English', strength: 'weak', averagePoints: 2, examCount: 1 },
      { subjectCode: 'SJ', name: 'Sejarah', strength: 'weak', averagePoints: 3, examCount: 1 },
      { subjectCode: 'PM', name: 'Moral', strength: 'average', averagePoints: 4, examCount: 1 },
    ],
    loadingAcademics: false,
    reloadAcademics: h.reload,
  }),
}));

const show = () =>
  render(
    <MemoryRouter>
      <AcademicAnalysis />
    </MemoryRouter>
  );

const edit = () => fireEvent.click(screen.getByRole('button', { name: 'Edit my grades' }));
const openSlip = () => fireEvent.click(screen.getByRole('button', { name: /have a result slip/i }));

beforeEach(() => {
  h.replace.mockClear();
  h.reload.mockClear();
  h.replace.mockImplementation(async () => ({ error: null }));
  h.codes = ['MAT'];
  h.grades = { MAT: { form4_final: 'A', spm_trial: 'B' } };
});

it('lists every subject strength on one page, with no paging', () => {
  show();
  for (const name of ['Mathematics', 'Bahasa Melayu', 'English', 'Sejarah', 'Moral']) {
    expect(screen.getAllByText(name).length).toBeGreaterThan(0);
  }
  expect(screen.queryByRole('button', { name: /next page/i })).not.toBeInTheDocument();
});

it('shows the overall average and what each exam averages to', () => {
  show();
  // Form 4 final A (8, weight 1) and SPM trial B (5, weight 3): (8 + 15) / 4 = 5.75
  expect(screen.getByText('5.8 points')).toBeInTheDocument();
  expect(screen.getByLabelText('Average for each exam')).toHaveTextContent('Form 4 Final');
  expect(
    screen.getByRole('button', { name: /how the average is worked out/i })
  ).toBeInTheDocument();
});

it('explains the average in a tooltip', () => {
  show();
  const tip = screen.getByRole('button', { name: /how the average is worked out/i });
  fireEvent.click(tip);
  expect(tip).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getAllByText(/mean of all the grades you entered/i).length).toBeGreaterThan(0);
});

it('saves an edit by itself after a short pause', async () => {
  show();
  edit();
  fireEvent.change(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' }), {
    target: { value: 'B' },
  });
  await waitFor(() => expect(h.replace).toHaveBeenCalledTimes(1), { timeout: 4000 });
  expect(h.replace.mock.calls[0][0]).toContainEqual({
    subjectCode: 'MAT',
    examType: 'form4_final',
    grade: 'B',
  });
});

it('saves a pending edit when the student leaves the page', () => {
  const { unmount } = show();
  edit();
  fireEvent.change(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' }), {
    target: { value: 'C' },
  });
  expect(h.replace).not.toHaveBeenCalled();
  unmount();
  expect(h.replace).toHaveBeenCalledTimes(1);
});

it('adds a named exam as a new column and keeps its label', async () => {
  show();
  edit();
  fireEvent.click(screen.getByRole('button', { name: '+ Add an exam' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Which exam?' }), {
    target: { value: '__other' },
  });
  fireEvent.change(screen.getByLabelText('Exam name'), { target: { value: 'Percubaan Negeri' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add exam' }));
  const cell = await screen.findByRole('combobox', { name: 'Mathematics — Percubaan Negeri' });
  fireEvent.change(cell, { target: { value: 'A' } });
  await waitFor(() => expect(h.replace).toHaveBeenCalled(), { timeout: 4000 });
  expect(h.replace.mock.calls[0][0]).toContainEqual({
    subjectCode: 'MAT',
    examType: 'custom_percubaan_negeri',
    grade: 'A',
    examLabel: 'Percubaan Negeri',
  });
});

it('keeps the grade editor behind a button once there are grades, and opens it on request', () => {
  show();
  expect(screen.queryByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toBeNull();
  const button = screen.getByRole('button', { name: 'Edit my grades' });
  expect(button).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(button);
  expect(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Done editing' }));
  expect(screen.queryByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toBeNull();
});

it('starts with the editor open for a student with no grades yet', () => {
  h.codes = [];
  h.grades = {};
  show();
  expect(screen.getByRole('button', { name: 'Done editing' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Your results' })).toBeInTheDocument();
});

it('puts the answer first: who is strong, who needs work, and what a strong subject leads to', () => {
  show();
  expect(screen.getByText(/Strongest in Mathematics/)).toBeInTheDocument();
  expect(screen.getByText(/Room to grow in English and Sejarah/)).toBeInTheDocument();
  expect(screen.getByText(/can lead towards engineering/i)).toBeInTheDocument();
  // every subject has a card with its level in words
  expect(screen.getAllByText('Needs work').length).toBeGreaterThan(0);
  // nobody is told they are "Weak"
  expect(screen.queryByText(/^weak$/i)).toBeNull();
  expect(screen.getByRole('link', { name: /entry requirements/i })).toHaveAttribute(
    'href',
    '/courses'
  );
});

it('shows the three levels with how many subjects are in each, and filters by one', () => {
  show();
  const group = screen.getByRole('group', { name: /show subjects by level/i });
  expect(within(group).getByRole('button', { name: /^All\s*5$/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(within(group).getByRole('button', { name: /^Strong\s*1$/ })).toBeInTheDocument();
  expect(within(group).getByRole('button', { name: /^Average\s*2$/ })).toBeInTheDocument();
  fireEvent.click(within(group).getByRole('button', { name: /^Needs work\s*2$/ }));
  expect(screen.getByText(/Needs work: an average below C\+/)).toBeInTheDocument();
  const grid = document.querySelector('.rail-subject-grid');
  expect(within(grid).getByText('English')).toBeInTheDocument();
  expect(within(grid).getByText('Sejarah')).toBeInTheDocument();
  expect(within(grid).queryByText('Mathematics')).toBeNull();
  fireEvent.click(within(group).getByRole('button', { name: /^All\s*5$/ }));
  expect(within(grid).getByText('Mathematics')).toBeInTheDocument();
});

it('lets the student take back removing an exam', () => {
  show();
  edit();
  fireEvent.click(screen.getByRole('button', { name: 'Remove Form 4 Final' }));
  expect(screen.getByText(/Removed Form 4 Final and its 1 grade/)).toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toHaveValue('A');
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
});

it('lets the student take back removing a subject', () => {
  show();
  edit();
  fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
  expect(screen.getByText(/Removed Mathematics and its grades/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toBeInTheDocument();
});

it('says when a photo of a slip replaced grades that were typed, and can undo it', () => {
  show();
  edit();
  openSlip();
  fireEvent.click(screen.getByRole('button', { name: 'read slip' }));
  expect(screen.getByText(/Read 1 grade from your slip into Form 4 Final/)).toBeInTheDocument();
  expect(screen.getByText(/1 grade you had typed was replaced/)).toBeInTheDocument();
  expect(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toHaveValue('C');
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' })).toHaveValue('A');
});

it('starts the photo reader on SPM Actual when that exam has no grades yet', () => {
  show();
  edit();
  openSlip();
  expect(screen.getByRole('button', { name: 'read slip' })).toHaveAttribute(
    'data-slip',
    'spm_actual'
  );
});

it('offers a way to try again when a save fails', async () => {
  h.replace.mockImplementationOnce(async () => ({ error: { message: 'You are offline.' } }));
  show();
  edit();
  fireEvent.change(screen.getByRole('combobox', { name: 'Mathematics — Form 4 Final' }), {
    target: { value: 'B' },
  });
  await screen.findByText('You are offline.', {}, { timeout: 4000 });
  fireEvent.click(screen.getByRole('button', { name: 'Try saving again' }));
  await waitFor(() => expect(h.replace).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByText('You are offline.')).toBeNull());
});

it('opens with the grades and one subject picker, and keeps the other dropdowns closed', () => {
  show();
  edit();
  // the grade cells and "Add another subject" are there; the exam picker and the slip reader are not
  expect(screen.getByRole('combobox', { name: 'Add another subject' })).toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: 'Which exam?' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'read slip' })).toBeNull();
  // the exams are chips, each with its own remove button
  const chips = screen.getByRole('list', { name: /exams you have grades for/i });
  expect(within(chips).getByText('Form 4 Final')).toBeInTheDocument();
  expect(within(chips).getByRole('button', { name: 'Remove SPM Trial' })).toBeInTheDocument();
});

it('shows the exam picker only after pressing Add an exam, and closes it again', () => {
  show();
  edit();
  fireEvent.click(screen.getByRole('button', { name: '+ Add an exam' }));
  expect(screen.getByRole('combobox', { name: 'Which exam?' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('combobox', { name: 'Which exam?' })).toBeNull();
  expect(screen.getByRole('button', { name: '+ Add an exam' })).toBeInTheDocument();
});

it('shows the photo option only after asking for it', () => {
  show();
  edit();
  const toggle = screen.getByRole('button', { name: /have a result slip/i });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(toggle);
  expect(screen.getByRole('button', { name: 'read slip' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /hide the photo option/i }));
  expect(screen.queryByRole('button', { name: 'read slip' })).toBeNull();
});
