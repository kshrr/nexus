import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, Icon, Spinner } from '@/components/ui';
import { useChat, useChatContextSummary } from '@/hooks/useChat';
import { useAuth } from '@/context/useAuth';
import { MAX_MESSAGE_LENGTH } from '@/config/policy';
import { savePendingQuestion, takePendingQuestion } from '@/lib/chatPending';
import { GUEST_FAQ, guestAnswerFor } from '@/lib/chatGuestFaq';
import { AiDisclosure } from './AiDisclosure';
import { ContextDisclosure } from './ContextDisclosure';
import { MessageList } from './MessageList';
import { NexusMark } from './NexusMark';
import { displayName } from '@/lib/format';
import '@/styles/chat-theme.css';
import { SuggestedQuestions } from './SuggestedQuestions';

const FIRST_SESSION_KEY = 'nexus.chat.noticeSeen';

/**
 * The reply to a question a visitor types. A typed question may be personal, and
 * personal answers need the student's context, so it waits for sign-in. Nothing
 * is sent.
 */
export const SIGN_IN_REPLY =
  'To answer your own questions, I need to know a little about you. Please sign in or create a free Nexus account, then I can tailor my advice to your interests, results and recommendations. Until then, you can tap any of the questions about Nexus below.';

/**
 * The chat panel (FR-CHAT-02, ui-spec §8.3).
 *
 * A side panel, never a page — 400px on the right at desktop width, a
 * full-screen sheet below 768px. Traps focus, closes on Escape, and returns
 * focus to the launcher.
 *
 * @param {{ open: boolean, onClose: () => void }} props
 */
export function ChatPanel({ open, onClose }) {
  const { profile, isAuthenticated } = useAuth();
  const location = useLocation();
  const chat = useChat();
  const { summary, loading: loadingSummary } = useChatContextSummary();

  const [input, setInput] = useState('');
  // Visitors: questions and fixed answers, kept in this panel only (never stored).
  const [guestMessages, setGuestMessages] = useState([]);

  const isGuest = !isAuthenticated;
  const messages = isGuest ? guestMessages : chat.messages;
  const hasHistory = isGuest ? guestMessages.length > 0 : chat.hasHistory;
  const loadingHistory = isGuest ? false : chat.loadingHistory;
  const { streaming, error, stop, clearError } = chat;

  // A question typed before signing in waits in the composer; the student sends it.
  useEffect(() => {
    if (!isAuthenticated) return;
    const pending = takePendingQuestion();
    if (pending) setInput(pending);
  }, [isAuthenticated]);

  const askedByGuest = new Set(
    guestMessages.filter((m) => m.sender === 'user').map((m) => m.message)
  );
  const guestQuestions = GUEST_FAQ.map((f) => f.question).filter((q) => !askedByGuest.has(q));
  const showSignIn = isGuest && guestMessages.at(-1)?.message === SIGN_IN_REPLY;

  /**
   * Signed-in students reach the assistant. Visitors get the fixed answer to a
   * question about Nexus, or — for anything they type — a request to sign in.
   */
  const ask = (text) => {
    if (isGuest) {
      const answer = guestAnswerFor(text);
      if (!answer) savePendingQuestion(text);
      const id = `guest-${Date.now()}-${guestMessages.length}`;
      setGuestMessages((prev) => [
        ...prev,
        { id, sender: 'user', message: text },
        { id: `${id}-reply`, sender: 'assistant', message: answer ?? SIGN_IN_REPLY },
      ]);
      return;
    }
    clearError();
    chat.send(text);
  };
  const [noticeSeen, setNoticeSeen] = useState(true);
  const panelRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      setNoticeSeen(localStorage.getItem(FIRST_SESSION_KEY) === '1');
    } catch {
      setNoticeSeen(true); // storage blocked — don't nag on every open
    }
  }, []);

  // Escape closes; focus moves into the panel on open (ui-spec §2.7).
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    inputRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const dismissNotice = () => {
    setNoticeSeen(true);
    try {
      localStorage.setItem(FIRST_SESSION_KEY, '1');
    } catch {
      /* storage blocked — the notice simply reappears next time */
    }
  };

  const submit = (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || streaming) return;
    setInput('');
    ask(text);
  };

  const firstName = displayName(profile);
  const overLimit = input.length > MAX_MESSAGE_LENGTH;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label="Nexus advisor"
      className="nx-chat"
    >
      {/* header ------------------------------------------------------- */}
      <header className="nx-header">
        <NexusMark className="is-large" />
        <div className="nx-header-copy">
          <h2>Nexus advisor</h2>
          <AiDisclosure variant="header" />
        </div>
        <button type="button" onClick={onClose} aria-label="Close the advisor" className="nx-close">
          ✕
        </button>
      </header>

      {!isGuest && <ContextDisclosure summary={summary} loading={loadingSummary} />}

      {/* conversation ------------------------------------------------- */}
      <div className="nx-body">
        {!noticeSeen && <AiDisclosure variant="firstSession" onDismiss={dismissNotice} />}

        {loadingHistory ? (
          <div className="nx-loading">
            <Spinner size="sm" /> Loading your conversation…
          </div>
        ) : (
          <>
            {!hasHistory && isGuest && (
              <div className="nx-welcome">
                <p>
                  Hi! I can tell you about Nexus and how to use it. Tap a question below to get
                  started.
                </p>
                <p className="nx-muted">
                  Want advice about your own interests, results or recommendations? Sign in and I
                  can tailor my answers to you.
                </p>
              </div>
            )}

            {!hasHistory && !isGuest && (
              <div className="nx-welcome">
                <p>
                  Hi{firstName ? ` ${firstName}` : ''}. I can explain your recommendations, help you
                  make sense of your interest profile, or answer questions about Malaysian
                  education.
                </p>
                <p className="nx-muted">
                  For scholarship details, deadlines and entry requirements I&rsquo;ll point you to
                  the stored records rather than answer from memory — those need to be right.
                </p>
              </div>
            )}

            <MessageList
              messages={messages}
              streaming={streaming}
              signedIn={!isGuest}
              onNavigate={onClose}
            />

            {showSignIn && (
              <div className="nx-signin" role="group" aria-label="Sign in to chat">
                <Link
                  to="/login"
                  state={{ from: location }}
                  onClick={onClose}
                  className="nx-button"
                >
                  Sign in
                </Link>
                <Link to="/register" onClick={onClose} className="nx-button is-light">
                  Create account
                </Link>
              </div>
            )}

            {isGuest && guestQuestions.length > 0 && (
              <div>
                <SuggestedQuestions
                  questions={guestQuestions}
                  label={hasHistory ? 'More about Nexus:' : 'Questions about Nexus:'}
                  onSelect={ask}
                />
              </div>
            )}

            {!isGuest && !hasHistory && !streaming && (
              <div>
                <SuggestedQuestions summary={summary} disabled={streaming} onSelect={ask} />
              </div>
            )}
          </>
        )}

        {error && (
          <Alert variant="error" className="nx-error">
            {error.message}
            {/* Operator-facing cause, development builds only — the student
                always sees the specified wording above and nothing else. */}
            {import.meta.env.DEV && error.detail && (
              <span className="nx-dev">dev: {error.detail}</span>
            )}
          </Alert>
        )}
      </div>

      {/* composer ----------------------------------------------------- */}
      <form onSubmit={submit} className="nx-composer">
        <div className="nx-composer-row">
          <label htmlFor="chat-input" className="sr-only">
            Ask a question
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) submit(e);
            }}
            placeholder={isGuest ? 'Ask your own question (sign-in needed)…' : 'Ask a question…'}
            maxLength={MAX_MESSAGE_LENGTH + 100}
            aria-describedby={overLimit ? 'chat-limit' : undefined}
            aria-invalid={overLimit || undefined}
          />
          {streaming ? (
            <button type="button" className="nx-send is-stop" onClick={stop} aria-label="Stop">
              <span aria-hidden="true" />
            </button>
          ) : (
            <button
              type="submit"
              className="nx-send"
              disabled={!input.trim() || overLimit}
              aria-label="Send"
            >
              <Icon name="arrowRight" className="h-5 w-5" />
            </button>
          )}
        </div>
        {overLimit && (
          <p id="chat-limit" role="alert" className="nx-limit">
            Keep your question under {MAX_MESSAGE_LENGTH} characters — that&rsquo;s{' '}
            {input.length - MAX_MESSAGE_LENGTH} too many.
          </p>
        )}
      </form>
    </div>
  );
}

export default ChatPanel;
