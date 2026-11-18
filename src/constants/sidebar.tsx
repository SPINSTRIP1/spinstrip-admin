import {
  BadgeCheck,
  FileUp,
  Landmark,
  LayoutGrid,
  MapPin,
  Settings,
  UserCheck,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  name: string;
  href: string;
  icon: LucideIcon;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const navigationSections: NavSection[] = [
  {
    title: "Overview",
    items: [{ name: "Dashboard", href: "/", icon: LayoutGrid }],
  },
  {
    title: "Verification",
    items: [
      { name: "Merchant KYC", href: "/kyc/merchants", icon: BadgeCheck },
      { name: "User KYC", href: "/kyc/users", icon: UserCheck },
    ],
  },
  {
    title: "Platform",
    items: [
      { name: "Places", href: "/places", icon: MapPin },
      { name: "Settlements", href: "/settlements", icon: Landmark },
      // { name: "Merchants", href: "/merchants", icon: Building2 },
      { name: "Bulk onboarding", href: "/onboarding", icon: FileUp },
    ],
  },
  {
    title: "System",
    items: [{ name: "Settings", href: "/settings", icon: Settings }],
  },
];
