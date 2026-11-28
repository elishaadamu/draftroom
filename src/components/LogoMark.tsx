import Image from "next/image";

/** The Draftroom icon. The word "Draftroom" stays as real text next to it (crisp, and readable by search engines). */
export default function LogoMark({ size = 32 }: { size?: number }) {
  return <Image src="/brand/logo-mark.png" alt="" width={size} height={size} className="mark" priority />;
}
