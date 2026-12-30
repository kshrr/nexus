import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { mentionsScholarship } from '@/lib/chatSafety';
import { splitMessage, suggestLinks } from '@/lib/chatLinks';
import { AiDisclosure } from './AiDisclosure';
import { NexusMark } from './NexusMark';

/** A reply as text, with links to pages of the app drawn as buttons. */
function MessageText({ text, onNavigate }) {
  return splitMessage(text).map((part, index) => {
    if (part.type === 'app')
      return (
        <Link key={index} to={part.to} className="nx-inline-link" onClick={onNavigate}>
          {part.label}
        </Link>
      );
    if (part.type === 'external')
      return (
        <a
          key={index}
          href={part.href}
          target="_blank"
          rel="noopener noreferrer"
          className="nx-inline-link"
        >
          {part.label}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      );
    return <span key={index}>{part.text}</span>;
  });
}

/**
 * One message (ui-spec §8.6).
 *
 * Student messages sit on the right in navy; the advisor's on the left, beside the Nexus
 * N, in a soft panel. The N is the brand mark, not a persona: the advisor has no name or
 * face, and says plainly that it is an AI.
 *
 * Content is rendered as plain text and links built by React elements. React escapes it,
 * and `dangerouslySetInnerHTML` is never used (§12.4). A link only becomes clickable if it
 * is a page of this app or a host the server's filter already allowed.
 */
export function MessageBubble({ message, signedIn = true, onNavigate }) {
  const isUser = message.sender === 'user';
  const showInlineDisclosure =
    !isUser && !message.streaming && mentionsScholarship(message.message);
  const links =
    !isUser && !message.streaming && message.message
      ? suggestLinks(message.message, { signedIn })
      : [];

  return (
    <div className={cn('nx-row', isUser ? 'is-user' : 'is-advisor')}>
      {!isUser && <NexusMark />}
      <div className="nx-col">
        {!isUser && <span className="nx-name">Nexus</span>}
        <div className={cn('nx-bubble', isUser ? 'is-user' : 'is-advisor')}>
          <MessageText text={message.message} onNavigate={onNavigate} />
          {message.streaming && (
            <span aria-hidden="true" className="nx-caret">
              ▍
            </span>
          )}
          {message.failed && !message.message && (
            <span className="nx-muted">No reply — try again.</span>
          )}
        </div>
        {links.length > 0 && (
          <div className="nx-links" role="group" aria-label="Open in Nexus">
            {links.map((link) => (
              <Link key={link.to} to={link.to} className="nx-chip" onClick={onNavigate}>
                {link.label} <span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        )}
        {showInlineDisclosure && <AiDisclosure variant="inline" />}
      </div>
    </div>
  );
}

/**
 * The conversation. Streams into an `aria-live="polite"` region and marks
 * itself busy while a reply is arriving, so a screen reader announces the
 * finished answer rather than every token (ui-spec §13).
 */
export function MessageList({ messages, streaming, signedIn = true, onNavigate }) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  return (
    <div
      className="nx-messages"
      aria-live="polite"
      aria-busy={streaming || undefined}
      aria-label="Conversation"
    >
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} signedIn={signedIn} onNavigate={onNavigate} />
      ))}
      {streaming && messages[messages.length - 1]?.message === '' && (
        <div className="nx-typing" aria-hidden="true">
          <NexusMark />
          <span className="nx-dots">
            {[0, 1, 2].map((i) => (
              <i key={i} style={{ animationDelay: `${i * 140}ms` }} />
            ))}
          </span>
        </div>
      )}
      <div ref={endRef} />
    </div>
  );
}

export default MessageList;
