import { ChevronsLeft, ChevronsRight, FlaskConical, X } from 'lucide-react';
import { NavLink } from 'react-router';
import { Logo } from '@/components/brand/Logo';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/cn';
import { NAV_ITEMS } from '@/lib/navigation';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const { can, user } = useAuth();
  const items = NAV_ITEMS.filter((i) => can(i.permission));

  return (
    <>
      {mobileOpen && <div className="animate-fade-in fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onCloseMobile} aria-hidden />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-line bg-sidebar transition-[width,transform] duration-200 ease-out',
          collapsed ? 'lg:w-[76px]' : 'lg:w-64',
          'w-72 lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className={cn('flex h-16 items-center border-b border-line px-4', collapsed ? 'lg:justify-center lg:px-0' : 'justify-between')}>
          <Logo collapsed={collapsed} className={collapsed ? 'lg:[&>div]:hidden' : undefined} />
          <button onClick={onCloseMobile} className="rounded-lg p-1.5 text-subtle hover:bg-elevated hover:text-fg lg:hidden" aria-label="Fechar menu">
            <X className="size-5" />
          </button>
        </div>

        <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto px-3 py-4">
          <ul className="flex flex-col gap-0.5">
            {items.map((item) => (
              <li key={item.path}>
                <NavLink
                  to={item.path}
                  onClick={onCloseMobile}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                      collapsed && 'lg:justify-center lg:px-0',
                      isActive ? 'bg-primary-soft text-fg' : 'text-muted hover:bg-elevated hover:text-fg',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-primary" aria-hidden />}
                      <item.icon className={cn('size-[18px] shrink-0', isActive ? 'text-primary' : 'text-subtle group-hover:text-muted')} aria-hidden />
                      <span className={cn('truncate', collapsed && 'lg:sr-only')}>{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="border-t border-line p-3">
          {!collapsed && user?.company.isDemo && (
            <div className="mb-2 hidden items-center gap-2 rounded-lg border border-warning/25 bg-warning-soft px-3 py-2 text-xs text-fg lg:flex"><FlaskConical className="size-3.5 shrink-0 text-warning" aria-hidden />Ambiente de demonstração · dados fictícios</div>
          )}
          <button
            onClick={onToggleCollapsed}
            className="hidden h-9 w-full items-center gap-2 rounded-lg px-3 text-sm text-subtle transition-colors hover:bg-elevated hover:text-fg lg:flex"
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronsRight className="mx-auto size-4" /> : <ChevronsLeft className="size-4" />}
            {!collapsed && <span>Recolher menu</span>}
          </button>
          <p className={cn('mt-2 px-3 text-[11px] text-subtle', collapsed && 'lg:hidden')}>© WiseTech · v0.1.0</p>
        </div>
      </aside>
    </>
  );
}
