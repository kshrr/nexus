import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import SavedItems from './SavedItems';

const data = vi.hoisted(() => ({
  items: [],
  remove: vi.fn(),
  setStatus: vi.fn(),
  error: null,
  loading: false,
}));
vi.mock('@/hooks/useSavedItems', () => ({
  APPLICATION_STATUSES: [
    { value: 'saved', label: 'Saved' },
    { value: 'preparing', label: 'Preparing' },
  ],
  useSavedItems: () => ({
    items: data.items,
    loading: data.loading,
    error: data.error,
    reload: vi.fn(),
    remove: data.remove,
    setStatus: data.setStatus,
  }),
}));
vi.mock('@/config/env', () => ({ config: { isConfigured: true } }));
vi.mock('@/lib/supabase', () => {
  const rows = {
    scholarships: [
      {
        id: 's1',
        name: 'Future Engineers',
        provider: 'Foundation',
        deadline: null,
        status: 'active',
      },
    ],
    courses: [
      {
        id: 'k1',
        name: 'Computer Science',
        field_of_study: 'Computing',
        universities: { name: 'Universiti Malaya' },
      },
    ],
    careers: [],
  };
  return {
    supabase: {
      from: (table) => ({
        select: () => ({ in: () => Promise.resolve({ data: rows[table] ?? [] }) }),
      }),
    },
  };
});

const show = () =>
  render(
    <MemoryRouter>
      <SavedItems />
    </MemoryRouter>
  );

beforeEach(() => {
  data.remove.mockReset();
  data.setStatus.mockReset();
  data.error = null;
  data.loading = false;
  data.items = [
    { id: '1', item_type: 'scholarship', item_id: 's1', application_status: 'saved' },
    { id: '2', item_type: 'course', item_id: 'k1', application_status: null },
  ];
});

it('has a plain heading and counts what is saved on each tab', async () => {
  show();
  expect(await screen.findByRole('heading', { name: 'Saved', level: 1 })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: /scholarships/i })).toHaveTextContent('1');
  expect(screen.getByRole('tab', { name: /courses/i })).toHaveTextContent('1');
  expect(screen.getByRole('tab', { name: /careers/i })).toHaveTextContent('0');
});

it('shows a scholarship with its application status and lets the student remove it', async () => {
  show();
  const link = await screen.findByRole('link', { name: 'Future Engineers' });
  expect(link).toHaveAttribute('href', '/scholarships/s1');
  fireEvent.change(screen.getByLabelText('Application status'), { target: { value: 'preparing' } });
  expect(data.setStatus).toHaveBeenCalledWith('1', 'preparing');
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  expect(data.remove).toHaveBeenCalledWith('scholarship', 's1');
});

it('switches to saved courses', async () => {
  show();
  await screen.findByRole('link', { name: 'Future Engineers' });
  fireEvent.click(screen.getByRole('tab', { name: /courses/i }));
  const panel = screen.getByRole('tabpanel');
  expect(within(panel).getByRole('link', { name: 'Computer Science' })).toHaveAttribute(
    'href',
    '/courses/k1'
  );
  expect(within(panel).getByText('Universiti Malaya')).toBeInTheDocument();
});

it('invites the student to browse when a tab is empty', async () => {
  show();
  await screen.findByRole('link', { name: 'Future Engineers' });
  fireEvent.click(screen.getByRole('tab', { name: /careers/i }));
  expect(screen.getByText('Nothing saved yet')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Browse careers' })).toHaveAttribute('href', '/careers');
});

it('reports a failure to load the saved items', async () => {
  data.error = { message: 'Connection unavailable' };
  show();
  expect(await screen.findByText(/connection unavailable/i)).toBeInTheDocument();
});
