import '@/styles/rail-journey-pages.css';

/**
 * Plain page title for the three journey result pages. Breadcrumbs above the page already
 * show where the student is, so there is no back link, banner or route tag here.
 */
export function RailPageHeader({ station, label, title, description, actions }) {
  return (
    <header className="rail-page-heading">
      <div>
        <p className="rail-page-eyebrow">
          Stop {station} · {label}
        </p>
        <h1>{title}</h1>
        {description && <p className="rail-page-description">{description}</p>}
      </div>
      {actions && <div className="rail-heading-actions">{actions}</div>}
    </header>
  );
}
