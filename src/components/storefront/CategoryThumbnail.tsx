'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import type { StoreCategory } from '@/config/categories';

interface CategoryThumbnailProps {
  category: StoreCategory;
  active?: boolean;
  priority?: boolean;
  onSelect?: (category: StoreCategory) => void;
}

export default function CategoryThumbnail({
  category,
  active = false,
  priority = false,
  onSelect,
}: CategoryThumbnailProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const isExternal = category.href.startsWith('http');

  return (
    <a
      href={category.href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      onClick={(e) => {
        if (onSelect && !isExternal) {
          e.preventDefault();
          onSelect(category);
        }
      }}
      aria-current={active ? 'true' : undefined}
      className={`group snap-start flex flex-col items-center text-center shrink-0 w-[104px] sm:w-[116px] md:w-[126px] lg:w-[134px] xl:w-[144px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CA1F7B] focus-visible:ring-offset-2 rounded-2xl p-1.5 transition-colors ${
        active ? 'bg-[#FDF2F8]' : 'bg-white'
      }`}
    >
      <div
        className={`relative w-[82px] h-[82px] sm:w-[98px] sm:h-[98px] md:w-[112px] md:h-[112px] lg:w-[122px] lg:h-[122px] xl:w-[136px] xl:h-[136px] rounded-2xl overflow-hidden bg-[#F7F8FA] border transition-all duration-200 ${
          active
            ? 'border-[#CA1F7B] ring-2 ring-[#CA1F7B]/20'
            : 'border-[#E5E7EB] group-hover:border-[#CA1F7B]'
        }`}
      >
        {!loaded && !failed && (
          <div className="absolute inset-0 bg-[#F7F8FA] animate-pulse" aria-hidden="true" />
        )}
        {failed ? (
          <div className="absolute inset-0 flex items-center justify-center p-2 text-[11px] font-semibold text-[#101828]/70 bg-[#F7F8FA]">
            {category.name}
          </div>
        ) : (
          <Image
            src={category.image}
            alt={category.altText}
            width={280}
            height={280}
            loading={priority ? 'eager' : 'lazy'}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
        )}
      </div>

      <span
        className={`mt-2.5 text-[12.5px] sm:text-[13px] font-semibold leading-tight transition-colors ${
          active ? 'text-[#CA1F7B]' : 'text-[#101828] group-hover:text-[#CA1F7B]'
        }`}
      >
        {category.name}
      </span>
    </a>
  );
}
