import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
  size?: "sm" | "md" | "lg";
}

export function BrandLogo({ className, size = "md" }: BrandLogoProps) {
  const boxSize =
    size === "sm" ? "h-8 w-8 rounded-lg" : size === "lg" ? "h-12 w-12 rounded-2xl" : "h-9 w-9 rounded-[10px]";
  const svgSize = size === "sm" ? 18 : size === "lg" ? 26 : 20;

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center bg-[#065F46] text-white shadow-xs",
        boxSize,
        className
      )}
    >
      {/* 书本 + 钥匙孔 品牌标识（还原原型左上角 Logo） */}
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M4 6.5C4 5.67157 4.67157 5 5.5 5H9.5C10.8807 5 12 6.11929 12 7.5V19C11.1 18.2 9.95 17.75 8.7 17.75H5.5C4.67157 17.75 4 17.0784 4 16.25V6.5Z"
          fill="currentColor"
        />
        <path
          d="M20 6.5C20 5.67157 19.3284 5 18.5 5H14.5C13.1193 5 12 6.11929 12 7.5V19C12.9 18.2 14.05 17.75 15.3 17.75H18.5C19.3284 17.75 20 17.0784 20 16.25V6.5Z"
          fill="currentColor"
        />
        <circle cx="12" cy="10.2" r="1.45" fill="#065F46" />
        <path d="M11.35 11.2H12.65L12.9 14.2H11.1L11.35 11.2Z" fill="#065F46" />
      </svg>
    </div>
  );
}
