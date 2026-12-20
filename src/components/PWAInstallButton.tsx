import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';
import { Button, Modal } from './ui/Primitives';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOS, setShowIOS] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <Button
        aria-label="Install app"
        variant="secondary"
        size="sm"
        onClick={() =>
          void install().then((ok) => {
            if (!ok) setShowIOS(true);
          })
        }
      >
        <Download className="w-3.5 h-3.5" />
        {!compact && 'Install App'}
      </Button>
    );
  }

  {
    return (
      <>
        <Button aria-label="Install app" variant="secondary" size="sm" onClick={() => setShowIOS(true)}>
          <Download className="w-3.5 h-3.5" />
          {!compact && 'Install App'}
        </Button>
        <Modal
          open={showIOS}
          onClose={() => setShowIOS(false)}
          title="Install Veylopic Studio"
          maxWidth="max-w-sm"
        >
          {isIOS ? (
            <ol className="space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal pl-5">
              <li>Tap the Share button in Safari&apos;s toolbar.</li>
              <li>Scroll down and tap Add to Home Screen.</li>
              <li>Launch Veylopic Studio from your home screen to connect to your self-hosted server.</li>
            </ol>
          ) : (
            <p>
              Open this site in Chrome or Edge over HTTPS or on localhost. In the browser menu, choose Install
              app or Add to Home screen if available. On a laptop, also check the address bar for the install
              icon.
            </p>
          )}
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Installation adds a client for your own server. Keep the server running and use private HTTPS for phone access.
          </p>
        </Modal>
      </>
    );
  }
};
