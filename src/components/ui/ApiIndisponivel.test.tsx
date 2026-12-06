// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MENSAGEM_API_INDISPONIVEL, TITULO_API_INDISPONIVEL } from '@/lib/erros'

const { refresh, fetchOrgaosDeputado } = vi.hoisted(() => ({ refresh: vi.fn(), fetchOrgaosDeputado: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('@/lib/api', () => ({ fetchOrgaosDeputado }))

import ApiIndisponivel from './ApiIndisponivel'
import ComissoesTab from '@/components/deputados/tabs/ComissoesTab'

afterEach(cleanup)

describe('ApiIndisponivel', () => {
  it('mostra "API da Câmara indisponível" e não a mensagem genérica', () => {
    render(<ApiIndisponivel />)
    expect(screen.getByText(TITULO_API_INDISPONIVEL)).toBeTruthy()
    expect(screen.getByText(MENSAGEM_API_INDISPONIVEL)).toBeTruthy()
    expect(screen.queryByText('Ocorreu um erro')).toBeNull()
  })

  it('"Tentar novamente" recarrega os dados da rota', () => {
    render(<ApiIndisponivel />)
    fireEvent.click(screen.getByText('Tentar novamente'))
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})

describe('abas do perfil com falha de conexão', () => {
  it('ComissoesTab mostra "API da Câmara indisponível" quando o fetch falha (fetch failed / UND_ERR_CONNECT_TIMEOUT)', async () => {
    const erro = Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } })
    fetchOrgaosDeputado.mockRejectedValueOnce(erro)
    render(<ComissoesTab deputadoId={136811} />)
    expect(await screen.findByText(TITULO_API_INDISPONIVEL)).toBeTruthy()
    expect(screen.getByText(MENSAGEM_API_INDISPONIVEL)).toBeTruthy()
    expect(screen.queryByText(/fetch failed/)).toBeNull()
  })
})
