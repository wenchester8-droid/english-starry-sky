import { skinArt, skinPreview } from "../lib/brand";

export function SkinPreview({ id }: { id: string }) {
  return <img src={skinPreview(id)} alt="" loading="lazy" decoding="async" fetchPriority="low"
    onError={({ currentTarget: img }) => {
      if (img.getAttribute("src") === skinPreview(id)) img.src = skinArt(id);
    }} />;
}
