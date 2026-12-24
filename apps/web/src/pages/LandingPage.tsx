import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { useCurrentUser } from '../auth/use-current-user';
import { DemoPeople } from '../components/DemoPeople';
import { Wordmark } from '../components/Wordmark';
import { StaticDrawing } from '../drawing/StaticDrawing';
import { useMediaQuery } from '../hooks/use-media-query';
import { BlueprintBoard } from '../landing/BlueprintBoard';
import { DiagramFromText } from '../landing/DiagramFromText';
import { FlowingSheets } from '../landing/FlowingSheets';
import { HERO_SKETCH } from '../landing/hero-sketch';
import { HeroSheet } from '../landing/HeroSheet';
import '../landing/landing.css';
import { SharedParagraph } from '../landing/SharedParagraph';

const REPOSITORY_URL = 'https://github.com/Warphn/dofa-docs';
/** The board needs its full width and a pointer; touching it would fight with scrolling the page. */
const BOARD_QUERY = '(min-width: 1200px) and (pointer: fine)';

export function LandingPage() {
  const navigate = useNavigate();
  const isSignedIn = Boolean(useCurrentUser().data);
  const hasBoard = useMediaQuery(BOARD_QUERY);

  return (
    <div className="landing">
      <div className="blueprint overflow-hidden">
        <header className="landing-width flex h-18 items-center justify-between gap-4">
          <Wordmark />
          <nav aria-label="Site" className="flex items-center gap-1 text-sm">
            <a className="blueprint-link hidden sm:inline-flex" href={REPOSITORY_URL}>
              GitHub
            </a>
            <a className="blueprint-link hidden sm:inline-flex" href="/api/docs">
              API docs
            </a>
            <Link className="blueprint-link" to={isSignedIn ? '/documents' : '/login'}>
              {isSignedIn ? 'Your documents' : 'Sign in'}
            </Link>
          </nav>
        </header>

        <main>
          {hasBoard ? (
            <BlueprintBoard>
              <Pitch isSignedIn={isSignedIn} className="pointer-events-none absolute left-0 top-16 w-[560px]" />
            </BlueprintBoard>
          ) : (
            <div className="landing-width grid gap-12 pt-10 md:grid-cols-2 md:gap-8 md:pt-16">
              <Pitch isSignedIn={isSignedIn} />
              <div className="always-light hero-sheet hero-sheet-still">
                <HeroSheet>
                  <StaticDrawing elements={HERO_SKETCH} />
                </HeroSheet>
              </div>
            </div>
          )}
        </main>
      </div>

      <Feature
        title="Everyone types at once"
        text="Two people can change the same sentence and both keep their work. Type in either window: this is a small model, and in the app the same thing happens between browsers."
      >
        <SharedParagraph />
      </Feature>
      <Feature
        title="Each sheet is a page of the PDF"
        text="Text flows from one A4 sheet to the next as you write. A heading never stays alone at the end of a page, and a block of code moves whole. Add lines to see what goes over."
      >
        <FlowingSheets />
      </Feature>
      <Feature
        title="Diagrams you can review"
        text="A diagram is a few lines of Mermaid inside the document, so changing it is changing text. Edit the source and it draws itself again."
      >
        <DiagramFromText />
      </Feature>

      <section className="blueprint py-20 sm:py-24">
        <div className="landing-width">
          <h2 className="landing-title">Come in as Alice, Bob or Carol</h2>
          <p className="mt-4 max-w-xl text-lg text-white/80">
            No sign-up. Open two of them in different browsers and edit a document together.
          </p>
          <div className="mt-10">
            <DemoPeople onSignedIn={() => navigate('/documents')} />
          </div>
          <footer className="mt-16 flex flex-wrap items-center gap-x-1 gap-y-2 border-t border-white/20 pt-6 text-sm">
            <a className="blueprint-link -ml-3" href={REPOSITORY_URL}>
              Source code
            </a>
            <a className="blueprint-link" href={`${REPOSITORY_URL}/blob/main/docs/decisions.md`}>
              Why it is built this way
            </a>
            <a className="blueprint-link" href="/api/docs">
              API docs
            </a>
          </footer>
        </div>
      </section>
    </div>
  );
}

function Pitch({ isSignedIn, className = '' }: { isSignedIn: boolean; className?: string }) {
  return (
    <div className={className}>
      <h1 className="landing-headline">Docs, done faster.</h1>
      <p className="mt-6 max-w-lg text-lg leading-relaxed text-white/85">
        Write the spec, sketch the system beside it and drag the sketch into the page, with your team in the same document.
      </p>
      <div className="pointer-events-auto mt-8 flex w-fit flex-wrap gap-3" onPointerDown={(event) => event.stopPropagation()}>
        <Link to={isSignedIn ? '/documents' : '/login'} className="landing-button landing-button-marker">
          {isSignedIn ? 'Open your documents' : 'Open the demo'}
        </Link>
        <a href={REPOSITORY_URL} className="landing-button landing-button-outline">
          Read the code
        </a>
      </div>
    </div>
  );
}

function Feature({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <section className="landing-width grid gap-8 py-14 sm:py-20 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-16">
      <div>
        <h2 className="landing-title">{title}</h2>
        <p className="mt-4 max-w-md leading-relaxed text-ink-muted">{text}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}
