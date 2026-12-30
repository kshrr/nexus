import { jsPDF } from 'jspdf';
import { formatDate, pointsToGrade } from './format.js';
import { bandFor, examLabel, sortExams, summariseResults } from './academicAverage.js';
import { EDUCATION_LEVEL_LABELS } from '../types/index.js';

/**
 * The student portfolio: a two-to-three page PDF with a passport photo, personal
 * details, the interest (RIASEC) result, the academic result and the recommendations.
 * It is for a student to talk through with a parent or teacher, not for an application.
 *
 * Built in the browser with jsPDF's standard fonts. Everything is drawn from the same
 * records the website shows; nothing here is sent anywhere. The photo and logos arrive
 * as data URLs prepared by the caller, so this function stays synchronous.
 *
 * Page budget: sections are laid out in order (identity, interests, academics, courses,
 * careers, scholarships, discussion prompts). If that needs more than two pages the whole
 * document is laid out again in a tighter mode. Optional blocks that still do not fit are
 * dropped rather than starting a fourth page, and never more than three pages are written.
 */

const NAVY = [10, 35, 66];
const NAVY_2 = [22, 59, 107];
const ORANGE = [242, 106, 33];
const ORANGE_SOFT = [255, 240, 230];
const TINT = [243, 246, 251];
const LINE = [221, 229, 240];
const TEXT_2 = [75, 93, 118];
const GREEN = [47, 158, 91];
const GREEN_SOFT = [227, 244, 232];
const AMBER = [196, 126, 26];
const RED = [200, 72, 62];
const WHITE = [255, 255, 255];
const BAND_COLORS = { strong: GREEN, average: AMBER, weak: RED };
const BAND_LABELS = { strong: 'Strong', average: 'Average', weak: 'Needs work' };

const DIMENSIONS = [
  ['Realistic', 'realistic_score', 'R', 'practical, hands-on and technical work'],
  ['Investigative', 'investigative_score', 'I', 'analysing, researching and solving problems'],
  ['Artistic', 'artistic_score', 'A', 'creating, designing and expressing ideas'],
  ['Social', 'social_score', 'S', 'helping, teaching and working with people'],
  ['Enterprising', 'enterprising_score', 'E', 'leading, persuading and starting things'],
  ['Conventional', 'conventional_score', 'C', 'organising, planning and working with detail'],
];

const PAGE = { w: 210, h: 297, margin: 14, top: 16, bottom: 283 };
const USABLE = PAGE.w - PAGE.margin * 2;

/** Standard PDF fonts only cover Latin-1: swap typographic characters, drop the rest. */
function clean(value) {
  return String(value ?? '')
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, '-')
    .replace(/…/g, '...')
    .replace(/[•·●]/g, '-')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[^ -ÿ\n]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** The text cut to `lines` lines of `width` mm, with an ellipsis if it was longer. */
function fit(pdf, value, width, lines = 1) {
  const text = clean(value);
  if (!text) return [];
  const wrapped = pdf.splitTextToSize(text, width);
  if (wrapped.length <= lines) return wrapped;
  const kept = wrapped.slice(0, lines);
  kept[lines - 1] = `${kept[lines - 1].replace(/\s*\S*$/, '').replace(/[,;:.\s]+$/, '')}...`;
  return kept;
}

function setText(pdf, { size = 9, bold = false, color = NAVY } = {}) {
  pdf.setFont('helvetica', bold ? 'bold' : 'normal');
  pdf.setFontSize(size);
  pdf.setTextColor(...color);
}

function tick(pdf, x, y, color = GREEN) {
  pdf.setDrawColor(...color);
  pdf.setLineWidth(0.5);
  pdf.line(x, y - 0.9, x + 0.9, y + 0.1);
  pdf.line(x + 0.9, y + 0.1, x + 2.5, y - 1.9);
}

function pill(
  pdf,
  text,
  x,
  y,
  { fill = ORANGE_SOFT, color = ORANGE, size = 7.5, align = 'left' } = {}
) {
  setText(pdf, { size, bold: true, color });
  const width = pdf.getTextWidth(text) + 5;
  const left = align === 'right' ? x - width : x;
  pdf.setFillColor(...fill);
  pdf.roundedRect(left, y - 3.6, width, 5.2, 2.6, 2.6, 'F');
  pdf.text(text, left + 2.5, y);
  return width;
}

function sectionTitle(pdf, y, title, note) {
  pdf.setFillColor(...ORANGE);
  pdf.roundedRect(PAGE.margin, y - 3.6, 1.8, 5.2, 0.9, 0.9, 'F');
  setText(pdf, { size: 12, bold: true });
  pdf.text(clean(title), PAGE.margin + 4.5, y + 0.4);
  if (note) {
    setText(pdf, { size: 7.5, color: TEXT_2 });
    pdf.text(clean(note), PAGE.w - PAGE.margin, y + 0.4, { align: 'right' });
  }
  return 9;
}

function fitImage(pdf, image, x, y, boxW, boxH, format = 'PNG') {
  if (!image?.dataUrl) return false;
  const ratio = image.width && image.height ? image.width / image.height : 1;
  let w = boxW;
  let h = w / ratio;
  if (h > boxH) {
    h = boxH;
    w = h * ratio;
  }
  try {
    pdf.addImage(image.dataUrl, format, x + (boxW - w) / 2, y + (boxH - h) / 2, w, h);
    return true;
  } catch {
    return false;
  }
}

// ───────── blocks ─────────

function drawHeader(pdf, { nexusLogo, now }) {
  pdf.setFillColor(...NAVY);
  pdf.rect(0, 0, PAGE.w, 26, 'F');
  pdf.setFillColor(...ORANGE);
  pdf.rect(0, 26, PAGE.w, 1.2, 'F');
  if (!fitImage(pdf, nexusLogo, PAGE.margin, 7, 44, 12)) {
    setText(pdf, { size: 19, bold: true, color: WHITE });
    pdf.text('NEXUS', PAGE.margin, 18);
  }
  setText(pdf, { size: 11, bold: true, color: WHITE });
  pdf.text('STUDENT PORTFOLIO', PAGE.w - PAGE.margin, 14, { align: 'right' });
  setText(pdf, { size: 8, color: [200, 214, 232] });
  pdf.text(`Prepared ${formatDate(now)}`, PAGE.w - PAGE.margin, 20, { align: 'right' });
  return 33;
}

function initials(name) {
  const parts = clean(name).split(' ').filter(Boolean);
  return (
    (parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')
  ).toUpperCase();
}

function identityDetails(profile, now) {
  const details = [];
  if (profile?.email) details.push(['EMAIL', profile.email]);
  if (profile?.birth_year) {
    const age = now.getFullYear() - Number(profile.birth_year);
    if (age > 5 && age < 100) details.push(['AGE', `About ${age} years old`]);
  }
  if (profile?.nationality)
    details.push([
      'NATIONALITY',
      profile.nationality === 'malaysian' ? 'Malaysian' : 'Non-Malaysian',
    ]);
  if (profile?.career_goal) details.push(['CAREER GOAL', profile.career_goal]);
  if (profile?.target_industry) details.push(['PREFERRED INDUSTRY', profile.target_industry]);
  return details.slice(0, 6);
}

function drawIdentity(pdf, y, { profile, photo, now }) {
  const height = 52;
  pdf.setFillColor(...TINT);
  pdf.roundedRect(PAGE.margin, y, USABLE, height, 3, 3, 'F');
  const px = PAGE.margin + 5;
  const py = y + 5;
  let drawn = false;
  if (photo?.dataUrl) {
    try {
      pdf.addImage(photo.dataUrl, 'JPEG', px, py, 32, 42);
      drawn = true;
    } catch {
      drawn = false;
    }
  }
  if (drawn) {
    pdf.setDrawColor(...WHITE);
    pdf.setLineWidth(0.8);
    pdf.rect(px, py, 32, 42, 'S');
  } else {
    pdf.setFillColor(...NAVY_2);
    pdf.roundedRect(px, py, 32, 42, 2, 2, 'F');
    setText(pdf, { size: 22, bold: true, color: WHITE });
    pdf.text(initials(profile?.full_name) || 'N', px + 16, py + 25, { align: 'center' });
  }

  const x0 = px + 40;
  const textWidth = PAGE.margin + USABLE - x0 - 5;
  setText(pdf, { size: 17, bold: true });
  const nameLines = fit(pdf, profile?.full_name || 'Name not provided', textWidth, 2);
  let ty = y + 13;
  nameLines.forEach((line) => {
    pdf.text(line, x0, ty);
    ty += 7;
  });
  const stage = EDUCATION_LEVEL_LABELS[profile?.education_level];
  if (stage) {
    setText(pdf, { size: 9.5, bold: true, color: ORANGE });
    pdf.text(`${stage} student`, x0, ty - 1);
  }
  const details = identityDetails(profile, now);
  const colW = textWidth / 2;
  let row = 0;
  details.forEach(([label, value], index) => {
    const col = index % 2;
    row = Math.floor(index / 2);
    const dx = x0 + col * colW;
    const dy = y + 29 + row * 8.5;
    setText(pdf, { size: 6.5, bold: true, color: TEXT_2 });
    pdf.text(label, dx, dy, { charSpace: 0.4 });
    setText(pdf, { size: 8.5, color: NAVY });
    pdf.text(fit(pdf, value, colW - 4, 1), dx, dy + 4);
  });
  return height;
}

function drawRadar(pdf, cx, cy, radius, riasec) {
  const angle = (index) => -Math.PI / 2 + (index * Math.PI) / 3;
  const point = (index, distance) => [
    cx + Math.cos(angle(index)) * distance,
    cy + Math.sin(angle(index)) * distance,
  ];
  pdf.setLineWidth(0.25);
  pdf.setDrawColor(...LINE);
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    for (let i = 0; i < 6; i += 1) {
      pdf.line(...point(i, radius * fraction), ...point((i + 1) % 6, radius * fraction));
    }
  }
  for (let i = 0; i < 6; i += 1) pdf.line(cx, cy, ...point(i, radius));
  const scores = DIMENSIONS.map(([, key]) => Number(riasec?.[key]));
  const complete = DIMENSIONS.every(
    ([, key], i) => riasec?.[key] != null && Number.isFinite(scores[i])
  );
  if (complete) {
    const vertices = scores.map((score, index) =>
      point(index, (radius * Math.max(0, Math.min(24, score))) / 24)
    );
    pdf.setFillColor(252, 211, 182);
    for (let i = 0; i < 6; i += 1) {
      pdf.triangle(cx, cy, ...vertices[i], ...vertices[(i + 1) % 6], 'F');
    }
    pdf.setDrawColor(...ORANGE);
    pdf.setLineWidth(0.8);
    for (let i = 0; i < 6; i += 1) pdf.line(...vertices[i], ...vertices[(i + 1) % 6]);
    pdf.setFillColor(...NAVY);
    vertices.forEach((vertex) => pdf.circle(...vertex, 0.9, 'F'));
  }
  DIMENSIONS.forEach(([, , letter], i) => {
    const [lx, ly] = point(i, radius + 5);
    setText(pdf, { size: 8.5, bold: true });
    pdf.text(letter, lx, ly + 1.4, { align: 'center' });
  });
  return complete;
}

function drawInterests(pdf, y, { riasec }) {
  const used = sectionTitle(
    pdf,
    y,
    'My interests (RIASEC)',
    riasec?.completed_at ? `Assessment completed ${formatDate(riasec.completed_at)}` : null
  );
  const top = y + used;
  const height = 58;
  pdf.setFillColor(...TINT);
  pdf.roundedRect(PAGE.margin, top, USABLE, height, 3, 3, 'F');
  const complete = drawRadar(pdf, PAGE.margin + 33, top + 29, 20, riasec);
  if (!complete) {
    setText(pdf, { size: 8, color: TEXT_2 });
    pdf.text('Complete score set unavailable', PAGE.margin + 33, top + 31, { align: 'center' });
  }

  const x0 = PAGE.margin + 70;
  setText(pdf, { size: 6.5, bold: true, color: TEXT_2 });
  pdf.text('HOLLAND CODE', x0, top + 8, { charSpace: 0.4 });
  const code = clean(riasec?.holland_code || 'n/a');
  setText(pdf, { size: 24, bold: true, color: ORANGE });
  pdf.text(code, x0, top + 19, { charSpace: 2 });

  const colW = 33;
  DIMENSIONS.forEach(([name, key], index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const bx = x0 + 36 + col * (colW + 5);
    const by = top + 8 + row * 9;
    const score = riasec?.[key];
    const numeric = score != null && Number.isFinite(Number(score));
    setText(pdf, { size: 7.5, bold: true });
    pdf.text(name, bx, by);
    setText(pdf, { size: 7.5, color: TEXT_2 });
    pdf.text(numeric ? `${Number(score)}/24` : 'n/a', bx + colW, by, { align: 'right' });
    pdf.setFillColor(...LINE);
    pdf.roundedRect(bx, by + 1.6, colW, 1.8, 0.9, 0.9, 'F');
    if (numeric) {
      pdf.setFillColor(...ORANGE);
      pdf.roundedRect(
        bx,
        by + 1.6,
        Math.max(0.6, (colW * Math.max(0, Math.min(24, Number(score)))) / 24),
        1.8,
        0.9,
        0.9,
        'F'
      );
    }
  });

  const letters = clean(riasec?.holland_code || '')
    .toUpperCase()
    .split('')
    .slice(0, 3);
  const meanings = letters
    .map((letter) => DIMENSIONS.find((d) => d[2] === letter))
    .filter(Boolean)
    .map(([name, , , text]) => `${name}: ${text}`);
  if (meanings.length) {
    setText(pdf, { size: 6.5, bold: true, color: TEXT_2 });
    pdf.text('WHAT YOUR TOP INTERESTS POINT TO', x0, top + 38, { charSpace: 0.4 });
    setText(pdf, { size: 8, color: NAVY });
    meanings.forEach((line, i) => pdf.text(fit(pdf, line, USABLE - 76, 1), x0, top + 43 + i * 4.6));
  }
  return used + height;
}

// ── academics ──

function academicModel({ strengths, academicGrades, examLabels }) {
  const codes = Object.keys(academicGrades ?? {});
  const examKeys = sortExams([
    ...new Set(codes.flatMap((code) => Object.keys(academicGrades[code] ?? {}))),
  ]);
  const summary = examKeys.length ? summariseResults(codes, academicGrades, examKeys) : null;
  const counts = { strong: 0, average: 0, weak: 0 };
  for (const subject of strengths)
    if (counts[subject.strength] != null) counts[subject.strength] += 1;
  return { examKeys, summary, counts, examLabels: examLabels ?? {} };
}

function drawTile(pdf, x, y, w, h, label, value, sub, color) {
  pdf.setFillColor(...TINT);
  pdf.roundedRect(x, y, w, h, 2.5, 2.5, 'F');
  pdf.setFillColor(...color);
  pdf.roundedRect(x, y, 2, h, 1, 1, 'F');
  setText(pdf, { size: 6.5, bold: true, color: TEXT_2 });
  pdf.text(label, x + 6, y + 6, { charSpace: 0.4 });
  setText(pdf, { size: 15, bold: true, color });
  pdf.text(clean(value), x + 6, y + 14);
  if (sub) {
    setText(pdf, { size: 7, color: TEXT_2 });
    pdf.text(fit(pdf, sub, w - 9, 1), x + 6, y + h - 2.5);
  }
}

function drawTrend(pdf, x, y, w, h, model) {
  pdf.setFillColor(...TINT);
  pdf.roundedRect(x, y, w, h, 3, 3, 'F');
  setText(pdf, { size: 8, bold: true });
  pdf.text('Average grade at each exam', x + 5, y + 7);
  const left = x + 14;
  const right = x + w - 8;
  const top = y + 13;
  const bottom = y + h - 9;
  const keys = model.examKeys.slice(0, 5);
  const xAt = (i) =>
    keys.length === 1 ? (left + right) / 2 : left + ((right - left) * i) / (keys.length - 1);
  const yAt = (p) => bottom - ((bottom - top) * p) / 9;
  pdf.setLineWidth(0.25);
  for (const t of [0, 3, 6, 9]) {
    pdf.setDrawColor(...LINE);
    pdf.line(left, yAt(t), right, yAt(t));
    setText(pdf, { size: 6.5, color: TEXT_2 });
    pdf.text(pointsToGrade(t), left - 3, yAt(t) + 1.5, { align: 'right' });
  }
  pdf.setDrawColor(...GREEN);
  pdf.setLineDashPattern([1.4, 1.2], 0);
  pdf.line(left, yAt(7), right, yAt(7));
  pdf.setLineDashPattern([], 0);
  let previous = null;
  keys.forEach((key, i) => {
    const point = model.summary?.perExam?.[key];
    setText(pdf, { size: 6.2, color: TEXT_2 });
    const label = fit(
      pdf,
      examLabel(key, model.examLabels),
      Math.max(14, (right - left) / keys.length),
      2
    );
    label.forEach((line, li) =>
      pdf.text(line, xAt(i), bottom + 4.2 + li * 2.8, { align: 'center' })
    );
    if (point == null) return;
    const current = [xAt(i), yAt(point)];
    if (previous) {
      pdf.setDrawColor(...NAVY);
      pdf.setLineWidth(0.8);
      pdf.line(...previous, ...current);
    }
    pdf.setFillColor(...ORANGE);
    pdf.circle(...current, 1.3, 'F');
    setText(pdf, { size: 7, bold: true });
    pdf.text(pointsToGrade(point), current[0], current[1] - 2.4, { align: 'center' });
    previous = current;
  });
}

function drawSubjects(pdf, x, y, w, strengths, maxLines) {
  let cursor = y;
  const groups = ['strong', 'average', 'weak'];
  for (const band of groups) {
    const rows = strengths.filter((s) => s.strength === band);
    if (!rows.length) continue;
    setText(pdf, { size: 7, bold: true, color: BAND_COLORS[band] });
    pdf.text(`${BAND_LABELS[band].toUpperCase()} (${rows.length})`, x, cursor, { charSpace: 0.4 });
    cursor += 3.6;
    const text = rows
      .map(
        (s) =>
          `${clean(s.name)}${s.averagePoints == null ? '' : ` ${pointsToGrade(s.averagePoints)}`}`
      )
      .join(', ');
    setText(pdf, { size: 8, color: NAVY });
    const lines = fit(pdf, text, w, maxLines[band] ?? 2);
    lines.forEach((line) => {
      pdf.text(line, x, cursor);
      cursor += 3.9;
    });
    cursor += 2;
  }
  return cursor - y;
}

function academicHeight(model, strengths, compact) {
  if (!strengths.length && !model.examKeys.length) return 9 + 14;
  return 9 + 20 + 4 + (compact ? 44 : 52);
}

function drawAcademics(pdf, y, { strengths, academicGrades, examLabels, unavailable }, compact) {
  const model = academicModel({ strengths, academicGrades, examLabels });
  const used = sectionTitle(
    pdf,
    y,
    'My academic results',
    model.summary ? 'Later exams count more: SPM Actual x4, SPM Trial x3' : null
  );
  let top = y + used;
  if (!strengths.length && !model.examKeys.length) {
    setText(pdf, { size: 8.5, color: TEXT_2 });
    pdf.text(
      unavailable
        ? 'Saved exam grades could not be loaded for this portfolio.'
        : 'No saved exam grades yet, so the matches below rely on interests only.',
      PAGE.margin,
      top + 4
    );
    return used + 14;
  }
  const gap = 4;
  const tileW = (USABLE - gap * 3) / 4;
  const overall = model.summary?.overall;
  const band = bandFor(overall);
  drawTile(
    pdf,
    PAGE.margin,
    top,
    tileW,
    20,
    'OVERALL AVERAGE',
    overall == null ? 'n/a' : pointsToGrade(overall),
    overall == null ? null : `${overall.toFixed(1)} of 9 points`,
    band ? BAND_COLORS[band] : NAVY
  );
  drawTile(
    pdf,
    PAGE.margin + (tileW + gap),
    top,
    tileW,
    20,
    'STRONG SUBJECTS',
    String(model.counts.strong),
    'Average A- or above',
    GREEN
  );
  drawTile(
    pdf,
    PAGE.margin + (tileW + gap) * 2,
    top,
    tileW,
    20,
    'AVERAGE',
    String(model.counts.average),
    'Between C+ and B+',
    AMBER
  );
  drawTile(
    pdf,
    PAGE.margin + (tileW + gap) * 3,
    top,
    tileW,
    20,
    'NEEDS WORK',
    String(model.counts.weak),
    'Below C+',
    RED
  );
  top += 24;
  const h = compact ? 44 : 52;
  const trendW = 90;
  if (model.examKeys.length) drawTrend(pdf, PAGE.margin, top, trendW, h, model);
  drawSubjects(
    pdf,
    model.examKeys.length ? PAGE.margin + trendW + 6 : PAGE.margin,
    top + 4,
    model.examKeys.length ? USABLE - trendW - 6 : USABLE,
    strengths,
    compact ? { strong: 2, average: 2, weak: 2 } : { strong: 3, average: 3, weak: 2 }
  );
  return used + 24 + h;
}

// ── recommendations ──

function reasonLines(row, limit) {
  return (row.reasons ?? [])
    .filter((r) => r.satisfied && r.text)
    .slice(0, limit)
    .map((r) => r.text);
}

function matchLabel(row) {
  const score = Number(row.match_score);
  return row.match_score != null && Number.isFinite(score) ? `${Math.round(score)}% match` : null;
}

function drawCourseCard(pdf, x, y, w, h, row, logo) {
  const detail = row.detail;
  pdf.setFillColor(...WHITE);
  pdf.setDrawColor(...LINE);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');
  const hasLogo = fitImage(pdf, logo, x + 3, y + 3, 15, 11);
  const tx = x + (hasLogo ? 21 : 4);
  const tw = w - (hasLogo ? 24 : 8);
  setText(pdf, { size: 9, bold: true });
  const name = fit(pdf, detail.name, tw, 2);
  name.forEach((line, i) => pdf.text(line, tx, y + 6 + i * 4));
  setText(pdf, { size: 7.5, color: TEXT_2 });
  const sub = [detail.university_name, detail.pathway_type].filter(Boolean).join(' - ');
  const subY = y + 6 + name.length * 4 + 0.5;
  pdf.text(fit(pdf, sub, tw, 1), tx, subY);
  const reasons = reasonLines(row, h > 28 ? 3 : 2);
  let ry = Math.max(subY + 5, y + 17);
  reasons.forEach((text) => {
    tick(pdf, x + 4, ry);
    setText(pdf, { size: 7.3, color: NAVY });
    pdf.text(fit(pdf, text, w - 12, 1), x + 8, ry);
    ry += 4;
  });
  const match = matchLabel(row);
  if (match) pill(pdf, match, x + w - 3, y + h - 3, { align: 'right' });
}

function drawCareerCard(pdf, x, y, w, h, row, exploratory) {
  const detail = row.detail;
  pdf.setFillColor(...WHITE);
  pdf.setDrawColor(...LINE);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');
  setText(pdf, { size: 8.8, bold: true });
  const match = exploratory ? null : matchLabel(row);
  const nameW = w - 8 - (match ? 24 : 0);
  pdf.text(fit(pdf, detail.name, nameW, 1), x + 4, y + 5.5);
  if (match) pill(pdf, match, x + w - 3, y + 5.5, { align: 'right' });
  setText(pdf, { size: 7.3, color: TEXT_2 });
  pdf.text(fit(pdf, detail.field || 'Career', w - 8, 1), x + 4, y + 10);
  if (exploratory) {
    setText(pdf, { size: 7.2, color: ORANGE, bold: true });
    pdf.text(
      fit(
        pdf,
        `Worth exploring - shares ${(row.shared_letters ?? []).join(', ') || 'some'} with your code`,
        w - 8,
        1
      ),
      x + 4,
      y + 15
    );
    return;
  }
  reasonLines(row, h > 18 ? 2 : 1).forEach((text, i) => {
    tick(pdf, x + 4, y + 15 + i * 3.8);
    setText(pdf, { size: 7.2, color: NAVY });
    pdf.text(fit(pdf, text, w - 12, 1), x + 8, y + 15 + i * 3.8);
  });
}

function drawScholarshipRow(pdf, x, y, w, h, item) {
  pdf.setFillColor(...WHITE);
  pdf.setDrawColor(...LINE);
  pdf.setLineWidth(0.3);
  pdf.roundedRect(x, y, w, h, 2.5, 2.5, 'FD');
  setText(pdf, { size: 8.8, bold: true });
  pdf.text(fit(pdf, item.name, 88, 1), x + 4, y + 6);
  setText(pdf, { size: 7.3, color: TEXT_2 });
  const sub = [
    item.provider,
    item.deadline ? `Closes ${formatDate(item.deadline)}` : 'Rolling intake',
  ]
    .filter(Boolean)
    .join(' - ');
  pdf.text(fit(pdf, sub, 90, 1), x + 4, y + 10.5);
  if (item.checkable) {
    pill(pdf, `Meets ${item.satisfied} of ${item.checkable}`, x + 4, y + h - 3, {
      fill: GREEN_SOFT,
      color: GREEN,
    });
  }
  (item.met ?? []).slice(0, 2).forEach((text, i) => {
    tick(pdf, x + 100, y + 6 + i * 4.6);
    setText(pdf, { size: 7.3, color: NAVY });
    pdf.text(fit(pdf, text, w - 108, 1), x + 104, y + 6 + i * 4.6);
  });
}

function drawPrompts(pdf, y, { careers, courses }) {
  const used = sectionTitle(pdf, y, 'Talk it through with a parent or teacher');
  const top = y + used;
  const firstCourse = courses.find((r) => r.detail)?.detail?.name;
  const firstCareer = careers.find((r) => r.detail)?.detail?.name;
  const prompts = [
    firstCourse
      ? `What would I need to improve to be ready for ${firstCourse}?`
      : 'Which courses would suit my interests and grades?',
    firstCareer
      ? `Who could I speak to, or what could I try, to learn what ${firstCareer} is really like?`
      : 'Who could I speak to about the careers that interest me?',
    'Which entry requirements, costs and application dates should we check on each official page?',
  ];
  pdf.setFillColor(...ORANGE_SOFT);
  pdf.roundedRect(PAGE.margin, top, USABLE, 25, 3, 3, 'F');
  prompts.forEach((text, i) => {
    pdf.setFillColor(...ORANGE);
    pdf.circle(PAGE.margin + 6, top + 7 + i * 6.4, 1, 'F');
    setText(pdf, { size: 8.5, color: NAVY });
    pdf.text(fit(pdf, text, USABLE - 18, 1), PAGE.margin + 10, top + 8 + i * 6.4);
  });
  return used + 25;
}

// ───────── layout ─────────

function render(input, compact) {
  const {
    profile = {},
    riasec,
    strengths = [],
    careers = [],
    secondaryCareers = [],
    courses = [],
    academicGrades = {},
    examLabels = {},
    academicResultsUnavailable = false,
    scholarships = [],
    photo = null,
    assets = {},
    generatedAt,
    now = new Date(),
  } = input;

  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = drawHeader(pdf, { nexusLogo: assets.nexusLogo, now });
  let pages = 1;
  const room = (needed) => y + needed <= PAGE.bottom;
  const newPage = () => {
    pdf.addPage();
    pages += 1;
    pdf.setFillColor(...NAVY);
    pdf.rect(0, 0, PAGE.w, 5, 'F');
    pdf.setFillColor(...ORANGE);
    pdf.rect(0, 5, PAGE.w, 0.8, 'F');
    y = PAGE.top + 4;
  };
  /**
   * Draws a block that needs `height` mm. A block that does not fit opens a new page
   * (never past the third) unless `canOpenPage` is false, in which case it is dropped.
   */
  const place = (height, draw, { canOpenPage = true } = {}) => {
    if (!room(height)) {
      if (!canOpenPage || pages >= 3) return false;
      newPage();
      if (!room(height)) return false;
    }
    const used = draw(y);
    y += (used ?? height) + 7;
    return true;
  };

  place(52, (at) => drawIdentity(pdf, at, { profile, photo, now }));
  place(9 + 58, (at) => drawInterests(pdf, at, { riasec }));

  const model = academicModel({ strengths, academicGrades, examLabels });
  place(academicHeight(model, strengths, compact), (at) =>
    drawAcademics(
      pdf,
      at,
      { strengths, academicGrades, examLabels, unavailable: academicResultsUnavailable },
      compact
    )
  );

  const courseRows = courses.filter((r) => r.detail).slice(0, compact ? 4 : 4);
  if (courseRows.length) {
    const cardH = compact ? 27 : 31;
    const rows = Math.ceil(courseRows.length / 2);
    const height = 9 + rows * cardH + (rows - 1) * 3;
    place(height, (at) => {
      const used = sectionTitle(
        pdf,
        at,
        'Courses to look at',
        'With the university logo, where we have it'
      );
      const w = (USABLE - 4) / 2;
      courseRows.forEach((row, i) => {
        const x = PAGE.margin + (i % 2) * (w + 4);
        const cy = at + used + Math.floor(i / 2) * (cardH + 3);
        drawCourseCard(pdf, x, cy, w, cardH, row, assets.logos?.[row.detail.university_name]);
      });
      return height;
    });
  } else {
    place(18, (at) => {
      const used = sectionTitle(pdf, at, 'Courses to look at');
      setText(pdf, { size: 8.5, color: TEXT_2 });
      pdf.text('No course recommendations available yet.', PAGE.margin, at + used + 4);
      return 18;
    });
  }

  const careerRows = [
    ...careers.filter((r) => r.detail).map((row) => ({ row, exploratory: false })),
    ...secondaryCareers.filter((r) => r.detail).map((row) => ({ row, exploratory: true })),
  ].slice(0, compact ? 4 : 6);
  if (careerRows.length) {
    const cardH = compact ? 17 : 20;
    const rows = Math.ceil(careerRows.length / 2);
    const height = 9 + rows * cardH + (rows - 1) * 3;
    place(height, (at) => {
      const used = sectionTitle(
        pdf,
        at,
        'Careers to explore',
        'Following the course recommendations'
      );
      const w = (USABLE - 4) / 2;
      careerRows.forEach(({ row, exploratory }, i) => {
        const x = PAGE.margin + (i % 2) * (w + 4);
        const cy = at + used + Math.floor(i / 2) * (cardH + 3);
        drawCareerCard(pdf, x, cy, w, cardH, row, exploratory);
      });
      return height;
    });
  } else {
    place(18, (at) => {
      const used = sectionTitle(pdf, at, 'Careers to explore');
      setText(pdf, { size: 8.5, color: TEXT_2 });
      pdf.text('No career recommendations available yet.', PAGE.margin, at + used + 4);
      return 18;
    });
  }

  const scholarshipRows = scholarships.slice(0, 3);
  if (scholarshipRows.length) {
    const cardH = compact ? 15 : 17;
    const height = 9 + scholarshipRows.length * cardH + (scholarshipRows.length - 1) * 3;
    place(height, (at) => {
      const used = sectionTitle(
        pdf,
        at,
        'Scholarships you may qualify for',
        'Checked against your profile'
      );
      scholarshipRows.forEach((item, i) =>
        drawScholarshipRow(pdf, PAGE.margin, at + used + i * (cardH + 3), USABLE, cardH, item)
      );
      return height;
    });
  }

  // The talking points only use space that is left; they never add a page.
  place(9 + 25, (at) => drawPrompts(pdf, at, { careers, courses }), { canOpenPage: false });

  const total = pdf.internal.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(...LINE);
    pdf.setLineWidth(0.3);
    pdf.line(PAGE.margin, PAGE.h - 13, PAGE.w - PAGE.margin, PAGE.h - 13);
    setText(pdf, { size: 6.8, color: TEXT_2 });
    pdf.text(
      'A guide, not a guarantee of admission or funding. Confirm entry requirements and dates with each institution.',
      PAGE.margin,
      PAGE.h - 8.5
    );
    pdf.text(
      `Nexus - Find Your Path${generatedAt ? ` - matches updated ${formatDate(generatedAt)}` : ''}`,
      PAGE.margin,
      PAGE.h - 5
    );
    pdf.text(`${page} / ${total}`, PAGE.w - PAGE.margin, PAGE.h - 5, { align: 'right' });
  }
  return pdf;
}

/** Build the student's portfolio from the same records shown on the page. */
export function createPortfolioPdf(input) {
  const first = render(input, false);
  if (first.internal.getNumberOfPages() <= 2) return first;
  return render(input, true);
}
