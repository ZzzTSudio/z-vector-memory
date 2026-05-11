import { Routes, Route } from "react-router";
import Home from "./pages/Home";
import Ingest from "./pages/Ingest";
import Search from "./pages/Search";
import Evolution from "./pages/Evolution";
import TablePage from "./pages/Table";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/ingest" element={<Ingest />} />
      <Route path="/search" element={<Search />} />
      <Route path="/evolution" element={<Evolution />} />
      <Route path="/table" element={<TablePage />} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
