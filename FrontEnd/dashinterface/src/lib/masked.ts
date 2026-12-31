/** True when the server left this field out for this user (RBAC Phase 5: the row's masked_fields). */
export const isMasked = (row: { masked_fields?: string[] }, field: string) => !!row.masked_fields?.includes(field)
