import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { isDemo } from '@backend';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import './index.css';

const Router = isDemo ? MemoryRouter : BrowserRouter;
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Router><ToastProvider><AuthProvider><SocketProvider><App /></SocketProvider></AuthProvider></ToastProvider></Router>
  </StrictMode>,
);
