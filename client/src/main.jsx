import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { IS_DEMO, IS_STAFF_DEMO } from './api.js';

const Router = IS_DEMO ? MemoryRouter : BrowserRouter;
import App from './App.jsx';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Router {...(IS_STAFF_DEMO && { initialEntries: ['/admin'] })}>
      <App />
    </Router>
  </React.StrictMode>
);
