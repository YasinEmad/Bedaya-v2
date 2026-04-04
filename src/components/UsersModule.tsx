import React, { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@ui/card';
import { Button } from '@ui/button';
import { Input } from '@ui/input';
import { Label } from '@ui/label';
import { Checkbox } from '@ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@ui/table';
import { Badge } from '@ui/badge';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { CLINIC_OPTIONS } from '../constants/clinics';
import { apiFetch, apiFetchJson } from '../lib/api';
import type { AuthUser } from '../store/slices/authSlice';

type ApiData<T> = { success: boolean; data: T; message?: string };

export function UsersModule() {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AuthUser | null>(null);
  const [saving, setSaving] = useState(false);

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [clinicRoles, setClinicRoles] = useState<string[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetchJson<ApiData<AuthUser[]>>('/api/v1/users');
      setUsers(res.data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setEmail('');
    setDisplayName('');
    setPassword('');
    setIsAdmin(false);
    setIsGuest(false);
    setClinicRoles([]);
    setDialogOpen(true);
  };

  const openEdit = (u: AuthUser) => {
    setEditing(u);
    setEmail(u.email);
    setDisplayName(u.displayName);
    setPassword('');
    setIsAdmin(u.isAdmin);
    setIsGuest(Boolean(u.isGuest));
    setClinicRoles([...u.clinicRoles]);
    setDialogOpen(true);
  };

  const save = async () => {
    if (!editing && !password.trim()) {
      toast.error('Password is required for new users');
      return;
    }
    if (isGuest && isAdmin) {
      toast.error('Guest cannot be administrator');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const body: Record<string, unknown> = {
          displayName,
          email,
          clinicRoles,
          isAdmin: isGuest ? false : isAdmin,
          isGuest,
        };
        if (password.trim()) body.password = password;
        const res = await apiFetch(`/api/v1/users/${editing._id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const j = (await res.json()) as { success?: boolean; message?: string };
        if (!res.ok || !j.success) throw new Error(j.message || 'Update failed');
        toast.success('User updated');
      } else {
        const res = await apiFetch('/api/v1/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password,
            displayName,
            clinicRoles,
            isAdmin: isGuest ? false : isAdmin,
            isGuest,
          }),
        });
        const j = (await res.json()) as { success?: boolean; message?: string };
        if (!res.ok || !j.success) throw new Error(j.message || 'Create failed');
        toast.success('User created');
      }
      setDialogOpen(false);
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (u: AuthUser) => {
    if (!window.confirm(`Delete user ${u.email}?`)) return;
    try {
      const res = await apiFetch(`/api/v1/users/${u._id}`, { method: 'DELETE' });
      const j = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !j.success) throw new Error(j.message || 'Delete failed');
      toast.success('User deleted');
      void load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    }
  };

  const clinicLabel = (id: string) =>
    CLINIC_OPTIONS.find((c) => c.id === id)?.name ?? id;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Users</CardTitle>
            <CardDescription>Doctors and clinic access</CardDescription>
          </div>
          <Button onClick={openCreate} size="sm">
            <Plus className="h-4 w-4 mr-1" />
            Add user
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-green-600" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Clinics</TableHead>
                  <TableHead className="w-[120px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u._id}>
                    <TableCell className="font-medium">{u.displayName}</TableCell>
                    <TableCell className="text-slate-600">{u.email}</TableCell>
                    <TableCell>
                      {u.isGuest ? (
                        <Badge variant="secondary">Guest</Badge>
                      ) : u.isAdmin ? (
                        <Badge>Admin</Badge>
                      ) : (
                        <span className="text-slate-500 text-sm">Doctor</span>
                      )}
                    </TableCell>
                    <TableCell className="max-w-[280px]">
                      <div className="flex flex-wrap gap-1">
                        {u.clinicRoles.length === 0 ? (
                          <span className="text-slate-400 text-xs">None</span>
                        ) : (
                          u.clinicRoles.map((id) => (
                            <Badge key={id} variant="secondary" className="text-xs font-normal">
                              {clinicLabel(id)}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button variant="ghost" size="icon" onClick={() => openEdit(u)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => remove(u)}>
                        <Trash2 className="h-4 w-4 text-red-600" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit user' : 'New user'}</DialogTitle>
            <DialogDescription>
              {editing
                ? 'Update user profile, password, and permissions.'
                : 'Create a new user account and assign access permissions.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Display name</Label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="space-y-1">
              <Label>{editing ? 'New password (optional)' : 'Password'}</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={isGuest}
                onCheckedChange={(v) => {
                  const g = v === true;
                  setIsGuest(g);
                  if (g) setIsAdmin(false);
                }}
              />
              Guest (view only)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={isAdmin}
                disabled={isGuest}
                onCheckedChange={(v) => {
                  const a = v === true;
                  setIsAdmin(a);
                  if (a) setIsGuest(false);
                }}
              />
              Administrator
            </label>
            <div className="space-y-1">
              <Label>Clinic access</Label>
              <div className="grid gap-2 max-h-40 overflow-y-auto border rounded-md p-2">
                {CLINIC_OPTIONS.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={clinicRoles.includes(c.id)}
                      onCheckedChange={(v) => {
                        if (v === true) setClinicRoles((p) => [...new Set([...p, c.id])]);
                        else setClinicRoles((p) => p.filter((x) => x !== c.id));
                      }}
                    />
                    {c.name}
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
