import { cn } from "@/lib/utils";

interface ServiceIconProps {
  iconKey?: string;
  name?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_MAP = {
  sm: "h-9 w-9 rounded-[10px] text-[15px]",
  md: "h-10 w-10 rounded-[11px] text-[16px]",
  lg: "h-14 w-14 rounded-[15px] text-[22px]",
};

export function ServiceIcon({
  iconKey = "default",
  name = "?",
  size = "md",
  className,
}: ServiceIconProps) {
  const base = cn(
    "flex shrink-0 items-center justify-center font-bold select-none overflow-hidden",
    SIZE_MAP[size],
    className
  );

  // 支持从本机 .exe 提取的原生 PNG 图标
  if (iconKey.startsWith("data:image/")) {
    return (
      <div className={cn(base, "border border-[#E4EBE7] bg-white")}>
        <img
          src={iconKey}
          alt={name}
          className="h-[72%] w-[72%] object-contain"
          draggable={false}
        />
      </div>
    );
  }

  // 当 iconKey 为 default 或未指定时，根据服务名称智能匹配内置品牌图标（含中文别名与常见拼写容错）
  let k = iconKey.toLowerCase();
  if (!k || k === "default") {
    const n = name.trim().toLowerCase();
    if (/google|googe|googl|gmail|谷歌/.test(n)) k = "google";
    else if (/chatgpt|openai|gpt/.test(n)) k = "chatgpt";
    else if (/claude|anthropic/.test(n)) k = "claude";
    else if (/cursor/.test(n)) k = "cursor";
    else if (/gemini/.test(n)) k = "gemini";
    else if (/midjourney/.test(n)) k = "midjourney";
    else if (/perplexity/.test(n)) k = "perplexity";
    else if (/deepseek/.test(n)) k = "deepseek";
    else if (/copilot/.test(n)) k = "copilot";
    else if (/github/.test(n)) k = "github";
    else if (/notion/.test(n)) k = "notion";
    else if (/figma/.test(n)) k = "figma";
    else if (/bilibili|b站|哔哩/.test(n)) k = "bilibili";
    else if (/netease|网易云/.test(n)) k = "netease";
  }

  if (k === "chatgpt") {
    return (
      <div className={cn(base, "bg-[#065F46] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[62%] w-[62%]" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3a4.5 4.5 0 0 1 4.2 2.9 4.5 4.5 0 0 1 3.3 5.2A4.5 4.5 0 0 1 17 16.5a4.5 4.5 0 0 1-5 4.5 4.5 4.5 0 0 1-4.2-2.9 4.5 4.5 0 0 1-3.3-5.2A4.5 4.5 0 0 1 7 7.5 4.5 4.5 0 0 1 12 3Z" />
          <path d="M12 7v10M7.5 9.5l9 5M16.5 9.5l-9 5" opacity="0.85" />
        </svg>
      </div>
    );
  }

  if (k === "claude") {
    return (
      <div className={cn(base, "bg-[#D97757] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
          <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
        </svg>
      </div>
    );
  }

  if (k === "cursor") {
    return (
      <div className={cn(base, "bg-[#18181B] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none">
          <path d="M12 3L20 7.6V16.4L12 21L4 16.4V7.6L12 3Z" fill="#27272A" stroke="white" strokeWidth="1.5" />
          <path d="M12 3L20 7.6L12 12L4 7.6L12 3Z" fill="white" opacity="0.9" />
          <path d="M12 12L20 7.6V16.4L12 21V12Z" fill="#A1A1AA" opacity="0.6" />
        </svg>
      </div>
    );
  }

  if (k === "gemini" || k === "google") {
    return (
      <div className={cn(base, "border border-[#E4EBE7] bg-white")}>
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]">
          <path fill="#4285F4" d="M21.8 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.5c-.2 1.2-1 2.3-2 3v2.5h3.2c1.9-1.7 3.1-4.3 3.1-7.3z" />
          <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.4l-3.2-2.5c-.9.6-2.1 1-3.5 1-2.7 0-4.9-1.8-5.7-4.2H3v2.6C4.7 19.8 8.1 22 12 22z" />
          <path fill="#FBBC05" d="M6.3 13.9c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.5H3C2.4 8.9 2 10.4 2 12s.4 3.1 1 4.5l3.3-2.6z" />
          <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.9 1.5l2.9-2.9C17 2.9 14.7 2 12 2 8.1 2 4.7 4.2 3 7.5l3.3 2.6c.8-2.4 3-4.2 5.7-4.2z" />
        </svg>
      </div>
    );
  }

  if (k === "midjourney") {
    return (
      <div className={cn(base, "bg-[#111827] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 17h14l-1.5 2h-11L5 17z" />
          <path d="M8 17c1-3.5 1.5-7 0-10 3 2 5 5.5 5 10" />
          <path d="M13 17c.5-2.5 1-5 2-7 1.2 1.8 1.8 4.2 2 7" />
        </svg>
      </div>
    );
  }

  if (k === "perplexity") {
    return (
      <div className={cn(base, "bg-[#115E59] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v18M5 9l7-6 7 6v6l-7 6-7-6V9zM5 9h14M5 15h14" />
        </svg>
      </div>
    );
  }

  if (k === "github" || k === "copilot") {
    return (
      <div className={cn(base, "bg-[#111827] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.49-1.11-1.49-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05A9.3 9.3 0 0 1 12 6.84c.85 0 1.71.12 2.51.34 1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.59.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2z" />
        </svg>
      </div>
    );
  }

  if (k === "notion") {
    return (
      <div className={cn(base, "border border-[#E5E7EB] bg-white text-[#111827]")}>
        <span className="font-serif font-extrabold leading-none">N</span>
      </div>
    );
  }

  if (k === "figma") {
    return (
      <div className={cn(base, "border border-[#E4EBE7] bg-white")}>
        <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]">
          <path fill="#F24E1E" d="M9 3h3v6H9a3 3 0 1 1 0-6z" />
          <path fill="#FF7262" d="M12 3h3a3 3 0 1 1 0 6h-3V3z" />
          <path fill="#A259FF" d="M9 9h3v6H9a3 3 0 1 1 0-6z" />
          <path fill="#1ABCFE" d="M15 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z" />
          <path fill="#0ACF83" d="M9 15h3v3a3 3 0 1 1-3-3z" />
        </svg>
      </div>
    );
  }

  if (k === "bilibili") {
    return (
      <div className={cn(base, "bg-[#FB7299] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[60%] w-[60%]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <rect x="4" y="7" width="16" height="12" rx="3" />
          <path d="M8 4l3 3M16 4l-3 3M9.5 12.5v1.5M14.5 12.5v1.5" />
        </svg>
      </div>
    );
  }

  if (k === "deepseek") {
    return (
      <div className={cn(base, "bg-[#2563EB] text-white")}>
        <span>D</span>
      </div>
    );
  }

  if (k === "netease") {
    return (
      <div className={cn(base, "bg-[#C20C0C] text-white")}>
        <svg viewBox="0 0 24 24" className="h-[58%] w-[58%]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 18V6l10-2v12" />
          <circle cx="6.5" cy="18" r="2.5" />
          <circle cx="16.5" cy="16" r="2.5" />
        </svg>
      </div>
    );
  }

  // 默认首字母柔和色块
  const palettes = [
    "bg-[#065F46] text-white",
    "bg-[#1D4ED8] text-white",
    "bg-[#0F766E] text-white",
    "bg-[#4338CA] text-white",
    "bg-[#B45309] text-white",
    "bg-[#374151] text-white",
  ];
  const idx = Math.abs(name.charCodeAt(0) || 0) % palettes.length;
  return (
    <div className={cn(base, palettes[idx])}>
      <span>{name.trim().charAt(0).toUpperCase() || "K"}</span>
    </div>
  );
}
