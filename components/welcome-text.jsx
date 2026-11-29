import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import DecryptedText from './DecryptedText';

document.querySelectorAll('#music-screen [data-decrypted-text]').forEach(container => {
  const text = container.textContent;
  const root = createRoot(container);
  flushSync(() => root.render(<DecryptedText text={text} animateOn="inViewHover" effect="scramble"
    speed={50} maxIterations={6} hoverRadius={100} loop={false}
    className="welcome-decoded" encryptedClassName="welcome-encrypted" />));
});
