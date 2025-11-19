import React from 'react';
import ReactDOM from 'react-dom/client';
// 1. IMPORTA O COMPONENTE PhotoWallApp
import PhotoWallApp from './components/PhotoWallApp.jsx'; 
import './index.css'; 

// O PhotoWallApp.jsx já inicializa o Firebase ao ser importado.

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* 2. RENDERIZA O COMPONENTE PhotoWallApp */}
    <PhotoWallApp /> 
  </React.StrictMode>,
);