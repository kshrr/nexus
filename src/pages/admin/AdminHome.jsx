import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Alert, Badge, Button, Card, EmptyState, Icon } from '@/components/ui';
import { ErrorState, LoadingState } from '@/components/feedback';
import { useAdminOverview, useCrawlRunning, useTriggerCrawl } from '@/hooks/useAdminOps';
import { formatDate } from '@/lib/format';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';

const STATUS_COLOURS = ['#0a2342', '#f26a21', '#4b5d76', '#9fb0c7'];
const CRAWL_SERIES = [
  ['New', '#2f9e5b'],
  ['Updated', '#0a2342'],
  ['Failed', '#c8483e'],
];

const linkButton =
  'inline-flex items-center justify-center gap-2 rounded-full px-5 text-body-sm font-semibold transition-all duration-200 active:scale-[0.98]';

function compactDate(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(
    new Date(value)
  );
}

function humanise(value) {
  return String(value ?? 'Update')
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function MetricCard({ label, value, note, icon, tone = 'navy', href }) {
  const content = (
    <div className="admin-metric-content">
      <div className="admin-metric-top">
        <span className={`admin-metric-icon is-${tone}`}>
          <Icon name={icon} className="h-4 w-4" />
        </span>
        <span className="admin-metric-label">{label}</span>
      </div>
      <p className="admin-metric-value">{value}</p>
      <p className="admin-metric-note">{note}</p>
    </div>
  );

  return (
    <Card className={`admin-metric-card admin-metric-${tone}`}>
      {href ? (
        <Link to={href} className="block h-full" aria-label={`${label}: ${value}`}>
          {content}
        </Link>
      ) : (
        content
      )}
    </Card>
  );
}

function ChartTooltip({ active, payload, label, total }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="admin-chart-tooltip">
      <p className="admin-chart-tooltip-title">{payload[0]?.payload?.fullDate ?? label}</p>
      {payload.map((item) => (
        <p key={item.dataKey} className="admin-chart-tooltip-row">
          <span>{item.name}</span>
          <strong className="tabular-nums">{item.value.toLocaleString()}</strong>
        </p>
      ))}
      {total > 0 && (
        <p className="admin-chart-tooltip-share">
          {Math.round((payload[0].value / total) * 100)}% of scholarships
        </p>
      )}
    </div>
  );
}

/** Operational command centre. No student data is exposed here. */
export function AdminHome() {
  const { stats, recentAudit, loading, error, reload } = useAdminOverview();
  const { running, refresh: refreshRunning } = useCrawlRunning();
  const { trigger, pending, result, error: triggerError } = useTriggerCrawl();
  const [hoveredStatus, setHoveredStatus] = useState(null);
  const [hoveredRun, setHoveredRun] = useState(null);
  const [hiddenSeries, setHiddenSeries] = useState([]);

  if (loading) return <LoadingState rows={4} />;
  if (error) return <ErrorState message={error.message} onRetry={reload} />;

  const lastRun = stats?.lastRun;
  const flaggedCount = stats?.flaggedScholarships ?? 0;
  const totalScholarships =
    (stats?.activeScholarships ?? 0) +
    flaggedCount +
    (stats?.expiredScholarships ?? 0) +
    (stats?.archivedScholarships ?? 0);
  const scholarshipData = [
    { name: 'Active', value: stats?.activeScholarships ?? 0 },
    { name: 'Review', value: flaggedCount },
    { name: 'Expired', value: stats?.expiredScholarships ?? 0 },
    { name: 'Archived', value: stats?.archivedScholarships ?? 0 },
  ];
  const crawlData = [...(stats?.crawlHistory ?? [])].reverse().map((run) => ({
    date: compactDate(run.started_at),
    fullDate: run.started_at ? new Date(run.started_at).toLocaleString('en-GB') : 'Undated run',
    New: run.records_inserted ?? 0,
    Updated: run.records_updated ?? 0,
    Failed: run.records_failed ?? 0,
  }));
  const catalogTotal =
    (stats?.activeCourses ?? 0) + (stats?.activeUniversities ?? 0) + (stats?.activeCareers ?? 0);
  const allRecordsTotal = totalScholarships + catalogTotal;

  const crawlerStatusLabel = running
    ? 'Running'
    : lastRun?.status === 'success'
      ? 'Healthy'
      : lastRun?.status
        ? humanise(lastRun.status)
        : 'Idle';
  const crawlerStatusTone = running
    ? 'orange'
    : lastRun?.status === 'failed'
      ? 'warning'
      : lastRun?.status === 'success'
        ? 'green'
        : 'navy';

  const catalogueBreakdown = [
    { label: 'Scholarship records', count: totalScholarships, color: '#0a2342' },
    { label: 'Course records', count: stats?.activeCourses ?? 0, color: '#f26a21' },
    { label: 'Career records', count: stats?.activeCareers ?? 0, color: '#2f9e5b' },
    { label: 'Institution records', count: stats?.activeUniversities ?? 0, color: '#4b5d76' },
  ];

  const tools = [
    {
      to: '/admin/scholarships',
      icon: 'scholarship',
      title: 'Manage scholarships',
      note: 'Create, edit and publish',
      badge: `${stats?.activeScholarships ?? 0} live`,
    },
    {
      to: '/admin/scholarship-discovery',
      icon: 'search',
      title: 'Scholarship discovery',
      note: 'Find and review web programmes',
    },
    {
      to: '/admin/updates',
      icon: 'alert',
      title: 'Review updates',
      note: `${flaggedCount} waiting`,
      badge: flaggedCount > 0 ? `${flaggedCount}` : null,
      urgent: flaggedCount > 0,
    },
    {
      to: '/admin/courses',
      icon: 'database',
      title: 'Manage catalogue',
      note: `${catalogTotal} active records`,
    },
    {
      to: '/admin/crawler',
      icon: 'refresh',
      title: 'Crawler history',
      note: 'Runs, failures and duration',
    },
    {
      to: '/admin/audit',
      icon: 'shield',
      title: 'Audit trail',
      note: 'Review administrator changes',
    },
  ];

  async function runCrawler() {
    const response = await trigger();
    if (!response.error) {
      window.setTimeout(refreshRunning, 4000);
      window.setTimeout(reload, 6000);
    }
  }

  return (
    <div className="admin-dashboard">
      <AdminPageHeader
        title="Dashboard"
        description="Scholarships, catalogue records and recent updates."
        actions={
          <>
            <Link to="/admin/scholarships" className={`${linkButton} admin-banner-primary`}>
              <Icon name="plus" className="h-4 w-4" /> Add scholarship
            </Link>
            <Button
              variant="secondary"
              onClick={runCrawler}
              loading={pending}
              disabled={Boolean(running)}
              iconLeft={<Icon name="refresh" className="h-4 w-4" />}
              className="admin-banner-secondary"
            >
              {running ? 'Crawler running' : 'Refresh data'}
            </Button>
          </>
        }
      />

      {triggerError && <Alert variant="error">{triggerError.message}</Alert>}
      {result && !running && (
        <Alert variant="success">{result.run_hint ?? 'The crawler refresh was started.'}</Alert>
      )}
      {flaggedCount > 0 && (
        <Alert
          variant="warning"
          title={`${flaggedCount} record${flaggedCount === 1 ? '' : 's'} need review.`}
          className="admin-review-alert"
        >
          Check the source before publishing.{' '}
          <Link to="/admin/updates" className="admin-review-link">
            Open review queue
          </Link>
        </Alert>
      )}

      <div className="admin-layout">
        <div className="admin-main">
          <section className="admin-panel admin-overview" aria-labelledby="overview-heading">
            <div className="admin-section-heading">
              <div>
                <span className="admin-eyebrow">OVERVIEW</span>
                <h2 id="overview-heading">At a glance</h2>
                <p>Live operational and catalogue totals</p>
              </div>
              <button type="button" onClick={reload} className="admin-pill-action">
                <Icon name="refresh" className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
            <div className="admin-metric-grid">
              <MetricCard
                label="Scholarships"
                value={totalScholarships}
                note={`${stats?.activeScholarships ?? 0} published`}
                icon="scholarship"
                tone="navy"
                href="/admin/scholarships"
              />
              <MetricCard
                label="Needs review"
                value={flaggedCount}
                note={flaggedCount ? 'Action required' : 'Queue is clear'}
                icon="alert"
                tone={flaggedCount ? 'warning' : 'green'}
                href="/admin/updates"
              />
              <MetricCard
                label="Last crawler run"
                value={
                  lastRun?.status === 'success'
                    ? 'Healthy'
                    : lastRun?.status
                      ? humanise(lastRun.status)
                      : 'Never'
                }
                note={lastRun?.started_at ? formatDate(lastRun.started_at) : 'No run recorded'}
                icon="refresh"
                tone={lastRun?.status === 'failed' ? 'warning' : 'green'}
                href="/admin/crawler"
              />
              <MetricCard
                label="Active courses"
                value={stats?.activeCourses ?? 0}
                note="In the catalogue"
                icon="book"
                tone="sky"
                href="/admin/courses"
              />
              <MetricCard
                label="Career pathways"
                value={stats?.activeCareers ?? 0}
                note="Visible to students"
                icon="career"
                tone="orange"
                href="/admin/courses"
              />
              <MetricCard
                label="Universities"
                value={stats?.activeUniversities ?? 0}
                note="Active institutions"
                icon="database"
                tone="slate"
                href="/admin/courses"
              />
            </div>
          </section>

          <section className="admin-operations-board" aria-label="Operations board">
            <div className="admin-charts-grid">
              <Card
                as="article"
                className="admin-panel admin-board-panel"
                aria-labelledby="scholarship-status-heading"
              >
                <div className="admin-panel-heading">
                  <div>
                    <span className="admin-eyebrow">SCHOLARSHIPS</span>
                    <h2 id="scholarship-status-heading">Scholarship status</h2>
                    <p>Distribution across {totalScholarships} records</p>
                  </div>
                </div>
                {totalScholarships === 0 ? (
                  <EmptyState
                    title="No scholarship data"
                    description="Add a scholarship or run the crawler to populate this chart."
                  />
                ) : (
                  <>
                    <div className="admin-chart-frame" aria-hidden="true">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={scholarshipData}
                          onMouseMove={(state) =>
                            setHoveredStatus(
                              state?.isTooltipActive ? Number(state.activeTooltipIndex) : null
                            )
                          }
                          onMouseLeave={() => setHoveredStatus(null)}
                          margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
                        >
                          <CartesianGrid stroke="#dde5f0" vertical={false} />
                          <XAxis
                            dataKey="name"
                            tick={{ fill: '#4b5d76', fontSize: 12 }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#4b5d76', fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip
                            content={<ChartTooltip total={totalScholarships} />}
                            cursor={{ fill: '#f3f6fb' }}
                          />
                          <Bar
                            dataKey="value"
                            name="Records"
                            radius={[6, 6, 0, 0]}
                            maxBarSize={44}
                            isAnimationActive={false}
                            activeBar={{ stroke: '#0a2342', strokeWidth: 1.5 }}
                          >
                            {scholarshipData.map((entry, index) => (
                              <Cell
                                key={entry.name}
                                fill={STATUS_COLOURS[index]}
                                fillOpacity={
                                  hoveredStatus === null || hoveredStatus === index ? 1 : 0.3
                                }
                                style={{ transition: 'fill-opacity 120ms ease' }}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="admin-status-legend">
                      {scholarshipData.map((item, index) => (
                        <li key={item.name}>
                          <span className="admin-legend-label">
                            <span
                              className="admin-legend-dot"
                              style={{ backgroundColor: STATUS_COLOURS[index] }}
                            />
                            {item.name}
                          </span>
                          <strong className="tabular-nums">{item.value}</strong>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </Card>

              <Card
                as="article"
                className="admin-panel admin-board-panel"
                aria-labelledby="crawler-performance-heading"
              >
                <div className="admin-panel-heading">
                  <div>
                    <span className="admin-eyebrow">INGESTION</span>
                    <h2 id="crawler-performance-heading">Crawler performance</h2>
                    <p>Records handled across the latest runs</p>
                  </div>
                  <Link to="/admin/crawler" className="admin-inline-link">
                    View logs
                  </Link>
                </div>
                {crawlData.length === 0 ? (
                  <EmptyState
                    title="No crawler history"
                    description="Performance appears here after the first crawler run."
                  />
                ) : (
                  <>
                    <div className="admin-chart-frame" aria-hidden="true">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={crawlData}
                          margin={{ top: 8, right: 4, left: -24, bottom: 0 }}
                          onMouseMove={(state) =>
                            setHoveredRun(
                              state?.isTooltipActive ? Number(state.activeTooltipIndex) : null
                            )
                          }
                          onMouseLeave={() => setHoveredRun(null)}
                        >
                          <CartesianGrid stroke="#dde5f0" vertical={false} />
                          <XAxis
                            dataKey="date"
                            tick={{ fill: '#4b5d76', fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fill: '#4b5d76', fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <Tooltip content={<ChartTooltip />} cursor={{ fill: '#f3f6fb' }} />
                          {CRAWL_SERIES.map(([name, colour]) => (
                            <Bar
                              key={name}
                              dataKey={name}
                              fill={colour}
                              hide={hiddenSeries.includes(name)}
                              radius={[5, 5, 0, 0]}
                              isAnimationActive={false}
                              activeBar={{ stroke: '#0a2342', strokeWidth: 1.5 }}
                            >
                              {crawlData.map((run, index) => (
                                <Cell
                                  key={index}
                                  fillOpacity={hoveredRun === null || hoveredRun === index ? 1 : 0.25}
                                  style={{ transition: 'fill-opacity 120ms ease' }}
                                />
                              ))}
                            </Bar>
                          ))}
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="admin-series-bar" aria-label="Visible crawler series">
                      {CRAWL_SERIES.map(([name, colour]) => {
                        const isHidden = hiddenSeries.includes(name);
                        return (
                          <button
                            key={name}
                            type="button"
                            aria-pressed={!isHidden}
                            onClick={() =>
                              setHiddenSeries((current) =>
                                current.includes(name)
                                  ? current.filter((item) => item !== name)
                                  : [...current, name]
                              )
                            }
                            className={`admin-series-chip${isHidden ? ' is-hidden' : ''}`}
                          >
                            <span
                              className="admin-legend-dot"
                              style={{ backgroundColor: colour }}
                            />
                            {name}
                          </button>
                        );
                      })}
                      <span className="admin-series-hint">Click to show or hide</span>
                    </div>
                    <p className="sr-only">
                      Latest crawler runs are also available as a data table on the crawler logs
                      page.
                    </p>
                  </>
                )}
              </Card>
            </div>

            <Card
              as="article"
              className="admin-panel admin-board-panel admin-activity-panel"
              aria-labelledby="recent-activity-heading"
            >
              <div className="admin-panel-heading">
                <div>
                  <span className="admin-eyebrow">AUDIT STREAM</span>
                  <h2 id="recent-activity-heading">Recent activity</h2>
                  <p>Latest administrator changes</p>
                </div>
                <Link to="/admin/audit" className="admin-inline-link">
                  View all
                </Link>
              </div>
              {recentAudit.length === 0 ? (
                <EmptyState
                  title="No activity yet"
                  description="Catalogue edits will appear here automatically."
                />
              ) : (
                <div
                  className="admin-activity-table-wrap overflow-x-auto"
                  tabIndex={0}
                  role="region"
                  aria-label="Recent activity records"
                >
                  <table className="admin-activity-table w-full border-collapse">
                    <caption className="sr-only">Recent administrator activity</caption>
                    <thead>
                      <tr>
                        <th>Activity</th>
                        <th>Area</th>
                        <th className="text-right">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentAudit.map((entry) => (
                        <tr key={entry.id}>
                          <td>
                            <p className="admin-activity-title">{humanise(entry.action)}</p>
                            <p className="admin-activity-sub">
                              {entry.metadata?.name ?? entry.metadata?.label ?? 'System record'}
                            </p>
                          </td>
                          <td>
                            <Badge>{humanise(entry.target_table ?? 'system')}</Badge>
                          </td>
                          <td className="admin-activity-date tabular-nums">
                            {formatDate(entry.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </section>
        </div>

        <aside className="admin-rail" aria-label="Admin tools and status">
          <Card
            as="nav"
            className="admin-panel admin-quick-access"
            aria-labelledby="quick-access-heading"
          >
            <div className="admin-panel-heading">
              <div>
                <span className="admin-eyebrow">TOOLS</span>
                <h2 id="quick-access-heading">Quick access</h2>
                <p>All management workspaces</p>
              </div>
            </div>
            <div className="admin-quick-links">
              {tools.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`admin-quick-link group${item.urgent ? ' is-urgent' : ''}`}
                >
                  <span className="admin-quick-icon">
                    <Icon name={item.icon} className="h-4 w-4" />
                  </span>
                  <span className="admin-quick-copy">
                    <span className="admin-quick-title">{item.title}</span>
                    <span className="admin-quick-note">{item.note}</span>
                  </span>
                  {item.badge && (
                    <span className={`admin-quick-badge${item.urgent ? ' is-urgent' : ''}`}>
                      {item.badge}
                    </span>
                  )}
                  <Icon name="arrowRight" className="admin-quick-arrow h-4 w-4" />
                </Link>
              ))}
            </div>
          </Card>

          <Card as="section" className="admin-panel admin-health-card" aria-label="Catalogue summary">
            <div className="admin-panel-heading">
              <div>
                <span className="admin-eyebrow">HEALTH</span>
                <h2>System snapshot</h2>
              </div>
              <span className={`admin-status-pill is-${crawlerStatusTone}`}>
                <span className="admin-status-dot" aria-hidden="true" />
                {crawlerStatusLabel}
              </span>
            </div>
            <dl className="admin-snapshot-list">
              {catalogueBreakdown.map((item) => {
                const share =
                  allRecordsTotal > 0 ? Math.round((item.count / allRecordsTotal) * 100) : 0;
                return (
                  <div key={item.label} className="admin-snapshot-row">
                    <div className="admin-snapshot-meta">
                      <dt>{item.label}</dt>
                      <dd className="tabular-nums">
                        <strong>{item.count}</strong>
                        <span>{share}%</span>
                      </dd>
                    </div>
                    <div className="admin-snapshot-meter" aria-hidden="true">
                      <span
                        style={{
                          width: `${item.count > 0 ? Math.max(share, 4) : 0}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </dl>
            <p className="admin-snapshot-foot">
              Total indexed records: <strong className="tabular-nums">{allRecordsTotal}</strong>
            </p>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export default AdminHome;
