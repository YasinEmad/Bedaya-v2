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
import { Loader2, ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { toastPayloadFromError } from '../lib/userFacingError';
import { CLINIC_OPTIONS } from '../constants/clinics';
import { apiFetch, apiFetchJson } from '../lib/api';
import type { AuthUser } from '../lib/types/domain';
import { useAuditLogsQuery } from '../lib/queries';
import { useFormTelemetry } from '../lib/formTelemetry';
import { formatLocalDateTime } from '../utils/dateTime';

type ApiData<T> = { success: boolean; data: T; message?: string };

export function UsersModule() {
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AuthUser | null>(null);
  const { markSubmitted: markUserDialogSubmitted } = useFormTelemetry(
    "add-edit-user",
    "Add / Edit User",
    dialogOpen,
  );
  const [saving, setSaving] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});
  const logsQuery = useAuditLogsQuery(300);
  const logs = logsQuery.data?.data ?? [];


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
      const p = toastPayloadFromError(e, { fallbackTitle: 'Failed to load users' });
      toast.error(p.title, { description: p.description });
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
      markUserDialogSubmitted();
      setDialogOpen(false);
      void load();
    } catch (e) {
      const p = toastPayloadFromError(e, { fallbackTitle: 'Save failed' });
      toast.error(p.title, { description: p.description });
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
      const p = toastPayloadFromError(e, { fallbackTitle: 'Delete failed' });
      toast.error(p.title, { description: p.description });
    }
  };

  const clinicLabel = (id: string) =>
    CLINIC_OPTIONS.find((c) => c.id === id)?.name ?? id;

  const toggleRow = (userId: string) => {
    setExpandedRows((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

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
                  <TableHead className="w-[56px]" />
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="w-[480px]">Clinics</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Last online</TableHead>
                  <TableHead className="w-[120px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => {
                  const isExpanded = Boolean(expandedRows[u._id]);
                  const userLogs = logs.filter((log) => log.actorId === u._id).slice(0, 8);
                  return (
                    <React.Fragment key={u._id}>
                      <TableRow>
                        <TableCell>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => toggleRow(u._id)}
                            aria-label={isExpanded ? 'Hide user logs' : 'Show user logs'}
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4 text-slate-600" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-slate-600" />
                            )}
                          </Button>
                        </TableCell>
                        <TableCell className="font-medium">{u.displayName}</TableCell>
                        <TableCell className="text-slate-600">{u.email}</TableCell>
                        <TableCell>
                          {u.isGuest ? (
                            <Badge variant="secondary">Guest</Badge>
                          ) : u.isAdmin ? (
                            <Badge className="bg-blue-600 text-white hover:bg-blue-600">Admin</Badge>
                          ) : (
                            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600">Doctor</Badge>
                          )}
                        </TableCell>
                        <TableCell className="w-[480px] max-w-[480px]">
                          <div className="flex flex-wrap gap-1">
                            {u.clinicRoles.length === 0 ? (
                              <span className="text-slate-400 text-xs">None</span>
                            ) : (
                              u.clinicRoles.map((id) => (
                                <Badge key={id} variant="secondary" className="text-xs font-normal text-slate-700">
                                  {clinicLabel(id)}
                                </Badge>
                              ))
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {u.isOnline ? (
                            <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100 border border-emerald-200">
                              Online
                            </Badge>
                          ) : (
                            <Badge variant="secondary" className="text-slate-700">
                              Offline
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                          {u.isOnline ? 'Now' : formatLocalDateTime(u.lastOnlineAt ?? u.lastLoginAt)}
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
                      {isExpanded ? (
                        <TableRow>
                          <TableCell colSpan={8} className="bg-slate-50/60 dark:bg-slate-900/40">
                            <div className="space-y-2 py-2">
                              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Latest activity</p>
                              {logsQuery.isLoading ? (
                                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  Loading logs...
                                </div>
                              ) : userLogs.length === 0 ? (
                                <p className="text-xs text-slate-500 dark:text-slate-400">No activity logs for this user yet.</p>
                              ) : (
                                <div className="space-y-1.5">
                                  {userLogs.map((log) => (
                                    <div
                                      key={log.id}
                                      className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                    >
                                      <span className="text-slate-500 dark:text-slate-400">{formatLocalDateTime(log.at)}</span>
                                      <Badge
                                        variant="outline"
                                        className="uppercase text-[10px] bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600"
                                      >
                                        {log.domain}
                                      </Badge>
                                      <Badge
                                        variant="outline"
                                        className={
                                          log.action === 'create'
                                            ? 'uppercase text-[10px] bg-green-50 text-green-700 border-green-200 dark:bg-green-900/40 dark:text-green-300 dark:border-green-700'
                                            : log.action === 'update'
                                              ? 'uppercase text-[10px] bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700'
                                              : 'uppercase text-[10px] bg-red-50 text-red-700 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-700'
                                        }
                                      >
                                        {log.action}
                                      </Badge>
                                      <span className="text-slate-700 dark:text-slate-200">{log.message}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </React.Fragment>
                  );
                })}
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
