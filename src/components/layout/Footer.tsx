type FooterProps = {
  checked: string;
  /** replaces the standard note on sources */
  note?: string;
};

export function Footer({ checked, note }: FooterProps) {
  return (
    <footer className="foot">
      {note ? (
        <p>
          {note} Checked on {checked}.
        </p>
      ) : (
        <p>
          Questions researched from public sources (RBI, PIB, government releases and news) and fact-checked on {checked}. Current
          affairs move fast; confirm anything surprising against the latest RBI or PIB release.
        </p>
      )}
      <p>Your answers and mock history stay in this browser under your username. Nothing is sent anywhere.</p>
    </footer>
  );
}
