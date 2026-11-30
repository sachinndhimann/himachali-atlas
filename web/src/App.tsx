import React from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { AtlasProvider } from "./data";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import Explore from "./pages/Explore";
import EntityPage from "./pages/Entity";
import Ledger, { ClaimPage } from "./pages/Ledger";
import Timeline from "./pages/Timeline";
import Archive, { SourceReader } from "./pages/Archive";
import Historian from "./pages/Historian";
import Methodology from "./pages/Methodology";
import Review from "./pages/Review";
import MapPage from "./pages/Map";
import Saved from "./pages/Saved";
import { AuthProvider } from "./auth";

export default function App() {
  return (
    <AuthProvider>
    <AtlasProvider>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="explore" element={<Explore />} />
            <Route path="entity/:id" element={<EntityPage />} />
            <Route path="timeline" element={<Timeline />} />
            <Route path="ledger" element={<Ledger />} />
            <Route path="claim/:id" element={<ClaimPage />} />
            <Route path="archive" element={<Archive />} />
            <Route path="archive/:id" element={<SourceReader />} />
            <Route path="historian" element={<Historian />} />
            <Route path="methodology" element={<Methodology />} />
            <Route path="review" element={<Review />} />
            <Route path="map" element={<MapPage />} />
            <Route path="saved" element={<Saved />} />
          </Route>
        </Routes>
      </HashRouter>
    </AtlasProvider>
    </AuthProvider>
  );
}
