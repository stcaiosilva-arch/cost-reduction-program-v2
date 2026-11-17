import type { ReactNode } from 'react'

// Source: https://ui.aceternity.com/registry/bento-grid.json
// Aceternity UI Bento Grid, adapted to the Idea Lab CSS scope and local class helper.
const classes = (...values: Array<string | undefined>) => values.filter(Boolean).join(' ')

export function BentoGrid({ className, children }: { className?: string; children?: ReactNode }) {
  return <div className={classes('ilx-bento-grid', className)} data-component-source="aceternity:bento-grid">{children}</div>
}

export function BentoGridItem({ className, children }: { className?: string; children?: ReactNode }) {
  return <div className={classes('ilx-bento-item', className)} data-component-source="aceternity:bento-grid-item">{children}</div>
}
