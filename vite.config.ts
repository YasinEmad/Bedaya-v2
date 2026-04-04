import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

export default defineConfig({
    plugins: [react(), tailwindcss()],
    server: {
        port: 3000,
        allowedHosts: ['bedaya2.ggpanel.site','bedaya3.ggpanel.site'],
        open: true,
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
            '@components': path.resolve(__dirname, './src/components'),
            '@ui': path.resolve(__dirname, './src/components/ui'),
            '@lib': path.resolve(__dirname, './src/lib'),
            '@shared': path.resolve(__dirname, './shared'),
        },
    },
});