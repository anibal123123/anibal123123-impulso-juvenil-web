import 'server-only'
import { pool } from '@/lib/db'
import { ALL_COMMUNES } from '@/lib/geography'
import type { MunicipalMetric } from '@/lib/municipal-analytics'

/**
 * Agregación en servidor: el navegador nunca recibe fichas o datos de profesionales.
 * El administrador central también puede ver agregados nacionales; los demás roles
 * solo reciben registros de sus comunas autorizadas por approvedScope.
 */
const keyFor = (value: string) =>
  value.trim().toLocaleLowerCase('es-CL').normalize('NFD').replace(/[\u0300-\u036f]/g, '')

type AggregateRow = { territory: string; period: string; metric: string; value: number }

/** Recuento de incorporaciones por mes y comuna, sin confundir profesionales con beneficiarios. */
export async function getMobileV4MunicipalMetrics(allowedTerritories: string[], includeNationalMobile = false): Promise<MunicipalMetric[]> {
  const allowed = new Set(allowedTerritories.filter(name => ALL_COMMUNES.includes(name)))
  if (!allowed.size && !includeNationalMobile) return []
  const canonical = new Map([...allowed].map(name => [keyFor(name), name]))
  const keys = [...canonical.keys()]

  const sql = [
    "WITH eventos AS (",
    " SELECT comuna AS territorio, to_char(created_at AT TIME ZONE 'America/Santiago','YYYY-MM') AS periodo, 'profesionales'::text AS metrica FROM mobile_v4_professionals",
    " UNION ALL SELECT comuna, to_char(created_at AT TIME ZONE 'America/Santiago','YYYY-MM'), 'beneficiarios' FROM mobile_v4_profiles",
    " UNION ALL SELECT comuna, to_char(created_at AT TIME ZONE 'America/Santiago','YYYY-MM'), 'ofertas' FROM mobile_v4_jobs",
    " UNION ALL SELECT p.comuna, to_char(a.created_at AT TIME ZONE 'America/Santiago','YYYY-MM'), 'postulaciones' FROM mobile_v4_applications a JOIN mobile_v4_profiles p ON p.id=a.profile_id",
    ")",
    "SELECT territorio AS territory, periodo AS period, metrica AS metric, count(*)::int AS value",
    " FROM eventos",
    includeNationalMobile
      ? " WHERE NULLIF(btrim(territorio), '') IS NOT NULL"
      : " WHERE translate(lower(btrim(territorio)), 'áéíóúüñ', 'aeiouun') = ANY($1::text[])",
    " GROUP BY territorio, periodo, metrica",
    " ORDER BY periodo, territorio, metrica",
  ].join('\n')
  const result = await pool.query<AggregateRow>(sql, includeNationalMobile ? [] : [keys])

  // Solo comuna, periodo, métrica y cantidad; nunca PII ni datos jsonb.
  // El alcance nacional se habilita únicamente desde endpoints autenticados como ADMIN.
  return result.rows.flatMap(row => {
    const territory = canonical.get(keyFor(row.territory)) ?? (includeNationalMobile ? row.territory.trim() : undefined)
    if (!territory) return []
    if (!/^\d{4}-\d{2}$/.test(row.period) || !Number.isSafeInteger(row.value) || row.value < 0) return []
    return [{
      period: row.period,
      territory,
      metric: row.metric,
      dimension: 'resumen',
      category: 'total',
      value: row.value,
      source: 'movil_v4' as const,
    }]
  })
}
