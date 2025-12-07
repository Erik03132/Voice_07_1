import React from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import AssistantScreen from './components/AssistantScreen';
import RegistryScreen from './components/RegistryScreen';
import HistoryScreen from './components/HistoryScreen';

const App: React.FC = () => {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<AssistantScreen />} />
        <Route path="/registry" element={<RegistryScreen />} />
        <Route path="/history" element={<HistoryScreen />} />
      </Routes>
    </HashRouter>
  );
};

export default App;
