import { Card } from '@/components/ui';

/** A line is a sub-heading when the provider ended it with a colon and kept it short. */
const isLead = (item) => item.endsWith(':') && item.length <= 90;
/** A long line reads as a paragraph only in a short section; in a list every line is a bullet. */
const isParagraph = (item, count) => count <= 2 && item.length > 190;

function Items({ items }) {
  const blocks = [];
  let list = [];
  const flush = () => {
    if (list.length) blocks.push({ type: 'list', items: list });
    list = [];
  };
  for (const item of items) {
    if (isLead(item)) {
      flush();
      blocks.push({ type: 'lead', text: item.slice(0, -1) });
    } else if (isParagraph(item, items.length)) {
      flush();
      blocks.push({ type: 'text', text: item });
    } else {
      list.push(item.replace(/^\s*(?:[•●·*-]|\d{1,2}[.)])\s+/, ''));
    }
  }
  flush();
  return blocks.map((block, index) =>
    block.type === 'list' ? (
      <ul key={index} className="scholarship-point-list">
        {block.items.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ul>
    ) : block.type === 'lead' ? (
      <h3 key={index} className="scholarship-point-lead">
        {block.text}
      </h3>
    ) : (
      <p key={index} className="scholarship-point-text">
        {block.text}
      </p>
    )
  );
}

/** The crawler's page sections for one tab, as readable cards. */
export function ScholarshipSections({ sections }) {
  if (!sections?.length) return null;
  return (
    <div className="scholarship-section-stack">
      {sections.map((section, index) => (
        <Card
          key={`${section.title}-${index}`}
          variant="titled"
          title={section.title}
          className="course-information-card scholarship-section-card"
        >
          <Items items={section.items} />
        </Card>
      ))}
    </div>
  );
}

export default ScholarshipSections;
