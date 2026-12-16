import type { ElementType, ReactNode } from "react";
import { cx } from "../../lib/cx";

/** Spread onto an element whose text names a project, path or account; incognito draws it as a blank bar. */
export const PRIVATE_PROPS = { "data-private": "" } as const;

/** Spread onto a block (a list, a section) that incognito hides entirely. */
export const PRIVATE_SECTION_PROPS = { "data-private-section": "" } as const;

export interface PrivateProps {
  children?: ReactNode;
  as?: ElementType;
  className?: string;
}

/** Text that may tell others what you work on (a project name, path or email); redacted in incognito. */
export function Private({ children, as: Element = "span", className }: PrivateProps) {
  if (children === null || children === undefined || children === "") return null;
  return (
    <Element data-private="" className={cx(className)}>
      {children}
    </Element>
  );
}

const SEPARATOR = " · ";

export interface PrivateLeadProps {
  /** The private part (a project name, an email), redacted in incognito. */
  lead?: string | null;
  /** What follows, always shown: `lead · rest`. */
  rest?: string | null;
}

/** A meta line that starts with something private, e.g. `streaxfit · 2h ago · attached`. */
export function PrivateLead({ lead, rest }: PrivateLeadProps) {
  return (
    <>
      {lead ? <Private>{lead}</Private> : null}
      {lead && rest ? SEPARATOR : null}
      {rest || null}
    </>
  );
}
