"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, BookHeart, MessageCircleHeart, Smile, Droplets, Film } from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItemProps {
  icon: React.ElementType;
  label: string;
  href: string;
  isActive?: boolean;
  accent?: boolean;
}

function NavItem({ icon: Icon, label, href, isActive, accent }: NavItemProps) {
  return (
    <Link
      href={href}
      className={cn(
        "flex flex-col items-center justify-center gap-0.5 transition-all duration-300 min-w-0",
        isActive
          ? accent
            ? "text-rose-400 scale-110"
            : "text-primary scale-110"
          : "text-secondary/60 hover:text-secondary"
      )}
    >
      <div className={cn(
        "p-1.5 rounded-2xl transition-all duration-500",
        isActive
          ? accent
            ? "bg-rose-400/10 shadow-[0_0_20px_rgba(251,113,133,0.3)]"
            : "bg-primary/10 shadow-[0_0_20px_rgba(224,169,165,0.3)]"
          : "bg-transparent"
      )}>
        <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
      </div>
      <span className="text-[9px] font-medium uppercase tracking-wide leading-none">{label}</span>
    </Link>
  );
}

export default function BottomNav({ user }: { user?: string | null }) {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 w-[96%] max-w-md glass-card rounded-3xl py-3 px-3 flex justify-between items-center z-50" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
      <NavItem icon={Heart} label="Home" href="/" isActive={pathname === "/"} />
      <NavItem icon={BookHeart} label="Journal" href="/journal" isActive={pathname === "/journal"} />
      <NavItem icon={Smile} label="Mood" href="/mood" isActive={pathname === "/mood"} />
      <NavItem icon={MessageCircleHeart} label="Love" href="/love" isActive={pathname === "/love"} />
      <NavItem icon={Film} label="Movies" href="/movies" isActive={pathname === "/movies"} />
      <NavItem
        icon={Droplets}
        label="Cycle"
        href="/period"
        isActive={pathname === "/period"}
        accent
      />
    </nav>
  );
}
