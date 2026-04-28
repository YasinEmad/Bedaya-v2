import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@ui/card';
import { Badge } from '@ui/badge';
import { Loader2 } from 'lucide-react';
import { useAuditLogsQuery } from '../lib/queries';
import { auditMessageLine } from '../lib/auditLogDisplay';
import { formatLocalDateTime } from '../utils/dateTime';

function actionTone(action: string) {
  if (action === 'create') return 'bg-green-50 !text-green-700 border-green-200 dark:bg-green-900/40 dark:!text-green-300 dark:border-green-700';
  if (action === 'update') return 'bg-blue-50 !text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:!text-blue-300 dark:border-blue-700';
  if (action === 'delete') return 'bg-red-50 !text-red-700 border-red-200 dark:bg-red-900/40 dark:!text-red-300 dark:border-red-700';
  return 'bg-slate-50 !text-slate-700 border-slate-200 dark:bg-slate-800 dark:!text-slate-200 dark:border-slate-600';
}

export function LogsModule() {
  const logsQuery = useAuditLogsQuery(300);
  const logs = logsQuery.data?.data ?? [];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Realtime Audit Logs</h1>
        <p className="text-slate-500 mt-1">Create / update / delete events with the signed-in user who performed each action</p>
      </div>

      <Card className="border-slate-100 shadow-sm bg-white overflow-hidden">
        <CardHeader className="border-b border-slate-100">
          <CardTitle className="text-base">Latest activity</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {logsQuery.isLoading ? (
            <div className="flex items-center justify-center p-8 text-slate-500">
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              Loading logs...
            </div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-sm text-slate-500">No logs yet.</div>
          ) : (
            <div className="max-h-[70vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-100">
                  <tr className="text-left text-slate-600">
                    <th className="px-4 py-3 font-medium w-48">Created At</th>
                    <th className="px-4 py-3 font-medium w-28">Domain</th>
                    <th className="px-4 py-3 font-medium w-28">Action</th>
                    <th className="px-4 py-3 font-medium w-40">Entity</th>
                    <th className="px-4 py-3 font-medium min-w-[220px]">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id} className="border-b border-slate-100 align-top">
                      <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                        {formatLocalDateTime(log.at)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className="uppercase text-[10px]">{log.domain}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="outline" className={`uppercase text-[10px] ${actionTone(log.action)}`}>
                          {log.action}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-slate-700">
                        {log.entityId ? `${log.entity} (${log.entityId})` : log.entity}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="space-y-2 text-xs max-w-md leading-relaxed">
                          <p className="text-slate-800 whitespace-pre-wrap break-words">
                            <span className="text-slate-500">message : </span>
                            {auditMessageLine(log.message, log)}
                          </p>
                          <p className="text-slate-900">
                            <span className="text-slate-500">user name : </span>
                            {log.actorDisplayName?.trim() || '—'}
                          </p>
                          <p className="text-slate-700 break-all font-mono text-[11px]">
                            <span className="text-slate-500 font-sans">email : </span>
                            {log.actorEmail || '—'}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

