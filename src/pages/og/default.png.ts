import type { APIRoute } from "astro";
import sharp from "sharp";
import { socialCardSvg } from "@/lib/brand/marks";
import { SITE } from "@/site.config";

/** Default 1200×630 social card, rendered at build time. */
export const GET: APIRoute = async () => {
  const svg = socialCardSvg({
    title: SITE.name,
    subtitle: "Intelligent systems for complex information.",
    kicker: SITE.roles.join(" · "),
  });
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
