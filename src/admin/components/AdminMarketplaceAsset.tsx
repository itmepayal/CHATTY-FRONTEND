import React, { useEffect, useState } from "react";

interface AdminMarketplaceAssetProps {
  src?: string | null;
  alt: string;
  fallbackIcon?: React.ReactNode;
  className?: string;
}

export const AdminMarketplaceAsset: React.FC<AdminMarketplaceAssetProps> = ({
  src,
  alt,
  fallbackIcon,
  className = "size-14",
}) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showImg = Boolean(src && String(src).trim() && !failed);

  return (
    <div
      className={`${className} aspect-square rounded-xl bg-base-200/70 border border-base-300/80 flex items-center justify-center overflow-hidden shrink-0 p-1.5`}
    >
      {showImg ? (
        <img
          src={src!}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-full h-full object-contain select-none"
        />
      ) : (
        <span className="text-xl leading-none flex items-center justify-center text-primary">
          {fallbackIcon}
        </span>
      )}
    </div>
  );
};
