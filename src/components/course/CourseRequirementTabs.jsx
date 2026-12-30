import { useId, useRef, useState } from 'react';
import {
  cleanRequirementLabel,
  formatRequirementText,
  groupBullets,
  isNotOffered,
  requirementHighlights,
} from '@/lib/requirementText';

/** Group recorded routes, retaining every applicant category and source section. */
function routeGroups(sections) {
  const groups = new Map();
  const notOffered = [];
  for (const section of Array.isArray(sections) ? sections : []) {
    if (
      !section ||
      typeof section.text !== 'string' ||
      !section.text.trim() ||
      typeof section.heading !== 'string'
    )
      continue;
    const label = cleanRequirementLabel(
      (typeof section.route === 'string' && section.route.trim()) ||
        section.heading.trim() ||
        'General'
    );
    if (isNotOffered(section.text)) {
      if (!notOffered.includes(label)) notOffered.push(label);
      continue;
    }
    const blocks = formatRequirementText(section.text);
    if (!blocks.length) continue; // only boilerplate ("subject to change") was published
    const key = label.toLowerCase();
    if (!groups.has(key)) groups.set(key, { key, label, sections: [] });
    groups.get(key).sections.push({ ...section, blocks });
  }
  return { groups: [...groups.values()], notOffered };
}

const isChipList = (items) => items.every((item) => item.length <= 70);

export function RequirementBlocks({ blocks }) {
  return groupBullets(blocks).map((block, index) => {
    if (block.type === 'bullets')
      return (
        <ul key={index} className="course-req-bullets">
          {block.items.map((item, i) => (
            <li key={i}>
              {item.text}
              {item.sub.length > 0 && (
                <ul className="course-req-sub">
                  {item.sub.map((sub, j) => (
                    <li key={j}>{sub}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      );
    if (block.type === 'connector')
      return (
        <p key={index} className={`course-req-connector is-${block.word}`}>
          <strong>{block.text.toUpperCase()}</strong>
          <span>{block.word === 'and' ? 'also required' : 'or this instead'}</span>
        </p>
      );
    if (block.type === 'pairs')
      return (
        <ul key={index} className="course-req-chips">
          {block.items.map((item, i) => (
            <li key={i} className="course-req-chip">
              <strong>{item.label}</strong> {item.value}
            </li>
          ))}
        </ul>
      );
    if (block.type === 'list')
      return (
        <div key={index} className="course-req-list">
          {block.lead && <p className="course-requirement-copy">{block.lead}:</p>}
          {isChipList(block.items) ? (
            <ul className="course-req-chips">
              {block.items.map((item, i) => (
                <li key={i} className="course-req-chip">
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <ul className="course-req-bullets">
              {block.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          )}
        </div>
      );
    return (
      <p key={index} className="course-requirement-copy">
        {block.text}
      </p>
    );
  });
}

function Highlights({ sections }) {
  const facts = requirementHighlights(sections.map((section) => section.text));
  if (!facts.length) return null;
  return (
    <div className="course-req-highlights">
      <p>Key points</p>
      <ul className="course-req-chips">
        {facts.map((fact) => (
          <li key={fact.label} className={`course-req-chip is-${fact.kind}`}>
            {fact.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CourseRequirementTabs({ sections, fallback }) {
  const { groups, notOffered } = routeGroups(sections);
  const [selected, setSelected] = useState(null);
  const id = useId();
  const buttons = useRef([]);
  const active = Math.max(
    0,
    groups.findIndex((group) => group.key === selected)
  );

  function move(event, index) {
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % groups.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + groups.length) % groups.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = groups.length - 1;
    else return;
    event.preventDefault();
    setSelected(groups[next].key);
    buttons.current[next]?.focus();
  }

  if (!groups.length) {
    const blocks = formatRequirementText(fallback);
    return blocks.length ? (
      <div className="course-route-panel">
        <RequirementBlocks blocks={blocks} />
      </div>
    ) : (
      <p className="course-requirement-copy">
        Entry requirements have not been recorded. Confirm the criteria with the institution.
      </p>
    );
  }

  return (
    <div className="course-requirements">
      <p className="course-req-prompt">Choose your qualification</p>
      <div className="course-requirement-pills" role="tablist" aria-label="Entry routes">
        {groups.map((group, index) => (
          <button
            key={group.key}
            type="button"
            role="tab"
            ref={(element) => {
              buttons.current[index] = element;
            }}
            id={`${id}-route-${index}`}
            aria-controls={`${id}-route-${index}-panel`}
            aria-selected={index === active}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setSelected(group.key)}
            onKeyDown={(event) => move(event, index)}
          >
            {group.label}
          </button>
        ))}
      </div>
      {groups.map((group, index) => (
        <section
          key={group.key}
          className="course-route-panel"
          role="tabpanel"
          tabIndex={0}
          id={`${id}-route-${index}-panel`}
          aria-labelledby={`${id}-route-${index}`}
          hidden={index !== active}
        >
          <Highlights sections={group.sections} />
          {group.sections.map((section, sectionIndex) => {
            const heading = cleanRequirementLabel(section.heading);
            const category =
              typeof section.applicant_category === 'string' && section.applicant_category.trim()
                ? section.applicant_category.trim()
                : 'General';
            return (
              <div key={sectionIndex} className="course-route-section">
                <h4>
                  <span className="course-req-audience">{category} applicants</span>
                  {heading.toLowerCase() !== group.label.toLowerCase() && heading}
                </h4>
                <RequirementBlocks blocks={section.blocks} />
              </div>
            );
          })}
        </section>
      ))}
      {notOffered.length > 0 && (
        <p className="course-req-not-offered">Not offered for: {notOffered.join(', ')}</p>
      )}
    </div>
  );
}
