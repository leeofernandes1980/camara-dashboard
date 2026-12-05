'use client'

import { useRouter } from 'next/navigation'

export default function SeletorAnoRanking({ ano, anos }: { ano: number; anos: number[] }) {
  const router = useRouter()
  return (
    <label className="flex items-center gap-2 text-sm text-gray-600">
      Ano
      <select
        value={ano}
        onChange={(e) => router.push(`/rankings?ano=${e.target.value}`, { scroll: false })}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
      >
        {anos.map((a) => (
          <option key={a} value={a}>
            {a}
          </option>
        ))}
      </select>
    </label>
  )
}
