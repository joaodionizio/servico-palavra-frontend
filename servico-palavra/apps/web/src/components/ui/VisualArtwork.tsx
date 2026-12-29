import Image from "next/image";
import { getVisualArtwork } from "@/lib/visualArtwork";

export function VisualArtwork({ title, src, sizes = "(max-width: 679px) 90vw, (max-width: 1023px) 45vw, 30vw" }: { title: string; src?: string; sizes?: string }) {
  const jpg = src ?? getVisualArtwork(title);
  const avif = jpg.replace(/\.jpg$/, ".avif");
  const small = jpg.replace(/\.jpg$/, "-480.avif");
  return (
    <picture>
      <source type="image/avif" srcSet={`${small} 480w, ${avif} 730w`} sizes={sizes} />
      <Image src={jpg} alt="" width={730} height={490} unoptimized loading="lazy" />
    </picture>
  );
}
