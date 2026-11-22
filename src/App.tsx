/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, useLocation } from "react-router-dom";
import { useEffect, Suspense, lazy } from "react";
import { Layout } from "./components/layout/Layout";

// Lazy load route pages for optimal performance
const Home = lazy(() => import("./pages/Home").then((m) => ({ default: m.Home })));
const Features = lazy(() => import("./pages/Features").then((m) => ({ default: m.Features })));
const About = lazy(() => import("./pages/About").then((m) => ({ default: m.About })));
const Faq = lazy(() => import("./pages/Faq").then((m) => ({ default: m.Faq })));
const MultiDownloader = lazy(() => import("./pages/MultiDownloader").then((m) => ({ default: m.MultiDownloader })));
const DownloaderPage = lazy(() => import("./pages/DownloaderPage").then((m) => ({ default: m.DownloaderPage })));
const BackgroundRemover = lazy(() => import("./pages/BackgroundRemover").then((m) => ({ default: m.BackgroundRemover })));
const NewspaperMatchCut = lazy(() => import("./pages/NewspaperMatchCut").then((m) => ({ default: m.NewspaperMatchCut })));
const FlightMap = lazy(() => import("./pages/FlightMap").then((m) => ({ default: m.FlightMap })));
const ThumbnailTool = lazy(() => import("./pages/ThumbnailTool").then((m) => ({ default: m.ThumbnailTool })));
const ThumbnailEditor = lazy(() => import("./pages/ThumbnailEditor").then((m) => ({ default: m.ThumbnailEditor })));
const ToolPage = lazy(() => import("./pages/ToolPage").then((m) => ({ default: m.ToolPage })));

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname]);

  return null;
}

function PageLoader() {
  return (
    <div className="w-full min-h-[60vh] flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-[#0B0B14] border-t-[#5B3DF5] rounded-full animate-spin" />
    </div>
  );
}

export default function App() {
  return (
    <Router>
      <ScrollToTop />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="features" element={<Features />} />
            <Route path="about" element={<About />} />
            <Route path="faq" element={<Faq />} />

            {/* Dedicated Feature Pages */}
            <Route path="tools/multi-downloader" element={<MultiDownloader />} />
            <Route path="multi-downloader" element={<MultiDownloader />} />
            <Route path="tools/downloader" element={<DownloaderPage />} />
            <Route path="downloader" element={<DownloaderPage />} />

            <Route path="tools/bg-remover" element={<BackgroundRemover />} />
            <Route path="tools/background-remover" element={<BackgroundRemover />} />
            <Route path="bg-remover" element={<BackgroundRemover />} />
            <Route path="background-remover" element={<BackgroundRemover />} />

            <Route path="tools/thumbnail" element={<ThumbnailTool />} />
            <Route path="thumbnail" element={<ThumbnailTool />} />
            <Route path="tools/thumbnail-grabber" element={<ThumbnailTool />} />
            <Route path="tools/thumbnail-editor" element={<ThumbnailEditor />} />
            <Route path="thumbnail-editor" element={<ThumbnailEditor />} />

            {/* Viral Effects Pages */}
            <Route path="tools/newspaper-match" element={<NewspaperMatchCut />} />
            <Route path="newspaper-match" element={<NewspaperMatchCut />} />
            <Route path="tools/newspaper-match-cut" element={<NewspaperMatchCut />} />
            <Route path="newspaper-match-cut" element={<NewspaperMatchCut />} />

            <Route path="tools/flight-map" element={<FlightMap />} />
            <Route path="flight-map" element={<FlightMap />} />

            {/* Fallback for other tools */}
            <Route path="tools/:toolId" element={<ToolPage />} />
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </Suspense>
    </Router>
  );
}
