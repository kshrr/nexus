/**
 * Make and save the student portfolio PDF. The PDF code and the logo converter are
 * loaded only now, when a student asks for it, so they stay out of the page bundle.
 *
 * @param {object} data  the student's records (profile, riasec, strengths, grades, matches)
 * @param {{ photo: object | null, scholarships: object[] }} extras  from the photo dialog
 */
export async function downloadPortfolio(data, { photo, scholarships }) {
  const [{ createPortfolioPdf }, { loadPortfolioAssets }] = await Promise.all([
    import('@/lib/portfolioPdf'),
    import('@/lib/portfolioAssets'),
  ]);
  const { portfolioFileName } = await import('@/lib/portfolioFileName');
  const assets = await loadPortfolioAssets(data.courses ?? []);
  createPortfolioPdf({ ...data, scholarships, photo, assets }).save(
    portfolioFileName(data.profile)
  );
}
