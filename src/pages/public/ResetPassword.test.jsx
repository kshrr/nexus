import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const auth = vi.hoisted(() => ({
  recoveryMode: true,
  requestPasswordReset: vi.fn(),
  updatePassword: vi.fn(),
}));
vi.mock('@/context/useAuth', () => ({ useAuth: () => auth }));

import { ResetPassword } from './ResetPassword';

function show() {
  render(
    <MemoryRouter>
      <ResetPassword />
    </MemoryRouter>
  );
  return userEvent.setup();
}

describe('ResetPassword — setting a new password', () => {
  it('asks for a confirmation and lists every rule', () => {
    show();
    expect(screen.getByLabelText(/^new password/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^confirm new password/i)).toBeInTheDocument();
    for (const rule of [/8 characters/, /uppercase/, /lowercase/, /number/, /special/]) {
      expect(screen.getByText(rule)).toBeInTheDocument();
    }
  });

  it('shows and hides the password with the eye button', async () => {
    const user = show();
    const box = screen.getByLabelText(/^new password/i);
    expect(box).toHaveAttribute('type', 'password');
    await user.click(screen.getAllByRole('button', { name: 'Show password' })[0]);
    expect(box).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(box).toHaveAttribute('type', 'password');
  });

  it('does not save when the two passwords differ', async () => {
    auth.updatePassword.mockClear();
    const user = show();
    await user.type(screen.getByLabelText(/^new password/i), 'Nexus#2026');
    await user.type(screen.getByLabelText(/^confirm new password/i), 'Nexus#2027');
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(screen.getByText('The two passwords do not match.')).toBeInTheDocument();
    expect(auth.updatePassword).not.toHaveBeenCalled();
  });

  it('says so when the new password matches the old one, not that the link expired', async () => {
    auth.updatePassword.mockResolvedValue({
      error: {
        code: 'same_password',
        message: 'New password should be different from the old password.',
      },
    });
    const user = show();
    await user.type(screen.getByLabelText(/^new password/i), 'Nexus#2026');
    await user.type(screen.getByLabelText(/^confirm new password/i), 'Nexus#2026');
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText(/matches your current password/i)).toBeInTheDocument();
    expect(screen.queryByText(/may have expired/i)).not.toBeInTheDocument();
  });

  it('still reports an expired link for other failures', async () => {
    auth.updatePassword.mockResolvedValue({ error: { code: 'session_not_found', message: 'x' } });
    const user = show();
    await user.type(screen.getByLabelText(/^new password/i), 'Nexus#2026');
    await user.type(screen.getByLabelText(/^confirm new password/i), 'Nexus#2026');
    await user.click(screen.getByRole('button', { name: 'Save new password' }));
    expect(await screen.findByText(/may have expired/i)).toBeInTheDocument();
  });
});
