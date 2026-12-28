import { json, rejectCrossSiteWrite, requireManager, requireViewer } from "@/lib/auth";
import { savePhoto } from "@/lib/data";

const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 2_500_000;

export async function POST(request: Request) {
  const blocked = rejectCrossSiteWrite(request);
  if (blocked) return blocked;
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const denied = requireManager(request);
  if (denied) return denied;
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return json({ error: "Choose a photo to upload." }, 400);
  if (!ALLOWED.has(file.type)) return json({ error: "Use a JPEG, PNG, or WebP photo." }, 400);
  if (file.size <= 0 || file.size > MAX_BYTES) return json({ error: "Keep photos under 2.5 MB." }, 400);
  const bytes = Buffer.from(await file.arrayBuffer());
  const id = await savePhoto(file.type, bytes);
  return json({ id }, 201);
}
