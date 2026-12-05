import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import Sidebar from '@/components/layout/Sidebar'
import Header from '@/components/layout/Header'
import Rodape from '@/components/layout/Rodape'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  title: 'Câmara Dashboard',
  description: 'Visualização de dados públicos da Câmara dos Deputados do Brasil',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className={`${inter.className} bg-gray-50`}>
        <div className="flex h-screen overflow-hidden">
          <Sidebar />
          <div className="flex-1 flex flex-col overflow-hidden">
            <Header />
            <main className="flex-1 overflow-y-auto p-6">
              {children}
            </main>
            <Rodape />
          </div>
        </div>
      </body>
    </html>
  )
}
