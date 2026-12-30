import { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { EXAM_TYPES } from '@/types';
import { examLabel } from '@/lib/academicAverage';
import { pointsToGrade } from '@/lib/format';

// Six clearly different colours that read on white (ui-spec §2.6: at most six lines).
const COLOURS = ['#0a2342', '#f26a21', '#1d8f8a', '#7b5cd6', '#d6457a', '#2f7a46'];
const MAX_LINES = COLOURS.length;

/**
 * Performance across the student's exams (FR-ACAD-06, ui-spec §2.6).
 *
 * The y-axis is grade points 0-9 labelled with letter grades, because a student thinks in A/B/C.
 * A dashed line marks the 7.0 "Strong" threshold (§8.3). Lines are straight between exams (a curve
 * would invent grades in between). Hover a line, or a name in the key, to pick that subject out;
 * a small tag with the subject's name follows the pointer. A table beneath is the text alternative
 * and lists every subject, even when only six can be drawn at once.
 *
 * Six lines is the most that stay readable, so with more subjects the student chooses which to
 * plot. `series` arrives in the order that matters most (the subjects to work on first); the first
 * six are drawn to begin with.
 *
 * @param {{
 *   series: { name: string, points: Record<string, number | null> }[],
 *   examTypes?: string[],
 *   examLabels?: Record<string, string>,
 * }} props
 */
export function AcademicTrendChart({ series, examTypes = EXAM_TYPES, examLabels = {} }) {
  const [focus, setFocus] = useState(null);
  // Subjects whose line is under the pointer, and where to draw the small name tag.
  const [hover, setHover] = useState(null);
  // the subjects the student has asked to see; the first six to begin with
  const [picked, setPicked] = useState(() => series.slice(0, MAX_LINES).map((item) => item.name));
  const inPicked = series.filter((item) => picked.includes(item.name)).slice(0, MAX_LINES);
  const shown = inPicked.length ? inPicked : series.slice(0, MAX_LINES);
  const choosable = series.length > MAX_LINES;
  const toggle = (name) =>
    setPicked(() => {
      const names = shown.map((item) => item.name);
      if (names.includes(name)) return names.length > 1 ? names.filter((n) => n !== name) : names;
      return names.length < MAX_LINES ? [...names, name] : names;
    });

  const data = examTypes.map((examType) => {
    const row = { exam: examLabel(examType, examLabels) };
    for (const s of shown) row[s.name] = s.points[examType] ?? null;
    return row;
  });

  if (!shown.length) return null;
  const dim = (name) => (hover ? !hover.names.includes(name) : focus && focus !== name);

  // Work out which line(s) are nearest the pointer, so the tag follows where the student points.
  // Lines that sit on top of each other (the same grades) are all named.
  const track = (event) => {
    const frame = event.currentTarget;
    const box = frame.getBoundingClientRect();
    const paths = frame.querySelectorAll('.rail-hit .recharts-line-curve');
    const distances = [];
    paths.forEach((path, index) => {
      const matrix = path.getScreenCTM();
      const length = path.getTotalLength();
      if (!matrix || !length) return;
      let best = Infinity;
      for (let step = 0; step <= 60; step += 1) {
        const point = path.getPointAtLength((length * step) / 60);
        const x = point.x * matrix.a + matrix.e;
        const y = point.y * matrix.d + matrix.f;
        best = Math.min(best, Math.hypot(event.clientX - x, event.clientY - y));
      }
      distances.push([shown[index]?.name, best]);
    });
    const nearest = Math.min(...distances.map(([, d]) => d));
    if (!distances.length || nearest > 16) {
      setHover(null);
      return;
    }
    setHover({
      names: distances.filter(([, d]) => d <= nearest + 5).map(([name]) => name),
      x: event.clientX - box.left,
      y: event.clientY - box.top,
    });
  };

  return (
    <div>
      {choosable && (
        <p className="rail-chart-count" role="status">
          Showing {shown.length} of {series.length} subjects. Choose up to {MAX_LINES}.
        </p>
      )}
      <ul
        className="rail-chart-key"
        aria-label={
          choosable
            ? 'Subjects. Press one to show or hide it on the chart.'
            : 'Subjects. Hover one to pick it out on the chart.'
        }
      >
        {series.map((s) => {
          const index = shown.findIndex((item) => item.name === s.name);
          const on = index !== -1;
          const tone = on ? COLOURS[index % COLOURS.length] : '#8696ad';
          return (
            <li key={s.name}>
              <button
                type="button"
                className={
                  `${focus === s.name ? 'is-focus' : ''}${on ? '' : ' is-off'}`.trim() || undefined
                }
                style={{ '--tone': tone }}
                aria-pressed={choosable ? on : undefined}
                disabled={choosable && !on && shown.length >= MAX_LINES}
                onClick={choosable ? () => toggle(s.name) : undefined}
                onMouseEnter={() => on && setFocus(s.name)}
                onMouseLeave={() => setFocus(null)}
                onFocus={() => on && setFocus(s.name)}
                onBlur={() => setFocus(null)}
              >
                <i style={{ background: tone }} />
                {s.name}
              </button>
            </li>
          );
        })}
      </ul>

      <div
        className="rail-chart-frame h-80 w-full"
        aria-hidden="true"
        onMouseMove={track}
        onMouseLeave={() => setHover(null)}
      >
        {hover && (
          <span className="rail-chart-tag" style={{ left: hover.x, top: hover.y }}>
            {hover.names.map((name) => (
              <span key={name}>
                <i
                  style={{
                    background: COLOURS[shown.findIndex((item) => item.name === name) % 6],
                  }}
                />
                {name}
              </span>
            ))}
          </span>
        )}
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 12, right: 24, bottom: 8, left: 0 }}>
            <CartesianGrid stroke="#e3eaf4" vertical={false} />
            <XAxis
              dataKey="exam"
              interval={0}
              padding={{ left: 36, right: 36 }}
              tick={{ fill: '#4b5d76', fontSize: 13 }}
              tickLine={false}
              axisLine={{ stroke: '#c9d4e4' }}
            />
            <YAxis
              domain={[0, 9]}
              ticks={[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]}
              tickFormatter={pointsToGrade}
              tick={{ fill: '#4b5d76', fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              width={36}
            />
            <ReferenceLine y={7} stroke="#f26a21" strokeDasharray="5 5" strokeOpacity={0.55} />
            {shown.map((s, i) => (
              <Line
                key={s.name}
                type="linear"
                dataKey={s.name}
                stroke={COLOURS[i % COLOURS.length]}
                strokeWidth={focus === s.name ? 4 : 2.5}
                strokeOpacity={dim(s.name) ? 0.15 : 1}
                dot={{ r: focus === s.name ? 5 : 4, fill: '#fff', strokeWidth: 2.5 }}
                activeDot={{ r: 7, strokeWidth: 3, fill: '#fff' }}
                connectNulls
                isAnimationActive={false}
              />
            ))}
            {/* Wide invisible copies so a line is easy to point at. */}
            {shown.map((s) => (
              <Line
                key={`hit-${s.name}`}
                className="rail-hit"
                type="linear"
                dataKey={s.name}
                stroke="transparent"
                strokeWidth={16}
                dot={false}
                activeDot={false}
                legendType="none"
                tooltipType="none"
                connectNulls
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <p className="rail-chart-note">
        <i aria-hidden="true" /> The dashed line is where Strong starts (A−).
      </p>

      {/* Text alternative — required, not optional (ui-spec §2.6). Lists every subject. */}
      <details className="rail-chart-table mt-2">
        <summary>See every grade as a table</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-body-sm">
            <caption className="sr-only">Grades by subject across your examinations</caption>
            <thead>
              <tr className="border-b border-ink-300 text-left text-caption text-ink-500">
                <th className="py-2 pr-3">Subject</th>
                {examTypes.map((et) => (
                  <th key={et} className="px-2 py-2">
                    {examLabel(et, examLabels)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.name} className="border-b border-ink-100">
                  <td className="py-2 pr-3 text-ink-900">{s.name}</td>
                  {examTypes.map((et) => (
                    <td key={et} className="px-2 py-2 tabular-nums text-ink-700">
                      {s.points[et] == null ? '—' : pointsToGrade(s.points[et])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export default AcademicTrendChart;
