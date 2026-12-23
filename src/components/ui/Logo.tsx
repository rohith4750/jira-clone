"use client";

import React from "react";
import { cn } from "@/lib/utils";

/**
 * Official Pycube Logo (verbatim SVG assets from ds-hf-web-app)
 * - `iconOnly={true}` renders the crisp Pycube cube mark for the collapsed 68px Jira-style sidebar rail.
 * - `dark={true}` renders the white/blue logo for deep navy surfaces.
 * - `dark={false}` renders the navy/blue logo for light surfaces.
 */
export function PyTicketLogo({
  compact = false,
  iconOnly = false,
  dark = false,
  showProductTag = true,
  className,
}: {
  compact?: boolean;
  iconOnly?: boolean;
  dark?: boolean;
  showProductTag?: boolean;
  className?: string;
}) {
  if (iconOnly) {
    return (
      <div className={cn("flex h-9 w-9 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15 shrink-0", className)}>
        <svg width="22" height="24" viewBox="0 0 36 39" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Pycube">
          <path d="M18.2753 0.607056H17.2957V7.34243H18.2753V0.607056Z" fill={dark ? "white" : "#0a2540"} />
          <path d="M17.7854 30.5935L8.82983 25.4653V15.2185L17.7854 10.0903L26.7378 15.2185V25.4621L17.7854 30.5904V30.5935ZM9.8095 24.903L17.7854 29.472L25.7581 24.903V15.7776L17.7854 11.2086L9.8095 15.7776V24.903Z" fill="#54cedc" />
          <path d="M17.7856 33.9549L5.89746 27.1428V13.5411L17.7856 6.729L29.6738 13.5411V27.1428L17.7856 33.9549ZM6.87713 26.5837L17.7856 32.8334L28.6941 26.5837V14.1002L17.7856 7.8505L6.87713 14.1002V26.5837Z" fill={dark ? "white" : "#0a2540"} />
          <path d="M14.8336 38.9872L0.0290033 30.5009L0 13.5442L3.20648 11.7102L3.69309 12.5505L0.979668 14.1034L1.00545 29.9417L14.8368 37.8657L17.5438 36.3288L18.0304 37.1724L14.8336 38.9872Z" fill={dark ? "white" : "#0a2540"} />
          <path d="M20.7181 39L17.5342 37.1756L18.024 36.3353L20.7181 37.8785L34.5753 29.9418V14.097L31.8715 12.5538L32.3613 11.7134L35.5549 13.5347V30.5009L20.7181 39Z" fill={dark ? "white" : "#0a2540"} />
        </svg>
      </div>
    );
  }

  const src = dark ? "/images/pycube-logo-light.svg" : "/images/pycube-logo.svg";

  return (
    <div className={cn("inline-flex items-center gap-2 select-none min-w-0", className)}>
      <img
        src={src}
        alt="Pycube"
        className={cn(
          "block h-auto shrink-0 object-contain",
          compact ? "w-[116px]" : dark ? "w-[126px]" : "w-[146px]"
        )}
      />
      {showProductTag && (
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] leading-none",
            dark
              ? "bg-[#0e9cb0]/20 text-[#54cedc] ring-1 ring-inset ring-[#54cedc]/30"
              : "bg-[#eaf3fb] text-[#0e5aa0] ring-1 ring-inset ring-[#a5cbec]"
          )}
        >
          PyTicket
        </span>
      )}
    </div>
  );
}
