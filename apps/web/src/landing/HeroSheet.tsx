import type { ReactNode } from 'react';
import { SHEET_HEADER_HEIGHT } from './hero-board';

/** The document of the opening. `children` goes where the drawing belongs in the text. */
export function HeroSheet({ children }: { children: ReactNode }) {
  return (
    <div className="document-content hero-sheet-content">
      <div style={{ minHeight: SHEET_HEADER_HEIGHT }}>
        <p className="hero-sheet-title">RFC: Checkout queue</p>
        <p>
          Checkout waits for the payment provider. When the provider is slow, so is every customer. A queue between them
          lets an order be accepted at once.
        </p>
      </div>
      {children}
      <p className="hero-sheet-heading">How it works</p>
      <ol>
        <li>Checkout stores the order and answers the customer.</li>
        <li>A worker takes orders from the queue and charges them.</li>
        <li>A failed charge goes back to the queue, up to five times.</li>
      </ol>
      <p className="hero-sheet-heading">What we give up</p>
      <p>The customer sees “payment pending” for a few seconds instead of a final answer.</p>
      <p className="hero-sheet-heading">Rollout</p>
      <p>Behind a flag, starting with 5% of the orders. We compare failed payments for a week before going further.</p>
    </div>
  );
}
