const fontSizes = [
  { value: 'normal', label: 'Normal', detail: 'Default comfortable reading size' },
  { value: 'large', label: 'Large', detail: 'A little more room for each letter' },
  { value: 'extra-large', label: 'Extra large', detail: 'The largest text setting' },
];

const lineSpacingOptions = [
  { value: 'normal', label: 'Normal' },
  { value: 'relaxed', label: 'Relaxed' },
  { value: 'wide', label: 'Wide' },
];

const letterSpacingOptions = [
  { value: 'normal', label: 'Normal' },
  { value: 'wide', label: 'Wide' },
  { value: 'extra-wide', label: 'Extra wide' },
];

const readingWidthOptions = [
  { value: 'narrow', label: 'Narrow' },
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'wide', label: 'Wide' },
];

function ChoiceFieldset({ legend, name, options, value, onChange }) {
  return (
    <fieldset className="reading-choice-fieldset">
      <legend className="setting-label">{legend}</legend>
      <div className="reading-choice-options">
        {options.map((option) => (
          <label
            className={`reading-choice-option${value === option.value ? ' selected' : ''}`}
            key={option.value}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function SwitchRow({ id, label, description, checked, onChange }) {
  return (
    <div className="setting-row">
      <div className="setting-copy">
        <label htmlFor={id} className="setting-label">{label}</label>
        <p className="setting-description">{description}</p>
      </div>
      <button
        id={id}
        className="switch"
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
        <span className="sr-only">{checked ? 'On' : 'Off'}</span>
      </button>
    </div>
  );
}

export default function SettingsPanel({ preferences, onChange, onReset, saveMessage, isSignedIn }) {
  return (
    <section className="page-content" aria-labelledby="settings-heading">
      <div className="page-heading">
        <div>
          <p className="eyebrow">Make it work for you</p>
          <h1 id="settings-heading" tabIndex="-1">Accessibility settings</h1>
          <p className="page-intro">Choose the options that feel right. You can change them whenever you need.</p>
        </div>
        <button className="button button-secondary reset-button" type="button" onClick={onReset}>
          Reset to defaults
        </button>
      </div>

      <div className="settings-layout">
        <div className="panel settings-panel">
          <div className="panel-heading">
            <div className="icon-tile icon-tile-blue" aria-hidden="true">Aa</div>
            <div>
              <h2>Reading and display</h2>
              <p>Adjust how content looks on every page.</p>
            </div>
          </div>

          <fieldset className="font-size-fieldset">
            <legend className="setting-label">Text size</legend>
            <p className="setting-description">The whole interface scales with your choice.</p>
            <div className="font-size-options">
              {fontSizes.map((size) => (
                <label
                  className={`font-size-option${preferences.fontSize === size.value ? ' selected' : ''}`}
                  key={size.value}
                >
                  <input
                    type="radio"
                    name="font-size"
                    value={size.value}
                    checked={preferences.fontSize === size.value}
                    onChange={() => onChange('fontSize', size.value)}
                  />
                  <span className="font-preview" aria-hidden="true">Aa</span>
                  <span className="font-option-label">{size.label}</span>
                  <span className="font-option-detail">{size.detail}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="settings-divider" />
          <SwitchRow
            id="high-contrast"
            label="High contrast"
            description="Use stronger colours and clearer boundaries between elements."
            checked={preferences.highContrast}
            onChange={(value) => onChange('highContrast', value)}
          />
          <div className="settings-divider" />
          <ChoiceFieldset
            legend="Line spacing"
            name="line-spacing"
            options={lineSpacingOptions}
            value={preferences.lineSpacing}
            onChange={(value) => onChange('lineSpacing', value)}
          />
          <div className="settings-divider" />
          <ChoiceFieldset
            legend="Letter spacing"
            name="letter-spacing"
            options={letterSpacingOptions}
            value={preferences.letterSpacing}
            onChange={(value) => onChange('letterSpacing', value)}
          />
          <div className="settings-divider" />
          <ChoiceFieldset
            legend="Reading width"
            name="reading-width"
            options={readingWidthOptions}
            value={preferences.readingWidth}
            onChange={(value) => onChange('readingWidth', value)}
          />
          <div className="settings-divider" />
          <SwitchRow
            id="large-targets"
            label="Larger interaction targets"
            description="Make buttons and controls bigger and easier to select."
            checked={preferences.largeTargets}
            onChange={(value) => onChange('largeTargets', value)}
          />
        </div>

        <div className="panel settings-panel">
          <div className="panel-heading">
            <div className="icon-tile icon-tile-lavender" aria-hidden="true">☷</div>
            <div>
              <h2>How you move around</h2>
              <p>Keep navigation comfortable and predictable.</p>
            </div>
          </div>
          <SwitchRow
            id="simplified-navigation"
            label="Simplified navigation"
            description="Reduce secondary details and keep the main choices easy to find."
            checked={preferences.simplifiedNavigation}
            onChange={(value) => onChange('simplifiedNavigation', value)}
          />
          <div className="settings-divider" />
          <SwitchRow
            id="distraction-free"
            label="Distraction-free reading"
            description="Hide the sidebar and top bar while reading a lesson."
            checked={preferences.distractionFree}
            onChange={(value) => onChange('distractionFree', value)}
          />
          <div className="settings-divider" />
          <SwitchRow
            id="read-aloud"
            label="Read-aloud controls"
            description="Show browser speech controls in the learning workspace when supported."
            checked={preferences.readAloud}
            onChange={(value) => onChange('readAloud', value)}
          />
          <div className="settings-divider" />
          <div className="speech-rate-setting">
            <label htmlFor="speech-rate" className="setting-label">Read-aloud speed</label>
            <select
              id="speech-rate"
              value={preferences.speechRate}
              onChange={(event) => onChange('speechRate', Number(event.target.value))}
            >
              <option value="0.75">Slow</option>
              <option value="1">Normal</option>
              <option value="1.25">Faster</option>
              <option value="1.5">Fast</option>
            </select>
          </div>
          <div className="settings-note" role="note">
            <span className="note-icon" aria-hidden="true">i</span>
            <p>{isSignedIn
              ? 'These choices are saved to your account and restored whenever you sign in.'
              : 'These choices are saved in this browser on this device. They are not sent to a server.'}</p>
          </div>
        </div>
      </div>

      <p className="save-message" role="status" aria-live="polite">{saveMessage}</p>
    </section>
  );
}
