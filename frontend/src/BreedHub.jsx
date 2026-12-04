import React, { useState } from 'react';
import { Camera, Cat, Search, Activity, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1513360371669-4adf3dd7dff8?w=500';

const breedTraits = {
  "Ragdoll": { energy: "Low 🛋️", grooming: "High ✂️", vocal: "Low 🤫", description: "Ragdolls are famously affectionate and tend to go totally limp with relaxation when you pick them up." },
  "Caracal": { energy: "Extreme ⚡", grooming: "Low 👅", vocal: "Moderate 🗣️", description: "A highly athletic wild cat native to Africa and the Middle East, known for their incredible jumping ability." },
  "Savannah": { energy: "High ⚡", grooming: "Low 👅", vocal: "High 🗣️", description: "A cross between a domestic cat and a serval. Exceptionally intelligent and active." },
  "Munchkin": { energy: "High ⚡", grooming: "Moderate 🛁", vocal: "Moderate 🗣️", description: "Defined by their surprisingly short legs caused by a natural mutation. Incredibly fast and playful." },
  "Bengal": { energy: "Very High ⚡", grooming: "Low 👅", vocal: "High 🗣️", description: "Bred to look like exotic jungle cats such as leopards. Highly active and require mental stimulation." },
  "Sphynx": { energy: "High ⚡", grooming: "High 🧽", vocal: "High 🗣️", description: "Famous for their lack of fur. Extroverted, extremely cuddly, and need regular sponge baths." },
  "British": { energy: "Low 🛋️", grooming: "Moderate 🛁", vocal: "Low 🤫", description: "Known for their dense coats and chunky build. Calm, easygoing, and incredibly loyal." },
  "Persia": { energy: "Low 🛋️", grooming: "Very High ✂️", vocal: "Low 🤫", description: "Characterized by their round faces and massive coats. Sweet, docile, and prefer serene environments." }
};

// The 10 quiz questions (same questions and answers as before, just data-driven)
const QUIZ_QUESTIONS = [
  { field: 'home', label: '1. Your Home', options: [
    ['apartment', 'Cozy Apartment / Studio'],
    ['house', 'Spacious House / Yard Access'],
  ]},
  { field: 'timeAtHome', label: '2. Time at Home', options: [
    ['fulltime', 'Work from Home / Always around'],
    ['moderate', '4–8 Hours Away (Standard workday)'],
    ['long', '8+ Hours Away (Travel / Busy schedule)'],
  ]},
  { field: 'reason', label: '3. Adoption Reason', options: [
    ['companionship', 'Emotional Companionship 💖'],
    ['vocal', 'Interactive & Vocal Buddy 🗣️'],
    ['lowmaintenance', 'Quiet & Independent Friend 🛋️'],
  ]},
  { field: 'children', label: '4. Children at Home?', options: [
    ['no', 'No Children'],
    ['yes', 'Yes (Young Kids / Toddlers)'],
  ]},
  { field: 'pets', label: '5. Other Pets?', options: [
    ['no', 'Single Pet Household'],
    ['yes', 'Yes (Dogs or other cats)'],
  ]},
  { field: 'householdAgreed', label: '6. Household Members On Board?', options: [
    ['yes', 'Yes, everyone agrees!'],
    ['unsure', 'Still discussing'],
  ]},
  { field: 'vetCommitment', label: '7. Committed to Lifelong Vet Care (15–20 yrs)?', options: [
    ['yes', 'Yes, fully committed'],
    ['unsure', 'Uncertain about long-term'],
  ]},
  { field: 'financialPrepared', label: '8. Financially Prepared for Ownership Costs?', options: [
    ['yes', 'Yes (Food, litter, vet, emergency fund)'],
    ['budget', 'Working on a budget'],
  ]},
  { field: 'dailyTime', label: '9. Daily Time for Care & Attention', options: [
    ['<1', 'Less than 1 hour / day'],
    ['1-2', '1 to 2 hours / day'],
    ['2+', '2+ hours / day (Active play & grooming)'],
  ]},
  { field: 'motivation', label: '10. Main Motivation for Adopting', options: [
    ['cuddle', 'Quiet cuddle & relaxation partner 🛋️'],
    ['active', 'Energetic playmate & training 🎾'],
    ['family', 'Loving family addition 👨‍👩‍👧'],
  ]},
];

export default function BreedHub({ backendUrl, breeds }) {
  // Vision AI State
  const [visionFile, setVisionFile] = useState(null);
  const [visionPreview, setVisionPreview] = useState(null);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionResult, setVisionResult] = useState('');
  const [visionIsError, setVisionIsError] = useState(false);

  // Explorer State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBreed, setSelectedBreed] = useState(null);

  // Adoption Quiz Wizard State
  const [currentSlide, setCurrentSlide] = useState(1);
  const [matchedResult, setMatchedResult] = useState('');
  const [quizAnswers, setQuizAnswers] = useState({
    home: 'apartment',
    timeAtHome: 'moderate',
    reason: 'companionship',
    children: 'no',
    pets: 'no',
    householdAgreed: 'yes',
    vetCommitment: 'yes',
    financialPrepared: 'yes',
    dailyTime: '1-2',
    motivation: 'cuddle'
  });

  const clearVisionSelection = () => {
    if (visionPreview) URL.revokeObjectURL(visionPreview);
    setVisionFile(null);
    setVisionPreview(null);
    setVisionResult('');
    setVisionIsError(false);
  };

  const handleVisionAnalyze = async (e) => {
    e.preventDefault();
    if (!visionFile) return;

    setVisionLoading(true);
    setVisionResult('');
    setVisionIsError(false);

    const formData = new FormData();
    formData.append('file', visionFile);

    try {
      const response = await fetch(`${backendUrl}/api/identify-breed-image`, {
        method: 'POST',
        body: formData,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || `Server error: ${response.status}`);
      }

      const resultText = data.analysis || data.prediction || data.result;
      if (resultText) {
        setVisionResult(resultText);
      } else {
        setVisionIsError(true);
        setVisionResult('Received an empty response from the AI model. Please try again.');
      }
    } catch (err) {
      console.error("Vision AI error:", err);
      setVisionIsError(true);
      setVisionResult(
        err.message === 'Failed to fetch'
          ? 'Could not reach the server. It may be waking up, so please try again in 30 seconds.'
          : err.message
      );
    } finally {
      setVisionLoading(false);
    }
  };

  const handleQuizChange = (field, value) => {
    setQuizAnswers(prev => ({ ...prev, [field]: value }));
  };

  const handleNextSlide = () => {
    if (currentSlide < 10) {
      setCurrentSlide(prev => prev + 1);
    } else {
      // Calculate match result on final submission
      if (quizAnswers.home === 'apartment' && (quizAnswers.dailyTime === '<1' || quizAnswers.motivation === 'cuddle')) {
        setMatchedResult("Persian or Ragdoll — Soft, calm, and affectionate lap cats that adapt perfectly to indoor apartment living!");
      } else if (quizAnswers.motivation === 'active' || quizAnswers.dailyTime === '2+') {
        setMatchedResult("Bengal or Savannah — High-energy, athletic, and intelligent breeds that thrive on interactive play and stimulation!");
      } else if (quizAnswers.children === 'yes' || quizAnswers.pets === 'yes') {
        setMatchedResult("British Shorthair or Maine Coon — Patient, sturdy, and gentle breeds renowned for getting along wonderfully with kids and other pets!");
      } else if (quizAnswers.reason === 'vocal') {
        setMatchedResult("Siamese — Extremely talkative, social, and expressive companions that love communicating with their owners!");
      } else {
        setMatchedResult("American Shorthair or Scottish Fold — Easygoing, sweet, adaptable, and balanced companions for any home!");
      }
      setCurrentSlide(11); // Result slide
    }
  };

  const handlePrevSlide = () => {
    if (currentSlide > 1) {
      setCurrentSlide(prev => prev - 1);
    }
  };

  const filteredBreeds = Array.isArray(breeds)
    ? breeds.filter((b) => (b.Breed_Name || "").toLowerCase().includes(searchQuery.toLowerCase()))
    : [];

  const currentQuestion = currentSlide <= 10 ? QUIZ_QUESTIONS[currentSlide - 1] : null;

  return (
    <div className="bh-page animate-fade-in">

      {/* 1. Vision AI Breed Identifier */}
      <section className="card-panel">
        <h2><Camera className="title-icon" /> Vision AI Cat Breed Photo Identifier</h2>
        <p className="subtitle">Upload a photo of any cat to identify its breed and traits instantly.</p>

        <div className={`vision-grid-layout ${visionResult ? 'has-result' : 'no-result'}`}>
          <form onSubmit={handleVisionAnalyze} className="vision-left-col">
            <div className="file-input-container">
              <input
                type="file"
                id="cat-photo-upload"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file) {
                    if (visionPreview) URL.revokeObjectURL(visionPreview);
                    setVisionFile(file);
                    setVisionPreview(URL.createObjectURL(file));
                    setVisionResult('');
                    setVisionIsError(false);
                  }
                }}
                className="file-input-hidden"
              />
              <label htmlFor="cat-photo-upload" className="custom-file-label">
                <Camera size={18} /> Choose Cat Photo
              </label>
            </div>

            {visionPreview && (
              <div className="vision-preview-card">
                <button type="button" className="clear-photo-btn" onClick={clearVisionSelection} title="Remove Photo">
                  <X size={16} />
                </button>
                <img src={visionPreview} alt="Cat Upload Preview" />
              </div>
            )}

            <button type="submit" className="button" disabled={visionLoading || !visionFile}>
              {visionLoading ? 'Analyzing Photo...' : 'Identify Breed from Photo'}
            </button>
            {visionLoading && (
              <p className="hh-wait-note">The first request can take up to a minute while the server wakes up.</p>
            )}
          </form>

          {visionResult && (
            <div className="vision-right-col animate-slide-up">
              <div className={`vision-result-box${visionIsError ? ' is-error' : ''}`}>
                <h3><Activity size={20} className="title-icon" /> Identification Result:</h3>
                <ReactMarkdown>{visionResult}</ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Types of Breed (Explorer) */}
      <section className="breed-section">
        <div className="breed-header">
          <h2><Cat className="title-icon" /> Types of Breeds</h2>
          <div className="search-box">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search breeds..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="breed-grid">
          {filteredBreeds.map((breed) => (
            <div
              key={breed.Folder_Name || breed.Breed_Name}
              className="breed-card"
              onClick={() => setSelectedBreed(breed)}
            >
              <div className="image-wrapper">
                <img
                  src={`/${breed.Folder_Name}.jpg`}
                  alt={breed.Breed_Name}
                  onError={(e) => { e.target.src = FALLBACK_IMG; }}
                />
                <div className="breed-details-overlay">
                  <h4>{breed.Breed_Name} Traits</h4>
                  <ul>
                    <li><span>Energy:</span> {breedTraits[breed.Breed_Name]?.energy || "Moderate ⚡"}</li>
                    <li><span>Grooming:</span> {breedTraits[breed.Breed_Name]?.grooming || "Moderate 🛁"}</li>
                    <li><span>Vocal:</span> {breedTraits[breed.Breed_Name]?.vocal || "Moderate 🗣️"}</li>
                  </ul>
                  <button
                    type="button"
                    className="view-more-btn"
                    onClick={(e) => { e.stopPropagation(); setSelectedBreed(breed); }}
                  >
                    View Full Profile
                  </button>
                </div>
              </div>
              <div className="card-info">
                <h3>{breed.Breed_Name}</h3>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Step-by-Step Slide Quiz Wizard */}
      <section className="card-panel quiz-card">
        <div className="quiz-head">
          <h3>🏡 Do you want to adopt a cat? Let's find your purrfect match!</h3>
          {currentSlide <= 10 && (
            <span className="quiz-count">Question {currentSlide} of 10</span>
          )}
        </div>
        <p className="subtitle">Take our quick interactive lifestyle quiz to find your ideal cat breed match.</p>

        {currentSlide <= 10 && (
          <div className="quiz-progress">
            <span style={{ width: `${(currentSlide / 10) * 100}%` }} />
          </div>
        )}

        {currentQuestion && (
          <div className="quiz-question animate-fade-in" key={currentQuestion.field}>
            <label htmlFor={`quiz-${currentQuestion.field}`}>{currentQuestion.label}</label>
            <select
              id={`quiz-${currentQuestion.field}`}
              className="field"
              value={quizAnswers[currentQuestion.field]}
              onChange={(e) => handleQuizChange(currentQuestion.field, e.target.value)}
            >
              {currentQuestion.options.map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </select>
          </div>
        )}

        {/* Slide 11: Results */}
        {currentSlide === 11 && (
          <div className="quiz-result animate-slide-up">
            <h4>✨ Your Recommended Breed Match:</h4>
            <p className="match">{matchedResult}</p>

            {quizAnswers.vetCommitment === 'yes' && quizAnswers.financialPrepared === 'yes' && (
              <p className="quiz-ready">
                ✓ Great readiness score! You meet all financial and care commitments for cat adoption.
              </p>
            )}
          </div>
        )}

        {/* Wizard Controls */}
        <div className="quiz-controls">
          {currentSlide > 1 && currentSlide <= 10 && (
            <button type="button" className="btn-ghost" onClick={handlePrevSlide}>
              Back
            </button>
          )}

          {currentSlide <= 10 ? (
            <button type="button" className="button push-right" onClick={handleNextSlide}>
              {currentSlide === 10 ? 'Get My Purrfect Match!' : 'Next Question ➔'}
            </button>
          ) : (
            <button type="button" className="btn-ghost push-center" onClick={() => setCurrentSlide(1)}>
              Retake Quiz
            </button>
          )}
        </div>
      </section>

      {/* Modal for Breed Explorer */}
      {selectedBreed && (
        <div className="modal-backdrop" onClick={() => setSelectedBreed(null)}>
          <div className="modal-content animate-fade-in" onClick={(e) => e.stopPropagation()}>
            <button className="close-modal-btn" onClick={() => setSelectedBreed(null)}>
              <X size={24} />
            </button>
            <div className="modal-layout">
              <div className="modal-image">
                <img
                  src={`/${selectedBreed.Folder_Name}.jpg`}
                  alt={selectedBreed.Breed_Name}
                  onError={(e) => { e.target.src = FALLBACK_IMG; }}
                />
              </div>
              <div className="modal-info">
                <h2>{selectedBreed.Breed_Name} Profile</h2>
                <p className="modal-description">
                  {breedTraits[selectedBreed.Breed_Name]?.description || "No description available."}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}