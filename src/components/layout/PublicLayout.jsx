import { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/useAuth';
import { PublicHeader } from './PublicHeader';
import { Footer } from './Footer';
import { Breadcrumbs } from './Breadcrumbs';
import { ChatLauncher } from '@/components/chat/ChatLauncher';
import '@/styles/landing.css';
import '@/styles/station-chrome.css';
import '@/styles/course-catalogue.css';

/** Sign-in flow screens: the visitor is already signing in, so no chat button. */
const AUTH_PATHS = new Set(['/login', '/register', '/verify', '/reset-password']);

/**
 * Shell for public marketing + auth pages. Renders via a layout route so the
 * header/footer mount once (react-router <Outlet>).
 *
 * The chat launcher is available here to everyone. Visitors can read fixed
 * answers about Nexus; their own questions need sign-in (see ChatPanel).
 */
export function PublicLayout() {
  const { pathname } = useLocation();
  const { recoveryMode } = useAuth();
  const navigate = useNavigate();
  // A reset email that lands on any other page (the project's Site URL, for example) still opens
  // the new-password form: the recovery session is already active.
  useEffect(() => {
    if (recoveryMode && pathname !== '/reset-password') {
      navigate('/reset-password', { replace: true });
    }
  }, [recoveryMode, pathname, navigate]);
  return (
    <div
      className={`nexus-public-page flex min-h-screen flex-col bg-surface${pathname === '/' || pathname === '/courses' || pathname === '/careers' || pathname.startsWith('/scholarships') || pathname.startsWith('/courses/') || pathname.startsWith('/careers/') || AUTH_PATHS.has(pathname) ? ' station-page' : ''}${pathname === '/courses' || pathname === '/careers' || pathname === '/scholarships' || pathname === '/' ? ' course-hero-page' : ''}`}
    >
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-input focus:bg-pine-700 focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <PublicHeader />
      {!pathname.startsWith('/courses') &&
        !pathname.startsWith('/careers') &&
        !pathname.startsWith('/scholarships') && <Breadcrumbs />}
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      {!AUTH_PATHS.has(pathname) && <ChatLauncher aboveTabBar={false} />}
    </div>
  );
}

export default PublicLayout;
