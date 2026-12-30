// How each career finds related catalogue courses and scholarships. The list lives next to the
// recommendation engine, which uses the same rules, so a career is only recommended when the
// catalogue really holds a course for it.
export {
  CAREER_COURSE_LINKS as CAREER_STUDY_LINKS,
  careerCourseLinks as careerStudyLinks,
  courseMatchesCareer,
} from '../../supabase/functions/_shared/career-course-links.ts';
