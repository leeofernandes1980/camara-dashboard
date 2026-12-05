// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import LoadingSpinner from './LoadingSpinner'

describe('LoadingSpinner', () => {
  it('exibe o texto de carregamento', () => {
    render(<LoadingSpinner />)
    expect(screen.getByText('Carregando...')).toBeTruthy()
  })
})
