import { useNavigate } from 'react-router-dom';
import { Check, LogOut, Mail, Plus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { api } from '../api';
import { useSession } from '../session';
import { Avatar } from './Avatar';

export function UserMenu() {
  const { me } = useSession();
  const navigate = useNavigate();

  // A full reload drops everything loaded for the previous org or person.
  const switchOrg = (id: string) => api.activateOrg(id).then(() => window.location.assign('/'));
  const signOut = () => api.signOut().then(() => window.location.assign('/login'));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={me.invites.length ? 'Account menu, you have invites' : 'Account menu'}
        className="relative rounded-full transition-transform duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Avatar name={me.user.name || me.user.email} url={me.user.avatarUrl} />
        {me.invites.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-background bg-destructive" />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>{me.user.email}</DropdownMenuLabel>
        {me.orgs.map((org) => (
          <DropdownMenuItem key={org.id} onSelect={() => org.id !== me.org?.id && void switchOrg(org.id)}>
            <span className="flex-1 truncate">{org.name}</span>
            {org.id === me.org?.id && <Check className="h-4 w-4 text-violet-text" aria-label="Current" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        {me.invites.length > 0 && (
          <DropdownMenuItem onSelect={() => navigate('/onboarding')}>
            <Mail className="h-4 w-4" aria-hidden="true" />
            {me.invites.length} {me.invites.length === 1 ? 'invite' : 'invites'} waiting
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => navigate('/onboarding')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New organization
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
