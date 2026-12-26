import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BottomSheetModal } from './BottomSheetModal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F766E] text-white font-medium hover:bg-[#0D9488] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F766E] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[40px] px-3.5 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="w-4 h-4" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#CBD7D3] bg-white text-[#11211D] font-medium hover:bg-[#EFF4F2] transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'min-h-[40px] px-3.5 py-2 text-xs' : 'min-h-[44px] px-4 py-2.5 text-sm'
          }`}
        >
          <Smartphone className="w-4 h-4 text-[#0F766E]" />
          <span>Install on Phone</span>
        </button>

        <BottomSheetModal
          open={showGuide}
          onClose={() => setShowGuide(false)}
          title="Install CarePulse"
          subtitle="Add CarePulse to your home screen for quick daily access."
        >
          <ol className="space-y-3 text-sm text-[#2A3D37] list-decimal pl-5">
            <li>
              Tap the <strong className="font-semibold text-[#11211D]">Share</strong> button in
              Safari&apos;s bottom toolbar.
            </li>
            <li>
              Scroll down and tap{' '}
              <strong className="font-semibold text-[#11211D]">Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong className="font-semibold text-[#11211D]">Add</strong> to launch CarePulse
              in full-screen app mode.
            </li>
          </ol>
        </BottomSheetModal>
      </>
    );
  }

  return null;
};
