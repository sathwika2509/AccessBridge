import { useEffect, useRef, useState } from 'react';
import { uploadDocument } from './api.js';

function splitDocumentText(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

export default function DocumentStudio({ readingPreferences = {} }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('idle');
  const [message, setMessage] = useState('Choose a PDF or TXT document to begin.');
  const [documentResult, setDocumentResult] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [speechStatus, setSpeechStatus] = useState('stopped');
  const fileInputRef = useRef(null);
  const utteranceRef = useRef(null);

  const supported = typeof window !== 'undefined'
    && 'speechSynthesis' in window
    && 'SpeechSynthesisUtterance' in window;

  useEffect(() => () => {
    utteranceRef.current = null;
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  function selectFile(file) {
    if (!file) return;

    const extension = file.name.toLowerCase().split('.').pop();
    if (extension !== 'pdf' && extension !== 'txt') {
      setStatus('error');
      setMessage('Only PDF and TXT documents are supported.');
      setSelectedFile(null);
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setStatus('error');
      setMessage('The document exceeds the 10 MB upload limit.');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
    setDocumentResult(null);
    setProgress(0);
    setStatus('selected');
    setMessage(`${file.name} is ready to upload.`);
  }

  async function handleUpload() {
    if (!selectedFile) {
      setStatus('error');
      setMessage('Choose a PDF or TXT document first.');
      return;
    }

    setStatus('uploading');
    setProgress(0);
    setMessage('Uploading your document…');

    try {
      const result = await uploadDocument(selectedFile, setProgress);
      setDocumentResult(result.document);
      setStatus('ready');
      setProgress(100);
      setMessage('Document processed successfully.');
    } catch (error) {
      setStatus('error');
      setProgress(0);
      setMessage(error.status
        ? error.message
        : 'The document could not be uploaded or processed.');
    }
  }

  function startReadAloud() {
    if (!documentResult?.extractedText) return;

    if (!supported) {
      setStatus('ready');
      setMessage('Read aloud is not supported in this browser. The extracted text remains available.');
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new window.SpeechSynthesisUtterance(documentResult.extractedText);
    utterance.rate = readingPreferences.speechRate || 1;
    utteranceRef.current = utterance;

    utterance.onstart = () => {
      if (utteranceRef.current === utterance) setSpeechStatus('speaking');
    };
    utterance.onend = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      setSpeechStatus('stopped');
    };
    utterance.onerror = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      setSpeechStatus('stopped');
      setMessage('The browser could not read the document aloud. The extracted text remains available.');
    };

    window.speechSynthesis.speak(utterance);
  }

  function pauseReadAloud() {
    if (supported && speechStatus === 'speaking') {
      window.speechSynthesis.pause();
      setSpeechStatus('paused');
    }
  }

  function resumeReadAloud() {
    if (supported && speechStatus === 'paused') {
      window.speechSynthesis.resume();
      setSpeechStatus('speaking');
    }
  }

  function stopReadAloud() {
    utteranceRef.current = null;
    if (supported) window.speechSynthesis.cancel();
    setSpeechStatus('stopped');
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

  const paragraphs = splitDocumentText(documentResult?.extractedText);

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
            <p>PDF or TXT, up to 10 MB</p>
            <button className="button button-primary" type="button" onClick={() => fileInputRef.current?.click()}>
              Select document
            </button>
            <input
              ref={fileInputRef}
              className="sr-only"
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              onChange={(event) => selectFile(event.target.files?.[0])}
            />
          </div>

          {selectedFile && (
            <div className="selected-document" role="status">
              <div>
                <span className="selected-document-name">{selectedFile.name}</span>
                <span className="selected-document-size">{Math.ceil(selectedFile.size / 1024)} KB</span>
              </div>
              <button className="button button-primary" type="button" onClick={handleUpload} disabled={status === 'uploading'}>
                {status === 'uploading' ? 'Processing…' : 'Upload and extract'}
              </button>
            </div>
          )}

          {(status === 'uploading' || progress > 0) && (
            <div className="studio-progress" role="progressbar" aria-label="Document upload progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
              <span style={{ width: `${progress}%` }} />
            </div>
          )}

          <p className={`studio-status ${status}`} role={status === 'error' ? 'alert' : 'status'} aria-live="polite">
            {message}
          </p>
        </section>

        <section className="panel studio-reader" aria-labelledby="document-heading">
          <div className="studio-reader-header">
            <div>
              <p className="eyebrow">Extracted text</p>
              <h2 id="document-heading">{documentResult?.filename || 'Document preview'}</h2>
            </div>
            {documentResult && (
              <div className="document-read-controls">
                <button className="button button-primary" type="button" onClick={startReadAloud} disabled={speechStatus === 'speaking' || speechStatus === 'paused'}>
                  Play
                </button>
                <button className="button button-secondary" type="button" onClick={() => {
                  if (supported && speechStatus === 'speaking') {
                    window.speechSynthesis.pause();
                    setSpeechStatus('paused');
                  }
                }} disabled={speechStatus !== 'speaking'}>
                  Pause
                </button>
                <button className="button button-secondary" type="button" onClick={() => {
                  if (supported && speechStatus === 'paused') {
                    window.speechSynthesis.resume();
                    setSpeechStatus('speaking');
                  }
                }} disabled={speechStatus !== 'paused'}>
                  Resume
                </button>
                <button className="button button-secondary" type="button" onClick={stopReadAloud} disabled={speechStatus === 'stopped'}>
                  Stop
                </button>
              </div>
            )}
          </div>

          {documentResult ? (
            <article className="studio-document-content">
              {paragraphs.length > 0
                ? paragraphs.map((paragraph, index) => <p key={`${index}-${paragraph.slice(0, 20)}`}>{paragraph}</p>)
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
