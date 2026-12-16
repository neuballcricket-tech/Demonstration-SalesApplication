type RateContainer = {
  id?: number | null
  type?: string | null
  destination?: string | null
}

export function normalizeCode(value: string | null | undefined): string {
  return value?.replace(/[\s']/g, '').toUpperCase() ?? ''
}

export function matchRateContainers(
  containers: RateContainer[],
  containerType: string | null,
  destination: string | null,
): number[] {
  const type = normalizeCode(containerType)
  const port = normalizeCode(destination)
  if (!type || !port) return []

  return [...new Set(containers.flatMap(container =>
    container.id && normalizeCode(container.type) === type && normalizeCode(container.destination) === port
      ? [container.id]
      : [],
  ))]
}
