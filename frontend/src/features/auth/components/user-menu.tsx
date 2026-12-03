'use client';

import { ChevronDown, LogOut, User } from 'lucide-react';
import Link from 'next/link';
import { useTransition } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { logoutAction } from '@/features/auth/actions/logout-action';
import { useAuth } from '@/features/auth/contexts/auth-context';

export function UserMenu() {
  const { tenant } = useAuth();
  const [isPending, startTransition] = useTransition();
  const { name, email } = tenant;

  const handleLogout = () => {
    startTransition(async () => {
      await logoutAction();
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className="h-auto max-w-full gap-2 px-3 py-1.5"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
            {name.trim().charAt(0).toUpperCase() || 'T'}
          </span>
          <span className="hidden min-w-0 flex-col items-start text-left sm:flex">
            <span className="max-w-36 truncate text-sm font-medium leading-tight text-foreground">
              {name}
            </span>
            <span className="max-w-36 truncate text-xs leading-tight text-muted-foreground">
              {email}
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col space-y-1">
            <p className="truncate text-sm font-medium leading-none text-foreground">
              {name}
            </p>
            <p className="truncate text-xs leading-none text-muted-foreground">
              {email}
            </p>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        <DropdownMenuItem asChild>
          <Link href="/account" className="flex w-full items-center gap-2">
            <User className="size-4" />
            <span>Meus dados</span>
          </Link>
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          disabled={isPending}
          onSelect={handleLogout}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="size-4" />
          <span>{isPending ? 'Saindo...' : 'Sair'}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
