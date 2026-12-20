import Link from "next/link";
import Image from "next/image";

export function Brand({ href = "/" }: { href?: string }) {
  return <Link href={href} className="brand">
    <Image unoptimized src="/icon.svg" width={42} height={42} alt="" priority />
    Unitter
  </Link>;
}
