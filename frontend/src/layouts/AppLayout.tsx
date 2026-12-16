import { useState } from 'react';
import { Outlet } from 'react-router';
import { Header } from '@/components/layout/Header';
import { Sidebar } from '@/components/layout/Sidebar';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import { cn } from '@/lib/cn';
import { DEMO } from '@/services/api';

export function AppLayout() {
  const [collapsed, setCollapsed] = useLocalStorage('wtp-sidebar-collapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <div className="min-h-full">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-white">
        Pular para o conteúdo
      </a>
      <Sidebar collapsed={collapsed} onToggleCollapsed={() => setCollapsed(!collapsed)} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} />
      <div className={cn('flex min-h-full flex-col transition-[padding] duration-200', collapsed ? 'lg:pl-[76px]' : 'lg:pl-64')}>
        {DEMO && (
          <div role="note" className="border-b border-warning/30 bg-warning-soft px-4 py-2 text-center text-xs font-medium text-warning sm:text-sm">
            Demonstração do WiseTech Point — todos os colaboradores e marcações são fictícios; alterações ficam apenas neste navegador.
          </div>
        )}
        <Header onOpenMobile={() => setMobileOpen(true)} />
        <main id="conteudo" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <div className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
