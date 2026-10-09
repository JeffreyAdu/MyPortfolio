import type { APIRoute } from "astro";
import sharp from "sharp";
import { monogramSvg } from "@/lib/brand/marks";

export const GET: APIRoute = async () => {
  const png = await sharp(Buffer.from(monogramSvg(512)))
    .png()
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
