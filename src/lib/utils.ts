import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export const userColors = [ "#4285F4", "#FF7043", "#34A853", "#FBBC05", "#EA4335", "#9C27B0", "#00BCD4", "#8BC34A"];

export const getInitials = (name: string | null | undefined) => {
  if (!name) return "";
  const names = name.split(' ');
  if (names.length > 1) {
    return `${names[0][0]}${names[names.length - 1][0]}`.toUpperCase();
  }
  return name?.[0]?.toUpperCase() ?? '';
};
