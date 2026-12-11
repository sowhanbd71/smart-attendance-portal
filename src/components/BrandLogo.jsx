import { useState } from "react";
import { ShieldCheck } from "lucide-react";

export default function BrandLogo({ logoUrl = "", size = "md" }) {
  const [failed, setFailed] = useState(false);
  const src = (logoUrl || "").trim() || "./logo.png";

  const dims =
    size === "lg"
      ? { box: "w-16 h-16 rounded-2xl", img: "w-12 h-12", icon: "w-8 h-8" }
      : size === "md"
      ? { box: "w-12 h-12 rounded-2xl", img: "w-9 h-9", icon: "w-6 h-6" }
      : { box: "w-9 h-9 rounded-xl", img: "w-7 h-7", icon: "w-5 h-5" };

  return (
    <div
      className={`${dims.box} bg-gradient-to-br from-blue-600/25 to-cyan-500/20 border border-blue-500/35 flex items-center justify-center shadow-lg shadow-blue-600/15 overflow-hidden shrink-0`}
    >
      {!failed ? (
        <img
          src={src}
          alt="Smart Attendance"
          onError={() => setFailed(true)}
          className={`${dims.img} object-contain`}
        />
      ) : (
        <ShieldCheck className={`${dims.icon} text-blue-400`} />
      )}
    </div>
  );
}
