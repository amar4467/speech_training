import React, { useState, useRef, useEffect } from 'react';
import AnimatedContent from './components/AnimatedContent';
import Counter from './components/Counter';
import Dock from './components/Dock';
import Particles from './components/Particles';
import TiltedCard from './components/TiltedCard';
import ElasticSlider from './components/ElasticSlider';
import CustomSelect from './components/CustomSelect';
import { VscHome, VscRefresh, VscSettingsGear, VscHistory } from 'react-icons/vsc';
import { Mic, Upload, Activity, Square, Download, Clock, X } from 'lucide-react';
import './App.css';

function App() {
  const [appState, setAppState] = useState('landing'); // 'landing', 'recording', 'processing', 'results', 'history'
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const fileInputRef = useRef(null);

  // Recording State
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioURL, setAudioURL] = useState(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerIntervalRef = useRef(null);

  // History State
  const [historyList, setHistoryList] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  // Overlays & Settings
  const [showNewAnalysisOverlay, setShowNewAnalysisOverlay] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  
  // Functional Settings
  const [speechPace, setSpeechPace] = useState(1);
  const [microphones, setMicrophones] = useState([]);
  const [selectedMicId, setSelectedMicId] = useState('');

  const getPaceLabel = () => {
    if (speechPace === 0) return "Slow (TED Talk) • 100-130 WPM";
    if (speechPace === 1) return "Normal (Interview) • 130-160 WPM";
    return "Fast (Reels / Shorts) • 160-200 WPM";
  };

  useEffect(() => {
    // Request permission first to get labels, then enumerate devices
    const getMics = async () => {
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true });
        const devices = await navigator.mediaDevices.enumerateDevices();
        const audioInputs = devices.filter(device => device.kind === 'audioinput');
        setMicrophones(audioInputs);
        if (audioInputs.length > 0 && !selectedMicId) {
          setSelectedMicId(audioInputs[0].deviceId);
        }
      } catch (err) {
        console.error("Failed to enumerate devices:", err);
      }
    };
    getMics();

    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
    };
  }, []);

  // Auto-cut live recording at 5 minutes (300 seconds)
  useEffect(() => {
    if (isRecording && recordingTime >= 300) {
      stopRecording();
    }
  }, [recordingTime, isRecording]);

  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const startRecording = async () => {
    try {
      const constraints = {
        audio: selectedMicId ? { deviceId: { exact: selectedMicId } } : true
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const url = URL.createObjectURL(audioBlob);
        setAudioURL(url);
        sendAudioForAnalysis(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setAppState('recording');
      setRecordingTime(0);

      timerIntervalRef.current = setInterval(() => {
        setRecordingTime(prev => prev + 1);
      }, 1000);

    } catch (err) {
      console.error("Microphone access denied or failed:", err);
      setError("Microphone access is required to record audio.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      clearInterval(timerIntervalRef.current);
      setAppState('processing');
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current.click();
  };

  const handleFileChange = (event) => {
    const file = event.target.files[0];
    if (!file) return;
    
    // Check audio duration
    const tempAudio = new Audio(URL.createObjectURL(file));
    tempAudio.onloadedmetadata = () => {
      if (tempAudio.duration > 300) {
        setError("File size is over 5m, too large.");
        if (fileInputRef.current) fileInputRef.current.value = ''; // Reset input
      } else {
        setAudioURL(URL.createObjectURL(file));
        sendAudioForAnalysis(file);
      }
    };
  };

  const sendAudioForAnalysis = async (audioData) => {
    setAppState('processing');
    setError(null);

    const formData = new FormData();
    formData.append('file', audioData, 'recording.webm');
    formData.append('pace', getPaceLabel());

    try {
      const response = await fetch('http://localhost:8000/analyze', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      setReport(data.report);
      setAppState('results');
    } catch (e) {
      console.error("Analysis failed:", e);
      setError("Failed to analyze audio. Please ensure the backend is running.");
      setAppState('landing');
    }
  };

  const fetchHistory = async () => {
    setAppState('history');
    setIsLoadingHistory(true);
    setError(null);
    try {
      const response = await fetch('http://localhost:8000/reports');
      if (!response.ok) throw new Error('Failed to fetch history');
      const data = await response.json();
      setHistoryList(data);
    } catch (e) {
      console.error("History fetch failed:", e);
      setError("Failed to load history. Ensure database is connected.");
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const loadPastReport = async (id) => {
    setAppState('processing');
    try {
      const response = await fetch(`http://localhost:8000/report/${id}`);
      if (!response.ok) throw new Error('Failed to load past report');
      const data = await response.json();
      setReport(data.report);
      setAudioURL(null); // Past audios aren't stored as files yet
      setAppState('results');
    } catch (e) {
      setError("Failed to load past report.");
      setAppState('history');
    }
  };

  const handleDownload = () => {
    if (!audioURL) return;
    const a = document.createElement('a');
    a.href = audioURL;
    a.download = 'speech-recording.webm';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleHomeClick = () => {
    if (appState !== 'landing') {
      setAppState('landing');
      setReport(null);
      setAudioURL(null);
    }
  };

  const handleNewAnalysisClick = () => {
    setAppState('landing');
    setReport(null);
    setAudioURL(null);
    setShowNewAnalysisOverlay(true);
    setTimeout(() => setShowNewAnalysisOverlay(false), 2100);
  };

  const dockItems = [
    { icon: <VscHome size={22} />, label: 'Home', onClick: handleHomeClick },
    { icon: <VscRefresh size={22} />, label: 'New Analysis', onClick: handleNewAnalysisClick },
    { icon: <VscHistory size={22} />, label: 'History', onClick: fetchHistory },
    { icon: <VscSettingsGear size={22} />, label: 'Settings', onClick: () => setShowSettingsModal(true) },
  ];

  return (
    <div className="app-container">
      <Particles
        particleColors={['#a855f7', '#00f0ff', '#ffffff']}
        particleCount={250}
        particleSpread={15}
        speed={0.15}
        particleBaseSize={80}
        moveParticlesOnHover={true}
        alphaParticles={true}
        disableRotation={false}
        className="app-particles"
      />

      {showNewAnalysisOverlay && (
        <div className="new-analysis-overlay">
          <div className="overlay-content pulse-text">
            ✨ Ready for a new analysis!
          </div>
        </div>
      )}

      {showSettingsModal && (
        <div className="settings-modal-backdrop" onClick={() => setShowSettingsModal(false)}>
          <div className="settings-modal" onClick={e => e.stopPropagation()}>
            <button className="close-btn" onClick={() => setShowSettingsModal(false)}>
              <X size={20} />
            </button>
            
            <div className="info-bubble">Advanced Features</div>
            <h2>AI Coaching Preferences</h2>
            
            <div className="settings-group">
              <label>Microphone Device</label>
              <CustomSelect 
                options={microphones.map(mic => ({
                  value: mic.deviceId,
                  label: mic.label || `Microphone ${mic.deviceId.slice(0, 5)}...`
                }))}
                value={selectedMicId}
                onChange={val => setSelectedMicId(val)}
                placeholder="Default Microphone"
              />
            </div>

            <div className="settings-group">
              <label>Target Speech Rate</label>
              <div className="slider-container">
                <ElasticSlider
                  startingValue={0}
                  defaultValue={speechPace}
                  maxValue={2}
                  isStepped={true}
                  stepSize={1}
                  onChange={(val) => setSpeechPace(val)}
                />
                <div className="slider-labels" style={{marginTop: '-0.5rem'}}>
                  <span className={speechPace === 0 ? 'active' : ''} onClick={() => setSpeechPace(0)}>Slow</span>
                  <span className={speechPace === 1 ? 'active' : ''} onClick={() => setSpeechPace(1)}>Normal</span>
                  <span className={speechPace === 2 ? 'active' : ''} onClick={() => setSpeechPace(2)}>Fast</span>
                </div>
              </div>
              <p className="pace-description">Current: <strong>{getPaceLabel()}</strong></p>
            </div>
          </div>
        </div>
      )}

      <header className="app-header">
        <div className="logo-container">
          <Activity className="logo-icon" size={28} />
          <h1>Speech Coach AI</h1>
        </div>
      </header>

      <main className="main-content">
        {error && <div className="error-banner">{error}</div>}

        {appState === 'landing' && (
          <div className="landing-view">
            <h2>Master Your Communication</h2>
            <p className="subtitle">Record your speech live or upload an audio file for AI analysis.</p>
            
            <AnimatedContent
              distance={150}
              direction="vertical"
              reverse={false}
              duration={1}
              ease="back.out(1.7)"
              initialOpacity={0}
              animateOpacity={true}
              scale={0.5}
            >
              <div className="action-cards">
                <div className="tilted-record-wrapper" onClick={startRecording}>
                  <TiltedCard
                    imageSrc="/karaoke-mic.png"
                    altText="3D Karaoke Microphone"
                    captionText="Click to start live recording"
                    containerHeight="280px"
                    containerWidth="280px"
                    imageHeight="280px"
                    imageWidth="280px"
                    rotateAmplitude={15}
                    scaleOnHover={1.05}
                    showMobileWarning={false}
                    showTooltip={true}
                    displayOverlayContent={true}
                    overlayContent={
                      <div className="tilted-record-overlay">
                        <div className="record-ring">
                          <Mic size={32} className="mic-icon" />
                        </div>
                        <h3>Live Record</h3>
                        <p>Test your skills</p>
                      </div>
                    }
                  />
                </div>

                <div className="tilted-record-wrapper" onClick={handleUploadClick}>
                  <TiltedCard
                    imageSrc="/upload-audio.png"
                    altText="Upload Audio Cassette"
                    captionText="Click to select file"
                    containerHeight="280px"
                    containerWidth="280px"
                    imageHeight="280px"
                    imageWidth="280px"
                    rotateAmplitude={15}
                    scaleOnHover={1.05}
                    showMobileWarning={false}
                    showTooltip={true}
                    displayOverlayContent={true}
                    overlayContent={
                      <div className="tilted-upload-overlay">
                        <div className="upload-icon-ring">
                          <Upload size={32} className="upload-icon" />
                        </div>
                        <h3>Upload Audio</h3>
                        <p>Up to 5 minutes</p>
                      </div>
                    }
                  />
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileChange} 
                    accept="audio/*,video/webm" 
                    style={{ display: 'none' }} 
                  />
                </div>
              </div>
            </AnimatedContent>
          </div>
        )}

        {appState === 'recording' && (
          <div className="recording-view">
            <h2 className="pulse-text recording-text">Live Recording</h2>
            <div className="timer-display">
              {formatTime(recordingTime)}
            </div>
            <div className="audio-waves">
              <span className="wave"></span>
              <span className="wave"></span>
              <span className="wave"></span>
              <span className="wave"></span>
              <span className="wave"></span>
            </div>
            <button className="stop-btn" onClick={stopRecording}>
              <Square fill="currentColor" size={24} />
              Stop & Analyze
            </button>
          </div>
        )}

        {appState === 'processing' && (
          <div className="processing-view">
            <div className="loader">
              <div className="loader-ring"></div>
              <div className="loader-ring"></div>
              <div className="loader-ring"></div>
            </div>
            <h2 className="pulse-text">Processing your speech...</h2>
            <p>Our AI is crunching the numbers.</p>
          </div>
        )}

        {appState === 'history' && (
          <div className="history-view">
            <h2>Your Past Attempts</h2>
            <p className="subtitle">Review your progress over time.</p>
            
            {isLoadingHistory ? (
              <div className="pulse-text">Loading history...</div>
            ) : historyList.length === 0 ? (
              <div className="empty-state">No past attempts found. Time to record!</div>
            ) : (
              <div className="history-grid">
                {historyList.map(item => (
                  <div key={item.id} className="history-card" onClick={() => loadPastReport(item.id)}>
                    <div className="history-score">{item.overall_score}</div>
                    <div className="history-details">
                      <div className="history-date">
                        <Clock size={14} /> 
                        {new Date(item.created_at).toLocaleDateString()} at {new Date(item.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                      </div>
                      <div className="history-duration">Duration: {Math.round(item.audio_duration)}s</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {appState === 'results' && report && (
          <div className="results-view">
            <div className="score-section">
              <h3>Overall Confidence Score</h3>
              <div className="counter-wrapper">
                <Counter
                  value={report.overall_score}
                  fontSize={120}
                  textColor="var(--accent-blue)"
                  fontWeight={800}
                />
              </div>
            </div>

            <div className="metrics-grid">
              <div className="metric-card">
                <h4>Pace</h4>
                <div className="metric-value">{report.breakdown.pace}<span className="unit">/100</span></div>
                <div className="metric-bar"><div className="fill" style={{width: `${report.breakdown.pace}%`}}></div></div>
              </div>
              <div className="metric-card">
                <h4>Filler Words</h4>
                <div className="metric-value">{report.breakdown.filler_words}<span className="unit">/100</span></div>
                <div className="metric-bar"><div className="fill" style={{width: `${report.breakdown.filler_words}%`}}></div></div>
              </div>
              <div className="metric-card">
                <h4>Clarity</h4>
                <div className="metric-value">{report.breakdown.clarity}<span className="unit">/100</span></div>
                <div className="metric-bar"><div className="fill" style={{width: `${report.breakdown.clarity}%`}}></div></div>
              </div>
              <div className="metric-card">
                <h4>Strong Language</h4>
                <div className="metric-value">{report.breakdown.strong_language}<span className="unit">/100</span></div>
                <div className="metric-bar"><div className="fill" style={{width: `${report.breakdown.strong_language}%`}}></div></div>
              </div>
            </div>

            <div className="insights-section">
              <div className="tips-panel">
                <h3>Actionable Tips</h3>
                <ul>
                  {report.tips.map((tip, index) => (
                    <li key={index}>{tip}</li>
                  ))}
                </ul>
                
                {audioURL && (
                  <button className="download-btn" onClick={handleDownload}>
                    <Download size={18} />
                    Save Audio File
                  </button>
                )}
              </div>
              <div className="timeline-panel">
                <h3>Highlights Timeline <span className="hover-hint">(Hover for suggestions)</span></h3>
                <div className="timeline-list">
                  {report.highlights.map((highlight, index) => (
                    <div key={index} className={`timeline-item type-${highlight.type}`}>
                      <div className="timeline-content">
                        <span className="time">{highlight.start}s - {highlight.end}s</span>
                        <span className="word">"{highlight.word}"</span>
                        <span className="badge">{highlight.type}</span>
                      </div>
                      
                      {/* CSS Tooltip for Better Alternative */}
                      {highlight.better_alternative && (
                        <div className="better-alternative-tooltip">
                          <span className="tooltip-label">AI Suggestion:</span>
                          <span className="tooltip-text">"{highlight.better_alternative}"</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <Dock 
        items={dockItems}
        panelHeight={68}
        baseItemSize={50}
        magnification={70}
      />
    </div>
  );
}

export default App;
