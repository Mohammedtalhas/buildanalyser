import { track } from '../lib/analytics';

const FEEDBACK = `mailto:talha5189s@gmail.com?subject=${encodeURIComponent('Build Analyser feedback')}`;

export function Footer({ onPrivacy }: { onPrivacy?: () => void }) {
  return (
    <footer className="footer muted small">
      <span>Your files stay in this browser.</span>
      <a href={FEEDBACK} onClick={() => track('feedback_clicked', {})}>
        Send feedback
      </a>
      {onPrivacy && (
        <button type="button" className="link-btn" onClick={onPrivacy}>
          Analytics settings
        </button>
      )}
    </footer>
  );
}
