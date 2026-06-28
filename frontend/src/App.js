import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";
import Apprenants from "@/pages/Apprenants";
import ApprenantDetail from "@/pages/ApprenantDetail";
import Formations from "@/pages/Formations";
import Planning from "@/pages/Planning";
import Ressources from "@/pages/Ressources";

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/apprenants" element={<Apprenants />} />
            <Route path="/apprenants/:id" element={<ApprenantDetail />} />
            <Route path="/formations" element={<Formations />} />
            <Route path="/planning" element={<Planning />} />
            <Route path="/ressources" element={<Ressources />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors />
    </div>
  );
}

export default App;
