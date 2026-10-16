export function deduplicateMatches<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) { const id = key(item); const group = groups.get(id) ?? []; group.push(item); groups.set(id, group) }
  return groups
}
