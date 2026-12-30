import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

const h = vi.hoisted(() => ({
  auth: {
    profile: { full_name: 'Kauthar binti Mohd Suhair' },
    isAuthenticated: true,
  },
  chat: {
    messages: [],
    loadingHistory: false,
    streaming: false,
    error: null,
    send: vi.fn(),
    stop: vi.fn(),
    clearError: vi.fn(),
    hasHistory: false,
  },
  summary: {
    firstName: 'Kauthar',
    educationLevel: 'spm',
    careerGoal: 'Pharmacist',
    hollandCode: 'ISA',
    strengths: ['Biology', 'Mathematics'],
    recommendationCount: 5,
    savedCount: 3,
  },
}));

vi.mock('@/hooks/useChat', () => ({
  useChat: () => h.chat,
  useChatContextSummary: () => ({ summary: h.summary, loading: false }),
}));
vi.mock('@/context/useAuth', () => ({
  useAuth: () => h.auth,
}));

import { ChatPanel, SIGN_IN_REPLY } from './ChatPanel';
import { GUEST_FAQ } from '@/lib/chatGuestFaq';
import { MessageBubble } from './MessageList';

const open = () =>
  render(
    <MemoryRouter>
      <ChatPanel open onClose={() => {}} />
    </MemoryRouter>
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.auth = { profile: { full_name: 'Kauthar binti Mohd Suhair' }, isAuthenticated: true };
  sessionStorage.clear();
  Object.assign(h.chat, {
    messages: [],
    loadingHistory: false,
    streaming: false,
    error: null,
    hasHistory: false,
  });
  try {
    localStorage.clear();
  } catch {
    /* ignore */
  }
});

describe('ChatPanel — AI disclosure (ui-spec §8.8)', () => {
  it('shows the permanent header disclosure, which cannot be dismissed', () => {
    open();
    expect(screen.getByText('AI assistant · can make mistakes')).toBeInTheDocument();
  });

  it('shows the fuller first-session notice, once', async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByText(/It can be wrong/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /got it/i }));
    expect(screen.queryByText(/It can be wrong/i)).not.toBeInTheDocument();
  });

  it('tells the student it will defer to stored records for scholarship facts', () => {
    open();
    expect(screen.getByText(/rather than answer from memory/i)).toBeInTheDocument();
  });
});

describe('ChatPanel — context transparency (ui-spec §8.4)', () => {
  it('is collapsed by default and lists exactly what is sent when opened', async () => {
    const user = userEvent.setup();
    open();
    expect(screen.queryByText(/Holland Code ISA/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /what i know about you/i }));
    expect(screen.getByText(/Holland Code ISA/)).toBeInTheDocument();
    expect(screen.getByText(/Strong in Biology, Mathematics/)).toBeInTheDocument();
    expect(
      screen.getByText(/email, full name and individual grades never are/i)
    ).toBeInTheDocument();
  });
});

describe('ChatPanel — sending', () => {
  it('sends a normal question', async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText(/ask a question/i), 'What does ISA mean?');
    await user.click(screen.getByRole('button', { name: /send/i }));
    expect(h.chat.send).toHaveBeenCalledWith('What does ISA mean?');
  });

  it('will not send an empty question', async () => {
    const user = userEvent.setup();
    open();
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
    await user.type(screen.getByLabelText(/ask a question/i), '   ');
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
    expect(h.chat.send).not.toHaveBeenCalled();
  });

  it('blocks an excessively long question and says by how much', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByLabelText(/ask a question/i));
    await user.paste('a'.repeat(1005));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent(/5 too many/);
    expect(screen.getByRole('button', { name: /send/i })).toBeDisabled();
  });

  it('offers state-derived suggestions to a new conversation', () => {
    open();
    expect(screen.getByText('Try asking:')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /what does my ISA code mean/i })).toBeInTheDocument();
  });

  it('swaps Send for Stop while a reply is streaming', () => {
    h.chat.streaming = true;
    open();
    expect(screen.getByRole('button', { name: /stop/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^send$/i })).not.toBeInTheDocument();
  });
});

describe('ChatPanel — error states (§12.5, verbatim)', () => {
  it('surfaces the Gemini-unavailable message', () => {
    h.chat.error = {
      code: 'AI_UNAVAILABLE',
      message: 'The assistant is temporarily unavailable. Please try again shortly.',
    };
    open();
    expect(
      screen.getByText('The assistant is temporarily unavailable. Please try again shortly.')
    ).toBeInTheDocument();
  });

  it('surfaces the rate-limit message', () => {
    h.chat.error = {
      code: 'RATE_LIMITED',
      message: "You've reached the message limit for now. Try again in an hour.",
    };
    open();
    expect(
      screen.getByText("You've reached the message limit for now. Try again in an hour.")
    ).toBeInTheDocument();
  });
});

describe('ChatPanel — visitors who are not signed in', () => {
  beforeEach(() => {
    h.auth = { profile: null, isAuthenticated: false };
  });

  it('opens with questions about Nexus and no personal context', () => {
    open();
    expect(screen.getByText(/tell you about Nexus and how to use it/i)).toBeInTheDocument();
    expect(screen.getByText('Questions about Nexus:')).toBeInTheDocument();
    for (const { question } of GUEST_FAQ) {
      expect(screen.getByRole('button', { name: question })).toBeInTheDocument();
    }
    expect(
      screen.queryByRole('button', { name: /what i know about you/i })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /my ISA code/i })).not.toBeInTheDocument();
  });

  it('answers a question about Nexus straight away, without the assistant or sign-in', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: 'How does Find Your Path work?' }));

    expect(h.chat.send).not.toHaveBeenCalled();
    expect(screen.getByText('How does Find Your Path work?')).toBeInTheDocument();
    expect(screen.getByText(/36-question interest assessment/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(sessionStorage.getItem('nexus.chat.pendingQuestion')).toBeNull();
    // The asked question leaves the list; the rest stay available.
    expect(
      screen.queryByRole('button', { name: 'How does Find Your Path work?' })
    ).not.toBeInTheDocument();
    expect(screen.getByText('More about Nexus:')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'What is Nexus?' })).toBeInTheDocument();
  });

  it('keeps earlier answers when the visitor asks another question', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: 'What is Nexus?' }));
    await user.click(screen.getByRole('button', { name: 'What is a Holland Code?' }));
    expect(screen.getByText(/plan what comes after school/)).toBeInTheDocument();
    expect(screen.getByText(/based on six types/)).toBeInTheDocument();
  });

  it('asks the visitor to sign in before answering their own typed question', async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText(/ask a question/i), 'Which course suits me?');
    await user.click(screen.getByRole('button', { name: /send/i }));

    expect(h.chat.send).not.toHaveBeenCalled();
    expect(screen.getByText('Which course suits me?')).toBeInTheDocument();
    expect(screen.getByText(SIGN_IN_REPLY)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/register'
    );
    expect(sessionStorage.getItem('nexus.chat.pendingQuestion')).toBe('Which course suits me?');
  });

  it('hides the sign-in buttons again once the visitor taps a question about Nexus', async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText(/ask a question/i), 'Which course suits me?');
    await user.click(screen.getByRole('button', { name: /send/i }));
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'What is Nexus?' }));
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument();
  });
});

describe('Visitor answers about Nexus', () => {
  it('has a distinct, non-empty answer for every question', () => {
    const questions = GUEST_FAQ.map((f) => f.question);
    expect(new Set(questions).size).toBe(questions.length);
    for (const { answer } of GUEST_FAQ) expect(answer.trim().length).toBeGreaterThan(40);
  });
});

describe('ChatPanel — after signing in', () => {
  it('puts the question asked before sign-in back in the composer, unsent', () => {
    sessionStorage.setItem('nexus.chat.pendingQuestion', 'Which course suits me?');
    open();
    expect(screen.getByLabelText(/ask a question/i)).toHaveValue('Which course suits me?');
    expect(h.chat.send).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('nexus.chat.pendingQuestion')).toBeNull();
  });
});

const bubble = (message, props = {}) =>
  render(
    <MemoryRouter>
      <MessageBubble message={message} {...props} />
    </MemoryRouter>
  );

describe('MessageBubble', () => {
  it('shows the Nexus N as the advisor mark, with no persona name — it is labelled "Nexus" (ui-spec §8.6)', () => {
    const { container } = bubble({ id: '1', sender: 'assistant', message: 'Hello.' });
    expect(screen.getByText('Nexus')).toBeInTheDocument();
    // the N is decorative: no image is announced to a screen reader
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelector('.nx-mark img')).not.toBeNull();
  });

  it('appends the inline caution to scholarship answers only', () => {
    const { rerender } = bubble({
      id: '1',
      sender: 'assistant',
      message: 'That scholarship closes soon.',
    });
    expect(screen.getByText(/final word/i)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <MessageBubble message={{ id: '1', sender: 'assistant', message: 'Your code is ISA.' }} />
      </MemoryRouter>
    );
    expect(screen.queryByText(/final word/i)).not.toBeInTheDocument();
  });

  it('renders content as text — never as HTML', () => {
    const { container } = bubble({
      id: '1',
      sender: 'assistant',
      message: '<img src=x onerror=alert(1)>',
    });
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  });

  it('turns a link to a page of the app into a link, and closes the panel when it is used', async () => {
    const onNavigate = vi.fn();
    bubble(
      { id: '1', sender: 'assistant', message: 'Have a look at [Scholarships](/scholarships).' },
      { onNavigate }
    );
    const link = screen.getByRole('link', { name: 'Scholarships' });
    expect(link).toHaveAttribute('href', '/scholarships');
    await userEvent.click(link);
    expect(onNavigate).toHaveBeenCalled();
  });

  it('never makes a link to anywhere that is not a page of the app or an allowed provider', () => {
    bubble({
      id: '1',
      sender: 'assistant',
      message: 'Go to [the admin page](/admin) or [javascript](javascript:alert(1)).',
    });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('offers a button to the page a reply talks about, once the reply is finished', () => {
    bubble({ id: '1', sender: 'assistant', message: 'There are scholarships for SPM leavers.' });
    expect(screen.getByRole('link', { name: /browse scholarships/i })).toHaveAttribute(
      'href',
      '/scholarships'
    );
  });

  it('offers nothing while the reply is still arriving', () => {
    bubble({
      id: '1',
      sender: 'assistant',
      message: 'There are scholarships for',
      streaming: true,
    });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('does not offer an account page to a visitor', () => {
    bubble(
      { id: '1', sender: 'assistant', message: 'Your recommendations explain each match.' },
      { signedIn: false }
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
