"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { contact, mailHref, socialActions, whatsappHref } from "@/lib/contact";

const iconSrc: Record<string, string> = {
  WhatsApp: "/contact-icons/whatsapp.svg",
  Telegram: "/contact-icons/telegram.svg",
  Facebook: "/contact-icons/facebook.svg",
  Instagram: "/contact-icons/instagram.svg",
  Email: "/contact-icons/mail.svg",
};

export function ContactDock() {
  const [open, setOpen] = useState(false);
  const [actions, setActions] = useState(socialActions());
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setActions(socialActions(new Date()));
  }, []);

  if (!mounted) return null;

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3">
      {open ? (
        <div className="w-[min(300px,calc(100vw-2rem))] rounded-3xl border border-white/10 bg-[#1a1a1a] p-4 text-white shadow-[0_20px_50px_rgba(0,0,0,0.4)]">
          <p className="text-xs font-semibold tracking-[0.16em] text-[#e51e31] uppercase">NDL Logistics</p>
          <p className="mt-1 text-lg font-semibold tracking-tight">Chat with {contact.name}</p>
          <p className="mt-1 text-xs text-white/50">{contact.displayPhone}</p>
          <div className="mt-3 flex flex-col gap-2">
            {actions.map((action) => {
              const external = action.href.startsWith("http");
              return (
                <a
                  key={action.name}
                  href={action.href}
                  {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
                  onClick={(event) => {
                    if (action.name === "WhatsApp") event.currentTarget.href = whatsappHref(new Date());
                    if (action.name === "Email") event.currentTarget.href = mailHref(new Date());
                  }}
                  className="flex items-center gap-3 rounded-2xl bg-black/30 px-3 py-2.5"
                >
                  <span className="flex size-9 items-center justify-center rounded-full bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={iconSrc[action.name]} alt="" className="size-5" />
                  </span>
                  <span>
                    <span className="block text-sm font-medium">{action.name}</span>
                    <span className="block text-xs text-white/55">{action.hint}</span>
                  </span>
                </a>
              );
            })}
          </div>
        </div>
      ) : null}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-12 items-center justify-center rounded-full bg-[#e51e31] px-5 text-sm font-semibold tracking-wide text-white shadow-lg"
        aria-expanded={open}
        aria-label={open ? "Close contact options" : "Let's talk"}
      >
        {open ? <X className="size-5" /> : "Let’s Talk"}
      </button>
    </div>
  );
}
