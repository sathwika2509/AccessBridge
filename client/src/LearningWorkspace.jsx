import { useEffect, useRef, useState } from 'react';
import { getLearningMaterial, getLearningMaterials } from './api.js';

function splitSentences(text) {
  if (!text) return [];
  const matches = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  return matches ? matches.map((sentence) => sentence.trim()).filter(Boolean) : [text];
}

function buildReadingSegments(material, content) {
  if (!material) return [];
  const segments = [];

  function addSentences(scope, sectionIndex, text) {
    splitSentences(text).forEach((sentence) => {
      segments.push({ index: segments.length, scope, sectionIndex, text: sentence });
    });
  }

  addSentences('title', null, material.title);
  addSentences('intro', null, material.introduction);

  content.forEach((section, sectionIndex) => {
    addSentences('heading', sectionIndex, section.heading);
    addSentences('body', sectionIndex, section.body);
  });

  return segments;
}

function SpeechControls({ segments, speechRate, onHighlight }) {
  const [speechMessage, setSpeechMessage] = useState('');
  const [speechStatus, setSpeechStatus] = useState('stopped');
  const [boundaryHighlightingSupported, setBoundaryHighlightingSupported] = useState(false);
  const supported = typeof window !== 'undefined'
    && 'speechSynthesis' in window
    && 'SpeechSynthesisUtterance' in window;
  const utteranceRef = useRef(null);
  const playButtonRef = useRef(null);
  const pauseButtonRef = useRef(null);
  const resumeButtonRef = useRef(null);
  const stopButtonRef = useRef(null);
  const pendingFocusTransitionRef = useRef(null);

  function updateSpeechStatus(nextStatus, sourceRefs, targetRef) {
    const activeElement = document.activeElement;
    const activeSource = sourceRefs.find((buttonRef) => buttonRef.current === activeElement);
    if (activeSource) {
      pendingFocusTransitionRef.current = { from: activeElement, to: targetRef };
    }
    setSpeechStatus(nextStatus);
  }

  useEffect(() => {
    const transition = pendingFocusTransitionRef.current;
    if (!transition) return;
    pendingFocusTransitionRef.current = null;
    if (document.activeElement === transition.from || document.activeElement === document.body) {
      transition.to.current?.focus();
    }
  }, [speechStatus]);

  useEffect(() => () => {
    utteranceRef.current = null;
    onHighlight(null);
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, [onHighlight]);

  function startReading() {
    if (!supported) {
      setSpeechMessage('Read aloud is not supported in this browser. You can still read the lesson and transcript below.');
      return;
    }

    utteranceRef.current = null;
    window.speechSynthesis.cancel();
    const text = segments.map((segment) => segment.text).join(' ');
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.rate = speechRate;
    utteranceRef.current = utterance;
    utterance.onstart = () => {
      if (utteranceRef.current !== utterance) return;
      updateSpeechStatus('speaking', [playButtonRef], pauseButtonRef);
      setSpeechMessage('Reading the lesson aloud.');
    };
    utterance.onend = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      updateSpeechStatus('stopped', [pauseButtonRef, stopButtonRef], playButtonRef);
      onHighlight(null);
      setSpeechMessage('Finished reading the lesson.');
    };
    utterance.onerror = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      updateSpeechStatus('stopped', [pauseButtonRef, stopButtonRef, resumeButtonRef], playButtonRef);
      onHighlight(null);
      setSpeechMessage('The browser could not read this lesson aloud. You can still use the text and transcript.');
    };
    utterance.onboundary = (event) => {
      if (typeof event.charIndex !== 'number') return;
      setBoundaryHighlightingSupported(true);

      let segmentStart = 0;
      for (let index = 0; index < segments.length; index += 1) {
        const segmentEnd = segmentStart + segments[index].text.length;
        if (event.charIndex >= segmentStart && event.charIndex <= segmentEnd) {
          onHighlight(index);
          break;
        }
        segmentStart = segmentEnd + 1;
      }
    };

    window.speechSynthesis.speak(utterance);
  }

  function pauseReading() {
    if (supported && speechStatus === 'speaking') {
      window.speechSynthesis.pause();
      updateSpeechStatus('paused', [pauseButtonRef], resumeButtonRef);
      setSpeechMessage('Read aloud paused.');
    }
  }

  function resumeReading() {
    if (supported && speechStatus === 'paused') {
      window.speechSynthesis.resume();
      updateSpeechStatus('speaking', [resumeButtonRef, playButtonRef], pauseButtonRef);
      setSpeechMessage('Reading the lesson aloud.');
    }
  }

  function stopReading() {
    utteranceRef.current = null;
    if (supported) window.speechSynthesis.cancel();
    updateSpeechStatus('stopped', [stopButtonRef], playButtonRef);
    onHighlight(null);
    setSpeechMessage('Read aloud stopped.');
  }

  return (
    <div className="speech-controls">
      <button ref={playButtonRef} className="button button-primary" type="button" onClick={startReading} disabled={speechStatus !== 'stopped'}>
        <span aria-hidden="true">▶</span> Play
      </button>
      <button ref={pauseButtonRef} className="button button-secondary" type="button" onClick={pauseReading} disabled={speechStatus !== 'speaking'}>
        <span aria-hidden="true">Ⅱ</span> Pause
      </button>
      <button ref={resumeButtonRef} className="button button-secondary" type="button" onClick={resumeReading} disabled={speechStatus !== 'paused'}>
        <span aria-hidden="true">▶</span> Resume
      </button>
      <button ref={stopButtonRef} className="button button-secondary" type="button" onClick={stopReading} disabled={speechStatus === 'stopped'}>
        <span aria-hidden="true">■</span> Stop
      </button>
      <p className="speech-message" role="status" aria-live="polite">{speechMessage}</p>
      {!supported && <p className="support-note">Your browser does not support speech playback. The lesson text and transcript remain available.</p>}
      {supported && !boundaryHighlightingSupported && speechStatus !== 'stopped' && (
        <p className="support-note">Sentence highlighting is unavailable in this browser. Read-aloud is still active.</p>
      )}
    </div>
  );
}

function ComprehensionCheck({ exercises }) {
  const [answers, setAnswers] = useState({});
  const [feedback, setFeedback] = useState({});

  useEffect(() => {
    setAnswers({});
    setFeedback({});
  }, [exercises]);

  function checkAnswer(exercise) {
    const answerIndex = answers[exercise.id];
    if (answerIndex === undefined) {
      setFeedback((previous) => ({ ...previous, [exercise.id]: 'Choose an answer first, then check it.' }));
      return;
    }

    const isCorrect = answerIndex === exercise.correct_answer_index;
    setFeedback((previous) => ({
      ...previous,
      [exercise.id]: isCorrect
        ? `Correct. ${exercise.explanation}`
        : `Not quite. ${exercise.explanation}`,
    }));
  }

  if (exercises.length === 0) {
    return (
      <section className="panel exercise-panel" aria-labelledby="exercise-heading">
        <h2 id="exercise-heading">Quick questions</h2>
        <p className="exercise-instructions">There are no questions for this lesson yet.</p>
      </section>
    );
  }

  return (
    <section className="panel exercise-panel" aria-labelledby="exercise-heading">
      <div className="section-title-row">
        <div>
          <p className="eyebrow">Check your understanding</p>
          <h2 id="exercise-heading">Quick questions</h2>
        </div>
        <span className="question-count">{exercises.length} questions</span>
      </div>
      <p className="exercise-instructions">Choose one answer for each question and select “Check answer” to see feedback.</p>
      <div className="question-list">
        {exercises.map((exercise, questionIndex) => {
          const feedbackId = `question-feedback-${exercise.id}`;
          return (
            <fieldset className="question" key={exercise.id} aria-describedby={feedback[exercise.id] ? feedbackId : undefined}>
              <legend>{questionIndex + 1}. {exercise.prompt}</legend>
              <div className="answer-options">
                {exercise.options.map((option, optionIndex) => (
                  <label className="answer-option" key={`${exercise.id}-${optionIndex}`}>
                    <input
                      type="radio"
                      name={`question-${exercise.id}`}
                      value={optionIndex}
                      checked={answers[exercise.id] === optionIndex}
                      onChange={() => {
                        setAnswers((previous) => ({ ...previous, [exercise.id]: optionIndex }));
                        setFeedback((previous) => ({ ...previous, [exercise.id]: '' }));
                      }}
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
              <button className="button button-secondary check-answer" type="button" onClick={() => checkAnswer(exercise)}>
                Check answer
              </button>
              {feedback[exercise.id] && (
                <p id={feedbackId} className={`answer-feedback${answers[exercise.id] === exercise.correct_answer_index ? ' correct' : ' incorrect'}`} role="status" aria-live="polite">
                  {feedback[exercise.id]}
                </p>
              )}
            </fieldset>
          );
        })}
      </div>
    </section>
  );
}

export default function LearningWorkspace({ readAloudEnabled, readingPreferences = {}, onReadingPreferenceChange }) {
  const [materials, setMaterials] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [material, setMaterial] = useState(null);
  const [exercises, setExercises] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [activeSegmentIndex, setActiveSegmentIndex] = useState(null);
  const [readingModeActive, setReadingModeActive] = useState(Boolean(readingPreferences.distractionFree));

  useEffect(() => {
    let isCurrent = true;
    setListLoading(true);
    setError('');
    getLearningMaterials()
      .then((result) => {
        if (!isCurrent) return;
        const loadedMaterials = result.learningMaterials ?? [];
        setMaterials(loadedMaterials);
        setSelectedId((current) => loadedMaterials.some((item) => String(item.id) === String(current))
          ? current
          : String(loadedMaterials[0]?.id ?? ''));
        if (loadedMaterials.length === 0) setMaterial(null);
      })
      .catch((requestError) => {
        if (!isCurrent) return;
        setError(requestError.message || 'Could not load learning materials.');
        setMaterials([]);
        setMaterial(null);
      })
      .finally(() => {
        if (isCurrent) setListLoading(false);
      });

    return () => { isCurrent = false; };
  }, [reloadKey]);

  useEffect(() => {
    if (!selectedId) {
      setMaterial(null);
      setExercises([]);
      return undefined;
    }

    let isCurrent = true;
    setDetailLoading(true);
    setError('');
    getLearningMaterial(selectedId)
      .then((result) => {
        if (!isCurrent) return;
        setMaterial(result.learningMaterial);
        setExercises(result.exercises ?? []);
      })
      .catch((requestError) => {
        if (!isCurrent) return;
        setError(requestError.message || 'Could not load this learning material.');
        setMaterial(null);
        setExercises([]);
      })
      .finally(() => {
        if (isCurrent) setDetailLoading(false);
      });

    return () => { isCurrent = false; };
  }, [selectedId, reloadKey]);

  const content = Array.isArray(material?.content) ? material.content : [];
  const readingSegments = buildReadingSegments(material, content);

  useEffect(() => {
    setReadingModeActive(Boolean(readingPreferences.distractionFree));
  }, [readingPreferences.distractionFree]);

  useEffect(() => {
    document.documentElement.dataset.readingMode = String(readingModeActive);
  }, [readingModeActive]);

  useEffect(() => () => {
    document.documentElement.dataset.readingMode = 'false';
  }, []);

  function renderSegmentText(scope, sectionIndex) {
    return readingSegments
      .filter((segment) => segment.scope === scope && (
        scope === 'title'
        || scope === 'intro'
        || segment.sectionIndex === sectionIndex
      ))
      .map((segment) => (
        <span
          className={activeSegmentIndex === segment.index ? 'spoken-segment active-spoken-segment' : 'spoken-segment'}
          key={`${scope}-${sectionIndex}-${segment.index}`}
        >
          {segment.text}{' '}
        </span>
      ));
  }

  return (
    <section className="page-content" aria-labelledby="learning-heading">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Learn at your pace</p>
          <h1 id="learning-heading" tabIndex="-1">Learning workspace</h1>
          <p className="page-intro">Browse practical lessons, read the provided transcript, and check your understanding.</p>
        </div>
        {material && (
          <div className="reading-mode-actions">
            <span className="reading-time"><span aria-hidden="true">◷</span> {material.reading_minutes} minute read</span>
            <button
              className="button button-secondary"
              type="button"
              aria-pressed={readingModeActive}
              onClick={() => {
                const nextValue = !readingModeActive;
                setReadingModeActive(nextValue);
                onReadingPreferenceChange?.('distractionFree', nextValue);
              }}
            >
              {readingModeActive ? 'Exit reading mode' : 'Reading mode'}
            </button>
          </div>
        )}
      </div>

      {listLoading && (
        <div className="panel data-message" role="status" aria-live="polite">
          <span className="loading-indicator" aria-hidden="true" /> Loading learning materials…
        </div>
      )}

      {!listLoading && materials.length > 1 && (
        <div className="panel material-picker">
          <label htmlFor="material-select">Choose a learning material</label>
          <select id="material-select" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
            {materials.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}
          </select>
        </div>
      )}

      {error && (
        <div className="data-error" role="alert">
          <div>
            <strong>We could not load the learning content.</strong>
            <p>{error} Check that the backend is running, the database is configured, and the migration and seed have been applied.</p>
          </div>
          <button className="button button-secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>Try again</button>
        </div>
      )}

      {!listLoading && !error && materials.length === 0 && (
        <div className="panel data-message">
          No learning materials are available yet. Run the database migration and seed commands, then try again.
        </div>
      )}

      {detailLoading && (
        <div className="panel data-message" role="status" aria-live="polite">
          <span className="loading-indicator" aria-hidden="true" /> Loading lesson and exercises…
        </div>
      )}

      {!detailLoading && material && (
        <>
          <article className="panel lesson-panel" aria-labelledby="lesson-title">
            <div className="lesson-meta">{material.category} · {material.reading_minutes} minute read</div>
            <h2 id="lesson-title">
              {renderSegmentText('title')}
            </h2>
            <p className="lesson-lead">{renderSegmentText('intro')}</p>

            {readAloudEnabled ? (
              <SpeechControls
                segments={readingSegments}
                speechRate={readingPreferences.speechRate || 1}
                onHighlight={setActiveSegmentIndex}
              />
            ) : (
              <p className="preference-hint">Read-aloud controls are hidden by your current preference. Turn them on in Accessibility settings if you would like to use them.</p>
            )}

            <div className="lesson-body">
              {content.map((section, index) => (
                <section className="lesson-section" key={`${section.heading}-${index}`}>
                  <h3>{renderSegmentText('heading', index)}</h3>
                  <p>{renderSegmentText('body', index)}</p>
                </section>
              ))}
            </div>

            <details className="transcript-details">
              <summary>
                <span>Read lesson transcript</span>
                <span className="transcript-caption">Text transcript provided for this lesson</span>
              </summary>
              <div className="transcript-content">
                <p className="transcript-label">Transcript</p>
                <p>{material.transcript}</p>
              </div>
            </details>
          </article>
          <ComprehensionCheck exercises={exercises} />
          <p className="hearing-note"><span aria-hidden="true">✓</span> Lesson instructions and feedback are shown in text; no audio cue is required.</p>
        </>
      )}
    </section>
  );
}
