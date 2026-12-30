import { Link } from 'react-router-dom';
import { cn } from '@/lib/cn';
import logoDark from '@/assets/brand/nexus-logo.webp';
import logoLight from '@/assets/brand/nexus-logo-light.webp';

/**
 * The Nexus logo. Two copies are rendered and CSS shows the right one for the background it sits
 * on: dark lettering on light bars, white lettering on the blue hero and the dark footer.
 * @param {{ to?: string, className?: string, label?: string }} props
 */
export function Wordmark({ to = '/', className, label = 'Nexus' }) {
  return (
    <Link to={to} aria-label={label} className={cn('nexus-wordmark', className)}>
      <img className="nexus-logo nexus-logo-dark" src={logoDark} alt="" width="1100" height="252" />
      <img
        className="nexus-logo nexus-logo-light"
        src={logoLight}
        alt=""
        width="1100"
        height="252"
        aria-hidden="true"
      />
    </Link>
  );
}

export default Wordmark;
