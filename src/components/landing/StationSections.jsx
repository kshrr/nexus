import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  m,
  useInView,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { Icon } from '@/components/ui';
import { PlatformScene } from '@/components/landing/LandingScene';
import { faqs } from '@/components/landing/landingContent';
import nexusLogoLight from '@/assets/brand/nexus-logo-light.webp';
import studentPortrait from '@/assets/images/student-portrait.webp';
import umpsaLogo from '@/assets/university-logos/umpsa.webp';
import utmLogo from '@/assets/university-logos/utm.webp';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@/styles/landing-station.css';

const ease = [0.22, 1, 0.36, 1];

export function Reveal({ children, className = '', delay = 0, as = 'div' }) {
  const reduce = useReducedMotion();
  const Tag = m[as];
  return (
    <Tag
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.5, delay: reduce ? 0 : delay, ease }}
    >
      {children}
    </Tag>
  );
}

const WORDS = ['SPM', 'STPM', 'foundation', 'matriculation', 'diploma', 'STAM'];

/** Types a word, pauses, deletes it, then moves on to the next. Static when motion is reduced. */
function TypedWord() {
  const reduce = useReducedMotion();
  const [text, setText] = useState('');
  useEffect(() => {
    if (reduce) return undefined;
    let word = 0;
    let length = 0;
    let deleting = false;
    let timer;
    const tick = () => {
      const target = WORDS[word];
      if (!deleting) {
        length += 1;
        setText(target.slice(0, length));
        if (length === target.length) {
          deleting = true;
          timer = setTimeout(tick, 1700);
          return;
        }
        timer = setTimeout(tick, 85);
      } else {
        length -= 1;
        setText(target.slice(0, length));
        if (length === 0) {
          deleting = false;
          word = (word + 1) % WORDS.length;
          timer = setTimeout(tick, 350);
          return;
        }
        timer = setTimeout(tick, 40);
      }
    };
    timer = setTimeout(tick, 900);
    return () => clearTimeout(timer);
  }, [reduce]);
  if (reduce) return <span className="st-typed">school</span>;
  return (
    <span className="st-typed" aria-hidden="true">
      {text}
      <i className="st-caret" />
    </span>
  );
}

/** A made-up student, so the sample page never shows a real person's details. */
const SAMPLE = {
  name: 'Ahmad Ali',
  stage: 'SPM student',
  details: [
    ['Age', 'About 17'],
    ['Nationality', 'Malaysian'],
    ['Career goal', 'Data scientist'],
  ],
  code: 'IAS',
  // R, I, A, S, E, C: share of the 24-point scale
  interests: [
    ['Realistic', 4 / 24],
    ['Investigative', 22 / 24],
    ['Artistic', 17 / 24],
    ['Social', 15 / 24],
    ['Enterprising', 8 / 24],
    ['Conventional', 6 / 24],
  ],
  tiles: [
    ['Overall', 'A-', '#c47e1a'],
    ['Strong', '3', '#2f9e5b'],
    ['Average', '2', '#c47e1a'],
    ['Needs work', '1', '#c8483e'],
  ],
  courses: [
    ['Computer Science (Data Engineering)', 'UMPSA', umpsaLogo, 86],
    ['Mechatronics Engineering', 'UTM', utmLogo, 78],
  ],
};

/** The interest radar, drawn from the sample scores the same way the PDF draws it. */
function MiniRadar() {
  const point = (index, distance) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 3;
    return [50 + Math.cos(angle) * distance, 50 + Math.sin(angle) * distance];
  };
  const ring = (fraction) =>
    SAMPLE.interests.map((_, i) => point(i, 34 * fraction).join(',')).join(' ');
  const shape = SAMPLE.interests.map(([, share], i) => point(i, 34 * share).join(',')).join(' ');
  return (
    <svg viewBox="0 0 100 100" className="st-pf-radar" aria-hidden="true">
      {[0.5, 1].map((fraction) => (
        <polygon key={fraction} points={ring(fraction)} className="st-pf-ring" />
      ))}
      {SAMPLE.interests.map((_, i) => (
        <line
          key={i}
          x1="50"
          y1="50"
          x2={point(i, 34)[0]}
          y2={point(i, 34)[1]}
          className="st-pf-ring"
        />
      ))}
      <polygon points={shape} className="st-pf-shape" />
      {'RIASEC'.split('').map((letter, i) => (
        <text key={letter} x={point(i, 43)[0]} y={point(i, 43)[1] + 3} textAnchor="middle">
          {letter}
        </text>
      ))}
    </svg>
  );
}

/** A clipboard holding a sample of the student summary PDF. It tilts with the pointer. */
function ClipboardPortfolio() {
  const reduce = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-7, 7]), {
    stiffness: 120,
    damping: 18,
  });
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [6, -6]), {
    stiffness: 120,
    damping: 18,
  });
  const tilt = (event) => {
    if (reduce || event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    px.set((event.clientX - box.left) / box.width - 0.5);
    py.set((event.clientY - box.top) / box.height - 0.5);
  };
  const level = () => {
    px.set(0);
    py.set(0);
  };
  return (
    <div className="st-hero-art" onPointerMove={tilt} onPointerLeave={level}>
      <m.div
        className="st-clipboard"
        style={reduce ? undefined : { rotateX, rotateY, transformPerspective: 900 }}
        role="region"
        aria-label="Sample Nexus summary"
        initial={reduce ? false : { opacity: 0, y: 28, rotate: -3 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ duration: 0.8, delay: 0.25, ease }}
      >
        <div className="st-clip-float">
          <div className="st-clip-metal" aria-hidden="true">
            <i />
          </div>
          <div className="st-clip-sheet st-clip-sheet-back" aria-hidden="true" />
          <div className="st-clip-sheet">
            <header className="st-pf-head">
              <img src={nexusLogoLight} alt="" />
              <span>
                Student portfolio
                <small>Sample</small>
              </span>
            </header>
            <div className="st-pf-body">
              <section className="st-pf-id">
                <img src={studentPortrait} alt="" className="st-pf-photo" />
                <div>
                  <strong>{SAMPLE.name}</strong>
                  <b>{SAMPLE.stage}</b>
                  <dl>
                    {SAMPLE.details.map(([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </section>

              <section>
                <h3>My interests (RIASEC)</h3>
                <div className="st-pf-interests">
                  <MiniRadar />
                  <div>
                    <p>
                      Holland code <b>{SAMPLE.code}</b>
                    </p>
                    <ul className="st-pf-bars">
                      {SAMPLE.interests.map(([label, share], index) => (
                        <li key={label}>
                          <span>{label}</span>
                          <i>
                            <b
                              style={{ '--w': `${share * 100}%`, '--d': `${0.9 + index * 0.1}s` }}
                            />
                          </i>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </section>

              <section>
                <h3>My academic results</h3>
                <ul className="st-pf-tiles">
                  {SAMPLE.tiles.map(([label, value, color]) => (
                    <li key={label} style={{ '--tone': color }}>
                      <span>{label}</span>
                      <strong>{value}</strong>
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h3>Courses to look at</h3>
                <ul className="st-pf-courses">
                  {SAMPLE.courses.map(([name, university, logo, match]) => (
                    <li key={name}>
                      <img src={logo} alt="" />
                      <span>
                        <strong>{name}</strong>
                        <small>{university}</small>
                      </span>
                      <em>{match}%</em>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </div>
      </m.div>
    </div>
  );
}

/* ───────── Hero ───────── */

const ROUTES = [
  'M-20 70H300Q340 70 340 110V190Q340 230 380 230H1220',
  'M-20 340H420Q460 340 460 300V270Q460 250 500 250H1220',
  'M1220 20H760Q720 20 720 60V120Q720 150 680 150H-20',
];

function RouteBackdrop() {
  return (
    <svg
      className="st-routes"
      viewBox="0 0 1200 400"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {ROUTES.map((d, index) => (
        <g key={d}>
          <path d={d} className="st-route-base" />
          <path d={d} className="st-route-flow" style={{ '--delay': `${index * -2.2}s` }} />
        </g>
      ))}
    </svg>
  );
}

export function Hero() {
  const reduce = useReducedMotion();
  const line = (index, content) => (
    <span className="st-line">
      <m.span
        initial={reduce ? false : { y: '108%' }}
        animate={{ y: 0 }}
        transition={{ duration: 0.8, delay: 0.1 + index * 0.1, ease }}
      >
        {content}
      </m.span>
    </span>
  );
  return (
    <section className="st-hero" aria-labelledby="st-hero-title">
      <RouteBackdrop />
      <div className="st-shell st-hero-grid">
        <div className="st-hero-copy">
          <m.p
            className="st-kicker"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6 }}
          >
            For Malaysian students after SPM and beyond
          </m.p>
          <h1
            id="st-hero-title"
            aria-label="Work out what comes after SPM, STPM, matriculation or your diploma"
          >
            {line(0, 'Work out what')}
            {line(1, 'comes after')}
            {line(2, <TypedWord />)}
          </h1>
          <m.p
            className="st-lede"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5, ease }}
          >
            Interests, results, courses, careers and scholarships on one map.
          </m.p>
          <m.div
            className="st-actions"
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.62, ease }}
          >
            <Link to="/register" className="st-button">
              Start your journey <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
            <a href="#how" className="st-textlink">
              See how it works
            </a>
          </m.div>
        </div>
        <ClipboardPortfolio />
      </div>
    </section>
  );
}

/* ───────── FAQ ───────── */

export function InformationDesk() {
  return (
    <section className="st-faq" aria-labelledby="st-faq-title">
      <div className="st-shell st-faq-grid">
        <Reveal>
          <p className="st-label">Information desk</p>
          <h2 id="st-faq-title">Before you board.</h2>
          <p className="st-faq-note">Nexus is a decision aid, not an application portal.</p>
        </Reveal>
        <div>
          {faqs.map(([question, answer]) => (
            <details key={question}>
              <summary>
                {question}
                <span aria-hidden="true" />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ───────── Arrival: the one incoming train ───────── */

export function Arrival() {
  const reduce = useReducedMotion();
  const scene = useRef(null);
  const inView = useInView(scene, { once: true, amount: 0.35 });
  const [arrived, setArrived] = useState(false);
  return (
    <section className="st-arrival" aria-labelledby="st-arrival-title" ref={scene}>
      <div className="st-shell st-arrival-grid">
        <Reveal>
          <p className="st-label">Next stop: your next chapter</p>
          <h2 id="st-arrival-title">Ready to board?</h2>
          <div className="st-actions">
            <Link to="/register" className="st-button">
              Start your journey <Icon name="arrowRight" className="h-4 w-4" />
            </Link>
            <Link to="/scholarships" className="st-textlink">
              Browse scholarships first
            </Link>
          </div>
        </Reveal>
        <div className="st-sign" aria-live="polite">
          <span>Platform 1</span>
          <strong>{arrived || reduce ? 'Now boarding' : 'Arriving'}</strong>
        </div>
      </div>
      <PlatformScene inView={inView} arrived={arrived} onArrive={() => setArrived(true)} />
    </section>
  );
}
