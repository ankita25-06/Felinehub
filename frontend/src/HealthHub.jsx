import React, { useState, useEffect } from 'react';
import { ShieldAlert, Activity, Calculator, CheckSquare, Plus, Trash2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';

const rotatingImages = [
  "/cat-slide (1).jpeg",
  "/cat-slide (2).jpeg",
  "/cat-slide (3).jpeg",
  "/cat-slide (4).jpeg",
  "/cat-slide (6).jpeg",
  "/cat-slide (7).jpeg",
  "/cat-slide (8).jpeg",
  "/cat-slide (9).jpeg"
];

const getUrgency = (text = '') => {
  const m = text.match(/Urgency:\**\s*(Low|Medium|High|Emergency)/i);
  return m ? m[1].toLowerCase() : null;
};

export default function HealthHub({ backendUrl }) {
  const [symptomInput, setSymptomInput] = useState('');
  const [diagnosisResult, setDiagnosisResult] = useState(null);
  const [loadingDiagnosis, setLoadingDiagnosis] = useState(false);

  // Rotating Image Slider State
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentImageIndex((prev) => (prev + 1) % rotatingImages.length);
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // Calorie Calculator State
  const [weight, setWeight] = useState(4);
  const [activity, setActivity] = useState(1.2);
  const dailyCalories = Math.round(70 * Math.pow(weight || 0, 0.75) * activity);

  // Interactive Checklist State
  const [checklist, setChecklist] = useState([
    { id: 1, task: "FVRCP Core Vaccine (Rhinotracheitis / Calicivirus / Panleukopenia)", done: false },
    { id: 2, task: "Rabies Vaccination (Annual / Triennial Booster)", done: true },
    { id: 3, task: "Feline Leukemia Virus (FeLV) Vaccine", done: false },
    { id: 4, task: "Flea, Tick & Heartworm Prevention Treatment", done: true },
    { id: 5, task: "Routine Internal Deworming Protocol", done: false },
    { id: 6, task: "Annual Vet Wellness Checkup & Dental Exam", done: false }
  ]);
  const [newTaskInput, setNewTaskInput] = useState('');

  const toggleCheck = (id) => {
    setChecklist(checklist.map(item => item.id === id ? { ...item, done: !item.done } : item));
  };

  const handleAddTask = (e) => {
    e.preventDefault();
    if (!newTaskInput.trim()) return;

    const newItem = {
      id: Date.now(),
      task: newTaskInput.trim(),
      done: false
    };
    setChecklist([...checklist, newItem]);
    setNewTaskInput('');
  };

  const deleteTask = (id) => {
    setChecklist(checklist.filter(item => item.id !== id));
  };

  const handleDiagnose = async (e) => {
    e.preventDefault();
    if (!symptomInput.trim() || loadingDiagnosis) return;

    setLoadingDiagnosis(true);
    setDiagnosisResult(null);
    try {
      const response = await fetch(`${backendUrl}/api/diagnose`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: symptomInput }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.detail || 'The analysis failed. Please try again.');
      }
      setDiagnosisResult(data);
    } catch (error) {
      console.error("Diagnosis error:", error);
      setDiagnosisResult({
        isError: true,
        prediction:
          error.message === 'Failed to fetch'
            ? 'Could not reach the server. It may be waking up, so please try again in 30 seconds.'
            : error.message,
      });
    } finally {
      setLoadingDiagnosis(false);
    }
  };

  const urgency = diagnosisResult ? getUrgency(diagnosisResult.prediction) : null;

  return (
    <div className="hh-page animate-fade-in">

      {/* TOP SECTION: AI Health Assistant */}
      <section className="card-panel">
        <h2><ShieldAlert className="title-icon" /> AI Cat Health Assistant</h2>
        <p className="subtitle">Describe your cat's behavior or health changes in plain sentences.</p>

        <div className="hh-assistant-grid">

          {/* LEFT: Input Form */}
          <form onSubmit={handleDiagnose} className="symptom-form">
            <textarea
              className="field"
              value={symptomInput}
              onChange={(e) => setSymptomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleDiagnose(e);
                }
              }}
              placeholder="Type symptoms here..."
              rows={7}
            />
            <button type="submit" className="button hh-full" disabled={loadingDiagnosis}>
              {loadingDiagnosis ? 'Analyzing...' : 'Analyze Health'}
            </button>
            {loadingDiagnosis && (
              <p className="hh-wait-note">
                The first request can take up to a minute while the server wakes up.
              </p>
            )}
          </form>

          {/* RIGHT: Image Carousel */}
          <div className="hh-slider">
            <img
              key={currentImageIndex}
              className="hh-slide-img"
              src={rotatingImages[currentImageIndex]}
              alt="Cat slide"
            />
          </div>

        </div>

        {diagnosisResult && (
          <div className={`result-display animate-slide-up${diagnosisResult.isError ? ' is-error' : ''}`}>
            <h3><Activity size={20} className="title-icon" /> Analysis Result:</h3>

            {urgency && (
              <span className={`urgency-badge urgency-${urgency}`}>
                {urgency.toUpperCase()} URGENCY
              </span>
            )}

            <div className="prediction-text">
              <ReactMarkdown>{diagnosisResult.prediction}</ReactMarkdown>
            </div>

            {!diagnosisResult.isError && (
              <span className="confidence-tag">{diagnosisResult.confidence}</span>
            )}
            <p className="disclaimer">*Always consult a certified veterinarian for official medical evaluations.</p>
          </div>
        )}
      </section>

      {/* BOTTOM SECTION: Tool cards */}
      <div className="hh-tools-grid">

        {/* Calorie Calculator */}
        <section className="card-panel hh-tool">
          <div>
            <h3><Calculator className="title-icon" size={20} /> Daily Feline Feeding & Calorie Calculator</h3>
            <p className="subtitle">Calculate optimal daily caloric intake based on weight and activity level.</p>

            <div className="calc-inputs">
              <div>
                <label className="field-label">Weight (kg)</label>
                <input
                  className="field"
                  type="number"
                  min="0.5"
                  max="20"
                  step="0.1"
                  value={weight}
                  onChange={(e) => setWeight(parseFloat(e.target.value) || '')}
                  placeholder="e.g. 4"
                />
              </div>
              <div>
                <label className="field-label">Activity Level</label>
                <select
                  className="field"
                  value={activity}
                  onChange={(e) => setActivity(parseFloat(e.target.value))}
                >
                  <option value={1.0}>Inactive / Senior (1.0x)</option>
                  <option value={1.2}>Normal Adult / Neutered (1.2x)</option>
                  <option value={1.4}>Active / Playful (1.4x)</option>
                  <option value={1.6}>High Energy / Kitten (1.6x)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="calc-result">
            <div>Recommended Daily Energy: <strong>{dailyCalories} kcal / day</strong></div>
            <p>Split into 2-3 meals daily according to vet recommendations.</p>
          </div>
        </section>

        {/* Care & Vaccination Checklist */}
        <section className="card-panel hh-tool">
          <div>
            <h3><CheckSquare className="title-icon" size={20} /> Cat Care & Vaccination Checklist</h3>
            <p className="subtitle">Track recommended core vaccines or add your custom health reminders.</p>

            <form onSubmit={handleAddTask} className="check-add-form">
              <input
                className="field"
                type="text"
                value={newTaskInput}
                onChange={(e) => setNewTaskInput(e.target.value)}
                placeholder="Add custom vaccine or care item..."
              />
              <button type="submit" className="button button-small">
                <Plus size={16} /> Add
              </button>
            </form>

            <div className="check-list">
              {checklist.map((item) => (
                <div key={item.id} className={`check-item${item.done ? ' done' : ''}`}>
                  <div className="check-main" onClick={() => toggleCheck(item.id)}>
                    <input type="checkbox" checked={item.done} readOnly />
                    <span>{item.task}</span>
                  </div>
                  <button
                    type="button"
                    className="check-delete"
                    onClick={() => deleteTask(item.id)}
                    title="Remove item"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}