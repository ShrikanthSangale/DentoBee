import React from 'react';
import { createRoot } from 'react-dom/client';
import Home from './Home';
import Account from './Account';
import Workspace from './Workspace';
import './styles.css';

const path = location.pathname.replace(/\/$/, '');
const account = ['/login', '/register', '/invite', '/forgot-password', '/reset-password'].includes(path);
const page = path === '/workspace' ? <Workspace /> : account ? <Account mode={path.slice(1)} /> : <Home />;
createRoot(document.getElementById('root')).render(page);
