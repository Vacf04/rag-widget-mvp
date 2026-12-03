'use client';

import { Menu } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { UserMenu } from '@/features/auth/components/user-menu';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Visão geral',
  '/documents': 'Documentos',
  '/widget': 'Widget',
  '/conversations': 'Conversas',
  '/account': 'Meus dados',
};

function getPageTitle(pathname: string): string {
  if (PAGE_TITLES[pathname]) {
    return PAGE_TITLES[pathname];
  }

  const matchedEntry = Object.entries(PAGE_TITLES).find(
    ([route]) => route !== '/' && pathname.startsWith(`${route}/`),
  );

  return matchedEntry ? matchedEntry[1] : 'Painel';
}

interface HeaderProps {
  onOpenMenu: () => void;
}

export function Header({ onOpenMenu }: HeaderProps) {
  const pathname = usePathname() ?? '/';
  const title = getPageTitle(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenMenu}
          aria-label="Abrir menu"
          className="lg:hidden"
        >
          <Menu className="size-5" />
        </Button>

        <span className="truncate text-sm font-semibold text-foreground sm:text-base">
          {title}
        </span>
      </div>

      <UserMenu />
    </header>
  );
}
