"use client";

import { useEffect, useRef } from "react";
import { whatsappHref } from "@/lib/contact";

export function WhatsAppLink({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.href = whatsappHref(new Date());
  }, []);

  return (
    <a
      ref={ref}
      href={whatsappHref()}
      target="_blank"
      rel="noreferrer"
      className={className}
      onClick={(event) => {
        event.currentTarget.href = whatsappHref(new Date());
      }}
    >
      {children}
    </a>
  );
}
