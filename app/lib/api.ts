// Tiny API client for the image converter backend.

export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ??
  "http://localhost:8000";

export type Conversion = {
  id: string;
  original_filename: string;
  source_format: string;
  target_format: string;
  quality: number;
  lossless: boolean;
  input_size: number;
  output_size: number;
  output_filename: string;
  created_at: number;
  savings: number;
  input_url: string;
  output_url: string;
};

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function detail(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data?.detail ?? `Erro ${res.status}`;
  } catch {
    return `Erro ${res.status}`;
  }
}

export async function convertImage(opts: {
  file: File;
  targetFormat: string;
  quality: number;
  lossless: boolean;
}): Promise<Conversion> {
  const form = new FormData();
  form.append("file", opts.file);
  form.append("target_format", opts.targetFormat);
  form.append("quality", String(opts.quality));
  form.append("lossless", String(opts.lossless));

  const res = await fetch(apiUrl("/api/convert"), { method: "POST", body: form });
  if (!res.ok) throw new Error(await detail(res));
  return (await res.json()) as Conversion;
}

export async function fetchHistory(): Promise<Conversion[]> {
  const res = await fetch(apiUrl("/api/history"));
  if (!res.ok) throw new Error(await detail(res));
  const data = await res.json();
  return (data.items ?? []) as Conversion[];
}

export async function deleteConversion(id: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/history/${id}`), { method: "DELETE" });
  if (!res.ok) throw new Error(await detail(res));
}
