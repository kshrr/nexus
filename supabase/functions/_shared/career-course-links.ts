/**
 * How each career finds its courses. One list, used by both the career pages (related courses and
 * scholarships) and the recommendation engine, so a career is only recommended when the catalogue
 * really holds a course for it.
 *
 * The course catalogue is scraped, so courses are not linked to careers by hand. A course belongs
 * to a career when its name contains one of `courseTerms` (case-insensitive) AND its field is one of
 * `studyFields` (the same vocabulary as courses.field_of_study) or it is a foundation programme.
 * Matches are suggestions, not admission or professional-recognition decisions.
 *
 * Add an entry here whenever a career is added; a test fails for any career route profile without
 * one.
 */
export interface CareerCourseLinks {
  studyFields: string[];
  courseTerms: string[];
}

export const CAREER_COURSE_LINKS: Record<string, CareerCourseLinks> = {
  // Computing and technology
  'software-engineer': {
    studyFields: ['Computer Science'],
    courseTerms: [
      'software engineering',
      'computer science',
      'information technology',
      'foundation in computing',
    ],
  },
  'data-analyst': {
    studyFields: ['Data Science', 'Computer Science'],
    courseTerms: [
      'data science',
      'data analytics',
      'business analytics',
      'statistics',
      'business intelligence',
    ],
  },
  'data-scientist': {
    studyFields: ['Data Science', 'Computer Science'],
    courseTerms: ['data science', 'data analytics', 'artificial intelligence', 'statistics'],
  },
  'cybersecurity-analyst': {
    studyFields: ['Computer Science'],
    courseTerms: ['cyber', 'security', 'network', 'computer science'],
  },
  'software-tester': {
    studyFields: ['Computer Science'],
    courseTerms: [
      'software engineering',
      'computer science',
      'information technology',
      'foundation in computing',
      'foundation in information technology',
    ],
  },
  'database-administrator': {
    studyFields: ['Computer Science', 'Data Science'],
    courseTerms: [
      'database',
      'pangkalan data',
      'data engineering',
      'information technology',
      'computer science',
      'foundation in computing',
      'foundation in information technology',
    ],
  },

  // Engineering and the built environment
  'civil-engineer': {
    studyFields: ['Engineering'],
    courseTerms: ['civil engineering', 'foundation in engineering'],
  },
  'mechanical-engineer': {
    studyFields: ['Engineering'],
    courseTerms: [
      'mechanical',
      'mechatronic',
      'manufactur',
      'automotive',
      'foundation in engineering',
    ],
  },
  'electrical-engineer': {
    studyFields: ['Engineering'],
    courseTerms: ['electrical', 'electronic', 'foundation in engineering'],
  },
  'chemical-engineer': {
    studyFields: ['Engineering'],
    courseTerms: [
      'chemical engineering',
      'chemical process',
      'bioprocess',
      'kejuruteraan kimia',
      'foundation in engineering',
    ],
  },
  'quantity-surveyor': {
    studyFields: ['Built Environment', 'Science'],
    courseTerms: [
      'quantity surveying',
      'building surveying',
      'construction management',
      'building construction',
      'science in construction',
      'natural and built environments',
    ],
  },
  architect: {
    studyFields: ['Architecture'],
    courseTerms: ['architecture'],
  },

  // Creative and design
  'graphic-designer': {
    studyFields: ['Design', 'Creative Arts'],
    courseTerms: [
      'graphic',
      'visual communication',
      'communication design',
      'creative',
      'foundation in art',
      'foundation in design',
    ],
  },
  'multimedia-designer': {
    studyFields: ['Design', 'Creative Arts', 'Communication and Media'],
    courseTerms: ['multimedia', 'animation', 'digital media', 'creative media', 'game'],
  },
  'interior-designer': {
    studyFields: ['Design', 'Architecture'],
    courseTerms: ['interior', 'spatial design', 'foundation in design'],
  },
  animator: {
    studyFields: ['Creative Arts', 'Design', 'Communication and Media'],
    courseTerms: [
      'animation',
      'visual effects',
      '3d modelling',
      'creative multimedia',
      'creative media',
      'immersive media',
      'foundation in creative multimedia',
    ],
  },
  // Culinary diplomas and patisserie degrees are filed under Creative Arts in the catalogue.
  chef: {
    studyFields: ['Creative Arts', 'Business and Economics'],
    courseTerms: ['culinary', 'patisserie', 'hospitality', 'food service'],
  },

  // Business and finance
  accountant: {
    studyFields: ['Accounting'],
    courseTerms: ['accounting', 'accountancy', 'perakaunan'],
  },
  'financial-analyst': {
    studyFields: ['Business and Economics', 'Accounting'],
    courseTerms: [
      'finance',
      'banking',
      'economics',
      'financial',
      'actuarial',
      'foundation in business',
    ],
  },
  'marketing-manager': {
    studyFields: ['Business and Economics', 'Communication and Media'],
    courseTerms: ['marketing', 'advertising', 'pemasaran', 'foundation in business'],
  },
  'human-resources-officer': {
    studyFields: ['Business and Economics', 'Arts and Social Sciences'],
    courseTerms: ['human resource', 'foundation in business', 'foundation in management'],
  },
  'supply-chain-manager': {
    studyFields: ['Business and Economics'],
    courseTerms: ['supply chain', 'logistics', 'rantaian bekalan', 'international trade'],
  },

  // Social sciences, media and law
  lawyer: {
    studyFields: ['Law'],
    courseTerms: ['law', 'llb'],
  },
  psychologist: {
    studyFields: ['Arts and Social Sciences', 'Counselling'],
    courseTerms: ['psychology'],
  },
  'public-relations-officer': {
    studyFields: ['Communication and Media'],
    courseTerms: [
      'public relations',
      'strategic communication',
      'mass communication',
      'corporate communication',
      'foundation in communication',
    ],
  },
  journalist: {
    studyFields: ['Communication and Media', 'Arts and Social Sciences'],
    courseTerms: [
      'journalism',
      'media studies',
      'mass communication',
      'digital media',
      'foundation in communication',
    ],
  },

  // Education
  'secondary-school-teacher': {
    studyFields: ['Education'],
    courseTerms: ['education', 'teaching'],
  },

  // Health
  'medical-doctor': {
    studyFields: ['Medicine'],
    courseTerms: ['medicine', 'foundation in science', 'life science'],
  },
  pharmacist: {
    studyFields: ['Pharmacy'],
    courseTerms: ['pharmacy', 'foundation in science'],
  },
  nurse: {
    studyFields: ['Nursing'],
    courseTerms: ['nursing', 'kejururawatan'],
  },
  physiotherapist: {
    studyFields: ['Biomedical Science'],
    courseTerms: ['physiotherapy'],
  },

  // Science
  'biomedical-scientist': {
    studyFields: ['Biomedical Science', 'Science'],
    courseTerms: ['biomedical', 'medical laboratory', 'foundation in science'],
  },
  'food-technologist': {
    studyFields: ['Science'],
    courseTerms: [
      'food science',
      'food technology',
      'halal food',
      'culinology',
      'foundation in science',
      'foundation in life sciences',
    ],
  },
  chemist: {
    studyFields: ['Science'],
    courseTerms: [
      'chemistry',
      'industrial chemistry',
      'foundation in science',
      'foundation in physical sciences',
    ],
  },
  microbiologist: {
    studyFields: ['Science', 'Biomedical Science'],
    courseTerms: [
      'microbiology',
      'biotechnology',
      'biochemistry',
      'bioinformatics',
      'foundation in science',
      'foundation in life sciences',
    ],
  },
  statistician: {
    studyFields: ['Science', 'Data Science'],
    courseTerms: [
      'statistics',
      'actuarial',
      'mathematics',
      'data analytics',
      'foundation in science',
    ],
  },
};

const NONE: CareerCourseLinks = { studyFields: [], courseTerms: [] };

/** The links for one career; empty for a slug that has none (the engine then falls back to its field). */
export function careerCourseLinks(slug?: string | null): CareerCourseLinks {
  return (slug && CAREER_COURSE_LINKS[slug]) || NONE;
}

/** True when a catalogue course belongs to a career with these links. */
export function courseMatchesCareer(
  links: CareerCourseLinks,
  course: { name: string; field_of_study?: string | null; pathway_type?: string | null }
): boolean {
  const name = course.name.toLowerCase();
  if (!links.courseTerms.some((term) => name.includes(term))) return false;
  return (
    course.pathway_type === 'foundation' ||
    (course.field_of_study != null && links.studyFields.includes(course.field_of_study))
  );
}
