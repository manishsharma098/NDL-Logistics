"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

const cameraAttempts: MediaStreamConstraints[] = [
  { audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
  { audio: false, video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } },
  { audio: false, video: true },
];

async function openCamera() {
  let lastError: unknown;
  for (const constraints of cameraAttempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

function cameraMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Allow camera access in the browser, then open the camera again. Gallery photos are not used.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No camera was found. Connect a webcam, or use a phone browser for this inspection.";
  }
  if (name === "NotReadableError") {
    return "The camera is being used by another app. Close that app and try again.";
  }
  if (!window.isSecureContext) {
    return "The camera only works on a secure page. Open the site with https, or use localhost.";
  }
  return "The camera could not start. Allow camera access and try again.";
}

export function LiveCamera({
  onCapture,
  onClose,
}: {
  onCapture: (blob: Blob) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("This browser cannot open the camera. Use Chrome or Safari on a current phone or laptop.");
        return;
      }
      try {
        const stream = await openCamera();
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (!video) return;
        video.srcObject = stream;
        await new Promise<void>((resolve) => {
          if (video.videoWidth > 0) {
            resolve();
            return;
          }
          video.onloadedmetadata = () => resolve();
        });
        await video.play();
        if (!video.videoWidth) {
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        }
        if (!video.videoWidth) {
          setError("The camera opened, but no picture arrived. Close other camera apps and try again.");
          return;
        }
        setReady(true);
      } catch (caught) {
        setError(cameraMessage(caught));
      }
    }

    void start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  function capture() {
    const video = videoRef.current;
    if (!video?.videoWidth) {
      setError("Wait until the camera picture appears, then capture again.");
      return;
    }
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      setError("This browser could not save the picture. Try Chrome.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("The picture could not be saved. Capture it again.");
          return;
        }
        onCapture(blob);
      },
      "image/jpeg",
      0.86,
    );
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col bg-black text-white">
      <div className="flex items-center justify-between px-4 py-3">
        <p className="text-sm">Live camera</p>
        <button type="button" onClick={onClose} className="text-sm">
          Close
        </button>
      </div>
      <div className="relative flex flex-1 items-center justify-center bg-black">
        <video ref={videoRef} playsInline muted autoPlay className={`h-full w-full object-contain ${error ? "hidden" : ""}`} />
        {error ? <p className="max-w-sm px-6 text-center text-sm leading-6">{error}</p> : null}
        {!error && !ready ? <p className="absolute text-sm text-white/70">Starting camera…</p> : null}
      </div>
      <div className="px-4 pt-3 pb-6">
        <p className="mb-3 text-center text-xs leading-5 text-white/70">
          Point the camera at the vehicle or meter. If the camera cannot open, close this and use Choose photo.
        </p>
        <Button type="button" size="lg" className="w-full" onClick={capture} disabled={!ready}>
          {ready ? "Capture photo" : "Waiting for camera"}
        </Button>
      </div>
    </div>
  );
}
