import React, { useState, useEffect } from 'react';
import { Cat, ChevronRight } from 'lucide-react';
import { TypeAnimation } from 'react-type-animation';
import HealthHub from './HealthHub';
import BreedHub from './BreedHub';
import CatCompanion from './CatCompanion';
import PlayZone from './PlayZone';
import './App.css';
import './Theme.css'; // must stay AFTER App.css so the new theme wins

const BACKEND_URL = "https://cat-website-backend.onrender.com";

export default function App() {
  const [currentView, setCurrentView] = useState('intro');
  const [breeds, setBreeds] = useState([]);

  useEffect(() => {
    fetch(`${BACKEND_URL}/api/breeds`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setBreeds(data);
      })
      .catch((err) => console.error("Error fetching breeds:", err));
  }, []);

  // --- INTRO PAGE ---
  if (currentView === 'intro') {
    return (
      <div className="intro-page-container animate-fade-in">
        <div className="fullscreen-video-bg">
          <video autoPlay loop muted playsInline>
            <source src="/floating-cat.mp4" type="video/mp4" />
          </video>
          <div className="fullscreen-video-overlay"></div>
        </div>

        <header className="minimal-header">
          <div className="brand-logo">
            <Cat size={24} className="icon-accent" />
            <span>Feline<span className="text-white">Hub</span></span>
          </div>
        </header>

        <div className="cinematic-hero">
          <div className="hero-text-block">
            <h1 className="hero-giant-heading">
              Feed me with <br />
              <span className="gradient-word">LOVE</span>
            </h1>

            <TypeAnimation
              sequence={[
                'An intersection of artificial intelligence and animal care. Predict symptoms, track lineages, and understand your companion deeper.',
                2000,
              ]}
              wrapper="p"
              speed={10}
              className="hero-narrative"
              cursor={true}
              repeat={0}
            />

            <div className="hero-buttons">
              <button className="action-explore-btn" onClick={() => setCurrentView('health')}>
                Explore Health Hub <ChevronRight size={18} />
              </button>
              <button className="action-explore-btn" onClick={() => setCurrentView('breed')}>
                Explore Breed Hub <ChevronRight size={18} />
              </button>
            </div>
          </div>
          <div className="hero-space-filler"></div>
        </div>

        <footer className="minimal-footer">
          <span>Project Data Engine // Kaggle Verified Dataset Pipeline</span>
          <span>[ 2026 Edition ]</span>
        </footer>
      </div>
    );
  }

  // --- MAIN APP (HEALTH & BREED PAGES) ---
  return (
    <>
      {/* Fixed themed background + the cat that follows your cursor */}
      <div className="hub-bg" aria-hidden="true" />
      <CatCompanion />

      <div className="app-container animate-fade-in">
        <header className="navbar">
          <div className="logo" onClick={() => setCurrentView('intro')} style={{ cursor: 'pointer' }}>
            <Cat size={28} className="icon-accent" />
            <span>Feline<span className="text-white">Hub</span></span>
          </div>

          <div className="nav-tabs">
            <button
              className={`nav-tab ${currentView === 'health' ? 'active-tab' : ''}`}
              onClick={() => setCurrentView('health')}
            >
              🩺 Health Hub
            </button>
            <button
              className={`nav-tab ${currentView === 'breed' ? 'active-tab' : ''}`}
              onClick={() => setCurrentView('breed')}
            >
              🐱 Breed Hub
            </button>
          </div>
        </header>

        <main className="main-content">
          {currentView === 'health' && <HealthHub backendUrl={BACKEND_URL} />}
          {currentView === 'breed' && <BreedHub backendUrl={BACKEND_URL} breeds={breeds} />}

          {/* Play area at the end of both pages */}
          <PlayZone />
        </main>
      </div>
    </>
  );
}