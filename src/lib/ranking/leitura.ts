import type { SnapshotRanking } from './snapshot'

/** Snapshots gerados pelo workflow "Ranking de despesas CEAP" na branch `dados-ranking`. */
export const URL_SNAPSHOTS =
  'https://raw.githubusercontent.com/leeofernandes1980/camara-dashboard/dados-ranking/ranking'

/** `RANKING_SNAPSHOTS_URL` permite apontar para outra origem (ex.: conferência local). */
const urlBase = () => process.env.RANKING_SNAPSHOTS_URL || URL_SNAPSHOTS

export const REVALIDAR_SNAPSHOT_S = 3600
export const DIAS_PARA_AVISO = 3

function pareceSnapshot(x: unknown, ano: number): x is SnapshotRanking {
  if (!x || typeof x !== 'object') return false
  const s = x as Partial<SnapshotRanking>
  return s.versao === 1 && s.ano === ano && typeof s.geradoEm === 'string' && Array.isArray(s.deputados)
}

/** Snapshot do ano, ou `null` se não existir ou não puder ser lido. */
export async function buscarSnapshot(ano: number, fetcher: typeof fetch = fetch): Promise<SnapshotRanking | null> {
  try {
    const res = await fetcher(`${urlBase()}/${ano}.json`, { next: { revalidate: REVALIDAR_SNAPSHOT_S } })
    if (!res.ok) return null
    const json: unknown = await res.json()
    return pareceSnapshot(json, ano) ? json : null
  } catch {
    return null
  }
}

/** Dias inteiros decorridos desde `geradoEm`. */
export function diasDesde(geradoEm: string, agora: Date = new Date()): number {
  return Math.floor((agora.getTime() - Date.parse(geradoEm)) / 86_400_000)
}

export function snapshotDesatualizado(geradoEm: string, agora: Date = new Date()): boolean {
  return agora.getTime() - Date.parse(geradoEm) > DIAS_PARA_AVISO * 86_400_000
}

const FUSO = 'America/Sao_Paulo'

/** "DD/MM/AAAA" no horário de Brasília. */
export function formatarDataBR(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(iso)
  )
}

/** "DD/MM/AAAA às HH:mm" no horário de Brasília. */
export function formatarDataHoraBR(iso: string): string {
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso)
  )
  return `${formatarDataBR(iso)} às ${hora}`
}
