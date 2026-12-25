import React from 'react';
import { getRoomThemeBgClass, getRoomVelvetLayers } from '../shared/decorations';
import { handleImageFallbackError, getRoomCoverFallback } from '../shared/r2Media';

interface RoomThemeBackdropProps {
  themeId?: string;
  customBgUrl?: string | null;
  coverUrl?: string | null;
  preview?: boolean;
  className?: string;
}

export const RoomThemeBackdrop: React.FC<RoomThemeBackdropProps> = ({
  themeId,
  customBgUrl,
  coverUrl,
  preview = false,
  className = '',
}) => {
  const velvet = getRoomVelvetLayers(themeId);
  const effectiveBgUrl = customBgUrl || coverUrl;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${getRoomThemeBgClass(themeId)} ${className}`}
    >
      {velvet && (
        <>
          <div
            className={`${preview ? '' : 'velvet-drift-a '}absolute -inset-1/3`}
            style={{ backgroundImage: velvet.primaryOrb }}
          />
          <div
            className={`${preview ? '' : 'velvet-drift-b '}absolute -inset-1/3`}
            style={{ backgroundImage: velvet.secondaryOrb }}
          />
          <div
            className={`${preview ? 'opacity-20 ' : 'velvet-sheen '}absolute inset-0`}
            style={{ backgroundImage: velvet.sheenGradient }}
          />
        </>
      )}

      {effectiveBgUrl && (
        <>
          <img
            src={effectiveBgUrl}
            alt=""
            loading={preview ? 'lazy' : 'eager'}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => handleImageFallbackError(e, getRoomCoverFallback(themeId))}
            className={`absolute inset-0 w-full h-full object-cover ${preview ? 'opacity-75' : 'opacity-55'}`}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/35 to-black/75" />
        </>
      )}
    </div>
  );
};
