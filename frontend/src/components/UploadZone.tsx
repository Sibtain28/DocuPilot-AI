"use client";

import React, { useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";

interface UploadZoneProps {
  onUpload: (file: File) => Promise<void>;
  uploading: boolean;
}

export function UploadZone({ onUpload, uploading }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || uploading) return;
    const file = files[0];
    if (!file.name.toLowerCase().endsWith(".pdf")) return;
    await onUpload(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void handleFiles(e.dataTransfer.files);
      }}
      onClick={() => inputRef.current?.click()}
      className={`cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-all ${
        dragging
          ? "border-blue-500 bg-blue-50/70"
          : "border-slate-200 bg-slate-50/70 hover:border-blue-400 hover:bg-blue-50/40"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          void handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-blue-600">
        {uploading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <FileUp className="h-5 w-5" />
        )}
      </div>
      <p className="text-sm font-medium text-slate-800">
        {uploading ? "Extracting & indexing PDF..." : "Upload PDF document"}
      </p>
      <p className="mt-0.5 text-xs text-slate-500">
        Drag &amp; drop or click to browse (max 20MB)
      </p>
    </div>
  );
}
