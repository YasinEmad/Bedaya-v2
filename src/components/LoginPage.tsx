import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { login, bootstrap, clearError } from '../store/slices/authSlice';
import { CLINIC_OPTIONS } from '../constants/clinics';
import { Button } from '@ui/button';
import { Input } from '@ui/input';
import { Label } from '@ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@ui/card';
import { Checkbox } from '@ui/checkbox';
import { Loader2 } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle';

export function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const authError = useAppSelector((s) => s.auth.error);
  const user = useAppSelector((s) => s.auth.user);

  const [needsBootstrap, setNeedsBootstrap] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [clinicRoles, setClinicRoles] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/v1/auth/setup-required');
        const j = (await res.json()) as { data?: { needsBootstrap?: boolean } };
        if (!cancelled) setNeedsBootstrap(Boolean(j.data?.needsBootstrap));
      } catch {
        if (!cancelled) setNeedsBootstrap(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearError());
    setSubmitting(true);
    try {
      await dispatch(login({ email, password })).unwrap();
      navigate('/', { replace: true });
    } catch {
      /* error in slice */
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearError());
    setSubmitting(true);
    try {
      await dispatch(
        bootstrap({
          email,
          password,
          displayName,
          clinicRoles,
        }),
      ).unwrap();
      navigate('/', { replace: true });
    } catch {
      /* handled */
    } finally {
      setSubmitting(false);
    }
  };

  if (needsBootstrap === null) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="fixed right-4 top-4">
          <ThemeToggle compact />
        </div>
        <Loader2 className="h-8 w-8 animate-spin text-green-600" />
      </div>
    );
  }

  if (needsBootstrap) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="fixed right-4 top-4">
          <ThemeToggle compact />
        </div>
        <Card className="w-full max-w-md shadow-md">
          <CardHeader>
            <CardTitle>First-time setup</CardTitle>
            <CardDescription>Create the administrator account for Bedaya Caravan.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleBootstrap} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="disp">Display name</Label>
                <Input
                  id="disp"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  autoComplete="name"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="em">Email</Label>
                <Input
                  id="em"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pw">Password</Label>
                <Input
                  id="pw"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Clinic access (optional)</Label>
                <div className="grid gap-2 max-h-48 overflow-y-auto border rounded-md p-3">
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
              {authError && <p className="text-sm text-red-600">{authError}</p>}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create admin & sign in'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div className="fixed right-4 top-4">
        <ThemeToggle compact />
      </div>
      <Card className="w-full max-w-md shadow-md">
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>Bedaya Caravan — Medical System</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="login-em">Email</Label>
              <Input
                id="login-em"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="login-pw">Password</Label>
              <Input
                id="login-pw"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            {authError && <p className="text-sm text-red-600">{authError}</p>}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Sign in'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
