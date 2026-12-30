import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import ScholarshipDetail from './ScholarshipDetail';

const data = vi.hoisted(() => ({
  authenticated: true,
  record: null,
  saveError: null,
  documents: [],
  sections: [],
}));
vi.mock('@/context/useAuth', () => ({ useAuth: () => ({ isAuthenticated: data.authenticated }) }));
vi.mock('@/hooks/useScholarships', () => ({
  useScholarship: () => ({
    scholarship: data.record,
    criteria: [{ id: 'grade', label: 'Minimum grade B', is_checkable: true }],
    documents: data.documents,
    sections: data.sections,
    loading: false,
    error: null,
    reload: () => {},
  }),
}));
vi.mock('@/hooks/useScholarshipMatches', () => ({
  useScholarshipMatches: () => ({
    byId: () => ({
      satisfied_count: 0,
      checkable_count: 1,
      checklist: [{ criterion_id: 'grade', label: 'Minimum grade B', status: 'unknown' }],
    }),
    loading: false,
    error: null,
  }),
}));
vi.mock('@/hooks/useSavedItems', () => ({
  useSavedItems: () => ({
    isSaved: () => false,
    loading: false,
    error: null,
    toggle: async () => ({ error: data.saveError }),
  }),
}));
beforeEach(() => {
  data.authenticated = true;
  data.saveError = null;
  data.documents = [];
  data.sections = [];
  data.record = {
    id: 'rail-fund',
    name: 'Future Engineers Scholarship',
    provider: 'Example Foundation',
    status: 'active',
    deadline: null,
    description: 'Full programme description with important conditions.',
    funding_amount: 'Tuition and living allowance',
    education_levels: ['degree'],
    field_of_study: ['Engineering'],
    application_link: 'https://provider.example/apply',
    source_url: 'https://provider.example/scholarship',
  };
});
const show = () =>
  render(
    <MemoryRouter initialEntries={['/scholarships/rail-fund']}>
      <Routes>
        <Route path="/scholarships/:id" element={<ScholarshipDetail />} />
      </Routes>
    </MemoryRouter>
  );

it('shows the overview, the eligibility check and the application details on one page', () => {
  show();
  expect(
    screen.getByRole('heading', { name: 'Future Engineers Scholarship', level: 1 })
  ).toBeInTheDocument();
  expect(screen.getByText(data.record.description)).toBeVisible();
  const check = screen.getByRole('complementary', { name: 'Your eligibility' });
  expect(within(check).getByText('Cannot be checked:')).toBeInTheDocument();
  expect(within(check).getByText('Minimum grade B')).toBeVisible();
  const apply = screen.getByRole('link', { name: /apply on provider.example/i });
  expect(apply).toHaveAttribute('href', 'https://provider.example/apply');
  expect(apply).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.queryByRole('tab')).not.toBeInTheDocument();
});

it('tells the student the check is a guide, not a decision', () => {
  show();
  const check = screen.getByRole('complementary', { name: 'Your eligibility' });
  expect(within(check).getByText(/guide, not a decision/i)).toBeInTheDocument();
});

it('keeps closed-round warnings visible', () => {
  data.record = { ...data.record, status: 'expired', deadline: '2025-01-01' };
  show();
  expect(screen.getByText('This round has closed.')).toBeVisible();
  expect(screen.getAllByText('Closed').length).toBeGreaterThan(0);
});

it('keeps public requirements available without pretending to check an anonymous profile', () => {
  data.authenticated = false;
  show();
  expect(screen.getByText('Minimum grade B')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
});

it('reports an unsuccessful bookmark action instead of silently ignoring it', async () => {
  data.saveError = { message: 'Connection unavailable' };
  show();
  fireEvent.click(screen.getByRole('button', { name: /save this/i }));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Connection unavailable')
  );
});

it('links official requirement PDFs, opening in a new tab', () => {
  data.documents = [
    {
      label: 'Universiti-universiti yang diluluskan (PDF)',
      url: 'https://www.bnm.gov.my/documents/20124/1514833/Approved_Universities_for_Academic_Year_2026.pdf',
    },
  ];
  show();
  expect(screen.getByText('Requirement documents')).toBeInTheDocument();
  const link = screen.getByRole('link', { name: /universiti-universiti yang diluluskan/i });
  expect(link).toHaveAttribute('href', data.documents[0].url);
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(link).toHaveTextContent('www.bnm.gov.my');
  expect(link).toHaveAccessibleName(/opens in a new tab/i);
});

it('shows no requirement documents block when there are none', () => {
  show();
  expect(screen.queryByText('Requirement documents')).not.toBeInTheDocument();
});

it('links the official page from the header, opening in a new tab', () => {
  show();
  const link = screen.getByRole('link', { name: /official scholarship page/i });
  expect(link).toHaveAttribute('href', 'https://provider.example/scholarship');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

it('shows every scraped section as its own card, in the provider order', () => {
  data.sections = [
    {
      key: 'eligibility',
      title: 'Syarat Umum',
      items: ['Warganegara Malaysia', 'Umur belum mencapai 21 tahun'],
    },
    { key: 'eligibility', title: 'Syarat Khusus', items: ['Memperoleh 9A+ dalam SPM'] },
    { key: 'other', title: 'Bidang Pengajian', items: ['Kejuruteraan', 'Perubatan'] },
  ];
  show();
  const [umum, khusus, bidang] = ['Syarat Umum', 'Syarat Khusus', 'Bidang Pengajian'].map((title) =>
    screen.getByText(title)
  );
  const before = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  expect(before(umum, khusus)).toBe(true);
  expect(before(khusus, bidang)).toBe(true);
  expect(screen.getByText('Warganegara Malaysia')).toBeVisible();
  expect(screen.getByText('Kejuruteraan')).toBeVisible();
});
