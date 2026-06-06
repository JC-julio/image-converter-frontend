import { useCallback, useEffect, useRef, useState } from "react";

import {
  apiUrl,
  convertImage,
  deleteConversion,
  fetchHistory,
  type Conversion,
} from "~/lib/api";
import { formatBytes, formatDate, isAccepted } from "~/lib/format";

type TargetFormat = "jpg" | "png" | "webp";
type JobStatus = "idle" | "converting" | "done" | "error";

type Job = {
  id: string;
  file: File;
  previewUrl: string;
  status: JobStatus;
  result?: Conversion;
  error?: string;
};

const FORMATS: { value: TargetFormat; label: string }[] = [
  { value: "webp", label: "WebP" },
  { value: "jpg", label: "JPG" },
  { value: "png", label: "PNG" },
];

const PRESETS: { label: string; quality: number }[] = [
  { label: "Máxima", quality: 100 },
  { label: "Alta", quality: 85 },
  { label: "Média", quality: 75 },
  { label: "Baixa", quality: 60 },
  { label: "Mínima", quality: 40 },
];

let localId = 0;
const nextId = () => `job-${++localId}`;
const ext = (name: string) => name.split(".").pop()?.toLowerCase() ?? "img";

const btnPrimary =
  "inline-flex items-center justify-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50";
const btnSecondary =
  "inline-flex items-center justify-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50";

function savingsLabel(value: number): { text: string; cls: string } {
  if (value < 0) return { text: `+${Math.abs(value)}%`, cls: "bg-gray-100 text-gray-600" };
  return { text: `−${value}%`, cls: "bg-green-100 text-green-700" };
}

export function Converter() {
  const [targetFormat, setTargetFormat] = useState<TargetFormat>("webp");
  const [quality, setQuality] = useState(80);
  const [lossless, setLossless] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [history, setHistory] = useState<Conversion[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const supportsLossless = targetFormat !== "jpg";

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await fetchHistory());
      setHistoryError(null);
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : "Falha ao carregar histórico");
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const jobsRef = useRef<Job[]>([]);
  jobsRef.current = jobs;
  useEffect(() => {
    return () => {
      for (const job of jobsRef.current) URL.revokeObjectURL(job.previewUrl);
    };
  }, []);

  const addFiles = useCallback((files: FileList | File[]) => {
    const accepted = Array.from(files).filter(isAccepted);
    if (accepted.length === 0) return;
    setJobs((prev) => [
      ...prev,
      ...accepted.map((file) => ({
        id: nextId(),
        file,
        previewUrl: URL.createObjectURL(file),
        status: "idle" as JobStatus,
      })),
    ]);
  }, []);

  const removeJob = useCallback((id: string) => {
    setJobs((prev) => {
      const job = prev.find((j) => j.id === id);
      if (job) URL.revokeObjectURL(job.previewUrl);
      return prev.filter((j) => j.id !== id);
    });
  }, []);

  const runJob = useCallback(
    async (id: string) => {
      const job = jobsRef.current.find((j) => j.id === id);
      if (!job) return;
      setJobs((prev) =>
        prev.map((j) => (j.id === id ? { ...j, status: "converting", error: undefined } : j)),
      );
      try {
        const result = await convertImage({
          file: job.file,
          targetFormat,
          quality,
          lossless: supportsLossless && lossless,
        });
        setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status: "done", result } : j)));
        void loadHistory();
      } catch (err) {
        setJobs((prev) =>
          prev.map((j) =>
            j.id === id
              ? { ...j, status: "error", error: err instanceof Error ? err.message : "Erro" }
              : j,
          ),
        );
      }
    },
    [targetFormat, quality, lossless, supportsLossless, loadHistory],
  );

  const convertAll = useCallback(async () => {
    setBusy(true);
    const pending = jobsRef.current.filter((j) => j.status === "idle" || j.status === "error");
    for (const job of pending) {
      await runJob(job.id);
    }
    setBusy(false);
  }, [runJob]);

  const handleDelete = useCallback(
    async (id: string) => {
      try {
        await deleteConversion(id);
        await loadHistory();
      } catch {
        /* ignore */
      }
    },
    [loadHistory],
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files?.length) addFiles(e.dataTransfer.files);
  };

  const pendingCount = jobs.filter((j) => j.status === "idle" || j.status === "error").length;
  const colors = Math.max(2, Math.min(256, Math.round(2 + (quality / 100) * 254)));

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <div className="px-4 py-6 sm:px-6">
        <header className="mb-6">
          <h1 className="text-xl font-semibold">Conversor de Imagens</h1>
          <p className="mt-1 text-sm text-gray-500">
            Converta entre JPG, PNG e WebP e comprima localmente, sem serviços externos.
          </p>
        </header>

        {/* Settings */}
        <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-start gap-x-10 gap-y-5">
            {/* Format */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">
                Formato de saída
              </label>
              <div className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-0.5">
                {FORMATS.map((f) => {
                  const active = targetFormat === f.value;
                  return (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setTargetFormat(f.value)}
                      className={[
                        "rounded-md px-3.5 py-1.5 text-sm font-medium transition",
                        active
                          ? "bg-white text-blue-600 shadow-sm"
                          : "text-gray-500 hover:text-gray-800",
                      ].join(" ")}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quality */}
            <div className="min-w-60 flex-1">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">Qualidade</label>
                <span className="text-sm text-gray-500">
                  {lossless && supportsLossless ? "Sem perdas" : quality}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={100}
                value={quality}
                disabled={lossless && supportsLossless}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-blue-600 disabled:opacity-50"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PRESETS.map((p) => {
                  const active = quality === p.quality && !lossless;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setQuality(p.quality);
                        setLossless(false);
                      }}
                      className={[
                        "rounded-full border px-2.5 py-0.5 text-xs font-medium transition",
                        active
                          ? "border-blue-600 bg-blue-600 text-white"
                          : "border-gray-300 text-gray-600 hover:bg-gray-50",
                      ].join(" ")}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-gray-400">
                {qualityHint(targetFormat, quality, lossless && supportsLossless, colors)}
              </p>
            </div>

            {/* Mode */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700">Modo</label>
              <div className="inline-flex rounded-lg border border-gray-300 bg-gray-50 p-0.5">
                {[
                  { v: false, l: "Com perdas" },
                  { v: true, l: "Sem perdas" },
                ].map((m) => {
                  const disabled = m.v && !supportsLossless;
                  const active = supportsLossless && lossless === m.v;
                  return (
                    <button
                      key={m.l}
                      type="button"
                      disabled={disabled}
                      onClick={() => setLossless(m.v)}
                      className={[
                        "rounded-md px-3 py-1.5 text-sm font-medium transition",
                        disabled
                          ? "cursor-not-allowed text-gray-300"
                          : active
                            ? "bg-white text-blue-600 shadow-sm"
                            : "text-gray-500 hover:text-gray-800",
                      ].join(" ")}
                    >
                      {m.l}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current?.click()}
          className={[
            "mt-5 cursor-pointer rounded-xl border-2 border-dashed p-10 text-center transition",
            dragOver
              ? "border-blue-500 bg-blue-50"
              : "border-gray-300 bg-white hover:border-gray-400",
          ].join(" ")}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/*"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <svg
            className="mx-auto mb-3 h-9 w-9 text-gray-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <p className="text-sm font-medium text-gray-700">
            Arraste imagens aqui ou clique para selecionar
          </p>
          <p className="mt-1 text-xs text-gray-400">JPG · JPEG · PNG · WebP — várias de uma vez</p>
        </div>

        {/* Queue */}
        {jobs.length > 0 && (
          <section className="mt-8">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-700">
                Fila <span className="font-normal text-gray-400">({jobs.length})</span>
              </h2>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    jobsRef.current.forEach((j) => URL.revokeObjectURL(j.previewUrl));
                    setJobs([]);
                  }}
                  className={btnSecondary}
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={convertAll}
                  disabled={busy || pendingCount === 0}
                  className={btnPrimary}
                >
                  {busy ? "Convertendo…" : `Converter${pendingCount > 0 ? ` (${pendingCount})` : ""}`}
                </button>
              </div>
            </div>

            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {jobs.map((job) => {
                const sv = job.result ? savingsLabel(job.result.savings) : null;
                return (
                  <li
                    key={job.id}
                    className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
                  >
                    <div className="relative aspect-square bg-gray-100">
                      <img
                        src={job.previewUrl}
                        alt={job.file.name}
                        className="absolute inset-0 h-full w-full object-contain p-2"
                      />
                      <button
                        type="button"
                        onClick={() => removeJob(job.id)}
                        aria-label="Remover"
                        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-gray-500 shadow-sm transition hover:text-gray-900"
                      >
                        ✕
                      </button>
                      {sv && (
                        <span
                          className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-medium ${sv.cls}`}
                        >
                          {sv.text}
                        </span>
                      )}
                      {job.status === "converting" && (
                        <span className="absolute inset-0 flex items-center justify-center bg-white/70 text-xs font-medium text-gray-600">
                          Convertendo…
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <p className="truncate text-sm font-medium" title={job.file.name}>
                        {job.file.name}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {formatBytes(job.file.size)}
                        {job.result && (
                          <> → {formatBytes(job.result.output_size)}</>
                        )}
                      </p>
                      {job.status === "error" && (
                        <p className="mt-0.5 text-xs text-red-600">{job.error}</p>
                      )}
                      <div className="mt-2.5">
                        {job.status === "done" && job.result ? (
                          <a href={apiUrl(job.result.output_url)} className={`${btnPrimary} w-full`}>
                            Baixar
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => runJob(job.id)}
                            disabled={job.status === "converting"}
                            className={`${btnPrimary} w-full`}
                          >
                            {job.status === "converting" ? "…" : "Converter"}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* History */}
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700">
              Histórico <span className="font-normal text-gray-400">({history.length})</span>
            </h2>
            <button type="button" onClick={() => void loadHistory()} className={btnSecondary}>
              Atualizar
            </button>
          </div>

          {historyError && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
              Sem conexão com a API ({historyError}). Verifique se o backend está em localhost:8000.
            </p>
          )}

          {!historyError && history.length === 0 && (
            <p className="rounded-xl border border-dashed border-gray-300 bg-white py-10 text-center text-sm text-gray-400">
              Nenhuma conversão ainda.
            </p>
          )}

          {history.length > 0 && (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {history.map((item) => {
                const sv = savingsLabel(item.savings);
                return (
                  <li
                    key={item.id}
                    className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
                  >
                    <div className="relative aspect-square bg-gray-100">
                      <img
                        src={apiUrl(item.output_url)}
                        alt={item.output_filename}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-contain p-2"
                      />
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        aria-label="Excluir"
                        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-white/90 text-gray-500 shadow-sm transition hover:text-red-600"
                      >
                        ✕
                      </button>
                      <span
                        className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-medium ${sv.cls}`}
                      >
                        {sv.text}
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="truncate text-sm font-medium" title={item.output_filename}>
                        {item.output_filename}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-500">
                        {item.source_format} → {item.target_format} · {formatBytes(item.input_size)} →{" "}
                        {formatBytes(item.output_size)}
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <a href={apiUrl(item.input_url)} className={`${btnSecondary} flex-1`}>
                          Entrada
                        </a>
                        <a href={apiUrl(item.output_url)} className={`${btnPrimary} flex-1`}>
                          Saída
                        </a>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}

function qualityHint(format: TargetFormat, quality: number, lossless: boolean, colors: number): string {
  if (format === "jpg") return `JPEG é sempre com perdas (qualidade ${quality}).`;
  if (lossless) {
    return format === "webp"
      ? "WebP sem perdas — idêntico ao original."
      : "PNG sem perdas — cores completas, otimizado.";
  }
  if (format === "webp") return `WebP com perdas (qualidade ${quality}).`;
  return `PNG com perdas — paleta de ~${colors} cores.`;
}
