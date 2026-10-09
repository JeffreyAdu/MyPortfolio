import type { APIRoute } from "astro";
import sharp from "sharp";
import { monogramSvg } from "@/lib/brand/marks";

export const GET: APIRoute = async () => {
  // iOS applies its own mask, so render a square tile.
  const png = await sharp(Buffer.from(monogramSvg(180, 0)))
    .png()
    .toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
