import { buildSuggestions } from '@/lib/chatSuggestions';

/**
 * Suggested questions (FR-CHAT-03, ui-spec §8.5).
 *
 * Generated from the student's actual state rather than a static list, and
 * capped at three. They double as a steer towards what the assistant can
 * usefully answer — explaining a Holland Code or a pathway difference — rather
 * than the factual lookups it must refuse (§12.3).
 *
 * `questions` overrides the generated list (used for visitors' questions about
 * Nexus, which are not capped).
 *
 * @param {{ summary?: any, questions?: string[], label?: string,
 *   onSelect: (q: string) => void, disabled?: boolean }} props
 */
export function SuggestedQuestions({
  summary,
  questions,
  label = 'Try asking:',
  onSelect,
  disabled,
}) {
  const suggestions = questions ?? buildSuggestions(summary);
  if (!suggestions.length) return null;

  return (
    <div className="nx-suggestions">
      <p>{label}</p>
      <div>
        {suggestions.map((q) => (
          <button key={q} type="button" disabled={disabled} onClick={() => onSelect(q)}>
            {q}
          </button>
        ))}
      </div>
    </div>
  );
}

export default SuggestedQuestions;
