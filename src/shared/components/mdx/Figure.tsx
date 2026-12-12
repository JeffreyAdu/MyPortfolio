import type { ReactNode } from "react";

/**
 * <Figure src={img} alt="…" caption="…" />          — local image
 * <Figure video="/media/x.mp4" alt="…" caption="…" /> — muted demo video
 * <Figure caption="…"><Flow … /></Figure>           — wrap any diagram
 */
interface FigureImage {
  src: string;
  width?: number | undefined;
  height?: number | undefined;
}

interface FigureProps {
  /** An imported image (Vite asset metadata) or a rooted URL. */
  src?: FigureImage | string;
  video?: string;
  alt?: string;
  caption?: string;
  wide?: boolean;
  children?: ReactNode;
}

export function Figure({ src, video, alt = "", caption, wide = false, children }: FigureProps) {
  const image = typeof src === "string" ? { src } : src;
  return (
    <figure className={wide ? "figure is-wide" : "figure"}>
      {image && (
        <img
          src={image.src}
          alt={alt}
          {...(image.width ? { width: image.width } : {})}
          {...(image.height ? { height: image.height } : {})}
          loading="lazy"
          decoding="async"
        />
      )}
      {video && (
        <video
          src={video}
          controls
          muted
          playsInline
          preload="metadata"
          aria-label={alt || caption}
          className="w-full"
        />
      )}
      {children}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
