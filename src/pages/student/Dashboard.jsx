import { useEffect, useState } from 'react';
import { useAuth } from '@/context/useAuth';
import { useRiasecResult } from '@/hooks/useRiasec';
import { useSubjectStrengths } from '@/hooks/useSubjectStrengths';
import { useRecommendations } from '@/hooks/useRecommendations';
import { useAcademicResults } from '@/hooks/useAcademicResults';
import { useEligibleScholarships } from '@/hooks/useEligibleScholarships';
import { useSavedPreview } from '@/hooks/useSavedPreview';
import { JourneyDashboard } from '@/components/dashboard/JourneyDashboard';
import { PortfolioDialog } from '@/components/recommendations/PortfolioDialog';
import { downloadPortfolio } from '@/lib/portfolioDownload';

export function Dashboard() {
  const { user, profile } = useAuth();
  const interests = useRiasecResult();
  const academics = useSubjectStrengths();
  const results = useAcademicResults();
  const recommendations = useRecommendations();
  const scholarships = useEligibleScholarships({ limit: 3 });
  const saved = useSavedPreview();
  const [justCompleted, setJustCompleted] = useState(false);
  const [portfolioOpen, setPortfolioOpen] = useState(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('nexus.justCompletedProfile') === '1') {
        setJustCompleted(true);
        sessionStorage.removeItem('nexus.justCompletedProfile');
      }
    } catch {
      // The dashboard still works when browser storage is unavailable.
    }
  }, []);

  const errors = [
    { area: 'interest profile', error: interests.error, reload: interests.reload },
    { area: 'academic strengths', error: academics.error, reload: academics.reload },
    { area: 'recommendations', error: recommendations.error, reload: recommendations.reload },
  ].filter((item) => item.error);

  function buildPortfolio(extras) {
    return downloadPortfolio(
      {
        profile,
        riasec: interests.result,
        strengths: academics.strengths,
        academicGrades: results.error ? {} : results.grades,
        examLabels: results.examLabels,
        academicResultsUnavailable: Boolean(results.error),
        careers: recommendations.careers,
        secondaryCareers: recommendations.secondaryCareers,
        courses: recommendations.courses,
        generatedAt: recommendations.generatedAt,
      },
      extras
    );
  }

  return (
    <>
      <JourneyDashboard
        profile={profile}
        user={user}
        riasec={interests.result}
        strengths={academics.strengths}
        careers={recommendations.careers}
        secondaryCareers={recommendations.secondaryCareers}
        courses={recommendations.courses}
        generatedAt={recommendations.generatedAt}
        academicGrades={results.error ? {} : results.grades}
        scholarships={scholarships}
        saved={saved}
        onOpenPortfolio={() => setPortfolioOpen(true)}
        loading={
          interests.loading || academics.loading || recommendations.loading || results.loading
        }
        errors={errors}
        justCompleted={justCompleted}
      />
      <PortfolioDialog
        open={portfolioOpen}
        onClose={() => setPortfolioOpen(false)}
        onGenerate={buildPortfolio}
      />
    </>
  );
}

export default Dashboard;
