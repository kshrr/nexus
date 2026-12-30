import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PortfolioDialog } from './PortfolioDialog';

vi.mock('@/hooks/useScholarships', () => ({
  useScholarships: () => ({ items: [], loading: false, loadingMore: false, error: null }),
}));
vi.mock('@/hooks/useScholarshipMatches', () => ({
  useScholarshipMatches: () => ({ loading: false, error: null, byId: () => null }),
}));

const show = (props = {}) => {
  const onClose = vi.fn();
  const onGenerate = vi.fn().mockResolvedValue(undefined);
  render(<PortfolioDialog open onClose={onClose} onGenerate={onGenerate} {...props} />);
  return { onClose, onGenerate };
};

it('renders nothing while closed', () => {
  render(<PortfolioDialog open={false} onClose={() => {}} onGenerate={() => {}} />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('explains the photo stays on the device and offers to continue without one', async () => {
  const { onGenerate, onClose } = show();
  expect(screen.getByRole('dialog', { name: 'Add your passport photo' })).toBeInTheDocument();
  expect(screen.getByText(/never uploaded or saved/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Generate portfolio' })).toBeDisabled();
  const skip = screen.getByRole('button', { name: 'Continue without photo' });
  await waitFor(() => expect(skip).toBeEnabled());
  fireEvent.click(skip);
  await waitFor(() => expect(onGenerate).toHaveBeenCalledWith({ photo: null, scholarships: [] }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

it('rejects a file that is not a picture', () => {
  show();
  const input = screen.getByLabelText('Choose a photo');
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'notes.pdf', { type: 'application/pdf' })] },
  });
  expect(screen.getByRole('alert')).toHaveTextContent(/JPG, PNG or WebP/i);
  expect(screen.getByRole('button', { name: 'Generate portfolio' })).toBeDisabled();
});

it('rejects a photo over 8 MB', () => {
  show();
  const big = new File(['x'], 'big.jpg', { type: 'image/jpeg' });
  Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 });
  fireEvent.change(screen.getByLabelText('Choose a photo'), { target: { files: [big] } });
  expect(screen.getByRole('alert')).toHaveTextContent(/8 MB/i);
});

it('closes on Escape and on Cancel, and says so when making the portfolio fails', async () => {
  const { onClose } = show({ onGenerate: vi.fn().mockRejectedValue(new Error('boom')) });
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
  const skip = screen.getByRole('button', { name: 'Continue without photo' });
  await waitFor(() => expect(skip).toBeEnabled());
  fireEvent.click(skip);
  expect(await screen.findByText(/couldn’t make your portfolio/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(onClose).toHaveBeenCalledTimes(2);
});
