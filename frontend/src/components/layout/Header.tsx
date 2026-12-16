import { LogOut, Menu, Moon, Sun, UserRound } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { LogoMark } from '@/components/brand/Logo';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dropdown, MenuItem } from '@/components/ui/Dropdown';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useClock } from '@/hooks/useClock';
import { initials } from '@/lib/format';
import { NotificationsMenu } from './NotificationsMenu';

export function Header({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const now = useClock();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const tz = user?.company.timezone ?? 'America/Manaus';

  const date = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short', timeZone: tz }).format(now);
  const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: tz }).format(now);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur-md sm:px-6">
      <button onClick={onOpenMobile} className="rounded-lg p-2 text-muted hover:bg-elevated hover:text-fg lg:hidden" aria-label="Abrir menu">
        <Menu className="size-5" />
      </button>
      <div className="flex items-center gap-2 lg:hidden">
        <LogoMark className="size-7" />
        <span className="text-sm font-semibold">
          WiseTech <span className="font-medium text-muted">Point</span>
        </span>
      </div>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <div className="mr-2 hidden flex-col items-end leading-tight md:flex" title={`Fuso horário: ${tz}`}>
          <span className="tabular text-sm font-medium" data-testid="header-clock">
            {time}
          </span>
          <span className="text-xs text-subtle first-letter:uppercase">{date}</span>
        </div>

        <button
          onClick={toggle}
          className="rounded-lg p-2 text-muted transition-colors hover:bg-elevated hover:text-fg"
          aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          title={theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
        >
          {theme === 'dark' ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
        </button>

        <NotificationsMenu />

        <div className="mx-1 hidden h-6 w-px bg-line sm:block" aria-hidden />

        <Dropdown
          trigger={({ toggle: t, open }) => (
            <button onClick={t} aria-expanded={open} aria-label="Menu do perfil" className="flex items-center gap-2.5 rounded-lg p-1 pr-2 transition-colors hover:bg-elevated">
              <span className="grid size-8 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-fg">{initials(user?.name ?? '')}</span>
              <span className="hidden text-left leading-tight sm:block">
                <span className="block max-w-40 truncate text-sm font-medium">{user?.name}</span>
                <span className="block text-xs text-subtle">{user?.role.name}</span>
              </span>
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="border-b border-line px-2.5 pt-1.5 pb-2.5">
                <p className="truncate text-sm font-medium">{user?.name}</p>
                <p className="truncate text-xs text-muted">{user?.email}</p>
              </div>
              <div className="pt-1.5">
                <MenuItem
                  icon={<UserRound />}
                  onClick={() => {
                    close();
                    navigate('/perfil');
                  }}
                >
                  Meu perfil e segurança
                </MenuItem>
                <MenuItem
                  icon={<LogOut />}
                  tone="danger"
                  onClick={() => {
                    close();
                    setConfirmLogout(true);
                  }}
                >
                  Sair
                </MenuItem>
              </div>
            </>
          )}
        </Dropdown>
      </div>

      <ConfirmDialog
        open={confirmLogout}
        title="Sair do WiseTech Point?"
        description="Sua sessão neste dispositivo será encerrada."
        confirmLabel="Sair"
        loading={leaving}
        onClose={() => setConfirmLogout(false)}
        onConfirm={async () => {
          setLeaving(true);
          await logout();
          setLeaving(false);
          setConfirmLogout(false);
          navigate('/login', { replace: true });
        }}
      />
    </header>
  );
}
