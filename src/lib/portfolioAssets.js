import nexusLogoLight from '@/assets/brand/nexus-logo-light.webp';
import { logoFor } from '@/components/landing/universityLogos';

/**
 * Turn an image URL (the site's own webp logos) into a PNG data URL jsPDF can embed,
 * keeping transparency. Resolves to null if the image cannot be read, so a missing
 * logo never stops the portfolio from being made.
 */
export function imageToPngDataUrl(src, maxWidth = 480) {
  return new Promise((resolve) => {
    if (!src || typeof Image === 'undefined') return resolve(null);
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / image.naturalWidth);
        const width = Math.max(1, Math.round(image.naturalWidth * scale));
        const height = Math.max(1, Math.round(image.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(image, 0, 0, width, height);
        resolve({ dataUrl: canvas.toDataURL('image/png'), width, height });
      } catch {
        resolve(null);
      }
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** The Nexus logo and the logo of each university that has a course in the portfolio. */
export async function loadPortfolioAssets(courses = []) {
  const names = [
    ...new Set(
      courses
        .filter((row) => row.detail?.university_name)
        .slice(0, 4)
        .map((row) => row.detail.university_name)
    ),
  ];
  const [nexusLogo, ...logos] = await Promise.all([
    imageToPngDataUrl(nexusLogoLight, 700),
    ...names.map((name) => imageToPngDataUrl(logoFor(name))),
  ]);
  return {
    nexusLogo,
    logos: Object.fromEntries(names.map((name, i) => [name, logos[i]]).filter(([, logo]) => logo)),
  };
}
