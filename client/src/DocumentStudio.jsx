import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { uploadDocument } from './api.js';

const SPEECH_RATES = [0.75, 1, 1.25, 1.5, 2];
const SPEECH_BOUNDARY_TIMEOUT_MS = 3000;
const SPEECH_UNSUPPORTED_MESSAGE = 'Read aloud is not supported in this browser. The extracted text remains available.';
const SPEECH_START_ERROR_MESSAGE = 'The browser could not start reading aloud. The extracted text remains available.';
const SPEECH_READ_ERROR_MESSAGE = 'The browser could not read the document aloud. The extracted text remains available.';
const SPEECH_STOP_ERROR_MESSAGE = 'The browser could not stop reading aloud. You may need to stop speech using your browser controls.';

function splitDocumentText(text) {
  const source = String(text || '');
  const paragraphs = [];
  const separator = /(?:\r\n?|\n)[ \t]*(?:(?:\r\n?|\n)[ \t]*)+/g;
  let start = 0;
  let match = separator.exec(source);

  while (match) {
    const rawParagraph = source.slice(start, match.index);
    const leadingWhitespace = rawParagraph.search(/\S/);
    if (leadingWhitespace >= 0) {
      const paragraphText = rawParagraph.trim();
      const paragraphStart = start + leadingWhitespace;
      paragraphs.push({
        text: paragraphText,
        start: paragraphStart,
        end: paragraphStart + paragraphText.length,
      });
    }
    start = match.index + match[0].length;
    match = separator.exec(source);
  }

  const rawParagraph = source.slice(start);
  const leadingWhitespace = rawParagraph.search(/\S/);
  if (leadingWhitespace >= 0) {
    const paragraphText = rawParagraph.trim();
    const paragraphStart = start + leadingWhitespace;
    paragraphs.push({
      text: paragraphText,
      start: paragraphStart,
      end: paragraphStart + paragraphText.length,
    });
  }

  return paragraphs;
}

function splitIntoSentences(text) {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'sentence' });
    return Array.from(segmenter.segment(text), ({ segment, index }) => {
      const leadingWhitespace = segment.search(/\S/);
      if (leadingWhitespace < 0) return null;
      const sentenceText = segment.trim();
      const sentenceStart = index + leadingWhitespace;
      return { text: sentenceText, start: sentenceStart, end: sentenceStart + sentenceText.length };
    }).filter(Boolean);
  }

  const sentences = [];
  const sentencePattern = /[^.!?]+[.!?]+|[^.!?]+$/g;
  let match = sentencePattern.exec(text);
  while (match) {
    const leadingWhitespace = match[0].search(/\S/);
    if (leadingWhitespace >= 0) {
      const sentenceText = match[0].trim();
      const sentenceStart = match.index + leadingWhitespace;
      sentences.push({
        text: sentenceText,
        start: sentenceStart,
        end: sentenceStart + sentenceText.length,
      });
    }
    match = sentencePattern.exec(text);
  }
  return sentences;
}

function findSentenceIndex(sentences, charIndex) {
  let sentenceIndex = 0;
  for (let index = 1; index < sentences.length; index += 1) {
    if (sentences[index].start > charIndex) break;
    sentenceIndex = index;
  }
  return sentenceIndex;
}

function renderParagraphSentences(paragraph, indexedSentences, currentSentenceIndex, highlightCurrentSentence, currentSentenceRef) {
  const parts = [];
  let cursor = 0;

  indexedSentences.forEach(({ sentence, index }) => {
    const sentenceStart = Math.max(sentence.start, paragraph.start) - paragraph.start;
    const sentenceEnd = Math.min(sentence.end, paragraph.end) - paragraph.start;
    if (sentenceStart < cursor || sentenceEnd <= sentenceStart) return;

    if (sentenceStart > cursor) parts.push(paragraph.text.slice(cursor, sentenceStart));
    const isCurrent = highlightCurrentSentence && index === currentSentenceIndex;
    const isCurrentSentenceStart = isCurrent && sentence.start >= paragraph.start;
    parts.push(
      <span
        key={sentence.start}
        className={isCurrent ? 'studio-current-sentence' : undefined}
        aria-current={isCurrentSentenceStart ? 'location' : undefined}
        ref={isCurrentSentenceStart ? currentSentenceRef : undefined}
      >
        {paragraph.text.slice(sentenceStart, sentenceEnd)}
      </span>
    );
    cursor = sentenceEnd;
  });

  parts.push(paragraph.text.slice(cursor));
  return parts;
}

function getReadingPosition(text, charIndex) {
  if (charIndex >= text.length) return 'End of document';

  let wordStart = charIndex;
  while (wordStart < text.length && /\s/.test(text[wordStart])) wordStart += 1;
  if (wordStart >= text.length) return 'End of document';

  let wordEnd = wordStart;
  while (wordEnd < text.length && !/\s/.test(text[wordEnd])) wordEnd += 1;
  return `"${text.slice(wordStart, wordEnd)}" (character ${wordStart + 1} of ${text.length})`;
}

export default function DocumentStudio({ readingPreferences = {}, readAloudEnabled = true }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('Choose a PDF or TXT document to begin.');
  const [speechMessage, setSpeechMessage] = useState('');
  const [speechMessageIsError, setSpeechMessageIsError] = useState(false);
  const [documentResult, setDocumentResult] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [speechStatus, setSpeechStatus] = useState('stopped');
  const [speechRate, setSpeechRate] = useState(() => (
    SPEECH_RATES.includes(readingPreferences.speechRate) ? readingPreferences.speechRate : 1
  ));
  const [speechProgress, setSpeechProgress] = useState(0);
  const [speechProgressState, setSpeechProgressState] = useState('idle');
  const [speechPosition, setSpeechPosition] = useState(null);
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState(0);
  const fileInputRef = useRef(null);
  const selectDocumentButtonRef = useRef(null);
  const playButtonRef = useRef(null);
  const pauseButtonRef = useRef(null);
  const resumeButtonRef = useRef(null);
  const stopButtonRef = useRef(null);
  const previousSentenceButtonRef = useRef(null);
  const nextSentenceButtonRef = useRef(null);
  const currentSentenceRef = useRef(null);
  const utteranceRef = useRef(null);
  const uploadRequestRef = useRef(0);
  const focusSelectDocumentAfterRemoveRef = useRef(false);
  const pendingSpeechFocusTransitionRef = useRef(null);
  const pendingSentenceFocusTransitionRef = useRef(null);
  const boundaryTimeoutRef = useRef(null);
  const speechPausedRef = useRef(false);
  const speechStartSentenceIndexRef = useRef(0);
  const speechBoundaryRef = useRef({ lastCharIndex: -1, received: false, unavailable: false, invalid: false });

  const synthesis = typeof window !== 'undefined' ? window.speechSynthesis : null;
  const supported = Boolean(synthesis)
    && typeof window.SpeechSynthesisUtterance === 'function'
    && typeof synthesis.speak === 'function'
    && typeof synthesis.cancel === 'function';
  const pauseResumeSupported = supported
    && typeof synthesis.pause === 'function'
    && typeof synthesis.resume === 'function';

  function updateSpeechStatus(nextStatus, sourceRefs, targetRef) {
    const activeElement = document.activeElement;
    const activeSource = sourceRefs.find((buttonRef) => buttonRef.current === activeElement);
    if (activeSource) {
      pendingSpeechFocusTransitionRef.current = { from: activeElement, to: targetRef };
    }
    setSpeechStatus(nextStatus);
  }

  function updateCurrentSentenceIndex(sentenceIndex) {
    const activeElement = document.activeElement;
    if (activeElement === previousSentenceButtonRef.current && sentenceIndex <= 0) {
      pendingSentenceFocusTransitionRef.current = {
        from: activeElement,
        to: nextSentenceButtonRef,
      };
    } else if (activeElement === nextSentenceButtonRef.current && sentenceIndex >= sentences.length - 1) {
      pendingSentenceFocusTransitionRef.current = {
        from: activeElement,
        to: previousSentenceButtonRef,
      };
    }
    setCurrentSentenceIndex(sentenceIndex);
  }

  useLayoutEffect(() => {
    const transition = pendingSpeechFocusTransitionRef.current;
    if (!transition) return;
    pendingSpeechFocusTransitionRef.current = null;
    if (document.activeElement === transition.from || document.activeElement === document.body) {
      transition.to.current?.focus();
    }
  }, [speechStatus]);

  function updateSpeechMessage(text, isError = false) {
    setSpeechMessage(text);
    setSpeechMessageIsError(isError);
  }

  useEffect(() => () => {
    utteranceRef.current = null;
    window.clearTimeout(boundaryTimeoutRef.current);
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch (error) {
        console.error('Unable to cancel speech synthesis during cleanup.', error);
      }
    }
  }, [supported]);

  useEffect(() => {
    if (readAloudEnabled) return;
    utteranceRef.current = null;
    window.clearTimeout(boundaryTimeoutRef.current);
    boundaryTimeoutRef.current = null;
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        updateSpeechMessage(SPEECH_STOP_ERROR_MESSAGE, true);
      }
    }
    setSpeechStatus('stopped');
    setSpeechProgress(0);
    setSpeechProgressState('idle');
    setSpeechPosition(null);
  }, [readAloudEnabled, supported]);

  useEffect(() => {
    if (!focusSelectDocumentAfterRemoveRef.current) return;
    focusSelectDocumentAfterRemoveRef.current = false;
    selectDocumentButtonRef.current?.focus();
  }, [selectedFile, documentResult, status]);

  useLayoutEffect(() => {
    const transition = pendingSentenceFocusTransitionRef.current;
    if (!transition) return;
    pendingSentenceFocusTransitionRef.current = null;
    if (document.activeElement === transition.from || document.activeElement === document.body) {
      transition.to.current?.focus();
    }
  }, [currentSentenceIndex]);

  function selectFile(file) {
    if (!file || status === 'uploading') return;

    const speechStopped = stopReadAloud();
    if (speechStopped) updateSpeechMessage('');
    const extension = file.name.toLowerCase().split('.').pop();
    if (extension !== 'pdf' && extension !== 'txt') {
      setStatus('error');
      setMessage('Only PDF and TXT documents are supported.');
      setSelectedFile(null);
      setDocumentResult(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setStatus('error');
      setMessage('The document exceeds the 10 MB upload limit.');
      setSelectedFile(null);
      setDocumentResult(null);
      return;
    }

    setSelectedFile(file);
    setDocumentResult(null);
    updateCurrentSentenceIndex(0);
    speechStartSentenceIndexRef.current = 0;
    setProgress(0);
    setStatus('selected');
    setMessage(`${file.name} is ready to upload.`);
  }

  async function handleUpload() {
    if (status === 'uploading') return;
    if (!selectedFile) {
      setStatus('error');
      setMessage('Choose a PDF or TXT document first.');
      return;
    }

    setStatus('uploading');
    setProgress(0);
    setMessage('Uploading your document…');
    const requestId = uploadRequestRef.current + 1;
    uploadRequestRef.current = requestId;

    try {
      const result = await uploadDocument(selectedFile, (uploadProgress) => {
        if (uploadRequestRef.current === requestId) setProgress(uploadProgress);
      });
      if (uploadRequestRef.current !== requestId) return;
      setDocumentResult(result.document);
      updateCurrentSentenceIndex(0);
      speechStartSentenceIndexRef.current = 0;
      setStatus('ready');
      setProgress(100);
      setMessage('Document processed successfully.');
    } catch (error) {
      if (uploadRequestRef.current !== requestId) return;
      setStatus('error');
      setProgress(0);
      setMessage(error.status
        ? error.message
        : 'The document could not be uploaded or processed.');
    }
  }

  function removeDocument() {
    focusSelectDocumentAfterRemoveRef.current = true;
    uploadRequestRef.current += 1;
    const speechStopped = stopReadAloud();
    setSelectedFile(null);
    setDocumentResult(null);
    setCurrentSentenceIndex(0);
    speechStartSentenceIndexRef.current = 0;
    setProgress(0);
    setStatus('idle');
    setMessage('Choose a PDF or TXT document to begin.');
    if (speechStopped) updateSpeechMessage('');
  }

  function monitorSpeechBoundaryEvents(utterance) {
    window.clearTimeout(boundaryTimeoutRef.current);
    boundaryTimeoutRef.current = window.setTimeout(() => {
      if (utteranceRef.current !== utterance
        || speechBoundaryRef.current.received
        || speechPausedRef.current) return;
      speechBoundaryRef.current.unavailable = true;
      setSpeechProgressState('unavailable');
    }, SPEECH_BOUNDARY_TIMEOUT_MS);
  }

  function startReadAloud() {
    if (!documentResult?.extractedText) return;

    if (speechStatus === 'paused') {
      resumeReadAloud();
      return;
    }

    if (!supported) {
      updateSpeechMessage(SPEECH_UNSUPPORTED_MESSAGE, true);
      return;
    }

    updateSpeechMessage('');
    setSpeechProgress(0);
    setSpeechProgressState('waiting');
    setSpeechPosition(null);
    speechPausedRef.current = false;
    speechBoundaryRef.current = { lastCharIndex: -1, received: false, unavailable: false, invalid: false };
    speechStartSentenceIndexRef.current = currentSentenceIndex;
    const startOffset = sentences[currentSentenceIndex]?.start || 0;
    const utteranceText = documentResult.extractedText.slice(startOffset);
    let utterance;
    utteranceRef.current = null;
    try {
      window.speechSynthesis.cancel();
      utterance = new window.SpeechSynthesisUtterance(utteranceText);
    } catch {
      window.clearTimeout(boundaryTimeoutRef.current);
      boundaryTimeoutRef.current = null;
      setSpeechStatus('stopped');
      setSpeechProgress(0);
      setSpeechProgressState('idle');
      setSpeechPosition(null);
      updateSpeechMessage(SPEECH_START_ERROR_MESSAGE, true);
      return;
    }

    utterance.rate = speechRate;
    utteranceRef.current = utterance;

    utterance.onstart = () => {
      if (utteranceRef.current !== utterance) return;
      updateSpeechStatus('speaking', [playButtonRef], pauseButtonRef);
      if (!speechBoundaryRef.current.received) monitorSpeechBoundaryEvents(utterance);
    };
    utterance.onboundary = (event) => {
      if (utteranceRef.current !== utterance || speechPausedRef.current) return;
      const { charIndex } = event;
      const boundary = speechBoundaryRef.current;
      if (boundary.invalid) return;
      if (!Number.isInteger(charIndex)
        || charIndex < 0
        || charIndex > utteranceText.length
        || charIndex < boundary.lastCharIndex) {
        boundary.unavailable = true;
        boundary.invalid = true;
        window.clearTimeout(boundaryTimeoutRef.current);
        boundaryTimeoutRef.current = null;
        updateCurrentSentenceIndex(speechStartSentenceIndexRef.current);
        setSpeechProgressState('unavailable');
        return;
      }

      boundary.lastCharIndex = charIndex;
      boundary.received = true;
      boundary.unavailable = false;
      const absoluteCharIndex = startOffset + charIndex;
      window.clearTimeout(boundaryTimeoutRef.current);
      boundaryTimeoutRef.current = null;
      setSpeechPosition(absoluteCharIndex);
      setSpeechProgress(Math.floor((absoluteCharIndex / documentResult.extractedText.length) * 100));
      updateCurrentSentenceIndex(findSentenceIndex(sentences, absoluteCharIndex));
      setSpeechProgressState('available');
    };
    utterance.onend = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      window.clearTimeout(boundaryTimeoutRef.current);
      boundaryTimeoutRef.current = null;
      speechPausedRef.current = false;
      setSpeechProgress(100);
      setSpeechPosition(documentResult.extractedText.length);
      if (speechBoundaryRef.current.received
        && !speechBoundaryRef.current.unavailable
        && sentences.length > 0) {
        updateCurrentSentenceIndex(sentences.length - 1);
      } else {
        updateCurrentSentenceIndex(speechStartSentenceIndexRef.current);
      }
      setSpeechProgressState(
        speechBoundaryRef.current.received && !speechBoundaryRef.current.unavailable
          ? 'complete'
          : 'complete-without-boundaries'
      );
      updateSpeechStatus('finished', [pauseButtonRef, stopButtonRef], playButtonRef);
    };
    utterance.onerror = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      window.clearTimeout(boundaryTimeoutRef.current);
      boundaryTimeoutRef.current = null;
      speechPausedRef.current = false;
      updateSpeechStatus('stopped', [pauseButtonRef, resumeButtonRef, stopButtonRef], playButtonRef);
      if (!speechBoundaryRef.current.received || speechBoundaryRef.current.unavailable) {
        updateCurrentSentenceIndex(speechStartSentenceIndexRef.current);
      }
      setSpeechProgressState(
        speechBoundaryRef.current.received && !speechBoundaryRef.current.unavailable
          ? 'available'
          : 'unavailable'
      );
      updateSpeechMessage(SPEECH_READ_ERROR_MESSAGE, true);
    };

    try {
      window.speechSynthesis.speak(utterance);
    } catch {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      window.clearTimeout(boundaryTimeoutRef.current);
      boundaryTimeoutRef.current = null;
      speechPausedRef.current = false;
      setSpeechStatus('stopped');
      setSpeechProgress(0);
      setSpeechProgressState('idle');
      setSpeechPosition(null);
      updateSpeechMessage(SPEECH_START_ERROR_MESSAGE, true);
    }
  }

  function navigateToSentence(sentenceIndex) {
    if (sentenceIndex < 0 || sentenceIndex >= sentences.length) return;
    const speechWasActive = speechStatus === 'speaking' || speechStatus === 'paused';
    const speechStopped = stopReadAloud();
    if (speechStopped) {
      updateSpeechMessage(speechWasActive
        ? 'Read aloud stopped. Press Play to read from the selected sentence.'
        : '');
    }
    updateCurrentSentenceIndex(sentenceIndex);
  }

  function pauseReadAloud() {
    if (pauseResumeSupported && speechStatus === 'speaking') {
      try {
        window.speechSynthesis.pause();
        speechPausedRef.current = true;
        window.clearTimeout(boundaryTimeoutRef.current);
        boundaryTimeoutRef.current = null;
        updateSpeechStatus('paused', [pauseButtonRef], resumeButtonRef);
        updateSpeechMessage('');
      } catch {
        updateSpeechMessage('The browser could not pause reading aloud. You can try again or stop reading.', true);
      }
    }
  }

  function resumeReadAloud() {
    if (pauseResumeSupported && speechStatus === 'paused') {
      try {
        window.speechSynthesis.resume();
        speechPausedRef.current = false;
        if (!speechBoundaryRef.current.received) {
          const utterance = utteranceRef.current;
          if (utterance) monitorSpeechBoundaryEvents(utterance);
        }
        updateSpeechStatus('speaking', [playButtonRef, resumeButtonRef], pauseButtonRef);
        updateSpeechMessage('');
      } catch {
        updateSpeechMessage('The browser could not resume reading aloud. You can try again or stop reading.', true);
      }
    }
  }

  function stopReadAloud() {
    const previousSpeechStatus = speechStatus;
    if ((speechStatus === 'speaking' || speechStatus === 'paused')
      && (!speechBoundaryRef.current.received || speechBoundaryRef.current.unavailable)) {
      updateCurrentSentenceIndex(speechStartSentenceIndexRef.current);
    }
    utteranceRef.current = null;
    window.clearTimeout(boundaryTimeoutRef.current);
    boundaryTimeoutRef.current = null;
    speechPausedRef.current = false;
    speechBoundaryRef.current = { lastCharIndex: -1, received: false, unavailable: false, invalid: false };
    let speechStopped = true;
    if (supported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        speechStopped = false;
        updateSpeechMessage(SPEECH_STOP_ERROR_MESSAGE, true);
      }
    }
    updateSpeechStatus(
      speechStopped ? 'stopped' : previousSpeechStatus,
      [pauseButtonRef, resumeButtonRef, stopButtonRef],
      playButtonRef
    );
    setSpeechProgress(0);
    setSpeechProgressState(speechStopped ? 'idle' : 'unavailable');
    setSpeechPosition(null);
    if (speechStopped) updateSpeechMessage('');
    return speechStopped;
  }

  function downloadText() {
    if (!documentResult?.extractedText) return;

    const baseName = (documentResult.filename || 'document')
      .replace(/\.[^.]+$/, '')
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'document';
    const blob = new Blob([documentResult.extractedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${baseName}-accessible.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const { paragraphs, sentences, paragraphSentences } = useMemo(() => {
    const extractedText = documentResult?.extractedText || '';
    const documentParagraphs = splitDocumentText(extractedText);
    const documentSentences = splitIntoSentences(extractedText);
    const documentParagraphSentences = documentParagraphs.map(() => []);
    let activeParagraphIndex = 0;
    documentSentences.forEach((sentence, index) => {
      while (activeParagraphIndex < documentParagraphs.length
        && documentParagraphs[activeParagraphIndex].end <= sentence.start) {
        activeParagraphIndex += 1;
      }
      let overlappingParagraphIndex = activeParagraphIndex;
      while (overlappingParagraphIndex < documentParagraphs.length
        && documentParagraphs[overlappingParagraphIndex].start < sentence.end) {
        documentParagraphSentences[overlappingParagraphIndex].push({ sentence, index });
        overlappingParagraphIndex += 1;
      }
    });

    return {
      paragraphs: documentParagraphs,
      sentences: documentSentences,
      paragraphSentences: documentParagraphSentences,
    };
  }, [documentResult?.extractedText]);
  const highlightCurrentSentence = speechProgressState === 'idle'
    || ['available', 'complete'].includes(speechProgressState);
  const showSpeechProgress = ['idle', 'available', 'complete', 'complete-without-boundaries'].includes(speechProgressState);
  const readingPosition = speechPosition === null || !documentResult?.extractedText
    ? null
    : getReadingPosition(documentResult.extractedText, speechPosition);
  const visibleSpeechStatus = {
    speaking: 'Reading',
    paused: 'Paused',
    finished: 'Finished',
  }[speechStatus];

  useEffect(() => {
    if (!['speaking', 'paused'].includes(speechStatus) || speechProgressState !== 'available') return;

    const currentSentence = currentSentenceRef.current;
    if (!currentSentence || typeof currentSentence.scrollIntoView !== 'function') return;

    const { top, bottom } = currentSentence.getBoundingClientRect();
    if (top >= 0 && bottom <= window.innerHeight) return;

    const prefersReducedMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    currentSentence.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'center',
      inline: 'nearest',
    });
  }, [currentSentenceIndex, speechProgressState, speechStatus]);

  return (
    <section className="page-content studio-page" aria-labelledby="studio-heading">
      <div className="studio-header">
        <div>
          <p className="eyebrow">Document tools</p>
          <h1 id="studio-heading" tabIndex="-1">Document Accessibility Studio</h1>
          <p className="page-intro">Upload a PDF or TXT document and receive a clean, readable text view.</p>
        </div>
        {documentResult && (
          <button className="button button-secondary" type="button" onClick={downloadText}>
            Download text
          </button>
        )}
      </div>

      <div className="studio-layout">
        <section className="panel studio-upload-panel" aria-labelledby="upload-heading">
          <div className="studio-panel-heading">
            <div>
              <p className="eyebrow">Source document</p>
              <h2 id="upload-heading">Upload a document</h2>
            </div>
            <span className="studio-format-badge">PDF / TXT</span>
          </div>

          <div
            className={`studio-dropzone${dragActive ? ' drag-active' : ''}`}
            aria-describedby="studio-upload-instructions"
            onDragEnter={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              event.preventDefault();
              setDragActive(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              selectFile(event.dataTransfer.files?.[0]);
            }}
          >
            <span className="studio-upload-icon" aria-hidden="true">Aa</span>
            <strong>Choose a document</strong>
            <p id="studio-upload-instructions">PDF or TXT, up to 10 MB</p>
            <button ref={selectDocumentButtonRef} className="button button-primary" type="button" onClick={() => fileInputRef.current?.click()} disabled={status === 'uploading'}>
              Select document
            </button>
            <input
              ref={fileInputRef}
              className="sr-only"
              type="file"
              tabIndex={-1}
              accept=".pdf,.txt,application/pdf,text/plain"
              aria-label="Choose a PDF or TXT document"
              aria-describedby="studio-upload-instructions"
              onChange={(event) => {
                selectFile(event.target.files?.[0]);
                event.target.value = '';
              }}
              disabled={status === 'uploading'}
            />
          </div>

          {selectedFile && (
            <div className="selected-document" role="group" aria-label="Selected document information and actions">
              <dl className="selected-document-details">
                <div>
                  <dt>Filename</dt>
                  <dd title={selectedFile.name}>{selectedFile.name}</dd>
                </div>
                <div>
                  <dt>File type</dt>
                  <dd>{selectedFile.name.toLowerCase().endsWith('.pdf') ? 'PDF' : 'TXT'}</dd>
                </div>
                <div>
                  <dt>File size</dt>
                  <dd>
                    {selectedFile.size >= 1024 * 1024
                      ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`
                      : `${Math.ceil(selectedFile.size / 1024)} KB`}
                  </dd>
                </div>
              </dl>
              <div className="selected-document-actions">
                <button className="button button-primary" type="button" onClick={handleUpload} aria-disabled={status === 'uploading'}>
                  {status === 'uploading' ? 'Processing…' : 'Upload and extract'}
                </button>
                <button className="button button-secondary" type="button" onClick={removeDocument}>
                  Remove document
                </button>
              </div>
            </div>
          )}

          {(status === 'uploading' || progress > 0) && (
            <div className="studio-progress" role="progressbar" aria-label="Document upload progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
              <span style={{ width: `${progress}%` }} />
            </div>
          )}

          <p className={`studio-status ${status}`} role={status === 'error' ? 'alert' : 'status'} aria-live={status === 'error' ? 'assertive' : 'polite'}>
            {message}
          </p>
        </section>

        <section className="panel studio-reader" aria-labelledby="document-heading">
          <div className="studio-reader-header">
            <div>
              <p className="eyebrow">Extracted text</p>
              <h2 id="document-heading">{documentResult?.filename || 'Document preview'}</h2>
            </div>
            {documentResult && readAloudEnabled && (
              <div className="document-read-controls">
                <button
                  ref={playButtonRef}
                  className="button button-primary"
                  type="button"
                  onClick={startReadAloud}
                  aria-label={speechStatus === 'paused' ? 'Play from the paused position' : 'Play from the selected sentence'}
                  disabled={speechStatus === 'speaking'}
                >
                  Play
                </button>
                <button ref={pauseButtonRef} className="button button-secondary" type="button" onClick={() => {
                  pauseReadAloud();
                }} disabled={!pauseResumeSupported || speechStatus !== 'speaking'}>
                  Pause
                </button>
                <button ref={resumeButtonRef} className="button button-secondary" type="button" onClick={resumeReadAloud} disabled={!pauseResumeSupported || speechStatus !== 'paused'}>
                  Resume
                </button>
                <button ref={stopButtonRef} className="button button-secondary" type="button" onClick={stopReadAloud} disabled={speechStatus !== 'speaking' && speechStatus !== 'paused'}>
                  Stop
                </button>
                <label className="document-speed-control">
                  <span>Speed</span>
                  <select
                    aria-label="Read-aloud speed"
                    value={speechRate}
                    onChange={(event) => setSpeechRate(Number(event.target.value))}
                  >
                    {SPEECH_RATES.map((rate) => (
                      <option key={rate} value={rate}>{rate}x</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
          {documentResult && sentences.length > 0 && (
            <div className="studio-sentence-navigation" role="group" aria-label="Sentence navigation">
              <button
                ref={previousSentenceButtonRef}
                className="button button-secondary"
                type="button"
                onClick={() => navigateToSentence(currentSentenceIndex - 1)}
                disabled={currentSentenceIndex <= 0}
              >
                Previous sentence
              </button>
              <p className="studio-sentence-position" role="status" aria-live="polite" aria-atomic="true">
                Sentence {currentSentenceIndex + 1} of {sentences.length}
              </p>
              <button
                ref={nextSentenceButtonRef}
                className="button button-secondary"
                type="button"
                onClick={() => navigateToSentence(currentSentenceIndex + 1)}
                disabled={currentSentenceIndex >= sentences.length - 1}
              >
                Next sentence
              </button>
            </div>
          )}
          {visibleSpeechStatus && documentResult && readAloudEnabled && supported && (
            <p className="studio-speech-status" role="status" aria-live="polite">
              {visibleSpeechStatus}
            </p>
          )}
          {documentResult && readAloudEnabled && supported && (
            <div className="studio-reading-progress">
              {showSpeechProgress && (
                <div className="studio-reading-progress-heading">
                  <span>Reading progress</span>
                  <strong>{speechProgress}%</strong>
                </div>
              )}
              {showSpeechProgress && (
                <div
                  className="studio-reading-progress-track"
                  role="progressbar"
                  aria-label="Document reading progress"
                  aria-valuemin="0"
                  aria-valuemax="100"
                  aria-valuenow={speechProgress}
                  aria-valuetext={`${speechProgress}% of document read${readingPosition ? `; ${readingPosition}` : ''}`}
                >
                  <span style={{ width: `${speechProgress}%` }} />
                </div>
              )}
              {readingPosition && ['available', 'complete'].includes(speechProgressState) && (
                <p className="studio-reading-position">Current position: {readingPosition}</p>
              )}
              {speechProgressState === 'waiting' && (
                <p role="status">Waiting for accurate progress data from your browser…</p>
              )}
              {speechProgressState === 'unavailable' && (
                <p role="status">Accurate reading progress is unavailable because this browser does not provide reliable speech boundary events.</p>
              )}
              {speechProgressState === 'complete-without-boundaries' && (
                <p role="status">Document reading is complete. Live progress was unavailable because this browser did not provide reliable speech boundary events.</p>
              )}
            </div>
          )}
          {documentResult && !readAloudEnabled && (
            <p className="studio-preference-note">Read-aloud controls are hidden by your current preference. Turn them on in Accessibility settings to use them.</p>
          )}
          {documentResult && readAloudEnabled && !supported && (
            <p className="studio-preference-note" role="status">Read aloud is not supported in this browser. The extracted text remains available.</p>
          )}
          {documentResult && readAloudEnabled && supported && !pauseResumeSupported && (
            <p className="studio-preference-note" role="status">Pause and resume are not supported in this browser. You can stop and restart reading.</p>
          )}
          {speechMessage && (readAloudEnabled || speechMessageIsError) && (
            <p
              className={`studio-preference-note${speechMessageIsError ? ' studio-speech-error' : ''}`}
              role={speechMessageIsError ? 'alert' : 'status'}
              aria-live={speechMessageIsError ? 'assertive' : 'polite'}
            >
              {speechMessage}
            </p>
          )}

          {documentResult ? (
            <article className="studio-document-content">
              {paragraphs.length > 0
                ? paragraphs.map((paragraph, index) => (
                  <p key={`${index}-${paragraph.text.slice(0, 20)}`}>
                    {renderParagraphSentences(
                      paragraph,
                      paragraphSentences[index],
                      currentSentenceIndex,
                      highlightCurrentSentence,
                      currentSentenceRef
                    )}
                  </p>
                ))
                : <p>No readable text was extracted.</p>}
            </article>
          ) : (
            <div className="studio-empty-state">
              <span aria-hidden="true">Aa</span>
              <h3>No document loaded</h3>
              <p>Upload a PDF or TXT file to create an accessible text view.</p>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
