
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from '@tanstack/react-query';
import { Provider } from 'react-redux';
import { queryClient } from './lib/queryClient';
import { store } from './store';
import { AppGate } from './components/AppGate';
import "./index.css";
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { Toaster } from './components/ui/sonner';

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <Provider store={store}>
      <AppGate />
    </Provider>
    <Toaster position="top-center" richColors closeButton />
    <ReactQueryDevtools initialIsOpen={false} />
  </QueryClientProvider>
);
  