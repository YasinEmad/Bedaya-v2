let io = null;
export function setDashboardIo(server) {
    io = server;
}
export function broadcastDashboardChange(domain) {
    if (!io)
        return;
    io.emit('dashboard:change', { domain });
}
export function broadcastAuditLog(log) {
    if (!io)
        return;
    io.emit('audit:log', log);
}
