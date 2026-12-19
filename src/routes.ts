/** Single source of truth for paths, shared by the router and the static build. */
export const ROUTE_PATHS = [
  '/',
  '/play',
  '/analysis',
  '/puzzles',
  '/openings',
  '/training',
  '/statistics',
  '/profile',
  '/settings',
  '/import',
  '/library',
] as const

export type RoutePath = (typeof ROUTE_PATHS)[number]
